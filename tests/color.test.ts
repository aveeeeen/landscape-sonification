import { describe, expect, it } from 'vitest';
import { createDefaultPixels, rgbToCss, rgbToHsb } from '../shared/color.js';
import { PIXEL_COUNT } from '../shared/types.js';

describe('rgbToHsb', () => {
  it('converts primary colors accurately', () => {
    expect(rgbToHsb({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, b: 100 });
    expect(rgbToHsb({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 100, b: 100 });
    expect(rgbToHsb({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, b: 100 });
  });

  it('converts black, white, and gray', () => {
    expect(rgbToHsb({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, b: 0 });
    expect(rgbToHsb({ r: 255, g: 255, b: 255 })).toEqual({ h: 0, s: 0, b: 100 });
    expect(rgbToHsb({ r: 128, g: 128, b: 128 })).toEqual({ h: 0, s: 0, b: 50 });
  });

  it('converts a slate blue pixel matching Frame1 example', () => {
    const hsb = rgbToHsb({ r: 73, g: 91, b: 97 });
    expect(hsb.h).toBe(195);
    expect(hsb.s).toBe(25);
    expect(hsb.b).toBe(38);
  });
});

describe('createDefaultPixels & rgbToCss', () => {
  it('creates 16 valid RGB pixels', () => {
    const pixels = createDefaultPixels();
    expect(pixels).toHaveLength(PIXEL_COUNT);
    for (const pixel of pixels) {
      expect(pixel.r).toBeGreaterThanOrEqual(0);
      expect(pixel.r).toBeLessThanOrEqual(255);
      expect(pixel.g).toBeGreaterThanOrEqual(0);
      expect(pixel.g).toBeLessThanOrEqual(255);
      expect(pixel.b).toBeGreaterThanOrEqual(0);
      expect(pixel.b).toBeLessThanOrEqual(255);
    }
  });

  it('formats rgb CSS strings', () => {
    expect(rgbToCss({ r: 10, g: 20, b: 30 })).toBe('rgb(10, 20, 30)');
  });
});
