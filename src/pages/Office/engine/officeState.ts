/**
 * Office Game State Management
 * 游戏世界状态管理类
 */

import {
  Character,
  OfficeLayout,
  TileType,
  Seat,
  FurnitureInstance,
  CharacterState,
} from '../office-types';
import { serializeLayout } from '../layout/layoutSerializer';
import { getDefaultLayout } from '../layout/defaultLayout';
import { findPath, isWalkable } from '../layout/tileMap';
import {
  generateWorkstations,
  isDynamicWorkstation,
} from '../layout/workstationGenerator';
import { computeWallBitmask } from '../sprites';
import {
  TILE_SIZE,
  CHARACTER_Z_SORT_OFFSET,
  CHARACTER_SITTING_OFFSET_PX,
  CHARACTER_HIT_HALF_WIDTH,
  CHARACTER_HIT_HEIGHT,
  CAMERA_LERP,
  CAMERA_SNAP_THRESHOLD,
  PALETTE_COUNT,
  HUE_SHIFT_MIN_DEG,
  HUE_SHIFT_RANGE_DEG,
  INACTIVE_SEAT_TIMER_MIN_SEC,
  INACTIVE_SEAT_TIMER_RANGE_SEC,
  WANDER_REST_MIN,
  WANDER_REST_MAX,
  BUBBLE_TASK_DURATION_SEC,
  BUBBLE_COMPLETE_DURATION_SEC,
} from './constants';
import {
  createCharacter,
  assignSeat,
  moveCharacterToTile,
} from './characters';
import { initMatrixEffect } from './matrixEffect';

// ── Z-Sorted Entity Type ─────────────────────────────────────────────

export interface ZSortedEntity {
  type: 'furniture' | 'character';
  entity: FurnitureInstance | Character;
  zY: number;
}

// ── Office Game State Class ──────────────────────────────────────────

export class OfficeGameState {
  // 布局数据
  layout: OfficeLayout;
  tileMap: TileType[][];
  furniture: FurnitureInstance[];
  seats: Map<string, Seat>;
  blockedTiles: Set<string>;
  walkableTiles: Array<{ col: number; row: number }>;

  // 家具图片缓存（用于序列化）
  private furnitureImages: Map<string, HTMLImageElement> = new Map();

  // 墙壁 bitmask 缓存（布局加载后静态不变）
  wallBitmaskCache: Map<string, number> = new Map();

  // 角色
  characters: Map<string, Character> = new Map();

  // UI 状态
  selectedAgentId: string | null = null;
  hoveredAgentId: string | null = null;
  cameraFollowId: string | null = null;

  // 相机
  cameraX = 0;
  cameraY = 0;
  targetCameraX = 0;
  targetCameraY = 0;
  zoom = 2;

  constructor() {
    this.layout = getDefaultLayout();
    this.tileMap = [];
    this.furniture = [];
    this.seats = new Map();
    this.blockedTiles = new Set();
    this.walkableTiles = [];
  }

  /**
   * 初始化/重新加载布局
   */
  loadLayout(layout?: OfficeLayout, furnitureImages?: Map<string, HTMLImageElement>): void {
    this.layout = layout || getDefaultLayout();

    if (furnitureImages) {
      this.furnitureImages = furnitureImages;
    }

    // 序列化布局
    const serialized = serializeLayout(this.layout, this.furnitureImages);
    this.tileMap = serialized.tileMap;
    this.furniture = serialized.furniture;
    this.seats = serialized.seats;
    this.blockedTiles = serialized.blockedTiles;
    this.walkableTiles = serialized.walkableTiles;

    // 重建墙壁 bitmask 缓存
    this.rebuildWallBitmaskCache();

    // 调试日志：显示座位信息
    console.log(`[Office] Layout loaded: ${this.seats.size} seats available`);
    for (const [uid, seat] of this.seats) {
      console.log(`[Office]   Seat ${uid}: (${seat.seatCol}, ${seat.seatRow}) facing ${seat.facingDir}`);
    }

    // 重新分配现有角色的座位
    this.reassignCharacterSeats();
  }

