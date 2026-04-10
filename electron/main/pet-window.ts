/**
 * Desktop Pet Window Management
 * 桌面宠物透明窗口管理
 */
import { BrowserWindow, screen } from 'electron';
import { join } from 'path';
import { logger } from '../utils/logger';
import { hideSpeechBubble } from './speech-bubble-window';

// Pet window instance
let petWindow: BrowserWindow | null = null;
const PET_WINDOW_WIDTH = 220;
const PET_WINDOW_HEIGHT = 180;

// Pet window state
interface PetWindowState {
  x: number;
  y: number;
  visible: boolean;
}

// Default position: bottom center of screen
function getDefaultPosition(): { x: number; y: number } {
  const workArea = screen.getPrimaryDisplay().workArea;
  const petWidth = PET_WINDOW_WIDTH;
  const petHeight = PET_WINDOW_HEIGHT; // 包含 UI 元素空间
  const margin = 20;

  // 随机水平位置（在屏幕底部）
  const randomX = Math.random() * (workArea.width - petWidth - margin * 2) + margin;

  return {
    x: workArea.x + Math.round(randomX),
    y: workArea.y + workArea.height - petHeight - margin,
  };
}

// Lazy-load electron-store
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let petStateStore: any = null;

async function getPetStore() {
  if (!petStateStore) {
    const Store = (await import('electron-store')).default;
    petStateStore = new Store<{ petWindowState: PetWindowState }>({
      name: 'pet-window-state',
      defaults: {
        petWindowState: {
          ...getDefaultPosition(),
          visible: false,
        },
      },
    });
  }
  return petStateStore;
}

/**
 * Get saved pet window state
 */
export async function getPetWindowState(): Promise<PetWindowState> {
  const store = await getPetStore();
  const state = store.get('petWindowState');
  
  // Validate position is on screen
  const displays = screen.getAllDisplays();
  const isOnScreen = displays.some((display) => {
    const { x, y, width, height } = display.bounds;
    return (
      state.x >= x - 100 &&
      state.x < x + width + 100 &&
      state.y >= y - 100 &&
      state.y < y + height + 100
    );
  });
  
  if (!isOnScreen) {
    const defaultPos = getDefaultPosition();
    state.x = defaultPos.x;
    state.y = defaultPos.y;
  }
  
  return state;
}

/**
 * Save pet window state
 */
export async function savePetWindowState(win: BrowserWindow): Promise<void> {
  const store = await getPetStore();
  const bounds = win.getBounds();
  store.set('petWindowState', {
    x: bounds.x,
    y: bounds.y,
    visible: win.isVisible(),
  });
}

/**
 * Create the desktop pet window
 */
export async function createPetWindow(): Promise<BrowserWindow> {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.show();
    petWindow.focus();
    return petWindow;
  }

  const state = await getPetWindowState();
  
  const win = new BrowserWindow({
    width: PET_WINDOW_WIDTH,
    height: PET_WINDOW_HEIGHT, // UI空间(52px) + 宠物图片(128px)
    x: state.x,
    y: state.y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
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

  // Make the window draggable and click-through for transparent areas
  win.setIgnoreMouseEvents(false);
  
  // Load the pet page
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(`${process.env.VITE_DEV_SERVER_URL}#/desktop-pet`);
  } else {
    win.loadFile(join(__dirname, '../../dist/index.html'), {
      hash: '/desktop-pet',
    });
  }

  // Track position changes
  win.on('moved', () => savePetWindowState(win));
  
  win.on('closed', () => {
    petWindow = null;
  });

  petWindow = win;
  logger.info('Desktop pet window created');
  
  return win;
}

/**
 * Show the desktop pet window
 */
export async function showPetWindow(): Promise<void> {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.show();
  } else {
    await createPetWindow();
  }
  
  const store = await getPetStore();
  store.set('petWindowState.visible', true);
}

/**
 * Hide the desktop pet window
 */
export async function hidePetWindow(): Promise<void> {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.hide();
  }
  
  hideSpeechBubble();

  const store = await getPetStore();
  store.set('petWindowState.visible', false);
}

/**
 * Toggle the desktop pet window visibility
 */
export async function togglePetWindow(): Promise<boolean> {
  if (petWindow && !petWindow.isDestroyed() && petWindow.isVisible()) {
    await hidePetWindow();
    return false;
  } else {
    await showPetWindow();
    return true;
  }
}

/**
 * Close the desktop pet window
 */
export function closePetWindow(): void {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.close();
    petWindow = null;
  }
}

/**
 * Get the pet window instance
 */
export function getPetWindow(): BrowserWindow | null {
  return petWindow;
}

/**
 * Check if pet window should auto-show on startup
 */
export async function shouldAutoShowPet(): Promise<boolean> {
  const state = await getPetWindowState();
  return state.visible;
}

/**
 * Initialize desktop pet state (call on app ready)
 * Only loads saved state, does NOT auto-show the pet window.
 * The pet window should only be shown after login is successful.
 */
export async function initDesktopPet(): Promise<void> {
  // Just load the saved state, don't auto-show
  // The pet will be shown via showPetAfterLogin() after authentication
  const state = await getPetWindowState();
  logger.info(`Desktop pet state loaded: visible=${state.visible}, position=${state.x},${state.y}`);
}

/**
 * Show the desktop pet after login is successful
 * This should be called from the renderer process after login completes
 */
export async function showPetAfterLogin(): Promise<void> {
  const state = await getPetWindowState();
  if (state.visible) {
    await createPetWindow();
    logger.info('Desktop pet shown after login');
  }
}
