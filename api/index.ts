import type { IncomingMessage, ServerResponse } from 'node:http';
import { createExpressApp } from '../server.ts';

let cachedApp: Awaited<ReturnType<typeof createExpressApp>> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!cachedApp) {
    cachedApp = await createExpressApp({ mountFrontend: false });
  }
  return cachedApp(req as never, res as never);
}
