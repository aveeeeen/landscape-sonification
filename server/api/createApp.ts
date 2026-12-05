import { Hono } from 'hono';
import type { PixelService } from '../domain/pixelService.js';
import { createPageRoutes } from './pageRoutes.js';
import { createPixelRoutes } from './pixelRoutes.js';

export interface AppDependencies {
  pixelService: PixelService;
  clientDistDir: string;
  caCertPath?: string;
}

export function createApp(deps: AppDependencies): Hono {
  const app = new Hono();

  app.route('/', createPixelRoutes(deps.pixelService));
  app.route(
    '/',
    createPageRoutes({
      clientDistDir: deps.clientDistDir,
      caCertPath: deps.caCertPath,
    }),
  );

  app.onError((error, c) => {
    console.error('Unhandled server error:', error);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
