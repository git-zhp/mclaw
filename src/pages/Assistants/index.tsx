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
import { PixelAvatar } from '@/components/common/PixelAvatar';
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
      <div className="w-[220px] md:w-[240px] shrink-0 border-r border-black/5 dark:border-white/5 flex flex-col bg-muted/10">
        <div className="p-4 flex items-center justify-between border-b border-black/5 dark:border-white/5">
          <h2 className="text-[16px] font-semibold text-foreground">{t('agents:title')}</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowAddDialog(true)}
            className="h-8 w-8 text-muted-foreground hover:text-foreground bg-black/5 dark:bg-white/5 rounded-full"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {agents.map((agent) => {
            const isSelected = selectedAgentId === agent.id;
            const boundChannelTypes = channelGroups
              .filter((group) =>
                group.accounts.some((account) => account.agentId === agent.id)
              )
              .map((group) => CHANNEL_NAMES[group.channelType as ChannelType] || group.channelType);
            const channelsText = boundChannelTypes.length > 0
              ? boundChannelTypes.join(', ')
              : t('agents:none');

            return (
              <div
                key={agent.id}
                onClick={() => handleSelectAgent(agent)}
                className={cn(
                  'group flex flex-col gap-3 p-4 rounded-2xl cursor-pointer transition-all relative border overflow-hidden',
                  isSelected
                    ? 'bg-primary/5 border-primary/20 shadow-sm'
                    : 'bg-transparent border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                )}
              >
                <div className="flex items-start gap-3 w-full">
                  <PixelAvatar agentId={agent.id} scale={2} className="shrink-0" />
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold truncate text-[15px] text-foreground">{agent.name}</span>
                      {agent.isDefault && (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px] rounded-md bg-black/5 dark:bg-white/10 border-0 shadow-none font-medium shrink-0">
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
                </div>
                
                {/* Actions overlay for hover state */}
                <div className={cn(
                  "absolute right-2 top-2 flex flex-col gap-1 opacity-0 transition-opacity",
                  "group-hover:opacity-100"
                )} onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full bg-background/80 backdrop-blur-sm border border-black/5 dark:border-white/10 text-muted-foreground hover:text-foreground shadow-sm"
                    onClick={() => setEditingAgentId(agent.id)}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </Button>
                  {!agent.isDefault && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-full bg-background/80 backdrop-blur-sm border border-black/5 dark:border-white/10 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shadow-sm"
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
