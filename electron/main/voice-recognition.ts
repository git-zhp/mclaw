/**
 * 火山引擎 ASR (语音识别) 集成
 * 提供语音识别 IPC 处理器
 *
 * 文档: https://www.volcengine.com/docs/6561/79828
 * 使用 WebSocket 二进制协议实时语音识别
 */

import { ipcMain } from 'electron';
import WebSocket from 'ws';
import { logger } from '../utils/logger';
import { getSetting } from '../utils/store';
import * as crypto from 'crypto';
import * as zlib from 'zlib';

// 火山引擎 ASR WebSocket API
const ASR_WS_URL = 'wss://openspeech.bytedance.com/api/v2/asr';

// Message Type
const CLIENT_FULL_REQUEST = 0b0001;
const CLIENT_AUDIO_ONLY_REQUEST = 0b0010;
const SERVER_FULL_RESPONSE = 0b1001;
const SERVER_ACK = 0b1011;
const SERVER_ERROR_RESPONSE = 0b1111;

// Message Type Specific Flags
const NO_SEQUENCE = 0b0000;
const NEG_SEQUENCE = 0b0010; // 最后一包音频

// Serialization
const NO_SERIALIZATION = 0b0000;
const JSON_SERIALIZATION = 0b0001;

// Compression
const GZIP_COMPRESSION = 0b0001;

/**
 * ASR 错误码到用户友好消息的映射表
 * 参考火山引擎文档: https://www.volcengine.com/docs/6561/80804
 */
const ASR_ERROR_MESSAGES: Record<number, string> = {
  // 客户端错误 (1xxx)
  1000: '识别成功', // 正常，不会作为错误处理
  1001: '音频格式不支持，请重新录音',
  1002: '音频采样率不正确',
  1003: '音频太短，请多说话',
  1004: '音频解码失败，请重新录音',
  1005: '请求参数错误',
  1006: 'token 无效或已过期，请联系管理员',
  1007: '并发超限，请稍后重试',
  1008: '请求过于频繁，请稍后重试',

  // 服务端错误 (2xxx)
  2001: '网络连接中断，请检查网络后重试',
  2002: '服务暂时不可用，请稍后重试',
  2003: '识别服务超时，请重试',
  2004: '服务器内部错误，请稍后重试',

  // 资源/权限错误 (3xxx)
  3001: '应用未授权，请联系管理员',
  3002: '资源不足，请稍后重试',
  3003: '配额已用尽，请联系管理员',

  // 识别结果相关
  4001: '未检测到语音，请靠近麦克风',
  4002: '说话声音太小，请大声一点',
  4003: '环境噪音太大，请在安静环境录音',
  4004: '说话太快，请慢一点',
  4005: '未识别到有效内容，请重新录音',
};

/**
 * 将 ASR 错误码映射为用户友好的错误消息
 */
function mapAsrError(code: number, originalMessage: string): string {
  // 如果有预定义的友好消息，使用它
  if (ASR_ERROR_MESSAGES[code]) {
    return ASR_ERROR_MESSAGES[code];
  }

  // 根据错误码范围提供通用提示
  if (code >= 1000 && code < 2000) {
    return '录音有问题，请重新尝试';
  }
  if (code >= 2000 && code < 3000) {
    return '网络或服务暂时不可用，请稍后重试';
  }
  if (code >= 3000 && code < 4000) {
    return '服务配置问题，请联系管理员';
  }
  if (code >= 4000 && code < 5000) {
    return '未识别到语音内容，请重新录音';
  }

  // 未知错误，返回通用提示
  return '语音识别失败，请重新录音';
}

interface AsrConfig {
  appId: string;
  token: string;
  cluster: string;
}

interface VoiceRecognitionResult {
  success: boolean;
  text?: string;
  confidence?: number;
  error?: string;
}

/**
 * 获取火山引擎配置
 */
