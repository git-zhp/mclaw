/**
 * OpenClaw 执行监控 Hook
 * 用于桌面宠物语音识别后的 OpenClaw 任务执行和状态监控
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { invokeIpc } from '@/lib/api-client';
import { PET_CONFIG } from './constants';

export interface ProcessingNode {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  duration?: number;
}

export interface UseOpenClawRunnerOptions {
  sessionKey?: string;
  onComplete?: (response?: string) => void;
  onError?: (error: string) => void;
  onNodeUpdate?: (nodes: ProcessingNode[]) => void;
  onStateChange?: (state: 'started' | 'delta' | 'final' | 'error' | 'aborted') => void;
  timeout?: number; // 超时时间(ms)，默认使用 PET_CONFIG
}

export interface UseOpenClawRunnerReturn {
  sendMessage: (text: string) => Promise<void>;
  isProcessing: boolean;
  nodes: ProcessingNode[];
  response: string | null;
  abort: () => void;
  reset: () => void;
}

// 工具调用状态映射
type ToolStatus = 'pending' | 'running' | 'completed' | 'error';

interface ToolCallInfo {
  id: string;
  name: string;
  status: ToolStatus;
}

/**
 * 从消息中提取工具调用信息
 */
function extractToolCalls(message: unknown): ToolCallInfo[] {
  if (!message || typeof message !== 'object') return [];

  const msg = message as Record<string, unknown>;
  const toolCalls = msg.toolCalls as Array<Record<string, unknown>> | undefined;
  if (!toolCalls || !Array.isArray(toolCalls)) return [];

  return toolCalls.map(tc => {
    const func = tc.function as Record<string, unknown> | undefined;
    return {
      id: String(tc.id || tc.toolCallId || ''),
      name: String(tc.name || func?.name || 'unknown'),
      status: (tc.status || 'pending') as ToolStatus,
    };
  });
}

/**
 * 从消息中提取响应文本
 * 用于显示给用户
 */
export function extractResponseText(message: unknown): string {
  if (!message || typeof message !== 'object') return '';

  const msg = message as Record<string, unknown>;
  const content = msg.content;

  // 字符串内容直接返回
  if (typeof content === 'string') {
    return content;
  }

  // 数组内容提取文本块
  if (Array.isArray(content)) {
    return content
      .filter((b: { type?: string; text?: string }) => b.type === 'text' && b.text)
      .map((b: { text?: string }) => b.text)
      .join('\n');
  }

  return '';
}

/**
 * 截断文本以适合显示
 */
