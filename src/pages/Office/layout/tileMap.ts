/**
 * Tile Map & BFS Pathfinding
 * 瓦片地图管理和 BFS 四方向寻路算法
 */

import { TileType, OfficeLayout } from '../office-types';

/**
 * 检查瓦片类型是否可行走
 */
export function isTileWalkable(tile: TileType): boolean {
  return tile !== TileType.WALL && tile !== TileType.VOID;
}

/**
 * 检查指定位置是否可行走
 * @param col 列坐标
 * @param row 行坐标
 * @param tileMap 2D 瓦片网格
 * @param blockedTiles 被家具占据的瓦片 Set<"col,row">
 */
export function isWalkable(
  col: number,
  row: number,
  tileMap: TileType[][],
  blockedTiles: Set<string>
): boolean {
  const rows = tileMap.length;
  const cols = rows > 0 ? tileMap[0].length : 0;
  if (row < 0 || row >= rows || col < 0 || col >= cols) return false;
  const t = tileMap[row][col];
  if (t === TileType.WALL || t === TileType.VOID) return false;
  if (blockedTiles.has(`${col},${row}`)) return false;
  return true;
}

/**
 * 获取所有可行走瓦片位置
 * @param tileMap 2D 瓦片网格
 * @param blockedTiles 被家具占据的瓦片
 * @returns 可行走瓦片坐标数组
 */
export function getWalkableTiles(
  tileMap: TileType[][],
  blockedTiles: Set<string>
): Array<{ col: number; row: number }> {
  const rows = tileMap.length;
  const cols = rows > 0 ? tileMap[0].length : 0;
  const tiles: Array<{ col: number; row: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (isWalkable(c, r, tileMap, blockedTiles)) {
        tiles.push({ col: c, row: r });
      }
    }
  }
  return tiles;
}

/**
 * BFS 四方向寻路（不走对角线）
 * @param startCol 起始列
 * @param startRow 起始行
 * @param endCol 目标列
 * @param endRow 目标行
 * @param tileMap 2D 瓦片网格
 * @param blockedTiles 被家具占据的瓦片 Set<"col,row">
 * @param ownSeatTile 代理自己的座位瓦片（不视为阻塞）
 * @returns 路径数组（不含起点，含终点），空数组表示无法到达
 */
export function findPath(
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number,
  tileMap: TileType[][],
  blockedTiles: Set<string>,
  ownSeatTile?: string
): Array<{ col: number; row: number }> {
  // 起点和终点相同，返回空路径
  if (startCol === endCol && startRow === endRow) return [];

  const key = (c: number, r: number) => `${c},${r}`;
  const startKey = key(startCol, startRow);
  const endKey = key(endCol, endRow);

  // 创建临时的阻塞瓦片集合，排除自己的座位瓦片
  const effectiveBlocked = new Set(blockedTiles);
  if (ownSeatTile) {
    effectiveBlocked.delete(ownSeatTile);
  }

  // 终点必须可行走
  if (!isWalkable(endCol, endRow, tileMap, effectiveBlocked)) {
    return [];
  }

  const visited = new Set<string>();
  visited.add(startKey);

  const parent = new Map<string, string>();
  const queue: Array<{ col: number; row: number }> = [
    { col: startCol, row: startRow },
  ];

  // 四方向邻居（上下左右）
  const dirs = [
    { dc: 0, dr: -1 }, // 上
    { dc: 0, dr: 1 }, // 下
    { dc: -1, dr: 0 }, // 左
    { dc: 1, dr: 0 }, // 右
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currKey = key(curr.col, curr.row);

    // 找到终点，回溯路径
    if (currKey === endKey) {
      const path: Array<{ col: number; row: number }> = [];
      let k = endKey;
      while (k !== startKey) {
        const [c, r] = k.split(',').map(Number);
        path.unshift({ col: c, row: r });
        k = parent.get(k)!;
      }
      return path;
    }

    // 遍历四个方向
    for (const d of dirs) {
      const nc = curr.col + d.dc;
      const nr = curr.row + d.dr;
      const nk = key(nc, nr);

      if (visited.has(nk)) continue;
      if (!isWalkable(nc, nr, tileMap, effectiveBlocked)) continue;

      visited.add(nk);
      parent.set(nk, currKey);
      queue.push({ col: nc, row: nr });
    }
  }

  // 没有找到路径
  return [];
}

/**
 * 获取随机可行走瓦片（用于闲逛 AI）
 * @param tileMap 2D 瓦片网格
 * @param blockedTiles 被家具占据的瓦片
 * @param excludeCol 排除的列（当前位置）
 * @param excludeRow 排除的行（当前位置）
 * @returns 随机可行走瓦片坐标，null 表示没有可用瓦片
 */
export function getRandomWalkableTile(
  tileMap: TileType[][],
  blockedTiles: Set<string>,
  excludeCol?: number,
  excludeRow?: number
): { col: number; row: number } | null {
  const walkable = getWalkableTiles(tileMap, blockedTiles);

  // 过滤掉排除的位置
  const filtered =
    excludeCol !== undefined && excludeRow !== undefined
      ? walkable.filter((t) => t.col !== excludeCol || t.row !== excludeRow)
      : walkable;

  if (filtered.length === 0) return null;

  const idx = Math.floor(Math.random() * filtered.length);
  return filtered[idx];
}

/**
 * 从 OfficeLayout 构建 2D 瓦片地图
 * @param layout 办公室布局数据
 * @returns 2D 瓦片网格 [row][col]
 */
export function buildTileMap(layout: OfficeLayout): TileType[][] {
  const map: TileType[][] = [];
  for (let r = 0; r < layout.rows; r++) {
    const row: TileType[] = [];
    for (let c = 0; c < layout.cols; c++) {
      row.push(layout.tiles[r * layout.cols + c]);
    }
    map.push(row);
  }
  return map;
}

/**
 * 计算曼哈顿距离
 */
export function manhattanDistance(
  col1: number,
  row1: number,
  col2: number,
  row2: number
): number {
  return Math.abs(col1 - col2) + Math.abs(row1 - row2);
}

/**
 * 寻找最近的可行走瓦片（用于当目标不可达时寻找替代）
 */
export function findNearestWalkableTile(
  targetCol: number,
  targetRow: number,
  tileMap: TileType[][],
  blockedTiles: Set<string>
): { col: number; row: number } | null {
  const walkable = getWalkableTiles(tileMap, blockedTiles);
  if (walkable.length === 0) return null;

  let nearest = walkable[0];
  let minDist = manhattanDistance(
    targetCol,
    targetRow,
    nearest.col,
    nearest.row
  );

  for (const tile of walkable) {
    const dist = manhattanDistance(targetCol, targetRow, tile.col, tile.row);
    if (dist < minDist) {
      minDist = dist;
      nearest = tile;
    }
  }

  return nearest;
}
