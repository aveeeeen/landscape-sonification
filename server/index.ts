import fs from 'node:fs';
import { createServer as createHttpsServer } from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { ensureCerts } from '../scripts/ensure-certs.js';
import { createApp } from './api/createApp.js';
import { PixelService } from './domain/pixelService.js';
import { InMemoryPixelRepository } from './repository/inMemoryPixelRepository.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const clientDistDir = path.join(rootDir, 'dist', 'client');

const httpPort = Number(process.env.PORT ?? 3000);
const httpsPort = Number(process.env.HTTPS_PORT ?? 3443);

const certInfo = ensureCerts(path.join(rootDir, 'certs'));

const pixelRepository = new InMemoryPixelRepository();
const pixelService = new PixelService(pixelRepository);
const app = createApp({
  pixelService,
  clientDistDir,
  caCertPath: certInfo.caCertPath,
});

serve(
  {
    fetch: app.fetch,
    port: httpPort,
    hostname: '0.0.0.0',
  },
  () => {
    console.log('');
    console.log('Tarumi OTO Railway Host Server started');
    console.log(`  PC Sequencer (HTTP)   : http://localhost:${httpPort}/sequencer`);
    for (const ip of certInfo.ips) {
      if (ip !== '127.0.0.1') {
        console.log(`  Android CA Download   : http://${ip}:${httpPort}/ca.crt`);
      }
    }
    console.log(
      `  USB Fallback (adb)    : adb reverse tcp:${httpPort} tcp:${httpPort} -> http://localhost:${httpPort}/pixel`,
    );
  },
);

serve(
  {
    fetch: app.fetch,
    port: httpsPort,
    hostname: '0.0.0.0',
    createServer: createHttpsServer,
    serverOptions: {
      key: fs.readFileSync(certInfo.serverKeyPath),
      cert: fs.readFileSync(certInfo.serverCertPath),
    },
  },
  () => {
    for (const ip of certInfo.ips) {
      if (ip !== '127.0.0.1') {
        console.log(`  Android Camera (HTTPS): https://${ip}:${httpsPort}/pixel`);
      }
    }
    console.log(`  Local HTTPS           : https://localhost:${httpsPort}/pixel`);
    console.log('');
  },
);
