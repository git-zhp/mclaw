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
  const { state, transition, isAnimationLocked, pauseDuration } = usePetStateMachine();
  const [isHovered, setIsHovered] = useState(false);

  // 拖拽相关（右键拖动）
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);

  // 左键长按相关
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const workingTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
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

  // 清除停留计时器
  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  // 动画播放完成回调
  const handleAnimationComplete = useCallback(() => {
    transition('animation-complete');
  }, [transition]);

  // 帧动画
  const { frameUrl, isLoaded } = useAnimationFrame({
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

  // 监听 pausing 状态开始停留计时
  useEffect(() => {
    if (state === 'pausing' && pauseDuration > 0) {
      clearPauseTimer();
      pauseTimerRef.current = window.setTimeout(() => {
        transition('pause-end');
      }, pauseDuration);
    }
    return () => clearPauseTimer();
  }, [state, pauseDuration, transition, clearPauseTimer]);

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
      clearPauseTimer();
    },
    [clearLongPressTimer, clearWorkingTimer, clearPauseTimer]
  );

  // 鼠标按下
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const startPoint = { x: e.screenX, y: e.screenY };

      // 右键：开始拖动
      if (e.button === 2) {
        dragStartRef.current = startPoint;
        lastPointerRef.current = startPoint;
        isDraggingRef.current = false;
        transition('drag-start');
        e.preventDefault();
        return;
      }

      // 左键：点击/长按
      if (e.button !== 0) return;

      // 如果动画锁定，忽略点击
      if (isAnimationLocked) {
        e.preventDefault();
        return;
      }

      pressStartRef.current = startPoint;
      lastPointerRef.current = startPoint;
      pressStartTimeRef.current = Date.now();
      clearLongPressTimer();

      // 设置长按计时器
      longPressTimerRef.current = window.setTimeout(() => {
        transition('long-press-start');
      }, PET_CONFIG.longPressDuration);

      e.preventDefault();
    },
    [clearLongPressTimer, transition, isAnimationLocked]
  );

  // 鼠标移动
  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // 右键拖动
      if (dragStartRef.current && lastPointerRef.current) {
        const dx = e.screenX - lastPointerRef.current.x;
        const dy = e.screenY - lastPointerRef.current.y;

        if (dx !== 0 || dy !== 0) {
          if (!isDraggingRef.current) {
            isDraggingRef.current = true;
          }
          invokeIpc('window:move-by', { dx, dy });
          lastPointerRef.current = { x: e.screenX, y: e.screenY };
        }
        return;
      }

      // 左键移动检测
      if (!pressStartRef.current || !lastPointerRef.current) return;

      const totalDx = e.screenX - pressStartRef.current.x;
      const totalDy = e.screenY - pressStartRef.current.y;
      const hasMoved =
        Math.abs(totalDx) > PET_CONFIG.dragThreshold ||
        Math.abs(totalDy) > PET_CONFIG.dragThreshold;

      if (hasMoved) {
        clearLongPressTimer();
      }

      lastPointerRef.current = { x: e.screenX, y: e.screenY };
    },
    [clearLongPressTimer]
  );

  // 鼠标松开
  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // 右键松开：结束拖动
      if (e.button === 2) {
        isDraggingRef.current = false;
        dragStartRef.current = null;
        lastPointerRef.current = null;
        transition('drag-end');
        return;
      }

      // 左键松开
      if (e.button !== 0) return;

      const pressDuration = Date.now() - pressStartTimeRef.current;
      const wasLongPress = pressDuration >= PET_CONFIG.longPressDuration;

      clearLongPressTimer();

      // 如果当前是 thinking 状态，松开触发 working
      if (state === 'thinking') {
        transition('long-press-end');
      } else if (!wasLongPress && !isAnimationLocked) {
        // 短按点击
        transition('click');
      }

      pressStartRef.current = null;
      lastPointerRef.current = null;
    },
    [clearLongPressTimer, state, transition, isAnimationLocked]
  );

  // 鼠标离开
  const handleMouseLeave = useCallback(() => {
    clearLongPressTimer();

    // 如果正在拖拽，结束拖拽
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      transition('drag-end');
    }

    dragStartRef.current = null;
    lastPointerRef.current = null;
    pressStartRef.current = null;
  }, [clearLongPressTimer, transition]);

  // 阻止右键菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // 获取状态对应的样式
  const getStateStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {
      width: PET_CONFIG.width,
      height: PET_CONFIG.height,
      cursor: state === 'dragging' ? 'grabbing' : 'grab',
      position: 'relative',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      backgroundColor: 'transparent',
      borderRadius: '50%',
      opacity: isLoaded ? 1 : 0,
      transition: 'opacity 0.3s ease',
      // 优化渲染，减少虚影
      willChange: 'opacity',
      WebkitTransform: 'translateZ(0)',
      transform: 'translateZ(0)',
    };

    return baseStyle;
  };

  // 图片样式
  const imgStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    pointerEvents: 'none',
    // 优化渲染性能
    WebkitBackfaceVisibility: 'hidden',
    backfaceVisibility: 'hidden',
    WebkitTransform: isHovered ? 'scale(1.05) translateZ(0)' : 'translateZ(0)',
    transform: isHovered ? 'scale(1.05) translateZ(0)' : 'translateZ(0)',
    willChange: 'transform',
    transition: isHovered ? 'transform 0.2s ease' : 'none',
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
      onContextMenu={handleContextMenu}
    >
      <img
        src={frameUrl}
        alt="Desktop Pet"
        style={imgStyle}
        draggable={false}
      />
    </div>
  );
};

export default DesktopPet;