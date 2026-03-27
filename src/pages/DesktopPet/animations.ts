/**
 * 桌面宠物动画配置
 */

import type { AnimationConfig, PetState } from './types';

/**
 * 所有动画配置
 * 每个状态对应一个动画配置
 */
export const ANIMATIONS: Record<PetState, AnimationConfig> = {
  idle: {
    frames: [
      { file: 'thinking_frames/1.png', duration: 300 },
      { file: 'thinking_frames/2.png', duration: 300 },
    ],
    loop: true,
    interruptible: true,
  },

  'walk-left': {
    frames: [
      { file: 'walk_left_frames/1.png', duration: 120 },
      { file: 'walk_left_frames/2.png', duration: 120 },
      { file: 'walk_left_frames/3.png', duration: 120 },
      { file: 'walk_left_frames/4.png', duration: 120 },
      { file: 'walk_left_frames/5.png', duration: 120 },
      { file: 'walk_left_frames/6.png', duration: 120 },
    ],
    loop: true,
    interruptible: true,
  },

  'walk-right': {
    frames: [
      { file: 'walk_right_frames/1.png', duration: 120 },
      { file: 'walk_right_frames/2.png', duration: 120 },
      { file: 'walk_right_frames/3.png', duration: 120 },
      { file: 'walk_right_frames/4.png', duration: 120 },
      { file: 'walk_right_frames/5.png', duration: 120 },
      { file: 'walk_right_frames/6.png', duration: 120 },
      { file: 'walk_right_frames/7.png', duration: 120 },
    ],
    loop: true,
    interruptible: true,
  },

  greet: {
    frames: [
      { file: 'hello_frames/1.png', duration: 200 },
      { file: 'hello_frames/2.png', duration: 200 },
      { file: 'hello_frames/3.png', duration: 200 },
    ],
    loop: false, // 播放一次
    interruptible: false, // 不可中断
  },

  thinking: {
    frames: [
      { file: 'thinking_frames/1.png', duration: 100 },
      { file: 'thinking_frames/2.png', duration: 100 },
      { file: 'thinking_frames/3.png', duration: 100 },
      { file: 'thinking_frames/4.png', duration: 100 },
      { file: 'thinking_frames/5.png', duration: 100 },
      { file: 'thinking_frames/6.png', duration: 100 },
      { file: 'thinking_frames/7.png', duration: 100 },
      { file: 'thinking_frames/8.png', duration: 100 },
      { file: 'thinking_frames/9.png', duration: 100 },
      { file: 'thinking_frames/10.png', duration: 100 },
      { file: 'thinking_frames/11.png', duration: 100 },
      { file: 'thinking_frames/12.png', duration: 100 },
      { file: 'thinking_frames/13.png', duration: 100 },
      { file: 'thinking_frames/14.png', duration: 100 },
      { file: 'thinking_frames/15.png', duration: 100 },
    ],
    loop: true,
    interruptible: true,
  },

  working: {
    frames: [
      { file: 'working_frames/1.png', duration: 100 },
      { file: 'working_frames/2.png', duration: 100 },
      { file: 'working_frames/3.png', duration: 100 },
      { file: 'working_frames/4.png', duration: 100 },
      { file: 'working_frames/5.png', duration: 100 },
      { file: 'working_frames/6.png', duration: 100 },
      { file: 'working_frames/7.png', duration: 100 },
      { file: 'working_frames/8.png', duration: 100 },
      { file: 'working_frames/9.png', duration: 100 },
      { file: 'working_frames/10.png', duration: 100 },
      { file: 'working_frames/11.png', duration: 100 },
      { file: 'working_frames/12.png', duration: 100 },
      { file: 'working_frames/13.png', duration: 100 },
      { file: 'working_frames/14.png', duration: 100 },
      { file: 'working_frames/15.png', duration: 100 },
    ],
    loop: true,
    interruptible: false,
  },

  complete: {
    frames: [
      { file: 'finished_frames/1.png', duration: 150 },
      { file: 'finished_frames/2.png', duration: 150 },
      { file: 'finished_frames/3.png', duration: 150 },
      { file: 'finished_frames/4.png', duration: 150 },
      { file: 'finished_frames/5.png', duration: 150 },
      { file: 'finished_frames/6.png', duration: 150 },
    ],
    loop: false,
    interruptible: false,
  },
};