/**
 * Sprite loading system for Office visualization.
 * Uses browser native Image API to load sprite sheets and furniture assets.
 */

// ── Types ───────────────────────────────────────────────────────────

export interface CharacterSpriteSheet {
  image: HTMLImageElement;
  frameWidth: 16;
  frameHeight: 32;
  // Frame layout: 7 frames per row, 3 rows (DOWN, UP, RIGHT)
  // Use drawImage(image, frameIndex*16, dirRow*32, 16, 32, ...) to extract frames
  // LEFT direction is achieved by flipping RIGHT horizontally
}

export interface FurnitureAsset {
  id: string;
  name: string;
  category: string;
  image: HTMLImageElement;
  width: number;
  height: number;
  footprintW: number;
  footprintH: number;
  orientation?: string;
  canPlaceOnWalls?: boolean;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  state?: string;
  frame?: number;
  mirrorSide?: boolean;
}

export interface FurnitureManifest {
  id: string;
  name: string;
  category: string;
  type: string;
  groupType?: string;
  rotationScheme?: string;
  canPlaceOnWalls?: boolean;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  members?: FurnitureManifestMember[];
  // Single asset properties
  file?: string;
  width?: number;
  height?: number;
  footprintW?: number;
  footprintH?: number;
  orientation?: string;
}

export interface FurnitureManifestMember {
  type: string;
  id?: string;
  file?: string;
  width?: number;
  height?: number;
  footprintW?: number;
  footprintH?: number;
  orientation?: string;
  state?: string;
  frame?: number;
  mirrorSide?: boolean;
  groupType?: string;
  members?: FurnitureManifestMember[];
}

export interface OfficeAssets {
  characters: CharacterSpriteSheet[];
  floors: HTMLImageElement[];
  walls: HTMLImageElement;
  furniture: Map<string, FurnitureAsset>;
  loaded: boolean;
}

// ── Constants ───────────────────────────────────────────────────────

const ASSET_BASE_PATH = `${import.meta.env.BASE_URL}assets/office`;
const CHARACTER_COUNT = 6;
const FLOOR_COUNT = 9; // floor_0 to floor_8

// ── Image Loading ───────────────────────────────────────────────────

/**
 * Load a single image from URL
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

// ── Character Sprites ───────────────────────────────────────────────

/**
 * Load all 6 character sprite sheets.
 * Each sprite sheet is 112×96 pixels:
 * - 7 frames per row, each 16×32 pixels (character 24px tall with 8px padding)
 * - 3 rows: DOWN (0), UP (1), RIGHT (2)
 * - LEFT direction achieved by horizontally flipping RIGHT
 * - Frames: 0-2=Walk, 3-4=Type, 5-6=Read
 */
export async function loadCharacterSprites(): Promise<CharacterSpriteSheet[]> {
  const sheets: CharacterSpriteSheet[] = [];

  const promises = Array.from({ length: CHARACTER_COUNT }, (_, i) =>
    loadImage(`${ASSET_BASE_PATH}/characters/char_${i}.png`)
  );

  const images = await Promise.all(promises);

  for (const image of images) {
    sheets.push({
      image,
      frameWidth: 16,
      frameHeight: 32,
    });
  }

  return sheets;
}

// ── Floor Sprites ───────────────────────────────────────────────────

/**
 * Load all floor tile images.
 * Each floor_X.png is a 16×16 tile that can be used for floor rendering.
 */
export async function loadFloorSprites(): Promise<HTMLImageElement[]> {
  const promises = Array.from({ length: FLOOR_COUNT }, (_, i) =>
    loadImage(`${ASSET_BASE_PATH}/floors/floor_${i}.png`)
  );

  return Promise.all(promises);
}

// ── Wall Sprites ────────────────────────────────────────────────────

/**
 * Load wall sprite sheet.
 * wall_0.png contains wall tiles for autotiling.
 * The wall sprite sheet is organized for 4-bit bitmask autotiling:
 * N=1, E=2, S=4, W=8 → 16 variants
 */
