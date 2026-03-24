/**
 * Path Utilities
 * Cross-platform path resolution helpers
 */
import { app } from 'electron';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync, mkdirSync, readFileSync, realpathSync, readdirSync } from 'fs';
import { logger } from './logger';

export {
  quoteForCmd,
  needsWinShell,
  prepareWinSpawn,
  normalizeNodeRequirePathForNodeOptions,
  appendNodeRequireToNodeOptions,
} from './win-shell';

/**
 * Expand ~ to home directory
 */
export function expandPath(path: string): string {
  if (path.startsWith('~')) {
    return path.replace('~', homedir());
  }
  return path;
}

/**
 * Get OpenClaw config directory
 */
export function getOpenClawConfigDir(): string {
  return join(homedir(), '.mclaw-app');
}

/**
 * Get OpenClaw skills directory
 */
export function getOpenClawSkillsDir(): string {
  return join(getOpenClawConfigDir(), '.openclaw', 'skills');
}

/**
 * Get MClaw config directory
 */
export function getMClawConfigDir(): string {
  return join(homedir(), '.clawx');
}

/**
 * Get MClaw logs directory
 */
export function getLogsDir(): string {
  return join(app.getPath('userData'), 'logs');
}

/**
 * Get MClaw data directory
 */
export function getDataDir(): string {
  return app.getPath('userData');
}

/**
 * Ensure directory exists
 */
export function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

/**
 * Get resources directory (for bundled assets)
 */
export function getResourcesDir(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'resources');
  }
  return join(__dirname, '../../resources');
}

/**
 * Get preload script path
 */
export function getPreloadPath(): string {
  return join(__dirname, '../preload/index.js');
}

/**
 * Get OpenClaw package directory
 * - Production (packaged): from resources/openclaw (copied by electron-builder extraResources)
 * - Development: from node_modules/openclaw
 */
export function getOpenClawDir(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'openclaw');
  }
  // Development: use node_modules/openclaw
  return join(__dirname, '../../node_modules/openclaw');
}

/**
 * Get OpenClaw package directory resolved to a real path.
 * Useful when consumers need deterministic module resolution under pnpm symlinks.
 */
export function getOpenClawResolvedDir(): string {
  const dir = getOpenClawDir();
  if (!existsSync(dir)) {
    return dir;
  }
  try {
    return realpathSync(dir);
  } catch {
    return dir;
  }
}

/**
 * Get OpenClaw entry script path (openclaw.mjs)
 */
export function getOpenClawEntryPath(): string {
  return join(getOpenClawDir(), 'openclaw.mjs');
}

/**
 * Get ClawHub CLI entry script path (clawdhub.js)
 */
export function getClawHubCliEntryPath(): string {
  return join(app.getAppPath(), 'node_modules', 'clawhub', 'bin', 'clawdhub.js');
}

/**
 * Get ClawHub CLI binary path (node_modules/.bin)
 */
export function getClawHubCliBinPath(): string {
  const binName = process.platform === 'win32' ? 'clawhub.cmd' : 'clawhub';
  return join(app.getAppPath(), 'node_modules', '.bin', binName);
}

/**
 * Get SkillHub CLI binary path (国内镜像加速)
 * SkillHub CLI 安装后通常位于:
 * - macOS/Linux: ~/.local/bin/skillhub 或 /usr/local/bin/skillhub
 * - Windows: %USERPROFILE%\.local\bin\skillhub.exe
 */
export function getSkillHubCliBinPath(): string | null {
  const candidates: string[] = [];

  if (process.platform === 'win32') {
    candidates.push(
      join(homedir(), '.local', 'bin', 'skillhub.exe'),
      join(homedir(), 'AppData', 'Local', 'skillhub', 'skillhub.exe'),
    );
  } else {
    candidates.push(
      join(homedir(), '.local', 'bin', 'skillhub'),
      '/usr/local/bin/skillhub',
      '/opt/homebrew/bin/skillhub',
    );
  }

  for (const path of candidates) {
    if (existsSync(path)) {
      return path;
    }
  }

  return null;
}

/**
 * Get bundled SkillHub CLI script path (from node_modules)
 */
export function getBundledSkillHubPath(): string | null {
  const appPath = app.getAppPath();

  // Try common locations first (npm-style + dev fallback)
  const candidates = [
    join(process.resourcesPath, 'skillhub', 'index.js'),
    join(appPath, 'node_modules', 'skillhub', 'dist', 'index.js'),
    join(appPath, 'node_modules', 'skillhub', 'bin', 'skillhub.js'),
    join(__dirname, '../../node_modules/skillhub/dist/index.js'),
    join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'skillhub', 'dist', 'index.js'),
    join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'skillhub', 'bin', 'skillhub.js'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  // pnpm layout fallback: node_modules/.pnpm/skillhub@.../node_modules/skillhub/dist/index.js
  const pnpmDirs = [
    join(appPath, 'node_modules', '.pnpm'),
    join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', '.pnpm'),
  ];
  for (const pnpmDir of pnpmDirs) {
    if (!existsSync(pnpmDir)) continue;
    try {
      const entries = readdirSync(pnpmDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (!entry.name.startsWith('skillhub@')) continue;
        const distPath = join(pnpmDir, entry.name, 'node_modules', 'skillhub', 'dist', 'index.js');
        if (existsSync(distPath)) return distPath;
        const binPath = join(pnpmDir, entry.name, 'node_modules', 'skillhub', 'bin', 'skillhub.js');
        if (existsSync(binPath)) return binPath;
      }
    } catch {
      continue;
    }
  }

  return null;
}

/**
 * Check if SkillHub CLI is available
 */
export function isSkillHubCliAvailable(): boolean {
  return getSkillHubCliBinPath() !== null || getBundledSkillHubPath() !== null;
}

/**
 * Check if OpenClaw package exists
 */
export function isOpenClawPresent(): boolean {
  const dir = getOpenClawDir();
  const pkgJsonPath = join(dir, 'package.json');
  return existsSync(dir) && existsSync(pkgJsonPath);
}

/**
 * Check if OpenClaw is built (has dist folder)
 * For the npm package, this should always be true since npm publishes the built dist.
 */
export function isOpenClawBuilt(): boolean {
  const dir = getOpenClawDir();
  const distDir = join(dir, 'dist');
  const hasDist = existsSync(distDir);
  return hasDist;
}

/**
 * Get OpenClaw status for environment check
 */
export interface OpenClawStatus {
  packageExists: boolean;
  isBuilt: boolean;
  entryPath: string;
  dir: string;
  version?: string;
}

export function getOpenClawStatus(): OpenClawStatus {
  const dir = getOpenClawDir();
  let version: string | undefined;

  // Try to read version from package.json
  try {
    const pkgPath = join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      version = pkg.version;
    }
  } catch {
    // Ignore version read errors
  }

  const status: OpenClawStatus = {
    packageExists: isOpenClawPresent(),
    isBuilt: isOpenClawBuilt(),
    entryPath: getOpenClawEntryPath(),
    dir,
    version,
  };

  logger.info('OpenClaw status:', status);
  return status;
}
