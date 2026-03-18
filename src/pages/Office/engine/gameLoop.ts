/**
 * Game Loop
 * 游戏主循环 - 管理更新和渲染
 */

import { OfficeGameState } from './officeState';
import { updateCharacter } from './characters';
import { updateMatrixEffect } from './matrixEffect';
import { renderFrame } from './renderer';
import { MAX_DELTA_TIME } from './constants';
import { OfficeAssets } from '../sprites/spriteLoader';

// ── Game Loop Class ──────────────────────────────────────────────────

export class GameLoop {
  private animationFrameId: number | null = null;
  private lastTime = 0;
  private state: OfficeGameState;
  private ctx: CanvasRenderingContext2D | null = null;
  private assets: OfficeAssets | null = null;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private running = false;

  constructor(state: OfficeGameState) {
    this.state = state;
    this.tick = this.tick.bind(this);
  }

  /**
   * 设置渲染上下文和资源
   */
  setup(
    ctx: CanvasRenderingContext2D,
    assets: OfficeAssets,
    width: number,
    height: number
  ): void {
    this.ctx = ctx;
    this.assets = assets;
    this.viewportWidth = width;
    this.viewportHeight = height;

    // 设置像素完美渲染
    ctx.imageSmoothingEnabled = false;
  }

  /**
   * 更新视口尺寸
   */
  resize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  /**
   * 启动游戏循环
   */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = 0;
    this.animationFrameId = requestAnimationFrame(this.tick);
  }

  /**
   * 停止游戏循环
   */
  stop(): void {
    this.running = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * 检查是否正在运行
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * 单帧更新
   */
  private tick(timestamp: number): void {
    if (!this.running) return;

    // 计算 delta time
    const rawDt = this.lastTime === 0 ? 0 : (timestamp - this.lastTime) / 1000;
    const dt = Math.min(rawDt, MAX_DELTA_TIME);
    this.lastTime = timestamp;

    // 更新游戏状态
    this.update(dt);

    // 渲染
    this.render();

    // 请求下一帧
    this.animationFrameId = requestAnimationFrame(this.tick);
  }

  /**
   * 更新游戏状态
   */
  private update(dt: number): void {
    const toDelete: string[] = [];

    // 更新所有角色
    for (const ch of this.state.characters.values()) {
      // 处理矩阵特效动画
      if (ch.matrixEffect) {
        const stillActive = updateMatrixEffect(ch, dt);
        if (!stillActive) {
          if (ch.matrixEffect === 'despawn') {
            // despawn 完成 - 标记删除
            toDelete.push(ch.id);
          }
          ch.matrixEffect = null;
          ch.matrixEffectTimer = 0;
          ch.matrixEffectSeeds = [];
        }
        continue; // 矩阵特效期间跳过正常 FSM
      }

      // 正常角色更新
      updateCharacter(
        ch,
        dt,
        this.state.tileMap,
        this.state.blockedTiles,
        this.state.walkableTiles,
        this.state.seats
      );
    }

    // 删除 despawn 完成的角色
    for (const id of toDelete) {
      this.state.characters.delete(id);
    }

    // 更新相机
    this.state.updateCamera(this.viewportWidth, this.viewportHeight, dt);
  }

  /**
   * 渲染帧
   */
  private render(): void {
    if (!this.ctx || !this.assets) return;

    // 确保像素完美
    this.ctx.imageSmoothingEnabled = false;

    renderFrame(
      this.ctx,
      this.state,
      this.assets,
      this.viewportWidth,
      this.viewportHeight
    );
  }
}

// ── Functional API ───────────────────────────────────────────────────

/**
 * 启动游戏循环（函数式 API）
 */
export function startGameLoop(
  canvas: HTMLCanvasElement,
  state: OfficeGameState,
  assets: OfficeAssets
): () => void {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  let lastTime = 0;
  let rafId = 0;
  let stopped = false;

  const frame = (time: number) => {
    if (stopped) return;

    const dt = lastTime === 0 ? 0 : Math.min((time - lastTime) / 1000, MAX_DELTA_TIME);
    lastTime = time;

    // 更新
    const toDelete: string[] = [];
    for (const ch of state.characters.values()) {
      if (ch.matrixEffect) {
        const stillActive = updateMatrixEffect(ch, dt);
        if (!stillActive) {
          if (ch.matrixEffect === 'despawn') {
            toDelete.push(ch.id);
          }
          ch.matrixEffect = null;
          ch.matrixEffectTimer = 0;
          ch.matrixEffectSeeds = [];
        }
        continue;
      }

      updateCharacter(ch, dt, state.tileMap, state.blockedTiles, state.walkableTiles, state.seats);
    }

    for (const id of toDelete) {
      state.characters.delete(id);
    }

    state.updateCamera(canvas.width, canvas.height, dt);

    // 渲染
    ctx.imageSmoothingEnabled = false;
    renderFrame(ctx, state, assets, canvas.width, canvas.height);

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);

  // 返回停止函数
  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

// ── Callback-based API ───────────────────────────────────────────────

export interface GameLoopCallbacks {
  update: (dt: number) => void;
  render: (ctx: CanvasRenderingContext2D) => void;
}

/**
 * 启动带回调的游戏循环
 */
export function startGameLoopWithCallbacks(
  canvas: HTMLCanvasElement,
  callbacks: GameLoopCallbacks
): () => void {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  let lastTime = 0;
  let rafId = 0;
  let stopped = false;

  const frame = (time: number) => {
    if (stopped) return;

    const dt = lastTime === 0 ? 0 : Math.min((time - lastTime) / 1000, MAX_DELTA_TIME);
    lastTime = time;

    callbacks.update(dt);

    ctx.imageSmoothingEnabled = false;
    callbacks.render(ctx);

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);

  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}
