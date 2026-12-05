import { PIXEL_COUNT, type PixelHSB, type PixelRGB } from './types.js';

export function rgbToHsb(rgb: PixelRGB): PixelHSB {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let hue = 0;
  if (delta !== 0) {
    if (max === r) {
      hue = ((g - b) / delta) % 6;
    } else if (max === g) {
      hue = (b - r) / delta + 2;
    } else {
      hue = (r - g) / delta + 4;
    }
    hue *= 60;
    if (hue < 0) {
      hue += 360;
    }
  }

  const saturation = max === 0 ? 0 : (delta / max) * 100;
  const brightness = max * 100;

  return {
    h: Math.round(hue) % 360,
    s: Math.round(saturation),
    b: Math.round(brightness),
  };
}

export function rgbToCss(rgb: PixelRGB): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

const DEFAULT_PALETTE: readonly PixelRGB[] = [
  { r: 162, g: 210, b: 245 },
  { r: 73, g: 91, b: 97 },
  { r: 112, g: 120, b: 124 },
  { r: 190, g: 193, b: 126 },
  { r: 214, g: 185, b: 141 },
  { r: 198, g: 191, b: 84 },
  { r: 186, g: 204, b: 152 },
  { r: 134, g: 142, b: 145 },
  { r: 218, g: 160, b: 133 },
  { r: 75, g: 93, b: 99 },
  { r: 224, g: 190, b: 92 },
  { r: 112, g: 123, b: 74 },
  { r: 184, g: 180, b: 175 },
  { r: 109, g: 113, b: 118 },
  { r: 185, g: 222, b: 244 },
  { r: 209, g: 202, b: 64 },
];

export function createDefaultPixels(): PixelRGB[] {
  return DEFAULT_PALETTE.slice(0, PIXEL_COUNT).map((pixel) => ({ ...pixel }));
}
