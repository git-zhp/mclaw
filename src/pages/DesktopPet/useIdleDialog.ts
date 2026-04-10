/**
 * 空闲对话 Hook
 * 当宠物空闲一段时间后，随机触发问候/关心语
 */

import { useEffect, useRef, useCallback } from 'react';
import type { PetState } from './types';
import { PET_CONFIG } from './constants';
import { preparePetGreetingContext, selectPetGreeting } from './greeting-library';

interface UseIdleDialogOptions {
  state: PetState;
  onTriggerDialog: (text: string) => void;
  onTriggerGreet: () => void;
}

/**
 * 交互相关状态 - 这些状态下不触发随机对话
 */
const INTERACTIVE_STATES: PetState[] = [
  'thinking',   // 录音中
  'confirming', // 等待确认
  'sending',    // 发送中
  'working',    // 工作中
  'complete',   // 完成中
  'greet',      // 打招呼中
  'speaking',   // 说话中
  'dragging',   // 拖拽中
];

export function useIdleDialog({ state, onTriggerDialog, onTriggerGreet }: UseIdleDialogOptions) {
  console.log('[Pet] useIdleDialog hook called, state:', state);
  const lastInteractionRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  // 记录每次交互时间
  useEffect(() => {
    // 只有非空闲状态变化才记录交互
    if (state !== 'idle' && state !== 'walk-left' && state !== 'walk-right') {
      lastInteractionRef.current = Date.now();
    }
  }, [state]);

  // 随机选择一条问候语
  const getRandomDialog = useCallback((): string => {
    return selectPetGreeting('idle', preparePetGreetingContext());
  }, []);

  // 定时检测是否应该触发对话
  useEffect(() => {
    const checkIdle = () => {
      const current = state;
      const isInteractive = INTERACTIVE_STATES.includes(current);

      // 交互状态不触发
      if (isInteractive) return;

      // 只有 idle 状态才检测对话
      if (current !== 'idle') return;

      // 如果窗口被隐藏，不触发对话
      if (document.hidden || document.visibilityState === 'hidden') return;

      const idleTime = Date.now() - lastInteractionRef.current;

      // 还没达到空闲阈值
      if (idleTime < PET_CONFIG.idleThreshold) return;

      // 随机概率触发
      if (Math.random() < PET_CONFIG.idleDialogChance) {
        const selectedText = getRandomDialog();
        console.log('[Pet] Idle dialog triggered:', selectedText, 'idleTime:', idleTime);

        // 触发对话气泡和打招呼动画
        onTriggerDialog(selectedText);
        onTriggerGreet();

        // 重置交互时间，避免连续触发
        lastInteractionRef.current = Date.now();
      }
    };

    console.log('[Pet] Idle dialog hook mounted, idleThreshold:', PET_CONFIG.idleThreshold);
    timerRef.current = window.setInterval(checkIdle, PET_CONFIG.idleDialogCheckInterval);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [state, onTriggerDialog, onTriggerGreet, getRandomDialog]);
}
