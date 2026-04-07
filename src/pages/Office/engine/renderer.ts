/**
 * Canvas Rendering Pipeline
 * Canvas 渲染管线 - 办公室可视化的核心渲染系统
 */

import { OfficeGameState } from './officeState';
import { getCharacterSpriteFrame } from './characters';
import { renderMatrixEffectSimple } from './matrixEffect';
import {
  TILE_SIZE,
  CHARACTER_SITTING_OFFSET_PX,
  CHARACTER_SPRITE_HEIGHT,
  CHARACTER_Z_SORT_OFFSET,
  SELECTED_OUTLINE_ALPHA,
  HOVERED_OUTLINE_ALPHA,
  FALLBACK_FLOOR_COLOR,
  BUBBLE_TASK_BG,
  BUBBLE_TASK_BORDER,
  BUBBLE_COMPLETE_BG,
  BUBBLE_COMPLETE_BORDER,
  BUBBLE_FONT_SIZE,
  BUBBLE_SUB_FONT_SIZE,
  BUBBLE_PADDING_H,
  BUBBLE_PADDING_V,
  BUBBLE_MIN_WIDTH,
  BUBBLE_MAX_WIDTH,
  BUBBLE_BORDER_WIDTH,
  BUBBLE_ARROW_SIZE,
  BUBBLE_GAP_ABOVE_HEAD,
  BUBBLE_FADE_DURATION_SEC,
} from './constants';
import {
  Character,
  CharacterState,
  TileType,
  FurnitureInstance,
  FloorColor,
} from '../office-types';
import {
  spriteCache,
  floorTileManager,
  wallTileManager,
  computeWallBitmask,
  type OfficeAssets,
} from '../sprites';

// ── Helper Functions ─────────────────────────────────────────────────

/**
 * 将墙壁颜色转换为十六进制
 */
function wallColorToHex(color: FloorColor): string {
  // 简化实现：使用灰色基础加亮度调整
  const baseGray = 128;
  const adjusted = Math.max(0, Math.min(255, baseGray + color.b * 1.28));
  const hex = Math.round(adjusted).toString(16).padStart(2, '0');
  return `#${hex}${hex}${hex}`;
}

/**
 * 计算墙壁 bitmask
 */
function calcWallBitmask(tileMap: TileType[][], col: number, row: number): number {
  const rows = tileMap.length;
  const cols = rows > 0 ? tileMap[0].length : 0;
  
  const north = row > 0 && tileMap[row - 1][col] === TileType.WALL;
  const east = col < cols - 1 && tileMap[row][col + 1] === TileType.WALL;
  const south = row < rows - 1 && tileMap[row + 1][col] === TileType.WALL;
  const west = col > 0 && tileMap[row][col - 1] === TileType.WALL;
  
  return computeWallBitmask({ north, east, south, west });
}

// ── Z-Sorted Drawable Interface ──────────────────────────────────────

