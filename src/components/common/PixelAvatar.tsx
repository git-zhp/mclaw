/**
 * PixelAvatar - 像素角色头像组件
 * 从数字办公室 gameState 读取调色板和角色信息，确保与办公室完全同步
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { PALETTE_COLORS } from '@/pages/Office/office-types';
import { hslToRgb, rgbToHsl } from '@/pages/Office/sprites/colorize';
import { useOfficeStore } from '@/stores/office';

const CHAR_COUNT = 6;
const FRAME_W = 16;
const FRAME_H = 32;

interface PixelAvatarProps {
  agentId: string;
  className?: string;
  scale?: number;
}

let spriteCache: HTMLImageElement[] | null = null;
let loadPromise: Promise<HTMLImageElement[]> | null = null;

function loadSprites(): Promise<HTMLImageElement[]> {
  if (spriteCache) return Promise.resolve(spriteCache);
  if (loadPromise) return loadPromise;

  loadPromise = Promise.all(
    Array.from({ length: CHAR_COUNT }, (_, i) => {
      const src = `${import.meta.env.BASE_URL}assets/office/characters/char_${i}.png`;
      return new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = src;
      });
    })
  ).then((imgs) => {
    spriteCache = imgs;
    return imgs;
  });
  return loadPromise;
}

export function PixelAvatar({ agentId, className, scale = 2 }: PixelAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sprites, setSprites] = useState<HTMLImageElement[] | null>(null);
  // gameState 是可变对象，轮询确保读取到最新数据
  const [, setVersion] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setVersion((v) => v + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadSprites().then((imgs) => {
      if (!cancelled) setSprites(imgs);
    });
    return () => { cancelled = true; };
  }, []);

  const drawFrame = useCallback(
    (img: HTMLImageElement, paletteIndex: number, hueShift: number, frameIndex: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d')!;
      const w = FRAME_W * scale;
      const h = FRAME_H * scale;
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = false;

      // Extract frame from sprite sheet (row 0 = DOWN)
      ctx.drawImage(img, frameIndex * FRAME_W, 0, FRAME_W, FRAME_H, 0, 0, w, h);

      // Apply palette colorization (same algorithm as office engine)
      const palette = PALETTE_COLORS[paletteIndex % PALETTE_COLORS.length];
      const [bodyR, bodyG, bodyB] = hexToRgb(palette.body);
      const [bodyH] = rgbToHsl(bodyR, bodyG, bodyB);

      // Apply hue shift (for agents beyond the first 6)
      const finalHue = (bodyH + hueShift) % 360;

      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const [origH, origS, origL] = rgbToHsl(r, g, b);

        const sat = Math.min(1, (bodyR + bodyG + bodyB) / (3 * 255) * origS * 2);
        const [nr, ng, nb] = hslToRgb(finalHue, sat, Math.max(0.15, Math.min(0.85, origL)));

        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
      }

      ctx.putImageData(imageData, 0, 0);
    },
    [scale],
  );

  // 直接从办公室 gameState 读取角色数据（非响应式，靠 version 轮询触发重渲染）
  const gameState = useOfficeStore((s) => s.gameState);
  const character = gameState.getCharacter(agentId);

  if (!sprites || !character) {
    const paletteIdx = character?.palette ?? 0;
    const color = PALETTE_COLORS[paletteIdx % PALETTE_COLORS.length]?.body ?? '#888';
    return (
      <div
        className={className}
        style={{
          width: FRAME_W * scale,
          height: FRAME_H * scale,
          backgroundColor: color,
          borderRadius: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: 10,
          fontWeight: 'bold',
        }}
      >
        ?
      </div>
    );
  }

  const sprite = sprites[character.palette % CHAR_COUNT]!;
  drawFrame(sprite, character.palette, character.hueShift, 3); // frame 3 = typing pose

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        width: FRAME_W * scale,
        height: FRAME_H * scale,
        imageRendering: 'pixelated',
      }}
    />
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}
