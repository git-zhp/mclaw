#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const UV_VERSION = '0.11.5';
const BASE_URLS = [
  `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}`,
  `https://releases.astral.sh/github/uv/releases/download/${UV_VERSION}`,
];
const OUTPUT_BASE = path.join(ROOT_DIR, 'resources', 'bin');

const TARGETS = {
  'darwin-x64': {
    filename: 'uv-x86_64-apple-darwin.tar.gz',
    binaryName: 'uv',
  },
  'darwin-arm64': {
    filename: 'uv-aarch64-apple-darwin.tar.gz',
    binaryName: 'uv',
  },
  'win32-x64': {
    filename: 'uv-x86_64-pc-windows-msvc.zip',
    binaryName: 'uv.exe',
  },
  'win32-arm64': {
    filename: 'uv-aarch64-pc-windows-msvc.zip',
    binaryName: 'uv.exe',
  },
  'linux-x64': {
    filename: 'uv-x86_64-unknown-linux-musl.tar.gz',
    binaryName: 'uv',
  },
  'linux-arm64': {
    filename: 'uv-aarch64-unknown-linux-musl.tar.gz',
    binaryName: 'uv',
  },
};

const PLATFORM_GROUPS = {
  mac: ['darwin-x64', 'darwin-arm64'],
  win: ['win32-x64', 'win32-arm64'],
  linux: ['linux-x64', 'linux-arm64'],
};

function detectPlatformGroup() {
  if (os.platform() === 'darwin') return 'mac';
  if (os.platform() === 'win32') return 'win';
  return 'linux';
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadWithRetries(downloadUrls, archivePath) {
  let lastError;
  for (const downloadUrl of downloadUrls) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await fetch(downloadUrl);
        if (!response.ok) {
          throw new Error(`Failed to download: ${response.status} ${response.statusText}`);
        }
        const buffer = await response.arrayBuffer();
        await fs.writeFile(archivePath, Buffer.from(buffer));
        return;
      } catch (error) {
        lastError = error;
        if (attempt === 3) {
          break;
        }
        echo(chalk.yellow`⚠️ Download attempt ${attempt} failed for ${downloadUrl}, retrying...`);
        await sleep(1000 * attempt);
      }
    }
  }
  throw lastError;
}

async function extractArchive(archivePath, tempDir) {
  if (archivePath.endsWith('.zip')) {
    if (os.platform() === 'win32') {
      const { execFileSync } = await import('child_process');
      const psCommand = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replace(/'/g, "''")}', '${tempDir.replace(/'/g, "''")}')`;
      execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'inherit' });
      return;
    }
    await $`unzip -q -o ${archivePath} -d ${tempDir}`;
    return;
  }

  try {
    await $`tar -xzf ${archivePath} -C ${tempDir}`;
  } catch (error) {
    if (os.platform() !== 'win32') {
      throw error;
    }
    await $`bsdtar -xzf ${archivePath} -C ${tempDir}`;
  }
}

async function findExtractedBinary(tempDir, binaryName) {
  const matches = await glob(`**/${binaryName}`, {
    cwd: tempDir,
    absolute: true,
  });
  return matches.find((candidate) => path.basename(candidate) === binaryName) || null;
}

async function setupTarget(id) {
  const target = TARGETS[id];
  if (!target) {
    echo(chalk.yellow`⚠️ Target ${id} is not supported by this script.`);
    return;
  }

  const targetDir = path.join(OUTPUT_BASE, id);
  const tempDir = path.join(ROOT_DIR, 'temp_uv_extract', id);
  const archivePath = path.join(ROOT_DIR, target.filename);
  const downloadUrls = BASE_URLS.map((baseUrl) => `${baseUrl}/${target.filename}`);
  const outputBinary = path.join(targetDir, target.binaryName);

  echo(chalk.blue`\n📦 Setting up uv for ${id}...`);

  // Skip download if binary already exists
  if (await fs.pathExists(outputBinary)) {
    echo(chalk.green`✅ Found existing ${target.binaryName}, skipping download`);
    return;
  }

  await fs.remove(tempDir);
  await fs.ensureDir(targetDir);
  await fs.ensureDir(tempDir);

  try {
    echo`⬇️ Downloading: ${downloadUrls[0]}`;
    await downloadWithRetries(downloadUrls, archivePath);

    echo`📂 Extracting...`;
    await extractArchive(archivePath, tempDir);

    const extractedBinary = await findExtractedBinary(tempDir, target.binaryName);
    if (!extractedBinary) {
      throw new Error(`Could not find ${target.binaryName} in extracted files.`);
    }

    await fs.move(extractedBinary, outputBinary, { overwrite: true });
    if (target.binaryName === 'uv') {
      await fs.chmod(outputBinary, 0o755);
    }

    echo(chalk.green`✅ Success: ${outputBinary}`);
  } finally {
    await fs.remove(archivePath);
    await fs.remove(tempDir);
  }
}

const downloadAll = argv.all;
const platform = argv.platform;

if (downloadAll) {
  echo(chalk.cyan`🌐 Downloading uv binaries for all supported targets...`);
  for (const id of Object.keys(TARGETS)) {
    await setupTarget(id);
  }
} else {
  const platformGroup = platform || detectPlatformGroup();
  const targets = PLATFORM_GROUPS[platformGroup];
  if (!targets) {
    echo(chalk.red`❌ Unknown platform: ${platformGroup}`);
    echo(`Available platforms: ${Object.keys(PLATFORM_GROUPS).join(', ')}`);
    process.exit(1);
  }

  echo(chalk.cyan`🎯 Downloading uv binaries for platform: ${platformGroup}`);
  for (const id of targets) {
    await setupTarget(id);
  }
}

echo(chalk.green`\n🎉 Done!`);
