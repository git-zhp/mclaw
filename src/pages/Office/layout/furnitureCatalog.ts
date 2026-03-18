/**
 * Furniture Catalog
 * 家具目录系统 - 静态家具元数据定义
 */

import { Direction } from '../office-types';

/**
 * 家具分类
 */
export type FurnitureCategory =
  | 'desks'
  | 'chairs'
  | 'storage'
  | 'decor'
  | 'electronics'
  | 'wall'
  | 'misc';

/**
 * 家具目录条目
 */
export interface FurnitureCatalogEntry {
  id: string;
  name: string;
  category: FurnitureCategory;
  file: string; // 相对于 /assets/office/furniture/ 的路径
  width: number; // 精灵宽度（像素）
  height: number; // 精灵高度（像素）
  footprintW: number; // 网格占位宽度
  footprintH: number; // 网格占位高度
  isDesk?: boolean; // 是否为桌面类家具
  isSeat?: boolean; // 是否为座位
  orientation?: 'front' | 'back' | 'left' | 'right' | 'side';
  canPlaceOnSurfaces?: boolean; // 可放置在桌面上
  canPlaceOnWalls?: boolean; // 可放置在墙壁上
  backgroundTiles?: number; // 可行走覆盖行数
  mirrorSide?: boolean; // 侧向时生成镜像
  groupId?: string; // 旋转组 ID
  state?: 'on' | 'off'; // 开关状态
}

/**
 * 家具目录
 * 包含所有家具类型的元数据
 */
