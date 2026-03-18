/**
 * Sprite colorization module for Office visualization.
 *
 * Two modes:
 * - Colorize (Photoshop-style): grayscale → fixed HSL. For floor tiles and opt-in furniture.
 * - Adjust (default for furniture): shift original pixel HSL values.
 *
 * Ported from pixel-agents colorize.ts, adapted for OffscreenCanvas.
 */

// ── Types ───────────────────────────────────────────────────────────

export interface FloorColor {
  h: number; // Hue 0-360
  s: number; // Saturation 0-100
  b: number; // Brightness -100 to 100
  c: number; // Contrast -100 to 100
  colorize?: boolean; // true = colorize mode, false = adjust mode
}

// ── Cache ───────────────────────────────────────────────────────────

const colorizeCache = new Map<string, OffscreenCanvas>();

/**
 * Get a color-adjusted sprite from cache, or compute and cache it.
 * Dispatches to colorize or adjust mode based on `color.colorize`.
 * @param cacheKey - Unique cache key that must include the colorize flag
 * @param canvas - Source canvas to colorize
 * @param color - Color parameters
 */
export function getColorizedSprite(
  cacheKey: string,
  canvas: OffscreenCanvas,
  color: FloorColor
): OffscreenCanvas {
  const cached = colorizeCache.get(cacheKey);
  if (cached) return cached;

  const result = color.colorize ? colorizeSprite(canvas, color) : adjustSprite(canvas, color);
  colorizeCache.set(cacheKey, result);
  return result;
}

/**
 * Clear all cached colorized sprites (e.g., on asset reload)
 */
export function clearColorizeCache(): void {
  colorizeCache.clear();
}

// ── Colorize Mode ───────────────────────────────────────────────────

/**
 * Colorize a sprite using HSL transformation.
 *
 * Algorithm (Photoshop Colorize-style):
 * 1. Parse each pixel's color as perceived luminance (0-1)
 * 2. Apply contrast: stretch/compress around midpoint 0.5
 * 3. Apply brightness: shift lightness up/down
 * 4. Create HSL color with user's hue + saturation
 * 5. Convert HSL -> RGB
 *
 * @param canvas - Source OffscreenCanvas
 * @param color - Color parameters
 */
export function colorizeSprite(canvas: OffscreenCanvas, color: FloorColor): OffscreenCanvas {
  const { h, s, b, c } = color;

  const width = canvas.width;
  const height = canvas.height;
  const result = new OffscreenCanvas(width, height);
  const resultCtx = result.getContext('2d')!;
  resultCtx.imageSmoothingEnabled = false;

  const sourceCtx = canvas.getContext('2d')!;
  const imageData = sourceCtx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const bv = data[i + 2];
    const alpha = data[i + 3];

    // Skip fully transparent pixels
    if (alpha === 0) continue;

    // Use perceived luminance for grayscale
    let lightness = (0.299 * r + 0.587 * g + 0.114 * bv) / 255;

    // Apply contrast: expand/compress around 0.5
    if (c !== 0) {
      const factor = (100 + c) / 100;
      lightness = 0.5 + (lightness - 0.5) * factor;
    }

    // Apply brightness: shift up/down
    if (b !== 0) {
      lightness = lightness + b / 200;
    }

    // Clamp
    lightness = Math.max(0, Math.min(1, lightness));

    // Convert HSL to RGB
    const satFrac = s / 100;
    const [newR, newG, newB] = hslToRgb(h, satFrac, lightness);

    data[i] = newR;
    data[i + 1] = newG;
    data[i + 2] = newB;
    // Alpha unchanged
  }

  resultCtx.putImageData(imageData, 0, 0);
  return result;
}

// ── Adjust Mode ─────────────────────────────────────────────────────

/**
 * Adjust a sprite's colors by shifting HSL values (default mode for furniture).
 *
 * H slider (-180 to +180): rotates hue
 * S slider (-100 to +100): shifts saturation
 * B slider (-100 to 100): shifts lightness
 * C slider (-100 to 100): adjusts contrast around midpoint
 *
 * @param canvas - Source OffscreenCanvas
 * @param color - Color parameters
 */
