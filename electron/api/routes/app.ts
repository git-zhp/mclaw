import type { IncomingMessage, ServerResponse } from 'http';
import type { HostApiContext } from '../context';
import { parseJsonBody } from '../route-utils';
import { setCorsHeaders, sendJson, sendNoContent } from '../route-utils';
import { runOpenClawDoctor, runOpenClawDoctorFix } from '../../utils/openclaw-doctor';
import { getOpenClawDir } from '../../utils/paths';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { readFile } from 'fs/promises';

export async function handleAppRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: HostApiContext,
): Promise<boolean> {
  if (url.pathname === '/api/events' && req.method === 'GET') {
    setCorsHeaders(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    ctx.eventBus.addSseClient(res);
    // Send a current-state snapshot immediately so renderer subscribers do not
    // miss lifecycle transitions that happened before the SSE connection opened.
    res.write(`event: gateway:status\ndata: ${JSON.stringify(ctx.gatewayManager.getStatus())}\n\n`);
    return true;
  }

  if (url.pathname === '/api/app/openclaw-doctor' && req.method === 'POST') {
    const body = await parseJsonBody<{ mode?: 'diagnose' | 'fix' }>(req);
    const mode = body.mode === 'fix' ? 'fix' : 'diagnose';
    sendJson(res, 200, mode === 'fix' ? await runOpenClawDoctorFix() : await runOpenClawDoctor());
    return true;
  }

  if (url.pathname === '/api/app/bundled-openclaw-version' && req.method === 'GET') {
    try {
      // Try to read version from bundled openclaw package.json
      const openclawDir = getOpenClawDir();
      const packageJsonPath = join(openclawDir, 'package.json');

      if (existsSync(packageJsonPath)) {
        const content = await readFile(packageJsonPath, 'utf-8');
        const pkg = JSON.parse(content);
        sendJson(res, 200, { version: pkg.version || null });
      } else {
        // Fallback: try root package.json devDependencies
        const rootPkgPath = join(dirname(openclawDir), 'package.json');
        if (existsSync(rootPkgPath)) {
          const content = await readFile(rootPkgPath, 'utf-8');
          const pkg = JSON.parse(content);
          const openclawVersion = pkg.devDependencies?.openclaw || pkg.dependencies?.openclaw || null;
          sendJson(res, 200, { version: openclawVersion });
        } else {
          sendJson(res, 200, { version: null });
        }
      }
    } catch (error) {
      sendJson(res, 200, { version: null, error: String(error) });
    }
    return true;
  }

  if (req.method === 'OPTIONS') {
    sendNoContent(res);
    return true;
  }

  return false;
}
