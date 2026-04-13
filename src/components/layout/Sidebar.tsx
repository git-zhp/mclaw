/**
 * Sidebar Component
 * Navigation sidebar with menu items.
 * No longer fixed - sits inside the flex layout below the title bar.
 */
import { useEffect, useState, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Network,
  MessageSquare,
  Puzzle,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settings';
import { useChatStore } from '@/stores/chat';
import { useGatewayStore } from '@/stores/gateway';
import { useAgentsStore } from '@/stores/agents';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useTranslation } from 'react-i18next';
import logoSvg from '@/assets/logo.png';

type SessionBucketKey =
  | 'today'
  | 'yesterday'
  | 'withinWeek'
  | 'withinTwoWeeks'
  | 'withinMonth'
  | 'older';

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
}

function NavItem({ to, icon, label, onClick }: NavItemProps) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group flex flex-col items-center justify-center gap-1.5 rounded-xl py-3 px-1 transition-all duration-200',
          'hover:bg-black/5 dark:hover:bg-white/5',
          isActive
            ? 'bg-primary/10 dark:bg-primary/20 text-primary'
            : 'text-muted-foreground hover:text-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <div className={cn(
            "flex items-center justify-center transition-colors",
            isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
          )}>
            {icon}
          </div>
          <span className="text-[11px] font-bold leading-none tracking-wide">{label}</span>
        </>
      )}
    </NavLink>
  );
}

function getSessionBucket(activityMs: number, nowMs: number): SessionBucketKey {
  if (!activityMs || activityMs <= 0) return 'older';

  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;

  if (activityMs >= startOfToday) return 'today';
  if (activityMs >= startOfYesterday) return 'yesterday';

  const daysAgo = (startOfToday - activityMs) / (24 * 60 * 60 * 1000);
  if (daysAgo <= 7) return 'withinWeek';
  if (daysAgo <= 14) return 'withinTwoWeeks';
  if (daysAgo <= 30) return 'withinMonth';
  return 'older';
}

const INITIAL_NOW_MS = Date.now();
// const LEGACY_MAIN_AGENT_NAMES = new Set(['Main Agent']);

// function getAgentIdFromSessionKey(sessionKey: string): string {
//   if (!sessionKey.startsWith('agent:')) return 'main';
//   const [, agentId] = sessionKey.split(':');
//   return agentId || 'main';
// }

