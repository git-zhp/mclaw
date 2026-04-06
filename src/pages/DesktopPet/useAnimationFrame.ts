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
  isLoaded: boolean;
}

/** 预加载的图片缓存 */
const imageCache = new Set<string>();
let preloadPromise: Promise<void> | null = null;

/**
 * 预加载所有动画帧
 */
async function preloadAllFrames(): Promise<void> {
  const urls: string[] = [];

  Object.values(ANIMATIONS).forEach((config) => {
    config.frames.forEach((frame) => {
      const url = `${import.meta.env.BASE_URL}${ANIMATION_BASE_PATH}/${frame.file}`;
      if (!imageCache.has(url)) {
        urls.push(url);
      }
    });
  });

  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            imageCache.add(url);
            resolve();
          };
          img.onerror = () => {
            // 即使加载失败也继续
            resolve();
          };
          img.src = url;
        })
    )
  );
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
  const [isLoaded, setIsLoaded] = useState(false);

  const animationRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const stateRef = useRef<PetState>(state);
  const frameRef = useRef<number>(0);

  // 预加载所有帧
  useEffect(() => {
    if (!preloadPromise) {
      preloadPromise = preloadAllFrames();
    }
    preloadPromise.then(() => setIsLoaded(true));
  }, []);

  // 状态变化时重置帧
  useEffect(() => {
    if (stateRef.current !== state) {
      stateRef.current = state;
      frameRef.current = 0;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCurrentFrame(0);
      lastFrameTimeRef.current = 0;
    }
  }, [state]);

  // 动画完成回调（使用 ref 避免依赖变化）
  const onAnimationCompleteRef = useRef(onAnimationComplete);
  useEffect(() => {
    onAnimationCompleteRef.current = onAnimationComplete;
  }, [onAnimationComplete]);

  // 动画循环（独立于 currentFrame 状态）
  useEffect(() => {
    const config = ANIMATIONS[state];

    const animate = (timestamp: number) => {
      // 初始化时间
      if (!lastFrameTimeRef.current) {
        lastFrameTimeRef.current = timestamp;
      }

      const frames = config.frames;
      const currentFrameIndex = frameRef.current;
      const currentDuration = frames[currentFrameIndex]?.duration ?? frames[0].duration;
      const elapsed = timestamp - lastFrameTimeRef.current;

      if (elapsed >= currentDuration) {
        // 修复时间累积：防止严重卡顿时连续播放过多帧（防跳帧快进）
        if (elapsed >= currentDuration * 3) {
          lastFrameTimeRef.current = timestamp; // 直接重置，放弃追赶过期时间
        } else {
          lastFrameTimeRef.current += currentDuration;
        }

        const nextFrame = currentFrameIndex + 1;

        if (nextFrame >= frames.length) {
          // 非循环动画播放完成
          if (!config.loop) {
            console.log(`[AnimationFrame] Single-play animation finished: state=${stateRef.current}`);
            onAnimationCompleteRef.current?.();
            // 保持在最后一帧，不再继续动画
            return;
          }
          // 循环动画回到第一帧
          frameRef.current = 0;
          setCurrentFrame(0);
        } else {
          frameRef.current = nextFrame;
          setCurrentFrame(nextFrame);
        }
      }

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [state]); // 仅依赖 state，不依赖 currentFrame

  const config = ANIMATIONS[state];
  const currentFrameData = config.frames[currentFrame] ?? config.frames[0];
  const frameUrl = `${import.meta.env.BASE_URL}${ANIMATION_BASE_PATH}/${currentFrameData.file}`;

  return {
    currentFrame,
    frameUrl,
    totalFrames: config.frames.length,
    isLoaded,
  };
}