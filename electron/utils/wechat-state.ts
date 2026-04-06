import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { OPENCLAW_WECHAT_CHANNEL_TYPE, normalizeOpenClawAccountId } from './channel-alias';

const CURRENT_OPENCLAW_HOME = join(homedir(), '.mclaw-app');
const LEGACY_OPENCLAW_HOME = join(homedir(), '.openclaw');
const PRIMARY_WECHAT_STATE_DIR = join(CURRENT_OPENCLAW_HOME, OPENCLAW_WECHAT_CHANNEL_TYPE);
const LEGACY_WECHAT_STATE_DIR = join(LEGACY_OPENCLAW_HOME, OPENCLAW_WECHAT_CHANNEL_TYPE);
const WECHAT_STATE_DIRS = [PRIMARY_WECHAT_STATE_DIR, LEGACY_WECHAT_STATE_DIR] as const;

function resolveAccountIndexPath(stateDir: string): string {
  return join(stateDir, 'accounts.json');
}

function resolveAccountsDir(stateDir: string): string {
  return join(stateDir, 'accounts');
}

async function readIndexedAccountIds(stateDir: string): Promise<string[]> {
  try {
    const raw = await readFile(resolveAccountIndexPath(stateDir), 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .map((entry) => normalizeOpenClawAccountId(entry))
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function readAccountIdsFromFiles(stateDir: string): Promise<string[]> {
  try {
    const entries = await readdir(resolveAccountsDir(stateDir), { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => name.endsWith('.json') && !name.endsWith('.sync.json') && !name.endsWith('-context-tokens.json'))
      .map((name) => normalizeOpenClawAccountId(name.slice(0, -5)))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function sortAccountIds(accountIds: Iterable<string>): string[] {
  return Array.from(new Set(accountIds)).sort((left, right) => {
    if (left === 'default') return -1;
    if (right === 'default') return 1;
    return left.localeCompare(right);
  });
}

async function writeAccountIndex(stateDir: string, accountIds: string[]): Promise<void> {
  await mkdir(stateDir, { recursive: true });
  await writeFile(resolveAccountIndexPath(stateDir), JSON.stringify(sortAccountIds(accountIds), null, 2), 'utf-8');
}

export function resolveWeChatConfigPath(): string {
  const envPath = process.env.OPENCLAW_CONFIG?.trim();
  if (envPath) {
    return envPath;
  }
  const primaryConfigPath = join(CURRENT_OPENCLAW_HOME, '.openclaw', 'openclaw.json');
  if (existsSync(primaryConfigPath)) {
    return primaryConfigPath;
  }
  return join(LEGACY_OPENCLAW_HOME, 'openclaw.json');
}

export async function listPersistedWeChatAccountIds(): Promise<string[]> {
  const indexedAccountIds = await Promise.all(WECHAT_STATE_DIRS.map((stateDir) => readIndexedAccountIds(stateDir)));
  const fileAccountIds = await Promise.all(WECHAT_STATE_DIRS.map((stateDir) => readAccountIdsFromFiles(stateDir)));
  const allAccountIds = [...indexedAccountIds.flat(), ...fileAccountIds.flat()]
    .filter((id) => !id.endsWith('-context-tokens'));
  return sortAccountIds(allAccountIds);
}

export async function savePersistedWeChatAccountState(rawAccountId: string, payload: {
  token: string;
  baseUrl?: string;
  userId?: string;
}): Promise<string> {
  const accountId = normalizeOpenClawAccountId(rawAccountId);
  const data = {
    token: payload.token.trim(),
    savedAt: new Date().toISOString(),
    ...(payload.baseUrl?.trim() ? { baseUrl: payload.baseUrl.trim() } : {}),
    ...(payload.userId?.trim() ? { userId: payload.userId.trim() } : {}),
  };

  for (const stateDir of WECHAT_STATE_DIRS) {
    const accountsDir = resolveAccountsDir(stateDir);
    await mkdir(accountsDir, { recursive: true });
    const filePath = join(accountsDir, `${accountId}.json`);
    await writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
    try {
      await chmod(filePath, 0o600);
    } catch {
    }

    const existingAccountIds = await readIndexedAccountIds(stateDir);
    if (!existingAccountIds.includes(accountId)) {
      await writeAccountIndex(stateDir, [...existingAccountIds, accountId]);
    }
  }

  return accountId;
}

export async function clearPersistedWeChatState(): Promise<void> {
  await Promise.all(WECHAT_STATE_DIRS.map((stateDir) => rm(stateDir, { recursive: true, force: true })));
}
