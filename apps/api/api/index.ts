import type { IncomingMessage, ServerResponse } from 'node:http';
// Import the pre-compiled NestJS app from dist/ so TypeScript emitDecoratorMetadata is preserved on Vercel
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createConfiguredApp } = require('../dist/createApp') as {
  createConfiguredApp: () => Promise<{
    init: () => Promise<void>;
    getHttpAdapter: () => { getInstance: () => (req: IncomingMessage, res: ServerResponse) => void };
  }>;
};

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: ExpressHandler | null = null;

async function getHandler(): Promise<ExpressHandler> {
  if (cachedHandler) return cachedHandler;
  const app = await createConfiguredApp();
  await app.init();
  cachedHandler = app.getHttpAdapter().getInstance();
  return cachedHandler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const expressApp = await getHandler();
  return expressApp(req, res);
}
