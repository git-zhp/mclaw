/**
 * Office sprite system - unified exports.
 *
 * This module provides a complete sprite loading and caching system for the
 * Office visualization component, including:
 *
 * - Character sprite sheets with animation frames
 * - Floor tile textures with colorization
 * - Wall autotiling with 4-bit bitmask
 * - Furniture assets with manifest-based loading
 * - Sprite caching at multiple zoom levels
 * - HSL-based color transformation (colorize & adjust modes)
 */

// ── Sprite Loader ───────────────────────────────────────────────────
export {
  // Types
  type CharacterSpriteSheet,
  type FurnitureAsset,
  type FurnitureManifest,
  type FurnitureManifestMember,
  type OfficeAssets,
  // Functions
  loadImage,
  loadCharacterSprites,
  loadFloorSprites,
  loadWallSprites,
  loadFurnitureAssets,
  loadAllAssets,
  // Constants
  CharacterDirection,
  type CharacterDirectionType,
  CharacterAnimation,
  type CharacterAnimationType,
  needsHorizontalFlip,
  preloadAllCharacters,
  getCachedCharacterSprites,
  clearCachedCharacterSprites,
} from './spriteLoader';

// ── Sprite Cache ────────────────────────────────────────────────────
export {
  SpriteCache,
  spriteCache,
  createPixelCanvas,
  drawOffscreenCanvas,
} from './spriteCache';

// ── Colorize ────────────────────────────────────────────────────────
export {
  // Types
  type FloorColor,
  // Functions
  getColorizedSprite,
  clearColorizeCache,
  colorizeSprite,
  adjustSprite,
  hslToRgb,
  rgbToHsl,
  hslToHex,
  rgbToHex,
  hexToRgb,
  // Presets
  DEFAULT_FLOOR_COLOR,
  FLOOR_COLOR_PRESETS,
  WALL_COLOR_PRESETS,
} from './colorize';

// ── Floor Tiles ─────────────────────────────────────────────────────
export {
  // Constants
  FLOOR_TILE_SIZE,
  FLOOR_TILE_COUNT,
  // Class
  FloorTileManager,
  floorTileManager,
  // Functions
  createFloorPattern,
  createCheckerboardPattern,
} from './floorTiles';

// ── Wall Tiles ──────────────────────────────────────────────────────
export {
  // Constants
  WALL_TILE_WIDTH,
  WALL_TILE_HEIGHT,
  WALL_SHEET_COLS,
  WALL_SHEET_ROWS,
  WALL_TILE_COUNT,
  WALL_NORTH,
  WALL_EAST,
  WALL_SOUTH,
  WALL_WEST,
  // Types
  type WallNeighbors,
  // Class
  WallTileManager,
  wallTileManager,
  // Functions
  computeWallBitmask,
  parseWallBitmask,
  getWallBitmaskFromGrid,
  createWallGridCanvas,
  // Wall segment types
  WallSegmentType,
  getWallSegmentName,
} from './wallTiles';
