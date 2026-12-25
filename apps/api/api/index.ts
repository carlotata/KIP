import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { URL } from 'node:url';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: ExpressHandler | null = null;

async function getHandler(): Promise<ExpressHandler> {
  if (cachedHandler) return cachedHandler;
  // Import the pre-compiled NestJS app from dist/ so TypeScript emitDecoratorMetadata is preserved on Vercel
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createConfiguredApp } = require('../dist/createApp') as {
    createConfiguredApp: () => Promise<{
      init: () => Promise<void>;
      getHttpAdapter: () => { getInstance: () => ExpressHandler };
    }>;
  };
  const app = await createConfiguredApp();
  await app.init();
  cachedHandler = app.getHttpAdapter().getInstance();
  return cachedHandler;
}

function restoreOriginalUrl(req: IncomingMessage): void {
  if (!req.url) return;
  const parsed = new URL(req.url, 'http://localhost');
  const originalPath = parsed.searchParams.get('__kip_path');
  if (originalPath !== null) {
    parsed.searchParams.delete('__kip_path');
    const remainingQuery = parsed.searchParams.toString();
    req.url = remainingQuery ? `${originalPath}?${remainingQuery}` : originalPath;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    restoreOriginalUrl(req);
    const expressApp = await getHandler();
    return expressApp(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ status: 'error', message }));
  }
}
