import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDefaultPixels } from '../shared/color.js';
import { createApp } from '../server/api/createApp.js';
import { PixelService } from '../server/domain/pixelService.js';
import { InMemoryPixelRepository } from '../server/repository/inMemoryPixelRepository.js';

describe('Host Server HTTP API & Routes', () => {
  let tempDir = '';
  let caCertPath = '';

  beforeAll(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tarumi-oto-test-'));
    fs.mkdirSync(path.join(tempDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'pixel.html'), '<html><body>pixel</body></html>');
    fs.writeFileSync(
      path.join(tempDir, 'sequencer.html'),
      '<html><body>sequencer</body></html>',
    );
    fs.writeFileSync(path.join(tempDir, 'assets', 'app.js'), 'console.log("ok");');
    caCertPath = path.join(tempDir, 'rootCA.crt');
    fs.writeFileSync(caCertPath, 'DUMMY-CA-CERT');
  });

  afterAll(() => {
    if (tempDir !== '') {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  function buildTestApp() {
    const repository = new InMemoryPixelRepository();
    const pixelService = new PixelService(repository, () => 999999);
    return createApp({
      pixelService,
      clientDistDir: tempDir,
      caCertPath,
    });
  }

  it('GET /sequence returns initial 16 pixels and null updatedAt', async () => {
    const app = buildTestApp();
    const res = await app.request('/sequence');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { pixels: unknown[]; updatedAt: number | null };
    expect(body.pixels).toHaveLength(16);
    expect(body.updatedAt).toBeNull();
  });

  it('POST /pixel validates, stores, and reflects in GET /sequence', async () => {
    const app = buildTestApp();
    const payload = createDefaultPixels();
    payload[5] = { r: 12, g: 34, b: 56 };

    const postRes = await app.request('/pixel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pixels: payload }),
    });
    expect(postRes.status).toBe(200);
    const postJson = (await postRes.json()) as {
      pixels: { r: number; g: number; b: number }[];
      updatedAt: number;
    };
    expect(postJson.updatedAt).toBe(999999);
    expect(postJson.pixels[5]).toEqual({ r: 12, g: 34, b: 56 });

    const seqRes = await app.request('/sequence');
    expect(seqRes.status).toBe(200);
    const seqJson = (await seqRes.json()) as typeof postJson;
    expect(seqJson).toEqual(postJson);
  });

  it('POST /pixel returns 400 for malformed JSON or invalid pixel arrays', async () => {
    const app = buildTestApp();

    const badJsonRes = await app.request('/pixel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    expect(badJsonRes.status).toBe(400);

    const wrongLengthRes = await app.request('/pixel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pixels: [{ r: 0, g: 0, b: 0 }] }),
    });
    expect(wrongLengthRes.status).toBe(400);
  });

  it('GET /pixel, /sequencer, /ca.crt, and /assets/* serve expected responses', async () => {
    const app = buildTestApp();

    const pixelHtml = await app.request('/pixel');
    expect(pixelHtml.status).toBe(200);
    expect(await pixelHtml.text()).toContain('pixel');

    const seqHtml = await app.request('/sequencer');
    expect(seqHtml.status).toBe(200);
    expect(await seqHtml.text()).toContain('sequencer');

    const caRes = await app.request('/ca.crt');
    expect(caRes.status).toBe(200);
    expect(await caRes.text()).toBe('DUMMY-CA-CERT');

    const assetRes = await app.request('/assets/app.js');
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('content-type')).toContain('javascript');

    const traversalRes = await app.request('/assets/%2e%2e/rootCA.crt');
    expect(traversalRes.status).not.toBe(200);
  });
});
