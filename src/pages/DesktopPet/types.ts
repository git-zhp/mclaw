/**
 * 桌面宠物类型定义
 */

/**
 * 宠物状态枚举
 */
export type PetState =
  | 'idle' // 待机（静止）
  | 'walk-left' // 向左走
  | 'walk-right' // 向右走
  | 'greet' // 打招呼（点击触发）
  | 'speaking' // 说话中
  | 'thinking' // 思考/录音中（长按触发）
  | 'confirming' // 等待确认识别文字（气泡窗口显示）
  | 'sending' // 发送中（用户确认后发送到 OpenClaw）
  | 'working' // 工作中
  | 'complete' // 工作完成
  | 'dragging' // 拖拽中
  | 'pausing'; // 动画完成后的停留状态

/**
 * 可行走状态（用于保存和恢复）
 */
export type WalkState = 'idle' | 'walk-left' | 'walk-right';

/**
 * 状态机事件
 */
export type PetEvent =
  | 'click' // 短按点击
  | 'speech-start' // 开始说话
  | 'speech-complete' // 说话完成
  | 'long-press-start' // 长按开始
  | 'long-press-end' // 长按结束
  | 'animation-complete' // 动画播放完成
  | 'working-timeout' // 工作超时
  | 'hit-left-boundary' // 到达左边界
  | 'hit-right-boundary' // 到达右边界
  | 'random-pause' // 随机暂停
  | 'random-resume' // 随机恢复
  | 'drag-start' // 开始拖拽
  | 'drag-end' // 结束拖拽
  | 'pause-end' // 停留结束
  // 语音识别相关事件
  | 'voice-recognized' // 语音识别成功
  | 'voice-error' // 语音识别失败
  | 'voice-cancel' // 用户取消录音
  | 'confirm-send' // 用户确认发送文字
  | 'confirm-cancel' // 用户取消发送文字
  | 'send-started' // 开始发送到 OpenClaw
  | 'openclaw-completed' // OpenClaw 处理完成
  | 'openclaw-error'; // OpenClaw 处理错误

/**
 * 动画帧配置
 */
export interface AnimationFrame {
  file: string;
  duration: number; // 毫秒
}

/**
 * 动画配置
 */
export interface AnimationConfig {
  frames: AnimationFrame[];
  loop: boolean; // 是否循环播放
  interruptible: boolean; // 是否可被中断
  /** 动画播放完成后停留时间（毫秒），不设置则立即恢复 */
  pauseAfterDuration?: number;
}

/**
 * 宠物位置
 */
export interface PetPosition {
  x: number;
  y: number;
}

/**
 * 屏幕边界
 */
export interface ScreenBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * 语音识别状态
 */
export type VoiceStatus = 'idle' | 'recording' | 'recognizing' | 'confirming' | 'success' | 'error' | 'cancelled';
