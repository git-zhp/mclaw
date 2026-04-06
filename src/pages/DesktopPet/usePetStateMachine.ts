/**
 * 宠物状态机 Hook
 */

import { useCallback, useRef, useState, useMemo } from 'react';
import type { PetState, PetEvent, WalkState } from './types';
import { ANIMATIONS } from './animations';

interface UsePetStateMachineReturn {
  state: PetState;
  transition: (event: PetEvent) => void;
  isAnimationLocked: boolean;
  pauseDuration: number; // 当前需要停留的时间
}

/**
 * 判断状态是否为可行走状态
 */
function isWalkableState(state: PetState): state is WalkState {
  return state === 'idle' || state === 'walk-left' || state === 'walk-right';
}

/**
 * 判断事件是否为终止事件（即使动画不可中断也应该响应）
 */
function isTerminalEvent(event: PetEvent): boolean {
  return (
    event === 'speech-complete' ||
    event === 'animation-complete' ||
    event === 'working-timeout' ||
    event === 'pause-end' ||
    event === 'voice-recognized' ||
    event === 'voice-error' ||
    event === 'voice-cancel' ||
    event === 'confirm-send' ||
    event === 'confirm-cancel' ||
    event === 'send-started' ||
    event === 'openclaw-completed' ||
    event === 'openclaw-error'
  );
}

/**
 * 宠物状态机 Hook
 * 管理宠物状态的转换逻辑
 */
export function usePetStateMachine(): UsePetStateMachineReturn {
  const [state, setState] = useState<PetState>('idle');
  const [pauseDuration, setPauseDuration] = useState<number>(0);
  const previousWalkState = useRef<WalkState>('idle');

  const transition = useCallback((event: PetEvent) => {
    setState((prev) => {
      // 检查当前动画是否可中断
      const currentConfig = ANIMATIONS[prev];
      if (!currentConfig.interruptible && !isTerminalEvent(event)) {
        // 动画不可中断，忽略事件
        console.log(`[PetStateMachine] Ignored event ${event} because state ${prev} is not interruptible`);
        return prev;
      }

      let nextState = prev;

      // 保存行走/待机状态用于恢复（不包括 dragging/pausing）
      if (isWalkableState(prev)) {
        previousWalkState.current = prev;
      }

      switch (event) {
        case 'click':
          // 只在可行走状态或拖拽状态下响应点击
          if (isWalkableState(prev) || prev === 'dragging' || prev === 'pausing') {
            setPauseDuration(0);
            nextState = 'greet';
          }
          break;

        case 'speech-start':
          if (isWalkableState(prev) || prev === 'pausing' || prev === 'dragging' || prev === 'greet' || prev === 'complete') {
            setPauseDuration(0);
            nextState = 'speaking';
          }
          break;

        case 'speech-complete':
          if (prev === 'speaking') {
            setPauseDuration(0);
            nextState = previousWalkState.current;
          }
          break;

        case 'long-press-start':
          // 只在可行走状态下响应长按
          if (isWalkableState(prev) || prev === 'pausing') {
            setPauseDuration(0);
            nextState = 'thinking';
          }
          break;

        case 'long-press-end':
          // 长按结束时不立即切换状态，等待语音识别结果
          break;

        case 'voice-recognized':
          // 语音识别成功，进入确认状态（等待用户确认）
          if (prev === 'thinking') {
            setPauseDuration(0);
            nextState = 'confirming';
          }
          break;

        case 'voice-error':
          // 语音识别失败，进入 pausing 状态让用户阅读错误信息
          // pausing 状态会在一段时间后自动恢复（由 index.tsx 控制）
          if (prev === 'thinking') {
            setPauseDuration(0);
            nextState = 'pausing';
          }
          break;

        case 'voice-cancel':
          // 用户取消录音，恢复行走状态
          if (prev === 'thinking' || prev === 'confirming') {
            setPauseDuration(0);
            nextState = previousWalkState.current;
          }
          break;

        case 'confirm-send':
          // 用户确认发送，进入发送中状态
          if (prev === 'confirming') {
            nextState = 'sending';
          }
          break;

        case 'confirm-cancel':
          // 用户取消发送，恢复行走状态
          if (prev === 'confirming') {
            setPauseDuration(0);
            nextState = previousWalkState.current;
          }
          break;

        case 'send-started':
          // 开始发送到 OpenClaw，进入工作状态
          if (prev === 'sending') {
            nextState = 'working';
          }
          break;

        case 'openclaw-completed':
          // OpenClaw 处理完成，进入完成状态
          if (prev === 'working' || prev === 'sending') {
            nextState = 'complete';
          }
          break;

        case 'openclaw-error':
          // OpenClaw 处理失败，恢复行走状态
          if (prev === 'working' || prev === 'sending') {
            setPauseDuration(0);
            nextState = previousWalkState.current;
          }
          break;

        case 'animation-complete':
          // 动画完成后，检查是否需要停留
          if (prev === 'greet' || prev === 'complete') {
            const prevConfig = ANIMATIONS[prev];
            if (prevConfig.pauseAfterDuration) {
              setPauseDuration(prevConfig.pauseAfterDuration);
              nextState = 'pausing';
            } else {
              // 没有停留时间，直接恢复
              nextState = previousWalkState.current;
            }
          }
          break;

        case 'pause-end':
          // 停留结束，恢复行走
          if (prev === 'pausing') {
            setPauseDuration(0);
            nextState = previousWalkState.current;
          }
          break;

        case 'working-timeout':
          if (prev === 'working') {
            nextState = 'complete';
          }
          break;

        case 'hit-left-boundary':
          if (prev === 'walk-left') {
            nextState = 'walk-right';
          }
          break;

        case 'hit-right-boundary':
          if (prev === 'walk-right') {
            nextState = 'walk-left';
          }
          break;

        case 'random-pause':
          // 停止行走或阻止恢复行走（用户正在交互）
          if (prev === 'walk-left' || prev === 'walk-right') {
            nextState = 'idle';
          }
          break;

        case 'random-resume':
          if (prev === 'idle') {
            // 随机选择方向
            nextState = Math.random() > 0.5 ? 'walk-left' : 'walk-right';
          }
          break;

        case 'drag-start':
          // 记录当前状态用于恢复
          if (isWalkableState(prev) || prev === 'pausing') {
            previousWalkState.current = 'idle';
          }
          setPauseDuration(0);
          nextState = 'dragging';
          break;

        case 'drag-end':
          // 恢复之前的行走状态
          nextState = previousWalkState.current;
          break;
      }
      
      console.log(`[PetStateMachine] Event: ${event} | Prev: ${prev} -> Next: ${nextState} | AnimationLocked: ${!currentConfig.interruptible}`);
      return nextState;
    });
  }, []);

  // 计算当前动画是否锁定
  const isAnimationLocked = useMemo(() => !ANIMATIONS[state].interruptible, [state]);

  return {
    state,
    transition,
    isAnimationLocked,
    pauseDuration,
  };
}
