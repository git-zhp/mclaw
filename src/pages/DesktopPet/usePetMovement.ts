/**
 * 宠物移动逻辑 Hook
 */

import { useEffect, useRef, useCallback } from 'react';
import type { PetState, ScreenBounds } from './types';
import { PET_CONFIG } from './constants';
import { invokeIpc, sendIpc } from '@/lib/api-client';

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
  const currentVelocityRef = useRef<number>(0); // 当前物理速度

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
          sendIpc('window:set-position-sync', {
            x: Math.round(pos.x),
            y: Math.round(bounds.maxY),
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

  // 移动循环（仅处理行走状态下的移动，以及随机行为的计算）
  useEffect(() => {
    let lastPauseCheckTime = performance.now();
    let lastResumeCheckTime = performance.now();

    const moveLoop = (timestamp: number) => {
      if (!boundsRef.current) {
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      const current = stateRef.current;

      // 1. 检查随机暂停（仅在行走时）
      if (current === 'walk-left' || current === 'walk-right') {
        if (timestamp - lastPauseCheckTime >= PET_CONFIG.pauseCheckInterval) {
          lastPauseCheckTime = timestamp;
          if (Math.random() < PET_CONFIG.pauseChance) {
            onRandomPause();
          }
        }
      } else {
        lastPauseCheckTime = timestamp; // 重置，防止刚开始行走就触发
      }

      // 2. 检查随机恢复（仅在 idle 时，且用户未在交互）
      if (current === 'idle' && !isInteractingRef?.current) {
        if (timestamp - lastResumeCheckTime >= PET_CONFIG.resumeCheckInterval) {
          lastResumeCheckTime = timestamp;
          if (Math.random() < PET_CONFIG.resumeChance) {
            onRandomResume();
          }
        }
      } else {
        lastResumeCheckTime = timestamp;
      }

      // 3. 计算目标速度
      let targetVelocity = 0;
      if (current === 'walk-left') {
        targetVelocity = -PET_CONFIG.moveSpeed;
      } else if (current === 'walk-right') {
        targetVelocity = PET_CONFIG.moveSpeed;
      }

      // 4. 应用物理缓动 (Physics-based Easing)
      // 如果目标速度为 0 (如进入 idle 状态)，则应用摩擦力减速
      // 如果目标速度不为 0 (如正在 walk)，则应用加速度
      const acceleration = 0.08; // 起步加速度，值越小起步越平滑
      const friction = 0.12;     // 刹车摩擦力，值越小刹车越平滑

      if (targetVelocity !== 0) {
        currentVelocityRef.current += (targetVelocity - currentVelocityRef.current) * acceleration;
      } else {
        currentVelocityRef.current *= (1 - friction);
        // 当速度非常小时，彻底停止
        if (Math.abs(currentVelocityRef.current) < 0.05) {
          currentVelocityRef.current = 0;
        }
      }

      // 如果当前完全没有移动且不需要移动，跳过位置更新
      if (currentVelocityRef.current === 0 && targetVelocity === 0) {
        lastTimeRef.current = timestamp; // 保持最后时间更新
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      // 根据 deltaTime 计算移动距离
      const deltaTime = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;
      
      // 防止 deltaTime 过大导致飞出去（比如电脑休眠唤醒后）
      if (deltaTime > 100) {
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      const frameMultiplier = deltaTime / 16.67;
      const dx = currentVelocityRef.current * frameMultiplier;

      // 移动窗口
      if (dx !== 0) {
        const newX = positionRef.current.x + dx;
        const bounds = boundsRef.current;

        // 边界检测
        if (newX <= bounds.minX) {
          positionRef.current.x = bounds.minX;
          currentVelocityRef.current = 0; // 撞墙瞬间停下
          sendIpc('window:set-position-sync', {
            x: Math.round(bounds.minX),
            y: Math.round(positionRef.current.y),
          });
          onHitLeftBoundary();
        } else if (newX >= bounds.maxX) {
          positionRef.current.x = bounds.maxX;
          currentVelocityRef.current = 0; // 撞墙瞬间停下
          sendIpc('window:set-position-sync', {
            x: Math.round(bounds.maxX),
            y: Math.round(positionRef.current.y),
          });
          onHitRightBoundary();
        } else {
          positionRef.current.x = newX;
          sendIpc('window:set-position-sync', {
            x: Math.round(newX),
            y: Math.round(positionRef.current.y),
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
  }, [onHitLeftBoundary, onHitRightBoundary, onRandomPause, onRandomResume, isInteractingRef]);

  return {
    isMoving: state === 'walk-left' || state === 'walk-right',
    syncPosition,
  };
}