async function getVolcengineConfig(): Promise<AsrConfig | null> {
  // 从环境变量读取
  const appId = process.env.VOLCENGINE_ASR_APP_ID;
  const token = process.env.VOLCENGINE_ACCESS_KEY; // access_key 作为 token
  const cluster = process.env.VOLCENGINE_ASR_CLUSTER || 'volcengine_streaming_common';

  if (appId && token) {
    return { appId, token, cluster };
  }

  // 从应用设置读取
  try {
    const settingsAppId = await getSetting('volcengineAsrAppId');
    const settingsToken = await getSetting('volcengineAccessKey');
    const settingsCluster = await getSetting('volcengineAsrCluster');

    if (settingsAppId && settingsToken) {
      return {
        appId: settingsAppId,
        token: settingsToken,
        cluster: settingsCluster || 'volcengine_streaming_common',
      };
    }
  } catch (error) {
    logger.warn('[ASR] Failed to read settings:', error);
  }

  return null;
}

/**
 * 生成 WebSocket 二进制消息 header
 */
function generateHeader(
  messageType: number,
  messageTypeSpecificFlags: number = NO_SEQUENCE,
  serialization: number = JSON_SERIALIZATION,
  compression: number = GZIP_COMPRESSION
): Buffer {
  // Byte 0: protocol_version(4 bits) | header_size(4 bits)
  const byte0 = (0b0001 << 4) | 0b0001; // version 1, header size = 1 (4 bytes)
  // Byte 1: message_type(4 bits) | message_type_specific_flags(4 bits)
  const byte1 = (messageType << 4) | messageTypeSpecificFlags;
  // Byte 2: serialization_method(4 bits) | message_compression(4 bits)
  const byte2 = (serialization << 4) | compression;
  // Byte 3: reserved
  const byte3 = 0x00;

  return Buffer.from([byte0, byte1, byte2, byte3]);
}

/**
 * 构建 full client request 消息
 */
function buildFullClientRequest(config: AsrConfig, audioFormat: string): Buffer {
  const requestId = crypto.randomUUID();

  const payload = {
    app: {
      appid: config.appId,
      cluster: config.cluster,
      token: config.token,
    },
    user: {
      uid: 'mclaw_desktop_pet',
    },
    request: {
      reqid: requestId,
      nbest: 1,
      workflow: 'audio_in,resample,partition,vad,fe,decode,itn,nlu_punctuate',
      show_language: false,
      show_utterances: true,
      result_type: 'full',
      sequence: 1,
    },
    audio: {
      format: audioFormat,
      rate: 16000,
      language: 'zh-CN',
      bits: 16,
      channel: 1,
      codec: 'raw',
    },
  };

  // 序列化并压缩 payload
  const jsonStr = JSON.stringify(payload);
  const payloadBytes = zlib.gzipSync(Buffer.from(jsonStr));

  // 构建消息: header + payload_size(4 bytes) + payload
  const header = generateHeader(CLIENT_FULL_REQUEST, NO_SEQUENCE, JSON_SERIALIZATION, GZIP_COMPRESSION);
  const payloadSize = Buffer.alloc(4);
  payloadSize.writeUInt32BE(payloadBytes.length, 0);

  return Buffer.concat([header, payloadSize, payloadBytes]);
}

/**
 * 构建 audio only request 消息
 */
function buildAudioOnlyRequest(audioData: Buffer, isLast: boolean): Buffer {
  // 压缩音频数据
  const compressedPayload = zlib.gzipSync(audioData);

  // 构建消息
  const header = generateHeader(
    CLIENT_AUDIO_ONLY_REQUEST,
    isLast ? NEG_SEQUENCE : NO_SEQUENCE,
    NO_SERIALIZATION,
    GZIP_COMPRESSION
  );

  const payloadSize = Buffer.alloc(4);
  payloadSize.writeUInt32BE(compressedPayload.length, 0);

  return Buffer.concat([header, payloadSize, compressedPayload]);
}

/**
 * 解析服务器响应
 */
