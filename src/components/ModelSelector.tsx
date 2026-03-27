/**
 * Model Selector Component
 * Dropdown for selecting AI models from One-API
 */
import { useState, useCallback } from 'react';
import { RefreshCw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useSettingsStore } from '@/stores/settings';
import { oneAPIService } from '@/lib/one-api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface ModelSelectorProps {
  className?: string;
}

export function ModelSelector({ className }: ModelSelectorProps) {
  const { t } = useTranslation('chat');

  // Store state
  const oneApiModels = useSettingsStore((state) => state.oneApiModels);
  const selectedModel = useSettingsStore((state) => state.selectedModel);
  const setSelectedModel = useSettingsStore((state) => state.setSelectedModel);
  const setOneApiModels = useSettingsStore((state) => state.setOneApiModels);
  const oneApiUser = useSettingsStore((state) => state.oneApiUser);

  // Local state
  const [refreshing, setRefreshing] = useState(false);

  // Refresh models
  const handleRefresh = useCallback(async () => {
    if (!oneApiUser) return;

    setRefreshing(true);
    try {
      const models = await oneAPIService.getAvailableModels();
      setOneApiModels(models);

      // If current model is not in the new list, select the first one
      if (models.length > 0 && !models.includes(selectedModel || '')) {
        setSelectedModel(models[0]);
      }

      toast.success(t('modelSelector.refreshSuccess', '模型列表已更新'));
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRefreshing(false);
    }
  }, [oneApiUser, selectedModel, setOneApiModels, setSelectedModel, t]);

  // Handle model selection
  const handleSelectModel = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedModel(e.target.value);
  };

  // No models available
  if (oneApiModels.length === 0) {
    return (
      <div className={cn('flex items-center gap-1', className)}>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs gap-1 text-muted-foreground"
          disabled
        >
          {t('modelSelector.noModels', '无可用模型')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={handleRefresh}
          disabled={refreshing || !oneApiUser}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Select
        value={selectedModel || oneApiModels[0]}
        onChange={handleSelectModel}
        className="h-7 w-auto min-w-[120px] max-w-[180px] text-xs font-mono rounded-full"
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
        className="h-7 w-7"
        onClick={handleRefresh}
        disabled={refreshing || !oneApiUser}
        title={t('modelSelector.refresh', '刷新模型列表')}
      >
        {refreshing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

export default ModelSelector;