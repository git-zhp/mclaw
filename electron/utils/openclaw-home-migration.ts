import { cp, mkdir, rename } from 'fs/promises';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { logger } from './logger';

const LEGACY_OPENCLAW_HOME = join(homedir(), '.openclaw');
const APP_OPENCLAW_HOME = join(homedir(), '.mclaw-app');
const APP_OPENCLAW_STATE = join(APP_OPENCLAW_HOME, '.openclaw');

async function copyIfMissing(source: string, target: string): Promise<boolean> {
  if (!existsSync(source) || existsSync(target)) {
    return false;
  }
  await mkdir(join(target, '..'), { recursive: true });
  await cp(source, target, { recursive: true });
  return true;
}

export async function migrateLegacyOpenClawHome(): Promise<void> {
  if (!existsSync(LEGACY_OPENCLAW_HOME)) {
    return;
  }

  if (!existsSync(APP_OPENCLAW_HOME)) {
    try {
      await rename(LEGACY_OPENCLAW_HOME, APP_OPENCLAW_HOME);
      logger.info(`Migrated OpenClaw home: ${LEGACY_OPENCLAW_HOME} -> ${APP_OPENCLAW_HOME}`);
      return;
    } catch (error) {
      logger.warn('Failed to move legacy OpenClaw home by rename, falling back to merge:', error);
    }
  }

  await mkdir(APP_OPENCLAW_HOME, { recursive: true });
  await mkdir(APP_OPENCLAW_STATE, { recursive: true });

  const changed: string[] = [];
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, 'openclaw.json'), join(APP_OPENCLAW_HOME, 'openclaw.json'))) {
    changed.push('openclaw.json');
  }
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, 'workspace'), join(APP_OPENCLAW_HOME, 'workspace'))) {
    changed.push('workspace');
  }
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, 'extensions'), join(APP_OPENCLAW_HOME, 'extensions'))) {
    changed.push('extensions');
  }
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, 'agents'), join(APP_OPENCLAW_STATE, 'agents'))) {
    changed.push('agents');
  }
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, 'skills'), join(APP_OPENCLAW_STATE, 'skills'))) {
    changed.push('skills');
  }
  if (await copyIfMissing(join(LEGACY_OPENCLAW_HOME, '.openclaw'), APP_OPENCLAW_STATE)) {
    changed.push('.openclaw');
  }

  if (changed.length > 0) {
    logger.info(`Merged legacy OpenClaw home into ${APP_OPENCLAW_HOME}: ${changed.join(', ')}`);
  }
}
