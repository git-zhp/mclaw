import { app } from 'electron';
import { existsSync } from 'fs';
import path from 'path';

function runtimeNames(): string[] {
  if (process.platform === 'win32') {
    return ['openclaw-runtime.bat', 'openclaw-runtime.cmd', 'openclaw-runtime.exe'];
  }
  return ['openclaw-runtime'];
}

function nodeName(): string {
  return process.platform === 'win32' ? 'node.exe' : 'node';
}

export function getRuntimeExecutableCandidates(): string[] {
  const target = `${process.platform}-${process.arch}`;
  const names = runtimeNames();

  const candidates: string[] = [];

  if (app.isPackaged) {
    candidates.push(...names.flatMap((name) => [
      path.join(process.resourcesPath, 'bin', target, name),
      path.join(process.resourcesPath, 'bin', name),
    ]));
  }

  candidates.push(...names.flatMap((name) => [
    path.join(process.cwd(), 'resources', 'bin', target, name),
    path.join(process.cwd(), 'resources', 'bin', name),
    path.join(__dirname, '../../resources/bin', target, name),
    path.join(__dirname, '../../resources/bin', name),
  ]));

  return candidates;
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

  const candidates: string[] = [];

  if (app.isPackaged) {
    candidates.push(
      path.join(process.resourcesPath, 'bin', target, name),
      path.join(process.resourcesPath, 'bin', name),
    );
  }

  candidates.push(
    path.join(process.cwd(), 'resources', 'bin', target, name),
    path.join(process.cwd(), 'resources', 'bin', name),
    path.join(__dirname, '../../resources/bin', target, name),
    path.join(__dirname, '../../resources/bin', name),
    name,
  );

  return candidates;
}

export function resolveNodeExecutablePath(): string {
  const candidates = getNodeExecutableCandidates();
  const found = candidates.find((candidate) => {
    if (candidate === 'node' || candidate === 'node.exe') return true;
    return existsSync(candidate);
  });
  if (found) {
    return found;
  }
  throw new Error(`node runtime not found. Checked: ${candidates.join(', ')}`);
}
