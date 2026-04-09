import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2, RotateCcw, Check, FileText } from 'lucide-react';
import { startupScreenConfig } from '@/config/startup-screen';
import { resolveLocalizedText, type StartupTaskState, type StartupTaskStatus } from '@/lib/startup';
import { useSettingsStore } from '@/stores/settings';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { invokeIpc } from '@/lib/api-client';
import { hostApiFetch } from '@/lib/host-api';

interface StartupScreenProps {
  phase: 'idle' | 'running' | 'success' | 'error';
  progress: number;
  activeMessage: string | null;
  errorMessage: string | null;
  onRetry: () => void;
  tasks?: StartupTaskState[];
}

// 浮动粒子组件
function FloatingParticles() {
  const particles = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    // Generate stable random values once per particle ID
    const seed = i * 12345;
    const pseudoRandom = (offset: number) => {
      const x = Math.sin(seed + offset) * 10000;
      return x - Math.floor(x);
    };

    return {
      id: i,
      size: pseudoRandom(1) * 4 + 2,
      x: pseudoRandom(2) * 100,
      y: pseudoRandom(3) * 100,
      duration: pseudoRandom(4) * 4 + 3,
      delay: pseudoRandom(5) * 2,
    };
  }), []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((particle) => (
        <motion.div
          key={particle.id}
          className="absolute rounded-full bg-primary/20 dark:bg-primary/30"
          style={{
            width: particle.size,
            height: particle.size,
            left: `${particle.x}%`,
            top: `${particle.y}%`,
          }}
          animate={{
            y: [0, -30, 0],
            opacity: [0.2, 0.6, 0.2],
            scale: [1, 1.2, 1],
          }}
          transition={{
            duration: particle.duration,
            delay: particle.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
}

// 任务状态图标
function TaskStatusIcon({ status }: { status: StartupTaskStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />;
    case 'success':
      return <Check className="h-3.5 w-3.5 text-emerald-500" />;
    case 'error':
      return <AlertCircle className="h-3.5 w-3.5 text-rose-500" />;
    default:
      return <div className="h-3.5 w-3.5 rounded-full border-2 border-slate-300 dark:border-slate-600" />;
  }
}

export function StartupScreen({
  phase,
  progress,
  activeMessage,
  errorMessage,
  onRetry,
  tasks,
}: StartupScreenProps) {
  const { t } = useTranslation('common');
  const language = useSettingsStore((state) => state.language);
  const visuals = startupScreenConfig.visuals;
  const animation = startupScreenConfig.animation;
  const title = resolveLocalizedText(visuals.title, language);
  const subtitle = resolveLocalizedText(visuals.subtitle, language);
  const hint = resolveLocalizedText(visuals.hint, language);
  const footerText = resolveLocalizedText(visuals.footerText, language);
  const logoAlt = resolveLocalizedText(visuals.logoAlt, language);
  const [openingLogs, setOpeningLogs] = useState(false);

  const handleOpenLogs = async () => {
    if (openingLogs) return;
    setOpeningLogs(true);
    try {
      const { dir: logDir } = await hostApiFetch<{ dir: string | null }>('/api/logs/dir');
      if (logDir) {
        await invokeIpc('shell:showItemInFolder', logDir);
      }
    } catch {
      // ignore
    } finally {
      setOpeningLogs(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(125,180,255,0.22),_transparent_42%),linear-gradient(180deg,_rgba(255,255,255,0.98),_rgba(246,248,252,0.96))] dark:bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.18),_transparent_50%),linear-gradient(180deg,_rgba(16,19,27,0.98),_rgba(10,13,20,0.97))]">
      {/* 浮动粒子背景 */}
      <FloatingParticles />

      {visuals.backgroundImageSrc ? (
        <img
          src={visuals.backgroundImageSrc}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
        />
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-60 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.6),transparent)] opacity-70 blur-3xl dark:bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.08),transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-[-120px] mx-auto h-72 w-[32rem] rounded-full bg-primary/10 blur-3xl dark:bg-primary/20" />

      <div className="relative flex min-h-screen items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl">
          <div className="mx-auto flex max-w-3xl flex-col items-center rounded-[36px] border border-white/50 bg-white/75 px-8 py-10 shadow-[0_30px_120px_rgba(15,23,42,0.12)] backdrop-blur-2xl dark:border-white/10 dark:bg-slate-950/60 dark:shadow-[0_30px_120px_rgba(2,8,23,0.5)]">
            {/* Logo 区域 - 增强光效 */}
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="relative mb-8 flex h-32 w-32 items-center justify-center"
            >
              {/* 外层发光效果 */}
              <motion.div
                className="absolute inset-[-8px] rounded-[40px] bg-gradient-to-br from-primary/25 via-primary/10 to-transparent blur-xl"
                animate={{ opacity: [0.4, 0.7, 0.4], scale: [1, 1.05, 1] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              />
              <motion.div
                className="absolute inset-0 rounded-[32px] bg-primary/10"
                animate={{ scale: [1, animation.pulseScale, 1], opacity: [0.5, 0.9, 0.5] }}
                transition={{ duration: animation.pulseDurationSeconds, repeat: Infinity, ease: 'easeInOut' }}
              />
              <motion.div
                className="absolute inset-4 rounded-[28px] border border-primary/15 bg-white/80 dark:bg-slate-900/70"
                animate={{ rotate: [0, animation.tiltDegrees, 0, -animation.tiltDegrees, 0] }}
                transition={{ duration: animation.tiltDurationSeconds, repeat: Infinity, ease: 'easeInOut' }}
              />
              <img
                src={visuals.logoSrc}
                alt={logoAlt}
                className="relative h-24 w-24 rounded-[24px] object-cover shadow-lg"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="max-w-2xl text-center"
            >
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-[2.2rem]">
                {title}
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-300 sm:text-base">
                {subtitle}
              </p>
            </motion.div>

            {/* 进度区域 */}
            <div className="mt-8 w-full max-w-2xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 dark:bg-primary/20">
                    {phase === 'error' ? (
                      <AlertCircle className="h-4 w-4 text-rose-500" />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    )}
                  </div>
                  <span className="text-base font-medium text-slate-800 dark:text-slate-100">
                    {activeMessage || t('startup.messages.preparing')}
                  </span>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {Math.round(progress)}%
                </span>
              </div>

              {/* 进度条 - 增强波浪效果 */}
              <div className="relative overflow-hidden rounded-full bg-slate-100 p-1 dark:bg-slate-800/50">
                <Progress
                  value={progress}
                  className="h-3 rounded-full bg-transparent [&>div]:bg-gradient-to-r [&>div]:from-primary/80 [&>div]:to-primary"
                />
                {/* 主闪光 */}
                <motion.div
                  className="pointer-events-none absolute inset-y-0 left-0 w-32 rounded-full bg-white/40 blur-md dark:bg-white/10"
                  animate={{ x: ['-100%', '300%'] }}
                  transition={{ duration: animation.shimmerDurationSeconds, repeat: Infinity, ease: 'linear' }}
                />
                {/* 波浪纹理 */}
                <motion.div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
              </div>

              {/* 任务列表 - 带动画 */}
              {tasks && tasks.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  transition={{ duration: 0.3, delay: 0.2 }}
                  className="mt-4 space-y-1.5 overflow-hidden"
                >
                  {tasks.map((task, index) => (
                    <motion.div
                      key={task.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, delay: index * 0.08 }}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                        task.status === 'running' && 'bg-primary/5',
                        task.status === 'success' && 'text-slate-500 dark:text-slate-400',
                        task.status === 'error' && 'text-rose-500'
                      )}
                    >
                      <TaskStatusIcon status={task.status} />
                      <span className="flex-1 truncate">{task.label}</span>
                      {task.durationMs && task.status === 'success' && (
                        <span className="text-xs text-slate-400">
                          {(task.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </div>

            {phase === 'error' ? (
              <div className="mt-8 w-full max-w-2xl rounded-2xl border border-rose-200 bg-rose-50/90 p-5 text-left dark:border-rose-900/60 dark:bg-rose-950/30">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/50">
                    <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
                      {t('startup.errorTitle')}
                    </p>
                    <p className="mt-1 text-sm text-rose-600/90 dark:text-rose-300/90">
                      {errorMessage || t('startup.messages.failed')}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <Button onClick={onRetry} variant="outline" className="h-8 gap-2 rounded-lg border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900">
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t('startup.retry')}
                      </Button>
                      <Button onClick={handleOpenLogs} disabled={openingLogs} variant="outline" className="h-8 gap-2 rounded-lg border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900">
                        {openingLogs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                        {t('startup.openLogs', '查看日志')}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-8 w-full max-w-2xl">
                <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                  {hint}
                </p>
              </div>
            )}

            <div className="mt-8 flex w-full max-w-2xl items-center gap-3 rounded-full border border-slate-200/80 bg-slate-100/80 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm dark:bg-slate-800">
                {visuals.footerIconSrc ? (
                  <img src={visuals.footerIconSrc} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <div className="h-2.5 w-2.5 rounded-full bg-primary" />
                )}
              </div>
              <p className="flex-1 leading-6">{footerText}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
