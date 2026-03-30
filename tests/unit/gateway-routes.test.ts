import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';

const parseJsonBodyMock = vi.fn();
const sendJsonMock = vi.fn();
const getSettingMock = vi.fn();

vi.mock('@electron/api/route-utils', () => ({
  parseJsonBody: (...args: unknown[]) => parseJsonBodyMock(...args),
  sendJson: (...args: unknown[]) => sendJsonMock(...args),
}));

vi.mock('@electron/utils/store', () => ({
  getSetting: (...args: unknown[]) => getSettingMock(...args),
}));

describe('handleGatewayRoutes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getSettingMock.mockResolvedValue('token');
  });

  it('retries media sends without model when gateway rejects the extra param', async () => {
    parseJsonBodyMock.mockResolvedValue({
      sessionKey: 'agent:main:main',
      message: 'hello',
      idempotencyKey: 'id-1',
      model: 'ep-20260301122637-lq9flep-20260327162830-vcjfk',
      media: [],
    });

    const rpcMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("invalid chat.send params: at root: unexpected property 'model'"))
      .mockResolvedValueOnce({ runId: 'retry-ok' });

    const { handleGatewayRoutes } = await import('@electron/api/routes/gateway');

    const handled = await handleGatewayRoutes(
      { method: 'POST' } as IncomingMessage,
      {} as ServerResponse,
      new URL('http://127.0.0.1:3210/api/chat/send-with-media'),
      {
        gatewayManager: {
          rpc: rpcMock,
        },
      } as never,
    );

    expect(handled).toBe(true);
    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[0]?.[1]).toMatchObject({
      sessionKey: 'agent:main:main',
      message: 'hello',
      model: 'ep-20260301122637-lq9flep-20260327162830-vcjfk',
    });
    expect(rpcMock.mock.calls[1]?.[1]).toMatchObject({
      sessionKey: 'agent:main:main',
      message: 'hello',
      deliver: false,
      idempotencyKey: 'id-1',
    });
    expect((rpcMock.mock.calls[1]?.[1] as { model?: unknown })?.model).toBeUndefined();
    expect(sendJsonMock).toHaveBeenCalledWith(expect.anything(), 200, {
      success: true,
      result: { runId: 'retry-ok' },
    });
  });
});
