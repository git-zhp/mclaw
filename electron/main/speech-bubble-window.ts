/**
 * Speech Bubble Window Management
 * 语音识别确认气泡窗口管理
 */
import { BrowserWindow, ipcMain } from 'electron';
import { join } from 'path';
import { logger } from '../utils/logger';

// Speech bubble window instance
let bubbleWindow: BrowserWindow | null = null;

// Result bubble window instance
let resultWindow: BrowserWindow | null = null;

// Callback for when user confirms or cancels
let confirmCallback: ((result: { confirmed: boolean; text: string }) => void) | null = null;
let resultBubbleCloseTimer: ReturnType<typeof setTimeout> | null = null;
let resultBubbleSessionId: string | null = null;
let resultBubbleAnchorWindow: BrowserWindow | null = null;
let resultBubbleAnchorMoveListener: (() => void) | null = null;

function getBubbleBounds(
  petWindowBounds: { x: number; y: number; width: number; height: number },
  bubbleWidth: number,
  bubbleHeight: number
): { x: number; y: number } {
  const petImageHeight = 128;
  const petImageTop = petWindowBounds.y + Math.max(0, petWindowBounds.height - petImageHeight);
  const x = petWindowBounds.x + (petWindowBounds.width - bubbleWidth) / 2;
  // 将气泡位置与录音识别控件对齐（箭头正好触碰/微覆盖宠物顶部）
  const y = petImageTop - bubbleHeight + 11;

  return {
    x: Math.round(x),
    y: Math.round(y),
  };
}

/**
 * Show speech bubble window for confirming recognized text
 */
export async function showSpeechBubble(
  text: string,
  petWindowBounds: { x: number; y: number; width: number; height: number }
): Promise<{ confirmed: boolean; text: string }> {
  // Close existing bubble if any
  if (bubbleWindow && !bubbleWindow.isDestroyed()) {
    bubbleWindow.close();
    bubbleWindow = null;
  }
  if (confirmCallback) {
    confirmCallback({ confirmed: false, text: '' });
    confirmCallback = null;
  }

  return new Promise((resolve) => {
    confirmCallback = resolve;

    // Calculate bubble position: centered above pet window
    // 定位计算：气泡位置与录音识别控件对齐
    const bubbleWidth = 320;
    const bubbleHeight = 180;
    const bubbleBounds = getBubbleBounds(petWindowBounds, bubbleWidth, bubbleHeight);

    bubbleWindow = new BrowserWindow({
      width: bubbleWidth,
      height: bubbleHeight,
      x: bubbleBounds.x,
      y: bubbleBounds.y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      focusable: true,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
      },
    });

    // Load the speech bubble page with text parameter
    const encodedText = encodeURIComponent(text);
    if (process.env.VITE_DEV_SERVER_URL) {
      bubbleWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/speech-bubble?text=${encodedText}`);
    } else {
      bubbleWindow.loadFile(join(__dirname, '../../dist/index.html'), {
        hash: `/speech-bubble?text=${encodedText}`,
      });
    }

    // Handle window close (user clicked outside or pressed escape)
    const currentBubbleWindow = bubbleWindow;
    currentBubbleWindow.on('closed', () => {
      if (bubbleWindow === currentBubbleWindow) {
        bubbleWindow = null;
        if (confirmCallback) {
          confirmCallback({ confirmed: false, text: '' });
          confirmCallback = null;
        }
      }
    });

    // Focus the bubble window
    bubbleWindow.focus();

    logger.info(`[SpeechBubble] Showing bubble for text: "${text}"`);
  });
}

/**
 * Show result bubble window for displaying execution result
 */
export async function showResultBubble(
  text: string,
  petWindowBounds: { x: number; y: number; width: number; height: number },
  options?: { type?: 'success' | 'error' | 'info'; duration?: number; sessionId?: string; typingSpeedMs?: number; holdDurationMs?: number; petWindow?: BrowserWindow | null }
): Promise<void> {
  // Close existing result window if any
  if (resultWindow && !resultWindow.isDestroyed()) {
    resultWindow.close();
    resultWindow = null;
  }
  if (resultBubbleCloseTimer) {
    clearTimeout(resultBubbleCloseTimer);
    resultBubbleCloseTimer = null;
  }
  if (resultBubbleAnchorWindow && resultBubbleAnchorMoveListener) {
    resultBubbleAnchorWindow.removeListener('moved', resultBubbleAnchorMoveListener);
    resultBubbleAnchorMoveListener = null;
  }

  const type = options?.type || 'success';
  const duration = Math.max(options?.duration || 5000, 2500);
  resultBubbleSessionId = options?.sessionId || null;
  resultBubbleAnchorWindow = options?.petWindow || null;

  // Calculate bubble position: centered above pet window
  // 定位计算：气泡应出现在宠物图片上方，避免与UI指示器重叠
  const bubbleWidth = 320;
  const bubbleHeight = 180;
  const bubbleBounds = getBubbleBounds(petWindowBounds, bubbleWidth, bubbleHeight);

  resultWindow = new BrowserWindow({
    width: bubbleWidth,
    height: bubbleHeight,
    x: bubbleBounds.x,
    y: bubbleBounds.y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: true, // Allow clicking to close
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  // Load the result bubble page with parameters
  const params = new URLSearchParams({
    text,
    type,
    sessionId: resultBubbleSessionId || '',
    typingSpeedMs: String(options?.typingSpeedMs || 42),
    holdDurationMs: String(options?.holdDurationMs || 1400),
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    resultWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/result-bubble?${params}`);
  } else {
    resultWindow.loadFile(join(__dirname, '../../dist/index.html'), {
      hash: `/result-bubble?${params}`,
    });
  }

  // Auto-close after duration
  if (resultBubbleAnchorWindow && !resultBubbleAnchorWindow.isDestroyed()) {
    resultBubbleAnchorMoveListener = () => {
      if (!resultWindow || resultWindow.isDestroyed() || !resultBubbleAnchorWindow || resultBubbleAnchorWindow.isDestroyed()) {
        return;
      }
      const nextBounds = getBubbleBounds(resultBubbleAnchorWindow.getBounds(), bubbleWidth, bubbleHeight);
      resultWindow.setPosition(nextBounds.x, nextBounds.y);
    };
    resultBubbleAnchorWindow.on('moved', resultBubbleAnchorMoveListener);
  }

  resultBubbleCloseTimer = setTimeout(() => {
    handleResultBubbleFinished(resultBubbleSessionId);
  }, duration);

  const currentResultWindow = resultWindow;
  currentResultWindow.on('closed', () => {
    if (resultWindow === currentResultWindow) {
      if (resultBubbleCloseTimer) {
        clearTimeout(resultBubbleCloseTimer);
        resultBubbleCloseTimer = null;
      }
      if (resultBubbleAnchorWindow && resultBubbleAnchorMoveListener) {
        resultBubbleAnchorWindow.removeListener('moved', resultBubbleAnchorMoveListener);
        resultBubbleAnchorMoveListener = null;
      }
      resultWindow = null;
      resultBubbleSessionId = null;
      resultBubbleAnchorWindow = null;
    }
  });

  logger.info(`[ResultBubble] Showing result: "${text.substring(0, 50)}..." (${type})`);
}

