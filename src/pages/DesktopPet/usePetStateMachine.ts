/**
 * 宠物状态机 Hook
 */

import { useCallback, useRef, useState } from 'react';
import type { PetState, PetEvent, WalkState } from './types';

interface UsePetStateMachineReturn {
  state: PetState;
  previousWalkState: WalkState;
  transition: (event: PetEvent) => void;
}

/**
 * 判断状态是否为可行走状态
 */
function isWalkableState(state: PetState): state is WalkState {
  return state === 'idle' || state === 'walk-left' || state === 'walk-right';
}

/**
 * 宠物状态机 Hook
 * 管理宠物状态的转换逻辑
 */
export function usePetStateMachine(): UsePetStateMachineReturn {
  const [state, setState] = useState<PetState>('idle');
  const previousWalkState = useRef<WalkState>('idle');

  const transition = useCallback((event: PetEvent) => {
    setState((prev) => {
      // 保存行走/待机状态用于恢复
      if (isWalkableState(prev)) {
        previousWalkState.current = prev;
      }

      switch (event) {
        case 'click':
          // 只在可行走状态下响应点击
          if (isWalkableState(prev)) {
            return 'greet';
          }
          return prev;

        case 'long-press-start':
          // 只在可行走状态下响应长按
          if (isWalkableState(prev)) {
            return 'thinking';
          }
          return prev;

        case 'long-press-end':
          if (prev === 'thinking') {
            return 'working';
          }
          return prev;

        case 'animation-complete':
          if (prev === 'greet' || prev === 'complete') {
            return previousWalkState.current;
          }
          return prev;

        case 'working-timeout':
          if (prev === 'working') {
            return 'complete';
          }
          return prev;

        case 'hit-left-boundary':
          return 'walk-right';

        case 'hit-right-boundary':
          return 'walk-left';

        case 'random-pause':
          if (prev === 'walk-left' || prev === 'walk-right') {
            return 'idle';
          }
          return prev;

        case 'random-resume':
          if (prev === 'idle') {
            // 随机选择方向
            return Math.random() > 0.5 ? 'walk-left' : 'walk-right';
          }
          return prev;

        default:
          return prev;
      }
    });
  }, []);

  return {
    state,
    previousWalkState: previousWalkState.current,
    transition,
  };
}