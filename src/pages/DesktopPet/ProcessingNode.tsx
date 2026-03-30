/**
 * 桌面宠物状态指示器
 * 统一风格：所有状态同一位置、同一样式显示
 */

import React from 'react';
import { Check, Loader2, AlertCircle, Mic } from 'lucide-react';
import type { ProcessingNode } from './useOpenClawRunner';
import type { VoiceStatus } from './types';

/**
 * OpenClaw 工具类型到工作状态的映射
 */
export type WorkState = 'idle' | 'writing' | 'researching' | 'executing' | 'syncing' | 'error';

/**
 * 工作状态配置
 */
export const WORK_STATE_CONFIG: Record<WorkState, { emoji: string; label: string }> = {
  idle: { emoji: '🛋', label: '待命' },
  writing: { emoji: '💻', label: '写代码' },
  researching: { emoji: '🔍', label: '调研中' },
  executing: { emoji: '⚡', label: '执行中' },
  syncing: { emoji: '🔄', label: '同步中' },
  error: { emoji: '🐛', label: '排查中' },
};

/**
 * 从工具名称推断工作状态
 */
export function inferWorkState(toolName: string): WorkState {
  const name = toolName.toLowerCase();

  if (name.includes('write') || name.includes('edit') || name.includes('create') || name.includes('file')) {
    return 'writing';
  }
  if (name.includes('search') || name.includes('query') || name.includes('fetch') || name.includes('read')) {
    return 'researching';
  }
  if (name.includes('exec') || name.includes('run') || name.includes('bash') || name.includes('command')) {
    return 'executing';
  }
  if (name.includes('sync') || name.includes('push') || name.includes('pull') || name.includes('upload')) {
    return 'syncing';
  }

  return 'writing';
}

/**
 * 统一的指示器样式
 */
const indicatorStyle: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  transform: 'translateX(-50%)',
  top: '8px',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  background: '#ffffff',
  borderRadius: '16px',
  padding: '8px 12px',
  boxShadow: '0 2px 12px rgba(0, 0, 0, 0.1)',
  fontSize: '13px',
  maxWidth: '200px',
  whiteSpace: 'nowrap',
};

interface ProcessingNodeProps {
  nodes: ProcessingNode[];
}

/**
 * 处理节点显示
 */
export const ProcessingNodeDisplay: React.FC<ProcessingNodeProps> = ({ nodes }) => {
  if (nodes.length === 0) return null;

  const runningNode = nodes.find(n => n.status === 'running');
  const hasError = nodes.some(n => n.status === 'error');
  const completedCount = nodes.filter(n => n.status === 'completed').length;

  const workState = hasError ? 'error' : (runningNode ? inferWorkState(runningNode.name) : 'writing');
  const config = WORK_STATE_CONFIG[workState];

  return (
    <div style={{ ...indicatorStyle, color: hasError ? '#dc2626' : '#334155' }} onClick={(e) => e.stopPropagation()}>
      {runningNode ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: hasError ? '#ef4444' : '#3b82f6' }} />
          <span>{config.emoji}</span>
          <span>{config.label}</span>
        </>
      ) : (
        <>
          {hasError ? (
            <AlertCircle className="w-3.5 h-3.5" style={{ color: '#ef4444' }} />
          ) : (
            <Check className="w-3.5 h-3.5" style={{ color: '#22c55e' }} />
          )}
          <span>{hasError ? '出错了' : `完成 ${completedCount}/${nodes.length}`}</span>
        </>
      )}
    </div>
  );
};

/**
 * 状态消息
 */
export const StatusMessage: React.FC<{
  type: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
}> = ({ type, message, onDismiss }) => {
  React.useEffect(() => {
    if (onDismiss) {
      const timer = setTimeout(onDismiss, 2000);
      return () => clearTimeout(timer);
    }
  }, [onDismiss]);

  const iconColor = type === 'error' ? '#ef4444' : type === 'success' ? '#22c55e' : '#3b82f6';
  const Icon = type === 'error' ? AlertCircle : type === 'success' ? Check : AlertCircle;

  return (
    <div style={{ ...indicatorStyle, color: '#334155' }} onClick={(e) => e.stopPropagation()}>
      <Icon className="w-3.5 h-3.5" style={{ color: iconColor }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {message}
      </span>
    </div>
  );
};

/**
 * 语音识别指示器 - 所有状态统一风格
 */
export const VoiceRecognitionIndicator: React.FC<{
  status: VoiceStatus;
  duration?: number;
  maxDuration?: number;
  text?: string | null;
  error?: string | null;
  onConfirm?: () => void;
}> = ({ status, duration = 0, maxDuration = 60, text, error, onConfirm }) => {

  // 录音中
  if (status === 'recording') {
    const seconds = Math.floor(duration / 1000);
    const progress = Math.min((duration / 1000 / maxDuration) * 100, 100);

    return (
      <div style={indicatorStyle} onClick={(e) => e.stopPropagation()}>
        <Mic className="w-3.5 h-3.5" style={{ color: '#ef4444' }} />
        <span style={{ color: '#ef4444', fontWeight: 500 }}>
          {Math.floor(seconds / 60)}:{(seconds % 60).toString().padStart(2, '0')}
        </span>
        <div style={{ width: '40px', height: '3px', background: '#e2e8f0', borderRadius: '2px', overflow: 'hidden' }}>
          <div style={{ width: `${progress}%`, height: '100%', background: '#ef4444', transition: 'width 0.1s' }} />
        </div>
      </div>
    );
  }

  // 识别中
  if (status === 'recognizing') {
    return (
      <div style={{ ...indicatorStyle, color: '#3b82f6' }} onClick={(e) => e.stopPropagation()}>
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>识别中...</span>
      </div>
    );
  }

  // 确认状态 - 文字 + 对勾按钮
  if (status === 'confirming' && text) {
    return (
      <div style={indicatorStyle} onClick={(e) => e.stopPropagation()}>
        <span
          style={{
            color: '#334155',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
          }}
          title={text}
        >
          {text}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onConfirm?.();
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '24px',
            height: '24px',
            background: '#22c55e',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Check className="w-3.5 h-3.5" style={{ color: '#ffffff' }} />
        </button>
      </div>
    );
  }

  // 成功
  if (status === 'success' && text) {
    return (
      <div style={{ ...indicatorStyle, color: '#16a34a' }} onClick={(e) => e.stopPropagation()}>
        <Check className="w-3.5 h-3.5" style={{ flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {text}
        </span>
      </div>
    );
  }

  // 失败
  if (status === 'error') {
    return (
      <div style={{ ...indicatorStyle, color: '#dc2626' }} onClick={(e) => e.stopPropagation()}>
        <AlertCircle className="w-3.5 h-3.5" />
        <span>{error || '识别失败'}</span>
      </div>
    );
  }

  // 已取消
  if (status === 'cancelled') {
    return (
      <div style={{ ...indicatorStyle, color: '#64748b' }} onClick={(e) => e.stopPropagation()}>
        <span>已取消</span>
      </div>
    );
  }

  return null;
};

export default ProcessingNodeDisplay;