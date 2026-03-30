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

  return new Promise((resolve) => {
    confirmCallback = resolve;

    // Calculate bubble position: centered above pet window
    // 定位计算：气泡应出现在宠物图片上方，避免与UI指示器重叠
    const bubbleWidth = 220;
    const bubbleHeight = 120;
    const bubbleX = petWindowBounds.x + (petWindowBounds.width - bubbleWidth) / 2;
    // 增加间隙到60px，为上方UI指示器（录音状态等）预留空间
    const bubbleY = petWindowBounds.y - bubbleHeight - 60;

    bubbleWindow = new BrowserWindow({
      width: bubbleWidth,
      height: bubbleHeight,
      x: Math.round(bubbleX),
      y: Math.round(bubbleY),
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
    bubbleWindow.on('closed', () => {
      bubbleWindow = null;
      if (confirmCallback) {
        confirmCallback({ confirmed: false, text: '' });
        confirmCallback = null;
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
  options?: { type?: 'success' | 'error' | 'info'; duration?: number }
): Promise<void> {
  // Close existing result window if any
  if (resultWindow && !resultWindow.isDestroyed()) {
    resultWindow.close();
    resultWindow = null;
  }

  const type = options?.type || 'success';
  const duration = options?.duration || 5000;

  // Calculate bubble position: centered above pet window
  // 定位计算：气泡应出现在宠物图片上方，避免与UI指示器重叠
  const bubbleWidth = 280;
  const bubbleHeight = 100;
  const bubbleX = petWindowBounds.x + (petWindowBounds.width - bubbleWidth) / 2;
  // 增加间隙到60px，为上方UI指示器预留空间
  const bubbleY = petWindowBounds.y - bubbleHeight - 60;

  resultWindow = new BrowserWindow({
    width: bubbleWidth,
    height: bubbleHeight,
    x: Math.round(bubbleX),
    y: Math.round(bubbleY),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: false, // Result bubble is not focusable
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  // Load the result bubble page with parameters
  const encodedText = encodeURIComponent(text);
  const params = new URLSearchParams({ text: encodedText, type });
  if (process.env.VITE_DEV_SERVER_URL) {
    resultWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/result-bubble?${params}`);
  } else {
    resultWindow.loadFile(join(__dirname, '../../dist/index.html'), {
      hash: `/result-bubble?${params}`,
    });
  }

  // Auto-close after duration
  const closeTimer = setTimeout(() => {
    if (resultWindow && !resultWindow.isDestroyed()) {
      resultWindow.close();
      resultWindow = null;
    }
  }, duration);

  resultWindow.on('closed', () => {
    clearTimeout(closeTimer);
    resultWindow = null;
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
}