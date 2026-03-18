/**
 * Layout Serializer
 * 布局序列化和运行时数据结构转换
 */

import {
  OfficeLayout,
  TileType,
  Seat,
  FurnitureInstance,
  Direction,
  PlacedFurniture,
  FloorColor,
} from '../office-types';
import { TILE_SIZE } from '../engine/constants';
import {
  getCatalogEntry,
  isSeatFurniture,
  getSeatFacingDirectionByType,
} from './furnitureCatalog';
import { buildTileMap, getWalkableTiles } from './tileMap';
import { WORK_SEAT_UIDS, REST_SEAT_UIDS } from './defaultLayout';
import { isDynamicChair } from './workstationGenerator';

/**
 * 序列化后的布局运行时数据
 */
export interface SerializedLayout {
  /** 2D 瓦片网格 [row][col] */
  tileMap: TileType[][];
  /** 家具实例列表（带渲染信息） */
  furniture: FurnitureInstance[];
  /** 座位映射 uid -> Seat */
  seats: Map<string, Seat>;
  /** 被家具占据的瓦片 Set<"col,row"> */
  blockedTiles: Set<string>;
  /** 可行走瓦片列表 */
  walkableTiles: Array<{ col: number; row: number }>;
}

/**
 * 将 OfficeLayout JSON 转换为运行时数据结构
 */
export function serializeLayout(
  layout: OfficeLayout,
  furnitureImages: Map<string, HTMLImageElement>
): SerializedLayout {
  // 1. 构建 2D 瓦片地图
  const tileMap = buildTileMap(layout);

  // 2. 处理家具，生成座位和阻塞瓦片
  const seats = layoutToSeatsFromFurniture(layout.furniture);
  const seatTiles = getSeatTiles(seats);
  const blockedTiles = getBlockedTiles(layout.furniture, seatTiles);

  // 3. 转换家具为可渲染实例
  const furniture = layoutToFurnitureInstances(layout.furniture, furnitureImages);

  // 4. 收集可行走瓦片
  const walkableTiles = getWalkableTiles(tileMap, blockedTiles);

  return {
    tileMap,
    furniture,
    seats,
    blockedTiles,
    walkableTiles,
  };
}

/**
 * 转换家具为可渲染的 FurnitureInstance 列表
 */
export function layoutToFurnitureInstances(
  furniture: PlacedFurniture[],
  furnitureImages: Map<string, HTMLImageElement>
): FurnitureInstance[] {
  // 预计算桌子的 zY（用于桌面物品排序）
  const deskZByTile = new Map<string, number>();
  for (const item of furniture) {
    const entry = getCatalogEntry(item.type);
    if (!entry || !entry.isDesk) continue;
    const deskZY = item.row * TILE_SIZE + entry.height;
    for (let dr = 0; dr < entry.footprintH; dr++) {
      for (let dc = 0; dc < entry.footprintW; dc++) {
        const key = `${item.col + dc},${item.row + dr}`;
        const prev = deskZByTile.get(key);
        if (prev === undefined || deskZY > prev) deskZByTile.set(key, deskZY);
      }
    }
  }

  const instances: FurnitureInstance[] = [];
  for (const item of furniture) {
    const entry = getCatalogEntry(item.type);
    if (!entry) continue;

    // 支持镜像变体：从 type 中提取基础类型（如 "WOODEN_CHAIR_SIDE:left" -> "WOODEN_CHAIR_SIDE"）
    const baseType = item.type.split(':')[0];
    const image = furnitureImages.get(baseType);
    if (!image) continue;

    const x = item.col * TILE_SIZE;
    const y = item.row * TILE_SIZE;
    let zY = y + entry.height;

    // 椅子的 Z 排序特殊处理
    if (entry.category === 'chairs') {
      if (entry.orientation === 'back') {
        // 背向椅子渲染在角色前面
        zY = (item.row + 1) * TILE_SIZE + 1;
      } else {
        // 其他椅子确保角色在前面
        zY = (item.row + 1) * TILE_SIZE;
      }
    }

    // 桌面物品渲染在桌子前面
    if (entry.canPlaceOnSurfaces) {
      for (let dr = 0; dr < entry.footprintH; dr++) {
        for (let dc = 0; dc < entry.footprintW; dc++) {
          const deskZ = deskZByTile.get(`${item.col + dc},${item.row + dr}`);
          if (deskZ !== undefined && deskZ + 0.5 > zY) zY = deskZ + 0.5;
        }
      }
    }

    // 检查是否需要镜像
    let mirrored = false;
    if (entry.mirrorSide && item.type.endsWith(':left')) {
      mirrored = true;
    }

    instances.push({
      uid: item.uid,
      type: item.type,
      image,
      x,
      y,
      width: entry.width,
      height: entry.height,
      zY,
      mirrored,
      footprintW: entry.footprintW,
      footprintH: entry.footprintH,
      backgroundTiles: entry.backgroundTiles,
    });
  }

  return instances;
}

