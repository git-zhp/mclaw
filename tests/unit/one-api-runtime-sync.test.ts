import { beforeEach, describe, expect, it, vi } from 'vitest';

const hostApiFetchMock = vi.fn();
const getApiBaseURLMock = vi.fn();

vi.mock('@/lib/host-api', () => ({
  hostApiFetch: (...args: unknown[]) => hostApiFetchMock(...args),
}));

vi.mock('@/lib/one-api', () => ({
  oneAPIService: {
    getApiBaseURL: () => getApiBaseURLMock(),
  },
}));

describe('syncOneApiSelectionToRuntime', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getApiBaseURLMock.mockReturnValue('http://192.168.1.180:3001/v1');
  });

  it('creates a custom runtime account and sets it as default', async () => {
    hostApiFetchMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (url === '/api/provider-accounts/oneapi01-runtime' && !options?.method) {
        return null;
      }
      if (url === '/api/provider-accounts/default' && !options?.method) {
        return { accountId: 'openai' };
      }
      return { success: true };
    });

    const { syncOneApiSelectionToRuntime } = await import('@/lib/one-api/runtime-sync');

    await syncOneApiSelectionToRuntime({
      model: 'ep-20260301122637-lq9flep-20260327162830-vcjfk',
      apiKey: 'sk-test',
    });

    expect(hostApiFetchMock).toHaveBeenCalledWith('/api/provider-accounts/oneapi01-runtime');
    expect(hostApiFetchMock).toHaveBeenCalledWith(
      '/api/provider-accounts',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(String),
      }),
    );
    const createPayload = JSON.parse(hostApiFetchMock.mock.calls[1][1].body as string) as {
      account: {
        vendorId: string;
        baseUrl: string;
        apiProtocol: string;
        model: string;
      };
      apiKey: string;
    };
    expect(createPayload.account.vendorId).toBe('custom');
    expect(createPayload.account.baseUrl).toBe('http://192.168.1.180:3001/v1');
    expect(createPayload.account.apiProtocol).toBe('openai-completions');
    expect(createPayload.account.model).toBe('ep-20260301122637-lq9flep-20260327162830-vcjfk');
    expect(createPayload.apiKey).toBe('sk-test');
    expect(hostApiFetchMock).toHaveBeenCalledWith(
      '/api/provider-accounts/default',
      expect.objectContaining({
        method: 'PUT',
      }),
    );
    const defaultPayload = JSON.parse(hostApiFetchMock.mock.calls[2][1].body as string) as {
      accountId: string;
      pinMainAgentModel: boolean;
    };
    expect(defaultPayload).toEqual({
      accountId: 'oneapi01-runtime',
      pinMainAgentModel: true,
    });
  });

  it('updates the existing runtime account and avoids resetting default unnecessarily', async () => {
    hostApiFetchMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (url === '/api/provider-accounts/oneapi01-runtime' && !options?.method) {
        return {
          id: 'oneapi01-runtime',
          vendorId: 'custom',
          label: 'One-API',
          authMode: 'api_key',
          baseUrl: 'http://192.168.1.180:3001/v1',
          apiProtocol: 'openai-completions',
          model: 'old-model',
          enabled: true,
          isDefault: false,
          createdAt: '2026-03-01T00:00:00.000Z',
          updatedAt: '2026-03-01T00:00:00.000Z',
        };
      }
      if (url === '/api/provider-accounts/default' && !options?.method) {
        return { accountId: 'oneapi01-runtime' };
      }
      return { success: true };
    });

    const { syncOneApiSelectionToRuntime } = await import('@/lib/one-api/runtime-sync');

    await syncOneApiSelectionToRuntime({
      model: 'new-model',
      apiKey: 'sk-updated',
    });

    expect(hostApiFetchMock).toHaveBeenCalledWith(
      '/api/provider-accounts/oneapi01-runtime',
      expect.objectContaining({
        method: 'PUT',
        body: expect.any(String),
      }),
    );
    const updatePayload = JSON.parse(hostApiFetchMock.mock.calls[1][1].body as string) as {
      updates: {
        model: string;
        baseUrl: string;
      };
      apiKey: string;
    };
    expect(updatePayload.updates.model).toBe('new-model');
    expect(updatePayload.updates.baseUrl).toBe('http://192.168.1.180:3001/v1');
    expect(updatePayload.apiKey).toBe('sk-updated');
    expect(hostApiFetchMock).toHaveBeenCalledWith(
      '/api/provider-accounts/default',
      expect.objectContaining({ method: 'PUT' }),
    );
    const defaultPayload = JSON.parse(hostApiFetchMock.mock.calls[2][1].body as string) as {
      accountId: string;
      pinMainAgentModel: boolean;
    };
    expect(defaultPayload).toEqual({
      accountId: 'oneapi01-runtime',
      pinMainAgentModel: true,
    });
  });
});
