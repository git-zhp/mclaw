/**
 * Character State Machine & Animation Control
 * 角色状态机和动画控制
 */

import { Character, CharacterState, Direction, TileType, Seat } from '../office-types';
import {
  TILE_SIZE,
  MOVE_SPEED,
  WALK_FRAMES,
  TYPE_FRAMES,
  READ_FRAMES,
  WALK_FRAME_DURATION,
  TYPE_FRAME_DURATION,
  WANDER_MIN_PAUSE,
  WANDER_MAX_PAUSE,
  WANDER_MIN_MOVES,
  WANDER_MAX_MOVES,
  WANDER_REST_MIN,
  WANDER_REST_MAX,
  getAnimationTypeForTool,
} from './constants';
import { findPath } from '../layout/tileMap';

// ── Helper Functions ─────────────────────────────────────────────────

/** Random number in range [min, max] */
function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Random integer in range [min, max] (inclusive) */
function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** Pixel center of a tile */
function tileCenter(col: number, row: number): { x: number; y: number } {
  return {
    x: col * TILE_SIZE + TILE_SIZE / 2,
    y: row * TILE_SIZE + TILE_SIZE / 2,
  };
}

/** Direction from one tile to an adjacent tile */
function directionBetween(
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number
): Direction {
  const dc = toCol - fromCol;
  const dr = toRow - fromRow;
  if (dc > 0) return Direction.RIGHT;
  if (dc < 0) return Direction.LEFT;
  if (dr > 0) return Direction.DOWN;
  return Direction.UP;
}

// ── Character Creation ───────────────────────────────────────────────

/**
 * 创建新角色
 */
export function createCharacter(
  id: string,
  name: string,
  palette: number,
  spawnCol: number,
  spawnRow: number,
  isSubagent = false,
  parentAgentId: string | null = null
): Character {
  const center = tileCenter(spawnCol, spawnRow);
  return {
    id,
    name,
    state: CharacterState.IDLE,
    dir: Direction.DOWN,
    x: center.x,
    y: center.y,
    tileCol: spawnCol,
    tileRow: spawnRow,
    path: [],
    moveProgress: 0,
    currentTool: null,
    currentAction: null,
    currentFilePath: null,
    palette,
    hueShift: 0,
    frame: 0,
    frameTimer: 0,
    wanderTimer: randomRange(WANDER_MIN_PAUSE, WANDER_MAX_PAUSE),
    wanderCount: 0,
    wanderLimit: randomInt(WANDER_MIN_MOVES, WANDER_MAX_MOVES),
    isActive: false,
    seatId: null,
    bubbleType: null,
    bubbleTimer: 0,
    bubbleText: '',
    bubbleSubText: null,
    seatTimer: 0,
    isSubagent,
    parentAgentId,
    matrixEffect: null,
    matrixEffectTimer: 0,
    matrixEffectSeeds: [],
    area: 'root',
  };
}

// ── Character Update (FSM) ───────────────────────────────────────────

/**
 * 每帧更新角色状态
 */