export const FURNITURE_CATALOG: Record<string, FurnitureCatalogEntry> = {
  // === 桌子 (desks) ===
  DESK_FRONT: {
    id: 'DESK_FRONT',
    name: 'Desk (Front)',
    category: 'desks',
    file: 'DESK/DESK_FRONT.png',
    width: 48,
    height: 32,
    footprintW: 3,
    footprintH: 2,
    isDesk: true,
    orientation: 'front',
    backgroundTiles: 1,
    groupId: 'DESK',
  },
  DESK_SIDE: {
    id: 'DESK_SIDE',
    name: 'Desk (Side)',
    category: 'desks',
    file: 'DESK/DESK_SIDE.png',
    width: 16,
    height: 64,
    footprintW: 1,
    footprintH: 4,
    isDesk: true,
    orientation: 'side',
    backgroundTiles: 1,
    groupId: 'DESK',
    mirrorSide: true,
  },
  TABLE_FRONT: {
    id: 'TABLE_FRONT',
    name: 'Table',
    category: 'desks',
    file: 'TABLE_FRONT/TABLE_FRONT.png',
    width: 48,
    height: 64,
    footprintW: 3,
    footprintH: 4,
    isDesk: true,
    backgroundTiles: 1,
  },
  SMALL_TABLE_FRONT: {
    id: 'SMALL_TABLE_FRONT',
    name: 'Small Table (Front)',
    category: 'desks',
    file: 'SMALL_TABLE/SMALL_TABLE_FRONT.png',
    width: 32,
    height: 32,
    footprintW: 2,
    footprintH: 2,
    isDesk: true,
    orientation: 'front',
    backgroundTiles: 1,
    groupId: 'SMALL_TABLE',
  },
  SMALL_TABLE_SIDE: {
    id: 'SMALL_TABLE_SIDE',
    name: 'Small Table (Side)',
    category: 'desks',
    file: 'SMALL_TABLE/SMALL_TABLE_SIDE.png',
    width: 16,
    height: 48,
    footprintW: 1,
    footprintH: 3,
    isDesk: true,
    orientation: 'side',
    backgroundTiles: 1,
    groupId: 'SMALL_TABLE',
    mirrorSide: true,
  },
  COFFEE_TABLE: {
    id: 'COFFEE_TABLE',
    name: 'Coffee Table',
    category: 'desks',
    file: 'COFFEE_TABLE/COFFEE_TABLE.png',
    width: 32,
    height: 32,
    footprintW: 2,
    footprintH: 2,
    isDesk: true,
  },

  // === 椅子 (chairs) ===
  CUSHIONED_CHAIR_FRONT: {
    id: 'CUSHIONED_CHAIR_FRONT',
    name: 'Cushioned Chair (Front)',
    category: 'chairs',
    file: 'CUSHIONED_CHAIR/CUSHIONED_CHAIR_FRONT.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    isSeat: true,
    orientation: 'front',
    groupId: 'CUSHIONED_CHAIR',
  },
  CUSHIONED_CHAIR_BACK: {
    id: 'CUSHIONED_CHAIR_BACK',
    name: 'Cushioned Chair (Back)',
    category: 'chairs',
    file: 'CUSHIONED_CHAIR/CUSHIONED_CHAIR_BACK.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    isSeat: true,
    orientation: 'back',
    groupId: 'CUSHIONED_CHAIR',
  },
  CUSHIONED_CHAIR_SIDE: {
    id: 'CUSHIONED_CHAIR_SIDE',
    name: 'Cushioned Chair (Side)',
    category: 'chairs',
    file: 'CUSHIONED_CHAIR/CUSHIONED_CHAIR_SIDE.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    isSeat: true,
    orientation: 'side',
    groupId: 'CUSHIONED_CHAIR',
    mirrorSide: true,
  },
  WOODEN_CHAIR_FRONT: {
    id: 'WOODEN_CHAIR_FRONT',
    name: 'Wooden Chair (Front)',
    category: 'chairs',
    file: 'WOODEN_CHAIR/WOODEN_CHAIR_FRONT.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    isSeat: true,
    orientation: 'front',
    backgroundTiles: 1,
    groupId: 'WOODEN_CHAIR',
  },
  WOODEN_CHAIR_BACK: {
    id: 'WOODEN_CHAIR_BACK',
    name: 'Wooden Chair (Back)',
    category: 'chairs',
    file: 'WOODEN_CHAIR/WOODEN_CHAIR_BACK.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    isSeat: true,
    orientation: 'back',
    backgroundTiles: 1,
    groupId: 'WOODEN_CHAIR',
  },
  WOODEN_CHAIR_SIDE: {
    id: 'WOODEN_CHAIR_SIDE',
    name: 'Wooden Chair (Side)',
    category: 'chairs',
    file: 'WOODEN_CHAIR/WOODEN_CHAIR_SIDE.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    isSeat: true,
    orientation: 'side',
    backgroundTiles: 1,
    groupId: 'WOODEN_CHAIR',
    mirrorSide: true,
  },
  CUSHIONED_BENCH: {
    id: 'CUSHIONED_BENCH',
    name: 'Cushioned Bench',
    category: 'chairs',
    file: 'CUSHIONED_BENCH/CUSHIONED_BENCH.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    isSeat: true,
  },
  WOODEN_BENCH: {
    id: 'WOODEN_BENCH',
    name: 'Wooden Bench',
    category: 'chairs',
    file: 'WOODEN_BENCH/WOODEN_BENCH.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    isSeat: true,
  },
  // 沙发
  SOFA_FRONT: {
    id: 'SOFA_FRONT',
    name: 'Sofa (Front)',
    category: 'chairs',
    file: 'SOFA/SOFA_FRONT.png',
    width: 32,
    height: 16,
    footprintW: 2,
    footprintH: 1,
    isSeat: true,
    orientation: 'front',
    groupId: 'SOFA',
  },
  SOFA_BACK: {
    id: 'SOFA_BACK',
    name: 'Sofa (Back)',
    category: 'chairs',
    file: 'SOFA/SOFA_BACK.png',
    width: 32,
    height: 16,
    footprintW: 2,
    footprintH: 1,
    isSeat: true,
    orientation: 'back',
    groupId: 'SOFA',
  },
  SOFA_SIDE: {
    id: 'SOFA_SIDE',
    name: 'Sofa (Side)',
    category: 'chairs',
    file: 'SOFA/SOFA_SIDE.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    isSeat: true,
    orientation: 'side',
    groupId: 'SOFA',
    mirrorSide: true,
  },

  // === 电子设备 (electronics) ===
  PC_FRONT_OFF: {
    id: 'PC_FRONT_OFF',
    name: 'PC (Front Off)',
    category: 'electronics',
    file: 'PC/PC_FRONT_OFF.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    orientation: 'front',
    canPlaceOnSurfaces: true,
    backgroundTiles: 1,
    groupId: 'PC',
    state: 'off',
  },
  PC_FRONT_ON_1: {
    id: 'PC_FRONT_ON_1',
    name: 'PC (Front On)',
    category: 'electronics',
    file: 'PC/PC_FRONT_ON_1.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    orientation: 'front',
    canPlaceOnSurfaces: true,
    backgroundTiles: 1,
    groupId: 'PC',
    state: 'on',
  },
  PC_BACK: {
    id: 'PC_BACK',
    name: 'PC (Back)',
    category: 'electronics',
    file: 'PC/PC_BACK.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    orientation: 'back',
    canPlaceOnSurfaces: true,
    backgroundTiles: 1,
    groupId: 'PC',
  },
  PC_SIDE: {
    id: 'PC_SIDE',
    name: 'PC (Side)',
    category: 'electronics',
    file: 'PC/PC_SIDE.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    orientation: 'side',
    canPlaceOnSurfaces: true,
    backgroundTiles: 1,
    groupId: 'PC',
    mirrorSide: true,
  },
  COFFEE: {
    id: 'COFFEE',
    name: 'Coffee',
    category: 'electronics',
    file: 'COFFEE/COFFEE.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
    canPlaceOnSurfaces: true,
  },

  // === 装饰 (decor) ===
  PLANT: {
    id: 'PLANT',
    name: 'Plant',
    category: 'decor',
    file: 'PLANT/PLANT.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    backgroundTiles: 1,
  },
  PLANT_2: {
    id: 'PLANT_2',
    name: 'Plant 2',
    category: 'decor',
    file: 'PLANT_2/PLANT_2.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    backgroundTiles: 1,
  },
  BIN: {
    id: 'BIN',
    name: 'Bin',
    category: 'misc',
    file: 'BIN/BIN.png',
    width: 16,
    height: 16,
    footprintW: 1,
    footprintH: 1,
  },

  // === 墙面装饰 (wall) ===
  BOOKSHELF: {
    id: 'BOOKSHELF',
    name: 'Bookshelf',
    category: 'wall',
    file: 'BOOKSHELF/BOOKSHELF.png',
    width: 32,
    height: 16,
    footprintW: 2,
    footprintH: 1,
    canPlaceOnWalls: true,
  },
  DOUBLE_BOOKSHELF: {
    id: 'DOUBLE_BOOKSHELF',
    name: 'Double Bookshelf',
    category: 'wall',
    file: 'DOUBLE_BOOKSHELF/DOUBLE_BOOKSHELF.png',
    width: 32,
    height: 32,
    footprintW: 2,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
  HANGING_PLANT: {
    id: 'HANGING_PLANT',
    name: 'Hanging Plant',
    category: 'wall',
    file: 'HANGING_PLANT/HANGING_PLANT.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    canPlaceOnWalls: true,
    canPlaceOnSurfaces: true,
  },
  CLOCK: {
    id: 'CLOCK',
    name: 'Clock',
    category: 'wall',
    file: 'CLOCK/CLOCK.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
  SMALL_PAINTING: {
    id: 'SMALL_PAINTING',
    name: 'Small Painting',
    category: 'wall',
    file: 'SMALL_PAINTING/SMALL_PAINTING.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
  SMALL_PAINTING_2: {
    id: 'SMALL_PAINTING_2',
    name: 'Small Painting 2',
    category: 'wall',
    file: 'SMALL_PAINTING_2/SMALL_PAINTING_2.png',
    width: 16,
    height: 32,
    footprintW: 1,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
  LARGE_PAINTING: {
    id: 'LARGE_PAINTING',
    name: 'Large Painting',
    category: 'wall',
    file: 'LARGE_PAINTING/LARGE_PAINTING.png',
    width: 32,
    height: 32,
    footprintW: 2,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
  WHITEBOARD: {
    id: 'WHITEBOARD',
    name: 'Whiteboard',
    category: 'wall',
    file: 'WHITEBOARD/WHITEBOARD.png',
    width: 32,
    height: 32,
    footprintW: 2,
    footprintH: 2,
    canPlaceOnWalls: true,
  },
};

/**
 * 家具分类列表
 */
export const FURNITURE_CATEGORIES: Array<{
  id: FurnitureCategory;
  label: string;
}> = [
  { id: 'desks', label: 'Desks' },
  { id: 'chairs', label: 'Chairs' },
  { id: 'electronics', label: 'Tech' },
  { id: 'decor', label: 'Decor' },
  { id: 'wall', label: 'Wall' },
  { id: 'misc', label: 'Misc' },
];

/**
 * 获取家具目录条目
 */
export function getCatalogEntry(type: string): FurnitureCatalogEntry | undefined {
  // 处理镜像类型 (如 "SOFA_SIDE:left")
  const baseType = type.split(':')[0];
  return FURNITURE_CATALOG[baseType];
}

/**
 * 获取座位朝向方向
 */
export function getSeatFacingDirection(entry: FurnitureCatalogEntry): Direction {
  switch (entry.orientation) {
    case 'front':
      return Direction.DOWN;
    case 'back':
      return Direction.UP;
    case 'left':
      return Direction.LEFT;
    case 'right':
    case 'side':
      return Direction.RIGHT;
    default:
      return Direction.DOWN;
  }
}

/**
 * 根据类型字符串获取座位朝向
 * 支持镜像类型 (如 "SOFA_SIDE:left")
 */
export function getSeatFacingDirectionByType(type: string): Direction {
  const entry = getCatalogEntry(type);
  if (!entry) return Direction.DOWN;

  // 检查是否是镜像左向
  if (type.endsWith(':left')) {
    return Direction.LEFT;
  }

  return getSeatFacingDirection(entry);
}

/**
 * 判断家具是否为座位类型
 */
export function isSeatFurniture(type: string): boolean {
  const entry = getCatalogEntry(type);
  return entry?.isSeat === true || entry?.category === 'chairs';
}

/**
 * 判断家具是否为桌面类型
 */
export function isDeskFurniture(type: string): boolean {
  const entry = getCatalogEntry(type);
  return entry?.isDesk === true;
}

/**
 * 获取旋转组（同一家具的不同朝向）
 */
export function getRotationGroup(type: string): string[] {
  const entry = getCatalogEntry(type);
  if (!entry?.groupId) return [type];

  const group: string[] = [];
  for (const [id, e] of Object.entries(FURNITURE_CATALOG)) {
    if (e.groupId === entry.groupId) {
      group.push(id);
      // 添加镜像变体
      if (e.mirrorSide) {
        group.push(`${id}:left`);
      }
    }
  }
  return group;
}

/**
 * 获取下一个旋转变体
 */
export function getRotatedType(
  currentType: string,
  direction: 'cw' | 'ccw'
): string | null {
  const group = getRotationGroup(currentType);
  if (group.length <= 1) return null;

  const idx = group.indexOf(currentType);
  if (idx === -1) return null;

  const step = direction === 'cw' ? 1 : -1;
  const nextIdx = (idx + step + group.length) % group.length;
  return group[nextIdx];
}

/**
 * 获取按分类过滤的家具列表
 */
export function getCatalogByCategory(
  category: FurnitureCategory
): FurnitureCatalogEntry[] {
  return Object.values(FURNITURE_CATALOG).filter((e) => e.category === category);
}

/**
 * 获取所有可见的家具目录（编辑器用）
 * 只返回 front 朝向和无朝向的家具
 */
export function getVisibleCatalog(): FurnitureCatalogEntry[] {
  return Object.values(FURNITURE_CATALOG).filter((e) => {
    // 排除非 front 朝向的旋转变体
    if (e.orientation && e.orientation !== 'front') return false;
    // 排除 on 状态变体
    if (e.state === 'on') return false;
    return true;
  });
}
