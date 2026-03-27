/**
 * Desktop Pet Page
 * 桌面宠物页面 - 显示可爱的螃蟹机器人动画
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { invokeIpc } from '@/lib/api-client';

type AnimationMode = 'thinking' | 'listening' | 'typing';

interface AnimationFrame {
  file: string;
  duration: number;
}

const ANIMATION_CONFIG = {
  width: 128,
  height: 128,
  animations: {
    thinking: [
      { file: 'pet_thinking_frame_0.png', duration: 280 },
      { file: 'pet_thinking_frame_1.png', duration: 280 },
    ] satisfies AnimationFrame[],
    typing: [
      { file: 'pet_frame_0.png', duration: 220 },
      { file: 'pet_frame_1.png', duration: 220 },
    ] satisfies AnimationFrame[],
    listening: [
      { file: 'pet_listening_frame_0.png', duration: 160 },
      { file: 'pet_listening_frame_1.png', duration: 160 },
    ] satisfies AnimationFrame[],
  } as const satisfies Record<AnimationMode, AnimationFrame[]>,
};

const LONG_PRESS_DURATION_MS = 400;
const TYPING_ANIMATION_DURATION_MS = 5000;

const DesktopPet: React.FC = () => {
  const [animationMode, setAnimationMode] = useState<AnimationMode>('thinking');
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const animationRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isListeningRef = useRef(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const clearTypingTimer = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, []);

  const switchAnimationMode = useCallback((nextMode: AnimationMode) => {
    setCurrentFrame(0);
    lastFrameTimeRef.current = 0;
    setAnimationMode(nextMode);
  }, []);

  const stopListeningAnimation = useCallback((nextMode: AnimationMode = 'thinking') => {
    if (!isListeningRef.current) {
      return;
    }

    isListeningRef.current = false;
    switchAnimationMode(nextMode);
  }, [switchAnimationMode]);

  const playTypingAnimation = useCallback(() => {
    clearTypingTimer();
    switchAnimationMode('typing');
    typingTimerRef.current = window.setTimeout(() => {
      switchAnimationMode('thinking');
    }, TYPING_ANIMATION_DURATION_MS);
  }, [clearTypingTimer, switchAnimationMode]);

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

  useEffect(() => {
    const frames = ANIMATION_CONFIG.animations[animationMode];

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
            return 0;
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
  }, [animationMode, currentFrame]);

  useEffect(
    () => () => {
      clearLongPressTimer();
      clearTypingTimer();
    },
    [clearLongPressTimer, clearTypingTimer]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) {
        return;
      }

      const startPoint = { x: e.screenX, y: e.screenY };
      pressStartRef.current = startPoint;
      lastPointerRef.current = startPoint;
      setIsDragging(false);
      clearLongPressTimer();

      longPressTimerRef.current = window.setTimeout(() => {
        const currentPoint = lastPointerRef.current ?? startPoint;
        const hasMoved =
          currentPoint.x !== startPoint.x ||
          currentPoint.y !== startPoint.y;

        if (hasMoved) {
          return;
        }

        isListeningRef.current = true;
        console.log("[Pet] Long press detected - switching to listening mode");
        clearTypingTimer();
        switchAnimationMode('listening');
        setIsDragging(false);
      }, LONG_PRESS_DURATION_MS);

      e.preventDefault();
    },
    [clearLongPressTimer, clearTypingTimer, switchAnimationMode]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!pressStartRef.current || !lastPointerRef.current) {
        return;
      }

      const totalDx = e.screenX - pressStartRef.current.x;
      const totalDy = e.screenY - pressStartRef.current.y;
      const hasMoved = totalDx !== 0 || totalDy !== 0;

      if (!isDragging && hasMoved) {
        clearLongPressTimer();
        clearTypingTimer();
        stopListeningAnimation();
        setIsDragging(true);
      }

      if (!hasMoved) {
        return;
      }

      const dx = e.screenX - lastPointerRef.current.x;
      const dy = e.screenY - lastPointerRef.current.y;

      if (dx !== 0 || dy !== 0) {
        invokeIpc('window:move-by', { dx, dy });
        lastPointerRef.current = { x: e.screenX, y: e.screenY };
      }
    },
    [clearLongPressTimer, clearTypingTimer, isDragging, stopListeningAnimation]
  );

  const handleMouseUp = useCallback(() => {
    clearLongPressTimer();
    if (isListeningRef.current) {
      isListeningRef.current = false;
      playTypingAnimation();
    }
    setIsDragging(false);
    pressStartRef.current = null;
    lastPointerRef.current = null;
  }, [clearLongPressTimer, playTypingAnimation]);

  const handleDoubleClick = useCallback(() => {
    console.log('Pet double-clicked! 🦀');
  }, []);

  const activeFrames = ANIMATION_CONFIG.animations[animationMode];
  const currentFrameData = activeFrames[currentFrame] ?? activeFrames[0];
  const frameUrl = `${import.meta.env.BASE_URL}assets/pet/${currentFrameData.file}`;

  return (
    <div
      className="desktop-pet-container"
      style={{
        width: ANIMATION_CONFIG.width,
        height: ANIMATION_CONFIG.height,
        cursor: animationMode === 'listening' ? 'pointer' : isDragging ? 'grabbing' : 'grab',
        position: 'relative',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        backgroundColor: 'transparent',
        boxShadow: animationMode === 'listening' ? '0 0 20px rgba(0, 200, 255, 0.8)' : 'none',
        borderRadius: '50%',
      } as React.CSSProperties}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onMouseEnter={() => setIsHovered(true)}
      onDoubleClick={handleDoubleClick}
    >
      {/* Pet sprite */}
      <img
        src={frameUrl}
        alt="Desktop Pet"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          pointerEvents: 'none',
          transition: isHovered ? 'transform 0.2s ease' : 'none',
          transform: isHovered ? 'scale(1.05)' : 'scale(1)',
        }}
        draggable={false}
      />
    </div>
  );
};

export default DesktopPet;
