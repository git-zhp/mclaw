#!/usr/bin/env node
/**
 * 桌面宠物图片裁剪脚本
 * 处理螃蟹机器人图片，裁剪出角色主体部分
 */

import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

// 输入图片路径（从命令行参数或默认路径获取）
const inputImages = process.argv.slice(2);

if (inputImages.length === 0) {
  console.log('用法: node crop-pet-sprites.mjs <image1.jpg> <image2.jpg> <image3.jpg>');
  console.log('示例: node crop-pet-sprites.mjs /path/to/1.jpg /path/to/2.jpg /path/to/3.jpg');
  process.exit(1);
}

// 输出目录
const outputDir = path.join(projectRoot, 'public/assets/pet');

// 确保输出目录存在
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
  console.log(`创建目录: ${outputDir}`);
}

// 裁剪配置 - 针对螃蟹机器人图片的中心区域
// 这些图片大约 1024x1024，角色主体在中心偏下
const cropConfig = {
  // 裁剪区域（相对于原图）
  cropLeft: 100,      // 左边距
  cropTop: 50,       // 上边距
  cropWidth: 824,    // 裁剪宽度
  cropHeight: 900,   // 裁剪高度
  // 输出尺寸
  outputWidth: 128,
  outputHeight: 128,
};

async function processImage(inputPath, outputName) {
  try {
    console.log(`处理: ${inputPath}`);
    
    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    console.log(`  原始尺寸: ${metadata.width}x${metadata.height}`);
    
    // 计算裁剪区域（自动适配不同尺寸的图片）
    const scaleX = metadata.width / 1024;
    const scaleY = metadata.height / 1024;
    
    const left = Math.round(cropConfig.cropLeft * scaleX);
    const top = Math.round(cropConfig.cropTop * scaleY);
    const width = Math.round(cropConfig.cropWidth * scaleX);
    const height = Math.round(cropConfig.cropHeight * scaleY);
    
    // 确保裁剪区域不超出图片边界
    const safeLeft = Math.max(0, Math.min(left, metadata.width - 1));
    const safeTop = Math.max(0, Math.min(top, metadata.height - 1));
    const safeWidth = Math.min(width, metadata.width - safeLeft);
    const safeHeight = Math.min(height, metadata.height - safeTop);
    
    console.log(`  裁剪区域: left=${safeLeft}, top=${safeTop}, width=${safeWidth}, height=${safeHeight}`);
    
    const outputPath = path.join(outputDir, outputName);
    
    await image
      .extract({ left: safeLeft, top: safeTop, width: safeWidth, height: safeHeight })
      .resize(cropConfig.outputWidth, cropConfig.outputHeight, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .png()
      .toFile(outputPath);
    
    console.log(`  输出: ${outputPath}`);
    return outputPath;
  } catch (error) {
    console.error(`  处理失败: ${error.message}`);
    return null;
  }
}

async function main() {
  console.log('=== 桌面宠物图片裁剪 ===\n');
  
  const results = [];
  
  for (let i = 0; i < inputImages.length; i++) {
    const inputPath = inputImages[i];
    const outputName = `pet_frame_${i}.png`;
    const result = await processImage(inputPath, outputName);
    if (result) {
      results.push(result);
    }
  }
  
  console.log('\n=== 处理完成 ===');
  console.log(`成功处理 ${results.length}/${inputImages.length} 张图片`);
  console.log(`输出目录: ${outputDir}`);
  
  // 生成动画配置文件
  const configPath = path.join(outputDir, 'animation.json');
  const config = {
    frames: results.map((_, i) => ({
      file: `pet_frame_${i}.png`,
      duration: 500 // 每帧持续500ms
    })),
    width: cropConfig.outputWidth,
    height: cropConfig.outputHeight,
    loop: true
  };
  
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log(`动画配置: ${configPath}`);
}

main().catch(console.error);
