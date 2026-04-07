/**
 * 桌面宠物动画配置
 */

import type { AnimationConfig, PetState } from './types';

/**
 * 所有动画配置
 * 每个状态对应一个动画配置
 *
 * 帧时长说明：
 * - 120ms: 流畅的基础节奏
 * - 150ms: 中等节奏，适合交互反馈
 * - 200ms: 稍慢，适合待机状态
 */
export const ANIMATIONS: Record<PetState, AnimationConfig> = {
  idle: {
    frames: [
      { file: 'thinking_frames/1.png', duration: 200 },
      { file: 'thinking_frames/2.png', duration: 200 },
    ],
    loop: true,
    interruptible: true,
  },

  'walk-left': {
    frames: [
      { file: 'walk_left_frames/1.png', duration: 160 },
      { file: 'walk_left_frames/2.png', duration: 160 },
      { file: 'walk_left_frames/3.png', duration: 160 },
      { file: 'walk_left_frames/4.png', duration: 160 },
      { file: 'walk_left_frames/5.png', duration: 160 },
      { file: 'walk_left_frames/6.png', duration: 160 },
    ],
    loop: true,
    interruptible: true,
  },

  'walk-right': {
    frames: [
      { file: 'walk_right_frames/1.png', duration: 160 },
      { file: 'walk_right_frames/2.png', duration: 160 },
      { file: 'walk_right_frames/3.png', duration: 160 },
      { file: 'walk_right_frames/4.png', duration: 160 },
      { file: 'walk_right_frames/5.png', duration: 160 },
      { file: 'walk_right_frames/6.png', duration: 160 },
      { file: 'walk_right_frames/7.png', duration: 160 },
    ],
    loop: true,
    interruptible: true,
  },

  greet: {
    frames: [
      { file: 'hello_frames/1.png', duration: 250 },
      { file: 'hello_frames/2.png', duration: 250 },
      { file: 'hello_frames/3.png', duration: 250 },
    ],
    loop: false, // 播放一次
    interruptible: false, // 不可中断
    pauseAfterDuration: 2000, // 动画结束后停留2秒
  },

  speaking: {
    frames: [
      { file: 'hello_frames/1.png', duration: 180 },
      { file: 'hello_frames/2.png', duration: 180 },
      { file: 'hello_frames/3.png', duration: 180 },
      { file: 'hello_frames/2.png', duration: 180 },
    ],
    loop: true,
    interruptible: false,
  },

  thinking: {
    frames: [
      { file: 'thinking_frames/1.png', duration: 120 },
      { file: 'thinking_frames/2.png', duration: 120 },
      { file: 'thinking_frames/3.png', duration: 120 },
      { file: 'thinking_frames/4.png', duration: 120 },
      { file: 'thinking_frames/5.png', duration: 120 },
      { file: 'thinking_frames/6.png', duration: 120 },
      { file: 'thinking_frames/7.png', duration: 120 },
      { file: 'thinking_frames/8.png', duration: 120 },
      { file: 'thinking_frames/9.png', duration: 120 },
      { file: 'thinking_frames/10.png', duration: 120 },
      { file: 'thinking_frames/11.png', duration: 120 },
      { file: 'thinking_frames/12.png', duration: 120 },
      { file: 'thinking_frames/13.png', duration: 120 },
      { file: 'thinking_frames/14.png', duration: 120 },
      { file: 'thinking_frames/15.png', duration: 120 },
    ],
    loop: true,
    interruptible: true,
  },

  confirming: {
    // 等待用户确认语音识别结果
    frames: [
      { file: 'thinking_frames/1.png', duration: 200 },
      { file: 'thinking_frames/2.png', duration: 200 },
    ],
    loop: true,
    interruptible: true,
  },

  sending: {
    // 发送中：语音识别成功后发送到 OpenClaw
    frames: [
      { file: 'working_frames/1.png', duration: 100 },
      { file: 'working_frames/2.png', duration: 100 },
      { file: 'working_frames/3.png', duration: 100 },
      { file: 'working_frames/4.png', duration: 100 },
    ],
    loop: true,
    interruptible: true, // 允许快速响应 ASR 结果
  },

  working: {
    frames: [
      { file: 'working_frames/1.png', duration: 120 },
      { file: 'working_frames/2.png', duration: 120 },
      { file: 'working_frames/3.png', duration: 120 },
      { file: 'working_frames/4.png', duration: 120 },
      { file: 'working_frames/5.png', duration: 120 },
      { file: 'working_frames/6.png', duration: 120 },
      { file: 'working_frames/7.png', duration: 120 },
      { file: 'working_frames/8.png', duration: 120 },
      { file: 'working_frames/9.png', duration: 120 },
      { file: 'working_frames/10.png', duration: 120 },
      { file: 'working_frames/11.png', duration: 120 },
      { file: 'working_frames/12.png', duration: 120 },
      { file: 'working_frames/13.png', duration: 120 },
      { file: 'working_frames/14.png', duration: 120 },
      { file: 'working_frames/15.png', duration: 120 },
    ],
    loop: true,
    interruptible: false,
  },

  complete: {
    frames: [
      { file: 'finished_frames/1.png', duration: 300 },
      { file: 'finished_frames/2.png', duration: 300 },
      { file: 'finished_frames/3.png', duration: 300 },
      { file: 'finished_frames/4.png', duration: 300 },
      { file: 'finished_frames/5.png', duration: 300 },
      { file: 'finished_frames/6.png', duration: 300 },
    ],
    loop: false,
    interruptible: false,
    pauseAfterDuration: 2500, // 动画结束后停留2.5秒
  },

  dragging: {
    // 拖拽时使用待机动画
    frames: [
      { file: 'thinking_frames/1.png', duration: 200 },
      { file: 'thinking_frames/2.png', duration: 200 },
    ],
    loop: true,
    interruptible: true,
  },

  pausing: {
    // 停留时使用待机动画
    frames: [
      { file: 'thinking_frames/1.png', duration: 200 },
      { file: 'thinking_frames/2.png', duration: 200 },
    ],
    loop: true,
    interruptible: true,
  },
};

/**
 * 获取动画总时长
 */
export function getAnimationDuration(state: PetState): number {
  const config = ANIMATIONS[state];
  return config.frames.reduce((sum, frame) => sum + frame.duration, 0);
}
