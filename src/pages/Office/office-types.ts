/**
 * Office Visualization Types
 * 统一类型定义：游戏引擎类型 + MClaw 业务类型
 */

// === 枚举和基础类型 ===

export const TileType = {
  WALL: 0,
  FLOOR_1: 1,
  FLOOR_2: 2,
  FLOOR_3: 3,
  FLOOR_4: 4,
  FLOOR_5: 5,
  FLOOR_6: 6,
  FLOOR_7: 7,
  FLOOR_8: 8,
  FLOOR_9: 9,
  VOID: 255,
} as const;
// eslint-disable-next-line no-redeclare -- TypeScript const-enum pattern: value + type share a name
export type TileType = (typeof TileType)[keyof typeof TileType];

export const Direction = {
  DOWN: 0,
  LEFT: 1,
  RIGHT: 2,
  UP: 3,
} as const;
// eslint-disable-next-line no-redeclare -- TypeScript const-enum pattern
export type Direction = (typeof Direction)[keyof typeof Direction];

export const CharacterState = {
  IDLE: 'idle',
  WALK: 'walk',
  TYPE: 'type', // 包括 typing 和 reading 动画
} as const;
// eslint-disable-next-line no-redeclare -- TypeScript const-enum pattern
export type CharacterState = (typeof CharacterState)[keyof typeof CharacterState];

// === 办公室布局 ===

/** 每瓦片的颜色设置，用于地板图案着色 */
export interface FloorColor {
  /** 色相: colorize 模式下 0-360，adjust 模式下 -180 到 +180 */
  h: number;
  /** 饱和度: colorize 模式下 0-100，adjust 模式下 -100 到 +100 */
  s: number;
  /** 亮度: -100 到 100 */
  b: number;
  /** 对比度: -100 到 100 */
  c: number;
  /** 当 true 时，使用 Photoshop 风格 Colorize（灰度 → 固定 HSL）。默认: adjust 模式 */
  colorize?: boolean;
}

export interface PlacedFurniture {
  uid: string;
  type: string; // 家具目录 asset type (如 "DESK_FRONT")
  col: number;
  row: number;
  color?: FloorColor;
}

export interface OfficeLayout {
  version: 1;
  cols: number; // 默认 20，最大 64
  rows: number; // 默认 11，最大 64
  tiles: TileType[]; // 1D 数组, row-major: tiles[row*cols + col]
  furniture: PlacedFurniture[];
  /** 每瓦片颜色设置，与 tiles 数组平行。null = 墙/无颜色 */
  tileColors?: Array<FloorColor | null>;
  /** 当打包的默认布局变更时递增；强制现有安装重置 */
  layoutRevision?: number;
}

// === 座位系统 ===

export interface Seat {
  uid: string; // 对应 PlacedFurniture.uid（椅子家具 uid）
  seatCol: number; // 代理坐的瓦片列
  seatRow: number; // 代理坐的瓦片行
  facingDir: Direction; // 坐下时角色面向的方向（朝向相邻桌子）
  assigned: boolean;
  area?: 'work' | 'rest'; // 座位所属区域
}

// === 家具运行时 ===

/** 2D 十六进制颜色字符串数组: '' = 透明, '#RRGGBB' = 不透明, '#RRGGBBAA' = 半透明。[row][col] */
export type SpriteData = string[][];

export interface FurnitureInstance {
  uid: string;
  type: string;
  image: HTMLImageElement; // 精灵图片（浏览器原生 Image）
  x: number; // 像素位置 (左上角)
  y: number;
  width: number; // 精灵宽度
  height: number; // 精灵高度
  zY: number; // Z 排序深度 (通常为底边 Y)
  mirrored?: boolean; // 水平翻转
  footprintW: number; // 网格占位宽度
  footprintH: number; // 网格占位高度
  backgroundTiles?: number; // 可行走的覆盖行数
}

export interface FurnitureCatalogEntry {
  type: string; // asset ID from furniture manifest
  label: string;
  footprintW: number;
  footprintH: number;
  sprite: SpriteData;
  isDesk: boolean;
  category?: string;
  /** 旋转组中的朝向: 'front' | 'back' | 'left' | 'right' */
  orientation?: string;
  /** 此物品是否可以放置在桌面/台面上 */
  canPlaceOnSurfaces?: boolean;
  /** 占地面积顶部的"背景"瓦片行数（允许放置，仍阻挡行走）。默认 0。 */
  backgroundTiles?: number;
  /** 此物品是否可以放置在墙壁瓦片上 */
  canPlaceOnWalls?: boolean;
  /** 是否是侧向资源，生成镜像的"左"变体 */
  mirrorSide?: boolean;
}

// === 角色 ===

export interface Character {
  id: string; // 代理 ID (如 'main', 'agent-xxx') - MClaw 用字符串 ID
  name: string; // 显示名称
  state: CharacterState;
  dir: Direction;
  x: number; // 像素位置中心 X
  y: number; // 像素位置底部 Y
  tileCol: number;
  tileRow: number;
  path: Array<{ col: number; row: number }>; // 寻路路径
  moveProgress: number; // 0-1 插值

