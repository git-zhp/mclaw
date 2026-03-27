import { buildProviderListItems, hasConfiguredCredentials, type ProviderListItem } from '@/lib/provider-accounts';
import type {
  ProviderAccount,
  ProviderVendorInfo,
  ProviderWithKeyInfo,
} from '@/lib/providers';
import type { LanguageCode } from '../../shared/language';

export type StartupTaskId = 'settings' | 'openclaw' | 'gateway' | 'network' | 'auth' | 'preload';

export type StartupTaskStatus = 'pending' | 'running' | 'success' | 'error';

export type LocalizedText = string | Partial<Record<LanguageCode, string>>;

export interface StartupTaskState {
  id: StartupTaskId;
  label: string;
  status: StartupTaskStatus;
  detail: string | null;
  durationMs: number | null;
}

export interface ProviderSnapshotLike {
  accounts: ProviderAccount[];
  statuses: ProviderWithKeyInfo[];
  vendors: ProviderVendorInfo[];
  defaultAccountId: string | null;
}

export function resolveLocalizedText(text: LocalizedText, language: string): string {
  if (typeof text === 'string') {
    return text;
  }

  const normalizedLanguage = language.startsWith('zh')
    ? 'zh'
    : language.startsWith('ja')
      ? 'ja'
      : 'en';

  return text[normalizedLanguage] || text.en || text.zh || text.ja || '';
}

export function calculateStartupProgress(tasks: StartupTaskState[]): number {
  if (tasks.length === 0) {
    return 0;
  }

  const completed = tasks.filter((task) => task.status === 'success').length;
  const running = tasks.some((task) => task.status === 'running') ? 0.5 : 0;
  return Math.min(100, Math.round(((completed + running) / tasks.length) * 100));
}

export function getConfiguredProviderItems(snapshot: ProviderSnapshotLike): ProviderListItem[] {
  return buildProviderListItems(
    snapshot.accounts,
    snapshot.statuses,
    snapshot.vendors,
    snapshot.defaultAccountId,
  ).filter((item) => hasConfiguredCredentials(item.account, item.status));
}

export function getPreferredProviderLabel(snapshot: ProviderSnapshotLike): string | null {
  const configuredItems = getConfiguredProviderItems(snapshot);

  if (configuredItems.length === 0) {
    return null;
  }

  const preferredItem = configuredItems.find((item) => item.account.id === snapshot.defaultAccountId) || configuredItems[0];
  return preferredItem.account.label || preferredItem.vendor?.name || preferredItem.account.vendorId;
}
