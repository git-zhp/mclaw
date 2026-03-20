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

  // 已处理工具 ID（去重）
  processedToolIds: Set<string>;

  // 是否已初始化
  isInitialized: boolean;

  // ── Actions ──────────────────────────────────────────────────────────

  /** 初始化（订阅 Chat Store 和 Agents Store） */
  initialize: () => void;

  /** 清理 */
  cleanup: () => void;

  /** 处理流式消息（提取 tool_use） */
  processStreamingMessage: (message: unknown, agentId: string, isSending: boolean) => void;

  /** 同步代理列表 */
  syncAgents: (agents: Array<{ id: string; name: string; workspace?: string }>) => void;

  /** 更新代理活动状态 */
  updateAgentActivity: (agentId: string, isActive: boolean, tool?: string, filePath?: string) => void;

  /** 添加活动日志 */
  addActivityLog: (entry: Omit<ActivityLogEntry, 'id'>) => void;

  /** 设置工作区根目录 */
  setWorkspaceRoot: (agentId: string, workspace: string) => void;

  /** 清除日志 */
  clearLogs: () => void;

  /** 重置已处理工具 */
  resetProcessedTools: () => void;

  /** 更新统计信息 */
  updateStats: () => void;

  /** 获取角色数组 */
  getCharactersArray: () => Character[];
}

// ── Subscription cleanup ─────────────────────────────────────────────