/**
 * 获取被家具占据的瓦片（排除座位瓦片和背景行）
 */
export function getBlockedTiles(
  furniture: PlacedFurniture[],
  excludeTiles?: Set<string>
): Set<string> {
  const tiles = new Set<string>();
  for (const item of furniture) {
    const entry = getCatalogEntry(item.type);
    if (!entry) continue;
    const bgRows = entry.backgroundTiles || 0;
    for (let dr = 0; dr < entry.footprintH; dr++) {
      // 跳过背景行（角色可以走过）
      if (dr < bgRows) continue;
      for (let dc = 0; dc < entry.footprintW; dc++) {
        const key = `${item.col + dc},${item.row + dr}`;
        if (excludeTiles && excludeTiles.has(key)) continue;
        tiles.add(key);
      }
    }
  }
  return tiles;
}

/**
 * 获取用于放置检测的阻塞瓦片（排除指定家具）
 */
export function getPlacementBlockedTiles(
  furniture: PlacedFurniture[],
  excludeUid?: string
): Set<string> {
  const tiles = new Set<string>();
  for (const item of furniture) {
    if (item.uid === excludeUid) continue;
    const entry = getCatalogEntry(item.type);
    if (!entry) continue;
    const bgRows = entry.backgroundTiles || 0;
    for (let dr = 0; dr < entry.footprintH; dr++) {
      if (dr < bgRows) continue;
      for (let dc = 0; dc < entry.footprintW; dc++) {
        tiles.add(`${item.col + dc},${item.row + dr}`);
      }
    }
  }
  return tiles;
}

/**
 * 从布局生成座位映射（便捷函数）
 */
export function layoutToSeatsFromLayout(layout: OfficeLayout): Map<string, Seat> {
  return layoutToSeatsFromFurniture(layout.furniture);
}

/**
 * 从家具列表或布局生成座位
 * 朝向优先级: 1) 椅子朝向 2) 相邻桌子方向 3) 默认向下
 */
export function layoutToSeats(
  layoutOrFurniture: OfficeLayout | PlacedFurniture[]
): Map<string, Seat> {
  // 判断是 OfficeLayout 还是 PlacedFurniture[]
  const furniture = Array.isArray(layoutOrFurniture)
    ? layoutOrFurniture
    : layoutOrFurniture.furniture;
  return layoutToSeatsFromFurniture(furniture);
}

/**
 * 从椅子家具生成座位（内部实现）
 * 注意：座位只应该在坐的位置生成，不是椅子占据的每个格子
 * 对于有 backgroundTiles 的椅子，只在非背景行生成座位
 */
