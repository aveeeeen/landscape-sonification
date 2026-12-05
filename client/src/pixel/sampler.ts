import type { PixelRGB } from '../../../shared/types.js';

const CANVAS_SIZE = 160;
const GRID_SIZE = 4;
const CELL_SIZE = CANVAS_SIZE / GRID_SIZE;
const SAMPLE_BOX_RADIUS = 4;

export function sample16Pixels(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): PixelRGB[] | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) {
    return null;
  }

  if (canvas.width !== CANVAS_SIZE || canvas.height !== CANVAS_SIZE) {
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx === null) {
    return null;
  }

  const cw = video.clientWidth;
  const ch = video.clientHeight;
  let sx = 0;
  let sy = 0;
  let cropW = vw;
  let cropH = vh;

  if (cw > 0 && ch > 0) {
    const videoAspect = vw / vh;
    const displayAspect = cw / ch;
    if (videoAspect > displayAspect) {
      cropH = vh;
      cropW = vh * displayAspect;
      sx = (vw - cropW) / 2;
      sy = 0;
    } else {
      cropW = vw;
      cropH = vw / displayAspect;
      sx = 0;
      sy = (vh - cropH) / 2;
    }
  } else {
    const cropSize = Math.min(vw, vh);
    cropW = cropSize;
    cropH = cropSize;
    sx = (vw - cropSize) / 2;
    sy = (vh - cropSize) / 2;
  }

  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  const imageData = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;

  const pixels: PixelRGB[] = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const centerX = Math.floor((col + 0.5) * CELL_SIZE);
      const centerY = Math.floor((row + 0.5) * CELL_SIZE);

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let dy = -SAMPLE_BOX_RADIUS; dy < SAMPLE_BOX_RADIUS; dy += 1) {
        for (let dx = -SAMPLE_BOX_RADIUS; dx < SAMPLE_BOX_RADIUS; dx += 1) {
          const x = Math.min(CANVAS_SIZE - 1, Math.max(0, centerX + dx));
          const y = Math.min(CANVAS_SIZE - 1, Math.max(0, centerY + dy));
          const offset = (y * CANVAS_SIZE + x) * 4;

          sumR += imageData[offset] ?? 0;
          sumG += imageData[offset + 1] ?? 0;
          sumB += imageData[offset + 2] ?? 0;
          count += 1;
        }
      }

      pixels.push({
        r: Math.round(sumR / count),
        g: Math.round(sumG / count),
        b: Math.round(sumB / count),
      });
    }
  }

  return pixels;
}
