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
  longPressDuration: 400,

  /** 工作持续时间（毫秒） */
  workingDuration: 5000,

  /** 行走时每帧暂停概率 */
  pauseChance: 0.003,

  /** 待机时每帧恢复行走概率 */
  resumeChance: 0.005,

  /** 距离屏幕边缘的边距 */
  boundaryMargin: 10,

  /** 移动检测阈值（像素） */
  dragThreshold: 5,
} as const;

/**
 * 动画资源路径
 */
export const ANIMATION_BASE_PATH = 'assets/pet';