export function truncateResponseText(text: string, maxLength: number = PET_CONFIG.resultDisplay.maxTextLength): string {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

/**
 * OpenClaw 执行监控 Hook
 * 监听 Gateway 消息事件，更新处理节点状态
 */
export function useOpenClawRunner(options: UseOpenClawRunnerOptions = {}): UseOpenClawRunnerReturn {
  const {
    // 使用 PET_CONFIG 中的 sessionKey 作为默认值，确保与配置一致
    sessionKey = PET_CONFIG.openclaw.sessionKey,
    onComplete,
    onError,
    onNodeUpdate,
    onStateChange,
    timeout = PET_CONFIG.openclaw.timeout,
  } = options;

  const [isProcessing, setIsProcessing] = useState(false);
  const [nodes, setNodes] = useState<ProcessingNode[]>([]);
  const [response, setResponse] = useState<string | null>(null);

  const runIdRef = useRef<string | null>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // 清理资源
  const cleanup = useCallback(() => {
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
  }, []);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  // 处理 Gateway 消息
  const handleGatewayMessage = useCallback((_event: unknown, data: Record<string, unknown>) => {
    const eventRunId = data.runId as string | undefined;
    const eventSessionKey = data.sessionKey as string | undefined;

    // 如果消息有 runId，检查是否匹配（使用 ref 避免闭包问题）
    if (eventRunId && runIdRef.current && eventRunId !== runIdRef.current) {
      return;
    }

    // 如果消息有 sessionKey，检查是否匹配
    if (eventSessionKey && eventSessionKey !== sessionKey) {
      return;
    }

    // 检查是否正在处理（通过 runIdRef 判断，避免闭包问题）
    if (!runIdRef.current && !eventRunId) {
      return;
    }

    // 重置超时定时器，只要有活动就说明还没死
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = setTimeout(() => {
        console.warn('[OpenClawRunner] Timeout after activity');
        cleanup();
        setIsProcessing(false);
        onError?.('请求超时');
      }, timeout);
    }

    const state = data.state as string;
    const message = data.message;

    console.log('[OpenClawRunner] Event:', state, data);

    // 更新状态
    onStateChange?.(state as UseOpenClawRunnerOptions['onStateChange'] extends (s: infer S) => void ? S : never);

    // 提取并更新工具调用节点
    const toolCalls = extractToolCalls(message);
    if (toolCalls.length > 0) {
      const newNodes: ProcessingNode[] = toolCalls.map(tc => ({
        id: tc.id || crypto.randomUUID(),
        name: tc.name,
        status: tc.status,
      }));
      setNodes(newNodes);
      onNodeUpdate?.(newNodes);
    }

    // 处理不同状态
    switch (state) {
      case 'started':
        // 任务开始
        runIdRef.current = data.runId as string;
        break;

      case 'delta':
        // 正在流式输出
        if (message && typeof message === 'object') {
          const msg = message as Record<string, unknown>;
          const content = msg.content;
          if (typeof content === 'string') {
            setResponse(prev => (prev || '') + content);
          } else if (Array.isArray(content)) {
            const textContent = content
              .filter((b: { type?: string; text?: string }) => b.type === 'text' && b.text)
              .map((b: { text?: string }) => b.text)
              .join('');
            if (textContent) {
              setResponse(prev => (prev || '') + textContent);
            }
          }
        }
        break;

      case 'final': {
        // 任务完成
        cleanup();
        setIsProcessing(false);
        setNodes([]); // 清空节点

        // 提取最终响应文本
        let finalResponse = '';
        if (message && typeof message === 'object') {
          const msg = message as Record<string, unknown>;
          const content = msg.content;
          if (typeof content === 'string') {
            finalResponse = content;
          } else if (Array.isArray(content)) {
            finalResponse = content
              .filter((b: { type?: string; text?: string }) => b.type === 'text' && b.text)
              .map((b: { text?: string }) => b.text)
              .join('\n');
          }
        }

        setResponse(finalResponse || response);
        onComplete?.(finalResponse || response || undefined);
        break;
      }

      case 'error': {
        // 任务错误
        cleanup();
        setIsProcessing(false);
        const errorMsg = String(data.errorMessage || data.error || '处理失败');
        console.error('[OpenClawRunner] Error:', errorMsg);
        onError?.(errorMsg);
        break;
      }

      case 'aborted':
        // 任务被中止
        cleanup();
        setIsProcessing(false);
        break;
    }
  }, [sessionKey, response, onComplete, onError, onNodeUpdate, onStateChange, cleanup, timeout]);

  // 发送消息到 OpenClaw
  const sendMessage = useCallback(async (text: string) => {
    if (isProcessing) {
      console.warn('[OpenClawRunner] Already processing');
      return;
    }

    if (!text.trim()) {
      onError?.('消息不能为空');
      return;
    }

    try {
      setIsProcessing(true);
      setNodes([]);
      setResponse(null);
      runIdRef.current = null;

      console.log('[OpenClawRunner] Sending message:', text.substring(0, 100));

      // 订阅 Gateway 消息事件
      if (window.electron?.ipcRenderer?.on) {
        const unsub = window.electron.ipcRenderer.on(
          'gateway:message',
          handleGatewayMessage as (...args: unknown[]) => void
        );
        if (unsub) {
          unsubscribeRef.current = unsub;
        }
      }

      // 设置超时
      timeoutTimerRef.current = setTimeout(() => {
        console.warn('[OpenClawRunner] Timeout');
        cleanup();
        setIsProcessing(false);
        onError?.('请求超时');
      }, timeout);

      // 调用 Gateway RPC 发送消息
      const result = await invokeIpc('chat:sendWithMedia', {
        sessionKey,
        message: text,
        deliver: false,
        idempotencyKey: crypto.randomUUID(),
      }) as {
        success: boolean;
        error?: string;
        result?: { runId?: string };
      };

      if (!result.success) {
        throw new Error(result.error || '发送失败');
      }

      console.log('[OpenClawRunner] Message sent:', result);

      // 保存 runId 用于后续事件匹配
      if (result.result?.runId) {
        runIdRef.current = result.result.runId;
      }

    } catch (error) {
      cleanup();
      setIsProcessing(false);
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('[OpenClawRunner] Send failed:', errorMsg);
      onError?.(errorMsg);
    }
  }, [isProcessing, sessionKey, timeout, handleGatewayMessage, cleanup, onError]);

  // 中止当前执行
  const abort = useCallback(() => {
    if (!isProcessing) return;

    console.log('[OpenClawRunner] Aborting...');

    // 发送中止请求
    if (runIdRef.current) {
      invokeIpc('gateway:rpc', 'chat.abort', { runId: runIdRef.current }).catch(err => {
        console.warn('[OpenClawRunner] Abort request failed:', err);
      });
    }

    cleanup();
    setIsProcessing(false);
    setNodes([]);
  }, [isProcessing, cleanup]);

  // 重置状态
  const reset = useCallback(() => {
    cleanup();
    setIsProcessing(false);
    setNodes([]);
    setResponse(null);
    runIdRef.current = null;
  }, [cleanup]);

  return {
    sendMessage,
    isProcessing,
    nodes,
    response,
    abort,
    reset,
  };
}