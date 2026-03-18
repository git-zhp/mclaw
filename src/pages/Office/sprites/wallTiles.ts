/**
 * Wall tile autotiling system for Office visualization.
 *
 * Uses 4-bit bitmask for wall adjacency:
 * - N (North) = 1
 * - E (East) = 2
 * - S (South) = 4
 * - W (West) = 8
 *
 * This creates 16 possible variants (0-15) for seamless wall connections.
 */

import type { FloorColor } from './colorize';
import { colorizeSprite, adjustSprite } from './colorize';
import { createPixelCanvas } from './spriteCache';

// ── Constants ───────────────────────────────────────────────────────

/** Width of each wall tile in pixels */
export const WALL_TILE_WIDTH = 16;

/** Height of each wall tile in pixels */
export const WALL_TILE_HEIGHT = 32;

/** Number of columns in wall sprite sheet */
export const WALL_SHEET_COLS = 4;

/** Number of rows in wall sprite sheet */
export const WALL_SHEET_ROWS = 4;

/** Total number of wall tile variants */
export const WALL_TILE_COUNT = 16;

// ── Bitmask Constants ───────────────────────────────────────────────

/** North neighbor present */
export const WALL_NORTH = 1;

/** East neighbor present */
export const WALL_EAST = 2;

/** South neighbor present */
export const WALL_SOUTH = 4;

/** West neighbor present */
export const WALL_WEST = 8;

// ── Types ───────────────────────────────────────────────────────────

export interface WallNeighbors {
  north: boolean;
  east: boolean;
  south: boolean;
  west: boolean;
}

// ── Wall Tile Manager ───────────────────────────────────────────────

/**
 * Manager for wall tile autotiling with colorization caching.
 */
export class WallTileManager {
  /** Wall sprite sheet image */
  private wallSheet: HTMLImageElement | null = null;

  /** Base tile canvases (uncolored, at 1x zoom) indexed by bitmask */
  private baseTiles = new Map<number, OffscreenCanvas>();

  /** Cache for colorized tiles: key = `${bitmask}:${zoom}:${colorKey}` */
  private colorizedCache = new Map<string, OffscreenCanvas>();

  /**
   * Initialize the manager with wall sprite sheet.
   * @param wallSheet - Wall sprite sheet image (64x128, 4x4 grid of 16x32 tiles)
   */
  initialize(wallSheet: HTMLImageElement): void {
    this.wallSheet = wallSheet;
    this.baseTiles.clear();
    this.colorizedCache.clear();

    // Pre-extract all 16 wall tile variants
    for (let i = 0; i < WALL_TILE_COUNT; i++) {
      const canvas = this.extractTile(i);
      this.baseTiles.set(i, canvas);
    }
  }