interface ZDrawable {
  type: 'wall' | 'furniture' | 'character';
  zY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

// ── Tile Rendering ───────────────────────────────────────────────────

/**
 * 渲染地板和墙壁基础
 */
function renderTileGrid(
  ctx: CanvasRenderingContext2D,
  state: OfficeGameState,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  const s = TILE_SIZE * zoom;
  const tmRows = state.tileMap.length;
  const tmCols = tmRows > 0 ? state.tileMap[0].length : 0;
  const layoutCols = state.layout.cols;
  const tileColors = state.layout.tileColors;

  for (let r = 0; r < tmRows; r++) {
    for (let c = 0; c < tmCols; c++) {
      const tile = state.tileMap[r][c];

      // 跳过虚空瓦片
      if (tile === TileType.VOID) continue;

      const colorIdx = r * layoutCols + c;
      const color = tileColors?.[colorIdx] ?? null;

      if (tile === TileType.WALL) {
        // 墙壁基础色
        ctx.fillStyle = color ? wallColorToHex(color) : '#808080';
        ctx.fillRect(offsetX + c * s, offsetY + r * s, s, s);
        continue;
      }

      // 地板瓦片
      if (tile >= TileType.FLOOR_1 && tile <= TileType.FLOOR_9) {
        const tileIndex = tile - TileType.FLOOR_1;
        const floorColor = color || { h: 0, s: 0, b: 0, c: 0 };

        try {
          const floorCanvas = floorTileManager.getTile(tileIndex, floorColor, zoom);
          ctx.drawImage(floorCanvas, offsetX + c * s, offsetY + r * s);
        } catch {
          // 回退到纯色
          ctx.fillStyle = FALLBACK_FLOOR_COLOR;
          ctx.fillRect(offsetX + c * s, offsetY + r * s, s, s);
        }
      }
    }
  }
}

/**
 * 收集墙壁为 Z 排序实体（替代原有的 renderWalls 函数）
 * 墙壁现在参与统一 Z 排序，而不是单独渲染
 */
function collectWallDrawables(
  state: OfficeGameState,
  offsetX: number,
  offsetY: number,
  zoom: number
): ZDrawable[] {
  const drawables: ZDrawable[] = [];
  const s = TILE_SIZE * zoom;
  const tmRows = state.tileMap.length;
  const tmCols = tmRows > 0 ? state.tileMap[0].length : 0;
  const layoutCols = state.layout.cols;
  const tileColors = state.layout.tileColors;

  for (let r = 0; r < tmRows; r++) {
    for (let c = 0; c < tmCols; c++) {
      const tile = state.tileMap[r][c];

      if (tile !== TileType.WALL) continue;

      // 使用缓存的 bitmask，如果没有则计算
      const cacheKey = `${c},${r}`;
      const bitmask = state.wallBitmaskCache?.get(cacheKey) ?? calcWallBitmask(state.tileMap, c, r);
      const colorIdx = r * layoutCols + c;
      const color = tileColors?.[colorIdx] || { h: 0, s: 0, b: 0, c: 0 };

      // 墙壁的 zY = 墙壁底部位置（与参考项目一致）
      const wallZY = (r + 1) * TILE_SIZE;

      // 捕获当前循环变量用于闭包
      const wallCol = c;
      const wallRow = r;
      const wallBitmask = bitmask;
      const wallColor = color;

      drawables.push({
        type: 'wall',
        zY: wallZY,
        draw: (ctx) => {
          try {
            const wallCanvas = wallTileManager.getTile(wallBitmask, wallColor, zoom);
            // 墙壁精灵高 32px（瓦片高 16px），需要向上偏移一个瓦片大小
            const wallDrawY = offsetY + wallRow * TILE_SIZE * zoom - TILE_SIZE * zoom;
            ctx.drawImage(
              wallCanvas,
              offsetX + wallCol * s,
              wallDrawY
            );
          } catch {
            // 回退：已在 renderTileGrid 中绘制基础色
          }
        }
      });
    }
  }

  return drawables;
}

// ── Character Rendering ──────────────────────────────────────────────

/**
 * 渲染单个角色
 */
function renderCharacter(
  ctx: CanvasRenderingContext2D,
  ch: Character,
  state: OfficeGameState,
  assets: OfficeAssets,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  const { frameIndex, dirRow, flip } = getCharacterSpriteFrame(ch);
  const sheet = assets.characters[ch.palette % assets.characters.length];

  // 获取缓存的精灵帧
  const cached = spriteCache.getCachedCharacterFrame(sheet, frameIndex, dirRow, zoom, flip) as OffscreenCanvas;

  // 坐姿偏移
  const sittingOffset = ch.state === CharacterState.TYPE ? CHARACTER_SITTING_OFFSET_PX : 0;

  // 锚点在底部中心，取整到整数像素
  const drawX = Math.round(offsetX + ch.x * zoom - cached.width / 2);
  const drawY = Math.round(offsetY + (ch.y + sittingOffset) * zoom - cached.height);

  // 矩阵特效
  if (ch.matrixEffect) {
    renderMatrixEffectSimple(ctx, ch, cached, drawX, drawY, zoom);
    return;
  }

  // 选中/悬停轮廓
  const isSelected = ch.id === state.selectedAgentId;
  const isHovered = ch.id === state.hoveredAgentId;

  if (isSelected || isHovered) {
    const alpha = isSelected ? SELECTED_OUTLINE_ALPHA : HOVERED_OUTLINE_ALPHA;
    drawOutline(ctx, cached, drawX, drawY, zoom, alpha);
  }

  // 绘制阴影（增加美感）
  if (ch.state !== CharacterState.TYPE && !ch.matrixEffect) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    const shadowW = 12 * zoom;
    const shadowH = 4 * zoom;
    const shadowX = Math.round(offsetX + ch.x * zoom);
    const shadowY = Math.round(offsetY + ch.y * zoom);
    ctx.ellipse(shadowX, shadowY, shadowW / 2, shadowH / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 绘制角色
  ctx.drawImage(cached, drawX, drawY);
}

/**
 * 绘制白色轮廓效果
 */
function drawOutline(
  ctx: CanvasRenderingContext2D,
  sprite: OffscreenCanvas,
  x: number,
  y: number,
  zoom: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'source-over';

  // 创建白色版本或使用阴影效果
  // 使用阴影方式更简洁
  ctx.shadowColor = 'white';
  ctx.shadowBlur = 0;

  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (const [dx, dy] of offsets) {
    ctx.shadowOffsetX = dx * zoom;
    ctx.shadowOffsetY = dy * zoom;
    ctx.drawImage(sprite, x, y);
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.globalAlpha = 1.0;
  ctx.restore();
}

// ── Furniture Rendering ──────────────────────────────────────────────

/**
 * 渲染单个家具
 */
function renderFurniture(
  ctx: CanvasRenderingContext2D,
  furniture: FurnitureInstance,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  const drawX = Math.round(offsetX + furniture.x * zoom);
  const drawY = Math.round(offsetY + furniture.y * zoom);
  const drawW = Math.round(furniture.width * zoom);
  const drawH = Math.round(furniture.height * zoom);

  if (furniture.mirrored) {
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(furniture.image, -(drawX + drawW), drawY, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(furniture.image, drawX, drawY, drawW, drawH);
  }
}

// ── Scene Rendering ──────────────────────────────────────────────────

/**
 * 渲染 Z 排序的场景（墙壁 + 家具 + 角色）
 * 所有实体统一参与 Z 排序，确保正确的遮挡关系
 */
function renderScene(
  ctx: CanvasRenderingContext2D,
  state: OfficeGameState,
  assets: OfficeAssets,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  const drawables: ZDrawable[] = [];

  // 1. 收集墙壁（参与 Z 排序）
  const wallDrawables = collectWallDrawables(state, offsetX, offsetY, zoom);
  drawables.push(...wallDrawables);

  // 2. 收集家具
  for (const f of state.furniture) {
    const furniture = f;
    drawables.push({
      type: 'furniture',
      zY: furniture.zY,
      draw: (c) => renderFurniture(c, furniture, offsetX, offsetY, zoom)
    });
  }

  // 3. 收集角色
  for (const ch of state.characters.values()) {
    const character = ch;
    // 角色的 Z 值 = 底部 Y + 半个瓦片 + 微调（与 officeState 一致）
    const charZY = character.y + TILE_SIZE / 2 + CHARACTER_Z_SORT_OFFSET;
    drawables.push({
      type: 'character',
      zY: charZY,
      draw: (c) => renderCharacter(c, character, state, assets, offsetX, offsetY, zoom)
    });
  }

  // 4. 统一排序（zY 小的先绘制，在后面/下面）
  drawables.sort((a, b) => a.zY - b.zY);

  // 5. 按顺序绘制
  for (const d of drawables) {
    d.draw(ctx);
  }
}

// ── Character Label Rendering ────────────────────────────────────────

/**
 * Bug 4 修复：绘制角色名称标签
 * 在角色头顶上方显示名称（活跃时绿色，闲置时白色）
 * 使用固定字体大小，保持紧凑的像素风格标签
 * 当 isActive 且有 currentFilePath 时，显示工作路径
 */
function drawCharacterLabel(
  ctx: CanvasRenderingContext2D,
  ch: Character,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  // 消失中的角色不显示标签
  if (ch.matrixEffect === 'despawn') return;

  // 角色精灵锚点在底部中心，精灵高度 CHARACTER_SPRITE_HEIGHT(32) 但实际角色高 24px (上方 8px padding)
  const sittingOffset = ch.state === CharacterState.TYPE ? CHARACTER_SITTING_OFFSET_PX : 0;
  const charScreenX = offsetX + ch.x * zoom;
  const charScreenY = offsetY + (ch.y + sittingOffset) * zoom - CHARACTER_SPRITE_HEIGHT * zoom;
  const labelY = charScreenY - 2; // 紧贴角色头顶上方 2px

  ctx.save();
  ctx.imageSmoothingEnabled = true; // 文字需要抗锯齿

  // 固定字体大小，紧凑的像素风格标签（UI overlay，不随缩放变化）
  const fontSize = 10;
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  // 名称背景 - 更紧凑的样式
  const metrics = ctx.measureText(ch.name);
  const bgPadH = 2;
  const bgPadW = 3;
  const bgW = metrics.width + bgPadW * 2;
  const bgH = fontSize + bgPadH * 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.roundRect(charScreenX - bgW / 2, labelY - bgH, bgW, bgH, 2);
  ctx.fill();

  // 名称文字（活跃时绿色，闲置时白色）
  ctx.fillStyle = ch.isActive ? '#4ade80' : '#ffffff';
  ctx.fillText(ch.name, charScreenX, labelY - bgPadH);

  // 当角色活跃且有工作文件路径时，显示路径
  if (ch.isActive && ch.currentFilePath) {
    const pathFontSize = 8;
    ctx.font = `${pathFontSize}px "Courier New", monospace`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#a0a0a0';
    // 截取最后两级目录+文件名
    const shortPath = extractShortPath(ch.currentFilePath);
    ctx.fillText(shortPath, charScreenX, labelY + 1);
  }

  ctx.restore();
}

/**
 * 截取路径显示（最后两级目录+文件名）
 */
function extractShortPath(filePath: string, maxLen = 25): string {
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    return parts[0].length <= maxLen ? parts[0] : parts[0].slice(0, maxLen - 2) + '..';
  }
  // 最后两级
  const shortPath = parts.slice(-2).join('/');
  if (shortPath.length <= maxLen) return shortPath;
  // 只显示文件名
  const fileName = parts[parts.length - 1];
  return fileName.length <= maxLen ? fileName : fileName.slice(0, maxLen - 2) + '..';
}

/**
 * 渲染所有角色名称标签
 * 在所有 Z-sorted entities 渲染完毕后调用，确保名称始终在最上层
 */
function renderCharacterLabels(
  ctx: CanvasRenderingContext2D,
  state: OfficeGameState,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  for (const ch of state.characters.values()) {
    if (ch.matrixEffect === 'despawn') continue;
    drawCharacterLabel(ctx, ch, offsetX, offsetY, zoom);
  }
}

// ── Bubble Rendering ─────────────────────────────────────────────────

/**
 * 渲染像素风格对话气泡
 * 显示 task 或 complete 类型的气泡，带文字内容
 */
function renderBubbles(
  ctx: CanvasRenderingContext2D,
  state: OfficeGameState,
  offsetX: number,
  offsetY: number,
  zoom: number
): void {
  for (const ch of state.characters.values()) {
    if (!ch.bubbleType || !ch.bubbleText) continue;

    // 计算透明度（最后 0.5 秒淡出）
    let alpha = 1.0;
    if (ch.bubbleTimer < BUBBLE_FADE_DURATION_SEC) {
      alpha = Math.max(0, ch.bubbleTimer / BUBBLE_FADE_DURATION_SEC);
    }
    if (alpha <= 0) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;

    // 计算角色头顶位置
    const sittingOffset = ch.state === CharacterState.TYPE ? CHARACTER_SITTING_OFFSET_PX : 0;
    const charScreenX = offsetX + ch.x * zoom;
    const charScreenY = offsetY + (ch.y + sittingOffset) * zoom - CHARACTER_SPRITE_HEIGHT * zoom;

    // 设置字体
    const mainFontSize = BUBBLE_FONT_SIZE;
    const subFontSize = BUBBLE_SUB_FONT_SIZE;
    ctx.font = `bold ${mainFontSize}px system-ui, -apple-system, sans-serif`;

    // 计算文字宽度
    const mainMetrics = ctx.measureText(ch.bubbleText);
    let bubbleWidth = mainMetrics.width + BUBBLE_PADDING_H * 2;
    
    if (ch.bubbleSubText) {
      ctx.font = `${subFontSize}px system-ui, -apple-system, sans-serif`;
      const subTextWidth = ctx.measureText(ch.bubbleSubText).width;
      bubbleWidth = Math.max(bubbleWidth, subTextWidth + BUBBLE_PADDING_H * 2);
    }

    // 限制宽度
    bubbleWidth = Math.max(BUBBLE_MIN_WIDTH, Math.min(BUBBLE_MAX_WIDTH, bubbleWidth));

    // 计算高度
    let bubbleHeight = mainFontSize + BUBBLE_PADDING_V * 2;
    if (ch.bubbleSubText) {
      bubbleHeight += subFontSize + 2;
    }

    // 气泡位置
    const bubbleX = charScreenX - bubbleWidth / 2;
    const bubbleY = charScreenY - bubbleHeight - BUBBLE_ARROW_SIZE - BUBBLE_GAP_ABOVE_HEAD;

    // 确保气泡不会飞出屏幕顶部
    const safeBubbleY = Math.max(10, bubbleY);
    const actualArrowY = safeBubbleY + bubbleHeight;

    // 选择颜色
    const bgColor = BUBBLE_TASK_BG; // desktop pet style is always white bg
    const borderColor = BUBBLE_TASK_BORDER; // desktop pet style is always dark slate border

    // 绘制气泡背景
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = BUBBLE_BORDER_WIDTH;
    
    // 添加气泡阴影效果 (Desktop Pet Style: inset 0 -4px 0 rgba(0,0,0,0.05), 0 4px 0 #1e293b)
    // 为了在 canvas 实现多重阴影，我们先画实体下阴影，再画背景
    ctx.fillStyle = borderColor; // 下阴影的颜色
    const shadowOffset = 4;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bubbleX, safeBubbleY + shadowOffset, bubbleWidth, bubbleHeight, 12);
    } else {
      ctx.rect(bubbleX, safeBubbleY + shadowOffset, bubbleWidth, bubbleHeight);
    }
    ctx.fill();

    // 再画真正的背景
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bubbleX, safeBubbleY, bubbleWidth, bubbleHeight, 12);
    } else {
      ctx.rect(bubbleX, safeBubbleY, bubbleWidth, bubbleHeight);
    }
    ctx.fill();
    
