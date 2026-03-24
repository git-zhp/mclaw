import fs from 'fs';
import path from 'path';

export function parseArgs(argv) {
  const options = {
    inputs: [],
    output: '',
    jsonOutput: '',
    enforce: false,
    maxGap: 15,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--inputs' && argv[i + 1]) {
      options.inputs = argv[i + 1].split(',').map((value) => value.trim()).filter(Boolean);
      i += 1;
      continue;
    }
    if (arg === '--output' && argv[i + 1]) {
      options.output = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === '--json-output' && argv[i + 1]) {
      options.jsonOutput = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === '--enforce') {
      options.enforce = true;
      continue;
    }
    if (arg.startsWith('--max-gap=')) {
      options.maxGap = Number(arg.split('=')[1]) || 15;
    }
  }
  return options;
}

export function collectLogFiles(inputs) {
  const files = [];
  for (const input of inputs) {
    const full = path.resolve(input);
    if (!fs.existsSync(full)) continue;
    const stat = fs.statSync(full);
    if (stat.isFile()) {
      files.push(full);
      continue;
    }
    if (stat.isDirectory()) {
      const children = fs.readdirSync(full).filter((name) => name.endsWith('.log') || name.endsWith('.txt'));
      for (const child of children) {
        files.push(path.join(full, child));
      }
    }
  }
  return [...new Set(files)];
}

export function quantile(values, q) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * q;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sorted[low];
  const ratio = index - low;
  return sorted[low] * (1 - ratio) + sorted[high] * ratio;
}

export function mean(values) {
  if (values.length === 0) return 0;
  return values.reduce((acc, value) => acc + value, 0) / values.length;
}

export function parseProfilesFromText(text) {
  const lines = text.split(/\r?\n/);
  const profiles = [];
  for (const line of lines) {
    const markerIndex = line.indexOf('[gateway-startup-profile]');
    if (markerIndex === -1) continue;
    const payload = line.slice(markerIndex + '[gateway-startup-profile]'.length).trim();
    if (!payload.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(payload);
      if (typeof parsed?.totalMs === 'number' && Array.isArray(parsed?.stages)) {
        profiles.push(parsed);
      }
    } catch {
    }
  }
  return profiles;
}

export function stageAverages(profiles) {
  const map = new Map();
  for (const profile of profiles) {
    for (const stage of profile.stages || []) {
      if (!stage?.name || typeof stage?.ms !== 'number') continue;
      const current = map.get(stage.name) || { name: stage.name, ms: [], rssMb: [], heapUsedMb: [], cpuMs: [], atMs: [] };
      current.ms.push(stage.ms);
      current.rssMb.push(Number(stage.rssMb || 0));
      current.heapUsedMb.push(Number(stage.heapUsedMb || 0));
      current.cpuMs.push(Number(stage.cpuUserMs || 0) + Number(stage.cpuSystemMs || 0));
      current.atMs.push(Number(stage.atMs || 0));
      map.set(stage.name, current);
    }
  }
  return [...map.values()]
    .map((entry) => ({
      name: entry.name,
      ms: Number(mean(entry.ms).toFixed(1)),
      rssMb: Number(mean(entry.rssMb).toFixed(1)),
      heapUsedMb: Number(mean(entry.heapUsedMb).toFixed(1)),
      cpuMs: Number(mean(entry.cpuMs).toFixed(1)),
      atMs: Number(mean(entry.atMs).toFixed(1)),
    }))
    .sort((a, b) => a.atMs - b.atMs);
}

export function sparkline(values) {
  if (values.length === 0) return '';
  const blocks = '▁▂▃▄▅▆▇█';
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return blocks[0].repeat(values.length);
  return values.map((value) => {
    const idx = Math.min(blocks.length - 1, Math.floor(((value - min) / (max - min)) * (blocks.length - 1)));
    return blocks[idx];
  }).join('');
}

export function platformSummary(profiles) {
  const totals = profiles.map((item) => Number(item.totalMs || 0)).filter((value) => Number.isFinite(value) && value > 0);
  const success = profiles.filter((item) => item.result === 'success');
  const stages = stageAverages(success);
  const rssPeaks = success.map((item) => Math.max(0, ...item.stages.map((stage) => Number(stage.rssMb || 0))));
  const heapPeaks = success.map((item) => Math.max(0, ...item.stages.map((stage) => Number(stage.heapUsedMb || 0))));
  return {
    samples: totals.length,
    success: success.length,
    avgMs: Number(mean(totals).toFixed(1)),
    p50Ms: Number(quantile(totals, 0.5).toFixed(1)),
    p90Ms: Number(quantile(totals, 0.9).toFixed(1)),
    p95Ms: Number(quantile(totals, 0.95).toFixed(1)),
    maxRssMb: Number(mean(rssPeaks).toFixed(1)),
    maxHeapMb: Number(mean(heapPeaks).toFixed(1)),
    stages,
    cpuCurve: sparkline(stages.map((stage) => stage.cpuMs)),
    memoryCurve: sparkline(stages.map((stage) => stage.rssMb)),
  };
}

