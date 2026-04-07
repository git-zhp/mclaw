/**
 * Office Engine Constants
 * 游戏引擎核心常量定义
 */

// === 瓦片和网格 ===
export const TILE_SIZE = 16; // 像素，每个网格瓦片的大小
export const DEFAULT_COLS = 20;
export const DEFAULT_ROWS = 11;
export const MAX_GRID_SIZE = 64;
export const MAX_COLS = 64;
export const MAX_ROWS = 64;

// === 角色精灵 ===
export const CHARACTER_SPRITE_WIDTH = 16; // 每帧宽度
export const CHARACTER_SPRITE_HEIGHT = 32; // 每帧高度（含8px上方padding）
export const CHARACTER_DRAW_HEIGHT = 24; // 实际角色高度
export const CHARACTER_FRAME_COUNT = 7; // 精灵表总帧数
export const CHARACTER_DIR_ROWS = 3; // 方向行数 (DOWN, UP, RIGHT)
export const CHARACTER_PALETTE_COUNT = 6; // 预制调色板数量

// === 动画 ===
export const WALK_FRAME_DURATION = 0.15; // 秒，行走帧间隔
export const TYPE_FRAME_DURATION = 0.3; // 秒，打字帧间隔
export const READ_FRAME_DURATION = 0.3; // 秒，阅读帧间隔
export const WALK_FRAMES = [0, 1, 2, 1]; // 行走动画帧序列
export const TYPE_FRAMES = [3, 4]; // 打字动画帧序列
export const READ_FRAMES = [5, 6]; // 阅读动画帧序列

// === 移动 ===
export const MOVE_SPEED = 48; // 像素/秒
export const WALK_SPEED_PX_PER_SEC = 48; // 行走速度别名
export const CHARACTER_SITTING_OFFSET_PX = 6; // 坐姿下移像素
export const CHARACTER_Z_SORT_OFFSET = 0.5; // Z排序微调
export const OUTLINE_Z_SORT_OFFSET = 0.001;

// === 闲逛AI ===
export const WANDER_MIN_MOVES = 3;
export const WANDER_MAX_MOVES = 6;
export const WANDER_MIN_PAUSE = 2; // 秒
export const WANDER_MAX_PAUSE = 20; // 秒
export const WANDER_REST_MIN = 120; // 秒
export const WANDER_REST_MAX = 240; // 秒

// pixel-agents 兼容别名
export const WANDER_PAUSE_MIN_SEC = WANDER_MIN_PAUSE;
export const WANDER_PAUSE_MAX_SEC = WANDER_MAX_PAUSE;
export const WANDER_MOVES_BEFORE_REST_MIN = WANDER_MIN_MOVES;
export const WANDER_MOVES_BEFORE_REST_MAX = WANDER_MAX_MOVES;
export const SEAT_REST_MIN_SEC = WANDER_REST_MIN;
export const SEAT_REST_MAX_SEC = WANDER_REST_MAX;

// === 缩放 ===
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 10;
export const DEFAULT_ZOOM_FACTOR = 2; // 乘以 devicePixelRatio
export const ZOOM_MIN = MIN_ZOOM;
export const ZOOM_MAX = MAX_ZOOM;
export const ZOOM_DEFAULT_DPR_FACTOR = DEFAULT_ZOOM_FACTOR;
export const ZOOM_LEVEL_FADE_DELAY_MS = 1500;
export const ZOOM_LEVEL_HIDE_DELAY_MS = 2000;
export const ZOOM_LEVEL_FADE_DURATION_SEC = 0.5;
export const ZOOM_SCROLL_THRESHOLD = 50;

// === 相机 ===
export const CAMERA_LERP = 0.1; // 平滑跟随插值因子
export const CAMERA_SNAP_THRESHOLD = 0.5; // 像素，停止插值阈值
export const CAMERA_MARGIN = 0.25; // 视口边距比例
export const CAMERA_FOLLOW_LERP = CAMERA_LERP;
export const CAMERA_FOLLOW_SNAP_THRESHOLD = CAMERA_SNAP_THRESHOLD;
export const PAN_MARGIN_FRACTION = CAMERA_MARGIN;

