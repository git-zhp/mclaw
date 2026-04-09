<p align="center">
  <img src="src/assets/logo.png" width="128" height="128" alt="MClaw Logo" />
</p>

<h1 align="center">MClaw</h1>

<p align="center">
  <strong>基于 OpenClaw 的图形化 AI 助手</strong>
</p>

<p align="center">
  <a href="#功能特性">功能特性</a> •
  <a href="#快速上手">快速上手</a> •
  <a href="#开发指南">开发指南</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-MacOS%20%7C%20Windows%20%7C%20Linux-blue" alt="Platform" />
  <img src="https://img.shields.io/badge/electron-41-47848F?logo=electron" alt="Electron" />
  <img src="https://img.shields.io/badge/react-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

<p align="center">
  <a href="README.md">English</a> | 简体中文 | <a href="README.ja-JP.md">日本語</a>
</p>

---

## 概述

**MClaw** 是一款跨平台桌面应用程序（Electron + React 19 + TypeScript），为 [OpenClaw](https://github.com/OpenClaw) AI 智能体运行时提供图形化界面。

它将命令行式的 AI 编排转变为易用、美观的桌面体验——无需终端。应用内置 OpenClaw 运行时，无需单独安装。

---

## 功能特性

### 💬 聊天界面
与 AI 智能体交互的现代化聊天体验。支持多会话上下文、消息历史记录、Markdown 富文本渲染，以及通过输入框 `@agent` 提及实现多智能体路由。

### 📡 多频道支持
同时连接多种 AI 频道：

| 频道 | 支持多账号 |
|------|-----------|
| Telegram | ✓ |
| Discord | ✓ |
| 飞书 (Lark) | ✓ |
| 企业微信 | ✓ |
| 钉钉 | ✓ |
| WhatsApp | ✓ |
| QQ | ✓ |

每个频道支持多账号，每个账号可绑定不同智能体。

### 🧩 技能系统
通过集成面板浏览、安装和管理技能，扩展智能体能力。

**预装技能**（默认启用）：
- 文档处理：`pdf`、`xlsx`、`docx`、`pptx`
- 搜索：`find-skills`、`tavily-search`、`brave-web-search`
- 自我提升：`self-improving-agent`

**Skillhub 集成**：集成 [Skillhub](https://skillhub.tencent.com/)，提供快速的技能发现和安装。

### ⏰ 定时任务
调度 AI 任务自动执行。定义触发器、设置时间间隔，让智能体 7×24 小时不间断工作。

### 📊 内联模型选择
可直接在聊天输入框左侧浏览并切换可用的 One-API 模型。

### 🌙 自适应主题
浅色模式、深色模式或跟随系统主题。

### ✨ 启动就绪加载页
应用每次启动都会先进入一个可配置的启动加载页，依次检查 OpenClaw 运行时、核心网关、网络状态、认证状态与工作区预加载，全部就绪后才进入主界面。

### 🚀 开机启动
在 **设置 → 通用** 中开启 **开机自动启动**。

### 🔐 安全凭证存储
API 密钥安全存储在系统原生密钥链中。OpenAI 同时支持 API Key 和浏览器 OAuth（Codex 订阅）。

### 🖥️ 办公室面板
交互式像素风办公室环境，智能体可在其中运作。

### 💻 内置开发者工具
- **OpenClaw Doctor**：可在 **设置 → 高级 → 开发者** 中访问的诊断工具
- 支持为 Gateway、Electron 和频道网络配置代理

---

## 快速上手

### 系统要求

- **操作系统**：macOS 11+、Windows 10+ 或 Linux（Ubuntu 20.04+）
- **内存**：最低 4GB RAM（推荐 8GB）
- **存储空间**：1GB 可用磁盘空间

### 安装

#### 预构建版本

从内部 GitLab 仓库下载最新版本。

#### 从源码构建

```bash
# 克隆仓库
git clone http://192.168.1.177:11044/mobile/ai/mclaw.git
cd mclaw

# 安装依赖
pnpm run init

# 以开发模式启动
pnpm dev
```

### 首次启动

首次启动时，**设置向导**会引导你完成以下步骤：

1. **语言与地区** – 配置你的首选语言和地区
2. **AI 供应商** – 通过 API 密钥或 OAuth 添加账号
3. **技能包** – 选择预配置技能
4. **验证** – 测试你的配置

向导会自动选择你系统支持的语言。

---

## 开发指南

### 前置要求

- **Node.js**：22+（推荐 LTS 版本）
- **包管理器**：pnpm 9+

### 项目结构

```
MClaw/
├── electron/               # Electron 主进程
│   ├── api/routes/        # IPC/HTTP 代理路由
│   ├── gateway/           # OpenClaw 网关进程管理
│   ├── main/              # 应用入口、窗口、IPC 处理器
│   ├── services/          # Provider 和密钥服务
│   └── utils/             # 工具模块（代理、认证、存储）
├── src/                    # React 渲染进程
│   ├── lib/               # host-api 和 api-client
│   ├── stores/            # Zustand 状态仓库
│   ├── components/        # 可复用 UI 组件
│   ├── pages/             # 应用页面（聊天、频道、技能等）
│   └── i18n/              # 国际化资源
├── resources/              # 静态资源和预装技能
└── scripts/                # 构建和工具脚本
```

### 常用命令

```bash
pnpm run init              # 安装依赖
pnpm run prep:binaries     # 为当前平台准备内置网关二进制
pnpm dev                   # 以热重载模式启动
pnpm build                 # 构建生产版本
pnpm run package:mac       # 打包 macOS 应用
pnpm run package:win       # 打包 Windows 应用
pnpm run package:win:debug # 打包 Windows 调试便携版
pnpm run package:linux     # 打包 Linux 应用
pnpm run package:no-skills # 打包时跳过拉取预装技能
pnpm lint                  # 运行 ESLint 检查
pnpm typecheck             # TypeScript 类型检查
pnpm test                  # 运行单元测试
pnpm run comms:replay      # 计算通信回放指标
pnpm run comms:baseline    # 刷新通信基线快照
pnpm run comms:compare     # 与基线对比
```

### 架构说明

渲染进程仅通过 `host-api` / `api-client` 通信。协议选择（WS/HTTP/IPC 回退）由 Electron 主进程控制。严禁渲染进程直接调用 Gateway HTTP 端点。

---

## 许可证

MIT