export function updateCharacter(
  ch: Character,
  dt: number,
  tileMap: TileType[][],
  blockedTiles: Set<string>,
  walkableTiles: Array<{ col: number; row: number }>,
  seats: Map<string, Seat>
): void {
  ch.frameTimer += dt;

  // 更新气泡计时器
  if (ch.bubbleType && ch.bubbleTimer > 0) {
    ch.bubbleTimer -= dt;
    if (ch.bubbleTimer <= 0) {
      ch.bubbleType = null;
      ch.bubbleText = '';
      ch.bubbleSubText = null;
      ch.bubbleTimer = 0;
    }
  }

  switch (ch.state) {
    case CharacterState.TYPE: {
      // 打字/阅读动画
      if (ch.frameTimer >= TYPE_FRAME_DURATION) {
        ch.frameTimer -= TYPE_FRAME_DURATION;
        ch.frame = (ch.frame + 1) % 2;
      }

      // 如果变为活跃，检查是否需要换到工作区座位
      if (ch.isActive) {
        const curSeat = ch.seatId ? seats.get(ch.seatId) : null;
        // 如果当前座位不是工作区，尝试换到工作区
        if (!curSeat || curSeat.area !== 'work') {
          // 查找最近的空闲工作区座位
          let workSeatId: string | null = null;
          let bestDist = Infinity;
          for (const [uid, seat] of seats) {
            if (seat.assigned || seat.area !== 'work') continue;
            const dist = Math.abs(seat.seatCol - ch.tileCol) + Math.abs(seat.seatRow - ch.tileRow);
            if (dist < bestDist) {
              bestDist = dist;
              workSeatId = uid;
            }
          }

          if (workSeatId) {
            const workSeat = seats.get(workSeatId)!;
            // 释放旧座位
            if (curSeat) curSeat.assigned = false;
            // 占用新工作区座位
            workSeat.assigned = true;
            ch.seatId = workSeatId;

            // 寻路到工作区座位
            const ownKey = `${workSeat.seatCol},${workSeat.seatRow}`;
            const path = findPath(ch.tileCol, ch.tileRow, workSeat.seatCol, workSeat.seatRow, tileMap, blockedTiles, ownKey);
            if (path.length > 0) {
              ch.path = path;
              ch.moveProgress = 0;
              ch.state = CharacterState.WALK;
              ch.frame = 0;
              ch.frameTimer = 0;
              console.log(`[Office] ${ch.id} walking to work seat ${workSeatId}`);
              break;
            }
          }
        }
        // 已在工作区或无法寻路，继续工作动画
        break;
      }

      // 如果不再活跃，等待 seatTimer 后尝试去休息区或闲逛
      if (!ch.isActive) {
        // 检查哨兵值：seatTimer === -1 表示刚转为不活跃，跳过等待
        // seatTimer > 0 表示正常休息倒计时
        if (ch.seatTimer > 0) {
          ch.seatTimer -= dt;
          break;
        }
        // seatTimer <= 0（包括 -1 哨兵），立即处理过渡
        ch.seatTimer = 0;

        // 如果当前在工作区座位，尝试走去休息区
        if (ch.seatId) {
          const currentSeat = seats.get(ch.seatId);
          if (currentSeat && currentSeat.area === 'work') {
            // 查找最近的空闲休息区座位
            let restSeatId: string | null = null;
            let bestDist = Infinity;
            for (const [uid, seat] of seats) {
              if (seat.assigned || seat.area !== 'rest') continue;
              const dist = Math.abs(seat.seatCol - ch.tileCol) + Math.abs(seat.seatRow - ch.tileRow);
              if (dist < bestDist) {
                bestDist = dist;
                restSeatId = uid;
              }
            }

            if (restSeatId) {
              const restSeat = seats.get(restSeatId)!;
              // 释放旧工作区座位
              currentSeat.assigned = false;
              // 占用新休息区座位
              restSeat.assigned = true;
              ch.seatId = restSeatId;

              // 寻路到休息区座位
              const ownKey = `${restSeat.seatCol},${restSeat.seatRow}`;
              const path = findPath(ch.tileCol, ch.tileRow, restSeat.seatCol, restSeat.seatRow, tileMap, blockedTiles, ownKey);
              if (path.length > 0) {
                ch.path = path;
                ch.moveProgress = 0;
                ch.state = CharacterState.WALK;
                ch.frame = 0;
                ch.frameTimer = 0;
                console.log(`[Office] ${ch.id} walking to rest area seat ${restSeatId}`);
                break;
              }
            }
          }
        }

        // 如果已经在休息区或无法寻路，进入闲逛
        ch.state = CharacterState.IDLE;
        ch.frame = 0;
        ch.frameTimer = 0;
        ch.wanderTimer = randomRange(WANDER_MIN_PAUSE, WANDER_MAX_PAUSE);
        ch.wanderCount = 0;
        ch.wanderLimit = randomInt(WANDER_MIN_MOVES, WANDER_MAX_MOVES);
      }
      break;
    }

    case CharacterState.IDLE: {
      // 闲置状态 - 静止姿势
      ch.frame = 0;
      if (ch.seatTimer < 0) ch.seatTimer = 0;

      // 如果变为活跃，检查是否需要换到工作区座位
      if (ch.isActive) {
        // 当前座位不是工作区 → 换到工作区座位
        const curSeat = ch.seatId ? seats.get(ch.seatId) : null;
        if (!curSeat || curSeat.area !== 'work') {
          // 查找最近的空闲工作区座位
          let workSeatId: string | null = null;
          let bestDist = Infinity;
          for (const [uid, seat] of seats) {
            if (seat.assigned || seat.area !== 'work') continue;
            const dist = Math.abs(seat.seatCol - ch.tileCol) + Math.abs(seat.seatRow - ch.tileRow);
            if (dist < bestDist) {
              bestDist = dist;
              workSeatId = uid;
            }
          }

          if (workSeatId) {
            const workSeat = seats.get(workSeatId)!;
            // 释放旧座位
            if (ch.seatId) {
              const old = seats.get(ch.seatId);
              if (old) old.assigned = false;
            }
            // 占用新工作区座位
            workSeat.assigned = true;
            ch.seatId = workSeatId;
            console.log(`[Office] ${ch.id} reassigned to work seat ${workSeatId}`);
          }
        }

        // 寻路到座位
        if (ch.seatId) {
          const seat = seats.get(ch.seatId)!;
          const ownSeatKey = `${seat.seatCol},${seat.seatRow}`;
          const path = findPath(
            ch.tileCol,
            ch.tileRow,
            seat.seatCol,
            seat.seatRow,
            tileMap,
            blockedTiles,
            ownSeatKey
          );
          if (path.length > 0) {
            ch.path = path;
            ch.moveProgress = 0;
            ch.state = CharacterState.WALK;
            ch.frame = 0;
            ch.frameTimer = 0;
          } else {
            // 已经在座位上或没有路径 - 坐下
            ch.state = CharacterState.TYPE;
            ch.dir = seat.facingDir;
            ch.frame = 0;
            ch.frameTimer = 0;
          }
        } else {
          // 没有座位 - 原地打字
          ch.state = CharacterState.TYPE;
          ch.frame = 0;
          ch.frameTimer = 0;
        }
        break;
      }

      // 倒计时闲逛计时器
      ch.wanderTimer -= dt;
      if (ch.wanderTimer <= 0) {
        // 检查是否闲逛够了 - 回座位休息
        if (ch.wanderCount >= ch.wanderLimit && ch.seatId) {
          const seat = seats.get(ch.seatId);
          if (seat) {
            const ownSeatKey = `${seat.seatCol},${seat.seatRow}`;
            const path = findPath(
              ch.tileCol,
              ch.tileRow,
              seat.seatCol,
              seat.seatRow,
              tileMap,
              blockedTiles,
              ownSeatKey
            );
            if (path.length > 0) {
              ch.path = path;
              ch.moveProgress = 0;
              ch.state = CharacterState.WALK;
              ch.frame = 0;
              ch.frameTimer = 0;
              break;
            }
          }
        }
        // 随机闲逛到可行走瓦片
        if (walkableTiles.length > 0) {
          const target = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
          const path = findPath(
            ch.tileCol,
            ch.tileRow,
            target.col,
            target.row,
            tileMap,
            blockedTiles
          );
          if (path.length > 0) {
            ch.path = path;
            ch.moveProgress = 0;
            ch.state = CharacterState.WALK;
            ch.frame = 0;
            ch.frameTimer = 0;
            ch.wanderCount++;
          }
        }
        ch.wanderTimer = randomRange(WANDER_MIN_PAUSE, WANDER_MAX_PAUSE);
      }
      break;
    }

    case CharacterState.WALK: {
      // 行走动画
      if (ch.frameTimer >= WALK_FRAME_DURATION) {
        ch.frameTimer -= WALK_FRAME_DURATION;
        ch.frame = (ch.frame + 1) % WALK_FRAMES.length;
      }

      if (ch.path.length === 0) {
        // 路径完成 - 吸附到瓦片中心
        const center = tileCenter(ch.tileCol, ch.tileRow);
        ch.x = center.x;
        ch.y = center.y;

        if (ch.isActive) {
          if (!ch.seatId) {
            ch.state = CharacterState.TYPE;
          } else {
            const seat = seats.get(ch.seatId);
            if (seat && ch.tileCol === seat.seatCol && ch.tileRow === seat.seatRow) {
              ch.state = CharacterState.TYPE;
              ch.dir = seat.facingDir;
            } else {
              ch.state = CharacterState.IDLE;
            }
          }
        } else {
          // 检查是否到达座位 - 休息后再闲逛
          if (ch.seatId) {
            const seat = seats.get(ch.seatId);
            if (seat && ch.tileCol === seat.seatCol && ch.tileRow === seat.seatRow) {
              ch.state = CharacterState.TYPE;
              ch.dir = seat.facingDir;
              if (ch.seatTimer < 0) {
                ch.seatTimer = 0;
              } else {
                ch.seatTimer = randomRange(WANDER_REST_MIN, WANDER_REST_MAX);
              }
              ch.wanderCount = 0;
              ch.wanderLimit = randomInt(WANDER_MIN_MOVES, WANDER_MAX_MOVES);
              ch.frame = 0;
              ch.frameTimer = 0;
              break;
            }
          }
          ch.state = CharacterState.IDLE;
          ch.wanderTimer = randomRange(WANDER_MIN_PAUSE, WANDER_MAX_PAUSE);
        }
        ch.frame = 0;
        ch.frameTimer = 0;
        break;
      }

      // 向下一个瓦片移动
      const nextTile = ch.path[0];
      ch.dir = directionBetween(ch.tileCol, ch.tileRow, nextTile.col, nextTile.row);

      ch.moveProgress += (MOVE_SPEED / TILE_SIZE) * dt;

      const fromCenter = tileCenter(ch.tileCol, ch.tileRow);
      const toCenter = tileCenter(nextTile.col, nextTile.row);
      const t = Math.min(ch.moveProgress, 1);
      ch.x = fromCenter.x + (toCenter.x - fromCenter.x) * t;
      ch.y = fromCenter.y + (toCenter.y - fromCenter.y) * t;

      if (ch.moveProgress >= 1) {
        // 到达下一个瓦片
        ch.tileCol = nextTile.col;
        ch.tileRow = nextTile.row;
        ch.x = toCenter.x;
        ch.y = toCenter.y;
        ch.path.shift();
        ch.moveProgress = 0;
      }

      // 如果在闲逛时变为活跃，重新寻路到座位
      if (ch.isActive && ch.seatId) {
        const seat = seats.get(ch.seatId);
        if (seat) {
          const lastStep = ch.path[ch.path.length - 1];
          if (!lastStep || lastStep.col !== seat.seatCol || lastStep.row !== seat.seatRow) {
            const ownSeatKey = `${seat.seatCol},${seat.seatRow}`;
            const newPath = findPath(
              ch.tileCol,
              ch.tileRow,
              seat.seatCol,
              seat.seatRow,
              tileMap,
              blockedTiles,
              ownSeatKey
            );
            if (newPath.length > 0) {
              ch.path = newPath;
              ch.moveProgress = 0;
            }
          }
        }
      }
      break;
    }
  }
}

