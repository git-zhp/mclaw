/**
 * Workstation Generator
 * 动态工位生成引擎 - 支持标准工位 + 四人坐席模式
 */

import type { PlacedFurniture } from '../office-types';
import { getCatalogEntry } from './furnitureCatalog';

/** 工位模板配置 */
export interface WorkstationTemplate {
  deskType: string;
  chairType: string;
  pcType: string;        // 电脑类型
  /** 桌+椅整体占用宽度 */
  totalWidth: number;
  /** 桌+椅整体占用高度（桌高 + 椅高） */
  totalHeight: number;
  /** 桌子高度 */
  deskHeight: number;
  /** 椅子相对桌子的 row 偏移 */
  chairRowOffset: number;
  /** 椅子相对桌子的 col 偏移（居中） */
  chairColOffset: number;
  /** 电脑相对桌子的 row 偏移（通常为 0，放在桌子上） */
  pcRowOffset: number;
  /** 电脑相对桌子的 col 偏移 */
  pcColOffset: number;
}

/** 标准工位：DESK_FRONT(3x2) + PC_FRONT_OFF(1x2) + WOODEN_CHAIR_BACK(1x2) */
export const STANDARD_WORKSTATION: WorkstationTemplate = {
  deskType: 'DESK_FRONT',
  chairType: 'WOODEN_CHAIR_BACK',
  pcType: 'PC_FRONT_OFF',
  totalWidth: 3,
  totalHeight: 3,    // desk(2) + chair(2) - 1 overlap
  deskHeight: 2,
  chairRowOffset: 1, // 椅子在桌子下方（紧贴桌子）
  chairColOffset: 1, // 居中（3格宽桌子的中间）
  pcRowOffset: 0,    // 电脑在桌子上（同一行）
  pcColOffset: 1,    // 电脑居中（3格宽桌子的中间）
};

/** 四人坐席配置：TABLE_FRONT(3x4) + 4把 WOODEN_CHAIR_SIDE */
export interface FourPersonSeating {
  tableType: string;         // 'TABLE_FRONT'
  leftChairType: string;     // 'WOODEN_CHAIR_SIDE' (面向右/朝桌子)
  rightChairType: string;    // 'WOODEN_CHAIR_SIDE:left' (面向左/朝桌子)
  totalWidth: number;        // 5 (1椅 + 3桌 + 1椅)
  totalHeight: number;       // 4 (桌高度)
  tableColOffset: number;    // 1 (桌子相对于坐席左上角的列偏移)
  tableRowOffset: number;    // 0
  /** 4个座位相对于坐席左上角的位置 */
  seats: Array<{
    chairType: string;
    colOffset: number;
    rowOffset: number;
  }>;
}

export const FOUR_PERSON_SEATING: FourPersonSeating = {
  tableType: 'TABLE_FRONT',
  leftChairType: 'WOODEN_CHAIR_SIDE',        // 面向右/朝桌子
  rightChairType: 'WOODEN_CHAIR_SIDE:left',  // 面向左/朝桌子
  totalWidth: 5,   // 1 + 3 + 1
  totalHeight: 4,  // 桌子高度
  tableColOffset: 1,
  tableRowOffset: 0,
  seats: [
    { chairType: 'WOODEN_CHAIR_SIDE', colOffset: 0, rowOffset: 0 },         // 左上椅，面向右
    { chairType: 'WOODEN_CHAIR_SIDE', colOffset: 0, rowOffset: 2 },         // 左下椅，面向右
    { chairType: 'WOODEN_CHAIR_SIDE:left', colOffset: 4, rowOffset: 0 },    // 右上椅，面向左
    { chairType: 'WOODEN_CHAIR_SIDE:left', colOffset: 4, rowOffset: 2 },    // 右下椅，面向左
  ],
};

/** 工作区边界（竖向布局 - 上方工作区） */
export const WORK_AREA = {
  minCol: 2,
  maxCol: 8,
  minRow: 5,
  maxRow: 15,  // 工作区从 Row 5 到 Row 15
};

/** 动态工位 UID 前缀 */
export const DYN_DESK_PREFIX = 'dyn-desk-';
export const DYN_CHAIR_PREFIX = 'dyn-chair-';
export const DYN_PC_PREFIX = 'dyn-pc-';
export const DYN_TABLE_PREFIX = 'dyn-table-';
export const DYN_SEAT_PREFIX = 'dyn-seat-';

