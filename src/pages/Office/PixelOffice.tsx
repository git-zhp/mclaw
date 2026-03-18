/**
 * PixelOffice Component
 * 游戏引擎与 React 的桥接组件
 * - 集成 OfficeGameState 和 GameLoop
 * - 响应式 Canvas 尺寸和 DPR 适配
 * - 缩放、平移、点击选择、悬停检测
 */

import React, { useRef, useEffect, useCallback, useState } from 'react';
import { OfficeGameState } from './engine/officeState';
import { GameLoop } from './engine/gameLoop';
import { loadAllAssets, OfficeAssets } from './sprites/spriteLoader';
import {
  MIN_ZOOM,
  MAX_ZOOM,
  TILE_SIZE,
} from './engine/constants';

// ── Props Interface ─────────────────────────────────────────────────

export interface PixelOfficeProps {
  /** 游戏状态实例（必须） */
  gameState: OfficeGameState;
  /** 代理选择回调 */
  onAgentSelect?: (agentId: string | null) => void;
  /** 代理悬停回调，传递 agentId 和屏幕坐标 */
  onAgentHover?: (agentId: string | null, screenPos?: { x: number; y: number }) => void;
  /** 额外 CSS 类 */
  className?: string;
  /** 紧凑模式：隐藏操作提示和角色计数，增大缩放比例 */
  compact?: boolean;
}

// ── Handle Interface ────────────────────────────────────────────────

export interface PixelOfficeHandle {
  getCanvas: () => HTMLCanvasElement | null;
  centerOnAgent: (agentId: string) => void;
  resetView: () => void;
}

// ── Component ───────────────────────────────────────────────────────

