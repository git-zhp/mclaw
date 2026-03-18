/**
 * Matrix Effect - Digital Rain Spawn/Despawn Animation
 * 矩阵风格数字雨出生/消失特效
 */

import { Character } from '../office-types';
import {
  MATRIX_EFFECT_DURATION,
  MATRIX_SPRITE_COLS,
  MATRIX_SPRITE_ROWS,
  MATRIX_TRAIL_LENGTH,
  MATRIX_COLUMN_STAGGER_RANGE,
  MATRIX_HEAD_COLOR,
  MATRIX_TRAIL_OVERLAY_ALPHA,
  MATRIX_TRAIL_EMPTY_ALPHA,
  MATRIX_TRAIL_MID_THRESHOLD,
  MATRIX_TRAIL_DIM_THRESHOLD,
  MATRIX_FLICKER_FPS,
  MATRIX_FLICKER_VISIBILITY_THRESHOLD,
  CHARACTER_SPRITE_WIDTH,
  CHARACTER_DRAW_HEIGHT,
} from './constants';

// ── Utility Functions ────────────────────────────────────────────────

/**
 * 生成每列的随机种子
 */
export function generateMatrixSeeds(): number[] {
  const seeds: number[] = [];
  for (let i = 0; i < MATRIX_SPRITE_COLS; i++) {
    seeds.push(Math.random());
  }
  return seeds;
}

/**
 * 基于哈希的闪烁效果：约70%可见，产生微光效果
 */
function flickerVisible(col: number, row: number, time: number): boolean {
  const t = Math.floor(time * MATRIX_FLICKER_FPS);
  const hash = (col * 7 + row * 13 + t * 31) & 0xff;
  return hash < MATRIX_FLICKER_VISIBILITY_THRESHOLD;
}

// ── Matrix Effect Control ────────────────────────────────────────────

/**
 * 初始化矩阵特效
 */
export function initMatrixEffect(ch: Character, type: 'spawn' | 'despawn'): void {
  ch.matrixEffect = type;
  ch.matrixEffectTimer = 0;
  ch.matrixEffectSeeds = generateMatrixSeeds();
}

/**
 * 更新矩阵特效计时器
 * @returns true 如果特效仍在进行，false 如果已完成
 */
export function updateMatrixEffect(ch: Character, dt: number): boolean {
  if (!ch.matrixEffect) return false;

  ch.matrixEffectTimer += dt;

  if (ch.matrixEffectTimer >= MATRIX_EFFECT_DURATION) {
    if (ch.matrixEffect === 'spawn') {
      // spawn 完成 - 清除特效，恢复正常 FSM
      ch.matrixEffect = null;
      ch.matrixEffectTimer = 0;
      ch.matrixEffectSeeds = [];
      return false;
    } else {
      // despawn 完成 - 标记为需要删除
      return false;
    }
  }

  return true;
}

// ── Matrix Effect Rendering ──────────────────────────────────────────

/**
 * 渲染矩阵特效到 Canvas
 * 在角色位置绘制数字雨效果
 */
