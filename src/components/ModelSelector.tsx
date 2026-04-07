/**
 * Model Selector Component
 * Dropdown for selecting AI models from One-API
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { RefreshCw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useSettingsStore } from '@/stores/settings';
import { oneAPIService } from '@/lib/one-api';
import { syncOneApiSelectionToRuntime } from '@/lib/one-api/runtime-sync';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface ModelSelectorProps {
  className?: string;
}

export function ModelSelector({ className }: ModelSelectorProps) {
  const { t } = useTranslation('chat');
  const oneApiModels = useSettingsStore((state) => state.oneApiModels);
  const selectedModel = useSettingsStore((state) => state.selectedModel);
  const setSelectedModel = useSettingsStore((state) => state.setSelectedModel);
  const setOneApiModels = useSettingsStore((state) => state.setOneApiModels);
  const oneApiUser = useSettingsStore((state) => state.oneApiUser);
  const oneApiToken = useSettingsStore((state) => state.oneApiToken);
  const oneApiModelSyncing = useSettingsStore((state) => state.oneApiModelSyncing);
  const setOneApiModelSyncing = useSettingsStore((state) => state.setOneApiModelSyncing);
  const [refreshing, setRefreshing] = useState(false);
  const autoRefreshedRef = useRef(false);
  const syncedSignatureRef = useRef<string | null>(null);
  const syncSelectedModelToRuntime = useCallback(async (model: string, silent = false) => {
    if (!oneApiUser || !oneApiToken) return;

    const signature = `${oneAPIService.getApiBaseURL()}|${oneApiToken}|${model}`;
    syncedSignatureRef.current = signature;
    setOneApiModelSyncing(true);
    try {
      await syncOneApiSelectionToRuntime({
        model,
        apiKey: oneApiToken,
      });
      syncedSignatureRef.current = signature;
      if (!silent) {
        toast.success(t('modelSelector.modelApplied', '模型已切换并应用'));
      }
    } catch (error) {
      syncedSignatureRef.current = null;
      if (!silent) {
        toast.error(String(error));
      }
      throw error;
    } finally {
      setOneApiModelSyncing(false);
    }
  }, [oneApiToken, oneApiUser, setOneApiModelSyncing, t]);
  const handleRefresh = useCallback(async (silent = false) => {
    if (!oneApiUser) return;

    setRefreshing(true);
    try {
      const models = await oneAPIService.getAvailableModels();
      setOneApiModels(models);
      const nextSelectedModel = models.includes(selectedModel || '') ? selectedModel : models[0] || null;
      setSelectedModel(nextSelectedModel);
      if (nextSelectedModel) {
        await syncSelectedModelToRuntime(nextSelectedModel, true);
      }

      if (!silent) {
        toast.success(t('modelSelector.refreshSuccess', '模型列表已更新'));
      }
    } catch (e) {
      if (!silent) {
        toast.error(String(e));
      }
    } finally {
      setRefreshing(false);
    }
  }, [oneApiUser, selectedModel, setOneApiModels, setSelectedModel, syncSelectedModelToRuntime, t]);

  useEffect(() => {
    if (!oneApiUser || oneApiModels.length > 0 || autoRefreshedRef.current) return;
    autoRefreshedRef.current = true;
    void handleRefresh(true);
  }, [handleRefresh, oneApiModels.length, oneApiUser]);

  useEffect(() => {
    if (!oneApiUser || !oneApiToken || !selectedModel) return;
    const signature = `${oneAPIService.getApiBaseURL()}|${oneApiToken}|${selectedModel}`;
    if (syncedSignatureRef.current === signature) return;
    void syncSelectedModelToRuntime(selectedModel, true);
  }, [oneApiToken, oneApiUser, selectedModel, syncSelectedModelToRuntime]);

  const handleSelectModel = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextModel = e.target.value;
    const previousModel = selectedModel || oneApiModels[0] || null;
    if (!nextModel || nextModel === previousModel) return;
    setSelectedModel(nextModel);
    try {
      await syncSelectedModelToRuntime(nextModel);
    } catch {
      setSelectedModel(previousModel);
    }
  };

  const busy = refreshing || oneApiModelSyncing;

  if (oneApiModels.length === 0) {
    return (
      <div className={cn('flex items-center gap-1.5', className)}>
        <Button
          variant="outline"
          size="sm"
          className="h-10 rounded-full border-black/10 bg-transparent px-3 text-xs font-medium text-muted-foreground dark:border-white/10"
          disabled
        >
          {t('modelSelector.noModels', '无可用模型')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-full text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
          onClick={() => {
            void handleRefresh();
          }}
          disabled={busy || !oneApiUser}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Select
        value={selectedModel || oneApiModels[0]}
        onChange={(event) => {
          void handleSelectModel(event);
        }}
        className="h-10 w-auto min-w-[140px] max-w-[220px] rounded-full border-black/10 bg-transparent pl-4 pr-10 text-xs font-medium dark:border-white/10"
        title={selectedModel || oneApiModels[0]}
        disabled={busy || !oneApiUser}
      >
        {oneApiModels.map((model) => (
          <option key={model} value={model}>
            {model}
          </option>
        ))}
      </Select>

      <Button
        variant="ghost"
        size="icon"
        className="h-10 w-10 rounded-full text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
        onClick={() => {
          void handleRefresh();
        }}
        disabled={busy || !oneApiUser}
        title={t('modelSelector.refresh', '刷新模型列表')}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

export default ModelSelector;