  currentTool: string | null; // 当前工具名
  currentAction: string | null; // UI 显示的操作文本
  currentFilePath: string | null; // 当前处理文件

  palette: number; // 0-5 角色调色板
  hueShift: number; // 色相偏移（超过6个代理时）

  frame: number; // 动画帧 (0-3)
  frameTimer: number; // 帧计时器

  wanderTimer: number;
  wanderCount: number;
  wanderLimit: number; // 3-6

  isActive: boolean;
  seatId: string | null;

  bubbleType: 'task' | 'complete' | null;
  bubbleTimer: number;
  bubbleText: string;
  bubbleSubText: string | null;

  /** 坐着时不活动后的计时器（倒计时到 0） */
  seatTimer: number;

  isSubagent: boolean;
  parentAgentId: string | null; // MClaw 用字符串 ID

  matrixEffect: 'spawn' | 'despawn' | null;
  matrixEffectTimer: number;
  matrixEffectSeeds: number[];

  area: string; // 当前区域/房间名称

  /** 工作区文件夹名称（仅用于多根工作区） */
  folderName?: string;
}

// === 工具活动 ===

export interface ToolActivity {
  toolId: string;
  status: string;
  done: boolean;
  permissionWait?: boolean;
}

// === 编辑工具 ===

export const EditTool = {
  TILE_PAINT: 'tile_paint',
  WALL_PAINT: 'wall_paint',
  FURNITURE_PLACE: 'furniture_place',
  FURNITURE_PICK: 'furniture_pick',
  SELECT: 'select',
  EYEDROPPER: 'eyedropper',
  ERASE: 'erase',
} as const;
// eslint-disable-next-line no-redeclare -- TypeScript const-enum pattern
export type EditTool = (typeof EditTool)[keyof typeof EditTool];

// === 活动日志 ===

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  agentId: string;
  agentName: string;
  action: string;
  actionLabel: string;
  filePath: string | null;
  directory: string | null;
  room: string | null;
  status: 'running' | 'completed' | 'error';
  duration?: number;
}

// === 统计信息 ===

export interface OfficeStats {
  totalAgents: number;
  activeAgents: number;
  totalWorkspaces: number;
  totalActions: number;
  actionsByRoom?: Record<string, number>;
  actionsByAgent?: Record<string, number>;
  lastUpdated?: number;
}

// === 房间配置（MClaw 业务类型） ===

export interface RoomConfig {
  id: string;
  name: string;
  path: string;
  icon: string;
  color: string;
}

export interface OfficeRoom {
  id: string;
  name: string;
  path: string;
  icon: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  agentCount: number;
}

// === 工具标签映射 ===

export const TOOL_LABELS: Record<string, { icon: string; label: string }> = {
  Read: { icon: '📖', label: '读取文件' },
  Write: { icon: '✍️', label: '写入文件' },
  Edit: { icon: '✏️', label: '编辑文件' },
  MultiEdit: { icon: '✏️', label: '批量编辑' },
  Bash: { icon: '💻', label: '执行命令' },
  Grep: { icon: '🔍', label: '搜索内容' },
  Glob: { icon: '📂', label: '查找文件' },
  LS: { icon: '📁', label: '列出目录' },
  WebFetch: { icon: '🌐', label: '获取网页' },
  WebSearch: { icon: '🔎', label: '搜索网络' },
  TodoRead: { icon: '📋', label: '读取待办' },
  TodoWrite: { icon: '📝', label: '更新待办' },
  Task: { icon: '🤖', label: '子任务' },
  Notebook: { icon: '📓', label: '笔记本' },
  NotebookEdit: { icon: '📓', label: '编辑笔记' },
  Think: { icon: '🤔', label: '思考中' },
  // 其他常见工具
  Search: { icon: '🔍', label: '搜索' },
  View: { icon: '👁️', label: '查看' },
  List: { icon: '📋', label: '列表' },
  Run: { icon: '▶️', label: '运行' },
  Test: { icon: '🧪', label: '测试' },
  Build: { icon: '🏗️', label: '构建' },
  Deploy: { icon: '🚀', label: '部署' },
};

