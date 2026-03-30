/**
 * Result Bubble Page
 * OpenClaw 执行结果显示气泡 - 游戏化风格
 */

import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, AlertCircle, Info } from 'lucide-react';

const ResultBubble: React.FC = () => {
  const [searchParams] = useSearchParams();
  const text = searchParams.get('text') || '';
  const type = (searchParams.get('type') || 'success') as 'success' | 'error' | 'info';

  // Set transparent window styles
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');

    html.classList.add('result-bubble-html');
    body.classList.add('result-bubble-body');
    root?.classList.add('result-bubble-root');

    return () => {
      html.classList.remove('result-bubble-html');
      body.classList.remove('result-bubble-body');
      root?.classList.remove('result-bubble-root');
    };
  }, []);

  // Get icon and color based on type
  const getIconConfig = () => {
    switch (type) {
      case 'success':
        return { Icon: Check, color: '#22c55e' };
      case 'error':
        return { Icon: AlertCircle, color: '#ef4444' };
      case 'info':
        return { Icon: Info, color: '#3b82f6' };
      default:
        return { Icon: Check, color: '#22c55e' };
    }
  };

  const { Icon, color } = getIconConfig();

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        paddingBottom: '8px',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '260px',
          maxWidth: '300px',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '12px 14px',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.1)',
          border: `1px solid ${color}30`,
        }}
      >
        {/* 底部小尾巴 */}
        <div
          style={{
            position: 'absolute',
            bottom: '-8px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '0',
            height: '0',
            borderLeft: '8px solid transparent',
            borderRight: '8px solid transparent',
            borderTop: '8px solid #ffffff',
          }}
        />

        {/* 内容 */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          <Icon className="w-4 h-4" style={{ color, flexShrink: 0, marginTop: '2px' }} />
          <p
            style={{
              fontSize: '14px',
              color: '#334155',
              lineHeight: 1.5,
              margin: 0,
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
            }}
          >
            {text}
          </p>
        </div>
      </div>
    </div>
  );
};

export default ResultBubble;