#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_BASE = path.join(ROOT_DIR, 'resources', 'bin');

const REQUIREMENTS = {
  mac: {
    targets: ['darwin-x64', 'darwin-arm64'],
    requiredFiles: ['uv', 'openclaw-runtime'],
  },
  win: {
    targets: ['win32-x64', 'win32-arm64'],
    requiredFiles: ['uv.exe', 'node.exe'],
  },
  linux: {
    targets: ['linux-x64', 'linux-arm64'],
    requiredFiles: ['uv', 'openclaw-runtime'],
  },
};

function detectPlatformGroup() {
  if (os.platform() === 'darwin') return 'mac';
  if (os.platform() === 'win32') return 'win';
  return 'linux';
}

const platform = argv.platform || detectPlatformGroup();
const requirement = REQUIREMENTS[platform];

if (!requirement) {
  echo(chalk.red`❌ Unknown platform: ${platform}`);
  echo(`Available platforms: ${Object.keys(REQUIREMENTS).join(', ')}`);
  process.exit(1);
}

const missing = [];
for (const target of requirement.targets) {
  for (const fileName of requirement.requiredFiles) {
    const filePath = path.join(OUTPUT_BASE, target, fileName);
    if (!(await fs.pathExists(filePath))) {
      missing.push(filePath);
      continue;
    }
    if (!fileName.endsWith('.exe')) {
      const stat = await fs.stat(filePath);
      if ((stat.mode & 0o111) === 0) {
        missing.push(`${filePath} (not executable)`);
      }
    }
  }
}

if (missing.length > 0) {
  echo(chalk.red`❌ Bundled binary validation failed for platform: ${platform}`);
  for (const item of missing) {
    echo(` - ${item}`);
  }
  process.exit(1);
}

echo(chalk.green`✅ Bundled binary validation passed for platform: ${platform}`);
