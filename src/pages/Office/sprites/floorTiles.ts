/**
 * Floor tile management for Office visualization.
 * Handles floor texture loading and colorization caching.
 */

import type { FloorColor } from './colorize';
import { colorizeSprite } from './colorize';
import { createPixelCanvas } from './spriteCache';

// ── Constants ───────────────────────────────────────────────────────

/** Size of each floor tile in pixels */
export const FLOOR_TILE_SIZE = 16;

/** Number of floor tile variants */
export const FLOOR_TILE_COUNT = 9;

// ── Floor Tile Manager ──────────────────────────────────────────────

/**
 * Manager for floor tile textures with colorization caching.
 */
export class FloorTileManager {
  /** Floor tile images (floor_0.png to floor_8.png) */
  private floors: HTMLImageElement[] = [];

  /** Base tile canvases (uncolored, at 1x zoom) */
  private baseTiles = new Map<number, OffscreenCanvas>();

  /** Cache for colorized tiles: key = `${tileIndex}:${zoom}:${colorKey}` */
  private colorizedCache = new Map<string, OffscreenCanvas>();

  /**
   * Initialize the manager with floor tile images.
   * @param floors - Array of floor tile images
   */
  initialize(floors: HTMLImageElement[]): void {
    this.floors = floors;
    this.baseTiles.clear();
    this.colorizedCache.clear();

    // Create base tile canvases from images
    for (let i = 0; i < floors.length; i++) {
      const canvas = this.createBaseTile(floors[i]);
      this.baseTiles.set(i, canvas);
    }
  }

  /**
   * Create a base tile canvas from an image.
   */
  private createBaseTile(image: HTMLImageElement): OffscreenCanvas {
    const canvas = createPixelCanvas(FLOOR_TILE_SIZE, FLOOR_TILE_SIZE);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, FLOOR_TILE_SIZE, FLOOR_TILE_SIZE);
    return canvas;
  }

  /**
   * Generate a cache key for colorized tiles.
   */
  private makeColorKey(color: FloorColor | null): string {
    if (!color) return 'null';
    return `${color.h}:${color.s}:${color.b}:${color.c}:${color.colorize ?? false}`;
  }

  /**
   * Get a floor tile at the specified zoom level with optional colorization.
   * @param tileIndex - Tile variant index (0-8)
   * @param color - Optional color transformation
   * @param zoom - Zoom level
   */
  getTile(tileIndex: number, color: FloorColor | null, zoom: number): OffscreenCanvas {
    if (tileIndex < 0 || tileIndex >= this.floors.length) {
      throw new Error(`Invalid floor tile index: ${tileIndex}`);
    }

    const colorKey = this.makeColorKey(color);
    const cacheKey = `${tileIndex}:${zoom.toFixed(2)}:${colorKey}`;

    // Check cache
    const cached = this.colorizedCache.get(cacheKey);
    if (cached) return cached;

    // Get or create base tile
    let baseTile = this.baseTiles.get(tileIndex);
    if (!baseTile) {
      baseTile = this.createBaseTile(this.floors[tileIndex]);
      this.baseTiles.set(tileIndex, baseTile);
    }

    // Apply colorization if needed
    // Bug 2 修复：地板瓦片是灰度图，始终使用 colorize 模式（灰度 → 固定 HSL）
    // adjustSprite 对灰度图效果不明显，因为灰度像素饱和度为 0
    let colorizedTile: OffscreenCanvas;
    if (color && (color.h !== 0 || color.s !== 0 || color.b !== 0 || color.c !== 0)) {
      // 地板瓦片是灰度图，始终使用 colorize 模式（Photoshop 风格着色）
      colorizedTile = colorizeSprite(baseTile, color);
    } else {
      colorizedTile = baseTile;
    }

    // Scale to target zoom
    const scaledSize = Math.ceil(FLOOR_TILE_SIZE * zoom);
    const result = createPixelCanvas(scaledSize, scaledSize);
    const ctx = result.getContext('2d')!;
    ctx.drawImage(colorizedTile, 0, 0, FLOOR_TILE_SIZE, FLOOR_TILE_SIZE, 0, 0, scaledSize, scaledSize);

    // Cache result
    this.colorizedCache.set(cacheKey, result);
    return result;
  }

  /**
   * Get a raw (uncolored) floor tile at base resolution.
   * @param tileIndex - Tile variant index (0-8)
   */
  getRawTile(tileIndex: number): OffscreenCanvas | undefined {
    return this.baseTiles.get(tileIndex);
  }

  /**
   * Clear all cached tiles.
   */
  clearCache(): void {
    this.colorizedCache.clear();
  }

  /**
   * Clear colorized cache only (keep base tiles).
   */
  clearColorizedCache(): void {
    this.colorizedCache.clear();
  }

  /**
   * Get the number of available floor tile variants.
   */
  get tileCount(): number {
    return this.floors.length;
  }

  /**
   * Check if the manager is initialized.
   */
  get isInitialized(): boolean {
    return this.floors.length > 0;
  }
}

// ── Singleton Instance ──────────────────────────────────────────────

/**
 * Global floor tile manager instance.
 */
export const floorTileManager = new FloorTileManager();

// ── Utility Functions ───────────────────────────────────────────────

/**
 * Create a floor pattern by tiling a single tile.
 * @param tileIndex - Tile variant to use
 * @param width - Pattern width in tiles
 * @param height - Pattern height in tiles
 * @param color - Optional color transformation
 * @param zoom - Zoom level
 */
export function createFloorPattern(
  manager: FloorTileManager,
  tileIndex: number,
  width: number,
  height: number,
  color: FloorColor | null,
  zoom: number
): OffscreenCanvas {
  const tile = manager.getTile(tileIndex, color, zoom);
  const tileSize = Math.ceil(FLOOR_TILE_SIZE * zoom);

  const canvas = createPixelCanvas(width * tileSize, height * tileSize);
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      ctx.drawImage(tile, x * tileSize, y * tileSize);
    }
  }

  return canvas;
}

/**
 * Create a checkerboard floor pattern using two tile variants.
 * @param tileIndex1 - First tile variant
 * @param tileIndex2 - Second tile variant
 * @param width - Pattern width in tiles
 * @param height - Pattern height in tiles
 * @param color - Optional color transformation (applied to both)
 * @param zoom - Zoom level
 */
export function createCheckerboardPattern(
  manager: FloorTileManager,
  tileIndex1: number,
  tileIndex2: number,
  width: number,
  height: number,
  color: FloorColor | null,
  zoom: number
): OffscreenCanvas {
  const tile1 = manager.getTile(tileIndex1, color, zoom);
  const tile2 = manager.getTile(tileIndex2, color, zoom);
  const tileSize = Math.ceil(FLOOR_TILE_SIZE * zoom);

  const canvas = createPixelCanvas(width * tileSize, height * tileSize);
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = (x + y) % 2 === 0 ? tile1 : tile2;
      ctx.drawImage(tile, x * tileSize, y * tileSize);
    }
  }

  return canvas;
}
