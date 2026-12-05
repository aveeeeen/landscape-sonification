import type { PixelRGB } from '../../../shared/types.js';

const CANVAS_SIZE = 160;
const GRID_SIZE = 4;
const BASE_SAMPLE_RADIUS = 4;
export const MIN_GRID_SCALE = 0.2;
export const MAX_GRID_SCALE = 1.0;

export interface SampleOptions {
  digitalZoom?: number;
  gridScale?: number;
}

export interface CropRect {
  sx: number;
  sy: number;
  cropW: number;
  cropH: number;
}

export interface SamplePoint {
  u: number;
  v: number;
}

export function clampGridScale(gridScale: number): number {
  if (!Number.isFinite(gridScale)) {
    return MAX_GRID_SCALE;
  }
  return Math.min(MAX_GRID_SCALE, Math.max(MIN_GRID_SCALE, gridScale));
}

export function computeCoverCrop(
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  digitalZoom = 1,
): CropRect {
  let baseSx = 0;
  let baseSy = 0;
  let baseW = vw;
  let baseH = vh;

  if (cw > 0 && ch > 0) {
    const videoAspect = vw / vh;
    const displayAspect = cw / ch;
    if (videoAspect > displayAspect) {
      baseH = vh;
      baseW = vh * displayAspect;
      baseSx = (vw - baseW) / 2;
      baseSy = 0;
    } else {
      baseW = vw;
      baseH = vw / displayAspect;
      baseSx = 0;
      baseSy = (vh - baseH) / 2;
    }
  } else {
    const cropSize = Math.min(vw, vh);
    baseW = cropSize;
    baseH = cropSize;
    baseSx = (vw - cropSize) / 2;
    baseSy = (vh - cropSize) / 2;
  }

  const safeZoom = Number.isFinite(digitalZoom) ? Math.max(1, digitalZoom) : 1;
  const cropW = baseW / safeZoom;
  const cropH = baseH / safeZoom;
  const sx = baseSx + (baseW - cropW) / 2;
  const sy = baseSy + (baseH - cropH) / 2;

  return { sx, sy, cropW, cropH };
}

export function computeGridSamplePoints(gridScale = 1): SamplePoint[] {
  const clampedScale = clampGridScale(gridScale);
  const points: SamplePoint[] = [];

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const u = 0.5 + ((col + 0.5) / GRID_SIZE - 0.5) * clampedScale;
      const v = 0.5 + ((row + 0.5) / GRID_SIZE - 0.5) * clampedScale;
      points.push({ u, v });
    }
  }

  return points;
}

export function sample16Pixels(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  options: SampleOptions = {},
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

  const digitalZoom = options.digitalZoom ?? 1;
  const gridScale = clampGridScale(options.gridScale ?? 1);
  const { sx, sy, cropW, cropH } = computeCoverCrop(
    vw,
    vh,
    video.clientWidth,
    video.clientHeight,
    digitalZoom,
  );

  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  const imageData = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;

  const samplePoints = computeGridSamplePoints(gridScale);
  const radius = Math.max(1, Math.round(BASE_SAMPLE_RADIUS * gridScale));

  return samplePoints.map(({ u, v }) => {
    const centerX = Math.floor(u * CANVAS_SIZE);
    const centerY = Math.floor(v * CANVAS_SIZE);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let dy = -radius; dy < radius; dy += 1) {
      for (let dx = -radius; dx < radius; dx += 1) {
        const x = Math.min(CANVAS_SIZE - 1, Math.max(0, centerX + dx));
        const y = Math.min(CANVAS_SIZE - 1, Math.max(0, centerY + dy));
        const offset = (y * CANVAS_SIZE + x) * 4;

        sumR += imageData[offset] ?? 0;
        sumG += imageData[offset + 1] ?? 0;
        sumB += imageData[offset + 2] ?? 0;
        count += 1;
      }
    }

    return {
      r: Math.round(sumR / count),
      g: Math.round(sumG / count),
      b: Math.round(sumB / count),
    };
  });
}