  /**
   * Extract a single tile from the sprite sheet.
   * @param index - Tile index (0-15)
   */
  private extractTile(index: number): OffscreenCanvas {
    if (!this.wallSheet) {
      throw new Error('Wall sheet not initialized');
    }

    const col = index % WALL_SHEET_COLS;
    const row = Math.floor(index / WALL_SHEET_COLS);
    const srcX = col * WALL_TILE_WIDTH;
    const srcY = row * WALL_TILE_HEIGHT;

    const canvas = createPixelCanvas(WALL_TILE_WIDTH, WALL_TILE_HEIGHT);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(
      this.wallSheet,
      srcX,
      srcY,
      WALL_TILE_WIDTH,
      WALL_TILE_HEIGHT,
      0,
      0,
      WALL_TILE_WIDTH,
      WALL_TILE_HEIGHT
    );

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
   * Get a wall tile for the given bitmask at the specified zoom level.
   * @param bitmask - 4-bit neighbor bitmask (N=1, E=2, S=4, W=8)
   * @param color - Optional color transformation
   * @param zoom - Zoom level
   */
  getTile(bitmask: number, color: FloorColor | null, zoom: number): OffscreenCanvas {
    if (bitmask < 0 || bitmask >= WALL_TILE_COUNT) {
      throw new Error(`Invalid wall bitmask: ${bitmask}`);
    }

    const colorKey = this.makeColorKey(color);
    const cacheKey = `${bitmask}:${zoom.toFixed(2)}:${colorKey}`;

    // Check cache
    const cached = this.colorizedCache.get(cacheKey);
    if (cached) return cached;

    // Get base tile
    let baseTile = this.baseTiles.get(bitmask);
    if (!baseTile) {
      baseTile = this.extractTile(bitmask);
      this.baseTiles.set(bitmask, baseTile);
    }

    // Apply colorization if needed
    // 根据 colorize 标志选择正确的着色模式
    let colorizedTile: OffscreenCanvas;
    if (color && (color.h !== 0 || color.s !== 0 || color.b !== 0 || color.c !== 0)) {
      colorizedTile = color.colorize ? colorizeSprite(baseTile, color) : adjustSprite(baseTile, color);
    } else {
      colorizedTile = baseTile;
    }

    // Scale to target zoom
    const scaledWidth = Math.ceil(WALL_TILE_WIDTH * zoom);
    const scaledHeight = Math.ceil(WALL_TILE_HEIGHT * zoom);
    const result = createPixelCanvas(scaledWidth, scaledHeight);
    const ctx = result.getContext('2d')!;
    ctx.drawImage(
      colorizedTile,
      0,
      0,
      WALL_TILE_WIDTH,
      WALL_TILE_HEIGHT,
      0,
      0,
      scaledWidth,
      scaledHeight
    );

    // Cache result
    this.colorizedCache.set(cacheKey, result);
    return result;
  }

  /**
   * Get a wall tile using neighbor information instead of raw bitmask.
   * @param neighbors - Object describing which neighbors have walls
   * @param color - Optional color transformation
   * @param zoom - Zoom level
   */
  getTileByNeighbors(
    neighbors: WallNeighbors,
    color: FloorColor | null,
    zoom: number
  ): OffscreenCanvas {
    const bitmask = computeWallBitmask(neighbors);
    return this.getTile(bitmask, color, zoom);
  }

  /**
   * Get a raw (uncolored) wall tile at base resolution.
   * @param bitmask - 4-bit neighbor bitmask
   */
  getRawTile(bitmask: number): OffscreenCanvas | undefined {
    return this.baseTiles.get(bitmask);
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
   * Check if the manager is initialized.
   */
  get isInitialized(): boolean {
    return this.wallSheet !== null;
  }
}

// ── Singleton Instance ──────────────────────────────────────────────

/**
 * Global wall tile manager instance.
 */
export const wallTileManager = new WallTileManager();

// ── Utility Functions ───────────────────────────────────────────────

/**
 * Compute wall bitmask from neighbor information.
 * @param neighbors - Object describing which neighbors have walls
 */
export function computeWallBitmask(neighbors: WallNeighbors): number {
  let bitmask = 0;
  if (neighbors.north) bitmask |= WALL_NORTH;
  if (neighbors.east) bitmask |= WALL_EAST;
  if (neighbors.south) bitmask |= WALL_SOUTH;
  if (neighbors.west) bitmask |= WALL_WEST;
  return bitmask;
}

/**
 * Parse a bitmask into neighbor information.
 * @param bitmask - 4-bit neighbor bitmask
 */
export function parseWallBitmask(bitmask: number): WallNeighbors {
  return {
    north: (bitmask & WALL_NORTH) !== 0,
    east: (bitmask & WALL_EAST) !== 0,
    south: (bitmask & WALL_SOUTH) !== 0,
    west: (bitmask & WALL_WEST) !== 0,
  };
}

/**
 * Get the bitmask for a wall cell based on a 2D grid.
 * @param grid - 2D boolean grid where true = wall
 * @param x - Cell X position
 * @param y - Cell Y position
 */
export function getWallBitmaskFromGrid(grid: boolean[][], x: number, y: number): number {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;

  const neighbors: WallNeighbors = {
    north: y > 0 && grid[y - 1][x],
    east: x < width - 1 && grid[y][x + 1],
    south: y < height - 1 && grid[y + 1][x],
    west: x > 0 && grid[y][x - 1],
  };

  return computeWallBitmask(neighbors);
}

/**
 * Generate autotiled wall canvas for an entire grid.
 * @param manager - Wall tile manager
 * @param grid - 2D boolean grid where true = wall
 * @param color - Optional color transformation
 * @param zoom - Zoom level
 */
export function createWallGridCanvas(
  manager: WallTileManager,
  grid: boolean[][],
  color: FloorColor | null,
  zoom: number
): OffscreenCanvas {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;

  const scaledWidth = Math.ceil(WALL_TILE_WIDTH * zoom);
  const scaledHeight = Math.ceil(WALL_TILE_HEIGHT * zoom);

  const canvas = createPixelCanvas(width * scaledWidth, height * scaledHeight);
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!grid[y][x]) continue; // No wall at this position

      const bitmask = getWallBitmaskFromGrid(grid, x, y);
      const tile = manager.getTile(bitmask, color, zoom);
      ctx.drawImage(tile, x * scaledWidth, y * scaledHeight);
    }
  }

  return canvas;
}

