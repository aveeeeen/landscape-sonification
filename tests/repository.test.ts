import { describe, expect, it } from 'vitest';
import { createDefaultPixels } from '../shared/color.js';
import { InMemoryPixelRepository } from '../server/repository/inMemoryPixelRepository.js';

describe('InMemoryPixelRepository', () => {
  it('starts with 16 default pixels and null updatedAt', () => {
    const repo = new InMemoryPixelRepository();
    const current = repo.getCurrent();
    expect(current.pixels).toHaveLength(16);
    expect(current.updatedAt).toBeNull();
  });

  it('stores and defensively clones pixels', () => {
    const repo = new InMemoryPixelRepository();
    const pixels = createDefaultPixels();
    pixels[0] = { r: 10, g: 20, b: 30 };

    const saved = repo.save(pixels, 12345);
    pixels[0]!.r = 255;

    expect(saved.pixels[0]).toEqual({ r: 10, g: 20, b: 30 });
    expect(repo.getCurrent().pixels[0]).toEqual({ r: 10, g: 20, b: 30 });
    expect(repo.getCurrent().updatedAt).toBe(12345);
  });
});
