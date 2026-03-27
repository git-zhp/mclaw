#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_BASE = path.join(ROOT_DIR, 'resources', 'bin');

const PLATFORM_GROUPS = {
  mac: ['darwin-x64', 'darwin-arm64'],
  linux: ['linux-x64', 'linux-arm64'],
};

function detectPlatformGroup() {
  return os.platform() === 'darwin' ? 'mac' : 'linux';
}

function createRuntimeWrapper(platform) {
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
PACKAGED_ELECTRON="$CONTENTS_DIR/MacOS/MClaw"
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
  const runtimePath = path.join(targetDir, 'openclaw-runtime');
  await fs.ensureDir(targetDir);
  await fs.writeFile(runtimePath, createRuntimeWrapper(platform), 'utf8');
  await fs.chmod(runtimePath, 0o755);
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
