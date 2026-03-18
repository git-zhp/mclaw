/**
 * Default Office Layout
 * 默认办公室布局配置
 * 基于 pixel-agents 的 default-layout-1.json
 */

import { OfficeLayout, TileType, FloorColor } from '../office-types';

// 简化类型别名
const V = TileType.VOID; // 255 - 虚空
const W = TileType.WALL; // 0 - 墙壁
const F1 = TileType.FLOOR_1; // 1 - 地板1
const F7 = TileType.FLOOR_7; // 7 - 地板7
const F9 = TileType.FLOOR_9; // 9 - 地板9

// 墙壁颜色
const WALL_COLOR: FloorColor = { h: 214, s: 30, b: -100, c: -55 };
// 左侧房间颜色（暖木色）
const LEFT_ROOM_COLOR: FloorColor = { h: 25, s: 48, b: -43, c: -88 };
// 右侧工作区颜色（蓝灰色）
const RIGHT_WORK_COLOR: FloorColor = { h: 209, s: 39, b: -25, c: -80 };
// 右侧休息区颜色（中性灰）
const RIGHT_REST_COLOR: FloorColor = { h: 209, s: 0, b: -16, c: -8 };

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
 * 默认办公室布局
 * 21 列 x 22 行
 * 包含两个区域：
 * - 左侧：会议/工作区（木地板）
 * - 右侧：主工作区 + 休息区
 */
export const DEFAULT_LAYOUT: OfficeLayout = {
  version: 1,
  cols: 21,
  rows: 22,
  layoutRevision: 1,
  tiles: [
    // Row 0-9: 虚空区域（上方）
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
    // Row 10: 顶部墙壁
    W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, V,
    // Row 11-13: 左侧房间 + 右侧工作区（带墙分隔）
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    // Row 14-17: 连通走廊区
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, F1, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    // Row 18: 有墙分隔
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F1, F1, F1, F1, F1, F1, F1, F1, W, V,
    // Row 19-20: 休息区
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F9, F9, F9, F9, F9, F9, F9, F9, W, V,
    W, F7, F7, F7, F7, F7, F7, F7, F7, F7, W, F9, F9, F9, F9, F9, F9, F9, F9, W, V,
    // Row 21: 底部虚空
    V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V,
  ],
  tileColors: [
    // Row 0-9: 虚空
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    // Row 10: 顶部墙壁
    WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, WALL_COLOR, null,
    // Row 11
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 12
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 13
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 14
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 15
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 16
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 17
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 18
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, RIGHT_WORK_COLOR, WALL_COLOR, null,
    // Row 19
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, WALL_COLOR, null,
    // Row 20
    WALL_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, LEFT_ROOM_COLOR, WALL_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, RIGHT_REST_COLOR, WALL_COLOR, null,
    // Row 21: 底部虚空
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
  ],
  furniture: [
    // === 左侧房间 - 装饰家具 ===
    // 注意：工作区的标准工位和四人坐席由 workstationGenerator 动态生成
    // 装饰
    { uid: 'f-bookshelf-1', type: 'DOUBLE_BOOKSHELF', col: 7, row: 9 },
    { uid: 'f-bookshelf-2', type: 'DOUBLE_BOOKSHELF', col: 2, row: 9 },
    { uid: 'f-plant-1', type: 'HANGING_PLANT', col: 9, row: 9 },
    { uid: 'f-plant-2', type: 'HANGING_PLANT', col: 1, row: 9 },
    { uid: 'f-clock-1', type: 'CLOCK', col: 5, row: 9 },
    { uid: 'f-table-2', type: 'SMALL_TABLE_SIDE', col: 1, row: 18 },
    { uid: 'f-coffee-1', type: 'COFFEE', col: 1, row: 19 },
    { uid: 'f-plant-3', type: 'PLANT_2', col: 1, row: 17 },
    { uid: 'f-bin-1', type: 'BIN', col: 2, row: 20 },

    // === 右侧房间 - 休息区 ===
    // 沙发围绕咖啡桌
    { uid: 'f-coffee-table', type: 'COFFEE_TABLE', col: 14, row: 14 },
    { uid: 'f-sofa-1', type: 'SOFA_SIDE', col: 13, row: 14 },
    { uid: 'f-sofa-2', type: 'SOFA_BACK', col: 14, row: 16 },
    { uid: 'f-sofa-3', type: 'SOFA_FRONT', col: 14, row: 13 },
    { uid: 'f-sofa-4', type: 'SOFA_SIDE:left', col: 16, row: 14 },
    // 咖啡桌上的咖啡
    { uid: 'f-coffee-2', type: 'COFFEE', col: 14, row: 15 },
    // 墙面装饰
    { uid: 'f-painting-1', type: 'SMALL_PAINTING', col: 12, row: 9 },
    { uid: 'f-painting-2', type: 'LARGE_PAINTING', col: 14, row: 9 },
    { uid: 'f-painting-3', type: 'SMALL_PAINTING_2', col: 17, row: 9 },
    // 角落装饰
    { uid: 'f-plant-4', type: 'PLANT', col: 18, row: 10 },
    { uid: 'f-plant-5', type: 'PLANT_2', col: 11, row: 10 },
    { uid: 'f-table-3', type: 'SMALL_TABLE_FRONT', col: 17, row: 19 },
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
