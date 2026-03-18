/**
 * Sprite caching system for Office visualization.
 * Uses OffscreenCanvas to cache scaled sprites at different zoom levels.
 */

import type { CharacterSpriteSheet, FurnitureAsset } from './spriteLoader';

// ── Types ───────────────────────────────────────────────────────────

interface CacheKey {
  type: 'character' | 'furniture' | 'floor' | 'wall';
  id: string;
  zoom: number;
  flip?: boolean;
  frameIndex?: number;
  dirRow?: number;
  tileIndex?: number;
}

// ── Sprite Cache Class ──────────────────────────────────────────────

/**
 * Cache for scaled sprites at different zoom levels.
 * Key format: {type}:{id}:{zoom}:{flip}:{extra}
 */
export class SpriteCache {
  private cache = new Map<string, OffscreenCanvas>();

  /**
   * Generate a cache key string from parameters
   */
  private makeCacheKey(params: CacheKey): string {
    const parts = [params.type, params.id, params.zoom.toFixed(2)];
    if (params.flip) parts.push('flip');
    if (params.frameIndex !== undefined) parts.push(`f${params.frameIndex}`);
    if (params.dirRow !== undefined) parts.push(`d${params.dirRow}`);
    if (params.tileIndex !== undefined) parts.push(`t${params.tileIndex}`);
    return parts.join(':');
  }