function parseResponse(data: Buffer): {
  code: number;
  message: string;
  result?: { text: string; confidence: number };
  sequence?: number;
} {
  if (data.length < 4) {
    return { code: -1, message: 'Response too short' };
  }

  // 解析 header
  const headerSize = (data[0] & 0x0f) * 4;
  const messageType = (data[1] >> 4) & 0x0f;
  const serialization = (data[2] >> 4) & 0x0f;
  const compression = data[2] & 0x0f;

  // 错误响应
  if (messageType === SERVER_ERROR_RESPONSE) {
    if (data.length < headerSize + 8) {
      return { code: -1, message: 'Invalid error response' };
    }
    const code = data.readUInt32BE(headerSize);
    const msgSize = data.readUInt32BE(headerSize + 4);
    const message = data.toString('utf8', headerSize + 8, headerSize + 8 + msgSize);
    return { code, message };
  }

  // 完整响应
  if (messageType === SERVER_FULL_RESPONSE || messageType === SERVER_ACK) {
    if (data.length < headerSize + 4) {
      return { code: -1, message: 'Invalid response: missing payload size' };
    }

    let offset = headerSize;
    let sequence: number | undefined;

    // SERVER_ACK 包含 sequence
    if (messageType === SERVER_ACK) {
      sequence = data.readInt32BE(offset);
      offset += 4;
    }

    const payloadSize = data.readUInt32BE(offset);
    offset += 4;

    let payload = data.subarray(offset, offset + payloadSize);

    // 解压
    if (compression === GZIP_COMPRESSION) {
      try {
        payload = zlib.gunzipSync(payload);
      } catch {
        // 解压失败，尝试直接使用
      }
    }

    // 解析 JSON
    if (serialization === JSON_SERIALIZATION) {
      try {
        const json = JSON.parse(payload.toString('utf8'));
        return {
          code: json.code || 1000,
          message: json.message || 'Success',
          sequence: json.sequence ?? sequence,
          result: json.result?.[0] ? {
            text: json.result[0].text,
            confidence: json.result[0].confidence || 0,
          } : undefined,
        };
      } catch (e) {
        return { code: -1, message: `JSON parse error: ${e}` };
      }
    }

    return { code: 1000, message: 'Success', sequence };
  }

  return { code: -1, message: `Unknown message type: ${messageType}` };
}

/**
 * 使用 WebSocket 进行语音识别
 */
