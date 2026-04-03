import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('wechat channel config persistence', () => {
  let homeDir = '';

  beforeEach(async () => {
    homeDir = await mkdtemp(join(tmpdir(), 'wechat-channel-config-'));
    vi.resetModules();
    vi.doMock('os', async (importOriginal) => {
      const actual = await importOriginal<typeof import('os')>();
      return {
        ...actual,
        default: {
          ...actual,
          homedir: () => homeDir,
        },
        homedir: () => homeDir,
      };
    });
  });

  afterEach(async () => {
    vi.doUnmock('os');
    vi.resetModules();
    if (homeDir) {
      await rm(homeDir, { recursive: true, force: true });
    }
  });

  it('writes a minimal channels section for wechat plugin accounts', async () => {
    const { saveChannelConfig } = await import('../../electron/utils/channel-config');

    await saveChannelConfig('wechat', { enabled: true }, '7bfd75e1a393-im-bot');

    const configPath = join(homeDir, '.mclaw-app', '.openclaw', 'openclaw.json');
    const saved = JSON.parse(await readFile(configPath, 'utf-8')) as Record<string, unknown> & {
      plugins?: {
        entries?: Record<string, { enabled?: boolean }>;
      };
      channels?: Record<string, {
        enabled?: boolean;
        defaultAccount?: string;
        channelConfigUpdatedAt?: string;
        accounts?: Record<string, { enabled?: boolean }>;
      }>;
    };

    expect(saved.plugins?.entries?.['openclaw-weixin']?.enabled).toBe(true);
    expect(saved.channels?.['openclaw-weixin']?.enabled).toBe(true);
    expect(saved.channels?.['openclaw-weixin']?.defaultAccount).toBe('7bfd75e1a393-im-bot');
    expect(saved.channels?.['openclaw-weixin']?.accounts?.['7bfd75e1a393-im-bot']?.enabled).toBe(true);
    expect(typeof saved.channels?.['openclaw-weixin']?.channelConfigUpdatedAt).toBe('string');
  });
});
