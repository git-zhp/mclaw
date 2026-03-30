/**
 * 桌面宠物常量配置
 */

/**
 * 宠物配置
 */
export const PET_CONFIG = {
  /** 宠物窗口宽度 */
  width: 128,

  /** 宠物窗口高度（包含 UI 元素空间） */
  height: 180,

  /** 宠物图片高度 */
  petImageHeight: 128,

  /** 移动速度（像素/帧） */
  moveSpeed: 2,

  /** 长按判定时间（毫秒） */
  longPressDuration: 600,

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

  // ===== 语音识别配置 =====

  /** 语音识别配置 */
  voiceRecognition: {
    /** 最大录音时长（毫秒） */
    maxDuration: 60000,
    /** 最小录音时长（毫秒） */
    minDuration: 500,
    /** 采样率 */
    sampleRate: 16000,
  },

  /** OpenClaw 配置 */
  openclaw: {
    /** 会话 Key - 使用 main agent 的 main session，确保使用已配置的 API key */
    sessionKey: 'agent:main:main',
    /** 超时时间（毫秒）- 2分钟，长任务需要足够时间 */
    timeout: 120000,
    /** 无响应超时（毫秒）- 30秒无 delta 响应时显示提示 */
    noResponseTimeout: 30000,
  },

  /** 结果显示配置 */
  resultDisplay: {
    /** 结果气泡显示时长（毫秒） */
    displayDuration: 5000,
    /** 最大显示字符数 */
    maxTextLength: 200,
  },
} as const;

/**
 * 动画资源路径
 */
export const ANIMATION_BASE_PATH = 'assets/pet';