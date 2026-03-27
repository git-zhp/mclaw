#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(ROOT_DIR, 'scripts');

const PLATFORM_GROUPS = {
  mac: ['mac'],
  win: ['win'],
  linux: ['linux'],
};

function detectPlatformGroup() {
  if (os.platform() === 'darwin') return 'mac';
  if (os.platform() === 'win32') return 'win';
  return 'linux';
}

async function runScript(scriptName, platform) {
  const scriptPath = path.join(SCRIPTS_DIR, scriptName);
  if (platform) {
    await $`pnpm exec zx ${scriptPath} --platform=${platform}`;
    return;
  }
  await $`pnpm exec zx ${scriptPath}`;
}

async function preparePlatform(platform) {
  echo(chalk.cyan`\n🚚 Preparing bundled binaries for ${platform}...`);
  await runScript('download-bundled-uv.mjs', platform);
  if (platform === 'win') {
    await runScript('download-bundled-node.mjs', platform);
  } else {
    await runScript('prepare-bundled-runtime.mjs', platform);
  }
  await runScript('validate-bundled-binaries.mjs', platform);
}

if (argv.all) {
  for (const platform of Object.keys(PLATFORM_GROUPS)) {
    await preparePlatform(platform);
  }
} else {
  const platform = argv.platform || detectPlatformGroup();
  if (!PLATFORM_GROUPS[platform]) {
    echo(chalk.red`❌ Unknown platform: ${platform}`);
    echo(`Available platforms: ${Object.keys(PLATFORM_GROUPS).join(', ')}`);
    process.exit(1);
  }
  await preparePlatform(platform);
}

echo(chalk.green`\n🎉 Bundled binary preparation complete!`);