export function Sidebar() {
  const oneApiUser = useSettingsStore((state) => state.oneApiUser);
  const refreshOneApiQuota = useSettingsStore((state) => state.refreshOneApiQuota);

  const sessions = useChatStore((s) => s.sessions);
  const currentSessionKey = useChatStore((s) => s.currentSessionKey);
  // const sessionLabels = useChatStore((s) => s.sessionLabels);
  const sessionLastActivity = useChatStore((s) => s.sessionLastActivity);
  // const switchSession = useChatStore((s) => s.switchSession);
  // const newSession = useChatStore((s) => s.newSession);
  const deleteSession = useChatStore((s) => s.deleteSession);
  const loadSessions = useChatStore((s) => s.loadSessions);
  const loadHistory = useChatStore((s) => s.loadHistory);

  const gatewayStatus = useGatewayStore((s) => s.status);
  const isGatewayRunning = gatewayStatus.state === 'running';

  // Track sending state to refresh quota after message completes
  const sending = useChatStore((s) => s.sending);
  const prevSendingRef = useRef(sending);
  const lastQuotaRefreshRef = useRef(0);

  // Refresh quota when message sending completes (with 30s cooldown)
  useEffect(() => {
    const now = Date.now();
    if (prevSendingRef.current === true && sending === false && oneApiUser) {
      // Only refresh if 30 seconds have passed since last refresh
      if (now - lastQuotaRefreshRef.current > 30 * 1000) {
        lastQuotaRefreshRef.current = now;
        refreshOneApiQuota();
      }
    }
    prevSendingRef.current = sending;
  }, [sending, oneApiUser]);

  useEffect(() => {
    if (!isGatewayRunning) return;
    let cancelled = false;
    const hasExistingMessages = useChatStore.getState().messages.length > 0;
    (async () => {
      await loadSessions();
      if (cancelled) return;
      await loadHistory(hasExistingMessages);
    })();
    return () => {
      cancelled = true;
    };
  }, [isGatewayRunning, loadHistory, loadSessions]);
  // const agents = useAgentsStore((s) => s.agents);
  const fetchAgents = useAgentsStore((s) => s.fetchAgents);

  const navigate = useNavigate();
  // const isOnChat = useLocation().pathname === '/';

  const { t } = useTranslation(['common', 'chat']);
  const [sessionToDelete, setSessionToDelete] = useState<{ key: string; label: string } | null>(null);
  const [nowMs, setNowMs] = useState(INITIAL_NOW_MS);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void fetchAgents();
  }, [fetchAgents]);

  // Refresh One-API quota periodically (every 10 minutes, with initial delay)
  useEffect(() => {
    if (!oneApiUser) return;

    // Initial refresh after 10 seconds (not immediately)
    const initialTimer = setTimeout(() => {
      const now = Date.now();
      if (now - lastQuotaRefreshRef.current > 60 * 1000) {
        lastQuotaRefreshRef.current = now;
        refreshOneApiQuota();
      }
    }, 10 * 1000);

    // Refresh every 10 minutes
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now - lastQuotaRefreshRef.current > 5 * 60 * 1000) {
        lastQuotaRefreshRef.current = now;
        refreshOneApiQuota();
      }
    }, 10 * 60 * 1000);

    return () => {
      clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [oneApiUser]);

  // const agentNameById = useMemo(
  //   () => Object.fromEntries((agents ?? []).map((agent) => [agent.id, agent.name])),
  //   [agents],
  // );
  // const getSessionLabel = (key: string, displayName?: string, label?: string) => {
  //   const persistedLabel = sessionLabels[key] ?? label ?? displayName;
  //   const agentId = getAgentIdFromSessionKey(key);
  //   const agentName = agentNameById[agentId];
  //   if (agentId === 'main' && agentName && persistedLabel && LEGACY_MAIN_AGENT_NAMES.has(persistedLabel.trim())) {
  //     return agentName;
  //   }
  //   return persistedLabel ?? key;
  // };
  const sessionBuckets: Array<{ key: SessionBucketKey; label: string; sessions: typeof sessions }> = [
    { key: 'today', label: t('chat:historyBuckets.today'), sessions: [] },
    { key: 'yesterday', label: t('chat:historyBuckets.yesterday'), sessions: [] },
    { key: 'withinWeek', label: t('chat:historyBuckets.withinWeek'), sessions: [] },
    { key: 'withinTwoWeeks', label: t('chat:historyBuckets.withinTwoWeeks'), sessions: [] },
    { key: 'withinMonth', label: t('chat:historyBuckets.withinMonth'), sessions: [] },
    { key: 'older', label: t('chat:historyBuckets.older'), sessions: [] },
  ];
  const sessionBucketMap = Object.fromEntries(sessionBuckets.map((bucket) => [bucket.key, bucket])) as Record<
    SessionBucketKey,
    (typeof sessionBuckets)[number]
  >;

  for (const session of [...sessions].sort((a, b) =>
    (sessionLastActivity[b.key] ?? 0) - (sessionLastActivity[a.key] ?? 0)
  )) {
    const bucketKey = getSessionBucket(sessionLastActivity[session.key] ?? 0, nowMs);
    sessionBucketMap[bucketKey].sessions.push(session);
  }

  const navItems = [
    { to: '/assistants', icon: <MessageSquare className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.assistants') },
    // { to: '/agents', icon: <Bot className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.agents') },
    { to: '/channels', icon: <Network className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.channels') },
    { to: '/skills', icon: <Puzzle className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.skills') },
    { to: '/cron', icon: <Clock className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.cronTasks') },
    // { to: '/settings', icon: <SettingsIcon className="h-[22px] w-[22px]" strokeWidth={2} />, label: t('sidebar.settings') },
  ];

  return (
    <aside
      className={cn(
        'flex shrink-0 flex-col bg-white dark:bg-background border-r border-black/5 dark:border-white/5 transition-all duration-300',
        'w-[72px]'
      )}
    >
      {/* Top Header */}
      <div className="flex items-center justify-center border-b border-black/5 dark:border-white/5 h-[56px] shrink-0">
        <img src={logoSvg} alt="MClaw" className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm" />
      </div>

      {/* Navigation */}
      <nav className="flex flex-col px-2 gap-2 pt-4">
        {navItems.map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
      </nav>

      {/* Session list — hidden as per request */}
      <div className="flex-1" />

      {/* Footer - User info */}
      {oneApiUser && (
        <div 
          className="flex flex-col items-center justify-center gap-1 mb-4 mx-2 cursor-pointer group"
          onClick={() => navigate('/settings')}
        >
          <div
            className="flex items-center justify-center w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-primary to-primary/70 text-primary-foreground text-sm font-bold shadow-sm transition-transform group-hover:scale-105"
            title={oneApiUser.display_name || oneApiUser.username}
          >
            {(oneApiUser.display_name || oneApiUser.username).charAt(0).toUpperCase()}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!sessionToDelete}
        title={t('common:actions.confirm')}
        message={t('common:sidebar.deleteSessionConfirm', { label: sessionToDelete?.label })}
        confirmLabel={t('common:actions.delete')}
        cancelLabel={t('common:actions.cancel')}
        variant="destructive"
        onConfirm={async () => {
          if (!sessionToDelete) return;
          await deleteSession(sessionToDelete.key);
          if (currentSessionKey === sessionToDelete.key) navigate('/chat');
          setSessionToDelete(null);
        }}
        onCancel={() => setSessionToDelete(null)}
      />
    </aside>
  );
}
