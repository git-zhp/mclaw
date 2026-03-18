/**
 * Layout Module
 * 统一导出布局相关功能
 */

// 从 tileMap 导出寻路相关
export {
  isTileWalkable,
  isWalkable,
  getWalkableTiles,
  findPath,
  getRandomWalkableTile,
  buildTileMap,
  manhattanDistance,
  findNearestWalkableTile,
} from './tileMap';

// 从 furnitureCatalog 导出家具目录相关
export type { FurnitureCategory, FurnitureCatalogEntry } from './furnitureCatalog';
export {
  FURNITURE_CATALOG,
  FURNITURE_CATEGORIES,
  getCatalogEntry,
  getSeatFacingDirection,
  getSeatFacingDirectionByType,
  isSeatFurniture,
  isDeskFurniture,
  getRotationGroup,
  getRotatedType,
  getCatalogByCategory,
  getVisibleCatalog,
} from './furnitureCatalog';

// 从 layoutSerializer 导出序列化相关
export type { SerializedLayout } from './layoutSerializer';
export {
  serializeLayout,
  layoutToFurnitureInstances,
  getBlockedTiles,
  getPlacementBlockedTiles,
  layoutToSeats,
  getSeatTiles,
  stringifyLayout,
  parseLayout,
  migrateLayoutColors,
  validateLayout,
  cloneLayout,
  generateFurnitureUid,
} from './layoutSerializer';

// 从 defaultLayout 导出默认布局
export { DEFAULT_LAYOUT, createEmptyLayout, getDefaultLayout } from './defaultLayout';

// 兼容别名 - 用于 PixelOffice.tsx 的导入
export { buildTileMap as layoutToTileMap } from './tileMap';
