/**
 * Login Page
 * One-API authentication page for MClaw
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2, Eye, EyeOff, LogIn } from 'lucide-react';
import { TitleBar } from '@/components/layout/TitleBar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSettingsStore } from '@/stores/settings';
import { oneAPIService } from '@/lib/one-api';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import clawxIcon from '@/assets/logo.png';

export function Login() {
  const { t } = useTranslation(['login', 'common']);
  const navigate = useNavigate();

  // Form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Store actions
  const setOneApiUser = useSettingsStore((state) => state.setOneApiUser);
  const setOneApiToken = useSettingsStore((state) => state.setOneApiToken);
  const setOneApiModels = useSettingsStore((state) => state.setOneApiModels);
  const setSelectedModel = useSettingsStore((state) => state.setSelectedModel);
  const markSetupComplete = useSettingsStore((state) => state.markSetupComplete);

  // Handle login
  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError(t('login.errors.fieldsRequired'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Set fixed server URL
      oneAPIService.setBaseURL('http://192.168.1.180:3001');

      // Login to One-API
      const result = await oneAPIService.login(username, password);

      if (!result.success || !result.data) {
        setError(result.message || t('login.errors.loginFailed'));
        setLoading(false);
        return;
      }

      // Save user info
      setOneApiUser(result.data);

      // Get tokens
      const tokens = await oneAPIService.getTokens();

      let token: string;

      if (tokens.length > 0) {
        // Use existing token
        token = tokens[0].key;
      } else {
        // Create new token
        const newToken = await oneAPIService.createToken('MClaw Client');
        token = newToken.key;
      }

      // Save token
      setOneApiToken(token);
      oneAPIService.setActiveToken(token);

      // Get available models
      const models = await oneAPIService.getAvailableModels();
      setOneApiModels(models);

      // Set default model
      if (models.length > 0) {
        setSelectedModel(models[0]);
      }

      // Mark setup as complete since One-API login is the only auth method
      markSetupComplete();

      // Success
      toast.success(t('login.success.welcome', { name: result.data.display_name || result.data.username }));

      // Navigate to home
      navigate('/', { replace: true });

    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  // Handle key press
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading) {
      handleLogin();
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <TitleBar />

      <div className="flex-1 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          {/* Logo and Title */}
          <div className="text-center mb-8">
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.1 }}
              className="mb-4"
            >
              <img
                src={clawxIcon}
                alt="MClaw"
                className="h-20 w-20 mx-auto rounded-2xl shadow-lg"
              />
            </motion.div>
            <motion.h1
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="text-3xl font-serif font-normal tracking-tight"
              style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}
            >
              {t('login.title', 'MClaw')}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-muted-foreground mt-2"
            >
              {t('login.subtitle', '欢迎使用 MClaw')}
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="text-sm text-muted-foreground"
            >
              {t('login.prompt', '请登录 One-API 以继续')}
            </motion.p>
          </div>

          {/* Login Form */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="rounded-2xl border border-black/5 dark:border-white/5 bg-card shadow-lg p-6"
          >
            <div className="space-y-4">
              {/* Username */}
              <div className="space-y-2">
                <Label htmlFor="username">{t('login.username', '用户名')}</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={handleKeyPress}
                  placeholder={t('login.usernamePlaceholder', '请输入用户名')}
                  className="h-12 rounded-xl"
                  disabled={loading}
                  autoComplete="username"
                />
              </div>

              {/* Password */}
              <div className="space-y-2">
                <Label htmlFor="password">{t('login.password', '密码')}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    onKeyDown={handleKeyPress}
                    placeholder={t('login.passwordPlaceholder', '请输入密码')}
                    className="h-12 rounded-xl pr-10"
                    disabled={loading}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-sm text-red-500 bg-red-500/10 rounded-lg p-3"
                >
                  {error}
                </motion.div>
              )}

              {/* Login Button */}
              <Button
                onClick={handleLogin}
                disabled={loading || !username.trim() || !password.trim()}
                className="w-full h-12 rounded-xl text-base font-medium"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                    {t('login.loggingIn', '登录中...')}
                  </>
                ) : (
                  <>
                    <LogIn className="h-5 w-5 mr-2" />
                    {t('login.loginButton', '登 录')}
                  </>
                )}
              </Button>
            </div>
          </motion.div>

          {/* Footer */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="text-center mt-6 text-sm text-muted-foreground"
          >
            <p>{t('login.footer', 'Powered by One-API')}</p>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

export default Login;