function recognizeSpeechWs(audioBuffer: Buffer, config: AsrConfig): Promise<VoiceRecognitionResult> {
  return new Promise((resolve) => {
    // 已转换为 WAV 格式
    const audioFormat = 'wav';

    logger.info(`[ASR] Connecting to ${ASR_WS_URL}...`);
    logger.debug(`[ASR] Config: appId=${config.appId}, cluster=${config.cluster}, format=${audioFormat}`);

    // 使用 token 鉴权
    const headers = {
      'Authorization': `Bearer; ${config.token}`,
    };

    const ws = new WebSocket(ASR_WS_URL, { headers });

    // 在发送请求前设置一个较长的连接超时，确保在网络不佳时有足够时间建立 WebSocket 连接
    const connectTimeout = setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        ws.terminate();
        resolve({ success: false, error: '网络连接超时，请检查网络后重试' });
      }
    }, 15000); // 增加到 15 秒，避免在弱网环境下频繁触发连接超时

    const timeout = setTimeout(() => {
      ws.close();
      resolve({ success: false, error: 'ASR 请求超时，请检查网络或缩短录音时间' });
    }, 60000); // 增加超时时间到 60 秒，以支持更长的音频识别

    let resultText = '';
    let resultConfidence = 0;

    ws.on('open', () => {
      clearTimeout(connectTimeout);
      logger.info('[ASR] WebSocket connected');

      try {
        // 1. 发送 full client request
        const fullRequest = buildFullClientRequest(config, audioFormat);
        ws.send(fullRequest);
        logger.debug('[ASR] Sent full client request');

        // 2. 发送音频数据 (最后一包)
        const audioRequest = buildAudioOnlyRequest(audioBuffer, true);
        ws.send(audioRequest);
        logger.info(`[ASR] Sent audio data: ${audioBuffer.length} bytes`);
      } catch (error) {
        clearTimeout(connectTimeout);
        clearTimeout(timeout);
        ws.close();
        resolve({ success: false, error: `发送请求失败: ${error}` });
      }
    });

    ws.on('message', (data: WebSocket.Data) => {
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as string);
      const response = parseResponse(buffer);

      logger.debug(`[ASR] Response: code=${response.code}, seq=${response.sequence}`);

      if (response.code !== 1000 && response.code !== 0) {
        clearTimeout(connectTimeout);
        clearTimeout(timeout);
        ws.close();
        const friendlyError = mapAsrError(response.code, response.message);
        logger.warn(`[ASR] Error ${response.code}: ${response.message} -> ${friendlyError}`);
        resolve({
          success: false,
          error: friendlyError,
        });
        return;
      }

      if (response.result?.text) {
        resultText = response.result.text;
        resultConfidence = response.result.confidence;
      }

      // sequence 为负数表示最后一包
      if (response.sequence !== undefined && response.sequence < 0) {
        clearTimeout(connectTimeout);
        clearTimeout(timeout);
        ws.close();

        if (resultText) {
          logger.info(`[ASR] Success: "${resultText}" (confidence: ${resultConfidence})`);
          resolve({ success: true, text: resultText, confidence: resultConfidence });
        } else {
          // 未识别到语音内容
          logger.warn('[ASR] No speech detected');
          resolve({ success: false, error: '未检测到语音内容，请重新录音' });
        }
      }
    });

    ws.on('error', (error) => {
      clearTimeout(connectTimeout);
      clearTimeout(timeout);
      logger.error('[ASR] WebSocket error:', error);
      
      // 如果连接尚未建立就被关闭，可能是网络超时或握手失败
      if (error.message && error.message.includes('closed before the connection was established')) {
        resolve({ success: false, error: '网络连接超时或被拒绝，请稍后重试' });
        return;
      }
      
      // 其他网络连接错误，提供用户友好的提示
      resolve({ success: false, error: '网络连接失败，请检查网络后重试' });
    });

    ws.on('close', (code, reason) => {
      clearTimeout(connectTimeout);
      clearTimeout(timeout);
      logger.info(`[ASR] WebSocket closed: ${code} ${reason}`);
    });
  });
}

/**
 * 调用 ASR API
 */
async function recognizeSpeech(audioBuffer: Buffer, config: AsrConfig): Promise<VoiceRecognitionResult> {
  logger.info(`[ASR] Audio size: ${audioBuffer.length} bytes`);
  // 前端直接录制 WAV 格式，无需转换
  return recognizeSpeechWs(audioBuffer, config);
}

/**
 * 注册语音识别 IPC 处理器
 */
export function registerVoiceRecognitionHandlers(): void {
  ipcMain.handle('voice:recognize', async (_, audioBase64: string) => {
    try {
      const config = await getVolcengineConfig();
      if (!config) {
        logger.warn('[ASR] Not configured');
        return { success: false, error: '语音识别服务未配置，请联系管理员' };
      }

      const audioBuffer = Buffer.from(audioBase64, 'base64');

      if (audioBuffer.length > 10 * 1024 * 1024) {
        return { success: false, error: '录音时间太长，请缩短录音' };
      }

      if (audioBuffer.length < 1024) {
        return { success: false, error: '录音时间太短，请多说话' };
      }

      return await recognizeSpeech(audioBuffer, config);
    } catch (error) {
      logger.error('[ASR] Handler error:', error);
      return { success: false, error: '语音识别出错，请重新录音' };
    }
  });

  ipcMain.handle('voice:checkConfig', async () => {
    const config = await getVolcengineConfig();
    return {
      configured: !!config,
      hasAppId: !!config?.appId,
      hasToken: !!config?.token,
    };
  });

  logger.info('[ASR] Voice recognition handlers registered');
}