/**
 * Desktop Pet Page
 * 桌面宠物页面 - 显示可爱的螃蟹机器人动画
 * 支持语音识别和 OpenClaw 执行
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { invokeIpc } from '@/lib/api-client';
import { usePetStateMachine } from './usePetStateMachine';
import { useAnimationFrame } from './useAnimationFrame';
import { usePetMovement } from './usePetMovement';
import { useVoiceRecorder } from './useVoiceRecorder';
import { useOpenClawRunner, truncateResponseText } from './useOpenClawRunner';
import { ProcessingNodeDisplay, VoiceRecognitionIndicator, StatusMessage } from './ProcessingNode';
import { PET_CONFIG } from './constants';
import type { VoiceStatus } from './types';

const DesktopPet: React.FC = () => {
  const { state, transition, isAnimationLocked, pauseDuration } = usePetStateMachine();
  const [isHovered, setIsHovered] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success' | 'info'; message: string } | null>(null);

  // 语音识别状态
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle');
  const [recognizedText, setRecognizedText] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // 执行结果状态
  const [showingResult, setShowingResult] = useState(false);

  // 拖拽相关（右键拖动）
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);

  // 左键长按相关
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const pressStartTimeRef = useRef<number>(0);
  const isWaitingLongPressRef = useRef(false); // 用户正在等待长按触发

  // 待发送的消息
  const pendingMessageRef = useRef<string | null>(null);
  // 录音是否被取消的标记
  const voiceCancelledRef = useRef(false);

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

  // 显示执行结果气泡
  const showResultBubble = useCallback(async (resultText: string) => {
    if (!resultText || showingResult) return;

    setShowingResult(true);

    try {
      // 显示结果气泡窗口
      await invokeIpc('pet:showResultBubble', {
        text: truncateResponseText(resultText),
        type: 'success',
        duration: PET_CONFIG.resultDisplay.displayDuration,
      });
    } catch (error) {
      // 气泡显示失败，在状态消息中显示
      setStatusMessage({ type: 'success', message: truncateResponseText(resultText, 100) });
    }

    // 设置定时清理
    setTimeout(() => {
      setShowingResult(false);
    }, PET_CONFIG.resultDisplay.displayDuration);
  }, [showingResult]);

  // OpenClaw 执行
  const { sendMessage: sendToOpenClaw, isProcessing, nodes } = useOpenClawRunner({
    sessionKey: PET_CONFIG.openclaw.sessionKey,
    timeout: PET_CONFIG.openclaw.timeout,
    onComplete: (response) => {
      transition('openclaw-completed');
      if (response) {
        // 显示执行结果
        showResultBubble(response);
        setStatusMessage({ type: 'success', message: '任务完成' });
        setTimeout(() => setStatusMessage(null), 3000);
      }
    },
    onError: (error) => {
      setStatusMessage({ type: 'error', message: error });
      transition('openclaw-error');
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

              // 在同一位置显示确认状态（文字+对勾）
              transition('voice-recognized');
              setVoiceStatus('confirming');
              setRecognizedText(result.text);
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

      // 右键：拖动或取消录音/确认
      if (e.button === 2) {
        // 如果正在录音，取消录音
        if (state === 'thinking' && isRecording) {
          voiceCancelledRef.current = true; // 标记取消，阻止 onRecordingEnd 继续处理
          stopRecording();
          setVoiceStatus('cancelled');
          transition('voice-cancel');
          setTimeout(() => setVoiceStatus('idle'), 1500);
          e.preventDefault();
          return;
        }

        // 如果正在确认中，取消确认
        if (state === 'confirming') {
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
      if (isProcessing || state === 'confirming') {
        e.preventDefault();
        return;
      }

      // 点击时立即停止行走（无论是否动画锁定）
      if (state === 'walk-left' || state === 'walk-right') {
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
    [clearLongPressTimer, transition, isAnimationLocked, isProcessing, state, isRecording, stopRecording, startRecording]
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
          // 拖拽时也移动窗口，但不需要边界检测（让用户自由拖动）
          invokeIpc('window:move-by', { dx, dy });
          lastPointerRef.current = { x: e.screenX, y: e.screenY };
        }
        return;
      }

      // 左键移动检测 - 只有在非 thinking 状态时才检测移动
      // thinking 状态时允许一定范围的移动，不影响录音
      if (!pressStartRef.current || !lastPointerRef.current) return;

      // 如果已经在录音中（thinking 状态），不取消长按
      if (state === 'thinking') {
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
    [clearLongPressTimer, state]
  );

  // 鼠标松开
  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // 右键松开：结束拖动
      if (e.button === 2) {
        isDraggingRef.current = false;
        dragStartRef.current = null;
        lastPointerRef.current = null;
        transition('drag-end');
        return;
      }

      // 左键松开
      if (e.button !== 0) return;

      const pressDuration = Date.now() - pressStartTimeRef.current;
      const wasLongPress = pressDuration >= PET_CONFIG.longPressDuration;

      clearLongPressTimer();

      // 如果当前是 thinking 状态（录音中），停止录音
      // 注意：stopRecording 会异步调用 onRecordingEnd，状态转换由 onRecordingEnd 处理
      // long-press-end 事件在状态机中无实际效果，仅用于清理
      if (state === 'thinking' && isRecording) {
        stopRecording();
        // 不停止录音时清除等待标志，让 onRecordingEnd 回调处理后续状态
      } else if (state === 'thinking') {
        // 已经停止录音，等待识别结果
        // 此时不应清除 isWaitingLongPressRef，因为语音识别还在进行中
      } else if (!wasLongPress && !isAnimationLocked && !isProcessing) {
        // 短按点击
        transition('click');
      }
      // 如果未达到长按时长就松开，说明用户取消了长按，需要清除等待标志
      // 注意：如果 state 已经是 'thinking'，说明长按已触发，不要清除标志
      if (state !== 'thinking') {
        isWaitingLongPressRef.current = false;
      }

      pressStartRef.current = null;
      lastPointerRef.current = null;
    },
    [clearLongPressTimer, state, transition, isAnimationLocked, isProcessing, isRecording, stopRecording]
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
      transition('drag-end');
    }

    dragStartRef.current = null;
    lastPointerRef.current = null;
    pressStartRef.current = null;
    isWaitingLongPressRef.current = false;
  }, [clearLongPressTimer, transition, isRecording, stopRecording]);

  // 阻止右键菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // 确认发送
  const handleConfirmText = useCallback(() => {
    if (!recognizedText) return;

    console.log(`[Pet] User confirmed: "${recognizedText}"`);
    setVoiceStatus('success');
    pendingMessageRef.current = recognizedText;
    transition('confirm-send');

    // 短暂显示后清除
    setTimeout(() => {
      setRecognizedText(null);
      setVoiceStatus('idle');
    }, 1500);
  }, [recognizedText, transition]);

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

    // 3. 确认中 - 同一位置显示文字+对勾
    if (voiceStatus === 'confirming' && recognizedText) {
      return (
        <VoiceRecognitionIndicator
          status="confirming"
          text={recognizedText}
          onConfirm={handleConfirmText}
        />
      );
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

  return (
    <div
      className="desktop-pet-container"
      style={getStateStyle()}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onMouseEnter={() => setIsHovered(true)}
      onContextMenu={handleContextMenu}
    >
      {/* 指示器 - 互斥显示 */}
      {renderIndicator()}

      {/* 宠物图片 - 位于底部 */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        width: PET_CONFIG.width,
        height: PET_CONFIG.petImageHeight,
      }}>
        <img
          key={frameUrl}
          src={frameUrl}
          alt="Desktop Pet"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none',
            imageRendering: 'auto',
            transition: isHovered ? 'transform 0.2s ease' : 'none',
            transform: isHovered ? 'scale(1.05)' : 'scale(1)',
          }}
          draggable={false}
        />
      </div>
    </div>
  );
};

export default DesktopPet;