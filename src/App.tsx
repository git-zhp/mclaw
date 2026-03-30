/**
 * Root Application Component
 * Handles routing and global providers
 */
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Component, useEffect } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Toaster } from 'sonner';
import i18n from './i18n';
import { MainLayout } from './components/layout/MainLayout';
import { StartupScreen } from './components/startup/StartupScreen';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Models } from './pages/Models';
import { Chat } from './pages/Chat';
import { Agents } from './pages/Agents';
import { Channels } from './pages/Channels';
import { Skills } from './pages/Skills';
import { Cron } from './pages/Cron';
import { Settings } from './pages/Settings';
import { Setup } from './pages/Setup';
import { Login } from './pages/Login';
import DesktopPet from './pages/DesktopPet';
import SpeechBubble from './pages/SpeechBubble';
import ResultBubble from './pages/ResultBubble';
import { useSettingsStore } from './stores/settings';
import { useStartupStore } from './stores/startup';
import { applyGatewayTransportPreference } from './lib/api-client';


/**
 * Error Boundary to catch and display React rendering errors
 */
class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('React Error Boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '40px',
          color: '#f87171',
          background: '#0f172a',
          minHeight: '100vh',
          fontFamily: 'monospace'
        }}>
          <h1 style={{ fontSize: '24px', marginBottom: '16px' }}>Something went wrong</h1>
          <pre style={{
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            background: '#1e293b',
            padding: '16px',
            borderRadius: '8px',
            fontSize: '14px'
          }}>
            {this.state.error?.message}
            {'\n\n'}
            {this.state.error?.stack}
          </pre>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            style={{
              marginTop: '16px',
              padding: '8px 16px',
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useSettingsStore((state) => state.theme);
  const language = useSettingsStore((state) => state.language);
  const setupComplete = useSettingsStore((state) => state.setupComplete);
  const oneApiUser = useSettingsStore((state) => state.oneApiUser);
  const startupPhase = useStartupStore((state) => state.phase);
  const startupProgress = useStartupStore((state) => state.progress);
  const startupMessage = useStartupStore((state) => state.activeMessage);
  const startupError = useStartupStore((state) => state.errorMessage);
  const startupDestination = useStartupStore((state) => state.destination);
  const startStartup = useStartupStore((state) => state.start);
  const retryStartup = useStartupStore((state) => state.retry);
  const shouldBypassStartup = location.pathname.startsWith('/desktop-pet') || location.pathname.startsWith('/speech-bubble') || location.pathname.startsWith('/result-bubble');

  useEffect(() => {
    if (language && language !== i18n.language) {
      i18n.changeLanguage(language);
    }
  }, [language]);

  useEffect(() => {
    if (shouldBypassStartup) {
      return;
    }

    void startStartup();
  }, [shouldBypassStartup, startStartup]);

  useEffect(() => {
    if (shouldBypassStartup || startupPhase !== 'success') {
      return;
    }

    // Handle login destination (only if not already logged in)
    if (startupDestination === '/login' && !oneApiUser) {
      if (!location.pathname.startsWith('/login')) {
        navigate('/login', { replace: true });
      }
      return;
    }

    // Handle setup destination
    if (startupDestination === '/setup') {
      if (!location.pathname.startsWith('/setup')) {
        navigate('/setup', { replace: true });
      }
      return;
    }

    // Already logged in on login page → redirect to home
    if (oneApiUser && location.pathname === '/login') {
      navigate('/', { replace: true });
      return;
    }

    // Not logged in and not on login page → redirect to login
    if (!oneApiUser && !location.pathname.startsWith('/login')) {
      navigate('/login', { replace: true });
      return;
    }

    // Legacy setup check
    if (setupComplete && location.pathname.startsWith('/setup')) {
      navigate('/', { replace: true });
      return;
    }

    if (!setupComplete && !location.pathname.startsWith('/setup') && !location.pathname.startsWith('/login')) {
      navigate('/setup', { replace: true });
    }
  }, [location.pathname, navigate, setupComplete, shouldBypassStartup, startupDestination, startupPhase, oneApiUser]);

  useEffect(() => {
    const handleNavigate = (...args: unknown[]) => {
      const path = args[0];
      if (typeof path === 'string') {
        navigate(path);
      }
    };

    const unsubscribe = window.electron.ipcRenderer.on('navigate', handleNavigate);

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [navigate]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  }, [theme]);

  useEffect(() => {
    applyGatewayTransportPreference();
  }, []);

  return (
    <ErrorBoundary>
      <TooltipProvider delayDuration={300}>
        {shouldBypassStartup || startupPhase === 'success' ? (
          <Routes>
            <Route path="/desktop-pet" element={<DesktopPet />} />
            <Route path="/speech-bubble" element={<SpeechBubble />} />
            <Route path="/result-bubble" element={<ResultBubble />} />
            <Route path="/login" element={<Login />} />
            <Route path="/setup/*" element={<Setup />} />
            <Route element={<MainLayout />}>
              <Route path="/" element={<Chat />} />
              <Route path="/models" element={<Models />} />
              <Route path="/agents" element={<Agents />} />
              <Route path="/channels" element={<Channels />} />
              <Route path="/skills" element={<Skills />} />
              <Route path="/cron" element={<Cron />} />
              <Route path="/settings/*" element={<Settings />} />
            </Route>
          </Routes>
        ) : (
          <StartupScreen
            phase={startupPhase}
            progress={startupProgress}
            activeMessage={startupMessage}
            errorMessage={startupError}
            onRetry={() => {
              void retryStartup();
            }}
          />
        )}
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          style={{ zIndex: 99999 }}
        />
      </TooltipProvider>
    </ErrorBoundary>
  );
}

export default App;