/** 顶部标准工位数量 */
const TOP_WORKSTATION_COUNT = 2;
const DEFAULT_FOUR_PERSON_SEATING_COUNT = 2;

/**
 * 根据需求数量生成动态工位家具
 * 布局策略：
 * 1. 顶部放置2个标准工位（desk+PC+chair），容纳2个agent
 * 2. 下方默认放置2套四人坐席，每套容纳4个agent，不足时继续追加
 * 
 * @param count 需要的工位数量
 * @param staticFurniture 已有的静态家具（用于碰撞检测）
 * @returns 生成的家具列表
 */
export function generateWorkstations(
  count: number,
  staticFurniture: PlacedFurniture[],
): PlacedFurniture[] {
  const requestedCount = Math.max(0, count);
  const minDefaultSeats = TOP_WORKSTATION_COUNT + (DEFAULT_FOUR_PERSON_SEATING_COUNT * FOUR_PERSON_SEATING.seats.length);
  const targetSeatCount = Math.max(requestedCount, minDefaultSeats);

  // 计算静态家具占用的瓦片
  const occupied = computeOccupiedTiles(staticFurniture);
  const result: PlacedFurniture[] = [];
  let seatsCreated = 0;

  // === 第一阶段：顶部放置2个标准工位 ===
  const topResult = generateTopWorkstations(occupied);
  result.push(...topResult.furniture);
  seatsCreated += topResult.seatCount;
  
  // 标记顶部工位占用
  for (const item of topResult.furniture) {
    markOccupied(item, occupied);
  }

  // === 第二阶段：下方放置四人坐席 ===
  let seatingIndex = 0;
  // 四人坐席紧贴标准工位下方开始放置
  let seatingRow = WORK_AREA.minRow + STANDARD_WORKSTATION.totalHeight;
  
  while (seatsCreated < targetSeatCount) {
    // 检查是否还有空间放置四人坐席
    if (seatingRow + FOUR_PERSON_SEATING.totalHeight - 1 > WORK_AREA.maxRow) {
      console.warn(`[Office] No more space for four-person seatings, created ${seatsCreated}/${targetSeatCount} seats`);
      break;
    }
    
    // 四人坐席居中放置（往右移动1格）
    const baseCol = WORK_AREA.minCol + 1;
    
    // 生成四人坐席
    const seatingFurniture = generateOneSeating(seatingIndex, baseCol, seatingRow, occupied);
    result.push(...seatingFurniture);
    
    // 标记占用
    for (const item of seatingFurniture) {
      markOccupied(item, occupied);
    }
    
    seatsCreated += 4;
    seatingIndex++;
    seatingRow += FOUR_PERSON_SEATING.totalHeight;
  }

  console.log(`[Office] Generated ${seatsCreated} seats (${TOP_WORKSTATION_COUNT} standard + ${seatingIndex * 4} four-person) for ${requestedCount} agents`);
  return result;
}

/**
 * 生成顶部标准工位（2个）
 */
function generateTopWorkstations(occupied: Set<string>): { furniture: PlacedFurniture[]; seatCount: number } {
  const template = STANDARD_WORKSTATION;
  const furniture: PlacedFurniture[] = [];
  let seatCount = 0;
  
  // 两个工位的位置
  const positions = [
    { col: WORK_AREA.minCol, row: WORK_AREA.minRow },
    { col: WORK_AREA.minCol + template.totalWidth + 1, row: WORK_AREA.minRow },
  ];
  
  for (let i = 0; i < positions.length; i++) {
    const { col, row } = positions[i];
    
    if (!canPlaceStandard(col, row, template, occupied)) {
      continue;
    }
    
    // 放置桌子
    furniture.push({
      uid: `${DYN_DESK_PREFIX}${i}`,
      type: template.deskType,
      col,
      row,
    });
    
    // 放置电脑（在桌子上）
    furniture.push({
      uid: `${DYN_PC_PREFIX}${i}`,
      type: template.pcType,
      col: col + template.pcColOffset,
      row: row + template.pcRowOffset,
    });
    
    // 放置椅子
    furniture.push({
      uid: `${DYN_CHAIR_PREFIX}${i}`,
      type: template.chairType,
      col: col + template.chairColOffset,
      row: row + template.chairRowOffset,
    });
    
    seatCount++;
  }
  
  return { furniture, seatCount };
}

/**
 * 生成一套四人坐席
 */
