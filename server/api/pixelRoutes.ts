import { Hono } from 'hono';
import { DomainValidationError } from '../domain/pixelSequence.js';
import type { PixelService } from '../domain/pixelService.js';

export function createPixelRoutes(pixelService: PixelService): Hono {
  const routes = new Hono();

  routes.post('/pixel', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON payload' }, 400);
    }

    if (typeof body !== 'object' || body === null || !('pixels' in body)) {
      return c.json({ error: 'Request body must contain a pixels array' }, 400);
    }

    try {
      const sequence = pixelService.updatePixels(
        (body as { pixels: unknown }).pixels,
      );
      return c.json(sequence, 200);
    } catch (error) {
      if (error instanceof DomainValidationError) {
        return c.json({ error: error.message }, 400);
      }
      throw error;
    }
  });

  routes.get('/sequence', (c) => {
    return c.json(pixelService.getSequence(), 200);
  });

  return routes;
}
