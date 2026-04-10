#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_BASE = path.join(ROOT_DIR, 'resources', 'bin');

const PLATFORM_GROUPS = {
  mac: ['darwin-x64', 'darwin-arm64'],
  linux: ['linux-x64', 'linux-arm64'],
  win: ['win32-x64', 'win32-arm64'],
};

function detectPlatformGroup() {
  if (os.platform() === 'win32') return 'win';
  return os.platform() === 'darwin' ? 'mac' : 'linux';
}

function createRuntimeWrapper(platform) {
  if (platform === 'win') {
    return `@echo off
setlocal

set "SCRIPT_DIR=%~dp0"
set "RESOURCES_DIR=%SCRIPT_DIR%.."
set "INSTALL_DIR=%RESOURCES_DIR%\\.."
set "PACKAGED_ENTRY=%RESOURCES_DIR%\\openclaw\\openclaw.mjs"
set "PACKAGED_NODE=%SCRIPT_DIR%\\node.exe"
set "PACKAGED_ELECTRON=%INSTALL_DIR%\\MClaw.exe"
set "REPO_ROOT=%SCRIPT_DIR%..\\..\\.."
set "DEV_ENTRY=%REPO_ROOT%\\node_modules\\openclaw\\openclaw.mjs"

if exist "%PACKAGED_ENTRY%" (
  if exist "%PACKAGED_NODE%" (
    "%PACKAGED_NODE%" "%PACKAGED_ENTRY%" %*
    exit /b %ERRORLEVEL%
  )
  set "ELECTRON_RUN_AS_NODE=1"
  "%PACKAGED_ELECTRON%" "%PACKAGED_ENTRY%" %*
  exit /b %ERRORLEVEL%
)

if exist "%DEV_ENTRY%" (
  node "%DEV_ENTRY%" %*
  exit /b %ERRORLEVEL%
)

echo Error: openclaw entry not found. >&2
exit /b 1
`;
  }

  if (platform === 'mac') {
    return `#!/bin/sh
set -eu

SCRIPT="$0"
while [ -L "$SCRIPT" ]; do
  SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT")" && pwd)"
  SCRIPT="$(readlink "$SCRIPT")"
  [ "\${SCRIPT#/}" = "$SCRIPT" ] && SCRIPT="$SCRIPT_DIR/$SCRIPT"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT")" && pwd)"
RESOURCES_DIR="$(dirname "$SCRIPT_DIR")"
CONTENTS_DIR="$(dirname "$RESOURCES_DIR")"
PACKAGED_ENTRY="$RESOURCES_DIR/openclaw/openclaw.mjs"
PACKAGED_NODE="$SCRIPT_DIR/node"
PACKAGED_ELECTRON="$CONTENTS_DIR/Frameworks/MClaw Helper.app/Contents/MacOS/MClaw Helper"
if [ ! -f "$PACKAGED_ELECTRON" ]; then
  PACKAGED_ELECTRON="$CONTENTS_DIR/MacOS/MClaw"
fi
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." 2>/dev/null && pwd || true)"
DEV_ENTRY="$REPO_ROOT/node_modules/openclaw/openclaw.mjs"

if [ -f "$PACKAGED_ENTRY" ]; then
  if [ -x "$PACKAGED_NODE" ]; then
    exec "$PACKAGED_NODE" "$PACKAGED_ENTRY" "$@"
  fi
  export ELECTRON_RUN_AS_NODE=1
  exec "$PACKAGED_ELECTRON" "$PACKAGED_ENTRY" "$@"
fi

if [ -f "$DEV_ENTRY" ]; then
  exec node "$DEV_ENTRY" "$@"
fi

echo "Error: openclaw entry not found." >&2
exit 1
`;
  }

  return `#!/bin/sh
set -eu

SCRIPT="$0"
while [ -L "$SCRIPT" ]; do
  SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT")" && pwd)"
  SCRIPT="$(readlink "$SCRIPT")"
  [ "\${SCRIPT#/}" = "$SCRIPT" ] && SCRIPT="$SCRIPT_DIR/$SCRIPT"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT")" && pwd)"
RESOURCES_DIR="$(dirname "$SCRIPT_DIR")"
INSTALL_DIR="$(dirname "$RESOURCES_DIR")"
PACKAGED_ENTRY="$RESOURCES_DIR/openclaw/openclaw.mjs"
PACKAGED_NODE="$SCRIPT_DIR/node"
PACKAGED_ELECTRON="$INSTALL_DIR/clawx"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." 2>/dev/null && pwd || true)"
DEV_ENTRY="$REPO_ROOT/node_modules/openclaw/openclaw.mjs"

if [ -f "$PACKAGED_ENTRY" ]; then
  if [ -x "$PACKAGED_NODE" ]; then
    exec "$PACKAGED_NODE" "$PACKAGED_ENTRY" "$@"
  fi
  export ELECTRON_RUN_AS_NODE=1
  exec "$PACKAGED_ELECTRON" "$PACKAGED_ENTRY" "$@"
fi

if [ -f "$DEV_ENTRY" ]; then
  exec node "$DEV_ENTRY" "$@"
fi

echo "Error: openclaw entry not found." >&2
exit 1
`;
}

async function setupTarget(id, platform) {
  const targetDir = path.join(OUTPUT_BASE, id);
  const ext = platform === 'win' ? '.bat' : '';
  const runtimePath = path.join(targetDir, `openclaw-runtime${ext}`);
  await fs.ensureDir(targetDir);
  await fs.writeFile(runtimePath, createRuntimeWrapper(platform), 'utf8');
  if (platform !== 'win') {
    await fs.chmod(runtimePath, 0o755);
  }
  echo(chalk.green`✅ Prepared runtime wrapper: ${runtimePath}`);
}

const platform = argv.platform || detectPlatformGroup();
const targets = PLATFORM_GROUPS[platform];

if (!targets) {
  echo(chalk.red`❌ Unsupported platform for runtime wrapper generation: ${platform}`);
  echo(`Available platforms: ${Object.keys(PLATFORM_GROUPS).join(', ')}`);
  process.exit(1);
}

echo(chalk.cyan`🎯 Preparing runtime wrappers for platform: ${platform}`);
for (const id of targets) {
  await setupTarget(id, platform);
}

echo(chalk.green`\n🎉 Done!`);
