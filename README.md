<p align="center">
  <img src="src/assets/logo.png" width="128" height="128" alt="MClaw Logo" />
</p>

<h1 align="center">MClaw</h1>

<p align="center">
  <strong>Graphical AI Assistant based on OpenClaw</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#development">Development</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-MacOS%20%7C%20Windows%20%7C%20Linux-blue" alt="Platform" />
  <img src="https://img.shields.io/badge/electron-41-47848F?logo=electron" alt="Electron" />
  <img src="https://img.shields.io/badge/react-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

<p align="center">
  English | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja-JP.md">日本語</a>
</p>

---

## Overview

**MClaw** is a cross-platform desktop application (Electron + React 19 + TypeScript) that provides a graphical interface for the [OpenClaw](https://github.com/OpenClaw) AI agent runtime.

It transforms command-line AI orchestration into an accessible, beautiful desktop experience—no terminal required. The app includes a built-in OpenClaw runtime, so no separate installation is needed.

---

## Features

### 💬 Chat Interface
Modern chat experience with AI agents. Supports multiple conversation contexts, message history, Markdown rendering, and multi-agent routing via `@agent` mention in the composer.

### 📡 Multi-Channel Support
Connect to various AI-powered channels simultaneously:

| Channel | Supported Accounts |
|---------|-------------------|
| Telegram | Multiple per channel |
| Discord | Multiple per channel |
| Feishu (Lark) | Multiple per channel |
| WeCom | Multiple per channel |
| DingTalk | Multiple per channel |
| WhatsApp | Multiple per channel |
| QQ | Multiple per channel |

Each channel supports multiple accounts with per-account agent binding.

### 🧩 Skill System
Extend agents with skills. Browse, install, and manage skills through the integrated panel.

**Pre-installed skills** (enabled by default):
- Document processing: `pdf`, `xlsx`, `docx`, `pptx`
- Search: `find-skills`, `tavily-search`, `brave-web-search`
- Self-improvement: `self-improving-agent`

**Skillhub Integration**: Integrated with [Skillhub](https://skillhub.tencent.com/) for fast skill discovery and installation.

### ⏰ Cron Automation
Schedule AI tasks to run automatically. Define triggers, set intervals, and let your AI agents work around the clock.

### 📊 Inline Model Selection
Browse and switch available One-API models directly from the left side of the chat composer.

### 🌙 Adaptive Theming
Light mode, dark mode, or system-synchronized themes.

### ✨ Startup Readiness Screen
Every launch now goes through a configurable startup loading screen that checks OpenClaw runtime readiness, gateway startup, network state, authentication state, and workspace preloading before entering the main UI.

### � Startup Launch
Launch automatically at system login via **Settings → General**.

### 🔐 Secure Credential Storage
API keys stored securely in the OS native keychain. OpenAI supports both API key and browser OAuth (Codex subscription).

### 🖥️ Office Panel
Interactive pixel-art office environment where agents can operate.

### � Built-in Developer Tools
- **OpenClaw Doctor**: Diagnostic tool accessible from **Settings → Advanced → Developer**
- Proxy settings for Gateway, Electron, and channel networking

---

## Getting Started

### System Requirements

- **OS**: macOS 11+, Windows 10+, or Linux (Ubuntu 20.04+)
- **Memory**: 4GB RAM minimum (8GB recommended)
- **Storage**: 1GB available disk space

### Installation

#### Pre-built Releases

Download the latest release from the internal GitLab repository.

#### Build from Source

```bash
# Clone the repository
git clone http://192.168.1.177:11044/mobile/ai/mclaw.git
cd mclaw

# Install dependencies
pnpm run init

# Start development mode
pnpm dev
```

### First Launch

On first launch, the **Setup Wizard** guides you through:

1. **Language & Region** – Configure your preferred locale
2. **AI Provider** – Add providers with API keys or OAuth
3. **Skill Bundles** – Select pre-configured skills
4. **Verification** – Test your configuration

The wizard auto-selects your system language when supported.

---

## Development

### Prerequisites

- **Node.js**: 22+ (LTS recommended)
- **Package Manager**: pnpm 9+

### Project Structure

```
MClaw/
├── electron/               # Electron Main Process
│   ├── api/routes/        # IPC/HTTP proxy routes
│   ├── gateway/           # OpenClaw Gateway process manager
│   ├── main/              # App entry, windows, IPC handlers
│   ├── services/          # Provider & secrets services
│   └── utils/             # Utilities (proxy, auth, storage)
├── src/                   # React Renderer Process
│   ├── lib/               # host-api & api-client
│   ├── stores/            # Zustand state stores
│   ├── components/        # Reusable UI components
│   ├── pages/             # App pages (Chat, Channels, Skills, etc.)
│   └── i18n/              # Localization resources
├── resources/             # Static assets & bundled skills
└── scripts/               # Build & utility scripts
```

### Commands

```bash
pnpm run init              # Install dependencies
pnpm run prep:binaries     # Prepare bundled gateway binaries for current platform
pnpm dev                   # Start with hot reload
pnpm build                 # Build for production
pnpm run package:mac       # Package macOS app
pnpm run package:win       # Package Windows app
pnpm run package:win:debug # Package Windows debug portable build
pnpm run package:linux     # Package Linux app
pnpm run package:no-skills # Package without fetching preinstalled skills
pnpm lint                  # Run ESLint
pnpm typecheck             # TypeScript validation
pnpm test                  # Run unit tests
pnpm run comms:replay      # Communication replay metrics
pnpm run comms:baseline    # Refresh baseline snapshot
pnpm run comms:compare     # Compare against baseline
```

### Architecture

Renderer communicates exclusively through `host-api` / `api-client`. Protocol selection (WS/HTTP/IPC fallback) is owned by Electron Main. Never call Gateway HTTP endpoints directly from renderer.

---

## License

MIT
