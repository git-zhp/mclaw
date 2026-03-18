/**
 * AgentTooltip Component
 * 悬停时显示的代理信息提示
 */

import type { Character } from '../office-types';
import { getToolLabel } from '../office-types';

interface AgentTooltipProps {
  character: Character | null;
  position: { x: number; y: number } | null;
}

export function AgentTooltip({ character, position }: AgentTooltipProps) {
  if (!character || !position) return null;

  const toolInfo = character.currentTool ? getToolLabel(character.currentTool) : null;

  return (
    <div
      className="absolute z-50 pointer-events-none"
      style={{
        left: position.x,
        top: Math.max(8, position.y - 80),
        transform: 'translateX(-50%)',
      }}
    >
      <div className="bg-gray-900/95 border border-gray-700/80 rounded-lg px-3 py-2 shadow-xl backdrop-blur-sm min-w-[140px]">
        {/* 代理名称 */}
        <div className="font-mono font-bold text-white text-sm truncate max-w-[180px]">
          {character.name}
        </div>

        {/* 状态 */}
        <div className="flex items-center gap-1.5 mt-0.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              character.isActive ? 'bg-green-400 animate-pulse' : 'bg-gray-500'
            }`}
          />
          <span
            className={`text-xs ${character.isActive ? 'text-green-400' : 'text-gray-400'}`}
          >
            {character.isActive ? 'Working' : 'Idle'}
          </span>
        </div>

        {/* 当前工具 */}
        {toolInfo && (
          <div className="text-xs text-green-400/90 mt-1 font-mono">
            {toolInfo.icon} {toolInfo.label}
          </div>
        )}

        {/* 当前文件 */}
        {character.currentFilePath && (
          <div className="text-[10px] text-gray-500 mt-1 truncate max-w-[180px] font-mono">
            📄 {character.currentFilePath.split('/').pop()}
          </div>
        )}

        {/* 区域 */}
        {character.area && character.area !== 'root' && (
          <div className="text-[10px] text-gray-500 mt-0.5">
            📍 {character.area}
          </div>
        )}

        {/* 小三角指示器 */}
        <div
          className="absolute left-1/2 -bottom-1 w-2 h-2 bg-gray-900/95 border-r border-b border-gray-700/80 transform rotate-45 -translate-x-1/2"
        />
      </div>
    </div>
  );
}
