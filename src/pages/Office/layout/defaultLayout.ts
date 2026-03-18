/**
 * Default Office Layout
 * 默认办公室布局配置 - 竖向布局版本
 * 上方为工作区，下方为休息区
 */

import { OfficeLayout, TileType, FloorColor } from '../office-types';

// 简化类型别名
const V = TileType.VOID; // 255 - 虚空
const W = TileType.WALL; // 0 - 墙壁
const F1 = TileType.FLOOR_1; // 1 - 地板1（工作区）
const F7 = TileType.FLOOR_7; // 7 - 地板7（休息区）
const F9 = TileType.FLOOR_9; // 9 - 地板9（休闲区）

// 墙壁颜色
const WALL_COLOR: FloorColor = { h: 214, s: 30, b: -100, c: -55 };
// 工作区颜色（蓝灰色）
const WORK_AREA_COLOR: FloorColor = { h: 209, s: 39, b: -25, c: -80 };
// 休息区颜色（暖木色）
const REST_AREA_COLOR: FloorColor = { h: 25, s: 48, b: -43, c: -88 };
// 休闲区颜色（中性灰）
const LOUNGE_AREA_COLOR: FloorColor = { h: 209, s: 0, b: -16, c: -8 };

/** 工作区座位家具 UID（静态定义的工作区椅子）*/
/** 注意：动态工位的椅子由 workstationGenerator 生成，使用 dyn-chair-* 前缀 */
export const WORK_SEAT_UIDS = new Set<string>([
  // 工作区座位改为动态生成
]);

/** 休息区座位家具 UID */
export const REST_SEAT_UIDS = new Set([
  'f-sofa-1', 'f-sofa-2', 'f-sofa-3', 'f-sofa-4',
]);

/**
 * 默认办公室布局 - 竖向布局
 * 12 列 x 28 行
 * 布局结构：
 * - 上部：工作区（动态工位）
 * - 下部：休息区 + 休闲区
 */
export const DEFAULT_LAYOUT: OfficeLayout = {
  version: 1,
  cols: 12,
  rows: 28,
  layoutRevision: 2, // 布局修订版本递增
  tiles: [
    // Row 0-2: 虚空区域（用于墙面装饰）
    V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V,
    // Row 3: 顶部墙壁
    W, W, W, W, W, W, W, W, W, W, W, V,
    // Row 4-15: 工作区（12行）
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    // Row 16-17: 过渡走廊
    W, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    // Row 18: 分隔墙
    W, W, W, W, W, F7, F7, W, W, W, W, V,
    // Row 19-24: 休息区（6行）
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, V,
    // Row 25-26: 休闲区
    W, F9, F9, F9, F9, F9, F9, F9, F9, F9, W, V,
    W, F9, F9, F9, F9, F9, F9, F9, F9, F9, W, V,
    // Row 27: 底部虚空
    V, V, V, V, V, V, V, V, V, V, V, V,
  ],
  tileColors: [
    // Row 0-2: 虚空
    null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null,
    // Row 3: 顶部墙壁
    WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, null,
    // Row 4-15: 工作区
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    // Row 16-17: 过渡走廊
    WALL_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WORK_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    // Row 18: 分隔墙
    WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, null,
    // Row 19-24: 休息区
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, REST_AREA_COLOR, WALL_COLOR, null,
    // Row 25-26: 休闲区
    WALL_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, WALL_COLOR, null,
    WALL_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, LOUNGE_AREA_COLOR, WALL_COLOR, null,
    // Row 27: 底部虚空
    null, null, null, null, null, null, null, null, null, null, null, null,
  ],
  furniture: [
    // === 顶部墙面装饰 ===
    { uid: 'f-bookshelf-1', type: 'DOUBLE_BOOKSHELF', col: 2, row: 2 },
    { uid: 'f-bookshelf-2', type: 'DOUBLE_BOOKSHELF', col: 7, row: 2 },
    { uid: 'f-clock-1', type: 'CLOCK', col: 5, row: 2 },
    { uid: 'f-plant-1', type: 'HANGING_PLANT', col: 1, row: 2 },
    { uid: 'f-plant-2', type: 'HANGING_PLANT', col: 9, row: 2 },
    
    // === 工作区角落装饰 ===
    { uid: 'f-plant-3', type: 'PLANT', col: 9, row: 3 },
    { uid: 'f-plant-4', type: 'PLANT_2', col: 1, row: 3 },
    { uid: 'f-bin-1', type: 'BIN', col: 1, row: 12 },
    
    // === 休息区 - 沙发围绕咖啡桌 ===
    { uid: 'f-coffee-table', type: 'COFFEE_TABLE', col: 5, row: 22 },
    { uid: 'f-sofa-1', type: 'SOFA_SIDE', col: 4, row: 22 },
    { uid: 'f-sofa-2', type: 'SOFA_BACK', col: 5, row: 24 },
    { uid: 'f-sofa-3', type: 'SOFA_FRONT', col: 5, row: 21 },
    { uid: 'f-sofa-4', type: 'SOFA_SIDE:left', col: 7, row: 22 },
    // 咖啡桌上的咖啡
    { uid: 'f-coffee-1', type: 'COFFEE', col: 5, row: 23 },
    
    // === 休息区墙面装饰 ===
    { uid: 'f-painting-1', type: 'SMALL_PAINTING', col: 2, row: 17 },
    { uid: 'f-painting-2', type: 'LARGE_PAINTING', col: 7, row: 17 },
    { uid: 'f-painting-3', type: 'SMALL_PAINTING_2', col: 9, row: 17 },
    
    // === 休闲区装饰 ===
    { uid: 'f-table-1', type: 'SMALL_TABLE_SIDE', col: 1, row: 24 },
    { uid: 'f-coffee-2', type: 'COFFEE', col: 1, row: 25 },
    { uid: 'f-table-2', type: 'SMALL_TABLE_FRONT', col: 8, row: 25 },
    { uid: 'f-plant-5', type: 'PLANT_2', col: 1, row: 25 },
    { uid: 'f-bin-2', type: 'BIN', col: 9, row: 19 },
  ],
};

/**
 * 创建空白布局
 * @param cols 列数
 * @param rows 行数
 */
export function createEmptyLayout(cols: number, rows: number): OfficeLayout {
  const tiles: TileType[] = [];
  const tileColors: Array<FloorColor | null> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // 边缘为墙，内部为地板
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
        tiles.push(TileType.WALL);
        tileColors.push(null);
      } else {
        tiles.push(TileType.FLOOR_1);
        tileColors.push({ h: 35, s: 30, b: 15, c: 0 });
      }
    }
  }

  return {
    version: 1,
    cols,
    rows,
    tiles,
    tileColors,
    furniture: [],
  };
}

/**
 * 获取默认布局的副本
 */
export function getDefaultLayout(): OfficeLayout {
  return {
    ...DEFAULT_LAYOUT,
    tiles: [...DEFAULT_LAYOUT.tiles],
    furniture: DEFAULT_LAYOUT.furniture.map((f) => ({ ...f })),
    tileColors: DEFAULT_LAYOUT.tileColors ? [...DEFAULT_LAYOUT.tileColors] : undefined,
  };
}
