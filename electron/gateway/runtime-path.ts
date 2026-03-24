import { app } from 'electron';
import { existsSync } from 'fs';
import path from 'path';

function runtimeNames(): string[] {
  if (process.platform === 'win32') {
    return ['openclaw-runtime.exe'];
  }
  return ['openclaw-runtime'];
}

function nodeName(): string {
  return process.platform === 'win32' ? 'node.exe' : 'node';
}

export function getRuntimeExecutableCandidates(): string[] {
  const target = `${process.platform}-${process.arch}`;
  const names = runtimeNames();

  if (app.isPackaged) {
    return names.flatMap((name) => [
      path.join(process.resourcesPath, 'bin', target, name),
      path.join(process.resourcesPath, 'bin', name),
    ]);
  }

  return names.flatMap((name) => [
    path.join(process.cwd(), 'resources', 'bin', target, name),
    path.join(process.cwd(), 'resources', 'bin', name),
    path.join(__dirname, '../../resources/bin', target, name),
    path.join(__dirname, '../../resources/bin', name),
  ]);
}

export function resolveRuntimeExecutablePath(): string {
  const candidates = getRuntimeExecutableCandidates();
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found) {
    return found;
  }
  throw new Error(`openclaw-runtime not found. Checked: ${candidates.join(', ')}`);
}

export function getNodeExecutableCandidates(): string[] {
  const target = `${process.platform}-${process.arch}`;
  const name = nodeName();

  if (app.isPackaged) {
    return [
      path.join(process.resourcesPath, 'bin', target, name),
      path.join(process.resourcesPath, 'bin', name),
    ];
  }

  return [
    path.join(process.cwd(), 'resources', 'bin', target, name),
    path.join(process.cwd(), 'resources', 'bin', name),
    path.join(__dirname, '../../resources/bin', target, name),
    path.join(__dirname, '../../resources/bin', name),
    name,
  ];
}

export function resolveNodeExecutablePath(): string {
  const candidates = getNodeExecutableCandidates();
  const found = candidates.find((candidate) => {
    if (candidate === 'node') return true;
    return existsSync(candidate);
  });
  if (found) {
    return found;
  }
  throw new Error(`node runtime not found. Checked: ${candidates.join(', ')}`);
}
