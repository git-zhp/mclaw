/**
 * Desktop Pet Page
 * 桌面宠物页面 - 显示可爱的螃蟹机器人动画
 * 支持语音识别和 OpenClaw 执行
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { invokeIpc, sendIpc } from '@/lib/api-client';
import { usePetStateMachine } from './usePetStateMachine';
import { useAnimationFrame } from './useAnimationFrame';
import { usePetMovement } from './usePetMovement';
import { useIdleDialog } from './useIdleDialog';
import { useVoiceRecorder } from './useVoiceRecorder';
import { useOpenClawRunner, truncateResponseText } from './useOpenClawRunner';
import { ProcessingNodeDisplay, VoiceRecognitionIndicator, StatusMessage } from './ProcessingNode';
import { PET_CONFIG } from './constants';
import type { VoiceStatus } from './types';
import { markPetWelcomeShown, preparePetGreetingContext, recordPetTaskCompletion, selectPetGreeting } from './greeting-library';

type PetSpeechTone = 'success' | 'error' | 'info';

interface ActiveSpeech {
  sessionId: string;
  text: string;
  tone: PetSpeechTone;
}

const DesktopPet: React.FC = () => {
  const { state, transition, isAnimationLocked, pauseDuration } = usePetStateMachine();
  const [isHovered, setIsHovered] = useState(false);
  // 状态消息
  const [statusMessage, setStatusMessage] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);
  const [activeSpeech, setActiveSpeech] = useState<ActiveSpeech | null>(null);
  const greetingContextRef = useRef(preparePetGreetingContext());

  // 语音识别状态
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle');
  const [recognizedText, setRecognizedText] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // 拖拽相关（右键拖动）
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const [dragTiltAngle, setDragTiltAngle] = useState(0);
  const [isLanding, setIsLanding] = useState(false);

  // 左键长按相关
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const pressStartTimeRef = useRef<number>(0);
  const isWaitingLongPressRef = useRef(false); // 用户正在等待长按触发

  const [isStreamingResponse, setIsStreamingResponse] = useState(false);

  // 待发送的消息
  const pendingMessageRef = useRef<string | null>(null);
  // 录音是否被取消的标记
  const voiceCancelledRef = useRef(false);
  const activeSpeechSessionRef = useRef<string | null>(null);

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const runSpeech = useCallback(async (
    text: string,
    tone: PetSpeechTone = 'info',
    options?: { holdDurationMs?: number; typingSpeedMs?: number }
  ) => {
    if (document.hidden || document.visibilityState === 'hidden') return;
    
    const message = truncateResponseText(text, tone === 'success' ? PET_CONFIG.resultDisplay.maxTextLength : 120);
    if (!message.trim()) return;

    const sessionId = crypto.randomUUID();
    activeSpeechSessionRef.current = sessionId;
    setActiveSpeech({ sessionId, text: message, tone });
    transition('speech-start');

    try {
      await invokeIpc('pet:showResultBubble', {
        sessionId,
        text: message,
        type: tone,
        duration: Math.max(PET_CONFIG.idleDialogDuration + 6000, message.length * 100),
        typingSpeedMs: options?.typingSpeedMs ?? (message.length > 28 ? 45 : 60),
        holdDurationMs: options?.holdDurationMs ?? (tone === 'success' ? 4000 : 3500),
      });
    } catch {
      if (activeSpeechSessionRef.current === sessionId) {
        activeSpeechSessionRef.current = null;
        setActiveSpeech(null);
        transition('speech-complete');
      }
      setStatusMessage({ type: tone, message });
    }
  }, [transition]);

  // 清除长按计时器
  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // 清除停留计时器
  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  // 动画播放完成回调
  const handleAnimationComplete = useCallback(() => {
    console.log(`[DesktopPet] handleAnimationComplete triggered for state: ${stateRef.current}`);
    transition('animation-complete');
  }, [transition]);

  // 帧动画
  const { frameUrl, isLoaded } = useAnimationFrame({
    state,
    onAnimationComplete: handleAnimationComplete,
  });

  // 移动逻辑
  usePetMovement({
    state,
    onHitLeftBoundary: useCallback(() => transition('hit-left-boundary'), [transition]),
    onHitRightBoundary: useCallback(() => transition('hit-right-boundary'), [transition]),
    onRandomPause: useCallback(() => transition('random-pause'), [transition]),
    onRandomResume: useCallback(() => transition('random-resume'), [transition]),
    isInteractingRef: isWaitingLongPressRef,
  });

  // 空闲对话逻辑
  useIdleDialog({
    state,
    onTriggerDialog: useCallback((text: string) => {
      void runSpeech(text, 'info');
    }, [runSpeech]),
    onTriggerGreet: useCallback(() => {}, []),
  });

  useEffect(() => {
    const context = greetingContextRef.current;
    if (!context.shouldWelcome || activeSpeechSessionRef.current) return;

    const welcomeTimer = window.setTimeout(() => {
      markPetWelcomeShown();
      void runSpeech(selectPetGreeting('welcome', context), 'info', { holdDurationMs: 4000 });
    }, 900);

    return () => window.clearTimeout(welcomeTimer);
  }, [runSpeech]);

  useEffect(() => {
    const unsubscribe = window.electron?.ipcRenderer?.on?.('pet:speech-finished', (payload) => {
      const sessionId = typeof payload === 'object' && payload && 'sessionId' in payload
        ? String((payload as { sessionId?: string }).sessionId || '')
        : '';
      if (!sessionId || activeSpeechSessionRef.current !== sessionId) return;
      activeSpeechSessionRef.current = null;
      setActiveSpeech(null);
      transition('speech-complete');
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [transition]);

  useEffect(() => {
    const handleSpeechEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; type?: PetSpeechTone; holdDurationMs?: number; typingSpeedMs?: number }>).detail;
      if (!detail?.text) return;
      void runSpeech(detail.text, detail.type || 'info', {
        holdDurationMs: detail.holdDurationMs,
        typingSpeedMs: detail.typingSpeedMs,
      });
    };

    const handleTransitionEvent = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail) return;
      transition(detail as Parameters<typeof transition>[0]);
    };

    window.addEventListener('pet:test-trigger-speech', handleSpeechEvent as EventListener);
    window.addEventListener('pet:test-transition', handleTransitionEvent as EventListener);

    return () => {
      window.removeEventListener('pet:test-trigger-speech', handleSpeechEvent as EventListener);
      window.removeEventListener('pet:test-transition', handleTransitionEvent as EventListener);
    };
  }, [runSpeech, transition]);

  // OpenClaw 执行
  const { sendMessage: sendToOpenClaw, isProcessing, nodes } = useOpenClawRunner({
    sessionKey: PET_CONFIG.openclaw.sessionKey,
    timeout: PET_CONFIG.openclaw.timeout,
    onComplete: (response) => {
      console.log('[DesktopPet] OpenClaw onComplete triggered', { response: response?.substring(0, 30) });
      setIsStreamingResponse(false);
      transition('openclaw-completed');
      const context = recordPetTaskCompletion();
      const resultText = truncateResponseText(response || '', PET_CONFIG.resultDisplay.maxTextLength);
      const speechText = selectPetGreeting('task-complete', context, { resultText });
      
      // 延迟触发说话，等待 complete 动画播放完毕（约 0.9 秒）
      setTimeout(() => {
        console.log('[DesktopPet] Triggering runSpeech after complete animation delay');
        void runSpeech(speechText, 'success', { holdDurationMs: 3500, typingSpeedMs: 30 });
      }, 900);
      
      setStatusMessage({ type: 'success', message: '任务完成' });
      setTimeout(() => setStatusMessage(null), 3000);
    },
    onError: (error) => {
      setIsStreamingResponse(false);
      setStatusMessage({ type: 'error', message: error });
      transition('openclaw-error');
    },
    onStateChange: (runnerState) => {
      if (runnerState === 'delta') {
        setIsStreamingResponse(true);
      } else if (runnerState === 'started') {
        setIsStreamingResponse(false);
      }
    },
  });

  // 发送待处理消息（sending 状态下发送，然后转换到 working）
  useEffect(() => {
    if (pendingMessageRef.current && state === 'sending') {
      const msg = pendingMessageRef.current;
      pendingMessageRef.current = null;
      transition('send-started');
      sendToOpenClaw(msg);
    }
  }, [state, sendToOpenClaw, transition]);

  // 语音录制
  const { isRecording, startRecording, stopRecording, duration: recordingDuration } = useVoiceRecorder({
    maxDuration: PET_CONFIG.voiceRecognition.maxDuration,
    minDuration: PET_CONFIG.voiceRecognition.minDuration,
    onRecordingStart: () => {
      console.log('[Pet] Voice recording started');
      voiceCancelledRef.current = false; // 重置取消标记
      setVoiceStatus('recording');
      setRecognizedText(null);
      setVoiceError(null);
    },
    onRecordingEnd: async (audioBlob, duration) => {
      console.log(`[Pet] Voice recording ended: ${duration}ms`);

      // 检查是否被取消（用户鼠标离开窗口）
      if (voiceCancelledRef.current) {
        console.log('[Pet] Voice recording was cancelled, skipping ASR');
        voiceCancelledRef.current = false; // 重置标记
        return;
      }

      // 检查是否太短
      if (duration < PET_CONFIG.voiceRecognition.minDuration) {
        setVoiceStatus('error');
        setVoiceError('录音时间太短，请长按 1 秒以上');
        transition('voice-error');
        setTimeout(() => setVoiceStatus('idle'), 5000);
        return;
      }

      // 发送到 ASR 识别
      setVoiceStatus('recognizing');
      try {
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64 = (reader.result as string).split(',')[1];
            const result = await invokeIpc('voice:recognize', base64) as {
              success: boolean;
              text?: string;
              error?: string;
            };

            if (result.success && result.text) {
              console.log(`[Pet] Voice recognized: "${result.text}"`);

              // 使用独立的外部气泡窗口显示确认状态，避免文字过长挡住宠物
              transition('voice-recognized');
              setVoiceStatus('confirming');
              
              const confirmResult = await invokeIpc('pet:showSpeechBubble', result.text) as { confirmed: boolean; text: string };
              
              if (confirmResult.confirmed) {
                console.log(`[Pet] User confirmed via bubble: "${confirmResult.text}"`);
                setVoiceStatus('success');
                setRecognizedText(confirmResult.text);
                pendingMessageRef.current = confirmResult.text;
                transition('confirm-send');
                setTimeout(() => {
                  setRecognizedText(null);
                  setVoiceStatus('idle');
                }, 1500);
              } else {
                setVoiceStatus('cancelled');
                transition('voice-cancel');
                setTimeout(() => setVoiceStatus('idle'), 1500);
              }
            } else {
              console.error('[Pet] Voice recognition failed:', result.error);
              setVoiceStatus('error');
              setVoiceError(result.error || '语音识别失败，请重新录音');
              transition('voice-error');
              setTimeout(() => setVoiceStatus('idle'), 5000);
            }
          } catch (error) {
            console.error('[Pet] Voice recognition error:', error);
            setVoiceStatus('error');
            setVoiceError('语音识别出错，请重新录音');
            transition('voice-error');
            setTimeout(() => setVoiceStatus('idle'), 5000);
          }
        };
        reader.readAsDataURL(audioBlob);
      } catch (error) {
        console.error('[Pet] Failed to read audio blob:', error);
        setVoiceStatus('error');
        setVoiceError('音频处理失败，请重新录音');
        transition('voice-error');
        setTimeout(() => setVoiceStatus('idle'), 5000);
      }
    },
    onError: (error) => {
      console.error('[Pet] Voice recording error:', error);
      setVoiceStatus('error');
      setVoiceError(error.message || '录音失败，请重试');
      transition('voice-error');
      setTimeout(() => setVoiceStatus('idle'), 5000);
    },
  });

  // 监听 pausing 状态开始停留计时
  useEffect(() => {
    if (state === 'pausing' && pauseDuration > 0) {
      clearPauseTimer();
      pauseTimerRef.current = window.setTimeout(() => {
        transition('pause-end');
      }, pauseDuration);
    }
    return () => clearPauseTimer();
  }, [state, pauseDuration, transition, clearPauseTimer]);

  // 监听语音错误后的 pausing 状态，自动恢复
  // 错误后宠物保持静止 3 秒，让用户阅读错误信息
  useEffect(() => {
    if (state === 'pausing' && voiceStatus === 'error') {
      clearPauseTimer();
      pauseTimerRef.current = window.setTimeout(() => {
        transition('pause-end');
      }, 3000);
    }
    return () => clearPauseTimer();
  }, [state, voiceStatus, transition, clearPauseTimer]);

  // 设置透明窗口样式
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');

    html.classList.add('desktop-pet-html');
    body.classList.add('desktop-pet-body');
    root?.classList.add('desktop-pet-root');

    return () => {
      html.classList.remove('desktop-pet-html');
      body.classList.remove('desktop-pet-body');
      root?.classList.remove('desktop-pet-root');
    };
  }, []);

  // 清理计时器
  useEffect(
    () => () => {
      clearLongPressTimer();
      clearPauseTimer();
    },
    [clearLongPressTimer, clearPauseTimer]
  );

  // 鼠标按下
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const startPoint = { x: e.screenX, y: e.screenY };
      const currentState = stateRef.current;

      // 右键：拖动或取消录音/确认
      if (e.button === 2) {
        // 如果正在录音，取消录音
        if (currentState === 'thinking' && isRecording) {
          voiceCancelledRef.current = true; // 标记取消，阻止 onRecordingEnd 继续处理
          stopRecording();
          setVoiceStatus('cancelled');
          transition('voice-cancel');
          setTimeout(() => setVoiceStatus('idle'), 1500);
          e.preventDefault();
          return;
        }

        // 如果正在确认中，取消确认并关闭气泡窗口
        if (currentState === 'confirming') {
          invokeIpc('pet:hideSpeechBubble');
          setVoiceStatus('cancelled');
          transition('voice-cancel');
          setTimeout(() => setVoiceStatus('idle'), 1500);
          e.preventDefault();
          return;
        }

        // 否则开始拖动
        dragStartRef.current = startPoint;
        lastPointerRef.current = startPoint;
        isDraggingRef.current = false;
        transition('drag-start');
        e.preventDefault();
        return;
      }

      // 左键：点击/长按
      if (e.button !== 0) return;

      // 如果正在显示错误状态，点击清除错误并允许重新录音
      if (voiceStatus === 'error') {
        setVoiceStatus('idle');
        setVoiceError(null);
        // 继续处理，允许用户立即重新录音
      }

      // 如果正在处理或确认中，忽略点击
      if (isProcessing || currentState === 'confirming') {
        e.preventDefault();
        return;
      }

      // 点击时立即停止行走（无论是否动画锁定）
      if (currentState === 'walk-left' || currentState === 'walk-right') {
        transition('random-pause'); // 停止行走，进入 idle
      }

      // 如果动画锁定（greet/complete 等不可中断状态），忽略长按
      if (isAnimationLocked) {
        e.preventDefault();
        return;
      }

      pressStartRef.current = startPoint;
      lastPointerRef.current = startPoint;
      pressStartTimeRef.current = Date.now();
      isWaitingLongPressRef.current = true; // 标记正在等待长按
      clearLongPressTimer();

      // 设置长按计时器
      longPressTimerRef.current = window.setTimeout(() => {
        // 开始录音
        isWaitingLongPressRef.current = false; // 长按已触发，清除等待标志
        transition('long-press-start');
        startRecording();
      }, PET_CONFIG.longPressDuration);

      e.preventDefault();
    },
    [clearLongPressTimer, transition, isAnimationLocked, isProcessing, isRecording, stopRecording, startRecording, voiceStatus]
  );

  // 鼠标移动
  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // 右键拖动
      if (dragStartRef.current && lastPointerRef.current) {
        const dx = e.screenX - lastPointerRef.current.x;
        const dy = e.screenY - lastPointerRef.current.y;

        if (dx !== 0 || dy !== 0) {
          if (!isDraggingRef.current) {
            isDraggingRef.current = true;
          }
          // 拖拽倾斜物理效果（最大倾斜 15 度）
          setDragTiltAngle(Math.max(-15, Math.min(15, dx * 1.5)));

          // 拖拽时也移动窗口，但不需要边界检测（让用户自由拖动）
          sendIpc('window:move-by-sync', { dx, dy });
          lastPointerRef.current = { x: e.screenX, y: e.screenY };
        }
        return;
      }

      // 左键移动检测 - 只有在非 thinking 状态时才检测移动
      // thinking 状态时允许一定范围的移动，不影响录音
      if (!pressStartRef.current || !lastPointerRef.current) return;

      const currentState = stateRef.current;
      // 如果已经在录音中（thinking 状态），不取消长按
      if (currentState === 'thinking') {
        lastPointerRef.current = { x: e.screenX, y: e.screenY };
        return;
      }

      const totalDx = e.screenX - pressStartRef.current.x;
      const totalDy = e.screenY - pressStartRef.current.y;
      const hasMoved =
        Math.abs(totalDx) > PET_CONFIG.dragThreshold ||
        Math.abs(totalDy) > PET_CONFIG.dragThreshold;

      if (hasMoved) {
        clearLongPressTimer();
      }

      lastPointerRef.current = { x: e.screenX, y: e.screenY };
    },
    [clearLongPressTimer]
  );

  // 鼠标松开
  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // 右键松开：结束拖动
      if (e.button === 2) {
        isDraggingRef.current = false;
        dragStartRef.current = null;
        lastPointerRef.current = null;
        
        // 恢复倾斜角度并触发落地挤压动画
        setDragTiltAngle(0);
        setIsLanding(true);
        setTimeout(() => setIsLanding(false), 400);

        transition('drag-end');
        return;
      }

      // 左键松开
      if (e.button !== 0) return;

      const pressDuration = Date.now() - pressStartTimeRef.current;
      const wasLongPress = pressDuration >= PET_CONFIG.longPressDuration;

      clearLongPressTimer();

      const currentState = stateRef.current;
      // 如果当前是 thinking 状态（录音中），停止录音
      // 注意：stopRecording 会异步调用 onRecordingEnd，状态转换由 onRecordingEnd 处理
      // long-press-end 事件在状态机中无实际效果，仅用于清理
      if (currentState === 'thinking' && isRecording) {
        stopRecording();
        // 不停止录音时清除等待标志，让 onRecordingEnd 回调处理后续状态
      } else if (currentState === 'thinking') {
        // 已经停止录音，等待识别结果
        // 此时不应清除 isWaitingLongPressRef，因为语音识别还在进行中
      } else if (!wasLongPress && !isAnimationLocked && !isProcessing) {
        // 短按点击
        transition('click');
      }
      // 如果未达到长按时长就松开，说明用户取消了长按，需要清除等待标志
      // 注意：如果 state 已经是 'thinking'，说明长按已触发，不要清除标志
      if (currentState !== 'thinking') {
        isWaitingLongPressRef.current = false;
      }

      pressStartRef.current = null;
      lastPointerRef.current = null;
    },
    [clearLongPressTimer, transition, isAnimationLocked, isProcessing, isRecording, stopRecording]
  );

  // 鼠标离开
  const handleMouseLeave = useCallback(() => {
    clearLongPressTimer();
    setIsHovered(false);

    // 如果正在录音，停止录音并切换到取消状态
    // 注意：stopRecording 会调用 onRecordingEnd，但鼠标离开时应该立即取消识别流程
    if (isRecording) {
      voiceCancelledRef.current = true; // 标记取消，阻止 onRecordingEnd 继续处理
      stopRecording();
      // 鼠标离开视为取消录音
      transition('voice-cancel');
      setVoiceStatus('cancelled');
      setTimeout(() => setVoiceStatus('idle'), 1500);
    }

    // 如果正在确认中，气泡窗口会处理取消

    // 如果正在拖拽，结束拖拽
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setDragTiltAngle(0);
      setIsLanding(true);
      setTimeout(() => setIsLanding(false), 400);
      transition('drag-end');
    }

    dragStartRef.current = null;
    lastPointerRef.current = null;
    pressStartRef.current = null;
    isWaitingLongPressRef.current = false;
  }, [clearLongPressTimer, transition, isRecording, stopRecording]);

  // 鼠标进入 - 停止行走并打招呼
  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);

    const currentState = stateRef.current;
    // 只有在行走状态时才触发打招呼，避免与录音等动作冲突
    // thinking 状态表示正在录音，confirming 表示等待确认，dragging 表示拖拽中
    if (currentState === 'walk-left' || currentState === 'walk-right') {
      transition('click');
    }
  }, [transition]);

  // 阻止右键菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // 互斥渲染指示器 - 一次只显示一个，同一位置
  const renderIndicator = () => {
    // 1. 录音中 - 最高优先级
    if (voiceStatus === 'recording') {
      return (
        <VoiceRecognitionIndicator
          status="recording"
          duration={recordingDuration}
          maxDuration={PET_CONFIG.voiceRecognition.maxDuration / 1000}
        />
      );
    }

    // 2. 识别中
    if (voiceStatus === 'recognizing') {
      return <VoiceRecognitionIndicator status="recognizing" />;
    }

    // 3. 确认中 - 由外部独立窗口 (SpeechBubble) 处理，不在此渲染
    if (voiceStatus === 'confirming') {
      return null;
    }

    // 4. 成功/错误状态（短暂显示）
    if (voiceStatus === 'success' && recognizedText) {
      return <VoiceRecognitionIndicator status="success" text={recognizedText} />;
    }
    if (voiceStatus === 'error') {
      return <VoiceRecognitionIndicator status="error" error={voiceError} />;
    }
    if (voiceStatus === 'cancelled') {
      return <VoiceRecognitionIndicator status="cancelled" />;
    }

    // 5. 工作状态
    if (isProcessing && nodes.length > 0) {
      return <ProcessingNodeDisplay nodes={nodes} />;
    }

    // 6. 完成状态 - 不显示指示器，让动画自己播放
    if (state === 'complete' || state === 'pausing') {
      return null;
    }

    // 7. 状态消息
    if (statusMessage) {
      return (
        <StatusMessage
          type={statusMessage.type}
          message={statusMessage.message}
          onDismiss={() => setStatusMessage(null)}
        />
      );
    }

    return null;
  };

  // 获取状态对应的样式
  const getStateStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {
      width: PET_CONFIG.width,
      height: PET_CONFIG.height,
      cursor: state === 'dragging' ? 'grabbing' : 'grab',
      position: 'relative',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      backgroundColor: 'transparent',
      opacity: isLoaded ? 1 : 0,
      transition: 'opacity 0.3s ease',
    };

    return baseStyle;
  };

  const isSpeaking = state === 'speaking' || Boolean(activeSpeech) || isStreamingResponse;
  const expressionColor = activeSpeech?.tone === 'success'
    ? '#22c55e'
    : activeSpeech?.tone === 'error'
      ? '#ef4444'
      : '#60a5fa';

  return (
    <div
      data-testid="desktop-pet-page"
      data-state={state}
      className="desktop-pet-container"
      style={getStateStyle()}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onMouseEnter={handleMouseEnter}
      onContextMenu={handleContextMenu}
    >
      {/* 指示器 - 互斥显示 */}
      {renderIndicator()}

      <style>
        {`
          @keyframes petTalkingSway {
            0% { transform: translateY(0) rotate(-1.8deg) scale(1); }
            50% { transform: translateY(-3px) rotate(1.8deg) scale(1.02); }
            100% { transform: translateY(0) rotate(-1.8deg) scale(1); }
          }
          @keyframes petEyeBlink {
            0%, 86%, 100% { transform: scaleY(1); opacity: 1; }
            90%, 94% { transform: scaleY(0.15); opacity: 0.85; }
          }
          @keyframes petMouthTalk {
            0% { transform: scaleX(0.9) scaleY(0.9); }
            50% { transform: scaleX(1.35) scaleY(1.15); }
            100% { transform: scaleX(0.82) scaleY(0.9); }
          }
          @keyframes petAuraPulse {
            0% { transform: scale(0.95); opacity: 0.32; }
            50% { transform: scale(1.08); opacity: 0.58; }
            100% { transform: scale(0.95); opacity: 0.32; }
          }
          @keyframes petBreathing {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-2px); }
          }
          @keyframes petLandingSquash {
            0% { transform: scale(1, 1); }
            30% { transform: scale(1.15, 0.85) translateY(5px); }
            70% { transform: scale(0.95, 1.05) translateY(-2px); }
            100% { transform: scale(1, 1) translateY(0); }
          }
        `}
      </style>

      {/* 宠物图片 - 位于底部 */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: '50%',
        transform: 'translateX(-50%)',
        width: PET_CONFIG.petImageWidth,
        height: PET_CONFIG.petImageHeight,
      }}>
        {isSpeaking ? (
          <>
            <div
              data-testid="desktop-pet-speech-aura"
              style={{
                position: 'absolute',
                left: '50%',
                top: '16px',
                width: '86px',
                height: '86px',
                borderRadius: '999px',
                transform: 'translateX(-50%)',
                background: `radial-gradient(circle, ${expressionColor}55 0%, ${expressionColor}22 45%, transparent 72%)`,
                filter: 'blur(2px)',
                animation: 'petAuraPulse 1.2s ease-in-out infinite',
                pointerEvents: 'none',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '28px',
                width: '54px',
                height: '30px',
                transform: 'translateX(-50%)',
                pointerEvents: 'none',
              }}
            >
              <span
                data-testid="desktop-pet-eye-left"
                style={{
                  position: 'absolute',
                  left: '6px',
                  top: '5px',
                  width: '10px',
                  height: '10px',
                  borderRadius: '999px',
                  background: '#0f172a',
                  boxShadow: `0 0 10px ${expressionColor}55`,
                  transformOrigin: 'center',
                  animation: 'petEyeBlink 2.8s ease-in-out infinite',
                }}
              />
              <span
                data-testid="desktop-pet-eye-right"
                style={{
                  position: 'absolute',
                  right: '6px',
                  top: '5px',
                  width: '10px',
                  height: '10px',
                  borderRadius: '999px',
                  background: '#0f172a',
                  boxShadow: `0 0 10px ${expressionColor}55`,
                  transformOrigin: 'center',
                  animation: 'petEyeBlink 2.8s ease-in-out infinite 0.12s',
                }}
              />
              <span
                data-testid="desktop-pet-mouth"
                style={{
                  position: 'absolute',
                  left: '50%',
                  bottom: '0',
                  width: '16px',
                  height: '9px',
                  marginLeft: '-8px',
                  borderRadius: '999px',
                  background: expressionColor,
                  boxShadow: `0 0 14px ${expressionColor}66`,
                  animation: 'petMouthTalk 0.26s ease-in-out infinite',
                }}
              />
            </div>
          </>
        ) : null}
        <img
          data-testid="desktop-pet-image"
          key={frameUrl}
          src={frameUrl}
          alt="Desktop Pet"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none',
            imageRendering: 'auto',
            transition: 'transform 0.15s ease-out',
            transform: isHovered 
              ? 'scale(1.05)' 
              : `rotate(${dragTiltAngle}deg)`,
            transformOrigin: 'center bottom',
            animation: isLanding 
              ? 'petLandingSquash 0.4s cubic-bezier(0.28, 0.84, 0.42, 1) forwards' 
              : isSpeaking 
                ? 'petTalkingSway 1s ease-in-out infinite' 
                : state === 'working' || state === 'sending'
                  ? 'petTalkingSway 2s ease-in-out infinite' // 执行工具时的动画，使用一个较慢的摇摆
                  : state === 'idle' && !isDraggingRef.current 
                    ? 'petBreathing 3s ease-in-out infinite'
                    : 'none',
          }}
          draggable={false}
        />
      </div>
    </div>
  );
};

export default DesktopPet;
