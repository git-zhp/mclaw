<p align="center">
  <img src="src/assets/logo.png" width="128" height="128" alt="MClaw Logo" />
</p>

<h1 align="center">MClaw</h1>

<p align="center">
  <strong>OpenClaw ベースのグラフィカル AI アシスタント</strong>
</p>

<p align="center">
  <a href="#機能">機能</a> •
  <a href="#はじめに">はじめに</a> •
  <a href="#開発">開発</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-MacOS%20%7C%20Windows%20%7C%20Linux-blue" alt="Platform" />
  <img src="https://img.shields.io/badge/electron-41-47848F?logo=electron" alt="Electron" />
  <img src="https://img.shields.io/badge/react-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a> | 日本語
</p>

---

## 概要

**MClaw** は、[OpenClaw](https://github.com/OpenClaw) AI エージェントランタイムにグラフィカルインターフェースを提供するクロスプラットフォームデスクトップアプリケーションです（Electron + React 19 + TypeScript）。

コマンドラインによる AI オーケストレーションを、アクセスしやすく美しいデスクトップ体験に変換します。ターミナルは不要です。アプリには OpenClaw ランタイムが内置されており、別途インストールは不要です。

---

## 機能

### 💬 チャットインターフェース
AI エージェントとコミュニケーションできるモダンなチャット体験。複数の会話コンテキスト、メッセージ履歴、Markdown によるリッチコンテンツレンダリング、Composer での `@agent` メンションによるマルチエージェントルーティングをサポート。

### 📡 マルチチャネルサポート
様々な AI チャネルの同時に接続：

| チャネル | マルチアカウント対応 |
|---------|-------------------|
| Telegram | ✓ |
| Discord | ✓ |
| 飛書 (Lark) | ✓ |
| 企業微信 | ✓ |
| 釘钉 | ✓ |
| WhatsApp | ✓ |
| QQ | ✓ |

各チャネルはマルチアカウントに対応し、アカウントごとに異なるエージェントをバインド可能。

### 🧩 スキルシステム
統合パネルからスキルの閲覧、インストール、管理を行い、エージェントの能力を拡張。

**プレインストール済みスキル**（デフォルト有効）：
- ドキュメント処理：`pdf`、`xlsx`、`docx`、`pptx`
- 検索：`find-skills`、`tavily-search`、`brave-web-search`
- 自己改善：`self-improving-agent`

**Skillhub 統合**：[Skillhub](https://skillhub.tencent.com/) と統合し、スキルの発見とインストールを高速化。

### ⏰ Cron 自動化
AI タスクを自動的に実行するようスケジュール設定。トリガーを定義し、間隔を設定することで、24時間体制で AI エージェントを稼働させる。

### 📊 インラインモデル選択
チャット入力欄の左側から、利用可能な One-API モデルを直接閲覧・切り替えできます。

### 🌙 アダプティブテーマ
ライトモード、ダークモード、またはシステム同期テーマ。

### ✨ 起動レディネス画面
アプリ起動時には毎回、設定可能な起動ロード画面が表示され、OpenClaw ランタイム、コアゲートウェイ、ネットワーク状態、認証状態、ワークスペースの先読みを順番に確認してからメイン画面へ進みます。

### 🚀 自動起動
**設定 → 通用** から **システム起動時に自動起動** を有効化。

### 🔐 セキュアな認証情報ストレージ
API キーは OS のネイティブキーチェーンに安全に保存。OpenAI は API キーとブラウザ OAuth（Codex サブスクリプション）の両方に対応。

### 🖥️ オフィスパネル
エージェントが動作できるインタラクティブなピクセルアートオフィス環境。

### 💻 内蔵開発者ツール
- **OpenClaw Doctor**：**設定 → 詳細 → 開発者** からアクセス可能な診断ツール
- Gateway、Electron、チャネルネットワーキング用のプロキシ設定をサポート

---

## はじめに

### システム要件

- **オペレーティングシステム**：macOS 11+、Windows 10+、または Linux（Ubuntu 20.04+）
- **メモリ**：最低 4GB RAM（8GB 推奨）
- **ストレージ**：1GB の空きディスク容量

### インストール

#### ビルド済みリリース

内部 GitLab リポジトリから最新バージョンをダウンロード。

#### ソースからビルド

```bash
# リポジトリをクローン
git clone http://192.168.1.177:11044/mobile/ai/mclaw.git
cd mclaw

# 依存関係のインストール
pnpm run init

# 開発モードで起動
pnpm dev
```

### 初回起動

初回起動時、**セットアップウィザード**が以下をガイドします：

1. **言語と地域** – 使用する言語・地域の設定
2. **AI プロバイダー** – API キーまたは OAuth でアカウントを追加
3. **スキルバンドル** – 事前設定スキルの選択
4. **検証** – 設定のテスト

ウィザードは、対応している場合はシステム言語を自動選択します。

---

## 開発

### 前提条件

- **Node.js**：22+（LTS 推奨）
- **パッケージマネージャー**：pnpm 9+

### プロジェクト構成

```
MClaw/
├── electron/               # Electron メインプロセス
│   ├── api/routes/        # IPC/HTTP プロキシルート
│   ├── gateway/           # OpenClaw ゲートウェイプロセスマネージャー
│   ├── main/              # アプリ入口、ウィンドウ、IPC ハンドラー
│   ├── services/          # Provider およびシークレットサービス
│   └── utils/             # ユーティリティ（プロキシ、認証、ストレージ）
├── src/                   # React レンダラープロセス
│   ├── lib/               # host-api および api-client
│   ├── stores/            # Zustand ストア
│   ├── components/        # 再利用可能な UI コンポーネント
│   ├── pages/             # アプリページ（チャット、チャネル、技能など）
│   └── i18n/              # ローカライズリソース
├── resources/              # 静的アセットとプレインストールスキル
└── scripts/                # ビルド/ユーティリティスクリプト
```

### コマンド

```bash
pnpm run init              # 依存関係のインストール
pnpm run prep:binaries     # 現在のプラットフォーム向けの内蔵 Gateway バイナリを準備
pnpm dev                   # ホットリロードで起動
pnpm build                 # 本番ビルド
pnpm run package:mac       # macOS アプリをパッケージ
pnpm run package:win       # Windows アプリをパッケージ
pnpm run package:win:debug # Windows デバッグ用ポータブル版をパッケージ
pnpm run package:linux     # Linux アプリをパッケージ
pnpm run package:no-skills # プレインストールスキル取得を省略してパッケージ
pnpm lint                  # ESLint を実行
pnpm typecheck             # TypeScript の型チェック
pnpm test                  # ユニットテストを実行
pnpm run comms:replay      # 通信リプレイ指標を算出
pnpm run comms:baseline    # ベースラインスナップショットを更新
pnpm run comms:compare     # ベースラインとの比較
```

### アーキテクチャ

Renderer は `host-api` / `api-client` を通じてのみ通信。プロトコル選択（WS/HTTP/IPC フォールバック）は Electron Main が所有。Renderer から Gateway HTTP エンドポイントを直接呼び出すことは禁止。

---

## ライセンス

MIT