// === 矩阵特效 ===
export const MATRIX_EFFECT_DURATION = 0.3; // 秒
export const MATRIX_EFFECT_COLUMNS = 16;
export const MATRIX_EFFECT_COLOR = '#ccffcc';
export const MATRIX_EFFECT_DURATION_SEC = MATRIX_EFFECT_DURATION;
export const MATRIX_TRAIL_LENGTH = 6;
export const MATRIX_SPRITE_COLS = 16;
export const MATRIX_SPRITE_ROWS = 24;
export const MATRIX_FLICKER_FPS = 30;
export const MATRIX_FLICKER_VISIBILITY_THRESHOLD = 180;
export const MATRIX_COLUMN_STAGGER_RANGE = 0.3;
export const MATRIX_HEAD_COLOR = MATRIX_EFFECT_COLOR;
export const MATRIX_TRAIL_OVERLAY_ALPHA = 0.6;
export const MATRIX_TRAIL_EMPTY_ALPHA = 0.5;
export const MATRIX_TRAIL_MID_THRESHOLD = 0.33;
export const MATRIX_TRAIL_DIM_THRESHOLD = 0.66;

// === 游戏循环 ===
export const MAX_DELTA_TIME = 0.1; // 秒，delta time 上限
export const MAX_DELTA_TIME_SEC = MAX_DELTA_TIME;

// === 气泡 ===
export const BUBBLE_FADE_DURATION = 3; // 秒
export const BUBBLE_FADE_DURATION_SEC = 0.5;
export const BUBBLE_SITTING_OFFSET_PX = 10;
export const BUBBLE_VERTICAL_OFFSET_PX = 24;
export const WAITING_BUBBLE_DURATION_SEC = 2.0;
export const DISMISS_BUBBLE_FAST_FADE_SEC = 0.3;

// 像素风格气泡样式 (Desktop Pet Style)
export const BUBBLE_TASK_BG = '#ffffff';
export const BUBBLE_TASK_BORDER = '#1e293b';
export const BUBBLE_COMPLETE_BG = '#ffffff';
export const BUBBLE_COMPLETE_BORDER = '#1e293b';
export const BUBBLE_FONT_SIZE = 12;
export const BUBBLE_SUB_FONT_SIZE = 10;
export const BUBBLE_PADDING_H = 12;
export const BUBBLE_PADDING_V = 10;
export const BUBBLE_MIN_WIDTH = 80;
export const BUBBLE_MAX_WIDTH = 200;
export const BUBBLE_BORDER_WIDTH = 3;
export const BUBBLE_ARROW_SIZE = 6;
export const BUBBLE_GAP_ABOVE_HEAD = 16;
export const BUBBLE_TASK_DURATION_SEC = 5.0;
export const BUBBLE_COMPLETE_DURATION_SEC = 3.0;

// === 渲染 ===
export const SELECTED_OUTLINE_ALPHA = 1.0;
export const HOVERED_OUTLINE_ALPHA = 0.5;
export const GHOST_PREVIEW_SPRITE_ALPHA = 0.5;
export const GHOST_PREVIEW_TINT_ALPHA = 0.25;
export const SELECTION_DASH_PATTERN: [number, number] = [4, 3];
export const BUTTON_MIN_RADIUS = 6;
export const BUTTON_RADIUS_ZOOM_FACTOR = 3;
export const BUTTON_ICON_SIZE_FACTOR = 0.45;
export const BUTTON_LINE_WIDTH_MIN = 1.5;
export const BUTTON_LINE_WIDTH_ZOOM_FACTOR = 0.5;
export const FALLBACK_FLOOR_COLOR = '#808080';

// === 渲染颜色（Canvas，非CSS）===
export const SEAT_OWN_COLOR = 'rgba(0, 127, 212, 0.35)';
export const SEAT_AVAILABLE_COLOR = 'rgba(0, 200, 80, 0.35)';
export const SEAT_BUSY_COLOR = 'rgba(220, 50, 50, 0.35)';
export const GRID_LINE_COLOR = 'rgba(255,255,255,0.12)';
export const VOID_TILE_OUTLINE_COLOR = 'rgba(255,255,255,0.08)';
export const VOID_TILE_DASH_PATTERN: [number, number] = [2, 2];
export const GHOST_BORDER_HOVER_FILL = 'rgba(60, 130, 220, 0.25)';
export const GHOST_BORDER_HOVER_STROKE = 'rgba(60, 130, 220, 0.5)';
export const GHOST_BORDER_STROKE = 'rgba(255, 255, 255, 0.06)';
export const GHOST_VALID_TINT = '#00ff00';
export const GHOST_INVALID_TINT = '#ff0000';
export const SELECTION_HIGHLIGHT_COLOR = '#007fd4';
export const DELETE_BUTTON_BG = 'rgba(200, 50, 50, 0.85)';
export const ROTATE_BUTTON_BG = 'rgba(50, 120, 200, 0.85)';

