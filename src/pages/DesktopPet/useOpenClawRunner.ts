/**
 * OpenClaw 执行监控 Hook
 * 用于桌面宠物语音识别后的 OpenClaw 任务执行和状态监控
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { invokeIpc } from '@/lib/api-client';
import { subscribeHostEvent } from '@/lib/host-events';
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
    // 桌面宠物独立会话，避免与主窗口冲突
    sessionKey = 'agent:main:pet',
    onComplete,
    onError,
    onNodeUpdate,
    onStateChange,
    timeout = 120000,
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

  // 重置超时定时器
  const resetTimeout = useCallback(() => {
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
    }
    timeoutTimerRef.current = setTimeout(() => {
      console.warn('[OpenClawRunner] Timeout');
      cleanup();
      setIsProcessing(false);
      onError?.('请求超时');
    }, timeout);
  }, [cleanup, onError, timeout]);

  // 使用 ref 保持最新的回调
  const callbacksRef = useRef({ onComplete, onError, onStateChange, onNodeUpdate });
  useEffect(() => {
    callbacksRef.current = { onComplete, onError, onStateChange, onNodeUpdate };
  }, [onComplete, onError, onStateChange, onNodeUpdate]);

  // 处理 Gateway 消息
  const handleGatewayMessage = useCallback((_event: unknown, data: Record<string, unknown>) => {
    console.log('[OpenClawRunner] Received gateway message:', { 
      hasError: !!data.error, 
      state: data.state, 
      phase: data.phase,
      runId: data.runId || (data.message as any)?.runId
    });

    // 检查是否有错误
    if (data.error) {
      console.error('[OpenClawRunner] Received error from gateway:', data.error);
      cleanup();
      setIsProcessing(false);
      setNodes([]);
      callbacksRef.current.onError?.(String(data.error));
      return;
    }

    // 如果消息有 runId，检查是否匹配（使用 ref 避免闭包问题）
    // 注意：从 Gateway 接收到的事件可能包装在不同的结构中
    const eventRunId = (data.runId || (data.message && typeof data.message === 'object' && (data.message as Record<string, unknown>).runId)) as string | undefined;
    const eventSessionKey = (data.sessionKey || (data.message && typeof data.message === 'object' && (data.message as Record<string, unknown>).sessionKey)) as string | undefined;

    // 如果消息有 sessionKey，检查是否匹配
    if (eventSessionKey && eventSessionKey !== sessionKey) {
      console.log(`[OpenClawRunner] Ignored event (sessionKey mismatch): eventSessionKey=${eventSessionKey}, expected=${sessionKey}`);
      return;
    }

    // 如果消息有 runId，检查是否匹配（使用 ref 避免闭包问题）
    if (eventRunId && runIdRef.current && eventRunId !== runIdRef.current) {
      console.log(`[OpenClawRunner] Ignored event (runId mismatch): eventRunId=${eventRunId}, expected=${runIdRef.current}`);
      return;
    }

    // 检查是否正在处理（通过 runIdRef 判断，避免闭包问题）
    if (!runIdRef.current && !eventRunId) {
      console.log('[OpenClawRunner] Ignored event: Not processing and no eventRunId found');
      return;
    }

    // 收到任何相关消息，重置超时定时器
    resetTimeout();

    // 提取消息和状态，与 gateway store 的归一化逻辑保持一致
    // 注意：Gateway 发来的事件结构可能是：
    // 1. { runId: "...", sessionKey: "...", state: "started" }
    // 2. { message: { role: "...", content: "...", toolCalls: [...] }, runId: "..." } (缺少 state 的 delta)
    // 3. { state: "final", message: ... }
    let state = data.state as string;
    let message = data.message;

    // 如果原生事件没有 state，但有 message 或者是对象
    if (!state) {
      const payload = ('message' in data && typeof data.message === 'object')
        ? data.message as Record<string, unknown>
        : data;
      
      if (payload.state) {
        state = payload.state as string;
        message = payload;
      } else if (data.phase === 'completed' || data.phase === 'done' || data.phase === 'finished') {
        state = 'final';
        message = payload;
      } else {
        // 如果没有明确的状态，但包含了 message 数据，我们需要根据场景推断
        // 对于正在流式输出的情况，通常是 delta
        state = 'delta';
        message = payload;
      }
    }

    console.log(`[OpenClawRunner] Processed state: ${state}`);

    // 提取并更新工具调用节点
    const toolCalls = extractToolCalls(message);
    if (toolCalls.length > 0) {
      const newNodes: ProcessingNode[] = toolCalls.map(tc => ({
        id: tc.id || crypto.randomUUID(),
        name: tc.name,
        status: tc.status,
      }));
      setNodes(newNodes);
      callbacksRef.current.onNodeUpdate?.(newNodes);
    }

    switch (state) {
      case 'started':
        runIdRef.current = data.runId as string;
        callbacksRef.current.onStateChange?.('started' as any);
        break;

      case 'delta':
        if (message && typeof message === 'object') {
          const msg = message as Record<string, unknown>;
          const content = msg.content;
          
          if (typeof content === 'string') {
            setResponse(prev => (prev || '') + content);
          } else if (Array.isArray(content)) {
            // 处理复杂内容块...
            const textBlocks = content.filter((b: { type?: string }) => b.type === 'text');
            if (textBlocks.length > 0) {
              const textContent = textBlocks.map((b: { text?: string }) => b.text || '').join('');
              if (textContent) {
                setResponse(prev => (prev || '') + textContent);
              }
            }
          }
        }
        
        // 如果我们还没收到 started，但收到了 delta，自动转换状态
        setIsProcessing(prev => {
          if (!prev) {
            console.log('[OpenClawRunner] Auto-transitioning to working on delta');
            callbacksRef.current.onStateChange?.('started' as any);
            return true;
          }
          return prev;
        });
        callbacksRef.current.onStateChange?.('delta' as any);
        break;

      case 'final': {
        console.log('[OpenClawRunner] Processing final state');
        cleanup();
        setIsProcessing(false);
        setNodes([]);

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

        // 即使没有新的 finalResponse，只要 state 是 final 就表示完成了
        setResponse(prev => {
          const res = finalResponse || prev || '';
          console.log('[OpenClawRunner] Calling onComplete with:', res.substring(0, 30));
          callbacksRef.current.onComplete?.(res);
          return res;
        });
        callbacksRef.current.onStateChange?.('final');
        break;
      }

      case 'error':
      case 'aborted':
      case 'cancelled': {
        cleanup();
        setIsProcessing(false);
        setNodes([]);
        callbacksRef.current.onStateChange?.(state as any);
        if (state === 'error') {
          callbacksRef.current.onError?.(String(data.errorMessage || data.error || '处理失败'));
        }
        break;
      }
    }
  }, [sessionKey, cleanup, resetTimeout]);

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
      // 使用统一的 subscribeHostEvent 替代原生的 ipcRenderer.on，
      // 这不仅与主界面的实现（gateway.ts）保持一致，还能自动处理生命周期清理。
      const unsubChat = subscribeHostEvent<{ method?: string; params?: Record<string, unknown> } | Record<string, unknown>>(
        'gateway:chat-message',
        (payload) => {
          handleGatewayMessage(null, payload as Record<string, unknown>);
        }
      );
      
      const unsubNotif = subscribeHostEvent<{ method?: string; params?: Record<string, unknown> }>(
        'gateway:notification',
        (payload) => {
          if (payload && payload.method === 'agent' && payload.params) {
            handleGatewayMessage(null, payload.params);
          }
        }
      );

      if (unsubChat && unsubNotif) {
        console.log('[OpenClawRunner] Gateway event listeners registered via subscribeHostEvent');
        unsubscribeRef.current = () => {
          console.log('[OpenClawRunner] Unsubscribing gateway events');
          unsubChat();
          unsubNotif();
        };
      } else {
        console.warn('[OpenClawRunner] Failed to register gateway event listeners');
      }

      // 设置初始超时
      resetTimeout();

      // 调用 Gateway RPC 发送消息
      // 使用最原生的 IPC 通道，与主聊天界面的文本发送逻辑完全对齐
      let runId = undefined;
      
      try {
        const rpcResult = await invokeIpc<{ success?: boolean; result?: { runId?: string }; runId?: string; error?: string }>('gateway:rpc', 'chat.send', {
          sessionKey,
          message: text,
          deliver: false,
          idempotencyKey: crypto.randomUUID(),
        }, 120000);
        
        if (rpcResult && rpcResult.success === false) {
          throw new Error(rpcResult.error || '请求失败');
        }

        if (rpcResult) {
          if (rpcResult.result?.runId) {
            runId = rpcResult.result.runId;
          } else if (rpcResult.runId) {
            runId = rpcResult.runId;
          }
        }
      } catch (err) {
        console.error('[OpenClawRunner] Failed to send message via gateway:rpc', err);
        throw err;
      }

      console.log(`[OpenClawRunner] Message sent, extracted runId: ${runId || 'none'}`);

      // 保存 runId 用于后续事件匹配
      if (runId) {
        runIdRef.current = runId;
      } else {
        console.warn('[OpenClawRunner] Failed to extract runId from result');
      }

    } catch (error) {
      cleanup();
      setIsProcessing(false);
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('[OpenClawRunner] Send failed:', errorMsg);
      onError?.(errorMsg);
    }
  }, [isProcessing, sessionKey, handleGatewayMessage, cleanup, onError, resetTimeout]);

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