export async function loadWallSprites(): Promise<HTMLImageElement> {
  return loadImage(`${ASSET_BASE_PATH}/walls/wall_0.png`);
}

// ── Furniture Assets ────────────────────────────────────────────────

/**
 * Recursively extract all assets from a furniture manifest member tree.
 */
function extractAssetsFromManifest(
  member: FurnitureManifestMember,
  basePath: string,
  parentManifest: FurnitureManifest,
  inheritedOrientation?: string
): { id: string; file: string; props: Partial<FurnitureAsset> }[] {
  const assets: { id: string; file: string; props: Partial<FurnitureAsset> }[] = [];

  if (member.type === 'asset' && member.id && member.file) {
    assets.push({
      id: member.id,
      file: `${basePath}/${member.file}`,
      props: {
        name: parentManifest.name,
        category: parentManifest.category,
        width: member.width ?? 16,
        height: member.height ?? 32,
        footprintW: member.footprintW ?? 1,
        footprintH: member.footprintH ?? 1,
        orientation: member.orientation ?? inheritedOrientation,
        canPlaceOnWalls: parentManifest.canPlaceOnWalls,
        canPlaceOnSurfaces: parentManifest.canPlaceOnSurfaces,
        backgroundTiles: parentManifest.backgroundTiles,
        state: member.state,
        frame: member.frame,
        mirrorSide: member.mirrorSide,
      },
    });
  } else if (member.type === 'group' && member.members) {
    // Propagate orientation from group to children
    const orientation = member.orientation ?? inheritedOrientation;
    for (const child of member.members) {
      assets.push(...extractAssetsFromManifest(child, basePath, parentManifest, orientation));
    }
  }

  return assets;
}

/**
 * Load all furniture assets from the furniture directory.
 * Each furniture type has a manifest.json describing its assets.
 */
export async function loadFurnitureAssets(): Promise<Map<string, FurnitureAsset>> {
  const furnitureMap = new Map<string, FurnitureAsset>();

  // List of all furniture directories
  const furnitureDirs = [
    'BIN',
    'BOOKSHELF',
    'CACTUS',
    'CLOCK',
    'COFFEE',
    'COFFEE_TABLE',
    'CUSHIONED_BENCH',
    'CUSHIONED_CHAIR',
    'DESK',
    'DOUBLE_BOOKSHELF',
    'HANGING_PLANT',
    'LARGE_PAINTING',
    'LARGE_PLANT',
    'PC',
    'PLANT',
    'PLANT_2',
    'POT',
    'SMALL_PAINTING',
    'SMALL_PAINTING_2',
    'SMALL_TABLE',
    'SOFA',
    'TABLE_FRONT',
    'WHITEBOARD',
    'WOODEN_BENCH',
    'WOODEN_CHAIR',
  ];

  // Load all manifests in parallel
  const manifestPromises = furnitureDirs.map(async (dir) => {
    const basePath = `${ASSET_BASE_PATH}/furniture/${dir}`;
    try {
      const response = await fetch(`${basePath}/manifest.json`);
      if (!response.ok) return null;
      const manifest: FurnitureManifest = await response.json();
      return { dir, basePath, manifest };
    } catch {
      console.warn(`Failed to load manifest for ${dir}`);
      return null;
    }
  });

  const manifests = await Promise.all(manifestPromises);

  // Collect all assets to load
  const assetsToLoad: { id: string; file: string; props: Partial<FurnitureAsset> }[] = [];

  for (const result of manifests) {
    if (!result) continue;
    const { basePath, manifest } = result;

    if (manifest.type === 'asset' && manifest.file) {
      // Single asset
      assetsToLoad.push({
        id: manifest.id,
        file: `${basePath}/${manifest.file}`,
        props: {
          name: manifest.name,
          category: manifest.category,
          width: manifest.width ?? 16,
          height: manifest.height ?? 32,
          footprintW: manifest.footprintW ?? 1,
          footprintH: manifest.footprintH ?? 1,
          orientation: manifest.orientation,
          canPlaceOnWalls: manifest.canPlaceOnWalls,
          canPlaceOnSurfaces: manifest.canPlaceOnSurfaces,
          backgroundTiles: manifest.backgroundTiles,
        },
      });
    } else if (manifest.type === 'group' && manifest.members) {
      // Group with members
      for (const member of manifest.members) {
        assetsToLoad.push(...extractAssetsFromManifest(member, basePath, manifest));
      }
    }
  }

  // Load all images in parallel
  const loadPromises = assetsToLoad.map(async ({ id, file, props }) => {
    try {
      const image = await loadImage(file);
      return { id, image, props };
    } catch {
      console.warn(`Failed to load furniture image: ${file}`);
      return null;
    }
  });

  const loadedAssets = await Promise.all(loadPromises);

  // Add loaded assets to map
  for (const result of loadedAssets) {
    if (!result) continue;
    const { id, image, props } = result;
    furnitureMap.set(id, {
      id,
      name: props.name ?? id,
      category: props.category ?? 'misc',
      image,
      width: props.width ?? image.width,
      height: props.height ?? image.height,
      footprintW: props.footprintW ?? 1,
      footprintH: props.footprintH ?? 1,
      orientation: props.orientation,
      canPlaceOnWalls: props.canPlaceOnWalls,
      canPlaceOnSurfaces: props.canPlaceOnSurfaces,
      backgroundTiles: props.backgroundTiles,
      state: props.state,
      frame: props.frame,
      mirrorSide: props.mirrorSide,
    });
  }

  return furnitureMap;
}

