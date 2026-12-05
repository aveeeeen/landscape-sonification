import { clampGridScale } from './sampler.js';

export const CAMERA_SETTINGS_STORAGE_KEY = 'tarumi-oto-camera-settings:v1';

export interface PersistedCameraSettings {
  zoom: number;
  gridScale: number;
}

export const DEFAULT_CAMERA_SETTINGS: PersistedCameraSettings = {
  zoom: 1.0,
  gridScale: 1.0,
};

export function sanitizeCameraSettings(raw: unknown): PersistedCameraSettings {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const zoom =
    typeof obj.zoom === 'number' && Number.isFinite(obj.zoom)
      ? Math.min(8, Math.max(1, obj.zoom))
      : DEFAULT_CAMERA_SETTINGS.zoom;
  const gridScale =
    typeof obj.gridScale === 'number' && Number.isFinite(obj.gridScale)
      ? clampGridScale(obj.gridScale)
      : DEFAULT_CAMERA_SETTINGS.gridScale;

  return { zoom, gridScale };
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function loadCameraSettings(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): PersistedCameraSettings {
  if (storage === null) {
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
  try {
    const raw = storage.getItem(CAMERA_SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return { ...DEFAULT_CAMERA_SETTINGS };
    }
    return sanitizeCameraSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
}

export function saveCameraSettings(
  settings: PersistedCameraSettings,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): void {
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(CAMERA_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or privacy errors
  }
}
