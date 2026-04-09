#!/usr/bin/env zx

import 'zx/globals';
import sharp from 'sharp';
import png2icons from 'png2icons';
import { fileURLToPath } from 'url';

// Calculate paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(PROJECT_ROOT, 'resources', 'icons');
const PNG_SOURCE = path.join(ICONS_DIR, 'source-logo.png');
const SVG_SOURCE = path.join(ICONS_DIR, 'icon.svg');

echo`🎨 Generating MClaw icons...`;

// Prefer PNG source, fall back to SVG
const usePng = fs.existsSync(PNG_SOURCE);
const sourceFile = usePng ? PNG_SOURCE : SVG_SOURCE;

if (!fs.existsSync(sourceFile)) {
  echo`❌ Icon source not found: ${sourceFile}`;
  process.exit(1);
}
echo`  Source: ${usePng ? 'PNG' : 'SVG'} → ${path.basename(sourceFile)}`;

// Ensure icons directory exists
await fs.ensureDir(ICONS_DIR);

// Rounded corner radius (proportion of size, ~17.5% like macOS app icons)
const CORNER_RATIO = 0.175;

/** Apply rounded-corner mask to a sharp pipeline at given size */
async function roundedPng(sourceBuffer, size) {
  const r = Math.round(size * CORNER_RATIO);
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}">
       <rect x="0" y="0" width="${size}" height="${size}" rx="${r}" ry="${r}" fill="white"/>
     </svg>`
  );
  return sharp(sourceBuffer)
    .resize(size, size, { fit: 'cover' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

try {
  // 1. Generate Master PNG Buffer (1024x1024 with rounded corners)
  echo`  Processing source with rounded corners...`;
  const rawBuffer = await sharp(sourceFile)
    .resize(1024, 1024, { fit: 'cover' })
    .png()
    .toBuffer();
  const masterPngBuffer = await roundedPng(rawBuffer, 1024);

  // Save the main icon.png (512x512)
  const icon512 = await roundedPng(rawBuffer, 512);
  fs.writeFileSync(path.join(ICONS_DIR, 'icon.png'), icon512);
  echo`  ✅ Created icon.png (512x512)`;

  // 2. Generate Windows .ico
  echo`🪟 Generating Windows .ico...`;
  const icoBuffer = png2icons.createICO(masterPngBuffer, png2icons.HERMITE, 0, false, true);
  
  if (icoBuffer) {
    fs.writeFileSync(path.join(ICONS_DIR, 'icon.ico'), icoBuffer);
    // Also copy to resources root for electron-builder default discovery
    fs.writeFileSync(path.join(PROJECT_ROOT, 'resources', 'icon.ico'), icoBuffer);
    echo`  ✅ Created icon.ico`;
  } else {
    echo(chalk.red`  ❌ Failed to create icon.ico`);
  }

  // 3. Generate macOS .icns
  echo`🍎 Generating macOS .icns...`;
  const icnsBuffer = png2icons.createICNS(masterPngBuffer, png2icons.HERMITE, 0);
  
  if (icnsBuffer) {
    fs.writeFileSync(path.join(ICONS_DIR, 'icon.icns'), icnsBuffer);
    fs.writeFileSync(path.join(PROJECT_ROOT, 'resources', 'icon.icns'), icnsBuffer);
    echo`  ✅ Created icon.icns`;
  } else {
    echo(chalk.red`  ❌ Failed to create icon.icns`);
  }

  // 4. Generate Linux PNGs (various sizes, all with rounded corners)
  echo`🐧 Generating Linux PNG icons...`;
  const linuxSizes = [16, 32, 48, 64, 128, 256, 512];
  let generatedCount = 0;
  
  for (const size of linuxSizes) {
    const buf = await roundedPng(rawBuffer, size);
    fs.writeFileSync(path.join(ICONS_DIR, `${size}x${size}.png`), buf);
    generatedCount++;
  }
  echo`  ✅ Created ${generatedCount} Linux PNG icons`;

  // 5. Generate macOS Tray Icon Template from source logo
  //    macOS template images: black pixels with alpha channel; the OS tints them.
  echo`📍 Generating macOS tray icon template from new logo...`;
  const traySize = 22;
  const trayRounded = await roundedPng(rawBuffer, traySize);
  // Convert to template: extract alpha, fill black, composite
  const trayBase = await sharp(trayRounded)
    .ensureAlpha()
    .extractChannel('alpha')
    .toBuffer();
  // Create black image with the extracted alpha as mask
  const blackFill = await sharp({
    create: { width: traySize, height: traySize, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } }
  }).png().toBuffer();
  const trayTemplate = await sharp(blackFill)
    .composite([{ input: trayRounded, blend: 'dest-in' }])
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(ICONS_DIR, 'tray-icon-Template.png'), trayTemplate);
  echo`  ✅ Created tray-icon-Template.png (${traySize}x${traySize}) from new logo`;

  echo`\n✨ Icon generation complete! Files located in: ${ICONS_DIR}`;

} catch (error) {
  echo(chalk.red`\n❌ Fatal Error: ${error.message}`);
  process.exit(1);
}
