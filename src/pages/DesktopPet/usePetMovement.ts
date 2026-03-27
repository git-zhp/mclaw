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
}

interface UsePetMovementReturn {
  isMoving: boolean;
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
    // 通过 IPC 获取屏幕信息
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

  // 默认边界（假设 1920x1080 屏幕）
  return {
    minX: PET_CONFIG.boundaryMargin,
    maxX: 1920 - PET_CONFIG.width - PET_CONFIG.boundaryMargin,
    minY: PET_CONFIG.boundaryMargin,
    maxY: 1080 - PET_CONFIG.height - PET_CONFIG.boundaryMargin,
  };
}

/**
 * 宠物移动逻辑 Hook
 * 负责处理宠物的移动、边界检测和随机行为
 */
export function usePetMovement({
  state,
  onHitLeftBoundary,
  onHitRightBoundary,
  onRandomPause,
  onRandomResume,
}: UsePetMovementOptions): UsePetMovementReturn {
  const positionRef = useRef({ x: 0, y: 0 });
  const boundsRef = useRef<ScreenBounds | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  // 初始化位置和边界
  useEffect(() => {
    const initPosition = async () => {
      try {
        const pos = (await invokeIpc('window:get-position')) as WindowPosition | null;
        if (pos) {
          positionRef.current = { x: pos.x, y: pos.y };
        }
      } catch (error) {
        console.warn('[Pet] Failed to get initial position:', error);
      }

      boundsRef.current = await getScreenBounds();
    };

    initPosition();
  }, []);

  // 移动循环
  const moveLoop = useCallback(
    (timestamp: number) => {
      if (!boundsRef.current) {
        animationFrameRef.current = requestAnimationFrame(moveLoop);
        return;
      }

      const deltaTime = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;

      // 目标帧率 60fps，deltaTime 约为 16.67ms
      const frameMultiplier = deltaTime / 16.67;

      // 根据状态设置移动
      let dx = 0;
      if (state === 'walk-left') {
        dx = -PET_CONFIG.moveSpeed * frameMultiplier;
      } else if (state === 'walk-right') {
        dx = PET_CONFIG.moveSpeed * frameMultiplier;
      }

      // 移动窗口
      if (dx !== 0) {
        const newX = positionRef.current.x + dx;
        const bounds = boundsRef.current;

        // 边界检测
        if (newX <= bounds.minX) {
          positionRef.current.x = bounds.minX;
          onHitLeftBoundary();
        } else if (newX >= bounds.maxX) {
          positionRef.current.x = bounds.maxX;
          onHitRightBoundary();
        } else {
          positionRef.current.x = newX;
          // 更新窗口位置
          invokeIpc('window:set-position', {
            x: Math.round(newX),
            y: Math.round(positionRef.current.y),
          }).catch((error) => {
            console.warn('[Pet] Failed to set position:', error);
          });
        }
      }

      // 随机行为
      if (state === 'walk-left' || state === 'walk-right') {
        if (Math.random() < PET_CONFIG.pauseChance) {
          onRandomPause();
        }
      } else if (state === 'idle') {
        if (Math.random() < PET_CONFIG.resumeChance) {
          onRandomResume();
        }
      }

      animationFrameRef.current = requestAnimationFrame(moveLoop);
    },
    [state, onHitLeftBoundary, onHitRightBoundary, onRandomPause, onRandomResume]
  );

  // 启动/停止移动循环
  useEffect(() => {
    lastTimeRef.current = performance.now();
    animationFrameRef.current = requestAnimationFrame(moveLoop);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [moveLoop]);

  return {
    isMoving: state === 'walk-left' || state === 'walk-right',
  };
}