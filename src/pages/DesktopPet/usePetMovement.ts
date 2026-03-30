/**
 * 宠物移动逻辑 Hook
 */

import { useEffect, useRef, useCallback } from 'react';
import type { PetState, ScreenBounds } from './types';
import { PET_CONFIG } from './constants';
import { invokeIpc } from '@/lib/api-client';

interface UsePetMovementOptions {
  state: PetState;
  onHitLeftBoundary: () => void;
  onHitRightBoundary: () => void;
  onRandomPause: () => void;
  onRandomResume: () => void;
  isInteractingRef?: React.MutableRefObject<boolean>; // 用户正在交互时阻止随机行为
}

interface UsePetMovementReturn {
  isMoving: boolean;
  syncPosition: () => Promise<void>;
}

/** 屏幕显示信息 */
interface DisplayInfo {
  id: number;
  isPrimary: boolean;
  bounds: { x: number; y: number; width: number; height: number };
  workArea: { x: number; y: number; width: number; height: number };
}

/** 窗口位置 */
interface WindowPosition {
  x: number;
  y: number;
}

/**
 * 获取屏幕边界
 */
async function getScreenBounds(): Promise<ScreenBounds> {
  try {
    const displays = (await invokeIpc('screen:get-displays')) as DisplayInfo[] | null;
    if (displays && displays.length > 0) {
      const primaryDisplay = displays.find((d) => d.isPrimary) || displays[0];
      const workArea = primaryDisplay.workArea;
      return {
        minX: workArea.x + PET_CONFIG.boundaryMargin,
        maxX: workArea.x + workArea.width - PET_CONFIG.width - PET_CONFIG.boundaryMargin,
        minY: workArea.y + PET_CONFIG.boundaryMargin,
        maxY: workArea.y + workArea.height - PET_CONFIG.height - PET_CONFIG.boundaryMargin,
      };
    }
  } catch (error) {
    console.warn('[Pet] Failed to get screen bounds:', error);
  }

  return {
    minX: PET_CONFIG.boundaryMargin,
    maxX: 1920 - PET_CONFIG.width - PET_CONFIG.boundaryMargin,
    minY: PET_CONFIG.boundaryMargin,
    maxY: 1080 - PET_CONFIG.height - PET_CONFIG.boundaryMargin,
  };
}

/**
 * 宠物移动逻辑 Hook
 * 负责处理宠物的移动、边界检测
 * 随机行为使用独立计时器，与帧率解耦
 */
export function usePetMovement({
  state,
  onHitLeftBoundary,
  onHitRightBoundary,
  onRandomPause,
  onRandomResume,
  isInteractingRef,
}: UsePetMovementOptions): UsePetMovementReturn {
  const positionRef = useRef({ x: 0, y: 0 });
  const boundsRef = useRef<ScreenBounds | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const stateRef = useRef<PetState>(state);
  const prevStateRef = useRef<PetState>(state);

  // 保持 stateRef 同步
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 初始化位置和边界
  useEffect(() => {
    const initPosition = async () => {
      try {
        const bounds = await getScreenBounds();
        boundsRef.current = bounds;

        const pos = (await invokeIpc('window:get-position')) as WindowPosition | null;
        if (pos) {
          // 确保 Y 坐标在底部
          positionRef.current = {
            x: pos.x,
            y: bounds.maxY, // 固定在底部
          };

          // 如果当前 Y 不在底部，更新窗口位置
          if (pos.y !== bounds.maxY) {
            invokeIpc('window:set-position', {
              x: Math.round(pos.x),
              y: Math.round(bounds.maxY),
            }).catch((error) => {
              console.warn('[Pet] Failed to set initial position:', error);
            });
          }
        }
      } catch (error) {
        console.warn('[Pet] Failed to get initial position:', error);
      }
    };

    initPosition();
  }, []);

  // 同步窗口位置（拖拽后调用）
  const syncPosition = useCallback(async () => {
    try {
      const pos = (await invokeIpc('window:get-position')) as WindowPosition | null;
      if (pos) {
        positionRef.current = { x: pos.x, y: pos.y };
      }
    } catch (error) {
      console.warn('[Pet] Failed to sync position:', error);
    }
  }, []);

  // 状态从 dragging 变为其他状态时，同步位置
  useEffect(() => {
    if (prevStateRef.current === 'dragging' && state !== 'dragging') {
      syncPosition();
    }
    prevStateRef.current = state;
  }, [state, syncPosition]);

  // 移动循环（仅处理行走状态下的移动）
  useEffect(() => {
    const moveLoop = (timestamp: number) => {
      if (!boundsRef.current) {
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      const current = stateRef.current;

      // 只有在行走状态下才移动窗口
      if (current !== 'walk-left' && current !== 'walk-right') {
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      // 根据 deltaTime 计算移动距离
      const deltaTime = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;
      const frameMultiplier = deltaTime / 16.67;

      // 根据状态设置移动方向
      let dx = 0;
      if (current === 'walk-left') {
        dx = -PET_CONFIG.moveSpeed * frameMultiplier;
      } else if (current === 'walk-right') {
        dx = PET_CONFIG.moveSpeed * frameMultiplier;
      }

      // 移动窗口
      if (dx !== 0) {
        const newX = positionRef.current.x + dx;
        const bounds = boundsRef.current;

        // 边界检测
        if (newX <= bounds.minX) {
          positionRef.current.x = bounds.minX;
          invokeIpc('window:set-position', {
            x: Math.round(bounds.minX),
            y: Math.round(positionRef.current.y),
          }).catch((error) => {
            console.warn('[Pet] Failed to set position:', error);
          });
          onHitLeftBoundary();
        } else if (newX >= bounds.maxX) {
          positionRef.current.x = bounds.maxX;
          invokeIpc('window:set-position', {
            x: Math.round(bounds.maxX),
            y: Math.round(positionRef.current.y),
          }).catch((error) => {
            console.warn('[Pet] Failed to set position:', error);
          });
          onHitRightBoundary();
        } else {
          positionRef.current.x = newX;
          invokeIpc('window:set-position', {
            x: Math.round(newX),
            y: Math.round(positionRef.current.y),
          }).catch((error) => {
            console.warn('[Pet] Failed to set position:', error);
          });
        }
      }

      animationFrameRef.current = requestAnimationFrame(moveLoop);
    };

    lastTimeRef.current = performance.now();
    animationFrameRef.current = requestAnimationFrame(moveLoop);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [onHitLeftBoundary, onHitRightBoundary]);

  // 随机暂停计时器（独立于帧率）
  useEffect(() => {
    const timer = setInterval(() => {
      const current = stateRef.current;
      // 在 thinking/sending/working/dragging 状态时不触发随机行为
      if (current === 'walk-left' || current === 'walk-right') {
        if (Math.random() < PET_CONFIG.pauseChance) {
          onRandomPause();
        }
      }
    }, PET_CONFIG.pauseCheckInterval);

    return () => clearInterval(timer);
  }, [onRandomPause]);

  // 随机恢复计时器（独立于帧率）
  useEffect(() => {
    const timer = setInterval(() => {
      const current = stateRef.current;
      // 在 thinking/sending/working/dragging 状态时不触发随机行为
      // 用户正在交互（等待长按）时也不触发
      if (current === 'idle' && !isInteractingRef?.current) {
        if (Math.random() < PET_CONFIG.resumeChance) {
          onRandomResume();
        }
      }
    }, PET_CONFIG.resumeCheckInterval);

    return () => clearInterval(timer);
  }, [onRandomResume, isInteractingRef]);

  return {
    isMoving: state === 'walk-left' || state === 'walk-right',
    syncPosition,
  };
}