// ── Sprite Frame ─────────────────────────────────────────────────────

/**
 * 获取当前应显示的精灵帧信息
 */
export function getCharacterSpriteFrame(ch: Character): {
  frameIndex: number;
  dirRow: number;
  flip: boolean;
} {
  let frameIndex = 0;
  let dirRow = 0;
  let flip = false;

  // 方向行映射
  switch (ch.dir) {
    case Direction.DOWN:
      dirRow = 0;
      break;
    case Direction.UP:
      dirRow = 1;
      break;
    case Direction.RIGHT:
      dirRow = 2;
      break;
    case Direction.LEFT:
      dirRow = 2;
      flip = true;
      break;
  }

  // 动画帧
  switch (ch.state) {
    case CharacterState.TYPE: {
      const animType = getAnimationTypeForTool(ch.currentTool);
      if (animType === 'reading') {
        frameIndex = READ_FRAMES[ch.frame % READ_FRAMES.length];
      } else {
        frameIndex = TYPE_FRAMES[ch.frame % TYPE_FRAMES.length];
      }
      break;
    }
    case CharacterState.WALK:
      frameIndex = WALK_FRAMES[ch.frame % WALK_FRAMES.length];
      break;
    case CharacterState.IDLE:
      frameIndex = WALK_FRAMES[1]; // 静止姿势
      break;
  }

  return { frameIndex, dirRow, flip };
}

