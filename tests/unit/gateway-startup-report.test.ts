import { describe, expect, it } from 'vitest';
import {
  buildMarkdownReport,
  parseProfilesFromText,
  platformSummary,
} from '../../scripts/perf/gateway-startup-report.mjs';

const LOG_SAMPLE = `
[2026-03-24T01:00:00.000Z] [INFO ] [gateway-startup-profile] {"platform":"darwin","arch":"arm64","packaged":true,"result":"success","totalMs":1900,"stages":[{"name":"refresh-reload-policy","ms":120,"atMs":120,"rssMb":120,"heapUsedMb":30,"cpuUserMs":20,"cpuSystemMs":5},{"name":"spawn-gateway-process","ms":600,"atMs":720,"rssMb":180,"heapUsedMb":40,"cpuUserMs":80,"cpuSystemMs":20}]}
[2026-03-24T01:00:02.000Z] [INFO ] [gateway-startup-profile] {"platform":"win32","arch":"x64","packaged":true,"result":"success","totalMs":2100,"stages":[{"name":"refresh-reload-policy","ms":150,"atMs":150,"rssMb":130,"heapUsedMb":32,"cpuUserMs":25,"cpuSystemMs":8},{"name":"spawn-gateway-process","ms":700,"atMs":850,"rssMb":195,"heapUsedMb":42,"cpuUserMs":90,"cpuSystemMs":30}]}
`;

describe('gateway startup report script', () => {
  it('parses startup profiles from logs', () => {
    const profiles = parseProfilesFromText(LOG_SAMPLE);
    expect(profiles).toHaveLength(2);
    expect(profiles[0].platform).toBe('darwin');
    expect(profiles[1].platform).toBe('win32');
  });

  it('builds platform summary for startup and resource metrics', () => {
    const profiles = parseProfilesFromText(LOG_SAMPLE);
    const mac = platformSummary(profiles.filter((item) => item.platform === 'darwin'));
    expect(mac.samples).toBe(1);
    expect(mac.p50Ms).toBe(1900);
    expect(mac.maxRssMb).toBe(180);
    expect(mac.stages[0].name).toBe('refresh-reload-policy');
  });

  it('renders markdown report including comparison section', () => {
    const profiles = parseProfilesFromText(LOG_SAMPLE);
    const dataset = {
      darwin: platformSummary(profiles.filter((item) => item.platform === 'darwin')),
      win32: platformSummary(profiles.filter((item) => item.platform === 'win32')),
    };
    const comparison = { gapPct: ((2100 - 1900) / 1900) * 100, pass: true };
    const report = buildMarkdownReport(dataset, comparison, 15);
    expect(report).toContain('OpenClaw 启动性能剖析报告');
    expect(report).toContain('Windows与Mac差异判定');
    expect(report).toContain('结果: 通过');
  });
});
