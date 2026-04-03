import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function expectPathExists(filePath: string): Promise<void> {
  await expect(access(filePath, constants.F_OK)).resolves.toBeUndefined();
}

describe('wechat-state', () => {
  let homeDir = '';

  beforeEach(async () => {
    homeDir = await import('node:fs/promises').then(({ mkdtemp }) => mkdtemp(join(tmpdir(), 'wechat-state-')));
    vi.resetModules();
    vi.doMock('node:os', async (importOriginal) => {
      const actual = await importOriginal<typeof import('node:os')>();
      return {
        ...actual,
        default: {
          ...actual,
          homedir: () => homeDir,
        },
        homedir: () => homeDir,
      };
    });
    delete process.env.OPENCLAW_CONFIG;
  });

  afterEach(async () => {
    vi.doUnmock('node:os');
    vi.resetModules();
    if (homeDir) {
      await rm(homeDir, { recursive: true, force: true });
    }
  });

  it('persists wechat account state to current and legacy directories', async () => {
    const {
      listPersistedWeChatAccountIds,
      savePersistedWeChatAccountState,
    } = await import('@electron/utils/wechat-state');

    const accountId = await savePersistedWeChatAccountState('7BFD75E1A393@im.bot', {
      token: ' token-123 ',
      baseUrl: ' https://example.com ',
      userId: ' user-1 ',
    });

    expect(accountId).toBe('7bfd75e1a393-im-bot');
    expect(await listPersistedWeChatAccountIds()).toEqual(['7bfd75e1a393-im-bot']);

    const currentFile = join(homeDir, '.mclaw-app', 'openclaw-weixin', 'accounts', `${accountId}.json`);
    const legacyFile = join(homeDir, '.openclaw', 'openclaw-weixin', 'accounts', `${accountId}.json`);
    await expectPathExists(currentFile);
    await expectPathExists(legacyFile);

    const currentPayload = JSON.parse(await readFile(currentFile, 'utf-8')) as Record<string, string>;
    const legacyPayload = JSON.parse(await readFile(legacyFile, 'utf-8')) as Record<string, string>;
    expect(currentPayload.token).toBe('token-123');
    expect(currentPayload.baseUrl).toBe('https://example.com');
    expect(currentPayload.userId).toBe('user-1');
    expect(legacyPayload).toEqual(currentPayload);
  });

  it('prefers the app-scoped config path and falls back to legacy config path', async () => {
    const { resolveWeChatConfigPath } = await import('@electron/utils/wechat-state');

    const currentConfigPath = join(homeDir, '.mclaw-app', '.openclaw', 'openclaw.json');
    const legacyConfigPath = join(homeDir, '.openclaw', 'openclaw.json');

    await mkdir(join(homeDir, '.openclaw'), { recursive: true });
    await writeFile(legacyConfigPath, '{}', 'utf-8');
    expect(resolveWeChatConfigPath()).toBe(legacyConfigPath);

    await mkdir(join(homeDir, '.mclaw-app', '.openclaw'), { recursive: true });
    await writeFile(currentConfigPath, '{}', 'utf-8');
    expect(resolveWeChatConfigPath()).toBe(currentConfigPath);
  });
});