export function buildMarkdownReport(dataset, comparison, threshold) {
  const win = dataset.win32 || null;
  const mac = dataset.darwin || null;
  const lines = [];
  lines.push('# OpenClaw 启动性能剖析报告');
  lines.push('');
  lines.push('## 启动时间总览');
  lines.push('');
  lines.push('| 平台 | 样本数 | 成功样本 | Avg(ms) | P50(ms) | P90(ms) | P95(ms) |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|');
  for (const [platform, summary] of Object.entries(dataset)) {
    lines.push(`| ${platform} | ${summary.samples} | ${summary.success} | ${summary.avgMs} | ${summary.p50Ms} | ${summary.p90Ms} | ${summary.p95Ms} |`);
  }
  lines.push('');
  lines.push('## 内存占用对比');
  lines.push('');
  lines.push('| 平台 | 峰值RSS(MB) | 峰值Heap(MB) | 内存曲线 |');
  lines.push('|---|---:|---:|---|');
  for (const [platform, summary] of Object.entries(dataset)) {
    lines.push(`| ${platform} | ${summary.maxRssMb} | ${summary.maxHeapMb} | ${summary.memoryCurve || '-'} |`);
  }
  lines.push('');
  lines.push('## CPU波动曲线');
  lines.push('');
  lines.push('| 平台 | 阶段CPU累计曲线 |');
  lines.push('|---|---|');
  for (const [platform, summary] of Object.entries(dataset)) {
    lines.push(`| ${platform} | ${summary.cpuCurve || '-'} |`);
  }
  lines.push('');
  lines.push('## 阶段分解');
  lines.push('');
  for (const [platform, summary] of Object.entries(dataset)) {
    lines.push(`### ${platform}`);
    lines.push('');
    lines.push('| 阶段 | 平均耗时(ms) | 平均RSS(MB) | 平均Heap(MB) | CPU累计(ms) |');
    lines.push('|---|---:|---:|---:|---:|');
    for (const stage of summary.stages) {
      lines.push(`| ${stage.name} | ${stage.ms} | ${stage.rssMb} | ${stage.heapUsedMb} | ${stage.cpuMs} |`);
    }
    lines.push('');
  }
  lines.push('## Windows与Mac差异判定');
  lines.push('');
  if (win && mac && comparison) {
    lines.push(`- Windows P50: ${win.p50Ms} ms`);
    lines.push(`- Mac P50: ${mac.p50Ms} ms`);
    lines.push(`- 差异: ${comparison.gapPct.toFixed(1)}%`);
    lines.push(`- 阈值: ${threshold}%`);
    lines.push(`- 结果: ${comparison.pass ? '通过' : '未通过'}`);
  } else {
    lines.push('- 数据不足，无法做跨平台阈值判定');
  }
  lines.push('');
  return lines.join('\n');
}

export function main() {
  const options = parseArgs(process.argv);
  const files = collectLogFiles(options.inputs);
  if (files.length === 0) {
    console.error('未找到可解析日志文件，请通过 --inputs 指定日志文件或目录');
    process.exit(1);
  }

  const allProfiles = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf-8');
    allProfiles.push(...parseProfilesFromText(text));
  }

  const grouped = new Map();
  for (const profile of allProfiles) {
    const key = String(profile.platform || 'unknown');
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(profile);
  }

  const dataset = {};
  for (const [platform, profiles] of grouped.entries()) {
    dataset[platform] = platformSummary(profiles);
  }

  const win = dataset.win32;
  const mac = dataset.darwin;
  let comparison = null;
  if (win && mac && mac.p50Ms > 0) {
    const gapPct = ((win.p50Ms - mac.p50Ms) / mac.p50Ms) * 100;
    comparison = {
      gapPct,
      pass: gapPct <= options.maxGap,
    };
  }

  const markdown = buildMarkdownReport(dataset, comparison, options.maxGap);
  if (options.output) {
    fs.mkdirSync(path.dirname(path.resolve(options.output)), { recursive: true });
    fs.writeFileSync(path.resolve(options.output), markdown, 'utf-8');
  }
  if (options.jsonOutput) {
    fs.mkdirSync(path.dirname(path.resolve(options.jsonOutput)), { recursive: true });
    fs.writeFileSync(
      path.resolve(options.jsonOutput),
      JSON.stringify({ files, samples: allProfiles.length, dataset, comparison }, null, 2),
      'utf-8',
    );
  }

  console.log(markdown);

  if (options.enforce) {
    if (!comparison) {
      console.error('缺少Windows或Mac样本，无法执行阈值校验');
      process.exit(2);
    }
    if (!comparison.pass) {
      console.error(`阈值校验失败：Windows相对Mac的P50差异为 ${comparison.gapPct.toFixed(1)}%，超过 ${options.maxGap}%`);
      process.exit(3);
    }
  }
}

const currentModulePath = import.meta.url.startsWith('file:')
  ? decodeURIComponent(new URL(import.meta.url).pathname)
  : import.meta.url;

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentModulePath)) {
  main();
}
