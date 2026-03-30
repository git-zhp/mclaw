/**
 * Speech Bubble Page
 * 语音识别确认气泡 - 极简设计
 * 一行文字 + 右侧对勾确认
 */

import React, { useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { invokeIpc } from '@/lib/api-client';
import { Check } from 'lucide-react';

const SpeechBubble: React.FC = () => {
  const [searchParams] = useSearchParams();
  const text = searchParams.get('text') || '';

  // Handle confirm
  const handleConfirm = useCallback(() => {
    if (!text.trim()) {
      invokeIpc('speech-bubble:cancel');
      return;
    }
    invokeIpc('speech-bubble:confirm', { confirmed: true, text: text.trim() });
  }, [text]);

  // Handle cancel
  const handleCancel = useCallback(() => {
    invokeIpc('speech-bubble:cancel');
  }, []);

  // Handle keyboard
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirm();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleConfirm, handleCancel]);

  // Set transparent window styles
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');

    html.classList.add('speech-bubble-html');
    body.classList.add('speech-bubble-body');
    root?.classList.add('speech-bubble-root');

    return () => {
      html.classList.remove('speech-bubble-html');
      body.classList.remove('speech-bubble-body');
      root?.classList.remove('speech-bubble-root');
    };
  }, []);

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
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '10px 14px',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.1)',
          maxWidth: '280px',
          position: 'relative',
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

        {/* 文字 */}
        <span
          style={{
            fontSize: '14px',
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

        {/* 对勾确认按钮 */}
        <button
          onClick={handleConfirm}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '28px',
            height: '28px',
            background: '#22c55e',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'transform 0.1s ease',
          }}
          onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.9)'}
          onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
          onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
        >
          <Check className="w-4 h-4" style={{ color: '#ffffff' }} />
        </button>
      </div>
    </div>
  );
};

export default SpeechBubble;