  /**
   * Get a cached character frame, or create and cache it.
   * @param sheet - Character sprite sheet
   * @param frameIndex - Frame index (0-6)
   * @param dirRow - Direction row (0=DOWN, 1=UP, 2=RIGHT/LEFT)
   * @param zoom - Zoom level
   * @param flip - Whether to flip horizontally (for LEFT direction)
   */
  getCachedCharacterFrame(
    sheet: CharacterSpriteSheet,
    frameIndex: number,
    dirRow: number,
    zoom: number,
    flip = false
  ): OffscreenCanvas {
    // Use image src as unique identifier
    const id = sheet.image.src;
    const key = this.makeCacheKey({
      type: 'character',
      id,
      zoom,
      flip,
      frameIndex,
      dirRow,
    });

    const cached = this.cache.get(key);
    if (cached) return cached;

    const { frameWidth, frameHeight } = sheet;
    const scaledWidth = Math.ceil(frameWidth * zoom);
    const scaledHeight = Math.ceil(frameHeight * zoom);

    const canvas = new OffscreenCanvas(scaledWidth, scaledHeight);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // Extract frame from sprite sheet
    const srcX = frameIndex * frameWidth;
    const srcY = dirRow * frameHeight;

    if (flip) {
      // Flip horizontally by scaling -1 on X axis
      ctx.translate(scaledWidth, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      sheet.image,
      srcX,
      srcY,
      frameWidth,
      frameHeight,
      0,
      0,
      scaledWidth,
      scaledHeight
    );

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Get a cached furniture sprite, or create and cache it.
   * @param asset - Furniture asset
   * @param zoom - Zoom level
   * @param flip - Whether to flip horizontally
   */
  getCachedFurniture(asset: FurnitureAsset, zoom: number, flip = false): OffscreenCanvas {
    const key = this.makeCacheKey({
      type: 'furniture',
      id: asset.id,
      zoom,
      flip,
    });

    const cached = this.cache.get(key);
    if (cached) return cached;

    const { image, width, height } = asset;
    const scaledWidth = Math.ceil(width * zoom);
    const scaledHeight = Math.ceil(height * zoom);

    const canvas = new OffscreenCanvas(scaledWidth, scaledHeight);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    if (flip) {
      ctx.translate(scaledWidth, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(image, 0, 0, width, height, 0, 0, scaledWidth, scaledHeight);

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Get a cached floor tile, or create and cache it.
   * @param floors - Array of floor tile images
   * @param tileIndex - Tile index (0-8)
   * @param zoom - Zoom level
   */
  getCachedFloorTile(floors: HTMLImageElement[], tileIndex: number, zoom: number): OffscreenCanvas {
    const key = this.makeCacheKey({
      type: 'floor',
      id: `floor_${tileIndex}`,
      zoom,
      tileIndex,
    });

    const cached = this.cache.get(key);
    if (cached) return cached;

    const tileImage = floors[tileIndex];
    if (!tileImage) {
      throw new Error(`Floor tile ${tileIndex} not found`);
    }

    const tileSize = 16; // Each floor tile is 16x16
    const scaledSize = Math.ceil(tileSize * zoom);

    const canvas = new OffscreenCanvas(scaledSize, scaledSize);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(tileImage, 0, 0, tileSize, tileSize, 0, 0, scaledSize, scaledSize);

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Get a cached wall tile, or create and cache it.
   * The wall sprite sheet is organized for 4-bit bitmask autotiling.
   * Layout depends on the actual sprite sheet format.
   * @param walls - Wall sprite sheet image
   * @param tileIndex - Tile index (0-15 for 4-bit bitmask)
   * @param zoom - Zoom level
   */
  getCachedWallTile(walls: HTMLImageElement, tileIndex: number, zoom: number): OffscreenCanvas {
    const key = this.makeCacheKey({
      type: 'wall',
      id: 'walls',
      zoom,
      tileIndex,
    });

    const cached = this.cache.get(key);
    if (cached) return cached;

    // Wall tile dimensions
    const tileWidth = 16;
    const tileHeight = 32;
    const cols = 4; // 4 columns in sprite sheet

    // Calculate source position based on index
    const col = tileIndex % cols;
    const row = Math.floor(tileIndex / cols);
    const srcX = col * tileWidth;
    const srcY = row * tileHeight;

    const scaledWidth = Math.ceil(tileWidth * zoom);
    const scaledHeight = Math.ceil(tileHeight * zoom);

    const canvas = new OffscreenCanvas(scaledWidth, scaledHeight);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(walls, srcX, srcY, tileWidth, tileHeight, 0, 0, scaledWidth, scaledHeight);

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Get or create a cached canvas from an arbitrary image.
   * @param id - Unique identifier for caching
   * @param image - Source image
   * @param srcX - Source X position
   * @param srcY - Source Y position
   * @param srcW - Source width
   * @param srcH - Source height
   * @param zoom - Zoom level
   * @param flip - Whether to flip horizontally
   */
  getCachedSlice(
    id: string,
    image: HTMLImageElement | OffscreenCanvas,
    srcX: number,
    srcY: number,
    srcW: number,
    srcH: number,
    zoom: number,
    flip = false
  ): OffscreenCanvas {
    const key = `slice:${id}:${srcX}:${srcY}:${srcW}:${srcH}:${zoom.toFixed(2)}${flip ? ':flip' : ''}`;

    const cached = this.cache.get(key);
    if (cached) return cached;

    const scaledWidth = Math.ceil(srcW * zoom);
    const scaledHeight = Math.ceil(srcH * zoom);

    const canvas = new OffscreenCanvas(scaledWidth, scaledHeight);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    if (flip) {
      ctx.translate(scaledWidth, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(image, srcX, srcY, srcW, srcH, 0, 0, scaledWidth, scaledHeight);

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Store an arbitrary OffscreenCanvas in the cache.
   * @param key - Cache key string
   * @param canvas - Canvas to cache
   */
  set(key: string, canvas: OffscreenCanvas): void {
    this.cache.set(key, canvas);
  }

  /**
   * Get a cached canvas by key.
   * @param key - Cache key string
   */
  get(key: string): OffscreenCanvas | undefined {
    return this.cache.get(key);
  }

  /**
   * Check if a key exists in cache.
   * @param key - Cache key string
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Clear all cached sprites.
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get the number of cached items.
   */
  get size(): number {
    return this.cache.size;
  }
}

// ── Singleton Instance ──────────────────────────────────────────────

/**
 * Global sprite cache instance.
 */
export const spriteCache = new SpriteCache();

// ── Utility Functions ───────────────────────────────────────────────

/**
 * Create an OffscreenCanvas with pixel-perfect settings.
 * @param width - Canvas width
 * @param height - Canvas height
 */
export function createPixelCanvas(width: number, height: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return canvas;
}

/**
 * Draw an OffscreenCanvas to a regular canvas context.
 * @param ctx - Target 2D rendering context
 * @param source - Source OffscreenCanvas
 * @param x - Destination X position
 * @param y - Destination Y position
 */
export function drawOffscreenCanvas(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: OffscreenCanvas,
  x: number,
  y: number
): void {
  ctx.drawImage(source, x, y);
}
