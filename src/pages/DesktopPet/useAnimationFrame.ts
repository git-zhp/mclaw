/**
 * 帧动画播放 Hook
 */

import { useEffect, useRef, useState } from 'react';
import type { PetState } from './types';
import { ANIMATIONS } from './animations';
import { ANIMATION_BASE_PATH } from './constants';

interface UseAnimationFrameOptions {
  state: PetState;
  onAnimationComplete?: () => void;
}

interface UseAnimationFrameReturn {
  currentFrame: number;
  frameUrl: string;
  totalFrames: number;
}

/**
 * 帧动画播放 Hook
 * 负责根据状态播放对应的帧动画
 */
export function useAnimationFrame({
  state,
  onAnimationComplete,
}: UseAnimationFrameOptions): UseAnimationFrameReturn {
  const [currentFrame, setCurrentFrame] = useState(0);
  const animationRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const prevStateRef = useRef<PetState>(state);

  const config = ANIMATIONS[state];
  const frames = config.frames;

  // 重置帧计数器（当状态改变时）
  useEffect(() => {
    if (prevStateRef.current !== state) {
      setCurrentFrame(0);
      lastFrameTimeRef.current = 0;
      prevStateRef.current = state;
    }
  }, [state]);

  // 动画循环
  useEffect(() => {
    const animate = (timestamp: number) => {
      if (!lastFrameTimeRef.current) {
        lastFrameTimeRef.current = timestamp;
      }

      const elapsed = timestamp - lastFrameTimeRef.current;
      const currentDuration = frames[currentFrame]?.duration ?? frames[0].duration;

      if (elapsed >= currentDuration) {
        setCurrentFrame((prev) => {
          const next = prev + 1;
          if (next >= frames.length) {
            // 非循环动画播放完成
            if (!config.loop) {
              onAnimationComplete?.();
              return prev; // 保持在最后一帧
            }
            return 0; // 循环动画回到第一帧
          }
          return next;
        });
        lastFrameTimeRef.current = timestamp;
      }

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [state, currentFrame, frames, config.loop, onAnimationComplete]);

  const currentFrameData = frames[currentFrame] ?? frames[0];
  const frameUrl = `${import.meta.env.BASE_URL}${ANIMATION_BASE_PATH}/${currentFrameData.file}`;

  return {
    currentFrame,
    frameUrl,
    totalFrames: frames.length,
  };
}