function layoutToSeatsFromFurniture(furniture: PlacedFurniture[]): Map<string, Seat> {
  const seats = new Map<string, Seat>();

  // 构建桌子瓦片集合
  const deskTiles = new Set<string>();
  for (const item of furniture) {
    const entry = getCatalogEntry(item.type);
    if (!entry || !entry.isDesk) continue;
    for (let dr = 0; dr < entry.footprintH; dr++) {
      for (let dc = 0; dc < entry.footprintW; dc++) {
        deskTiles.add(`${item.col + dc},${item.row + dr}`);
      }
    }
  }

  // 四方向检测（用于寻找相邻桌子）
  const dirs: Array<{ dc: number; dr: number; facing: Direction }> = [
    { dc: 0, dr: -1, facing: Direction.UP }, // 桌子在上方 → 面向上
    { dc: 0, dr: 1, facing: Direction.DOWN }, // 桌子在下方 → 面向下
    { dc: -1, dr: 0, facing: Direction.LEFT }, // 桌子在左边 → 面向左
    { dc: 1, dr: 0, facing: Direction.RIGHT }, // 桌子在右边 → 面向右
  ];

  // 为每个椅子创建座位
  for (const item of furniture) {
    if (!isSeatFurniture(item.type)) continue;
    const entry = getCatalogEntry(item.type);
    if (!entry) continue;

    const bgRows = entry.backgroundTiles || 0;
    let seatCount = 0;

    for (let dr = 0; dr < entry.footprintH; dr++) {
      // 跳过背景行（不是坐的位置）
      if (dr < bgRows) continue;

      for (let dc = 0; dc < entry.footprintW; dc++) {
        const tileCol = item.col + dc;
        const tileRow = item.row + dr;

        // 确定朝向
        // 1) 椅子自带朝向优先
        let facingDir = getSeatFacingDirectionByType(item.type);

        // 2) 如果没有朝向，检查相邻桌子
        if (!entry.orientation) {
          for (const d of dirs) {
            if (deskTiles.has(`${tileCol + d.dc},${tileRow + d.dr}`)) {
              facingDir = d.facing;
              break;
            }
          }
        }

        // 第一个座位使用椅子 uid，后续使用 uid:N
        const seatUid = seatCount === 0 ? item.uid : `${item.uid}:${seatCount}`;
        
        // 确定座位区域
        // 优先级：1) 休息区 UID  2) 动态工位椅子  3) 静态工作区 UID  4) 默认工作区
        const area: 'work' | 'rest' = REST_SEAT_UIDS.has(item.uid) ? 'rest'
          : isDynamicChair(item.uid) ? 'work'  // 动态工位椅子属于工作区
          : WORK_SEAT_UIDS.has(item.uid) ? 'work'
          : 'work'; // 默认为工作区
        
        seats.set(seatUid, {
          uid: seatUid,
          seatCol: tileCol,
          seatRow: tileRow,
          facingDir,
          assigned: false,
          area,
        });
        seatCount++;
      }
    }
  }

  return seats;
}

/**
 * 获取座位占据的瓦片集合
 */
export function getSeatTiles(seats: Map<string, Seat>): Set<string> {
  const tiles = new Set<string>();
  seats.forEach((seat) => {
    tiles.add(`${seat.seatCol},${seat.seatRow}`);
  });
  return tiles;
}

/**
 * 默认楼层颜色
 */
const DEFAULT_LEFT_ROOM_COLOR: FloorColor = { h: 35, s: 30, b: 15, c: 0 }; // 暖米色
const DEFAULT_RIGHT_ROOM_COLOR: FloorColor = { h: 25, s: 45, b: 5, c: 10 }; // 暖棕色

/**
 * 将布局序列化为 JSON 字符串
 */
export function stringifyLayout(layout: OfficeLayout): string {
  return JSON.stringify(layout);
}

/**
 * 从 JSON 字符串反序列化布局
 */
export function parseLayout(json: string): OfficeLayout | null {
  try {
    const obj = JSON.parse(json);
    if (
      obj &&
      obj.version === 1 &&
      Array.isArray(obj.tiles) &&
      Array.isArray(obj.furniture)
    ) {
      return migrateLayout(obj as OfficeLayout);
    }
  } catch {
    /* ignore parse errors */
  }
  return null;
}

/**
 * 旧家具类型映射（兼容旧布局）
 */
