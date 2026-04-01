import { create } from 'zustand';
import i18n from '@/i18n';
import { startupScreenConfig } from '@/config/startup-screen';
import { invokeIpc } from '@/lib/api-client';
import { delay } from '@/lib/utils';
import {
  calculateStartupProgress,
  resolveLocalizedText,
  type StartupTaskId,
  type StartupTaskState,
} from '@/lib/startup';
import { useChannelsStore } from '@/stores/channels';
import { useChatStore } from '@/stores/chat';
import { useGatewayStore } from '@/stores/gateway';
import { useProviderStore } from '@/stores/providers';
import { useSettingsStore } from '@/stores/settings';

interface OpenClawStatus {
  packageExists: boolean;
  isBuilt: boolean;
  version?: string;
}

type StartupPhase = 'idle' | 'running' | 'success' | 'error';

interface StartupTaskResult {
  detail?: string;
  destination?: '/' | '/setup' | '/login';
}

interface StartupState {
  phase: StartupPhase;
  tasks: StartupTaskState[];
  progress: number;
  currentTaskId: StartupTaskId | null;
  activeMessage: string | null;
  errorMessage: string | null;
  destination: '/' | '/setup' | '/login';
  startedAt: number | null;
  completedAt: number | null;
  attempt: number;
  start: () => Promise<void>;
  retry: () => Promise<void>;
}

let startupPromise: Promise<void> | null = null;

function getLanguage(): string {
  return useSettingsStore.getState().language || i18n.language || 'en';
}

function t(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, options);
}

function createTaskStates(): StartupTaskState[] {
  const language = getLanguage();

  return startupScreenConfig.tasks
    .filter((task) => task.enabled !== false)
    .map((task) => ({
      id: task.id,
      label: resolveLocalizedText(task.label, language),
      status: 'pending',
      detail: null,
      durationMs: null,
    }));
}

function getTaskTimeout(taskId: StartupTaskId): number {
  return startupScreenConfig.tasks.find((task) => task.id === taskId)?.timeoutMs ?? 15_000;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

function waitForGatewayReady(timeoutMs: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const initialStatus = useGatewayStore.getState().status;
    if (initialStatus.state === 'running') {
      resolve(initialStatus.port);
      return;
    }
    if (initialStatus.state === 'error') {
      reject(new Error(initialStatus.error || t('common:startup.errors.gatewayFailed')));
      return;
    }

    const timer = window.setTimeout(() => {
      unsubscribe();
      reject(new Error(t('common:startup.errors.gatewayTimeout')));
    }, timeoutMs);

    const unsubscribe = useGatewayStore.subscribe((state) => {
      const status = state.status;
      if (status.state === 'running') {
        window.clearTimeout(timer);
        unsubscribe();
        resolve(status.port);
      } else if (status.state === 'error') {
        window.clearTimeout(timer);
        unsubscribe();
        reject(new Error(status.error || t('common:startup.errors.gatewayFailed')));
      }
    });
  });
}

async function runSettingsTask(): Promise<StartupTaskResult> {
  await useSettingsStore.getState().init();
  return {
    detail: useSettingsStore.getState().setupComplete
      ? t('common:startup.details.settingsLoaded')
      : t('common:startup.details.settingsLoadedSetupPending'),
  };
}

async function runOpenClawTask(): Promise<StartupTaskResult> {
  const status = await invokeIpc<OpenClawStatus>('openclaw:status');

  if (!status.packageExists) {
    throw new Error(t('common:startup.errors.openclawMissing'));
  }

  if (!status.isBuilt) {
    throw new Error(t('common:startup.errors.openclawBuildMissing'));
  }

  return {
    detail: status.version
      ? t('common:startup.details.openclawReadyWithVersion', { version: status.version })
      : t('common:startup.details.openclawReady'),
  };
}

async function runGatewayTask(): Promise<StartupTaskResult> {
  const gatewayStore = useGatewayStore.getState();
  await gatewayStore.init();

  const currentStatus = useGatewayStore.getState().status;
  if (currentStatus.state === 'error') {
    await gatewayStore.restart();
  } else if (currentStatus.state !== 'running' && currentStatus.state !== 'starting' && currentStatus.state !== 'reconnecting') {
    await gatewayStore.start();
  }

  const port = await waitForGatewayReady(getTaskTimeout('gateway'));
  return {
    detail: t('common:startup.details.gatewayReady', { port }),
  };
}

async function runNetworkTask(): Promise<StartupTaskResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(t('common:startup.errors.networkOffline'));
  }

  const connection = typeof navigator !== 'undefined'
    ? (navigator as Navigator & {
      connection?: { effectiveType?: string };
    }).connection
    : undefined;

  if (connection?.effectiveType) {
    return {
      detail: t('common:startup.details.networkReadyWithType', { type: connection.effectiveType }),
    };
  }

  return {
    detail: t('common:startup.details.networkReady'),
  };
}

async function runAuthTask(): Promise<StartupTaskResult> {
  // Check One-API login status
  const { oneApiUser, oneApiToken } = useSettingsStore.getState();

  // Already logged in to One-API
  if (oneApiUser && oneApiToken) {
    return {
      detail: t('common:startup.details.authReady', { provider: `One-API (${oneApiUser.username})` }),
    };
  }

  // Not logged in → redirect to login page
  return {
    detail: t('common:startup.details.authLoginRequired'),
    destination: '/login',
  };
}

