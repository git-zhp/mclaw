/**
 * Office State Store
 * 桥接 Chat Store 和 Agents Store 数据到 OfficeGameState
 */

import { create } from 'zustand';
import { subscribeHostEvent } from '@/lib/host-events';
import { OfficeGameState } from '@/pages/Office/engine/officeState';
import { startWorking, stopWorking } from '@/pages/Office/engine/characters';
import { initMatrixEffect } from '@/pages/Office/engine/matrixEffect';
import type {
  ActivityLogEntry,
  OfficeStats,
  Character,
} from '@/pages/Office/office-types';
import {
  getToolLabel,
  extractDirectory,
  extractRoomFromPath,
  extractFileName,
} from '@/pages/Office/office-types';

// ── 创建全局游戏状态实例 ──────────────────────────────────────────────

const gameState = new OfficeGameState();

// ── 常量 ──────────────────────────────────────────────────────────────

const MAX_LOG_ENTRIES = 200;

// ── Store Interface ──────────────────────────────────────────────────

interface OfficeState {
  // 游戏状态引用（供组件获取）
  gameState: OfficeGameState;

  // 活动日志
  activityLog: ActivityLogEntry[];

  // 统计信息
  stats: OfficeStats;

  // 工作区根目录（按代理 ID）
  workspaceRoots: Record<string, string>;

  // 已处理工具 ID（去重，按 agentId 分组）
  processedToolIds: Record<string, Set<string>>;

  // 是否已初始化
  isInitialized: boolean;

  // ── Actions ──────────────────────────────────────────────────────────

  /** 初始化（订阅 Chat Store 和 Agents Store） */
  initialize: () => void;

  /** 清理 */
  cleanup: () => void;

  /** 同步代理列表 */
  syncAgents: (agents: Array<{ id: string; name: string; workspace?: string }>) => void;

  /** 更新代理活动状态 */
  updateAgentActivity: (agentId: string, isActive: boolean, tool?: string, filePath?: string) => void;

  /** 添加活动日志 */
  addActivityLog: (entry: Omit<ActivityLogEntry, 'id'> & { id?: string }) => void;

  /** 更新活动日志状态 */
  updateActivityLog: (id: string, updates: Partial<ActivityLogEntry>) => void;

  /** 设置工作区根目录 */
  setWorkspaceRoot: (agentId: string, workspace: string) => void;

  /** 清除日志 */
  clearLogs: () => void;

  /** 重置已处理工具（按 agentId） */
  resetProcessedTools: (agentId: string) => void;

  /** 更新统计信息 */
  updateStats: () => void;

  /** 获取角色数组 */
  getCharactersArray: () => Character[];
}

// ── Subscription cleanup ─────────────────────────────────────────────

let chatUnsubscribe: (() => void) | null = null;
let backgroundUnsubscribers: Array<() => void> = [];
let agentsUnsubscribe: (() => void) | null = null;

function getAgentIdFromSessionKey(sessionKey: string | undefined | null): string {
  if (!sessionKey || typeof sessionKey !== 'string') return 'main';
  if (!sessionKey.startsWith('agent:')) return 'main';
  const parts = sessionKey.split(':');
  return parts[1] || 'main';
}

// ── Store Implementation ─────────────────────────────────────────────