export function renderMatrixEffect(
  ctx: CanvasRenderingContext2D,
  ch: Character,
  spriteCanvas: OffscreenCanvas,
  x: number,
  y: number,
  zoom: number
): void {
  const progress = ch.matrixEffectTimer / MATRIX_EFFECT_DURATION;
  const isSpawn = ch.matrixEffect === 'spawn';
  const time = ch.matrixEffectTimer;
  const totalSweep = MATRIX_SPRITE_ROWS + MATRIX_TRAIL_LENGTH;

  // 获取精灵像素数据
  const spriteCtx = spriteCanvas.getContext('2d');
  if (!spriteCtx) return;

  // 注意：精灵是已缩放的，需要读取原始像素
  // 由于我们没有原始 SpriteData，我们直接从缩放后的 canvas 读取
  const spriteWidth = spriteCanvas.width;
  const spriteHeight = spriteCanvas.height;
  const imageData = spriteCtx.getImageData(0, 0, spriteWidth, spriteHeight);
  const pixels = imageData.data;

  // 计算每个像素在缩放坐标中的大小
  const pixelZoom = zoom;

  for (let col = 0; col < MATRIX_SPRITE_COLS; col++) {
    // 错开效果：每列在略微不同的时间开始
    const stagger = (ch.matrixEffectSeeds[col] ?? 0) * MATRIX_COLUMN_STAGGER_RANGE;
    const colProgress = Math.max(
      0,
      Math.min(1, (progress - stagger) / (1 - MATRIX_COLUMN_STAGGER_RANGE))
    );
    const headRow = colProgress * totalSweep;

    for (let row = 0; row < MATRIX_SPRITE_ROWS; row++) {
      // 从缩放后的画布读取像素颜色
      // 需要将 sprite 坐标映射到缩放后的坐标
      const srcX = Math.floor((col / MATRIX_SPRITE_COLS) * spriteWidth);
      const srcY = Math.floor((row / MATRIX_SPRITE_ROWS) * spriteHeight);
      const pixelIdx = (srcY * spriteWidth + srcX) * 4;
      
      const r = pixels[pixelIdx];
      const g = pixels[pixelIdx + 1];
      const b = pixels[pixelIdx + 2];
      const a = pixels[pixelIdx + 3];
      
      const hasPixel = a > 0;
      const pixelColor = hasPixel ? `rgba(${r}, ${g}, ${b}, ${a / 255})` : '';
      
      const distFromHead = headRow - row;
      const px = x + col * pixelZoom;
      const py = y + row * pixelZoom;

      if (isSpawn) {
        // Spawn: 头部向下扫描显示角色像素
        if (distFromHead < 0) {
          // 头部上方：不可见
          continue;
        } else if (distFromHead < 1) {
          // 头部像素：亮白绿色
          ctx.fillStyle = MATRIX_HEAD_COLOR;
          ctx.fillRect(px, py, pixelZoom, pixelZoom);
        } else if (distFromHead < MATRIX_TRAIL_LENGTH) {
          // 拖尾区域：显示角色像素带绿色叠加，或只显示绿色
          const trailPos = distFromHead / MATRIX_TRAIL_LENGTH;
          if (hasPixel) {
            // 绘制原始像素
            ctx.fillStyle = pixelColor;
            ctx.fillRect(px, py, pixelZoom, pixelZoom);
            // 绿色叠加随拖尾进度淡出
            const greenAlpha = (1 - trailPos) * MATRIX_TRAIL_OVERLAY_ALPHA;
            if (flickerVisible(col, row, time)) {
              ctx.fillStyle = `rgba(0, 255, 65, ${greenAlpha})`;
              ctx.fillRect(px, py, pixelZoom, pixelZoom);
            }
          } else {
            // 无角色像素：淡出的绿色拖尾
            if (flickerVisible(col, row, time)) {
              const alpha = (1 - trailPos) * MATRIX_TRAIL_EMPTY_ALPHA;
              ctx.fillStyle =
                trailPos < MATRIX_TRAIL_MID_THRESHOLD
                  ? `rgba(0, 255, 65, ${alpha})`
                  : trailPos < MATRIX_TRAIL_DIM_THRESHOLD
                    ? `rgba(0, 170, 40, ${alpha})`
                    : `rgba(0, 85, 20, ${alpha})`;
              ctx.fillRect(px, py, pixelZoom, pixelZoom);
            }
          }
        } else {
          // 拖尾下方：正常角色像素
          if (hasPixel) {
            ctx.fillStyle = pixelColor;
            ctx.fillRect(px, py, pixelZoom, pixelZoom);
          }
        }
      } else {
        // Despawn: 头部向下扫描消除角色像素
        if (distFromHead < 0) {
          // 头部上方：正常角色像素（尚未消除）
          if (hasPixel) {
            ctx.fillStyle = pixelColor;
            ctx.fillRect(px, py, pixelZoom, pixelZoom);
          }
        } else if (distFromHead < 1) {
          // 头部像素：亮白绿色
          ctx.fillStyle = MATRIX_HEAD_COLOR;
          ctx.fillRect(px, py, pixelZoom, pixelZoom);
        } else if (distFromHead < MATRIX_TRAIL_LENGTH) {
          // 拖尾区域：淡出的绿色
          if (flickerVisible(col, row, time)) {
            const trailPos = distFromHead / MATRIX_TRAIL_LENGTH;
            const alpha = (1 - trailPos) * MATRIX_TRAIL_EMPTY_ALPHA;
            ctx.fillStyle =
              trailPos < MATRIX_TRAIL_MID_THRESHOLD
                ? `rgba(0, 255, 65, ${alpha})`
                : trailPos < MATRIX_TRAIL_DIM_THRESHOLD
                  ? `rgba(0, 170, 40, ${alpha})`
                  : `rgba(0, 85, 20, ${alpha})`;
            ctx.fillRect(px, py, pixelZoom, pixelZoom);
          }
        }
        // 拖尾下方：空（已消除）
      }
    }
  }
}

