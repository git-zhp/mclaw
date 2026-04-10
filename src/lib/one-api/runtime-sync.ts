import { hostApiFetch } from '@/lib/host-api';
import type { ProviderAccount } from '@/lib/providers';
import { oneAPIService } from '@/lib/one-api';

const ONE_API_RUNTIME_ACCOUNT_ID = 'oneapi01-runtime';
const ONE_API_RUNTIME_LABEL = 'One-API';

type SyncOptions = {
  model: string;
  apiKey: string;
};

function buildRuntimeAccount(model: string, createdAt: string): ProviderAccount {
  const now = new Date().toISOString();
  return {
    id: ONE_API_RUNTIME_ACCOUNT_ID,
    vendorId: 'custom',
    label: ONE_API_RUNTIME_LABEL,
    authMode: 'api_key',
    baseUrl: oneAPIService.getApiBaseURL(),
    apiProtocol: 'openai-completions',
    model,
    enabled: true,
    isDefault: false,
    createdAt,
    updatedAt: now,
  };
}

function hasRuntimeAccountChanges(existing: ProviderAccount, next: ProviderAccount): boolean {
  return existing.label !== next.label
    || existing.authMode !== next.authMode
    || existing.baseUrl !== next.baseUrl
    || existing.apiProtocol !== next.apiProtocol
    || existing.model !== next.model
    || existing.enabled !== next.enabled;
}

export async function syncOneApiSelectionToRuntime({ model, apiKey }: SyncOptions): Promise<void> {
  const trimmedModel = model.trim();
  const trimmedApiKey = apiKey.trim();
  if (!trimmedModel || !trimmedApiKey) {
    throw new Error('One-API runtime sync requires both model and token');
  }

  const existingAccount = await hostApiFetch<ProviderAccount | null>(
    `/api/provider-accounts/${encodeURIComponent(ONE_API_RUNTIME_ACCOUNT_ID)}`,
  );
  const nextAccount = buildRuntimeAccount(trimmedModel, existingAccount?.createdAt || new Date().toISOString());
  const shouldUpdateAccount = !existingAccount || hasRuntimeAccountChanges(existingAccount, nextAccount);

  if (!existingAccount) {
    const createResult = await hostApiFetch<{ success: boolean; error?: string }>('/api/provider-accounts', {
      method: 'POST',
      body: JSON.stringify({
        account: nextAccount,
        apiKey: trimmedApiKey,
        skipGatewayRefresh: true,
      }),
    });
    if (!createResult.success) {
      throw new Error(createResult.error || 'Failed to create One-API runtime account');
    }
  } else if (shouldUpdateAccount) {
    const updateResult = await hostApiFetch<{ success: boolean; error?: string }>(
      `/api/provider-accounts/${encodeURIComponent(ONE_API_RUNTIME_ACCOUNT_ID)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          updates: {
            label: nextAccount.label,
            authMode: nextAccount.authMode,
            baseUrl: nextAccount.baseUrl,
            apiProtocol: nextAccount.apiProtocol,
            model: nextAccount.model,
            enabled: nextAccount.enabled,
          },
          apiKey: trimmedApiKey,
          skipGatewayRefresh: true,
        }),
      },
    );
    if (!updateResult.success) {
      throw new Error(updateResult.error || 'Failed to update One-API runtime account');
    }
  }

  const defaultResult = await hostApiFetch<{ success: boolean; error?: string }>(
    '/api/provider-accounts/default',
    {
      method: 'PUT',
      body: JSON.stringify({
        accountId: ONE_API_RUNTIME_ACCOUNT_ID,
        pinMainAgentModel: true,
        skipGatewayRefresh: true,
      }),
    },
  );
  if (!defaultResult.success) {
    throw new Error(defaultResult.error || 'Failed to set One-API runtime account as default');
  }
}
