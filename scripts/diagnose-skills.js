#!/usr/bin/env node

/**
 * 技能安装问题诊断脚本
 * 用于检查打包后应用中技能安装功能的状态
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const os = require('os');

console.log('=== ClawX 技能安装诊断 ===\n');

// 1. 检查关键路径
console.log('1. 检查关键路径：');
const homeDir = os.homedir();
const openclawConfigDir = path.join(homeDir, '.mclaw-app');
const skillsDir = path.join(openclawConfigDir, '.openclaw', 'skills');

console.log(`   家目录: ${homeDir}`);
console.log(`   OpenClaw 配置目录: ${openclawConfigDir}`);
console.log(`   技能目录: ${skillsDir}`);

// 检查目录是否存在
console.log('\n2. 检查目录状态：');
const dirs = [
  { name: 'OpenClaw 配置目录', path: openclawConfigDir },
  { name: '技能目录', path: skillsDir }
];

dirs.forEach(dir => {
  const exists = fs.existsSync(dir.path);
  console.log(`   ${dir.name}: ${exists ? '✓ 存在' : '✗ 不存在'}`);
  if (exists) {
    try {
      const items = fs.readdirSync(dir.path);
      console.log(`      内容: ${items.slice(0, 5).join(', ')}${items.length > 5 ? ` ... (${items.length} 项)` : ''}`);
    } catch (err) {
      console.log(`      错误: ${err.message}`);
    }
  }
});

// 3. 检查预装技能源目录
console.log('\n3. 检查预装技能源目录：');
const resourcesPath = process.resourcesPath || path.join(__dirname, '../../resources');
const candidates = [
  path.join(resourcesPath, 'resources', 'preinstalled-skills'),
  path.join(process.cwd(), 'build', 'preinstalled-skills'),
  path.join(__dirname, '../../build/preinstalled-skills')
];

candidates.forEach((candidate, index) => {
  const exists = fs.existsSync(candidate);
  console.log(`   候选路径 ${index + 1}: ${candidate}`);
  console.log(`      状态: ${exists ? '✓ 存在' : '✗ 不存在'}`);
  if (exists) {
    try {
      const items = fs.readdirSync(candidate);
      console.log(`      技能数: ${items.filter(i => !i.startsWith('.')).length}`);
    } catch (err) {
      console.log(`      错误: ${err.message}`);
    }
  }
});

// 4. 检查 SkillHub CLI
console.log('\n4. 检查 SkillHub CLI：');
const skillhubCandidates = [
  path.join(homeDir, '.local', 'bin', 'skillhub'),
  '/usr/local/bin/skillhub',
  '/opt/homebrew/bin/skillhub'
];

skillhubCandidates.forEach(cliPath => {
  const exists = fs.existsSync(cliPath);
  if (exists) {
    console.log(`   ✓ 找到: ${cliPath}`);
    try {
      const version = execSync(`${cliPath} --version`, { encoding: 'utf8' }).trim();
      console.log(`      版本: ${version}`);
    } catch (err) {
      console.log(`      错误: ${err.message}`);
    }
  }
});

// 检查 npx skillhub
try {
  console.log('   检查 npx skillhub...');
  const result = execSync('npx -y skillhub --version', { encoding: 'utf8', timeout: 5000 });
  console.log(`   ✓ npx skillhub 可用: ${result.trim()}`);
} catch (err) {
  console.log(`   ✗ npx skillhub 不可用: ${err.message}`);
}

// 5. 检查预装技能清单
console.log('\n5. 检查预装技能清单：');
const manifestPaths = [
  path.join(resourcesPath, 'resources', 'skills', 'preinstalled-manifest.json'),
  path.join(process.cwd(), 'resources', 'skills', 'preinstalled-manifest.json')
];

manifestPaths.forEach(manifestPath => {
  if (fs.existsSync(manifestPath)) {
    console.log(`   ✓ 找到清单: ${manifestPath}`);
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      console.log(`      技能数: ${manifest.skills?.length || 0}`);
      if (manifest.skills && manifest.skills.length > 0) {
        console.log(`      技能列表: ${manifest.skills.map(s => s.slug).join(', ')}`);
      }
    } catch (err) {
      console.log(`      错误: ${err.message}`);
    }
  }
});

// 6. 检查配置文件
console.log('\n6. 检查配置文件：');
const configPath = path.join(openclawConfigDir, 'openclaw.json');
if (fs.existsSync(configPath)) {
  console.log(`   ✓ 配置文件存在: ${configPath}`);
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const skillEntries = config.skills?.entries || {};
    const enabledSkills = Object.entries(skillEntries).filter(([_, v]) => v.enabled);
    console.log(`      已启用技能: ${enabledSkills.length}`);
  } catch (err) {
    console.log(`      错误: ${err.message}`);
  }
} else {
  console.log(`   ✗ 配置文件不存在: ${configPath}`);
}

console.log('\n=== 诊断完成 ===');
console.log('\n如果发现问题，请检查：');
console.log('1. 预装技能源目录是否存在');
console.log('2. SkillHub CLI 是否可用');
console.log('3. 配置文件和技能目录权限');
console.log('4. 打包配置是否正确（electron-builder.yml）');