/**
 * Handle confirm event from bubble window
 */
export function handleBubbleConfirm(result: { confirmed: boolean; text: string }): void {
  logger.info(`[SpeechBubble] User ${result.confirmed ? 'confirmed' : 'cancelled'}: "${result.text}"`);

  if (confirmCallback) {
    confirmCallback(result);
    confirmCallback = null;
  }

  // Close the bubble window
  if (bubbleWindow && !bubbleWindow.isDestroyed()) {
    bubbleWindow.close();
    bubbleWindow = null;
  }
}

/**
 * Hide result bubble window
 */
export function hideResultBubble(): void {
  if (resultWindow && !resultWindow.isDestroyed()) {
    resultWindow.close();
    resultWindow = null;
  }
  if (resultBubbleCloseTimer) {
    clearTimeout(resultBubbleCloseTimer);
    resultBubbleCloseTimer = null;
  }
  if (resultBubbleAnchorWindow && resultBubbleAnchorMoveListener) {
    resultBubbleAnchorWindow.removeListener('moved', resultBubbleAnchorMoveListener);
    resultBubbleAnchorMoveListener = null;
  }
  resultBubbleSessionId = null;
  resultBubbleAnchorWindow = null;
}

/**
 * Check if result bubble is visible
 */
export function isResultBubbleVisible(): boolean {
  return resultWindow !== null && !resultWindow.isDestroyed() && resultWindow.isVisible();
}

/**
 * Hide speech bubble window
 */
export function hideSpeechBubble(): void {
  if (bubbleWindow && !bubbleWindow.isDestroyed()) {
    bubbleWindow.close();
    bubbleWindow = null;
  }
  confirmCallback = null;
}

/**
 * Check if speech bubble is visible
 */
export function isSpeechBubbleVisible(): boolean {
  return bubbleWindow !== null && !bubbleWindow.isDestroyed() && bubbleWindow.isVisible();
}

/**
 * Get speech bubble window instance
 */
export function getSpeechBubbleWindow(): BrowserWindow | null {
  return bubbleWindow;
}

function handleResultBubbleFinished(sessionId?: string | null): void {
  const completedSessionId = sessionId || resultBubbleSessionId;
  try {
    if (resultBubbleAnchorWindow && !resultBubbleAnchorWindow.isDestroyed() && completedSessionId) {
      if (!resultBubbleAnchorWindow.webContents.isDestroyed()) {
        resultBubbleAnchorWindow.webContents.send('pet:speech-finished', { sessionId: completedSessionId });
      }
    }
  } catch (e) {
    logger.error(`[SpeechBubble] Error sending speech-finished event: ${e}`);
  }
  hideResultBubble();
}

/**
 * Register IPC handlers for speech bubble
 */
export function registerSpeechBubbleHandlers(): void {
  // Confirm from bubble window
  ipcMain.handle('speech-bubble:confirm', (_, result: { confirmed: boolean; text: string }) => {
    handleBubbleConfirm(result);
    return { success: true };
  });

  // Cancel from bubble window
  ipcMain.handle('speech-bubble:cancel', () => {
    handleBubbleConfirm({ confirmed: false, text: '' });
    return { success: true };
  });

  // Check if bubble is visible
  ipcMain.handle('speech-bubble:isVisible', () => {
    return isSpeechBubbleVisible();
  });

  // Result bubble handlers
  ipcMain.handle('result-bubble:hide', () => {
    hideResultBubble();
    return { success: true };
  });

  ipcMain.handle('result-bubble:isVisible', () => {
    return isResultBubbleVisible();
  });

  // 结果弹窗播放完毕
  ipcMain.removeHandler('result-bubble:finished');
  ipcMain.handle('result-bubble:finished', (_, payload?: { sessionId?: string }) => {
    handleResultBubbleFinished(payload?.sessionId || null);
    if (resultWindow && !resultWindow.isDestroyed()) {
      resultWindow.close(); // 关闭并销毁窗口
      resultWindow = null;
    }
    return { success: true };
  });
}