// 工具分类（决定动画类型）
export const TOOL_CATEGORIES = {
  // 写入类工具 → typing 动画
  typing: ['Write', 'Edit', 'MultiEdit', 'Bash', 'Task', 'TodoWrite', 'NotebookEdit'],
  // 读取类工具 → reading 动画
  reading: ['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'TodoRead'],
} as const;

// === 房间预设 ===

export const ROOM_PRESETS: Record<string, { icon: string; color: string; name: string }> = {
  src: { icon: '💻', color: '#4A90D9', name: '开发区' },
  source: { icon: '💻', color: '#4A90D9', name: '开发区' },
  components: { icon: '🧩', color: '#9B59B6', name: '组件区' },
  pages: { icon: '📄', color: '#3498DB', name: '页面区' },
  stores: { icon: '🗄️', color: '#E67E22', name: '状态区' },
  hooks: { icon: '🪝', color: '#1ABC9C', name: '钩子区' },
  utils: { icon: '🔧', color: '#95A5A6', name: '工具区' },
  lib: { icon: '📚', color: '#8E44AD', name: '库区' },
  tests: { icon: '🧪', color: '#50C878', name: '测试区' },
  test: { icon: '🧪', color: '#50C878', name: '测试区' },
  __tests__: { icon: '🧪', color: '#50C878', name: '测试区' },
  docs: { icon: '📚', color: '#FFB347', name: '文档区' },
  documentation: { icon: '📚', color: '#FFB347', name: '文档区' },
  config: { icon: '⚙️', color: '#DDA0DD', name: '配置区' },
  configs: { icon: '⚙️', color: '#DDA0DD', name: '配置区' },
  scripts: { icon: '📜', color: '#87CEEB', name: '脚本区' },
  public: { icon: '🌐', color: '#2ECC71', name: '公共区' },
  assets: { icon: '🎨', color: '#E74C3C', name: '资源区' },
  styles: { icon: '🎨', color: '#E91E63', name: '样式区' },
  electron: { icon: '⚡', color: '#47B6E5', name: 'Electron' },
  api: { icon: '🔌', color: '#FF6B6B', name: 'API区' },
  types: { icon: '📝', color: '#9C88FF', name: '类型区' },
  i18n: { icon: '🌍', color: '#00BCD4', name: '国际化' },
  node_modules: { icon: '📦', color: '#607D8B', name: '依赖区' },
  build: { icon: '🏗️', color: '#795548', name: '构建区' },
  dist: { icon: '📤', color: '#FF9800', name: '产出区' },
  root: { icon: '🏠', color: '#F5F5DC', name: '入口大厅' },
};

// === 角色调色板 ===

export const PALETTE_COLORS = [
  { body: '#4A90D9', highlight: '#6BA5E7', name: 'Blue' },
  { body: '#50C878', highlight: '#70E898', name: 'Green' },
  { body: '#FFB347', highlight: '#FFC77D', name: 'Orange' },
  { body: '#FF6B6B', highlight: '#FF9B9B', name: 'Red' },
  { body: '#DDA0DD', highlight: '#EDB0ED', name: 'Plum' },
  { body: '#87CEEB', highlight: '#A7DEFF', name: 'Sky' },
  { body: '#F0E68C', highlight: '#F5EEA3', name: 'Khaki' },
  { body: '#98D8C8', highlight: '#B0E8D8', name: 'Mint' },
];

// === 辅助函数 ===

export function getToolLabel(toolName: string | null): { icon: string; label: string } {
  if (!toolName) return { icon: '⏳', label: '空闲' };

  // Check for exact match
  if (TOOL_LABELS[toolName]) {
    return TOOL_LABELS[toolName];
  }

  // Check for prefix match (e.g., mcp__xxx)
  for (const [key, value] of Object.entries(TOOL_LABELS)) {
    if (toolName.startsWith(key)) {
      return value;
    }
  }

  // MCP tools
  if (toolName.startsWith('mcp__')) {
    return { icon: '🔌', label: 'MCP工具' };
  }

  return { icon: '🔧', label: toolName };
}

export function getToolCategory(toolName: string | null): 'typing' | 'reading' | null {
  if (!toolName) return null;

  if (TOOL_CATEGORIES.typing.some((t) => toolName.startsWith(t))) {
    return 'typing';
  }
  if (TOOL_CATEGORIES.reading.some((t) => toolName.startsWith(t))) {
    return 'reading';
  }
  return null;
}

export function getRoomPreset(dirName: string): { icon: string; color: string; name: string } {
  const lowerName = dirName.toLowerCase();
  return ROOM_PRESETS[lowerName] || ROOM_PRESETS.root;
}

export function extractDirectory(filePath: string | null): string | null {
  if (!filePath) return null;
  const parts = filePath.split(/[\\/]/);
  parts.pop(); // Remove filename
  return parts.join('/') || '/';
}

export function extractRoomFromPath(filePath: string | null, workspaceRoot?: string): string {
  if (!filePath) return 'root';

  let relativePath = filePath;
  if (workspaceRoot) {
    relativePath = filePath.replace(workspaceRoot, '').replace(/^[\\/]/, '');
  }

  const parts = relativePath.split(/[\\/]/).filter(Boolean);

  // Return first meaningful directory
  for (const part of parts) {
    if (part && !part.startsWith('.') && part !== '~') {
      return part;
    }
  }

  return 'root';
}

export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

/**
 * 从完整文件路径中提取简短显示名（保留最后两级）
 * @example '/workspace/src/components/Button.tsx' → 'components/Button.tsx'
 */
export function shortenPath(filePath: string | null): string | null {
  if (!filePath) return null;
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 2) {
    return parts.join('/');
  }
  return parts.slice(-2).join('/');
}

/**
 * 从完整文件路径中提取文件名（最后一级）
 * @example '/workspace/src/components/Button.tsx' → 'Button.tsx'
 */
export function extractFileName(filePath: string | null): string | null {
  if (!filePath) return null;
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : null;
}
