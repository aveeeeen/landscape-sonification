import fs from 'node:fs';
import path from 'node:path';
import { Hono, type Context } from 'hono';

export interface PageRoutesOptions {
  clientDistDir: string;
  caCertPath?: string;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function serveHtmlFile(c: Context, filePath: string): Response {
  if (!fs.existsSync(filePath)) {
    return c.text(
      `Client bundle not found at ${filePath}. Run "pnpm build" first.`,
      503,
    );
  }
  const html = fs.readFileSync(filePath, 'utf8');
  return c.html(html, 200);
}

export function createPageRoutes(options: PageRoutesOptions): Hono {
  const routes = new Hono();
  const resolvedDistDir = path.resolve(options.clientDistDir);
  const assetsDir = path.resolve(resolvedDistDir, 'assets');

  routes.get('/', (c) => {
    return c.redirect('/sequencer', 302);
  });

  routes.get('/pixel', (c) => {
    return serveHtmlFile(c, path.join(resolvedDistDir, 'pixel.html'));
  });

  routes.get('/sequencer', (c) => {
    return serveHtmlFile(c, path.join(resolvedDistDir, 'sequencer.html'));
  });

  routes.get('/ca.crt', (c) => {
    if (!options.caCertPath || !fs.existsSync(options.caCertPath)) {
      return c.text('CA certificate is not available', 404);
    }
    const cert = fs.readFileSync(options.caCertPath);
    return new Response(cert, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-x509-ca-cert',
        'Content-Disposition': 'attachment; filename="tarumi-oto-rootCA.crt"',
      },
    });
  });

  routes.get('/assets/*', (c) => {
    const requestPath = c.req.path;
    const relativePath = requestPath.replace(/^\/assets\/+/, '');
    if (relativePath.length === 0) {
      return c.notFound();
    }

    const resolvedFile = path.resolve(assetsDir, relativePath);
    if (!resolvedFile.startsWith(`${assetsDir}${path.sep}`)) {
      return c.text('Forbidden', 403);
    }
    if (!fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
      return c.notFound();
    }

    const ext = path.extname(resolvedFile).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const content = fs.readFileSync(resolvedFile);
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': contentType,
      },
    });
  });

  return routes;
}