export const useOfficeStore = create<OfficeState>((set, get) => ({
  gameState,
  activityLog: [],
  stats: {
    totalAgents: 0,
    activeAgents: 0,
    totalWorkspaces: 0,
    totalActions: 0,
    actionsByRoom: {},
    actionsByAgent: {},
    lastUpdated: Date.now(),
  },
  workspaceRoots: {},
  processedToolIds: {},
  isInitialized: false,

  // ── initialize ─────────────────────────────────────────────────────

  initialize: () => {
    if (get().isInitialized) return;

    console.log('[Office Store] Initializing...');

    // 加载默认布局
    if (gameState.tileMap.length === 0) {
      gameState.loadLayout();
    }

    // --- 监听后台 Agent/渠道消息 ---
    backgroundUnsubscribers.push(
      subscribeHostEvent<{ method?: string; params?: Record<string, unknown> }>(
        'gateway:notification',
        (payload) => {
          if (!payload || payload.method !== 'agent' || !payload.params) return;
          const p = payload.params;
          const data = (p.data && typeof p.data === 'object') ? (p.data as Record<string, unknown>) : {};
          const sessionKey = (p.sessionKey ?? data.sessionKey) as string;
          if (!sessionKey) return;
          
          const agentId = getAgentIdFromSessionKey(sessionKey);
          const officeStore = get();
          
          if (!gameState.getCharacter(agentId)) {
            gameState.addCharacter(agentId, agentId);
          }
          
          const ch = gameState.getCharacter(agentId);
          if (!ch) return;

          // Handle AgentEventPayload
          const stream = data.stream as string;
          const eventData = (data.data && typeof data.data === 'object') ? (data.data as Record<string, unknown>) : {};
          
          if (stream === 'lifecycle') {
            const phase = eventData.phase;
            if (phase === 'start') {
              ch.isActive = true;
              gameState.showBubble(agentId, 'task', '🚀 收到任务', '思考中...', 3);
            } else if (phase === 'end' || phase === 'error' || phase === 'fallback') {
              officeStore.updateAgentActivity(agentId, false);
              
              set((s) => ({
                activityLog: s.activityLog.map(log => 
                  (log.agentId === agentId && log.status === 'running')
                    ? { ...log, status: phase === 'error' || phase === 'fallback' ? 'error' : 'completed' }
                    : log
                )
              }));

              officeStore.resetProcessedTools(agentId);
            }
          } else if (stream === 'item') {
            const phase = eventData.phase;
            const kind = eventData.kind as string;
            const title = (eventData.title as string) || '';
            const name = (eventData.name as string) || '';
            
            if (phase === 'start') {
              // start working on a tool/command
              ch.isActive = true;
              const toolName = name || kind;
              startWorking(ch, toolName, gameState.seats);
              ch.currentTool = toolName;
              
              const toolInfo = getToolLabel(toolName);
              gameState.showBubble(agentId, 'task', `${toolInfo.icon} ${toolInfo.label}`, title, 5);

              // 避免重复记录日志
              const toolId = eventData.toolCallId as string || eventData.itemId as string;
              const processedTools = get().processedToolIds[agentId] || new Set();
              if (toolId && !processedTools.has(toolId)) {
                set(s => ({
                  processedToolIds: {
                    ...s.processedToolIds,
                    [agentId]: new Set(s.processedToolIds[agentId] || new Set()).add(toolId)
                  }
                }));
                get().addActivityLog({
                  id: toolId,
                  timestamp: Date.now(),
                  agentId,
                  agentName: ch.name,
                  action: toolName,
                  actionLabel: `${toolInfo.icon} ${toolInfo.label}`,
                  filePath: title,
                  directory: title ? extractDirectory(title) : null,
                  room: ch.area,
                  status: 'running',
                });
              }
            } else if (phase === 'end') {
              // finish working on a tool/command
              if (eventData.status === 'completed') {
                gameState.showBubble(agentId, 'complete', '✅ 步骤完成', title, 3);
              } else if (eventData.status === 'failed') {
                gameState.showBubble(agentId, 'complete', '❌ 步骤失败', title, 3);
              }
              
              // 更新日志状态
              const toolId = eventData.toolCallId as string || eventData.itemId as string;
              if (toolId) {
                get().updateActivityLog(toolId, {
                  status: eventData.status === 'failed' ? 'error' : 'completed'
                });
              }
            }
          } else {
            // Fallback for old gateway format or other notifications
            const phase = data.phase ?? p.phase;
            if (phase === 'completed' || phase === 'done' || phase === 'error' || phase === 'failed') {
              officeStore.updateAgentActivity(agentId, false);
              
              set((s) => ({
                activityLog: s.activityLog.map(log => 
                  (log.agentId === agentId && log.status === 'running')
                    ? { ...log, status: phase === 'error' || phase === 'failed' ? 'error' : 'completed' }
                    : log
                )
              }));

              officeStore.resetProcessedTools(agentId);
            } else if (phase === 'started') {
              ch.isActive = true;
              gameState.showBubble(agentId, 'task', '🚀 收到任务', '思考中...', 3);
            }
          }
        }
      )
    );

    backgroundUnsubscribers.push(
      subscribeHostEvent('gateway:chat-message', (data) => {
        const chatData = data as Record<string, unknown>;
        const payload = ('message' in chatData && typeof chatData.message === 'object')
          ? chatData.message as Record<string, unknown>
          : chatData;
        
        const sessionKey = (chatData.sessionKey ?? payload.sessionKey) as string;
        if (!sessionKey) return;
  
        const agentId = getAgentIdFromSessionKey(sessionKey);
        
        const state = payload.state || chatData.state;
        const officeStore = get();
        
        if (!gameState.getCharacter(agentId)) {
          gameState.addCharacter(agentId, agentId);
        }
        
        if (state === 'final' || state === 'error' || state === 'aborted' || payload.stopReason || payload.stop_reason) {
          officeStore.updateAgentActivity(agentId, false);
          
          // 将所有仍在 running 的日志设为 completed/error
          set((s) => ({
            activityLog: s.activityLog.map(log => 
              (log.agentId === agentId && log.status === 'running')
                ? { ...log, status: state === 'error' || state === 'aborted' ? 'error' : 'completed' }
                : log
            )
          }));

          officeStore.resetProcessedTools(agentId);
          return;
        }

        // 处理增量状态，如果还没有标记活跃，则将其置为活跃
        if (state === 'started' || state === 'delta') {
          const ch = gameState.getCharacter(agentId);
          if (ch && !ch.isActive) {
            ch.isActive = true;
            gameState.showBubble(agentId, 'task', '🚀 收到任务', '思考中...', 3);
          }
        }

        // 从原始 delta 提取 toolName (针对后台渠道消息)
        let toolName = '';
        let filePath: string | null = null;
        
        // 提取 tool calls
        const toolUses = parseToolUseFromMessage(payload);
        if (toolUses.length > 0) {
          const firstTool = toolUses[0];
          toolName = firstTool.toolName;
          filePath = firstTool.filePath;
        }

        if (toolName) {
          const ch = gameState.getCharacter(agentId);
          if (ch) {
            startWorking(ch, toolName, gameState.seats);
            ch.currentTool = toolName;
            if (filePath) {
              ch.currentFilePath = filePath;
              const workspace = get().workspaceRoots[agentId] || '';
              ch.area = extractRoomFromPath(filePath, workspace);
            }
            const toolInfo = getToolLabel(toolName);
            gameState.showBubble(agentId, 'task', `${toolInfo.icon} ${toolInfo.label}`, extractFileName(filePath) || undefined, 5);
            
            // 避免重复记录日志
            const toolId = toolUses[0]?.toolId;
            const processedTools = get().processedToolIds[agentId] || new Set();
            if (toolId && !processedTools.has(toolId)) {
              set(s => ({
                processedToolIds: {
                  ...s.processedToolIds,
                  [agentId]: new Set(s.processedToolIds[agentId] || new Set()).add(toolId)
                }
              }));
              get().addActivityLog({
                id: toolId,
                timestamp: Date.now(),
                agentId,
                agentName: ch.name,
                action: toolName,
                actionLabel: `${toolInfo.icon} ${toolInfo.label}`,
                filePath,
                directory: filePath ? extractDirectory(filePath) : null,
                room: ch.area,
                status: 'running',
              });
            }
          }
        }
      })
    );
    // --------------------------------

    // 订阅 Agents Store 同步代理列表
    import('./agents').then(({ useAgentsStore }) => {
      // 立即同步一次
      const currentAgents = useAgentsStore.getState().agents;
      get().syncAgents(currentAgents);

      agentsUnsubscribe = useAgentsStore.subscribe((state) => {
        get().syncAgents(state.agents);
      });
    }).catch((err) => {
      console.error('Failed to subscribe to agents store:', err);
    });

    // 订阅 Chat Store 以实现用户发送消息时的“零延迟”乐观 UI 反馈
    import('./chat').then(({ useChatStore }) => {
      chatUnsubscribe = useChatStore.subscribe((state, prevState) => {
        // 当用户点击发送，Chat Store 的 sending 状态由 false 变为 true 时
        if (state.sending && !prevState.sending) {
          const agentId = state.currentAgentId || 'main';
          const ch = gameState.getCharacter(agentId);
          // 如果角色存在且当前未处于活跃状态，立即显示收到任务气泡
          if (ch && !ch.isActive) {
            ch.isActive = true;
            gameState.showBubble(agentId, 'task', '🚀 收到任务', '思考中...', 3);
          }
        }
      });
    }).catch((err) => {
      console.error('Failed to subscribe to chat store:', err);
    });

    set({ isInitialized: true });
  },

  // ── cleanup ────────────────────────────────────────────────────────

  cleanup: () => {
    backgroundUnsubscribers.forEach(unsub => unsub());
    backgroundUnsubscribers = [];
    if (agentsUnsubscribe) {
      agentsUnsubscribe();
      agentsUnsubscribe = null;
    }
    if (chatUnsubscribe) {
      chatUnsubscribe();
      chatUnsubscribe = null;
    }
    set({ isInitialized: false });
  },

  // ── syncAgents ─────────────────────────────────────────────────────

  syncAgents: (agents) => {
    // 确保工位数量足够
    gameState.ensureWorkstations(agents.length);

    const existingIds = new Set(gameState.characters.keys());
    const currentIds = new Set(agents.map((a) => a.id));

    // 添加新代理
    for (const agent of agents) {
      if (!existingIds.has(agent.id)) {
        const ch = gameState.addCharacter(agent.id, agent.name);
        initMatrixEffect(ch, 'spawn');
      } else {
        // 更新名称
        const ch = gameState.getCharacter(agent.id);
        if (ch && ch.name !== agent.name) {
          ch.name = agent.name;
        }
      }

      // 更新工作区根目录
      if (agent.workspace) {
        get().setWorkspaceRoot(agent.id, agent.workspace);
      }
    }

    // 标记已删除的代理消失
    for (const existingId of existingIds) {
      if (!currentIds.has(existingId)) {
        const ch = gameState.getCharacter(existingId);
        if (ch && ch.matrixEffect !== 'despawn') {
          initMatrixEffect(ch, 'despawn');
        }
      }
    }

    get().updateStats();
  },

  // ── updateAgentActivity ────────────────────────────────────────────

  updateAgentActivity: (agentId, isActive, tool, filePath) => {
    const ch = gameState.getCharacter(agentId);
    if (!ch) return;

    if (isActive) {
      ch.isActive = true;
      if (tool) {
        startWorking(ch, tool, gameState.seats);
        ch.currentFilePath = filePath || null;

        // 更新区域
        const workspace = get().workspaceRoots[agentId] || '';
        ch.area = filePath ? extractRoomFromPath(filePath, workspace) : ch.area;

        // 显示 task 气泡
        const toolInfo = getToolLabel(tool);
        const bubbleText = `${toolInfo.icon} ${toolInfo.label}`;
        const bubbleSubText = extractFileName(filePath ?? null);
        gameState.showBubble(agentId, 'task', bubbleText, bubbleSubText ?? undefined, 5);
      }
    } else {
      // 显示 complete 气泡
      if (ch.currentTool) {
        const bubbleSubText = extractFileName(ch.currentFilePath);
        gameState.showBubble(agentId, 'complete', '✅ 完成任务', bubbleSubText ?? undefined, 5);
      } else {
        // 没有工具执行，也显示完成任务
        gameState.showBubble(agentId, 'complete', '✅ 完成任务', undefined, 5);
      }

      ch.isActive = false;
      stopWorking(ch);
      ch.currentTool = null;
      ch.currentFilePath = null;
    }

    get().updateStats();
  },

  // ── addActivityLog ─────────────────────────────────────────────────

  addActivityLog: (entry) => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: entry.id || `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
    };

    set((state) => {
      // 检查是否已存在同 id 日志
      const existingIdx = state.activityLog.findIndex(log => log.id === newEntry.id);
      let newLogs;
      if (existingIdx >= 0) {
        newLogs = [...state.activityLog];
        newLogs[existingIdx] = newEntry;
      } else {
        newLogs = [newEntry, ...state.activityLog].slice(0, MAX_LOG_ENTRIES);
      }

      const stats = { ...state.stats };
      if (existingIdx < 0) { // 只在新增时增加统计
        stats.totalActions++;
        stats.lastUpdated = Date.now();
        if (entry.room) {
          stats.actionsByRoom = stats.actionsByRoom || {};
          stats.actionsByRoom[entry.room] = (stats.actionsByRoom[entry.room] || 0) + 1;
        }
        stats.actionsByAgent = stats.actionsByAgent || {};
        stats.actionsByAgent[entry.agentId] = (stats.actionsByAgent[entry.agentId] || 0) + 1;
      }

      return { activityLog: newLogs, stats };
    });
  },

  // ── updateActivityLog ──────────────────────────────────────────────

  updateActivityLog: (id, updates) => {
    set((state) => {
      const idx = state.activityLog.findIndex(log => log.id === id);
      if (idx < 0) return state;

      const newLogs = [...state.activityLog];
      newLogs[idx] = { ...newLogs[idx], ...updates };
      return { activityLog: newLogs };
    });
  },

  // ── setWorkspaceRoot ───────────────────────────────────────────────

  setWorkspaceRoot: (agentId, workspace) => {
    set((state) => ({
      workspaceRoots: { ...state.workspaceRoots, [agentId]: workspace },
    }));
  },

  // ── clearLogs ──────────────────────────────────────────────────────

  clearLogs: () => {
    set({
      activityLog: [],
      stats: {
        totalAgents: gameState.characters.size,
        activeAgents: Array.from(gameState.characters.values()).filter((c) => c.isActive).length,
        totalWorkspaces: 0,
        totalActions: 0,
        actionsByRoom: {},
        actionsByAgent: {},
        lastUpdated: Date.now(),
      },
    });
  },

  // ── resetProcessedTools ────────────────────────────────────────────

  resetProcessedTools: (agentId) => {
    set((state) => {
      const newProcessedToolIds = { ...state.processedToolIds };
      delete newProcessedToolIds[agentId];
      return { processedToolIds: newProcessedToolIds };
    });
  },

  // ── updateStats ────────────────────────────────────────────────────

  updateStats: () => {
    const characters = Array.from(gameState.characters.values());
    const activeCount = characters.filter((c) => c.isActive).length;
    const uniqueAreas = new Set(characters.map((c) => c.area).filter(Boolean));

    set((state) => ({
      stats: {
        ...state.stats,
        totalAgents: characters.length,
        activeAgents: activeCount,
        totalWorkspaces: uniqueAreas.size,
        lastUpdated: Date.now(),
      },
    }));
  },

  // ── getCharactersArray ─────────────────────────────────────────────

  getCharactersArray: () => {
    return Array.from(gameState.characters.values());
  },
}));

// ══════════════════════════════════════════════════════════════════════
// Helper: Parse tool_use from message
// ══════════════════════════════════════════════════════════════════════

interface ToolUseParsed {
  toolId: string;
  toolName: string;
  filePath: string | null;
}

function parseToolUseFromMessage(message: unknown): ToolUseParsed[] {
  const results: ToolUseParsed[] = [];

  if (!message || typeof message !== 'object') return results;

  const msg = message as Record<string, unknown>;
  const content = msg.content;

  // 处理 content blocks 数组
  if (Array.isArray(content)) {
    for (const block of content as Array<Record<string, unknown>>) {
      if (block.type === 'tool_use' || block.type === 'toolCall') {
        const toolName = String(block.name ?? '');
        // 避免不同轮次使用同名工具时被去重，将工具名加上时间戳作为 fallback
        const fallbackId = block.name ? `${block.name}-${Date.now()}` : `tool-${Date.now()}-${Math.random()}`;
        const toolId = String(block.id ?? fallbackId);
        
        // 处理 input 可能是字符串或对象的情况
        let input: Record<string, unknown> | undefined;
        const rawInput = block.input ?? block.arguments;
        if (typeof rawInput === 'string') {
          try {
            input = JSON.parse(rawInput);
          } catch {
            /* 忽略解析错误 */
          }
        } else if (rawInput && typeof rawInput === 'object') {
          input = rawInput as Record<string, unknown>;
        }

        let filePath: string | null = null;
        if (input) {
          filePath =
            typeof input.file_path === 'string'
              ? input.file_path
              : typeof input.filePath === 'string'
                ? input.filePath
                : typeof input.path === 'string'
                  ? input.path
                  : typeof input.file === 'string'
                    ? input.file
                    : typeof input.command === 'string'
                      ? extractPathFromCommand(input.command)
                      : null;
        }

        if (toolName) {
          results.push({ toolId, toolName, filePath });
        }
      }
    }
  }

  // 处理 tool_calls 数组（OpenAI 格式）
  const toolCalls = msg.tool_calls ?? msg.toolCalls;
  if (Array.isArray(toolCalls)) {
    for (const tc of toolCalls as Array<Record<string, unknown>>) {
      const fn = (tc.function ?? tc) as Record<string, unknown>;
      const toolName = typeof fn.name === 'string' ? fn.name : '';
      const fallbackId = toolName ? `${toolName}-${Date.now()}` : `tool-${Date.now()}-${Math.random()}`;
      const toolId = typeof tc.id === 'string' ? tc.id : fallbackId;

      if (!toolName) continue;

      let filePath: string | null = null;
      let args: Record<string, unknown> | undefined;
      try {
        args =
          typeof fn.arguments === 'string'
            ? JSON.parse(fn.arguments)
            : ((fn.arguments ?? fn.input) as Record<string, unknown>);
      } catch {
        /* ignore parse errors */
      }

      if (args) {
        filePath =
          typeof args.file_path === 'string'
            ? args.file_path
            : typeof args.filePath === 'string'
              ? args.filePath
              : typeof args.path === 'string'
                ? args.path
                : typeof args.file === 'string'
                  ? args.file
                  : null;
      }

      results.push({ toolId, toolName, filePath });
    }
  }

  return results;
}

/**
 * 从命令字符串中尝试提取文件路径
 */
function extractPathFromCommand(command: string): string | null {
  // 简单启发式：查找类似路径的字符串
  const pathMatch = command.match(/(?:^|\s)((?:\/|\.\/|~\/)[^\s]+)/);
  return pathMatch ? pathMatch[1] : null;
}

// ══════════════════════════════════════════════════════════════════════
// Auto-initialize on first import
// ══════════════════════════════════════════════════════════════════════

// 延迟初始化，确保其他 stores 已加载
if (typeof window !== 'undefined') {
  setTimeout(() => {
    useOfficeStore.getState().initialize();
  }, 0);
}
