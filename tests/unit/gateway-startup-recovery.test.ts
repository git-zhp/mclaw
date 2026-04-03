import { describe, expect, it } from 'vitest';
import { getGatewayStartupRecoveryAction, isTransientGatewayStartError } from '@electron/gateway/startup-recovery';

describe('gateway startup recovery', () => {
  it('treats gateway token mismatch as transient so startup can self-heal', () => {
    const error = new Error('unauthorized: gateway token mismatch (provide gateway auth token)');

    expect(isTransientGatewayStartError(error)).toBe(true);
    expect(getGatewayStartupRecoveryAction({
      startupError: error,
      startupStderrLines: [],
      configRepairAttempted: false,
      attempt: 1,
      maxAttempts: 3,
    })).toBe('retry');
  });
});
