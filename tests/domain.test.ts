import { describe, expect, it } from 'vitest';
import { createDefaultPixels } from '../shared/color.js';
import type { PixelRGB } from '../shared/types.js';
import type { PixelRepository } from '../server/domain/pixelRepository.js';
import {
  DomainValidationError,
  createInitialPixelSequence,
  parsePixelArray,
  type PixelSequence,
} from '../server/domain/pixelSequence.js';
import { PixelService } from '../server/domain/pixelService.js';

describe('parsePixelArray', () => {
  it('accepts exactly 16 valid integer RGB objects', () => {
    const input = createDefaultPixels();
    const parsed = parsePixelArray(input);
    expect(parsed).toEqual(input);
    expect(parsed).not.toBe(input);
  });

  it('rejects non-arrays and wrong lengths', () => {
    expect(() => parsePixelArray('not-an-array')).toThrow(DomainValidationError);
    expect(() => parsePixelArray(createDefaultPixels().slice(0, 15))).toThrow(
      DomainValidationError,
    );
    expect(() =>
      parsePixelArray([...createDefaultPixels(), { r: 0, g: 0, b: 0 }]),
    ).toThrow(DomainValidationError);
  });

  it('rejects out-of-range or non-integer RGB channels', () => {
    const outOfRange = createDefaultPixels();
    outOfRange[3] = { r: 256, g: 0, b: 0 };
    expect(() => parsePixelArray(outOfRange)).toThrow(DomainValidationError);

    const floatChannel = createDefaultPixels();
    floatChannel[0] = { r: 12.5, g: 0, b: 0 };
    expect(() => parsePixelArray(floatChannel)).toThrow(DomainValidationError);
  });
});

describe('PixelService', () => {
  it('validates pixels and persists with injected clock', () => {
    let stored: PixelSequence = createInitialPixelSequence();
    const mockRepo: PixelRepository = {
      getCurrent: () => stored,
      save: (pixels: readonly PixelRGB[], updatedAt: number) => {
        stored = { pixels: [...pixels], updatedAt };
        return stored;
      },
    };

    const service = new PixelService(mockRepo, () => 1765000000123);
    const nextPixels = createDefaultPixels();
    nextPixels[0] = { r: 1, g: 2, b: 3 };

    const saved = service.updatePixels(nextPixels);
    expect(saved.updatedAt).toBe(1765000000123);
    expect(saved.pixels[0]).toEqual({ r: 1, g: 2, b: 3 });
    expect(service.getSequence()).toEqual(saved);
  });
});
