import { describe, expect, it } from 'vitest';
import {
  calculateStartupProgress,
  getConfiguredProviderItems,
  getPreferredProviderLabel,
  resolveLocalizedText,
  type ProviderSnapshotLike,
  type StartupTaskState,
} from '@/lib/startup';

describe('startup utilities', () => {
  it('resolves localized text with language fallback', () => {
    expect(resolveLocalizedText({ zh: '你好', en: 'hello' }, 'zh-CN')).toBe('你好');
    expect(resolveLocalizedText({ zh: '你好', en: 'hello' }, 'fr-FR')).toBe('hello');
    expect(resolveLocalizedText('plain text', 'ja')).toBe('plain text');
  });

  it('calculates progress with running task weight', () => {
    const tasks: StartupTaskState[] = [
      { id: 'settings', label: 'A', status: 'success', detail: null, durationMs: 10 },
      { id: 'openclaw', label: 'B', status: 'running', detail: null, durationMs: null },
      { id: 'gateway', label: 'C', status: 'pending', detail: null, durationMs: null },
      { id: 'network', label: 'D', status: 'pending', detail: null, durationMs: null },
      { id: 'auth', label: 'E', status: 'pending', detail: null, durationMs: null },
      { id: 'preload', label: 'F', status: 'pending', detail: null, durationMs: null },
    ];

    expect(calculateStartupProgress(tasks)).toBe(25);
  });

  it('prefers configured default provider label', () => {
    const snapshot: ProviderSnapshotLike = {
      accounts: [
        {
          id: 'openai-main',
          vendorId: 'openai',
          label: 'OpenAI Main',
          authMode: 'api_key',
          enabled: true,
          isDefault: true,
          createdAt: '2026-03-26T00:00:00.000Z',
          updatedAt: '2026-03-26T00:00:00.000Z',
        },
        {
          id: 'ollama-local',
          vendorId: 'ollama',
          label: 'Local Ollama',
          authMode: 'local',
          enabled: true,
          isDefault: false,
          createdAt: '2026-03-26T00:00:00.000Z',
          updatedAt: '2026-03-26T00:00:00.000Z',
        },
      ],
      statuses: [
        {
          id: 'openai-main',
          type: 'openai',
          name: 'OpenAI Main',
          baseUrl: 'https://api.openai.com',
          enabled: true,
          model: '',
          fallbackModels: [],
          fallbackProviderIds: [],
          headers: {},
          hasKey: true,
          keyMasked: '***',
          createdAt: '2026-03-26T00:00:00.000Z',
          updatedAt: '2026-03-26T00:00:00.000Z',
        },
      ],
      vendors: [
        {
          id: 'openai',
          name: 'OpenAI',
          authModes: ['api_key'],
          defaultBaseUrl: 'https://api.openai.com',
          supportsMultipleAccounts: true,
          supportsApiProtocol: true,
        },
        {
          id: 'ollama',
          name: 'Ollama',
          authModes: ['local'],
          defaultBaseUrl: 'http://127.0.0.1:11434',
          supportsMultipleAccounts: false,
          supportsApiProtocol: false,
        },
      ],
      defaultAccountId: 'openai-main',
    };

    expect(getConfiguredProviderItems(snapshot)).toHaveLength(2);
    expect(getPreferredProviderLabel(snapshot)).toBe('OpenAI Main');
  });
});