// === 编辑器 ===
export const UNDO_STACK_MAX_SIZE = 50;
export const LAYOUT_SAVE_DEBOUNCE_MS = 500;

// === 默认颜色 ===
export const DEFAULT_FLOOR_COLOR = { h: 35, s: 30, b: 15, c: 0 };
export const DEFAULT_WALL_COLOR = { h: 240, s: 25, b: 0, c: 0 };
export const DEFAULT_NEUTRAL_COLOR = { h: 0, s: 0, b: 0, c: 0 };

// === 通知音效 ===
export const NOTIFICATION_NOTE_1_HZ = 659.25; // E5
export const NOTIFICATION_NOTE_2_HZ = 1318.51; // E6 (octave up)
export const NOTIFICATION_NOTE_1_START_SEC = 0;
export const NOTIFICATION_NOTE_2_START_SEC = 0.1;
export const NOTIFICATION_NOTE_DURATION_SEC = 0.18;
export const NOTIFICATION_VOLUME = 0.14;

// === 家具动画 ===
export const FURNITURE_ANIM_INTERVAL_SEC = 0.2;

// === 游戏逻辑 ===
export const INACTIVE_SEAT_TIMER_MIN_SEC = 3.0;
export const INACTIVE_SEAT_TIMER_RANGE_SEC = 2.0;
export const PALETTE_COUNT = 6;
export const HUE_SHIFT_MIN_DEG = 45;
export const HUE_SHIFT_RANGE_DEG = 271;
export const AUTO_ON_FACING_DEPTH = 3;
export const AUTO_ON_SIDE_DEPTH = 2;
export const CHARACTER_HIT_HALF_WIDTH = 8;
export const CHARACTER_HIT_HEIGHT = 24;
export const TOOL_OVERLAY_VERTICAL_OFFSET = 32;
export const PULSE_ANIMATION_DURATION_SEC = 1.5;

// === 工具分类（决定动画类型）===
// 写入类工具 → typing 动画
export const TYPING_TOOLS = new Set([
  'Write', 'write', 'create_file',
  'Edit', 'edit', 'search_replace',
  'MultiEdit', 'multi_edit',
  'Bash', 'bash', 'run_in_terminal',
  'Task', 'task', 'TaskUpdate', 'TaskCreate',
  'TodoWrite', 'todo_write',
  'NotebookEdit', 'notebook_edit',
  'SendMessage', 'send_message',
]);

// 读取类工具 → reading 动画
export const READING_TOOLS = new Set([
  'Read', 'read', 'read_file',
  'Grep', 'grep', 'grep_code',
  'Glob', 'glob', 'search_file',
  'LS', 'ls', 'list_dir',
  'WebFetch', 'web_fetch', 'fetch_content',
  'WebSearch', 'web_search', 'search_web',
  'TodoRead', 'todo_read',
  'TaskGet', 'task_get', 'TaskList', 'task_list',
  'search_codebase', 'search_symbol', 'search_memory',
]);

/**
 * 根据工具名判断动画类型
 * @returns 'typing' | 'reading'，默认返回 'typing'
 */
export function getAnimationTypeForTool(
  toolName: string | null
): 'typing' | 'reading' {
  if (!toolName) return 'typing';
  // 精确匹配
  if (READING_TOOLS.has(toolName)) return 'reading';
  if (TYPING_TOOLS.has(toolName)) return 'typing';
  // 前缀匹配（兼容旧格式）
  const readingArray = Array.from(READING_TOOLS);
  for (let i = 0; i < readingArray.length; i++) {
    if (toolName.startsWith(readingArray[i])) return 'reading';
  }
  // 默认使用 typing 动画
  return 'typing';
}