// ── Character Control ────────────────────────────────────────────────

/**
 * 让角色开始工作
 */
export function startWorking(ch: Character, toolName: string, seats: Map<string, Seat>): void {
  ch.isActive = true;
  ch.currentTool = toolName;

  // 如果有座位且已经在座位上，直接开始工作
  if (ch.seatId) {
    const seat = seats.get(ch.seatId);
    if (seat && ch.tileCol === seat.seatCol && ch.tileRow === seat.seatRow) {
      ch.state = CharacterState.TYPE;
      ch.dir = seat.facingDir;
      ch.frame = 0;
      ch.frameTimer = 0;
      return;
    }
  }

  // 否则会在下一帧的 updateCharacter 中处理寻路
}

/**
 * 让角色停止工作
 */
export function stopWorking(ch: Character): void {
  ch.isActive = false;
  ch.currentTool = null;
  ch.currentAction = null;
  ch.currentFilePath = null;
  // seatTimer = -1 是信号，表示刚结束任务，跳过下次座位休息
  ch.seatTimer = -1;
  ch.path = [];
  ch.moveProgress = 0;
}

/**
 * 分配座位给角色
 */
export function assignSeat(
  ch: Character,
  seatId: string,
  seats: Map<string, Seat>
): void {
  // 取消旧座位分配
  if (ch.seatId) {
    const oldSeat = seats.get(ch.seatId);
    if (oldSeat) {
      oldSeat.assigned = false;
    }
  }

  // 分配新座位
  const seat = seats.get(seatId);
  if (seat && !seat.assigned) {
    seat.assigned = true;
    ch.seatId = seatId;
  }
}

/**
 * 设置角色的色相偏移
 */
export function setCharacterHueShift(ch: Character, hueShift: number): void {
  ch.hueShift = hueShift;
}

/**
 * 移动角色到指定瓦片
 */
export function moveCharacterToTile(ch: Character, col: number, row: number): void {
  const center = tileCenter(col, row);
  ch.tileCol = col;
  ch.tileRow = row;
  ch.x = center.x;
  ch.y = center.y;
  ch.path = [];
  ch.moveProgress = 0;
}
