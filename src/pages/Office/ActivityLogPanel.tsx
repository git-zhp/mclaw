/**
 * Activity Log Panel Component
 * 时间轴风格的活动日志面板
 */
import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Trash2, Search, X } from 'lucide-react';
import type { ActivityLogEntry } from './office-types';
import { getToolLabel } from './office-types';

interface ActivityLogPanelProps {
  logs: ActivityLogEntry[];
  selectedAgentId: string | null;
  selectedRoomId: string | null;
  onClearLogs: () => void;
  onSelectAgent: (agentId: string) => void;
  onSelectRoom: (roomId: string) => void;
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 1000) return 'now';
  if (diff < 60000) return `${Math.floor(diff / 1000)}s`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  return new Date(timestamp).toLocaleDateString();
}

function formatDuration(ms: number | undefined): string {
  if (!ms) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ActivityLogPanel({
  logs,
  selectedAgentId,
  selectedRoomId,
  onClearLogs,
  onSelectAgent,
  onSelectRoom,
}: ActivityLogPanelProps) {
  const { t } = useTranslation('office');
  const [filter, setFilter] = useState('');

  // 筛选日志
  const filteredLogs = useMemo(() => {
    let filtered = logs;

    // 按选中的代理筛选
    if (selectedAgentId) {
      filtered = filtered.filter((log) => log.agentId === selectedAgentId);
    }

    // 按选中的房间筛选
    if (selectedRoomId) {
      filtered = filtered.filter((log) => log.room?.toLowerCase() === selectedRoomId);
    }

    // 按搜索词筛选
    if (filter) {
      const lower = filter.toLowerCase();
      filtered = filtered.filter(
        (entry) =>
          entry.agentName.toLowerCase().includes(lower) ||
          entry.action.toLowerCase().includes(lower) ||
          entry.actionLabel.toLowerCase().includes(lower) ||
          (entry.filePath && entry.filePath.toLowerCase().includes(lower)) ||
          (entry.room && entry.room.toLowerCase().includes(lower)) ||
          entry.status.toLowerCase().includes(lower)
      );
    }

    return filtered;
  }, [logs, selectedAgentId, selectedRoomId, filter]);

  const hasFilter = selectedAgentId || selectedRoomId || filter;

  return (
    <div className="flex flex-col h-full">
      {/* 搜索栏 */}
      <div className="px-3 py-2 border-b border-gray-800/50 flex-shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-500" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter logs..."
            className="w-full pl-8 pr-8 py-1.5 text-xs font-mono bg-gray-800/50 border border-gray-700/50 rounded-lg text-gray-300 placeholder-gray-600 focus:border-green-500/50 focus:outline-none focus:ring-1 focus:ring-green-500/20 transition-colors"
          />
          {filter && (
            <button
              onClick={() => setFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 日志头部 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-800/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 font-mono">
            {filteredLogs.length}
            {hasFilter ? ` / ${logs.length}` : ''} entries
          </span>
        </div>
        <div className="flex items-center gap-1">
          {hasFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilter('');
                onSelectAgent('');
                onSelectRoom('');
              }}
              className="h-6 px-2 text-[10px] text-gray-500 hover:text-white hover:bg-gray-700/50"
            >
              Clear
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearLogs}
            className="h-6 w-6 p-0 text-gray-500 hover:text-red-400 hover:bg-red-500/10"
            disabled={logs.length === 0}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* 日志列表 - 时间轴风格 */}
      <div className="flex-1 overflow-y-auto">
        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-600 py-8">
            <div className="text-2xl mb-2">📋</div>
            <p className="text-xs font-mono">
              {logs.length === 0 ? t('activityLog.empty') : t('activityLog.noMatch')}
            </p>
          </div>
        ) : (
          <div className="relative px-3 py-2">
            {/* 时间轴竖线 */}
            <div className="absolute left-[18px] top-4 bottom-4 w-px bg-gray-800" />

            {filteredLogs.map((entry) => {
              const toolInfo = getToolLabel(entry.action);
              return (
                <div key={entry.id} className="relative flex items-start gap-3 py-2 group">
                  {/* 时间轴圆点 */}
                  <div
                    className={`relative z-10 w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                      entry.status === 'running'
                        ? 'bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.5)] animate-pulse'
                        : entry.status === 'error'
                          ? 'bg-red-400'
                          : 'bg-gray-600'
                    }`}
                  />

                  {/* 日志内容 */}
                  <div className="flex-1 min-w-0 bg-gray-800/30 rounded-lg p-2 hover:bg-gray-800/50 transition-colors">
                    {/* 第一行：代理名 + 时间 */}
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <button
                        onClick={() => onSelectAgent(entry.agentId)}
                        className="text-xs font-mono font-medium text-gray-300 hover:text-green-400 transition-colors truncate"
                      >
                        {entry.agentName}
                      </button>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {entry.duration && (
                          <span className="text-[10px] text-gray-600 font-mono">
                            {formatDuration(entry.duration)}
                          </span>
                        )}
                        <span className="text-[10px] text-gray-600 font-mono">
                          {formatRelativeTime(entry.timestamp)}
                        </span>
                      </div>
                    </div>

                    {/* 第二行：工具操作 */}
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-mono ${
                          entry.status === 'running'
                            ? 'text-green-400'
                            : entry.status === 'error'
                              ? 'text-red-400'
                              : 'text-gray-400'
                        }`}
                      >
                        {toolInfo.icon} {toolInfo.label}
                      </span>
                      {entry.room && entry.room !== 'root' && (
                        <button
                          onClick={() => onSelectRoom(entry.room!.toLowerCase())}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-gray-700/50 text-gray-400 hover:bg-gray-700 hover:text-gray-300 transition-colors"
                        >
                          {entry.room}
                        </button>
                      )}
                    </div>

                    {/* 第三行：文件路径 */}
                    {entry.filePath && (
                      <div
                        className="mt-1 text-[10px] font-mono text-gray-600 truncate"
                        title={entry.filePath}
                      >
                        {entry.filePath}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
