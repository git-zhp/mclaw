/**
 * StatsBar Component
 * 紧凑的顶部统计信息栏，像素风格设计
 */

import type { OfficeStats } from '../office-types';

interface StatsBarProps {
  stats: OfficeStats;
  className?: string;
}

interface StatItem {
  label: string;
  value: number;
  icon: string;
}

export function StatsBar({ stats, className = '' }: StatsBarProps) {
  const items: StatItem[] = [
    { label: 'Agents', value: stats.totalAgents, icon: '👾' },
    { label: 'Active', value: stats.activeAgents, icon: '⚡' },
    { label: 'Rooms', value: stats.totalWorkspaces, icon: '🏠' },
    { label: 'Actions', value: stats.totalActions, icon: '🔧' },
  ];

  return (
    <div
      className={`flex items-center gap-4 px-4 py-1.5 bg-gray-800/50 rounded-lg border border-gray-700/50 ${className}`}
    >
      {items.map((item, index) => (
        <div key={item.label} className="flex items-center gap-2">
          {/* 分隔线（第一个除外） */}
          {index > 0 && <div className="w-px h-4 bg-gray-700/50" />}
          
          <span className="text-sm">{item.icon}</span>
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-base font-bold text-green-400 tabular-nums">
              {item.value}
            </span>
            <span className="text-[10px] text-gray-500 uppercase tracking-wider">
              {item.label}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
