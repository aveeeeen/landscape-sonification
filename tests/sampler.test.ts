import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMERA_SETTINGS,
  loadCameraSettings,
  sanitizeCameraSettings,
  saveCameraSettings,
} from '../client/src/pixel/cameraSettings.js';
import {
  MAX_GRID_SCALE,
  MIN_GRID_SCALE,
  computeCoverCrop,
  computeGridSamplePoints,
} from '../client/src/pixel/sampler.js';

describe('computeCoverCrop', () => {
  it('crops horizontally when landscape video is displayed in portrait viewport', () => {
    const crop = computeCoverCrop(1280, 720, 400, 800, 1);
    expect(crop.cropH).toBe(720);
    expect(crop.cropW).toBeCloseTo(360, 5);
    expect(crop.sx).toBeCloseTo((1280 - 360) / 2, 5);
    expect(crop.sy).toBe(0);
  });

  it('crops vertically when portrait video is displayed in landscape viewport', () => {
    const crop = computeCoverCrop(720, 1280, 800, 400, 1);
    expect(crop.cropW).toBe(720);
    expect(crop.cropH).toBeCloseTo(360, 5);
    expect(crop.sx).toBe(0);
    expect(crop.sy).toBeCloseTo((1280 - 360) / 2, 5);
  });

  it('falls back to centered square when display dimensions are zero', () => {
    const crop = computeCoverCrop(1280, 720, 0, 0, 1);
    expect(crop).toEqual({ sx: 280, sy: 0, cropW: 720, cropH: 720 });
  });

  it('applies centered digital zoom on top of cover crop', () => {
    const crop = computeCoverCrop(1280, 720, 400, 800, 2);
    expect(crop.cropW).toBeCloseTo(180, 5);
    expect(crop.cropH).toBeCloseTo(360, 5);
    expect(crop.sx).toBeCloseTo(550, 5);
    expect(crop.sy).toBeCloseTo(180, 5);
  });
});

describe('computeGridSamplePoints', () => {
  it('computes standard 4x4 grid centers at full scale (1.0)', () => {
    const points = computeGridSamplePoints(1.0);
    expect(points).toHaveLength(16);
    expect(points[0]).toEqual({ u: 0.125, v: 0.125 });
    expect(points[5]).toEqual({ u: 0.375, v: 0.375 });
    expect(points[15]).toEqual({ u: 0.875, v: 0.875 });
  });

  it('shrinks sample points around center at 0.5 scale', () => {
    const points = computeGridSamplePoints(0.5);
    expect(points[0]).toEqual({ u: 0.3125, v: 0.3125 });
    expect(points[15]).toEqual({ u: 0.6875, v: 0.6875 });
  });

  it('clamps gridScale between MIN_GRID_SCALE and MAX_GRID_SCALE', () => {
    expect(computeGridSamplePoints(0.05)).toEqual(
      computeGridSamplePoints(MIN_GRID_SCALE),
    );
    expect(computeGridSamplePoints(2.5)).toEqual(
      computeGridSamplePoints(MAX_GRID_SCALE),
    );
  });
});

describe('cameraSettings persistence', () => {
  it('sanitizes out-of-range zoom and gridScale values', () => {
    expect(sanitizeCameraSettings(null)).toEqual(DEFAULT_CAMERA_SETTINGS);
    expect(sanitizeCameraSettings({ zoom: 12, gridScale: 0.01 })).toEqual({
      zoom: 8,
      gridScale: MIN_GRID_SCALE,
    });
    expect(sanitizeCameraSettings({ zoom: 0.5, gridScale: 3 })).toEqual({
      zoom: 1,
      gridScale: MAX_GRID_SCALE,
    });
  });

  it('saves and loads camera settings via Storage interface', () => {
    const map = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    saveCameraSettings({ zoom: 2.5, gridScale: 0.6 }, storage);
    expect(loadCameraSettings(storage)).toEqual({ zoom: 2.5, gridScale: 0.6 });
  });
});