  /**
   * 设置家具图片（用于延迟加载）
   */
  setFurnitureImages(images: Map<string, HTMLImageElement>): void {
    this.furnitureImages = images;
    // 重新序列化以更新家具实例
    if (this.layout) {
      const serialized = serializeLayout(this.layout, this.furnitureImages);
      this.furniture = serialized.furniture;
    }
  }

  /**
   * 重建墙壁 bitmask 缓存
   * 布局加载后 tileMap 不变，bitmask 是静态的，可以缓存
   */
  private rebuildWallBitmaskCache(): void {
    this.wallBitmaskCache.clear();
    const rows = this.tileMap.length;
    const cols = rows > 0 ? (this.tileMap[0]?.length ?? 0) : 0;
    
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (this.tileMap[r][c] === TileType.WALL) {
          // 计算 4-bit bitmask
          const north = r > 0 && this.tileMap[r - 1][c] === TileType.WALL;
          const east = c < cols - 1 && this.tileMap[r][c + 1] === TileType.WALL;
          const south = r < rows - 1 && this.tileMap[r + 1][c] === TileType.WALL;
          const west = c > 0 && this.tileMap[r][c - 1] === TileType.WALL;
          
          const bitmask = computeWallBitmask({ north, east, south, west });
          this.wallBitmaskCache.set(`${c},${r}`, bitmask);
        }
      }
    }
    
    console.log(`[Office] Wall bitmask cache built: ${this.wallBitmaskCache.size} wall tiles`);
  }

  /**
   * 重新分配角色座位
   */
  private reassignCharacterSeats(): void {
    // 重置所有座位分配状态
    for (const seat of this.seats.values()) {
      seat.assigned = false;
    }

    // 第一遍：尝试保持角色原有座位
    for (const ch of this.characters.values()) {
      if (ch.seatId && this.seats.has(ch.seatId)) {
        const seat = this.seats.get(ch.seatId)!;
        if (!seat.assigned) {
          seat.assigned = true;
          // 吸附角色到座位位置
          moveCharacterToTile(ch, seat.seatCol, seat.seatRow);
          ch.dir = seat.facingDir;
          // 设置坐姿状态（播放打字动画）
          ch.state = CharacterState.TYPE;
          ch.frame = 0;
          ch.frameTimer = 0;
          // 设置座位计时器，让角色在座位上保持一段时间
          ch.seatTimer = WANDER_REST_MIN + Math.random() * (WANDER_REST_MAX - WANDER_REST_MIN);
          continue;
        }
      }
      ch.seatId = null;
    }

    // 第二遍：为无座位角色分配新座位
    for (const ch of this.characters.values()) {
      if (ch.seatId) continue;
      const seatId = this.findFreeSeat();
      if (seatId) {
        const seat = this.seats.get(seatId)!;
        seat.assigned = true;
        ch.seatId = seatId;
        moveCharacterToTile(ch, seat.seatCol, seat.seatRow);
        ch.dir = seat.facingDir;
        // 设置坐姿状态（播放打字动画）
        ch.state = CharacterState.TYPE;
        ch.frame = 0;
        ch.frameTimer = 0;
        // 设置座位计时器，让角色在座位上保持一段时间
        ch.seatTimer = WANDER_REST_MIN + Math.random() * (WANDER_REST_MAX - WANDER_REST_MIN);
      }
    }
  }

  /**
   * 查找空闲座位
   */
  private findFreeSeat(): string | null {
    const freeSeats: string[] = [];
    for (const [uid, seat] of this.seats) {
      if (!seat.assigned) freeSeats.push(uid);
    }
    console.log(`[Office] findFreeSeat: ${freeSeats.length}/${this.seats.size} seats available`);
    if (freeSeats.length > 0) {
      return freeSeats[0];
    }
    return null;
  }

  /**
   * 确保有足够的工位给所有 agent
   * 在 addCharacter 之前调用
   */
  ensureWorkstations(requiredCount: number): void {
    // 统计当前工作区座位数
    const currentWorkSeats = Array.from(this.seats.values())
      .filter(s => s.area === 'work').length;
    
    if (currentWorkSeats >= requiredCount) {
      console.log(`[Office] Workstations sufficient: ${currentWorkSeats} >= ${requiredCount}`);
      return; // 已经够了
    }
    
    console.log(`[Office] Need more workstations: ${currentWorkSeats} < ${requiredCount}`);
    
    // 获取静态家具（非动态的）
    const staticFurniture = this.layout.furniture.filter(
      f => !isDynamicWorkstation(f.uid)
    );
    
    // 生成新的动态工位
    const dynamicFurniture = generateWorkstations(requiredCount, staticFurniture);
    
    // 合并家具列表
    const newFurniture = [...staticFurniture, ...dynamicFurniture];
    
    // 更新布局
    const updatedLayout = { ...this.layout, furniture: newFurniture };
    
    // 重新加载布局（这会重新计算座位、阻塞瓦片等）
    this.loadLayout(updatedLayout, this.furnitureImages);
    
    console.log(`[Office] Workstations updated: ${currentWorkSeats} → ${requiredCount} work seats needed`);
  }

  /**
   * 查找指定区域的空闲座位
   */
  findFreeSeatByArea(area: 'work' | 'rest'): string | null {
    for (const [uid, seat] of this.seats) {
      if (!seat.assigned && seat.area === area) {
        return uid;
      }
    }
    return null;
  }

  /**
   * 查找距离角色最近的指定区域空闲座位
   */
  findNearestFreeSeatByArea(charId: string, area: 'work' | 'rest'): string | null {
    const ch = this.characters.get(charId);
    if (!ch) return null;

    let bestId: string | null = null;
    let bestDist = Infinity;

    for (const [uid, seat] of this.seats) {
      if (seat.assigned || seat.area !== area) continue;
      const dist = Math.abs(seat.seatCol - ch.tileCol) + Math.abs(seat.seatRow - ch.tileRow);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = uid;
      }
    }
    return bestId;
  }

  /**
   * 重新分配角色到新座位（释放旧座位，占用新座位）
   */
  reassignSeatTo(charId: string, newSeatId: string): void {
    const ch = this.characters.get(charId);
    if (!ch) return;

    // 释放旧座位
    if (ch.seatId) {
      const oldSeat = this.seats.get(ch.seatId);
      if (oldSeat) oldSeat.assigned = false;
    }

    // 占用新座位
    const newSeat = this.seats.get(newSeatId);
    if (newSeat) {
      newSeat.assigned = true;
      ch.seatId = newSeatId;
      console.log(`[Office] Reassigned ${charId} to seat ${newSeatId} (${newSeat.area}) at (${newSeat.seatCol}, ${newSeat.seatRow})`);
    }
  }

  /**
   * 为新代理选择多样化调色板
   */
  private pickDiversePalette(): { palette: number; hueShift: number } {
    const counts = new Array(PALETTE_COUNT).fill(0) as number[];
    for (const ch of this.characters.values()) {
      if (ch.isSubagent) continue;
      counts[ch.palette]++;
    }
    const minCount = Math.min(...counts);
    const available: number[] = [];
    for (let i = 0; i < PALETTE_COUNT; i++) {
      if (counts[i] === minCount) available.push(i);
    }
    const palette = available[Math.floor(Math.random() * available.length)];
    let hueShift = 0;
    if (minCount > 0) {
      hueShift = HUE_SHIFT_MIN_DEG + Math.floor(Math.random() * HUE_SHIFT_RANGE_DEG);
    }
    return { palette, hueShift };
  }

  /**
   * 添加角色
   */
  addCharacter(
    id: string,
    name: string,
    isSubagent = false,
    parentAgentId: string | null = null
  ): Character {
    if (this.characters.has(id)) {
      console.log(`[Office] Character ${id} already exists`);
      return this.characters.get(id)!;
    }

    // 确保有足够工位
    this.ensureWorkstations(this.characters.size + 1);

    const { palette, hueShift } = this.pickDiversePalette();

    // 新角色默认去休息区（Agent 通常初始为非活跃）
    const preferredArea: 'work' | 'rest' = 'rest';
    let seatId = this.findFreeSeatByArea(preferredArea);
    if (!seatId) {
      // 休息区没坐位，尝试工作区
      seatId = this.findFreeSeatByArea(preferredArea === 'rest' ? 'work' : 'rest');
    }
    if (!seatId) {
      // 仍然没有，fallback 到任意座位
      seatId = this.findFreeSeat();
    }

    let spawnCol = 1;
    let spawnRow = 1;

    if (seatId) {
      const seat = this.seats.get(seatId)!;
      seat.assigned = true;
      spawnCol = seat.seatCol;
      spawnRow = seat.seatRow;
      console.log(`[Office] Assigning seat ${seatId} (${seat.area}) at (${spawnCol}, ${spawnRow}) to character ${id}`);
    } else if (this.walkableTiles.length > 0) {
      const spawn = this.walkableTiles[Math.floor(Math.random() * this.walkableTiles.length)];
      spawnCol = spawn.col;
      spawnRow = spawn.row;
      console.log(`[Office] No free seat, spawning ${id} at walkable tile (${spawnCol}, ${spawnRow})`);
    } else {
      console.log(`[Office] WARNING: No seats and no walkable tiles for ${id}, spawning at (${spawnCol}, ${spawnRow})`);
    }

    const ch = createCharacter(id, name, palette, spawnCol, spawnRow, isSubagent, parentAgentId);
    ch.hueShift = hueShift;
    ch.seatId = seatId;

    if (seatId) {
      const seat = this.seats.get(seatId)!;
      ch.dir = seat.facingDir;
      // 设置坐姿状态（播放打字动画）
      ch.state = CharacterState.TYPE;
      ch.frame = 0;
      ch.frameTimer = 0;
      // 设置座位计时器，让角色在座位上保持一段时间
      ch.seatTimer = WANDER_REST_MIN + Math.random() * (WANDER_REST_MAX - WANDER_REST_MIN);
    }

    // 启动 spawn 特效
    initMatrixEffect(ch, 'spawn');

    this.characters.set(id, ch);
    console.log(`[Office] Character ${id} created at (${spawnCol}, ${spawnRow}), total characters: ${this.characters.size}`);
    return ch;
  }

  /**
   * 移除角色
   */
  removeCharacter(id: string): void {
    const ch = this.characters.get(id);
    if (!ch) return;

    if (ch.matrixEffect === 'despawn') return; // 已经在消失中

    // 释放座位
    if (ch.seatId) {
      const seat = this.seats.get(ch.seatId);
      if (seat) seat.assigned = false;
    }

    // 清除选中状态
    if (this.selectedAgentId === id) this.selectedAgentId = null;
    if (this.cameraFollowId === id) this.cameraFollowId = null;

    // 启动 despawn 特效
    initMatrixEffect(ch, 'despawn');
    ch.bubbleType = null;
  }

  /**
   * 获取角色
   */
  getCharacter(id: string): Character | undefined {
    return this.characters.get(id);
  }

  /**
   * 选择代理
   */
  selectAgent(id: string | null): void {
    this.selectedAgentId = id;
  }

  /**
   * 悬停代理
   */
  hoverAgent(id: string | null): void {
    this.hoveredAgentId = id;
  }

  /**
   * 设置缩放
   */
  setZoom(zoom: number): void {
    this.zoom = Math.max(1, Math.min(10, zoom));
  }

  /**
   * 设置相机跟随目标
   */
  setCameraFollow(id: string | null): void {
    this.cameraFollowId = id;
  }

  /**
   * 更新相机（平滑插值）
   */
  updateCamera(viewportWidth: number, viewportHeight: number, _dt: number): void {
    // 如果跟随某个代理，计算目标位置使代理居中
    if (this.cameraFollowId) {
      const ch = this.characters.get(this.cameraFollowId);
      if (ch) {
        this.targetCameraX = ch.x * this.zoom - viewportWidth / 2;
        this.targetCameraY = ch.y * this.zoom - viewportHeight / 2;
      }
    }

    // 平滑插值
    const dx = this.targetCameraX - this.cameraX;
    const dy = this.targetCameraY - this.cameraY;

    if (Math.abs(dx) < CAMERA_SNAP_THRESHOLD && Math.abs(dy) < CAMERA_SNAP_THRESHOLD) {
      this.cameraX = this.targetCameraX;
      this.cameraY = this.targetCameraY;
    } else {
      this.cameraX += dx * CAMERA_LERP;
      this.cameraY += dy * CAMERA_LERP;
    }
  }

  /**
   * 在像素坐标处查找角色（用于点击/悬停检测）
   */
  hitTestCharacter(worldX: number, worldY: number): string | null {
    // 按 Y 坐标排序（从下到上），这样前面的角色先被检测到
    const chars = Array.from(this.characters.values()).sort((a, b) => b.y - a.y);

    for (const ch of chars) {
      // 跳过正在消失的角色
      if (ch.matrixEffect === 'despawn') continue;

      // 角色精灵锚点在底部中心
      // 应用坐姿偏移
      const sittingOffset = ch.state === CharacterState.TYPE ? CHARACTER_SITTING_OFFSET_PX : 0;
      const anchorY = ch.y + sittingOffset;

      const left = ch.x - CHARACTER_HIT_HALF_WIDTH;
      const right = ch.x + CHARACTER_HIT_HALF_WIDTH;
      const top = anchorY - CHARACTER_HIT_HEIGHT;
      const bottom = anchorY;

      if (worldX >= left && worldX <= right && worldY >= top && worldY <= bottom) {
        return ch.id;
      }
    }

    return null;
  }

  /**
   * 分配座位（找到最近未占用座位）
   */
  assignAvailableSeat(characterId: string): string | null {
    const ch = this.characters.get(characterId);
    if (!ch) return null;

    // 找到最近的空闲座位
    let bestSeatId: string | null = null;
    let bestDist = Infinity;

    for (const [uid, seat] of this.seats) {
      if (seat.assigned) continue;

      const dist =
        Math.abs(seat.seatCol - ch.tileCol) + Math.abs(seat.seatRow - ch.tileRow);
      if (dist < bestDist) {
        bestDist = dist;
        bestSeatId = uid;
      }
    }

    if (bestSeatId) {
      assignSeat(ch, bestSeatId, this.seats);
      return bestSeatId;
    }

    return null;
  }

  /**
   * 重新分配座位
   */
  reassignSeat(agentId: string, seatId: string): void {
    const ch = this.characters.get(agentId);
    if (!ch) return;

    // 取消旧座位
    if (ch.seatId) {
      const oldSeat = this.seats.get(ch.seatId);
      if (oldSeat) oldSeat.assigned = false;
    }

    // 分配新座位
    const seat = this.seats.get(seatId);
    if (!seat || seat.assigned) return;

    seat.assigned = true;
    ch.seatId = seatId;

    // 寻路到新座位
    const ownSeatKey = `${seat.seatCol},${seat.seatRow}`;
    const path = findPath(
      ch.tileCol,
      ch.tileRow,
      seat.seatCol,
      seat.seatRow,
      this.tileMap,
      this.blockedTiles,
      ownSeatKey
    );

    if (path.length > 0) {
      ch.path = path;
      ch.moveProgress = 0;
      ch.state = CharacterState.WALK;
      ch.frame = 0;
      ch.frameTimer = 0;
    } else {
      // 已在座位上或无路径
      ch.state = CharacterState.TYPE;
      ch.dir = seat.facingDir;
      ch.frame = 0;
      ch.frameTimer = 0;
      if (!ch.isActive) {
        ch.seatTimer =
          INACTIVE_SEAT_TIMER_MIN_SEC + Math.random() * INACTIVE_SEAT_TIMER_RANGE_SEC;
      }
    }
  }

  /**
   * 设置代理活跃状态
   */
  setAgentActive(id: string, active: boolean): void {
    const ch = this.characters.get(id);
    if (ch) {
      ch.isActive = active;
      if (!active) {
        ch.seatTimer = -1; // 信号：刚结束任务
        ch.path = [];
        ch.moveProgress = 0;
      }
    }
  }

  /**
   * 设置代理工具
   */
  setAgentTool(id: string, tool: string | null): void {
    const ch = this.characters.get(id);
    if (ch) {
      ch.currentTool = tool;
    }
  }

  /**
   * 显示气泡（像素风格对话气泡）
   * @param charId 角色 ID
   * @param type 气泡类型: 'task' | 'complete'
   * @param text 主文字（工具图标 + 操作名）
   * @param subText 子文字（文件名等）
   * @param duration 持续时间（秒）
   */
  showBubble(
    charId: string,
    type: 'task' | 'complete',
    text: string,
    subText?: string,
    duration?: number
  ): void {
    const ch = this.characters.get(charId);
    if (!ch) return;
    ch.bubbleType = type;
    ch.bubbleText = text;
    ch.bubbleSubText = subText ?? null;
    ch.bubbleTimer = duration ?? (type === 'task' ? BUBBLE_TASK_DURATION_SEC : BUBBLE_COMPLETE_DURATION_SEC);
  }

  /**
   * 快速淡出气泡
   */
  dismissBubble(charId: string): void {
    const ch = this.characters.get(charId);
    if (!ch || !ch.bubbleType) return;
    ch.bubbleTimer = Math.min(ch.bubbleTimer, 0.5); // 快速淡出
  }

  /**
   * 清除气泡（立即）
   */
  clearBubble(charId: string): void {
    const ch = this.characters.get(charId);
    if (!ch) return;
    ch.bubbleType = null;
    ch.bubbleText = '';
    ch.bubbleSubText = null;
    ch.bubbleTimer = 0;
  }

  /**
   * 获取所有角色的 Z 排序列表
   */
  getZSortedEntities(): ZSortedEntity[] {
    const entities: ZSortedEntity[] = [];

    // 添加家具
    for (const f of this.furniture) {
      entities.push({
        type: 'furniture',
        entity: f,
        zY: f.zY,
      });
    }

    // 添加角色
    for (const ch of this.characters.values()) {
      // 角色的 Z 值 = 底部 Y + 半个瓦片 + 微调
      const charZY = ch.y + TILE_SIZE / 2 + CHARACTER_Z_SORT_OFFSET;
      entities.push({
        type: 'character',
        entity: ch,
        zY: charZY,
      });
    }

    // 按 zY 排序（小的在前，大的在后/上面）
    entities.sort((a, b) => a.zY - b.zY);

    return entities;
  }

  /**
   * 获取所有角色
   */
  getCharacters(): Character[] {
    return Array.from(this.characters.values());
  }

  /**
   * 获取在指定瓦片的座位 ID
   */
  getSeatAtTile(col: number, row: number): string | null {
    for (const [uid, seat] of this.seats) {
      if (seat.seatCol === col && seat.seatRow === row) return uid;
    }
    return null;
  }

  /**
   * 让角色走到指定瓦片
   */
  walkToTile(agentId: string, col: number, row: number): boolean {
    const ch = this.characters.get(agentId);
    if (!ch || ch.isSubagent) return false;

    // 检查目标是否可行走
    if (!isWalkable(col, row, this.tileMap, this.blockedTiles)) {
      // 也允许走到自己的座位瓦片
      if (ch.seatId) {
        const seat = this.seats.get(ch.seatId);
        if (!seat || seat.seatCol !== col || seat.seatRow !== row) {
          return false;
        }
      } else {
        return false;
      }
    }

    const ownSeatKey = ch.seatId
      ? `${this.seats.get(ch.seatId)!.seatCol},${this.seats.get(ch.seatId)!.seatRow}`
      : undefined;

    const path = findPath(ch.tileCol, ch.tileRow, col, row, this.tileMap, this.blockedTiles, ownSeatKey);
    if (path.length === 0) return false;

    ch.path = path;
    ch.moveProgress = 0;
    ch.state = CharacterState.WALK;
    ch.frame = 0;
    ch.frameTimer = 0;
    return true;
  }
}

// ── Singleton Instance ───────────────────────────────────────────────

export const officeGameState = new OfficeGameState();