// ── Main Entry Point ────────────────────────────────────────────────

/**
 * Load all office assets in parallel.
 * This is the main entry point for asset loading.
 */
export async function loadAllAssets(): Promise<OfficeAssets> {
  const [characters, floors, walls, furniture] = await Promise.all([
    loadCharacterSprites(),
    loadFloorSprites(),
    loadWallSprites(),
    loadFurnitureAssets(),
  ]);

  return {
    characters,
    floors,
    walls,
    furniture,
    loaded: true,
  };
}

// ── Character Direction & Animation Helpers ─────────────────────────

/**
 * Character direction row indices in sprite sheet
 */
export const CharacterDirection = {
  DOWN: 0,
  UP: 1,
  RIGHT: 2,
  LEFT: 2, // Use RIGHT row, but flip horizontally when rendering
} as const;

export type CharacterDirectionType = (typeof CharacterDirection)[keyof typeof CharacterDirection];

/**
 * Character animation frame ranges
 */
export const CharacterAnimation = {
  WALK: { start: 0, end: 2 },
  TYPE: { start: 3, end: 4 },
  READ: { start: 5, end: 6 },
} as const;

export type CharacterAnimationType = keyof typeof CharacterAnimation;

/**
 * Check if direction requires horizontal flip (LEFT direction)
 */
export function needsHorizontalFlip(direction: 'DOWN' | 'UP' | 'LEFT' | 'RIGHT'): boolean {
  return direction === 'LEFT';
}

// ── Preloading & Caching ────────────────────────────────────────

/** Cached character sprites for preloadAllCharacters */
let cachedCharacterSprites: CharacterSpriteSheet[] | null = null;

/**
 * Preload all character sprites and cache them.
 * This is a convenience function for components that need sprites ready before rendering.
 */
export async function preloadAllCharacters(): Promise<CharacterSpriteSheet[]> {
  if (cachedCharacterSprites) {
    return cachedCharacterSprites;
  }
  cachedCharacterSprites = await loadCharacterSprites();
  return cachedCharacterSprites;
}

/**
 * Get cached character sprites (returns null if not preloaded).
 */
export function getCachedCharacterSprites(): CharacterSpriteSheet[] | null {
  return cachedCharacterSprites;
}

/**
 * Clear cached character sprites.
 */
export function clearCachedCharacterSprites(): void {
  cachedCharacterSprites = null;
}