const LEGACY_TYPE_MAP: Record<string, string | null> = {
  desk: 'DESK_FRONT',
  chair: 'WOODEN_CHAIR_FRONT',
  bookshelf: 'BOOKSHELF',
  plant: 'PLANT',
  cooler: null, // 无对应资源
  whiteboard: 'WHITEBOARD',
  pc: 'PC_FRONT_OFF',
  lamp: null, // 无对应资源
};

/**
 * 迁移旧家具类型
 */
function migrateFurnitureTypes(furniture: PlacedFurniture[]): PlacedFurniture[] {
  const migrated: PlacedFurniture[] = [];
  for (const item of furniture) {
    const newType = LEGACY_TYPE_MAP[item.type];
    if (newType === undefined) {
      // 不是旧类型，保持原样
      migrated.push(item);
    } else if (newType !== null) {
      // 迁移到新类型
      migrated.push({ ...item, type: newType });
    }
    // newType === null → 删除该项（无对应资源）
  }
  return migrated;
}

/**
 * 迁移布局（处理旧格式兼容）
 */
function migrateLayout(layout: OfficeLayout): OfficeLayout {
  // 迁移家具类型
  layout = { ...layout, furniture: migrateFurnitureTypes(layout.furniture) };

  // 迁移旧的 VOID 值 (旧版是 8，新版是 255)
  const OLD_VOID = 8;
  if (!layout.layoutRevision && layout.tiles.includes(OLD_VOID as TileType)) {
    layout = {
      ...layout,
      tiles: layout.tiles.map((t) =>
        t === OLD_VOID ? (TileType.VOID as TileType) : t
      ),
    };
  }

  // 如果已有 tileColors，直接返回
  if (layout.tileColors && layout.tileColors.length === layout.tiles.length) {
    return layout;
  }

  // 生成默认 tileColors
  const tileColors: Array<FloorColor | null> = [];
  for (const tile of layout.tiles) {
    switch (tile) {
      case 0: // WALL
        tileColors.push(null);
        break;
      case 1: // FLOOR_1
        tileColors.push(DEFAULT_LEFT_ROOM_COLOR);
        break;
      case 2: // FLOOR_2
        tileColors.push(DEFAULT_RIGHT_ROOM_COLOR);
        break;
      case 3: // FLOOR_3
        tileColors.push({ h: 280, s: 40, b: -5, c: 0 }); // 紫色
        break;
      case 4: // FLOOR_4
        tileColors.push({ h: 35, s: 25, b: 10, c: 0 }); // 棕褐色
        break;
      default:
        // 其他地板类型使用中性灰色
        tileColors.push(
          tile > 0 && tile !== TileType.VOID ? { h: 0, s: 0, b: 0, c: 0 } : null
        );
    }
  }

  return { ...layout, tileColors };
}

/**
 * 确保布局有 tileColors（用于网络传输的布局）
 */
export function migrateLayoutColors(layout: OfficeLayout): OfficeLayout {
  return migrateLayout(layout);
}

/**
 * 验证布局数据有效性
 */
export function validateLayout(layout: unknown): layout is OfficeLayout {
  if (!layout || typeof layout !== 'object') return false;
  const l = layout as Record<string, unknown>;
  return (
    l.version === 1 &&
    typeof l.cols === 'number' &&
    typeof l.rows === 'number' &&
    Array.isArray(l.tiles) &&
    Array.isArray(l.furniture) &&
    l.tiles.length === l.cols * l.rows
  );
}

/**
 * 克隆布局（深拷贝）
 */
export function cloneLayout(layout: OfficeLayout): OfficeLayout {
  return {
    ...layout,
    tiles: [...layout.tiles],
    furniture: layout.furniture.map((f) => ({ ...f })),
    tileColors: layout.tileColors ? [...layout.tileColors] : undefined,
  };
}

/**
 * 生成唯一家具 ID
 */
export function generateFurnitureUid(): string {
  const now = Date.now();
  const rand = Math.random().toString(36).substring(2, 6);
  return `f-${now}-${rand}`;
}