// ── Wall Direction Helpers ──────────────────────────────────────────

/**
 * Wall segment types for rendering
 */
export const WallSegmentType = {
  ISOLATED: 0, // No neighbors
  END_N: WALL_SOUTH, // Only south neighbor (end facing north)
  END_E: WALL_WEST, // Only west neighbor (end facing east)
  END_S: WALL_NORTH, // Only north neighbor (end facing south)
  END_W: WALL_EAST, // Only east neighbor (end facing west)
  STRAIGHT_NS: WALL_NORTH | WALL_SOUTH, // North-South corridor
  STRAIGHT_EW: WALL_EAST | WALL_WEST, // East-West corridor
  CORNER_NE: WALL_SOUTH | WALL_WEST, // North-East corner
  CORNER_SE: WALL_NORTH | WALL_WEST, // South-East corner
  CORNER_SW: WALL_NORTH | WALL_EAST, // South-West corner
  CORNER_NW: WALL_SOUTH | WALL_EAST, // North-West corner
  T_NORTH: WALL_EAST | WALL_SOUTH | WALL_WEST, // T facing north (no north)
  T_EAST: WALL_NORTH | WALL_SOUTH | WALL_WEST, // T facing east (no east)
  T_SOUTH: WALL_NORTH | WALL_EAST | WALL_WEST, // T facing south (no south)
  T_WEST: WALL_NORTH | WALL_EAST | WALL_SOUTH, // T facing west (no west)
  CROSS: WALL_NORTH | WALL_EAST | WALL_SOUTH | WALL_WEST, // All neighbors
} as const;

/**
 * Get a human-readable name for a wall segment type.
 */
export function getWallSegmentName(bitmask: number): string {
  const names: Record<number, string> = {
    0: 'isolated',
    [WALL_SOUTH]: 'end-n',
    [WALL_WEST]: 'end-e',
    [WALL_NORTH]: 'end-s',
    [WALL_EAST]: 'end-w',
    [WALL_NORTH | WALL_SOUTH]: 'straight-ns',
    [WALL_EAST | WALL_WEST]: 'straight-ew',
    [WALL_SOUTH | WALL_WEST]: 'corner-ne',
    [WALL_NORTH | WALL_WEST]: 'corner-se',
    [WALL_NORTH | WALL_EAST]: 'corner-sw',
    [WALL_SOUTH | WALL_EAST]: 'corner-nw',
    [WALL_EAST | WALL_SOUTH | WALL_WEST]: 't-north',
    [WALL_NORTH | WALL_SOUTH | WALL_WEST]: 't-east',
    [WALL_NORTH | WALL_EAST | WALL_WEST]: 't-south',
    [WALL_NORTH | WALL_EAST | WALL_SOUTH]: 't-west',
    [WALL_NORTH | WALL_EAST | WALL_SOUTH | WALL_WEST]: 'cross',
  };
  return names[bitmask] ?? `unknown-${bitmask}`;
}