let chatUnsubscribe: (() => void) | null = null;
let backgroundUnsubscribers: Array<() => void> = [];
let agentsUnsubscribe: (() => void) | null = null;
let prevSendingState = false;
let prevStreamingMessage: unknown = null;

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
  processedToolIds: new Set(),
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
          import('./chat').then(({ useChatStore }) => {
            if (agentId === useChatStore.getState().currentAgentId) return; // 交给 chatStore 处理
            
            const phase = data.phase ?? p.phase;
            const officeStore = get();
            
            if (!gameState.getCharacter(agentId)) {
              gameState.addCharacter(agentId, agentId);
            }
            
            if (phase === 'completed' || phase === 'done' || phase === 'error' || phase === 'failed') {
              officeStore.updateAgentActivity(agentId, false);
              officeStore.resetProcessedTools();
            } else if (phase === 'started') {
              const ch = gameState.getCharacter(agentId);
              if (ch) ch.isActive = true;
            }
          });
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
        
        import('./chat').then(({ useChatStore }) => {
          if (agentId === useChatStore.getState().currentAgentId) return; // 交给 chatStore 处理
          
          const state = payload.state || chatData.state;
          const officeStore = get();
          
          if (!gameState.getCharacter(agentId)) {
            gameState.addCharacter(agentId, agentId);
          }
          
          if (state === 'final' || state === 'error' || state === 'aborted' || payload.stopReason || payload.stop_reason) {
            officeStore.updateAgentActivity(agentId, false);
            officeStore.resetProcessedTools();
            return;
          }
  
          // 从原始 delta 提取 toolName (针对后台渠道消息)
          let toolName = '';
          if (Array.isArray(payload.tool_calls)) {
            for (const tc of payload.tool_calls) {
              if (tc.function && tc.function.name) {
                toolName = tc.function.name;
                break;
              }
            }
          } else if (Array.isArray(payload.content)) {
            for (const block of payload.content) {
              if ((block.type === 'tool_use' || block.type === 'toolCall') && block.name) {
                toolName = block.name;
                break;
              }
            }
          }
  
          if (toolName) {
            const ch = gameState.getCharacter(agentId);
            if (ch && ch.currentTool !== toolName) {
              startWorking(ch, toolName, gameState.seats);
              const toolInfo = getToolLabel(toolName);
              gameState.showBubble(agentId, 'task', `${toolInfo.icon} ${toolInfo.label}`);
            }
          }
        });
      })
    );
    // --------------------------------

    // 动态导入 Chat Store 避免循环依赖
    import('./chat').then(({ useChatStore }) => {
      console.log('[Office Store] Chat Store subscription setup...');
      chatUnsubscribe = useChatStore.subscribe((state) => {
        const officeStore = get();
        const agentId = state.currentAgentId || 'main';

        // 调试日志：监控 Chat Store 状态变化
        console.log(`[Office Store] Chat state changed: sending=${state.sending}, hasStreamingMessage=${!!state.streamingMessage}, agentId=${agentId}`);

        // 确保角色存在
        if (!gameState.getCharacter(agentId)) {
          // addCharacter 内部已经调用 initMatrixEffect
          gameState.addCharacter(agentId, agentId);
        }

        // 获取角色
        const ch = gameState.getCharacter(agentId);

        // 监听 sending 状态变化
        if (ch) {
          if (state.sending && !prevSendingState) {
            // 开始发送 → 代理开始工作
            ch.isActive = true;
          } else if (!state.sending && prevSendingState) {
            // 停止发送 → 代理停止工作
            officeStore.updateAgentActivity(agentId, false);
            officeStore.resetProcessedTools();
          }
        }
        prevSendingState = state.sending;

        // 处理流式消息中的 tool_use
        if (state.streamingMessage && state.streamingMessage !== prevStreamingMessage) {
          console.log('[Office Store] Processing streaming message...', {
            messageType: typeof state.streamingMessage,
            hasContent: !!(state.streamingMessage as Record<string, unknown>)?.content,
          });
          officeStore.processStreamingMessage(state.streamingMessage, agentId, state.sending);
        }
        prevStreamingMessage = state.streamingMessage;
      });
    }).catch((err) => {
      console.error('Failed to subscribe to chat store:', err);
    });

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

    set({ isInitialized: true });
  },

  // ── cleanup ────────────────────────────────────────────────────────

  cleanup: () => {
    backgroundUnsubscribers.forEach(unsub => unsub());
    backgroundUnsubscribers = [];
    if (chatUnsubscribe) {
      chatUnsubscribe();
      chatUnsubscribe = null;
    }
    if (agentsUnsubscribe) {
      agentsUnsubscribe();
      agentsUnsubscribe = null;
    }
    prevSendingState = false;
    prevStreamingMessage = null;
    set({ isInitialized: false });
  },

  // ── processStreamingMessage ────────────────────────────────────────

  processStreamingMessage: (message, agentId, isSending) => {
    console.log(`[Office Store] processStreamingMessage called: agentId=${agentId}, isSending=${isSending}`);
    if (!isSending) {
      console.log('[Office Store] Skipping: not sending');
      return;
    }

    const toolUses = parseToolUseFromMessage(message);
    console.log(`[Office Store] Parsed ${toolUses.length} tool uses from message`);
    const { processedToolIds, workspaceRoots } = get();

    for (const { toolId, toolName, filePath } of toolUses) {
      const ch = gameState.getCharacter(agentId);
      if (!ch) continue;

      if (processedToolIds.has(toolId)) {
        // 如果已经处理过，但现在有了新的 filePath，更新气泡和状态
        if (filePath && ch.currentFilePath !== filePath && ch.currentTool === toolName) {
          ch.currentFilePath = filePath;
          const workspace = workspaceRoots[agentId] || '';
          ch.area = extractRoomFromPath(filePath, workspace);
          
          const toolInfo = getToolLabel(toolName);
          const bubbleText = `${toolInfo.icon} ${toolInfo.label}`;
          const bubbleSubText = extractFileName(filePath);
          gameState.showBubble(agentId, 'task', bubbleText, bubbleSubText ?? undefined);
        }
        continue;
      }

      console.log(`[Office Store] Processing tool: ${toolName} (${toolId}), filePath=${filePath}`);
      // 标记已处理
      processedToolIds.add(toolId);

      // 设置当前工具，触发工作动画
      startWorking(ch, toolName, gameState.seats);

      // 设置文件路径
      ch.currentFilePath = filePath;

      // 从文件路径提取区域
      const workspace = workspaceRoots[agentId] || '';
      const room = filePath ? extractRoomFromPath(filePath, workspace) : 'root';
      ch.area = room;

      // 获取工具标签
      const toolInfo = getToolLabel(toolName);

      // 显示 task 气泡
      const bubbleText = `${toolInfo.icon} ${toolInfo.label}`;
      const bubbleSubText = extractFileName(filePath);
      gameState.showBubble(agentId, 'task', bubbleText, bubbleSubText ?? undefined);

      // 添加活动日志
      get().addActivityLog({
        timestamp: Date.now(),
        agentId,
        agentName: ch.name,
        action: toolName,
        actionLabel: `${toolInfo.icon} ${toolInfo.label}`,
        filePath,
        directory: filePath ? extractDirectory(filePath) : null,
        room,
        status: 'running',
      });
    }

    get().updateStats();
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
        gameState.showBubble(agentId, 'task', bubbleText, bubbleSubText ?? undefined);
      }
    } else {
      // 显示 complete 气泡（如果之前有工具在执行）
      if (ch.currentTool) {
        const bubbleSubText = extractFileName(ch.currentFilePath);
        gameState.showBubble(agentId, 'complete', '✅ 完成', bubbleSubText ?? undefined);
      } else {
        // 没有工具执行，直接消除气泡
        gameState.dismissBubble(agentId);
      }

      ch.isActive = false;
      stopWorking(ch);
      ch.currentTool = null;
      ch.currentAction = null;
      ch.currentFilePath = null;
    }

    get().updateStats();
  },

  // ── addActivityLog ─────────────────────────────────────────────────

  addActivityLog: (entry) => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
    };

    set((state) => {
      const logs = [newEntry, ...state.activityLog].slice(0, MAX_LOG_ENTRIES);

      const stats = { ...state.stats };
      stats.totalActions++;
      stats.lastUpdated = Date.now();
      if (entry.room) {
        stats.actionsByRoom = stats.actionsByRoom || {};
        stats.actionsByRoom[entry.room] = (stats.actionsByRoom[entry.room] || 0) + 1;
      }
      stats.actionsByAgent = stats.actionsByAgent || {};
      stats.actionsByAgent[entry.agentId] = (stats.actionsByAgent[entry.agentId] || 0) + 1;

      return { activityLog: logs, stats };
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

  resetProcessedTools: () => {
    set({ processedToolIds: new Set() });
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