/**
 * 简化版矩阵特效渲染 - 直接使用精灵缓存
 * 不读取像素数据，而是使用遮罩效果
 */
export function renderMatrixEffectSimple(
  ctx: CanvasRenderingContext2D,
  ch: Character,
  spriteCanvas: OffscreenCanvas,
  x: number,
  y: number,
  zoom: number
): void {
  const progress = ch.matrixEffectTimer / MATRIX_EFFECT_DURATION;
  const isSpawn = ch.matrixEffect === 'spawn';
  const time = ch.matrixEffectTimer;
  const totalSweep = CHARACTER_DRAW_HEIGHT + MATRIX_TRAIL_LENGTH;

  const spriteWidth = spriteCanvas.width;
  const spriteHeight = spriteCanvas.height;

  // 绘制数字雨效果
  for (let col = 0; col < CHARACTER_SPRITE_WIDTH; col++) {
    const stagger = (ch.matrixEffectSeeds[col % ch.matrixEffectSeeds.length] ?? 0) * MATRIX_COLUMN_STAGGER_RANGE;
    const colProgress = Math.max(
      0,
      Math.min(1, (progress - stagger) / (1 - MATRIX_COLUMN_STAGGER_RANGE))
    );
    const headRow = colProgress * totalSweep;

    for (let row = 0; row < CHARACTER_DRAW_HEIGHT; row++) {
      const distFromHead = headRow - row;
      const px = x + col * zoom;
      const py = y + row * zoom;

      if (isSpawn) {
        if (distFromHead >= 0 && distFromHead < 1) {
          // 头部
          ctx.fillStyle = MATRIX_HEAD_COLOR;
          ctx.fillRect(px, py, zoom, zoom);
        } else if (distFromHead >= 1 && distFromHead < MATRIX_TRAIL_LENGTH) {
          // 拖尾
          if (flickerVisible(col, row, time)) {
            const trailPos = distFromHead / MATRIX_TRAIL_LENGTH;
            const alpha = (1 - trailPos) * MATRIX_TRAIL_EMPTY_ALPHA;
            ctx.fillStyle = `rgba(0, 255, 65, ${alpha})`;
            ctx.fillRect(px, py, zoom, zoom);
          }
        }
      } else {
        if (distFromHead >= 0 && distFromHead < 1) {
          ctx.fillStyle = MATRIX_HEAD_COLOR;
          ctx.fillRect(px, py, zoom, zoom);
        } else if (distFromHead >= 1 && distFromHead < MATRIX_TRAIL_LENGTH) {
          if (flickerVisible(col, row, time)) {
            const trailPos = distFromHead / MATRIX_TRAIL_LENGTH;
            const alpha = (1 - trailPos) * MATRIX_TRAIL_EMPTY_ALPHA;
            ctx.fillStyle = `rgba(0, 255, 65, ${alpha})`;
            ctx.fillRect(px, py, zoom, zoom);
          }
        }
      }
    }
  }

  // 使用裁剪显示角色
  if (isSpawn) {
    // spawn: 只显示头部以下的部分
    ctx.save();
    const avgProgress = progress;
    const clipY = y + avgProgress * spriteHeight;
    ctx.beginPath();
    ctx.rect(x, clipY, spriteWidth, spriteHeight);
    ctx.clip();
    ctx.drawImage(spriteCanvas, x, y);
    ctx.restore();
  } else {
    // despawn: 只显示头部以上的部分
    ctx.save();
    const avgProgress = progress;
    const clipHeight = (1 - avgProgress) * spriteHeight;
    ctx.beginPath();
    ctx.rect(x, y, spriteWidth, clipHeight);
    ctx.clip();
    ctx.drawImage(spriteCanvas, x, y);
    ctx.restore();
  }
}
