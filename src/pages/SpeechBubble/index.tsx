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
        paddingBottom: '20px', // leave room for arrow
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '280px',
          maxWidth: '300px',
          animation: 'petBubbleFloat 3s ease-in-out infinite',
          filter: 'drop-shadow(0px 8px 16px rgba(0, 0, 0, 0.15))',
        }}
      >
        {/* Main Dialogue Box */}
        <div
          style={{
            position: 'relative',
            borderRadius: '16px',
            background: '#ffffff',
            padding: '12px 16px',
            border: '3px solid #1e293b',
            boxShadow: 'inset 0 -4px 0 rgba(0,0,0,0.05), 0 4px 0 #1e293b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {/* 文字 */}
          <span
            style={{
              fontSize: '15px',
              color: '#1e293b',
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              whiteSpace: 'normal',
              lineHeight: 1.4,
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
            <Check className="w-4 h-4" style={{ color: '#ffffff' }} strokeWidth={3} />
          </button>
        </div>

        {/* Tail / Arrow pointing down */}
        <div
          style={{
            position: 'absolute',
            bottom: '-12px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '24px',
            height: '14px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: '16px',
              height: '16px',
              background: '#ffffff',
              border: '3px solid #1e293b',
              transform: 'translate(4px, -10px) rotate(45deg)',
              boxShadow: '2px 2px 0 #1e293b',
            }}
          />
        </div>
      </div>

      <style>
        {`
          @keyframes petBubbleFloat {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-4px); }
          }
        `}
      </style>
    </div>
  );
};

export default SpeechBubble;