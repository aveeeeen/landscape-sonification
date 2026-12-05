import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function multiPageRewritePlugin(): Plugin {
  return {
    name: 'tarumi-oto-mpa-rewrite',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.method === 'GET') {
          if (req.url === '/' || req.url === '/sequencer') {
            req.url = '/sequencer.html';
          } else if (req.url === '/pixel') {
            req.url = '/pixel.html';
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, 'client'),
  base: '/',
  plugins: [react(), multiPageRewritePlugin()],
  build: {
    outDir: path.resolve(__dirname, 'dist/client'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        pixel: path.resolve(__dirname, 'client/pixel.html'),
        sequencer: path.resolve(__dirname, 'client/sequencer.html'),
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/pixel': {
        target: 'http://localhost:3000',
        bypass(req) {
          if (req.method === 'GET') {
            return '/pixel.html';
          }
          return undefined;
        },
      },
      '/sequence': 'http://localhost:3000',
      '/ca.crt': 'http://localhost:3000',
    },
  },
});
