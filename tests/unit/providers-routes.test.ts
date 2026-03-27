import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';

const sendJsonMock = vi.fn();
const getAccountMock = vi.fn();
const deleteAccountMock = vi.fn();
const getDefaultAccountIdMock = vi.fn();
const listAccountsMock = vi.fn();
const setDefaultAccountMock = vi.fn();
const syncDeletedProviderToRuntimeMock = vi.fn();
const syncDefaultProviderToRuntimeMock = vi.fn();
const providerAccountToConfigMock = vi.fn();

vi.mock('@electron/api/route-utils', () => ({
  parseJsonBody: vi.fn(),
  sendJson: (...args: unknown[]) => sendJsonMock(...args),
}));

vi.mock('@electron/services/providers/provider-service', () => ({
  getProviderService: () => ({
    getAccount: getAccountMock,
    deleteAccount: deleteAccountMock,
    getDefaultAccountId: getDefaultAccountIdMock,
    listAccounts: listAccountsMock,
    setDefaultAccount: setDefaultAccountMock,
  }),
}));

vi.mock('@electron/services/providers/provider-runtime-sync', () => ({
  syncDefaultProviderToRuntime: (...args: unknown[]) => syncDefaultProviderToRuntimeMock(...args),
  syncDeletedProviderApiKeyToRuntime: vi.fn(),
  syncDeletedProviderToRuntime: (...args: unknown[]) => syncDeletedProviderToRuntimeMock(...args),
  syncProviderApiKeyToRuntime: vi.fn(),
  syncSavedProviderToRuntime: vi.fn(),
  syncUpdatedProviderToRuntime: vi.fn(),
}));

vi.mock('@electron/services/providers/provider-store', () => ({
  providerAccountToConfig: (...args: unknown[]) => providerAccountToConfigMock(...args),
}));

vi.mock('@electron/services/providers/provider-validation', () => ({
  validateApiKeyWithProvider: vi.fn(),
}));

vi.mock('@electron/utils/provider-registry', () => ({
  getProviderConfig: vi.fn(),
}));

vi.mock('@electron/utils/device-oauth', () => ({
  deviceOAuthManager: { startFlow: vi.fn(), exchangeCode: vi.fn() },
}));

vi.mock('@electron/utils/browser-oauth', () => ({
  browserOAuthManager: { startFlow: vi.fn() },
}));

vi.mock('@electron/utils/logger', () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

describe('handleProviderRoutes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDefaultAccountIdMock.mockResolvedValue(null);
    listAccountsMock.mockResolvedValue([]);
    setDefaultAccountMock.mockResolvedValue(undefined);
    syncDefaultProviderToRuntimeMock.mockResolvedValue(undefined);
    providerAccountToConfigMock.mockImplementation((account) => account);
  });

  it('returns an error when deleting a provider account fails', async () => {
    const account = {
      id: 'custom-1234',
      vendorId: 'custom',
      label: 'Llm',
      authMode: 'api_key',
    };
    getAccountMock.mockResolvedValue(account);
    deleteAccountMock.mockResolvedValue(false);

    const { handleProviderRoutes } = await import('@electron/api/routes/providers');

    const handled = await handleProviderRoutes(
      { method: 'DELETE' } as IncomingMessage,
      {} as ServerResponse,
      new URL('http://127.0.0.1:3210/api/provider-accounts/custom-1234'),
      {} as never,
    );

    expect(handled).toBe(true);
    expect(deleteAccountMock).toHaveBeenCalledWith('custom-1234');
    expect(syncDeletedProviderToRuntimeMock).not.toHaveBeenCalled();
    expect(sendJsonMock).toHaveBeenCalledWith(
      expect.anything(),
      500,
      expect.objectContaining({
        success: false,
        error: 'Error: Failed to delete provider account',
      }),
    );
  });
});
