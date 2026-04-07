/**
 * Result Bubble Page
 * OpenClaw 执行结果显示气泡 - 游戏化风格
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { invokeIpc } from '@/lib/api-client';
import { Check, AlertCircle, Info } from 'lucide-react';

function decodeBubbleText(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const ResultBubble: React.FC = () => {
  const [searchParams] = useSearchParams();
  const text = decodeBubbleText(searchParams.get('text') || '');
  const type = (searchParams.get('type') || 'success') as 'success' | 'error' | 'info';
  const sessionId = searchParams.get('sessionId') || '';
  const typingSpeedMs = Number(searchParams.get('typingSpeedMs') || 42);
  const holdDurationMs = Number(searchParams.get('holdDurationMs') || 1400);
  const [visibleLength, setVisibleLength] = useState(0);
  const finishedRef = useRef(false);
  const [prevText, setPrevText] = useState(text);

  if (text !== prevText) {
    setPrevText(text);
    setVisibleLength(0);
  }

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
  const displayText = useMemo(() => text.slice(0, visibleLength), [text, visibleLength]);

  useEffect(() => {
    const shouldPlayTypingAudio = window.electron?.platform !== 'darwin';
    const AudioCtor = window.AudioContext || (window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    let audioContext: AudioContext | null = null;
    let typingTimer: number | null = null;
    let holdTimer: number | null = null;

    const playTick = () => {
      if (!shouldPlayTypingAudio) return;
      try {
        audioContext = audioContext || (AudioCtor ? new AudioCtor() : null);
        if (!audioContext) return;

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const now = audioContext.currentTime;

        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(720, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.018, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.07);
      } catch {
        // ignore audio errors
      }
    };

    const finishSpeech = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      invokeIpc('result-bubble:finished', { sessionId }).catch(() => {
        // ignore IPC errors
      });
    };

    finishedRef.current = false;

    if (!text) {
      holdTimer = window.setTimeout(finishSpeech, Math.max(holdDurationMs, 400));
      return () => {
        if (holdTimer !== null) window.clearTimeout(holdTimer);
      };
    }

    typingTimer = window.setInterval(() => {
      setVisibleLength((prev) => {
        if (prev >= text.length) {
          if (typingTimer !== null) {
            window.clearInterval(typingTimer);
            typingTimer = null;
          }
          return prev;
        }
        const next = Math.min(prev + 1, text.length);
        if (next !== prev && next % 2 === 1) {
          playTick();
        }
        return next;
      });
    }, Math.max(typingSpeedMs, 20));

    return () => {
      if (typingTimer !== null) window.clearInterval(typingTimer);
      if (holdTimer !== null) window.clearTimeout(holdTimer);
    };
  }, [holdDurationMs, sessionId, text, typingSpeedMs]);

  // 单独的 effect 处理完成状态
  useEffect(() => {
    if (text && visibleLength >= text.length) {
      const holdTimer = window.setTimeout(() => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        invokeIpc('result-bubble:finished', { sessionId }).catch(() => {});
      }, Math.max(holdDurationMs, 500));
      return () => window.clearTimeout(holdTimer);
    }
  }, [visibleLength, text, holdDurationMs, sessionId]);

  return (
    <div
      data-testid="result-bubble-page"
      onClick={() => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        invokeIpc('result-bubble:finished', { sessionId }).catch(() => {});
      }}
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        paddingBottom: '20px', // leave room for arrow
        cursor: 'pointer', // 允许用户点击关闭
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
        {/* Nametag overlay */}
        <div
          style={{
            position: 'absolute',
            top: '-14px',
            left: '16px',
            background: color,
            color: '#fff',
            padding: '2px 12px',
            borderRadius: '8px',
            border: '2px solid #1e293b',
            fontSize: '12px',
            fontWeight: 800,
            letterSpacing: '0.05em',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            boxShadow: '0 2px 0 #1e293b',
          }}
        >
          <Icon className="w-3 h-3" strokeWidth={3} />
          MCLAW
        </div>

        {/* Main Dialogue Box */}
        <div
          style={{
            position: 'relative',
            borderRadius: '16px',
            background: '#ffffff',
            padding: '20px 16px 16px',
            border: '3px solid #1e293b',
            boxShadow: 'inset 0 -4px 0 rgba(0,0,0,0.05), 0 4px 0 #1e293b',
            maxHeight: '140px',
            overflowY: 'auto',
          }}
        >
          <p
            style={{
              fontSize: '15px',
              color: '#1e293b',
              lineHeight: 1.6,
              margin: 0,
              fontWeight: 600,
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
              minHeight: '48px',
            }}
          >
            <span data-testid="result-bubble-text">{displayText}</span>
            <span
              aria-hidden
              style={{
                display: visibleLength < text.length ? 'inline-block' : 'none',
                width: '8px',
                height: '14px',
                marginLeft: '4px',
                verticalAlign: 'middle',
                background: color,
                animation: 'petBubbleCursor 0.8s steps(2) infinite',
                borderRadius: '2px',
              }}
            />
          </p>

          {/* Next/Finish Indicator */}
          <div
            style={{
              position: 'absolute',
              bottom: '10px',
              right: '12px',
              opacity: visibleLength >= text.length ? 1 : 0,
              transition: 'opacity 0.3s',
              animation: visibleLength >= text.length ? 'petBubbleBounce 1s infinite' : 'none',
            }}
          >
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: '6px solid transparent',
                borderRight: '6px solid transparent',
                borderTop: `8px solid ${color}`,
              }}
            />
          </div>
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
          @keyframes petBubbleCursor {
            0%, 49% { opacity: 1; }
            50%, 100% { opacity: 0; }
          }
          @keyframes petBubbleFloat {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-4px); }
          }
          @keyframes petBubbleBounce {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(3px); }
          }
        `}
      </style>
    </div>
  );
};

export default ResultBubble;