export function adjustSprite(canvas: OffscreenCanvas, color: FloorColor): OffscreenCanvas {
  const { h: hShift, s: sShift, b, c } = color;

  const width = canvas.width;
  const height = canvas.height;
  const result = new OffscreenCanvas(width, height);
  const resultCtx = result.getContext('2d')!;
  resultCtx.imageSmoothingEnabled = false;

  const sourceCtx = canvas.getContext('2d')!;
  const imageData = sourceCtx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const bv = data[i + 2];
    const alpha = data[i + 3];

    // Skip fully transparent pixels
    if (alpha === 0) continue;

    const [origH, origS, origL] = rgbToHsl(r, g, bv);

    // Shift hue
    const newH = (((origH + hShift) % 360) + 360) % 360;

    // Shift saturation
    const newS = Math.max(0, Math.min(1, origS + sShift / 100));

    // Apply contrast: expand/compress around 0.5
    let lightness = origL;
    if (c !== 0) {
      const factor = (100 + c) / 100;
      lightness = 0.5 + (lightness - 0.5) * factor;
    }

    // Apply brightness
    if (b !== 0) {
      lightness = lightness + b / 200;
    }

    lightness = Math.max(0, Math.min(1, lightness));

    const [newR, newG, newB] = hslToRgb(newH, newS, lightness);

    data[i] = newR;
    data[i + 1] = newG;
    data[i + 2] = newB;
    // Alpha unchanged
  }

  resultCtx.putImageData(imageData, 0, 0);
  return result;
}

// ── Color Conversion Utilities ──────────────────────────────────────

/**
 * Convert HSL (h: 0-360, s: 0-1, l: 0-1) to RGB (0-255 each)
 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  /* eslint-disable no-useless-assignment -- default values required before conditional branches */
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  /* eslint-enable no-useless-assignment */

  if (hp < 1) {
    r1 = c;
    g1 = x;
    b1 = 0;
  } else if (hp < 2) {
    r1 = x;
    g1 = c;
    b1 = 0;
  } else if (hp < 3) {
    r1 = 0;
    g1 = c;
    b1 = x;
  } else if (hp < 4) {
    r1 = 0;
    g1 = x;
    b1 = c;
  } else if (hp < 5) {
    r1 = x;
    g1 = 0;
    b1 = c;
  } else {
    r1 = c;
    g1 = 0;
    b1 = x;
  }

  const m = l - c / 2;
  const r = clamp255(Math.round((r1 + m) * 255));
  const g = clamp255(Math.round((g1 + m) * 255));
  const bOut = clamp255(Math.round((b1 + m) * 255));

  return [r, g, bOut];
}

/**
 * Convert RGB (0-255 each) to HSL (h: 0-360, s: 0-1, l: 0-1)
 */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255,
    gf = g / 255,
    bf = b / 255;
  const max = Math.max(rf, gf, bf),
    min = Math.min(rf, gf, bf);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  // eslint-disable-next-line no-useless-assignment -- default value before conditional branches
  let h = 0;
  if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) * 60;
  else if (max === gf) h = ((bf - rf) / d + 2) * 60;
  else h = ((rf - gf) / d + 4) * 60;

  return [h, s, l];
}

/**
 * Clamp a value to 0-255 range
 */
function clamp255(v: number): number {
  return Math.max(0, Math.min(255, v));
}

// ── Hex Conversion Utilities ────────────────────────────────────────

/**
 * Convert HSL to hex color string
 */
export function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
}

/**
 * Convert RGB to hex color string
 */
export function rgbToHex(r: number, g: number, b: number): string {
  return `#${clamp255(r).toString(16).padStart(2, '0')}${clamp255(g).toString(16).padStart(2, '0')}${clamp255(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

/**
 * Parse hex color string to RGB values
 */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return [r, g, b];
}

// ── Preset Colors ───────────────────────────────────────────────────

/**
 * Default floor color (neutral)
 */
export const DEFAULT_FLOOR_COLOR: FloorColor = {
  h: 0,
  s: 0,
  b: 0,
  c: 0,
  colorize: true,
};

/**
 * Preset floor colors for quick selection
 */
export const FLOOR_COLOR_PRESETS: Record<string, FloorColor> = {
  wood: { h: 30, s: 50, b: -10, c: 10, colorize: true },
  stone: { h: 210, s: 10, b: -5, c: 20, colorize: true },
  grass: { h: 120, s: 60, b: 0, c: 0, colorize: true },
  sand: { h: 45, s: 40, b: 10, c: -10, colorize: true },
  marble: { h: 0, s: 5, b: 20, c: 30, colorize: true },
  blue: { h: 220, s: 60, b: 0, c: 0, colorize: true },
};

/**
 * Preset wall colors
 */
export const WALL_COLOR_PRESETS: Record<string, FloorColor> = {
  white: { h: 0, s: 0, b: 30, c: 0, colorize: true },
  brick: { h: 15, s: 50, b: -10, c: 10, colorize: true },
  gray: { h: 0, s: 0, b: -10, c: 20, colorize: true },
  beige: { h: 40, s: 30, b: 10, c: 0, colorize: true },
};
