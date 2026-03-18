/**
 * Office Page Component
 * 像素办公室可视化页面 - 最大化 Canvas 可视空间
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAgentsStore } from '@/stores/agents';
import { useGatewayStore } from '@/stores/gateway';
import { useOfficeStore } from '@/stores/office';
import {
  AlertCircle,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  PanelRightClose,
  PanelRightOpen,
  Activity,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PixelOffice, PixelOfficeHandle } from './PixelOffice';
import { ActivityLogPanel } from './ActivityLogPanel';
import { StatsBar } from './components/StatsBar';
import { AgentTooltip } from './components/AgentTooltip';
import type { Character } from './office-types';
import { getToolLabel, PALETTE_COLORS } from './office-types';
import { MIN_ZOOM, MAX_ZOOM, DEFAULT_ZOOM_FACTOR } from './engine/constants';

export default function Office() {
  const { t } = useTranslation('office');
  const officeRef = useRef<PixelOfficeHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Stores
  const { agents, fetchAgents } = useAgentsStore();
  const gatewayStatus = useGatewayStore((state) => state.status);
  const { gameState, activityLog, stats, initialize, clearLogs, setWorkspaceRoot } =
    useOfficeStore();

  // Local state
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'details' | 'log'>('log');
  const [characterCount, setCharacterCount] = useState(0);
  
  // Tooltip state
  const [hoveredAgent, setHoveredAgent] = useState<Character | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Initialize office store
  useEffect(() => {
    initialize();
  }, [initialize]);

  // Fetch agents
  useEffect(() => {
    void fetchAgents();
  }, [fetchAgents]);

  // Sync agents from store to gameState
  useEffect(() => {
    for (const agent of agents) {
      if (agent.workspace) {
        setWorkspaceRoot(agent.id, agent.workspace.replace(/^~/, ''));
      }
    }
  }, [agents, setWorkspaceRoot]);

  // 定期更新角色计数（因为 gameState 是命令式对象）
  useEffect(() => {
    const updateCounts = () => {
      const chars = Array.from(gameState.characters.values());
      setCharacterCount(chars.length);
    };

    updateCounts();
    const interval = setInterval(updateCounts, 500);
    return () => clearInterval(interval);
  }, [gameState]);

  // Handlers
  const handleZoomIn = useCallback(() => {
    gameState.setZoom(Math.min(gameState.zoom + 0.5, MAX_ZOOM));
  }, [gameState]);

  const handleZoomOut = useCallback(() => {
    gameState.setZoom(Math.max(gameState.zoom - 0.5, MIN_ZOOM));
  }, [gameState]);

  const handleReset = useCallback(() => {
    gameState.setZoom(DEFAULT_ZOOM_FACTOR * (window.devicePixelRatio || 1));
    // eslint-disable-next-line react-hooks/immutability -- gameState is a mutable game engine instance
    gameState.cameraX = 0;
    gameState.cameraY = 0;
    gameState.targetCameraX = 0;
    gameState.targetCameraY = 0;
    gameState.cameraFollowId = null;
    gameState.selectAgent(null);
    setSelectedAgentId(null);
  }, [gameState]);

  const handleAgentSelect = useCallback(
    (agentId: string | null) => {
      setSelectedAgentId(agentId);
      gameState.selectAgent(agentId);
      
      // 如果选中了代理，切换到详情面板并确保面板打开
      if (agentId) {
        setActiveTab('details');
        if (!rightPanelOpen) setRightPanelOpen(true);
      }
    },
    [gameState, rightPanelOpen]
  );

  const handleAgentHover = useCallback(
    (agentId: string | null, screenPos?: { x: number; y: number }) => {
      if (agentId && screenPos) {
        const ch = gameState.getCharacter(agentId);
        setHoveredAgent(ch || null);
        setTooltipPos({ x: screenPos.x, y: screenPos.y });
      } else {
        setHoveredAgent(null);
        setTooltipPos(null);
      }
    },
    [gameState],
  );

  const handleSelectAgentFromLog = useCallback(
    (agentId: string) => {
      setSelectedAgentId(agentId || null);
      gameState.selectAgent(agentId || null);
      if (agentId) {
        // eslint-disable-next-line react-hooks/immutability -- gameState is a mutable game engine instance
        gameState.cameraFollowId = agentId;
        officeRef.current?.centerOnAgent(agentId);
        setActiveTab('details');
      }
    },
    [gameState]
  );

  // Selected character
  const selectedCharacter = useMemo((): Character | null => {
    if (!selectedAgentId) return null;
    return gameState.getCharacter(selectedAgentId) || null;
  }, [selectedAgentId, gameState, characterCount]); // eslint-disable-line react-hooks/exhaustive-deps -- characterCount intentionally triggers re-computation

  const selectedAgent = useMemo(() => {
    if (!selectedAgentId) return null;
    return agents.find((a) => a.id === selectedAgentId) || null;
  }, [agents, selectedAgentId]);

  // 当前缩放百分比
  const zoomPercent = Math.round((gameState.zoom / (window.devicePixelRatio || 1)) * 100);

  return (
    <div ref={containerRef} className="flex flex-col h-full bg-[#0a0a14]">
      {/* 紧凑顶栏 */}
      <header className="flex items-center justify-between px-4 py-2 bg-gray-900/80 border-b border-gray-800/50 backdrop-blur-sm">
        {/* 左侧：标题 */}
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold text-white font-mono flex items-center gap-1.5">
            <span className="text-green-400">{'>'}</span>
            <span>Agent Office</span>
          </h1>
        </div>

        {/* 中间：统计栏 */}
        <StatsBar stats={stats} />

        {/* 右侧：控制按钮 */}
        <div className="flex items-center gap-2">
          {/* 缩放控制 */}
          <div className="flex items-center gap-1 bg-gray-800/50 rounded-lg px-2 py-1 border border-gray-700/50">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleZoomOut}
              className="h-6 w-6 text-gray-400 hover:text-white hover:bg-gray-700/50"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <span className="text-xs text-gray-400 font-mono min-w-[3rem] text-center tabular-nums">
              {zoomPercent}%
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleZoomIn}
              className="h-6 w-6 text-gray-400 hover:text-white hover:bg-gray-700/50"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <div className="w-px h-4 bg-gray-700/50 mx-1" />
            <Button
              variant="ghost"
              size="icon"
              onClick={handleReset}
              className="h-6 w-6 text-gray-400 hover:text-white hover:bg-gray-700/50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* 面板开关 */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRightPanelOpen(!rightPanelOpen)}
            className={`h-7 px-2 text-xs font-mono ${
              rightPanelOpen ? 'text-green-400 bg-green-500/10' : 'text-gray-400'
            } hover:bg-gray-700/50`}
          >
            {rightPanelOpen ? (
              <PanelRightClose className="h-4 w-4 mr-1" />
            ) : (
              <PanelRightOpen className="h-4 w-4 mr-1" />
            )}
            Panel
          </Button>
        </div>
      </header>

      {/* Gateway warning */}
      {gatewayStatus.state !== 'running' && (
        <div className="mx-4 mt-2 p-2 rounded-lg border border-yellow-500/30 bg-yellow-500/10 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-yellow-400 flex-shrink-0" />
          <span className="text-yellow-300 text-xs font-medium">{t('gatewayWarning')}</span>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Canvas area */}
        <div className="flex-1 relative">
          <PixelOffice
            ref={officeRef}
            gameState={gameState}
            onAgentSelect={handleAgentSelect}
            onAgentHover={handleAgentHover}
          />
          
          {/* Agent Tooltip */}
          <AgentTooltip character={hoveredAgent} position={tooltipPos} />
        </div>

        {/* Right panel - 可收起 */}
        <div
          className={`border-l border-gray-800/50 bg-gray-900/95 flex flex-col transition-all duration-300 ease-in-out overflow-hidden ${
            rightPanelOpen ? 'w-80' : 'w-0'
          }`}
        >
          {rightPanelOpen && (
            <>
              {/* 标签切换 */}
              <div className="flex border-b border-gray-800/50 flex-shrink-0">
                <button
                  onClick={() => setActiveTab('details')}
                  className={`flex-1 py-2.5 text-xs font-mono flex items-center justify-center gap-1.5 transition-colors ${
                    activeTab === 'details'
                      ? 'text-green-400 bg-green-500/10 border-b-2 border-green-400'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/50'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </button>
                <button
                  onClick={() => setActiveTab('log')}
                  className={`flex-1 py-2.5 text-xs font-mono flex items-center justify-center gap-1.5 transition-colors ${
                    activeTab === 'log'
                      ? 'text-green-400 bg-green-500/10 border-b-2 border-green-400'
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/50'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Activity
                </button>
              </div>

              {/* 面板内容 */}
              <div className="flex-1 overflow-hidden">
                {activeTab === 'log' ? (
                  <ActivityLogPanel
                    logs={activityLog}
                    selectedAgentId={selectedAgentId}
                    selectedRoomId={null}
                    onClearLogs={clearLogs}
                    onSelectAgent={handleSelectAgentFromLog}
                    onSelectRoom={() => {}}
                  />
                ) : (
                  <div className="h-full overflow-y-auto">
                    {selectedCharacter && selectedAgent ? (
                      <AgentDetailsPanel agent={selectedAgent} character={selectedCharacter} />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full text-gray-600 py-8">
                        <div className="text-3xl mb-2">👾</div>
                        <p className="text-xs font-mono">{t('panel.selectHint')}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Agent Details Panel
function AgentDetailsPanel({
  agent,
  character,
}: {
  agent: { id: string; name: string; modelDisplay?: string; workspace?: string };
  character: Character;
}) {
  const { t } = useTranslation('office');
  const toolInfo = getToolLabel(character.currentTool);
  const paletteColor = PALETTE_COLORS[character.palette % PALETTE_COLORS.length];

  return (
    <div className="p-4 space-y-3">
      {/* 头部：头像 + 名称 */}
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-lg border-2 border-gray-700 flex items-center justify-center"
          style={{ backgroundColor: paletteColor.body }}
        >
          <span className="text-lg">{character.isActive ? '💻' : '😴'}</span>
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-mono font-bold text-white text-sm truncate">
            {agent.name}
          </h3>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                character.isActive ? 'bg-green-400 animate-pulse' : 'bg-gray-500'
              }`}
            />
            <span
              className={`text-xs ${
                character.isActive ? 'text-green-400' : 'text-gray-500'
              }`}
            >
              {character.isActive ? t('agentPanel.working') : t('agentPanel.idle')}
            </span>
          </div>
        </div>
      </div>

      {/* 当前工具 */}
      {character.currentTool && (
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
            Current Tool
          </div>
          <div className="text-sm text-green-400 font-mono flex items-center gap-1.5">
            <span>{toolInfo.icon}</span>
            <span>{toolInfo.label}</span>
          </div>
        </div>
      )}

      {/* 当前文件 */}
      {character.currentFilePath && (
        <div className="bg-purple-500/10 rounded-lg p-3 border border-purple-500/20">
          <div className="text-[10px] text-purple-400 uppercase tracking-wider mb-1">
            {t('agentPanel.currentFile')}
          </div>
          <div className="text-xs font-mono text-purple-300 break-all">
            {character.currentFilePath}
          </div>
        </div>
      )}

      {/* 区域 */}
      <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
        <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
          {t('agentPanel.area', 'Area')}
        </div>
        <div className="text-sm text-gray-300 font-mono capitalize">
          {character.area || 'root'}
        </div>
      </div>

      {/* 位置 */}
      <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
        <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
          {t('agentPanel.position', 'Position')}
        </div>
        <div className="text-sm font-mono text-gray-400">
          Tile ({character.tileCol}, {character.tileRow})
        </div>
      </div>

      {/* 状态 */}
      <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
        <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
          State
        </div>
        <div className="text-sm font-mono text-gray-300 capitalize">
          {character.state}
        </div>
      </div>

      {/* 模型 */}
      {agent.modelDisplay && (
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
            {t('agentPanel.model')}
          </div>
          <div className="text-sm text-gray-300">{agent.modelDisplay}</div>
        </div>
      )}

      {/* 工作区 */}
      {agent.workspace && (
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
            {t('agentPanel.workspace')}
          </div>
          <div className="text-xs font-mono text-gray-500 break-all">
            {agent.workspace}
          </div>
        </div>
      )}
    </div>
  );
}

// 兼容导出
export { Office };
