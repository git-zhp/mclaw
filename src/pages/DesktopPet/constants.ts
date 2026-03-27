/**
 * 桌面宠物常量配置
 */

/**
 * 宠物配置
 */
export const PET_CONFIG = {
  /** 宠物窗口宽度 */
  width: 128,

  /** 宠物窗口高度 */
  height: 128,

  /** 移动速度（像素/帧） */
  moveSpeed: 2,

  /** 长按判定时间（毫秒） */
  longPressDuration: 600,

  /** 工作持续时间（毫秒）- working动画周期(1800ms)的2倍 */
  workingDuration: 3600,

  /** 距离屏幕边缘的边距 */
  boundaryMargin: 10,

  /** 移动检测阈值（像素） */
  dragThreshold: 5,

  // ===== 随机行为配置（独立计时） =====

  /** 行走暂停检查间隔（毫秒） */
  pauseCheckInterval: 3000,

  /** 行走暂停概率（每次检查） */
  pauseChance: 0.3,

  /** 待机恢复行走检查间隔（毫秒） */
  resumeCheckInterval: 2500,

  /** 待机恢复行走概率（每次检查） */
  resumeChance: 0.4,
} as const;

/**
 * 动画资源路径
 */
export const ANIMATION_BASE_PATH = 'assets/pet';