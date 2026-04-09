#!/usr/bin/env zx

import 'zx/globals';

const ROOT_DIR = path.resolve(__dirname, '..');
const NODE_VERSION = '22.16.0';
const BASE_URLS = [
  `https://npmmirror.com/mirrors/node/v${NODE_VERSION}`,
  `https://nodejs.org/dist/v${NODE_VERSION}`,
];
const OUTPUT_BASE = path.join(ROOT_DIR, 'resources', 'bin');

const TARGETS = {
  'win32-x64': {
    filename: `node-v${NODE_VERSION}-win-x64.zip`,
    sourceDir: `node-v${NODE_VERSION}-win-x64`,
  },
  'win32-arm64': {
    filename: `node-v${NODE_VERSION}-win-arm64.zip`,
    sourceDir: `node-v${NODE_VERSION}-win-arm64`,
  },
};

const PLATFORM_GROUPS = {
  win: ['win32-x64', 'win32-arm64'],
};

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

async function setupTarget(id) {
  const target = TARGETS[id];
  if (!target) {
    echo(chalk.yellow`⚠️ Target ${id} is not supported by this script.`);
    return;
  }

  const targetDir = path.join(OUTPUT_BASE, id);
  const tempDir = path.join(ROOT_DIR, 'temp_node_extract');
  const archivePath = path.join(ROOT_DIR, target.filename);
  const downloadUrls = BASE_URLS.map((baseUrl) => `${baseUrl}/${target.filename}`);

  echo(chalk.blue`\n📦 Setting up Node.js for ${id}...`);

  // Skip download if node.exe already exists
  const outputNode = path.join(targetDir, 'node.exe');
  if (await fs.pathExists(outputNode)) {
    echo(chalk.green`✅ Found existing node.exe, skipping download`);
    return;
  }

  await fs.remove(tempDir);
  await fs.ensureDir(targetDir);
  await fs.ensureDir(tempDir);

  try {
    echo`⬇️ Downloading: ${downloadUrls[0]} (with fallbacks)`;
    await downloadWithRetries(downloadUrls, archivePath);

    echo`📂 Extracting...`;
    if (os.platform() === 'win32') {
      const { execFileSync } = await import('child_process');
      const psCommand = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replace(/'/g, "''")}', '${tempDir.replace(/'/g, "''")}')`;
      execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'inherit' });
    } else {
      await $`unzip -q -o ${archivePath} -d ${tempDir}`;
    }

    const expectedNode = path.join(tempDir, target.sourceDir, 'node.exe');
    if (await fs.pathExists(expectedNode)) {
      await fs.move(expectedNode, outputNode, { overwrite: true });
    } else {
      echo(chalk.yellow`🔍 node.exe not found in expected directory, searching...`);
      const files = await glob('**/node.exe', { cwd: tempDir, absolute: true });
      if (files.length > 0) {
        await fs.move(files[0], outputNode, { overwrite: true });
      } else {
        throw new Error('Could not find node.exe in extracted files.');
      }
    }

    echo(chalk.green`✅ Success: ${outputNode}`);

    // Create the openclaw-runtime batch wrapper for Windows
    const runtimeWrapper = path.join(targetDir, 'openclaw-runtime.bat');
    const wrapperContent = `@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "RESOURCES_DIR=%SCRIPT_DIR%\\.."
set "PACKAGED_ENTRY=%RESOURCES_DIR%\\openclaw\\openclaw.mjs"
set "PACKAGED_NODE=%SCRIPT_DIR%\\node.exe"

if exist "%PACKAGED_ENTRY%" (
    if exist "%PACKAGED_NODE%" (
        "%PACKAGED_NODE%" "%PACKAGED_ENTRY%" %*
    ) else (
        echo Error: node.exe not found at %PACKAGED_NODE% >&2
        exit /b 1
    )
) else (
    echo Error: openclaw entry not found at %PACKAGED_ENTRY% >&2
    exit /b 1
)
`;
    await fs.writeFile(runtimeWrapper, wrapperContent, 'utf8');
    echo(chalk.green`✅ Created runtime wrapper: ${runtimeWrapper}`);
  } finally {
    await fs.remove(archivePath);
    await fs.remove(tempDir);
  }
}

const downloadAll = argv.all;
const platform = argv.platform;

if (downloadAll) {
  echo(chalk.cyan`🌐 Downloading Node.js binaries for all Windows targets...`);
  for (const id of Object.keys(TARGETS)) {
    await setupTarget(id);
  }
} else if (platform) {
  const targets = PLATFORM_GROUPS[platform];
  if (!targets) {
    echo(chalk.red`❌ Unknown platform: ${platform}`);
    echo(`Available platforms: ${Object.keys(PLATFORM_GROUPS).join(', ')}`);
    process.exit(1);
  }
  echo(chalk.cyan`🎯 Downloading Node.js binaries for platform: ${platform}`);
  for (const id of targets) {
    await setupTarget(id);
  }
} else {
  const currentId = `${os.platform()}-${os.arch()}`;
  if (TARGETS[currentId]) {
    echo(chalk.cyan`💻 Detected Windows system: ${currentId}`);
    await setupTarget(currentId);
  } else {
    echo(chalk.cyan`🎯 Defaulting to Windows multi-arch Node.js download`);
    for (const id of PLATFORM_GROUPS.win) {
      await setupTarget(id);
    }
  }
}

echo(chalk.green`\n🎉 Done!`);