async function runPreloadTask(): Promise<StartupTaskResult> {
  const jobs: Array<Promise<unknown>> = [useProviderStore.getState().refreshProviderSnapshot()];

  if (useGatewayStore.getState().status.state === 'running') {
    jobs.push(useChannelsStore.getState().fetchChannels());
    jobs.push((async () => {
      await useChatStore.getState().loadSessions();
      await useChatStore.getState().loadHistory(true);
    })());
  }

  // Initialize desktop pet after auth is confirmed (user is already logged in)
  jobs.push(invokeIpc('pet:initAfterLogin').catch(() => { /* ignore pet init errors */ }));

  await Promise.all(jobs);

  return {
    detail: t('common:startup.details.preloadReady', {
      count: useChatStore.getState().sessions.length,
    }),
  };
}

async function runTask(taskId: StartupTaskId): Promise<StartupTaskResult> {
  switch (taskId) {
    case 'settings':
      return runSettingsTask();
    case 'openclaw':
      return runOpenClawTask();
    case 'gateway':
      return runGatewayTask();
    case 'network':
      return runNetworkTask();
    case 'auth':
      return runAuthTask();
    case 'preload':
      return runPreloadTask();
  }
}

function updateTaskState(
  set: (updater: (state: StartupState) => Partial<StartupState>) => void,
  taskId: StartupTaskId,
  patch: Partial<StartupTaskState>,
  currentTaskId?: StartupTaskId | null,
): void {
  set((state) => {
    const tasks = state.tasks.map((task) => (
      task.id === taskId
        ? { ...task, ...patch }
        : task
    ));

    return {
      tasks,
      progress: calculateStartupProgress(tasks),
      currentTaskId: currentTaskId === undefined ? state.currentTaskId : currentTaskId,
    };
  });
}

async function runStartupSequence(set: StartupState['start'] extends () => Promise<void> ? (updater: (state: StartupState) => Partial<StartupState>) => void : never): Promise<void> {
  const tasks = startupScreenConfig.tasks
    .filter((task) => task.enabled !== false)
    .map((task) => task.id);

  let destination: '/' | '/setup' | '/login' = '/';

  for (const taskId of tasks) {
    const startedAt = Date.now();
    updateTaskState(set, taskId, { status: 'running', detail: null, durationMs: null }, taskId);
    set(() => ({ activeMessage: t('common:startup.messages.running', { task: resolveLocalizedText(startupScreenConfig.tasks.find((task) => task.id === taskId)?.label || '', getLanguage()) }) }));

    try {
      const result = await withTimeout(
        runTask(taskId),
        getTaskTimeout(taskId),
        t('common:startup.errors.taskTimeout', {
          task: resolveLocalizedText(startupScreenConfig.tasks.find((task) => task.id === taskId)?.label || '', getLanguage()),
        }),
      );

      if (result.destination) {
        destination = result.destination;
      }

      updateTaskState(
        set,
        taskId,
        {
          status: 'success',
          detail: result.detail || t('common:startup.status.ready'),
          durationMs: Date.now() - startedAt,
        },
        null,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      updateTaskState(
        set,
        taskId,
        {
          status: 'error',
          detail: message,
          durationMs: Date.now() - startedAt,
        },
        taskId,
      );
      throw { message, destination };
    }
  }

  set(() => ({
    destination,
    activeMessage: destination === '/setup'
      ? t('common:startup.messages.redirectSetup')
      : t('common:startup.messages.ready'),
  }));
}

export const useStartupStore = create<StartupState>((set, get) => ({
  phase: 'idle',
  tasks: createTaskStates(),
  progress: 0,
  currentTaskId: null,
  activeMessage: null,
  errorMessage: null,
  destination: '/',
  startedAt: null,
  completedAt: null,
  attempt: 0,
  start: async () => {
    if (get().phase === 'success') {
      return;
    }

    if (startupPromise) {
      await startupPromise;
      return;
    }

    const startedAt = Date.now();

    set(() => ({
      phase: 'running',
      tasks: createTaskStates(),
      progress: 0,
      currentTaskId: null,
      activeMessage: t('common:startup.messages.preparing'),
      errorMessage: null,
      destination: '/',
      startedAt,
      completedAt: null,
      attempt: get().attempt + 1,
    }));

    startupPromise = withTimeout(
      runStartupSequence(set),
      startupScreenConfig.overallTimeoutMs,
      t('common:startup.errors.overallTimeout'),
    )
      .then(async () => {
        const visibleFor = Date.now() - startedAt;
        if (visibleFor < startupScreenConfig.minimumVisibleMs) {
          await delay(startupScreenConfig.minimumVisibleMs - visibleFor);
        }

        set((state) => ({
          phase: 'success',
          progress: 100,
          currentTaskId: null,
          completedAt: Date.now(),
          errorMessage: null,
          activeMessage: state.destination === '/setup'
            ? t('common:startup.messages.redirectSetup')
            : t('common:startup.messages.ready'),
        }));
      })
      .catch(async (error: { message?: string; destination?: '/' | '/setup' } | Error | unknown) => {
        const visibleFor = Date.now() - startedAt;
        if (visibleFor < startupScreenConfig.minimumVisibleMs) {
          await delay(startupScreenConfig.minimumVisibleMs - visibleFor);
        }

        const message = error && typeof error === 'object' && 'message' in error
          ? String(error.message)
          : String(error);
        const destination = error && typeof error === 'object' && 'destination' in error
          ? (error.destination as '/' | '/setup' | '/login' | undefined)
          : undefined;

        set((state) => ({
          phase: 'error',
          completedAt: Date.now(),
          errorMessage: message,
          destination: destination || state.destination,
          activeMessage: t('common:startup.messages.failed'),
        }));
      })
      .finally(() => {
        startupPromise = null;
      });

    await startupPromise;
  },
  retry: async () => {
    set(() => ({
      phase: 'idle',
      tasks: createTaskStates(),
      progress: 0,
      currentTaskId: null,
      activeMessage: null,
      errorMessage: null,
      destination: '/',
      startedAt: null,
      completedAt: null,
    }));
    await get().start();
  },
}));