export const PixelOffice = React.forwardRef<PixelOfficeHandle, PixelOfficeProps>(
  ({ gameState, onAgentSelect, onAgentHover, className, compact = false }, ref) => {
    // Refs
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const gameLoopRef = useRef<GameLoop | null>(null);
    const assetsRef = useRef<OfficeAssets | null>(null);

    // 平移状态
    const isPanningRef = useRef(false);
    const lastPanPosRef = useRef({ x: 0, y: 0 });
    const spaceDownRef = useRef(false);

    // 加载状态
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // 视口尺寸（CSS 像素）
    const viewportSizeRef = useRef({ width: 0, height: 0 });

    // ── Expose handle via ref ─────────────────────────────────────────

    React.useImperativeHandle(ref, () => ({
      getCanvas: () => canvasRef.current,
      centerOnAgent: (agentId: string) => {
        const ch = gameState.getCharacter(agentId);
        if (ch && containerRef.current) {
          const { width, height } = viewportSizeRef.current;
          gameState.targetCameraX = ch.x * gameState.zoom - width / 2;
          gameState.targetCameraY = ch.y * gameState.zoom - height / 2;
        }
      },
      resetView: () => {
        gameState.cameraX = 0;
        gameState.cameraY = 0;
        gameState.targetCameraX = 0;
        gameState.targetCameraY = 0;
        gameState.cameraFollowId = null;
      },
    }));

    // ── 初始化：加载资源和启动游戏循环 ─────────────────────────────────

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoadError('无法获取 Canvas 2D 上下文');
        return;
      }

      let mounted = true;

      // 加载布局（如果尚未加载）
      if (gameState.tileMap.length === 0) {
        gameState.loadLayout();
      }

      // 加载资源
      loadAllAssets()
        .then((assets) => {
          if (!mounted) return;

          assetsRef.current = assets;

          // 设置家具图片到游戏状态
          const furnitureImages = new Map<string, HTMLImageElement>();
          for (const [id, asset] of assets.furniture) {
            furnitureImages.set(id, asset.image);
          }
          gameState.setFurnitureImages(furnitureImages);

          // 计算自适配缩放让整个办公室恰好填充视口
          const layout = gameState.layout;
          const mapWidth = layout.cols * TILE_SIZE;
          const mapHeight = layout.rows * TILE_SIZE;
          
          const containerEl = containerRef.current;
          if (containerEl) {
            const rect = containerEl.getBoundingClientRect();
            const viewW = rect.width;
            const viewH = rect.height;
            if (viewW > 0 && viewH > 0) {
              // compact 模式下使用更大的缩放因子，减少空白区域
              const fillFactor = compact ? 0.98 : 0.92;
              const fitZoom = Math.min(viewW / mapWidth, viewH / mapHeight) * fillFactor;
              const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fitZoom));
              gameState.setZoom(clampedZoom);
          
              // 居中相机
              gameState.cameraX = (mapWidth * clampedZoom - viewW) / 2;
              gameState.cameraY = (mapHeight * clampedZoom - viewH) / 2;
              gameState.targetCameraX = gameState.cameraX;
              gameState.targetCameraY = gameState.cameraY;
            }
          }

          // 初始化游戏循环
          const { width, height } = viewportSizeRef.current;
          const gameLoop = new GameLoop(gameState);
          gameLoop.setup(ctx, assets, width || 800, height || 600);
          gameLoop.start();
          gameLoopRef.current = gameLoop;

          setLoading(false);
        })
        .catch((err) => {
          if (!mounted) return;
          console.error('Failed to load office assets:', err);
          setLoadError(err?.message || '加载资源失败');
        });

      return () => {
        mounted = false;
        gameLoopRef.current?.stop();
        gameLoopRef.current = null;
      };
    }, [gameState]);

    // ── 响应式尺寸调整 ──────────────────────────────────────────────────

    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const handleResize = (entries?: ResizeObserverEntry[]) => {
        let width: number;
        let height: number;

        if (entries && entries[0]) {
          const rect = entries[0].contentRect;
          width = rect.width;
          height = rect.height;
        } else {
          const rect = container.getBoundingClientRect();
          width = rect.width;
          height = rect.height;
        }

        if (width === 0 || height === 0) return;

        const dpr = window.devicePixelRatio || 1;

        // 设置 Canvas 物理尺寸
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);

        // 设置 Canvas CSS 尺寸
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        // 应用 DPR 缩放
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.scale(dpr, dpr);
          ctx.imageSmoothingEnabled = false;
        }

        // 更新视口尺寸引用
        viewportSizeRef.current = { width, height };

        // 通知 GameLoop
        gameLoopRef.current?.resize(width, height);
      };

      // 初始尺寸
      handleResize();

      // 监听尺寸变化
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      return () => {
        resizeObserver.disconnect();
      };
    }, []);

    // ── 初始缩放设置（已移到资源加载完成后，使用自适配计算）────────────────

    // ── 键盘事件：空格键平移 ────────────────────────────────────────────

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space' && !e.repeat) {
          spaceDownRef.current = true;
        }
      };

      const handleKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          spaceDownRef.current = false;
          isPanningRef.current = false;
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);

      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
      };
    }, []);

    // ── 滚轮缩放 ────────────────────────────────────────────────────────

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const handleWheel = (e: WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.5 : 0.5;
        const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, gameState.zoom + delta));
        gameState.setZoom(newZoom);
      };

      canvas.addEventListener('wheel', handleWheel, { passive: false });
      return () => {
        canvas.removeEventListener('wheel', handleWheel);
      };
    }, [gameState]);

    // ── 鼠标按下 ────────────────────────────────────────────────────────

    const handleMouseDown = useCallback(
      (e: React.MouseEvent) => {
        // 中键拖拽或空格+左键拖拽
        if (e.button === 1 || (e.button === 0 && spaceDownRef.current)) {
          isPanningRef.current = true;
          lastPanPosRef.current = { x: e.clientX, y: e.clientY };
          e.preventDefault();
        }
      },
      []
    );

    // ── 鼠标移动 ────────────────────────────────────────────────────────

    const handleMouseMove = useCallback(
      (e: React.MouseEvent) => {
        if (isPanningRef.current) {
          // 平移中
          const dx = e.clientX - lastPanPosRef.current.x;
          const dy = e.clientY - lastPanPosRef.current.y;
          // eslint-disable-next-line react-hooks/immutability -- gameState is a mutable game engine instance
          gameState.cameraX -= dx;
          gameState.cameraY -= dy;
          gameState.targetCameraX = gameState.cameraX;
          gameState.targetCameraY = gameState.cameraY;
          lastPanPosRef.current = { x: e.clientX, y: e.clientY };
        } else {
          // 悬停检测
          const canvas = canvasRef.current;
          if (!canvas) return;

          const rect = canvas.getBoundingClientRect();
          const screenX = e.clientX - rect.left;
          const screenY = e.clientY - rect.top;

          // 转换为世界坐标
          const worldX = (screenX + gameState.cameraX) / gameState.zoom;
          const worldY = (screenY + gameState.cameraY) / gameState.zoom;

          const hitId = gameState.hitTestCharacter(worldX, worldY);
          gameState.hoverAgent(hitId);
          onAgentHover?.(hitId, hitId ? { x: screenX, y: screenY } : undefined);
        }
      },
      [gameState, onAgentHover]
    );

    // ── 鼠标松开 ────────────────────────────────────────────────────────

    const handleMouseUp = useCallback(() => {
      isPanningRef.current = false;
    }, []);

    // ── 鼠标离开 ────────────────────────────────────────────────────────

    const handleMouseLeave = useCallback(() => {
      isPanningRef.current = false;
      gameState.hoverAgent(null);
      onAgentHover?.(null, undefined);
    }, [gameState, onAgentHover]);

    // ── 点击选择 ────────────────────────────────────────────────────────

    const handleClick = useCallback(
      (e: React.MouseEvent) => {
        // 忽略非左键点击
        if (e.button !== 0) return;

        // 如果刚刚在平移，忽略点击
        if (spaceDownRef.current) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        // 转换为世界坐标
        const worldX = (screenX + gameState.cameraX) / gameState.zoom;
        const worldY = (screenY + gameState.cameraY) / gameState.zoom;

        const hitId = gameState.hitTestCharacter(worldX, worldY);
        gameState.selectAgent(hitId);

        // 如果点击了角色，让相机跟随
        if (hitId) {
          // eslint-disable-next-line react-hooks/immutability -- gameState is a mutable game engine instance
          gameState.cameraFollowId = hitId;
        }

        onAgentSelect?.(hitId);
      },
      [gameState, onAgentSelect]
    );

    // ── 双击居中 ────────────────────────────────────────────────────────

    const handleDoubleClick = useCallback(
      (e: React.MouseEvent) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        const worldX = (screenX + gameState.cameraX) / gameState.zoom;
        const worldY = (screenY + gameState.cameraY) / gameState.zoom;

        const hitId = gameState.hitTestCharacter(worldX, worldY);
        if (hitId) {
          // 双击角色：居中并跟随
          gameState.selectAgent(hitId);
          // eslint-disable-next-line react-hooks/immutability -- gameState is a mutable game engine instance
          gameState.cameraFollowId = hitId;
          const ch = gameState.getCharacter(hitId);
          if (ch) {
            const { width, height } = viewportSizeRef.current;
            gameState.targetCameraX = ch.x * gameState.zoom - width / 2;
            gameState.targetCameraY = ch.y * gameState.zoom - height / 2;
          }
          onAgentSelect?.(hitId);
        } else {
          // 双击空白：居中点击位置
          const { width, height } = viewportSizeRef.current;
          gameState.targetCameraX = worldX * gameState.zoom - width / 2;
          gameState.targetCameraY = worldY * gameState.zoom - height / 2;
          gameState.cameraFollowId = null;
        }
      },
      [gameState, onAgentSelect]
    );

    // ── 计算光标样式 ────────────────────────────────────────────────────

    const getCursorStyle = useCallback((): string => {
      if (isPanningRef.current || spaceDownRef.current) {
        return 'grabbing';
      }
      if (gameState.hoveredAgentId) {
        return 'pointer';
      }
      return 'default';
    }, [gameState.hoveredAgentId]);

    // ── 渲染 ────────────────────────────────────────────────────────────

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full overflow-hidden bg-[#1a1a2e] ${className || ''}`}
      >
        {/* 加载中覆盖层 */}
        {loading && !loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900/80 z-10">
            <div className="text-center">
              <div className="animate-spin w-8 h-8 border-2 border-green-400 border-t-transparent rounded-full mx-auto mb-3" />
              <p className="text-green-400 font-mono text-sm">Loading office assets...</p>
            </div>
          </div>
        )}

        {/* 错误覆盖层 */}
        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900/80 z-10">
            <div className="text-center">
              <p className="text-red-400 font-mono text-sm mb-2">Error: {loadError}</p>
              <button
                className="px-4 py-2 bg-red-600/50 hover:bg-red-600/70 text-white rounded text-sm"
                onClick={() => window.location.reload()}
              >
                重新加载
              </button>
            </div>
          </div>
        )}

        {/* Canvas */}
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          onContextMenu={(e) => e.preventDefault()}
          className="block w-full h-full"
          style={{
            imageRendering: 'pixelated',
            cursor: getCursorStyle(),
          }}
        />

        {/* 缩放指示器 */}
        <div className={`absolute bottom-4 right-4 bg-black/60 px-3 py-1.5 rounded-lg pointer-events-none ${compact ? 'px-2 py-1' : ''}`}>
          <span className={`text-white/80 font-mono ${compact ? 'text-[10px]' : 'text-xs'}`}>
            {Math.round(gameState.zoom * 100 / (window.devicePixelRatio || 1))}%
          </span>
        </div>

        {/* 角色计数 - compact 模式下隐藏 */}
        {!compact && (
          <div className="absolute top-4 right-4 bg-black/60 px-3 py-2 rounded-lg pointer-events-none">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-white/80 text-xs font-mono">
                {Array.from(gameState.characters.values()).filter((c) => c.isActive).length} /{' '}
                {gameState.characters.size} active
              </span>
            </div>
          </div>
        )}

        {/* 操作提示 - compact 模式下隐藏 */}
        {!compact && (
          <div className="absolute bottom-4 left-4 bg-black/60 px-3 py-2 rounded-lg pointer-events-none">
            <div className="text-white/60 text-xs font-mono space-y-1">
              <div>滚轮: 缩放 | 中键拖拽: 平移</div>
              <div>点击: 选择 | 双击: 跟随</div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

PixelOffice.displayName = 'PixelOffice';

export default PixelOffice;
