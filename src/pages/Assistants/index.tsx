import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Plus, Settings2, Trash2 } from 'lucide-react';
import { useAgentsStore } from '@/stores/agents';
import { useChatStore } from '@/stores/chat';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Chat } from '@/pages/Chat';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { hostApiFetch } from '@/lib/host-api';

import { AddAgentDialog, AgentSettingsModal } from '@/pages/Agents';
import { CHANNEL_NAMES, type ChannelType } from '@/types/channel';

import type { AgentSummary } from '@/types/agent';

export function Assistants() {
  const { t } = useTranslation(['agents', 'common']);
  const { agents, loading, fetchAgents, createAgent, deleteAgent } = useAgentsStore();
  const { currentSessionKey, switchSession } = useChatStore();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agentToDelete, setAgentToDelete] = useState<AgentSummary | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [channelGroups, setChannelGroups] = useState<any[]>([]);

  const selectedAgentId = useMemo(() => {
    if (currentSessionKey.startsWith('agent:')) {
      const parts = currentSessionKey.split(':');
      if (parts[1]) return parts[1];
    }
    return null;
  }, [currentSessionKey]);

  const fetchChannelAccounts = useCallback(async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const response = await hostApiFetch<{ success: boolean; channels?: any[] }>('/api/channels/accounts');
      setChannelGroups(response.channels || []);
    } catch {
      setChannelGroups([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void Promise.all([fetchAgents(), fetchChannelAccounts()]);
  }, [fetchAgents, fetchChannelAccounts]);

  const handleSelectAgent = (agent: AgentSummary) => {
    const mainSessionKey = agent.mainSessionKey || `agent:${agent.id}:main`;
    switchSession(mainSessionKey);
  };

  const editingAgent = useMemo(() => agents.find(a => a.id === editingAgentId), [agents, editingAgentId]);

  if (loading && agents.length === 0) {
    return (
      <div className="flex flex-col -m-6 dark:bg-background min-h-[calc(100vh-2.5rem)] items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="flex -m-6 dark:bg-background h-[calc(100vh-2.5rem)] overflow-hidden">
      {/* Left Sidebar */}
      <div className="w-48 md:w-56 shrink-0 border-r border-black/5 dark:border-white/5 flex flex-col bg-muted/10">
        <div className="p-4 flex items-center justify-between border-b border-black/5 dark:border-white/5">
          <h2 className="text-lg font-semibold text-foreground">{t('agents:title')}</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowAddDialog(true)}
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {agents.map((agent) => {
            const isSelected = selectedAgentId === agent.id;
            const boundChannelAccounts = channelGroups.flatMap((group) =>
              group.accounts
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter((account: any) => account.agentId === agent.id)
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((account: any) => {
                  const channelName = CHANNEL_NAMES[group.channelType as ChannelType] || group.channelType;
                  const accountLabel =
                    account.accountId === 'default'
                      ? t('agents:settingsDialog.mainAccount')
                      : account.name || account.accountId;
                  return `${channelName} · ${accountLabel}`;
                }),
            );
            const channelsText = boundChannelAccounts.length > 0
              ? boundChannelAccounts.join(', ')
              : t('agents:none');

            return (
              <div
                key={agent.id}
                onClick={() => handleSelectAgent(agent)}
                className={cn(
                  'group flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors relative',
                  isSelected
                    ? 'bg-primary/10 text-primary'
                    : 'hover:bg-black/5 dark:hover:bg-white/5 text-foreground'
                )}
              >
                <div className={cn(
                  "h-10 w-10 shrink-0 flex items-center justify-center rounded-lg shadow-sm transition-colors overflow-hidden border border-black/5 dark:border-white/10",
                  isSelected ? "bg-primary/20 text-primary border-primary/20" : "bg-background text-muted-foreground"
                )}>
                  <div className={cn(
                    "w-full h-full flex items-center justify-center bg-gradient-to-br font-serif",
                    isSelected ? "from-primary/20 to-primary/5" : "from-black/5 to-transparent dark:from-white/10 dark:to-white/5"
                  )}>
                    <span className="text-lg font-bold opacity-80">
                      {agent.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate text-[14px]">{agent.name}</span>
                    {agent.isDefault && (
                      <Badge variant="secondary" className="px-1.5 py-0 text-[9px] rounded bg-black/5 dark:bg-white/10 border-0 shadow-none">
                        {t('agents:defaultBadge')}
                      </Badge>
                    )}
                  </div>
                  <p className={cn(
                    "text-[12px] truncate",
                    isSelected ? "text-primary/70" : "text-muted-foreground"
                  )}>
                    {t('agents:channelsLine', { channels: channelsText })}
                  </p>
                </div>
                
                {/* Actions */}
                <div className={cn(
                  "absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 bg-background/80 backdrop-blur-sm rounded-lg p-1 shadow-sm opacity-0 transition-opacity",
                  "group-hover:opacity-100"
                )} onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => setEditingAgentId(agent.id)}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </Button>
                  {!agent.isDefault && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => setAgentToDelete(agent)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-background [&>div]:m-0 [&>div]:h-full [&>div]:w-full overflow-hidden">
        {selectedAgentId ? (
          <Chat hideAgentPicker={true} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground h-full">
            <MessageSquare className="h-12 w-12 mb-4 opacity-20" />
            <p>Select an agent to start chatting</p>
          </div>
        )}
      </div>

      {showAddDialog && (
        <AddAgentDialog
          onClose={() => setShowAddDialog(false)}
          onCreate={async (name: string, options: { inheritWorkspace: boolean }) => {
            await createAgent(name, options);
            setShowAddDialog(false);
            toast.success(t('agents:toast.agentCreated'));
          }}
        />
      )}

      {editingAgent && (
        <AgentSettingsModal
          agent={editingAgent}
          channelGroups={channelGroups}
          onClose={() => setEditingAgentId(null)}
        />
      )}

      <ConfirmDialog
        open={!!agentToDelete}
        title={t('agents:deleteDialog.title')}
        message={agentToDelete ? t('agents:deleteDialog.message', { name: agentToDelete.name }) : ''}
        confirmLabel={t('common:actions.delete')}
        cancelLabel={t('common:actions.cancel')}
        variant="destructive"
        onConfirm={async () => {
          if (!agentToDelete) return;
          try {
            await deleteAgent(agentToDelete.id);
            setAgentToDelete(null);
            toast.success(t('agents:toast.agentDeleted'));
          } catch (error) {
            toast.error(t('agents:toast.agentDeleteFailed', { error: String(error) }));
          }
        }}
        onCancel={() => setAgentToDelete(null)}
      />
    </div>
  );
}