function generateOneSeating(
  index: number,
  baseCol: number,
  baseRow: number,
  _occupied: Set<string>
): PlacedFurniture[] {
  const seating = FOUR_PERSON_SEATING;
  const result: PlacedFurniture[] = [];
  
  // 放置桌子
  const tableCol = baseCol + seating.tableColOffset;
  const tableRow = baseRow + seating.tableRowOffset;
  result.push({
    uid: `${DYN_TABLE_PREFIX}${index}`,
    type: seating.tableType,
    col: tableCol,
    row: tableRow,
  });
  
  // 放置4台电脑，每台对应一把椅子
  // TABLE_FRONT 是 3x4，PC_SIDE 是 1x2
  // 左侧椅子面向右，PC 用 PC_SIDE（屏幕面向右，朝向椅子）
  // 右侧椅子面向左，PC 用 PC_SIDE:left（屏幕面向左，朝向椅子）
  const pcPositions = [
    { col: tableCol, row: tableRow, type: 'PC_SIDE' },           // 左上椅对应
    { col: tableCol, row: tableRow + 2, type: 'PC_SIDE' },       // 左下椅对应
    { col: tableCol + 2, row: tableRow, type: 'PC_SIDE:left' },  // 右上椅对应
    { col: tableCol + 2, row: tableRow + 2, type: 'PC_SIDE:left' }, // 右下椅对应
  ];
  for (let p = 0; p < pcPositions.length; p++) {
    const pos = pcPositions[p];
    result.push({
      uid: `${DYN_PC_PREFIX}seating-${index}-${p}`,
      type: pos.type,
      col: pos.col,
      row: pos.row,
    });
  }
  
  // 放置4把椅子
  for (let s = 0; s < seating.seats.length; s++) {
    const seat = seating.seats[s];
    result.push({
      uid: `${DYN_SEAT_PREFIX}${index}-${s}`,
      type: seat.chairType,
      col: baseCol + seat.colOffset,
      row: baseRow + seat.rowOffset,
    });
  }
  
  return result;
}

/** 检查能否在 (col, row) 放置标准工位 */
function canPlaceStandard(
  col: number,
  row: number,
  template: WorkstationTemplate,
  occupied: Set<string>,
): boolean {
  // 检查桌子占用
  const deskEntry = getCatalogEntry(template.deskType);
  if (deskEntry) {
    for (let dr = 0; dr < deskEntry.footprintH; dr++) {
      for (let dc = 0; dc < deskEntry.footprintW; dc++) {
        if (occupied.has(`${col + dc},${row + dr}`)) return false;
      }
    }
  }
  
  // 检查椅子占用
  const chairEntry = getCatalogEntry(template.chairType);
  const chairCol = col + template.chairColOffset;
  const chairRow = row + template.chairRowOffset;
  if (chairEntry) {
    for (let dr = 0; dr < chairEntry.footprintH; dr++) {
      for (let dc = 0; dc < chairEntry.footprintW; dc++) {
        if (occupied.has(`${chairCol + dc},${chairRow + dr}`)) return false;
      }
    }
  }
  
  return true;
}

/** 计算家具列表占用的所有瓦片 */
function computeOccupiedTiles(furniture: PlacedFurniture[]): Set<string> {
  const tiles = new Set<string>();
  for (const item of furniture) {
    markOccupied(item, tiles);
  }
  return tiles;
}

/** 标记单个家具的占用瓦片 */
function markOccupied(item: PlacedFurniture, tiles: Set<string>): void {
  const entry = getCatalogEntry(item.type);
  if (!entry) return;
  for (let dr = 0; dr < entry.footprintH; dr++) {
    for (let dc = 0; dc < entry.footprintW; dc++) {
      tiles.add(`${item.col + dc},${item.row + dr}`);
    }
  }
}

/** 判断家具是否为动态生成的工位 */
export function isDynamicWorkstation(uid: string): boolean {
  return uid.startsWith(DYN_DESK_PREFIX)
    || uid.startsWith(DYN_CHAIR_PREFIX)
    || uid.startsWith(DYN_PC_PREFIX)
    || uid.startsWith(DYN_TABLE_PREFIX)
    || uid.startsWith(DYN_SEAT_PREFIX);
}

/** 判断是否为动态椅子（用于座位区域判断） */
export function isDynamicChair(uid: string): boolean {
  return uid.startsWith(DYN_CHAIR_PREFIX) || uid.startsWith(DYN_SEAT_PREFIX);
}

/** 判断是否为动态电脑 */
export function isDynamicPC(uid: string): boolean {
  return uid.startsWith(DYN_PC_PREFIX);
}