    // 内阴影通过画一个半透明的底边矩形模拟
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      // 裁剪区域为气泡底部
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bubbleX, safeBubbleY, bubbleWidth, bubbleHeight, 12);
      ctx.clip();
      ctx.fillRect(bubbleX, safeBubbleY + bubbleHeight - 4, bubbleWidth, 4);
      ctx.restore();
    }
    
    // 描边
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bubbleX, safeBubbleY, bubbleWidth, bubbleHeight, 12);
    } else {
      ctx.rect(bubbleX, safeBubbleY, bubbleWidth, bubbleHeight);
    }
    ctx.stroke();

    // 绘制底部小三角指针 (Desktop Pet Style: rotated square)
    const arrowX = charScreenX;
    // 先画指针的阴影
    ctx.fillStyle = borderColor;
    ctx.beginPath();
    ctx.moveTo(arrowX - BUBBLE_ARROW_SIZE - 2, actualArrowY);
    ctx.lineTo(arrowX + BUBBLE_ARROW_SIZE + 2, actualArrowY);
    ctx.lineTo(arrowX, actualArrowY + BUBBLE_ARROW_SIZE + 4);
    ctx.closePath();
    ctx.fill();

    // 画指针本体
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.moveTo(arrowX - BUBBLE_ARROW_SIZE, actualArrowY - BUBBLE_BORDER_WIDTH); // 盖住边框
    ctx.lineTo(arrowX + BUBBLE_ARROW_SIZE, actualArrowY - BUBBLE_BORDER_WIDTH);
    ctx.lineTo(arrowX, actualArrowY + BUBBLE_ARROW_SIZE);
    ctx.closePath();
    ctx.fill();
    
    // 三角形边框 (V字形)
    ctx.strokeStyle = borderColor;
    ctx.beginPath();
    ctx.moveTo(arrowX - BUBBLE_ARROW_SIZE, actualArrowY);
    ctx.lineTo(arrowX, actualArrowY + BUBBLE_ARROW_SIZE);
    ctx.lineTo(arrowX + BUBBLE_ARROW_SIZE, actualArrowY);
    ctx.stroke();

    // 悬浮动画模拟：这里由于是根据 Timer 计算出来的，实际效果取决于上一级的 Y 偏移
    // 为了简单模拟上下浮动，基于当前的时间戳给 Y 加一个小偏移
    const floatOffset = Math.sin(Date.now() / 300) * 2;
    const textY = safeBubbleY + BUBBLE_PADDING_V + floatOffset;

    // 绘制主文字
    ctx.fillStyle = ch.bubbleType === 'complete' ? '#22c55e' : '#334155'; // 成功绿色，任务深灰
    ctx.font = `bold ${mainFontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(ch.bubbleText, charScreenX, textY);

    // 绘制子文字
    if (ch.bubbleSubText) {
      ctx.fillStyle = '#64748b'; // slate-500
      ctx.font = `${subFontSize}px system-ui, -apple-system, sans-serif`;
      // 截断过长的副文字
      let subText = ch.bubbleSubText;
      if (ctx.measureText(subText).width > bubbleWidth - BUBBLE_PADDING_H * 2) {
        subText = subText.substring(0, 20) + '...';
      }
      ctx.fillText(subText, charScreenX, textY + mainFontSize + 4);
    }

    ctx.restore();
  }
}

// ── Main Render Function ─────────────────────────────────────────────

/**
 * 完整渲染一帧
 */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  state: OfficeGameState,
  assets: OfficeAssets,
  viewportWidth: number,
  viewportHeight: number
): void {
  // 1. 清除画布
  ctx.clearRect(0, 0, viewportWidth, viewportHeight);
  ctx.imageSmoothingEnabled = false; // 像素完美！

  // 2. 计算偏移
  const zoom = state.zoom;
  const mapW = state.layout.cols * TILE_SIZE * zoom;
  const mapH = state.layout.rows * TILE_SIZE * zoom;

  // 居中地图 + 相机偏移
  const offsetX = Math.floor((viewportWidth - mapW) / 2) - state.cameraX;
  const offsetY = Math.floor((viewportHeight - mapH) / 2) - state.cameraY;

  // 3. 渲染地板网格（最底层，不参与 Z 排序）
  renderTileGrid(ctx, state, offsetX, offsetY, zoom);

  // 4. 统一 Z 排序渲染（墙壁 + 家具 + 角色）
  // 墙壁现在参与 Z 排序，不再单独渲染
  renderScene(ctx, state, assets, offsetX, offsetY, zoom);

  // 5. 渲染气泡
  renderBubbles(ctx, state, offsetX, offsetY, zoom);

  // 6. Bug 4 修复：渲染角色名称标签（始终在最上层）
  renderCharacterLabels(ctx, state, offsetX, offsetY, zoom);
}

// ── Utility Exports ──────────────────────────────────────────────────

/**
 * 屏幕坐标转世界坐标
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  state: OfficeGameState,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  const zoom = state.zoom;
  const mapW = state.layout.cols * TILE_SIZE * zoom;
  const mapH = state.layout.rows * TILE_SIZE * zoom;
  const offsetX = Math.floor((viewportWidth - mapW) / 2) - state.cameraX;
  const offsetY = Math.floor((viewportHeight - mapH) / 2) - state.cameraY;

  return {
    x: (screenX - offsetX) / zoom,
    y: (screenY - offsetY) / zoom,
  };
}

/**
 * 世界坐标转瓦片坐标
 */
export function worldToTile(
  worldX: number,
  worldY: number
): { col: number; row: number } {
  return {
    col: Math.floor(worldX / TILE_SIZE),
    row: Math.floor(worldY / TILE_SIZE),
  };
}

/**
 * 屏幕坐标转瓦片坐标
 */
export function screenToTile(
  screenX: number,
  screenY: number,
  state: OfficeGameState,
  viewportWidth: number,
  viewportHeight: number
): { col: number; row: number } {
  const world = screenToWorld(screenX, screenY, state, viewportWidth, viewportHeight);
  return worldToTile(world.x, world.y);
}
