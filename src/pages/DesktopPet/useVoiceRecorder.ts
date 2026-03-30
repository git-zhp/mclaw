/**
 * 语音录制 Hook
 * 封装浏览器录音功能，用于桌面宠物语音识别
 * 直接录制 WAV 格式（火山引擎 ASR 要求）
 */

import { useState, useRef, useCallback, useEffect } from 'react';

export interface UseVoiceRecorderOptions {
  onRecordingStart?: () => void;
  onRecordingEnd?: (audioBlob: Blob, duration: number) => void;
  onError?: (error: Error) => void;
  maxDuration?: number; // 最大录音时长(ms)，默认 60 秒
  minDuration?: number; // 最小录音时长(ms)，默认 500ms
}

export interface UseVoiceRecorderReturn {
  isRecording: boolean;
  isSupported: boolean;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  cancelRecording: () => void;
  duration: number;
  audioBlob: Blob | null;
}

/**
 * 将 AudioBuffer 编码为 WAV 格式
 */
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = 1; // 单声道
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;

  const data = buffer.getChannelData(0); // 只取第一个声道
  const dataLength = data.length * (bitDepth / 8);
  const bufferLength = 44 + dataLength;
  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);

  // WAV header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true); // byte rate
  view.setUint16(32, numChannels * (bitDepth / 8), true); // block align
  view.setUint16(34, bitDepth, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  // Write audio data
  let offset = 44;
  for (let i = 0; i < data.length; i++) {
    const sample = Math.max(-1, Math.min(1, data[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    offset += 2;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * 语音录制 Hook
 * 使用 AudioWorklet 直接录制 WAV 格式
 */
export function useVoiceRecorder(options: UseVoiceRecorderOptions = {}): UseVoiceRecorderReturn {
  const {
    onRecordingStart,
    onRecordingEnd,
    onError,
    maxDuration = 60000,
    minDuration = 500,
  } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const startTimeRef = useRef<number>(0);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 检查浏览器是否支持录音
  const isSupported = typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices !== 'undefined' &&
    typeof AudioContext !== 'undefined';

  // 清理资源
  const cleanup = useCallback(() => {
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    chunksRef.current = [];
  }, []);

  // 组件卸载时清理
  useEffect(() => {
    return () => cleanup();
  }, [cleanup]);

  // 停止录音并处理结果
  const stopRecording = useCallback(() => {
    if (!audioContextRef.current || !isRecording) return;

    const recordedDuration = Date.now() - startTimeRef.current;

    // 收集所有音频数据
    const chunks = chunksRef.current;
    cleanup();

    // 检查最小时长
    if (recordedDuration < minDuration) {
      console.log(`[VoiceRecorder] Recording too short: ${recordedDuration}ms < ${minDuration}ms`);
      setAudioBlob(null);
      setDuration(0);
      setIsRecording(false);
      return;
    }

    // 合并音频数据
    if (chunks.length === 0) {
      setAudioBlob(null);
      setDuration(0);
      setIsRecording(false);
      return;
    }

    // 计算总长度
    let totalLength = 0;
    for (const chunk of chunks) {
      totalLength += chunk.length;
    }

    // 创建合并后的 Float32Array
    const mergedData = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      mergedData.set(chunk, offset);
      offset += chunk.length;
    }

    // 创建 AudioBuffer
    const audioContext = new AudioContext({ sampleRate: 16000 });
    const audioBuffer = audioContext.createBuffer(1, mergedData.length, 16000);
    audioBuffer.copyToChannel(mergedData, 0);
    audioContext.close();

    // 转换为 WAV
    const wavBlob = audioBufferToWav(audioBuffer);
    setAudioBlob(wavBlob);
    setDuration(recordedDuration);
    setIsRecording(false);

    console.log(`[VoiceRecorder] Recording stopped: ${recordedDuration}ms, ${wavBlob.size} bytes`);
    onRecordingEnd?.(wavBlob, recordedDuration);
  }, [isRecording, minDuration, cleanup, onRecordingEnd]);

  // 取消录音（不触发回调）
  const cancelRecording = useCallback(() => {
    cleanup();
    setAudioBlob(null);
    setDuration(0);
    setIsRecording(false);
  }, [cleanup]);

  // 开始录音
  const startRecording = useCallback(async () => {
    if (!isSupported) {
      onError?.(new Error('浏览器不支持录音功能'));
      return;
    }

    if (isRecording) {
      console.warn('[VoiceRecorder] Already recording');
      return;
    }

    try {
      // 请求麦克风权限
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
          channelCount: 1,
        },
      });

      streamRef.current = stream;

      // 创建 AudioContext
      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;

      // 创建音频源
      const source = audioContext.createMediaStreamSource(stream);
      sourceRef.current = source;

      // 创建 ScriptProcessor (虽然已废弃，但兼容性更好)
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      chunksRef.current = [];

      // 收集音频数据
      processor.onaudioprocess = (event) => {
        const inputData = event.inputBuffer.getChannelData(0);
        // 复制数据
        chunksRef.current.push(new Float32Array(inputData));
      };

      // 连接节点
      source.connect(processor);
      processor.connect(audioContext.destination);

      startTimeRef.current = Date.now();
      setIsRecording(true);
      setAudioBlob(null);
      setDuration(0);

      // 更新录音时长
      durationIntervalRef.current = setInterval(() => {
        setDuration(Date.now() - startTimeRef.current);
      }, 100);

      // 设置最大时长定时器
      maxDurationTimerRef.current = setTimeout(() => {
        console.log('[VoiceRecorder] Max duration reached, stopping...');
        stopRecording();
      }, maxDuration);

      console.log('[VoiceRecorder] Recording started (WAV 16kHz mono)');
      onRecordingStart?.();

    } catch (error) {
      console.error('[VoiceRecorder] Failed to start recording:', error);
      cleanup();

      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          onError?.(new Error('请允许麦克风权限'));
        } else if (error.name === 'NotFoundError') {
          onError?.(new Error('未找到麦克风设备'));
        } else {
          onError?.(error);
        }
      } else {
        onError?.(new Error(String(error)));
      }
    }
  }, [isSupported, isRecording, maxDuration, cleanup, stopRecording, onRecordingStart, onError]);

  return {
    isRecording,
    isSupported,
    startRecording,
    stopRecording,
    cancelRecording,
    duration,
    audioBlob,
  };
}