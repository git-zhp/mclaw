import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockIsPackagedGetter, mockResolveRuntimeExecutablePath, mockResolveNodeExecutablePath } = vi.hoisted(() => ({
  mockIsPackagedGetter: { value: false },
  mockResolveRuntimeExecutablePath: vi.fn<() => string>(),
  mockResolveNodeExecutablePath: vi.fn<() => string>(),
}));

vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return mockIsPackagedGetter.value;
    },
  },
}));

vi.mock('../../electron/gateway/runtime-path', () => ({
  resolveRuntimeExecutablePath: mockResolveRuntimeExecutablePath,
  resolveNodeExecutablePath: mockResolveNodeExecutablePath,
}));

vi.mock('../../electron/utils/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

describe('resolveGatewayLaunchSpec', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockIsPackagedGetter.value = false;
    Object.defineProperty(process, 'execPath', {
      value: '/Applications/MClaw.app/Contents/MacOS/MClaw',
      configurable: true,
    });
  });

  it('prefers openclaw runtime when available', async () => {
    mockResolveRuntimeExecutablePath.mockReturnValue('/tmp/openclaw-runtime');
    const { resolveGatewayLaunchSpec } = await import('../../electron/gateway/process-launcher');
    const result = resolveGatewayLaunchSpec('/tmp/openclaw/openclaw.mjs', ['gateway', '--port', '18789']);
    expect(result).toEqual({
      executablePath: '/tmp/openclaw-runtime',
      spawnArgs: ['gateway', '--port', '18789'],
      envPatch: {},
    });
  });

  it('falls back to node when runtime is missing', async () => {
    mockResolveRuntimeExecutablePath.mockImplementation(() => {
      throw new Error('runtime missing');
    });
    mockResolveNodeExecutablePath.mockReturnValue('/tmp/node');
    const { resolveGatewayLaunchSpec } = await import('../../electron/gateway/process-launcher');
    const result = resolveGatewayLaunchSpec('/tmp/openclaw/openclaw.mjs', ['gateway', '--port', '18789']);
    expect(result).toEqual({
      executablePath: '/tmp/node',
      spawnArgs: ['/tmp/openclaw/openclaw.mjs', 'gateway', '--port', '18789'],
      envPatch: {},
    });
  });

  it('falls back to packaged electron as node when bundled runtimes are missing', async () => {
    mockIsPackagedGetter.value = true;
    mockResolveRuntimeExecutablePath.mockImplementation(() => {
      throw new Error('runtime missing');
    });
    mockResolveNodeExecutablePath.mockImplementation(() => {
      throw new Error('node missing');
    });
    const { resolveGatewayLaunchSpec } = await import('../../electron/gateway/process-launcher');
    const result = resolveGatewayLaunchSpec('/tmp/openclaw/openclaw.mjs', ['gateway', '--port', '18789']);
    expect(result).toEqual({
      executablePath: '/Applications/MClaw.app/Contents/MacOS/MClaw',
      spawnArgs: ['/tmp/openclaw/openclaw.mjs', 'gateway', '--port', '18789'],
      envPatch: {
        ELECTRON_RUN_AS_NODE: '1',
      },
    });
  });
});
