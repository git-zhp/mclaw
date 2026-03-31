/**
 * One-API Login Component
 * Provides UI for logging into One-API and managing tokens
 */
import { useState, useEffect, useCallback } from 'react';
import {
  Loader2,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Key,
  User,
  Server,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  oneAPIService,
  type OneAPIUser,
  type OneAPIToken,
} from '@/lib/one-api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface OneAPILoginProps {
  onLoginSuccess?: (token: string) => void;
  onTokenSelect?: (token: string) => void;
  showTokenManagement?: boolean;
  className?: string;
}

export function OneAPILogin({
  onLoginSuccess,
  onTokenSelect,
  showTokenManagement = true,
  className,
}: OneAPILoginProps) {
  const { t } = useTranslation(['settings', 'common']);

  // Server configuration
  const [serverUrl, setServerUrl] = useState(oneAPIService.getBaseURL());
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // User state
  const [user, setUser] = useState<OneAPIUser | null>(oneAPIService.getUser() || null);

  // Token state
  const [tokens, setTokens] = useState<OneAPIToken[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [selectedToken, setSelectedToken] = useState<string>(oneAPIService.getActiveToken() || '');

  // New token creation
  const [showCreateToken, setShowCreateToken] = useState(false);
  const [newTokenName, setNewTokenName] = useState('');
  const [creatingToken, setCreatingToken] = useState(false);

  // Test connection to server
  const testConnection = useCallback(async () => {
    setTestingConnection(true);
    setConnectionStatus('idle');

    try {
      oneAPIService.setBaseURL(serverUrl);
      const result = await oneAPIService.testConnection();
      setConnectionStatus(result.success ? 'success' : 'error');

      if (!result.success) {
        toast.error(result.message);
      } else {
        toast.success(t('oneApi.connectionSuccess', 'Connection successful'));
      }
    } catch (e) {
      setConnectionStatus('error');
      toast.error(String(e));
    } finally {
      setTestingConnection(false);
    }
  }, [serverUrl, t]);

  // Handle login
  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setLoginError(t('oneApi.loginRequired', 'Username and password are required'));
      return;
    }

    setLoggingIn(true);
    setLoginError(null);

    try {
      oneAPIService.setBaseURL(serverUrl);
      const result = await oneAPIService.login(username, password);

      if (result.success && result.data) {
        // Login returns quota=0, need to fetch full user info
        const userResult = await oneAPIService.getCurrentUser();
        const fullUser = userResult.success && userResult.data ? userResult.data : result.data;

        setUser(fullUser);
        toast.success(t('oneApi.loginSuccess', 'Login successful'));
        setLoginError(null);

        // Load tokens after login
        await loadTokens();

        // Notify parent of successful login with active token
        const activeToken = oneAPIService.getActiveToken();
        if (activeToken) {
          onLoginSuccess?.(activeToken);
        }
      } else {
        setLoginError(result.message || t('oneApi.loginFailed', 'Login failed'));
      }
    } catch (e) {
      setLoginError(String(e));
    } finally {
      setLoggingIn(false);
    }
  };

  // Handle logout
  const handleLogout = async () => {
    await oneAPIService.logout();
    setUser(null);
    setTokens([]);
    setSelectedToken('');
    setUsername('');
    setPassword('');
  };

  // Load tokens
  const loadTokens = async (): Promise<OneAPIToken[]> => {
    setLoadingTokens(true);
    try {
      const tokenList = await oneAPIService.getTokens();
      setTokens(tokenList);

      // Auto-select first token if none selected
      if (!selectedToken && tokenList.length > 0) {
        const firstToken = tokenList[0].key;
        setSelectedToken(firstToken);
        oneAPIService.setActiveToken(firstToken);
        onTokenSelect?.(firstToken);
      }
      return tokenList;
    } catch (e) {
      console.error('Failed to load tokens:', e);
      return [];
    } finally {
      setLoadingTokens(false);
    }
  };

  // Create new token
  const handleCreateToken = async () => {
    if (!newTokenName.trim()) {
      toast.error(t('oneApi.tokenNameRequired', 'Token name is required'));
      return;
    }

    setCreatingToken(true);
    try {
      const newToken = await oneAPIService.createToken(newTokenName);
      setTokens((prev) => [...prev, newToken]);
      setNewTokenName('');
      setShowCreateToken(false);
      toast.success(t('oneApi.tokenCreated', 'Token created successfully'));

      // Auto-select the new token
      setSelectedToken(newToken.key);
      oneAPIService.setActiveToken(newToken.key);
      onTokenSelect?.(newToken.key);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setCreatingToken(false);
    }
  };

  // Delete token
  const handleDeleteToken = async (tokenId: number) => {
    try {
      const success = await oneAPIService.deleteToken(tokenId);
      if (success) {
        setTokens((prev) => prev.filter((t) => t.id !== tokenId));
        toast.success(t('oneApi.tokenDeleted', 'Token deleted'));
      }
    } catch (e) {
      toast.error(String(e));
    }
  };

  // Select token
  const handleSelectToken = (token: string) => {
    setSelectedToken(token);
    oneAPIService.setActiveToken(token);
    onTokenSelect?.(token);
  };

  // Load tokens on mount if logged in
  useEffect(() => {
    if (user) {
      loadTokens();
    }
  }, [user]);

  return (
    <div className={cn('space-y-6', className)}>
      {/* Server Configuration */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-muted-foreground" />
          <Label className="text-sm font-medium">{t('oneApi.serverUrl', 'Server URL')}</Label>
        </div>
        <div className="flex gap-2">
          <Input
            value={serverUrl}
            onChange={(e) => {
              setServerUrl(e.target.value);
              setConnectionStatus('idle');
            }}
            placeholder="http://192.168.1.180:3001"
            className="flex-1"
          />
          <Button
            variant="outline"
            onClick={testConnection}
            disabled={testingConnection || !serverUrl.trim()}
          >
            {testingConnection ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : connectionStatus === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            ) : connectionStatus === 'error' ? (
              <XCircle className="h-4 w-4 text-red-500" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t('oneApi.serverUrlHelp', 'Enter your One-API server address (without /v1 suffix)')}
        </p>
      </div>

      {/* Login Form (if not logged in) */}
      {!user ? (
        <div className="space-y-4 p-4 rounded-xl border border-black/5 dark:border-white/5 bg-black/[0.02] dark:bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-medium">{t('oneApi.login', 'Login to One-API')}</Label>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t('oneApi.username', 'Username')}</Label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t('oneApi.usernamePlaceholder', 'Enter username')}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t('oneApi.password', 'Password')}</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('oneApi.passwordPlaceholder', 'Enter password')}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <p className="text-sm text-red-500">{loginError}</p>
            )}

            <Button
              onClick={handleLogin}
              disabled={loggingIn || !username.trim() || !password.trim()}
              className="w-full"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('oneApi.loggingIn', 'Logging in...')}
                </>
              ) : (
                t('oneApi.loginButton', 'Login')
              )}
            </Button>
          </div>
        </div>
      ) : (
        /* User Info & Token Management */
        <div className="space-y-4">
          {/* User Info */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <User className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium">{user.display_name || user.username}</p>
                <p className="text-xs text-muted-foreground">
                  {t('oneApi.quota', 'Quota')}: {user.quota != null ? (user.quota / 500000).toLocaleString(undefined, { maximumFractionDigits: 1 }) : 'Unlimited'}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              {t('oneApi.logout', 'Logout')}
            </Button>
          </div>

          {/* Token Management */}
          {showTokenManagement && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Key className="h-4 w-4 text-muted-foreground" />
                  <Label className="text-sm font-medium">{t('oneApi.tokens', 'API Tokens')}</Label>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCreateToken(!showCreateToken)}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  {t('oneApi.newToken', 'New')}
                </Button>
              </div>

              {/* Create Token Form */}
              {showCreateToken && (
                <div className="flex gap-2 p-3 rounded-xl bg-muted/50">
                  <Input
                    value={newTokenName}
                    onChange={(e) => setNewTokenName(e.target.value)}
                    placeholder={t('oneApi.tokenNamePlaceholder', 'Token name')}
                    className="flex-1"
                  />
                  <Button onClick={handleCreateToken} disabled={creatingToken || !newTokenName.trim()}>
                    {creatingToken ? <Loader2 className="h-4 w-4 animate-spin" /> : t('common.create', 'Create')}
                  </Button>
                </div>
              )}

              {/* Token List */}
              {loadingTokens ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : tokens.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {t('oneApi.noTokens', 'No tokens found. Create one to get started.')}
                </p>
              ) : (
                <div className="space-y-2">
                  {tokens.map((token) => (
                    <div
                      key={token.id}
                      className={cn(
                        'flex items-center justify-between p-3 rounded-xl border transition-colors cursor-pointer',
                        selectedToken === token.key
                          ? 'border-primary bg-primary/5'
                          : 'border-black/5 dark:border-white/5 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
                      )}
                      onClick={() => handleSelectToken(token.key)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium truncate">{token.name}</p>
                          {selectedToken === token.key && (
                            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono">
                          {token.key.slice(0, 8)}...{token.key.slice(-4)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteToken(token.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Selected Token Info */}
              {selectedToken && (
                <p className="text-xs text-muted-foreground">
                  {t('oneApi.selectedToken', 'Selected token')}: <code className="font-mono">{selectedToken.slice(0, 8)}...{selectedToken.slice(-4)}</code>
                </p>
              )}
            </div>
          )}

          {/* Open One-API Dashboard Link */}
          <a
            href={serverUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-sm text-blue-500 hover:text-blue-600"
          >
            <ExternalLink className="h-4 w-4" />
            {t('oneApi.openDashboard', 'Open One-API Dashboard')}
          </a>
        </div>
      )}
    </div>
  );
}

export default OneAPILogin;