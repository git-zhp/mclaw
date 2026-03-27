/**
 * Desktop Pet Page
 * 桌面宠物页面 - 显示可爱的螃蟹机器人动画
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { invokeIpc } from '@/lib/api-client';
import { usePetStateMachine } from './usePetStateMachine';
import { useAnimationFrame } from './useAnimationFrame';
import { usePetMovement } from './usePetMovement';
import { PET_CONFIG } from './constants';

const DesktopPet: React.FC = () => {
  const { state, transition } = usePetStateMachine();
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // 拖拽相关
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const workingTimerRef = useRef<number | null>(null);
  const pressStartTimeRef = useRef<number>(0);

  // 清除长按计时器
  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // 清除工作计时器
  const clearWorkingTimer = useCallback(() => {
    if (workingTimerRef.current !== null) {
      window.clearTimeout(workingTimerRef.current);
      workingTimerRef.current = null;
    }
  }, []);

  // 动画播放完成回调
  const handleAnimationComplete = useCallback(() => {
    transition('animation-complete');
  }, [transition]);

  // 帧动画
  const { frameUrl } = useAnimationFrame({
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
  });

  // 监听 working 状态开始计时
  useEffect(() => {
    if (state === 'working') {
      clearWorkingTimer();
      workingTimerRef.current = window.setTimeout(() => {
        transition('working-timeout');
      }, PET_CONFIG.workingDuration);
    }
    return () => clearWorkingTimer();
  }, [state, transition, clearWorkingTimer]);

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
      clearWorkingTimer();
    },
    [clearLongPressTimer, clearWorkingTimer]
  );

  // 鼠标按下
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;

      const startPoint = { x: e.screenX, y: e.screenY };
      pressStartRef.current = startPoint;
      lastPointerRef.current = startPoint;
      pressStartTimeRef.current = Date.now();
      setIsDragging(false);
      clearLongPressTimer();

      // 设置长按计时器
      longPressTimerRef.current = window.setTimeout(() => {
        const currentPoint = lastPointerRef.current ?? startPoint;
        const hasMoved =
          currentPoint.x !== startPoint.x || currentPoint.y !== startPoint.y;

        if (hasMoved) return;

        console.log('[Pet] Long press detected - switching to thinking mode');
        transition('long-press-start');
        setIsDragging(false);
      }, PET_CONFIG.longPressDuration);

      e.preventDefault();
    },
    [clearLongPressTimer, transition]
  );

  // 鼠标移动（拖拽）
  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!pressStartRef.current || !lastPointerRef.current) return;

      const totalDx = e.screenX - pressStartRef.current.x;
      const totalDy = e.screenY - pressStartRef.current.y;
      const hasMoved =
        Math.abs(totalDx) > PET_CONFIG.dragThreshold ||
        Math.abs(totalDy) > PET_CONFIG.dragThreshold;

      if (!isDragging && hasMoved) {
        clearLongPressTimer();
        setIsDragging(true);
      }

      if (!hasMoved) return;

      const dx = e.screenX - lastPointerRef.current.x;
      const dy = e.screenY - lastPointerRef.current.y;

      if (dx !== 0 || dy !== 0) {
        invokeIpc('window:move-by', { dx, dy });
        lastPointerRef.current = { x: e.screenX, y: e.screenY };
      }
    },
    [clearLongPressTimer, isDragging]
  );

  // 鼠标松开
  const handleMouseUp = useCallback(() => {
    const pressDuration = Date.now() - pressStartTimeRef.current;
    const wasLongPress = pressDuration >= PET_CONFIG.longPressDuration;

    clearLongPressTimer();

    // 如果当前是 thinking 状态，松开触发 working
    if (state === 'thinking') {
      transition('long-press-end');
    } else if (!wasLongPress && !isDragging) {
      // 短按点击（非拖拽）
      transition('click');
    }

    setIsDragging(false);
    pressStartRef.current = null;
    lastPointerRef.current = null;
  }, [clearLongPressTimer, state, isDragging, transition]);

  // 鼠标离开
  const handleMouseLeave = useCallback(() => {
    clearLongPressTimer();
    setIsDragging(false);
    pressStartRef.current = null;
    lastPointerRef.current = null;
  }, [clearLongPressTimer]);

  // 双击
  const handleDoubleClick = useCallback(() => {
    console.log('[Pet] Double-clicked!');
  }, []);

  // 获取状态对应的样式
  const getStateStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {
      width: PET_CONFIG.width,
      height: PET_CONFIG.height,
      cursor: isDragging ? 'grabbing' : 'grab',
      position: 'relative',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      backgroundColor: 'transparent',
      borderRadius: '50%',
    };

    // thinking 状态添加发光效果
    if (state === 'thinking') {
      return {
        ...baseStyle,
        boxShadow: '0 0 20px rgba(0, 200, 255, 0.8)',
      };
    }

    // working 状态添加不同颜色的发光
    if (state === 'working') {
      return {
        ...baseStyle,
        boxShadow: '0 0 20px rgba(255, 200, 0, 0.8)',
      };
    }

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
      onDoubleClick={handleDoubleClick}
    >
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