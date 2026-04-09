import mclawLogo from '@/assets/logo.png';
import type { LocalizedText, StartupTaskId } from '@/lib/startup';

export interface StartupVisualConfig {
  logoSrc: string;
  logoAlt: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  hint: LocalizedText;
  footerText: LocalizedText;
  footerIconSrc?: string;
  backgroundImageSrc?: string;
}

export interface StartupAnimationConfig {
  pulseScale: number;
  pulseDurationSeconds: number;
  tiltDegrees: number;
  tiltDurationSeconds: number;
  shimmerDurationSeconds: number;
}

export interface StartupTaskConfig {
  id: StartupTaskId;
  label: LocalizedText;
  timeoutMs: number;
  enabled?: boolean;
}

export interface StartupScreenConfig {
  visuals: StartupVisualConfig;
  animation: StartupAnimationConfig;
  tasks: StartupTaskConfig[];
  minimumVisibleMs: number;
  overallTimeoutMs: number;
}

export const startupScreenConfig: StartupScreenConfig = {
  visuals: {
    logoSrc: mclawLogo,
    logoAlt: {
      en: 'MClaw logo',
      zh: 'MClaw 标志',
      ja: 'MClaw ロゴ',
    },
    title: {
      en: 'MClaw is getting everything ready',
      zh: 'MClaw 正在启动中，你的小龙虾马上就位',
      ja: 'MClaw が起動中です。ロブスターがもうすぐスタンバイします',
    },
    subtitle: {
      en: 'Core services, connectivity, and your workspace are preparing in sequence.',
      zh: '核心服务、网络与工作区正在依次完成准备。',
      ja: 'コアサービス、ネットワーク、ワークスペースを順番に準備しています。',
    },
    hint: {
      en: 'Entering the main workspace only after everything is ready.',
      zh: '全部核心能力就绪后才会进入主工作区。',
      ja: 'すべてのコア機能が準備できてからメイン画面へ進みます。',
    },
    footerText: {
      en: 'Realtime status is shown here, so there is no second wait after entering.',
      zh: '这里会实时反馈启动状态，进入主页面后无需二次等待。',
      ja: 'ここで起動状況をリアルタイム表示するため、遷移後に二度待つ必要はありません。',
    },
    footerIconSrc: mclawLogo,
  },
  animation: {
    pulseScale: 1.06,
    pulseDurationSeconds: 3,
    tiltDegrees: 4,
    tiltDurationSeconds: 5,
    shimmerDurationSeconds: 2.6,
  },
  tasks: [
    {
      id: 'settings',
      label: {
        en: 'Load application settings',
        zh: '加载应用设置',
        ja: 'アプリ設定を読み込む',
      },
      timeoutMs: 8_000,
    },
    {
      id: 'openclaw',
      label: {
        en: 'Verify OpenClaw runtime',
        zh: '检查 OpenClaw 运行时',
        ja: 'OpenClaw ランタイムを確認する',
      },
      timeoutMs: 20_000,
    },
    {
      id: 'gateway',
      label: {
        en: 'Start core gateway service',
        zh: '启动核心网关服务',
        ja: 'コアゲートウェイサービスを起動する',
      },
      timeoutMs: 120_000,
    },
    {
      id: 'network',
      label: {
        en: 'Check network connection',
        zh: '检查网络连接状态',
        ja: 'ネットワーク接続を確認する',
      },
      timeoutMs: 6_000,
    },
    {
      id: 'auth',
      label: {
        en: 'Validate authentication state',
        zh: '验证认证状态',
        ja: '認証状態を検証する',
      },
      timeoutMs: 20_000,
    },
    {
      id: 'preload',
      label: {
        en: 'Preload workspace data',
        zh: '预加载工作区数据',
        ja: 'ワークスペースデータを先読みする',
      },
      timeoutMs: 65_000,
    },
  ],
  minimumVisibleMs: 1_400,
  overallTimeoutMs: 180_000,
};
