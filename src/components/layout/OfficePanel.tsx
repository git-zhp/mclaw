/**
 * OfficePanel - 紧凑版 Agent Office 面板
 * 用于在主界面右侧显示 Agent 可视化
 */

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useOfficeStore } from '@/stores/office';
import { useSettingsStore } from '@/stores/settings';
import { PixelOffice } from '@/pages/Office/PixelOffice';
import { getToolLabel, extractFileName } from '@/pages/Office/office-types';
import type { ActivityLogEntry } from '@/pages/Office/office-types';

// 最大显示日志条数
const MAX_MINI_LOG_ENTRIES = 8;

export function OfficePanel() {
  const { gameState, activityLog, initialize } = useOfficeStore();
  const setOfficePanelOpen = useSettingsStore((s) => s.setOfficePanelOpen);

  // 角色计数状态
  const [activeCount, setActiveCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // 初始化 Office Store
  useEffect(() => {
    initialize();
  }, [initialize]);

  // 定期更新角色计数
  useEffect(() => {
    const updateCounts = () => {
      const chars = Array.from(gameState.characters.values());
      setTotalCount(chars.length);
      setActiveCount(chars.filter((c) => c.isActive).length);
    };

    updateCounts();
    const interval = setInterval(updateCounts, 500);
    return () => clearInterval(interval);
  }, [gameState]);

  // 获取最近的活动日志
  const recentLogs = activityLog.slice(0, MAX_MINI_LOG_ENTRIES);

  return (
    <div className="w-80 h-full flex flex-col bg-[#0a0a14] border-l border-gray-800/50">
      {/* 顶部 Header */}
      <header className="flex items-center justify-between px-3 py-2 bg-gray-900/80 border-b border-gray-800/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-white font-mono flex items-center gap-1">
            <span className="text-green-400">{'>'}</span>
            <span>Agent Office</span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {/* Active 计数 */}
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-gray-800/50 rounded text-xs font-mono">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-gray-300">
              {activeCount}/{totalCount}
            </span>
            <span className="text-gray-500">active</span>
          </div>

          {/* 关闭按钮 */}
          <button
            onClick={() => setOfficePanelOpen(false)}
            className="p-1 text-gray-500 hover:text-white hover:bg-gray-700/50 rounded transition-colors"
            aria-label="Close Office Panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Canvas 区域 */}
      <div className="flex-1 min-h-0 relative">
        <PixelOffice
          gameState={gameState}
          compact={true}
        />
      </div>

      {/* 底部迷你活动日志 */}
      <div className="h-[120px] flex-shrink-0 border-t border-gray-800/50 bg-gray-900/50 overflow-hidden">
        <div className="h-full overflow-y-auto">
          {recentLogs.length > 0 ? (
            <div className="py-1">
              {recentLogs.map((log) => (
                <MiniLogEntry key={log.id} log={log} />
              ))}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-gray-600 text-xs font-mono">
              No activity yet
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 迷你日志条目组件
function MiniLogEntry({ log }: { log: ActivityLogEntry }) {
  const toolInfo = getToolLabel(log.action);
  const fileName = extractFileName(log.filePath);

  return (
    <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] hover:bg-gray-800/30 transition-colors">
      {/* Agent 名称 */}
      <span className="text-gray-400 font-mono truncate max-w-[60px]">
        {log.agentName}
      </span>

      {/* 工具图标 */}
      <span className="flex-shrink-0">{toolInfo.icon}</span>

      {/* 文件名 */}
      {fileName && (
        <span className="text-gray-500 font-mono truncate flex-1 min-w-0">
          {fileName}
        </span>
      )}

      {/* 状态指示 */}
      {log.status === 'running' && (
        <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse flex-shrink-0" />
      )}
    </div>
  );
}

export default OfficePanel;
