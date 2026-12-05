import { NOTE_ROOTS, SCALE_TYPES } from '../../../../shared/music.js';
import type {
  EffectParams,
  NoteRoot,
  ScaleType,
  SynthParams,
} from '../../../../shared/types.js';

export const SETTINGS_STORAGE_KEY = 'tarumi-oto-sequencer-settings:v1';

export interface PersistedSequencerSettings {
  bpm: number;
  root: NoteRoot;
  scale: ScaleType;
  syncClockWithStrudel: boolean;
  sendNotesToStrudel: boolean;
  mapSaturationToFm: boolean;
  mapSaturationToSpeed: boolean;
  internalSynthEnabled: boolean;
  synthParams: SynthParams;
  effectParams: EffectParams;
}

export const DEFAULT_SEQUENCER_SETTINGS: PersistedSequencerSettings = {
  bpm: 120,
  root: 'F',
  scale: 'Maj-pent',
  syncClockWithStrudel: false,
  sendNotesToStrudel: false,
  mapSaturationToFm: false,
  mapSaturationToSpeed: true,
  internalSynthEnabled: true,
  synthParams: {
    attack: 0.01,
    decay: 0.01,
    sustain: 0.0,
    release: 0.01,
    stereo: 0.0,
    index: 1,
    ratio: 2.0,
    indexAttack: 0.3,
    indexDecay: 4.0,
    indexSustain: 1.0,
  },
  effectParams: {
    reverbWet: 0.21,
    reverbDecay: 1.2,
  },
};

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function sanitizeSequencerSettings(
  raw: unknown,
): PersistedSequencerSettings {
  if (!isRecord(raw)) {
    return {
      ...DEFAULT_SEQUENCER_SETTINGS,
      synthParams: { ...DEFAULT_SEQUENCER_SETTINGS.synthParams },
      effectParams: { ...DEFAULT_SEQUENCER_SETTINGS.effectParams },
    };
  }

  const def = DEFAULT_SEQUENCER_SETTINGS;
  const rawSynth = isRecord(raw.synthParams) ? raw.synthParams : {};
  const rawEffect = isRecord(raw.effectParams) ? raw.effectParams : {};

  const rootCandidate = raw.root;
  const root: NoteRoot =
    typeof rootCandidate === 'string' &&
    NOTE_ROOTS.includes(rootCandidate as NoteRoot)
      ? (rootCandidate as NoteRoot)
      : def.root;

  const scaleCandidate = raw.scale;
  const scale: ScaleType =
    typeof scaleCandidate === 'string' &&
    SCALE_TYPES.includes(scaleCandidate as ScaleType)
      ? (scaleCandidate as ScaleType)
      : def.scale;

  const clampedRatio = clampNumber(
    rawSynth.ratio,
    0.5,
    12.0,
    def.synthParams.ratio,
  );
  const snappedRatio = Math.min(
    12.0,
    Math.max(0.5, Math.round(clampedRatio * 2) / 2),
  );

  return {
    bpm: Math.round(clampNumber(raw.bpm, 20, 300, def.bpm)),
    root,
    scale,
    syncClockWithStrudel: asBoolean(
      raw.syncClockWithStrudel,
      def.syncClockWithStrudel,
    ),
    sendNotesToStrudel: asBoolean(
      raw.sendNotesToStrudel,
      def.sendNotesToStrudel,
    ),
    mapSaturationToFm: asBoolean(raw.mapSaturationToFm, def.mapSaturationToFm),
    mapSaturationToSpeed: asBoolean(
      raw.mapSaturationToSpeed,
      def.mapSaturationToSpeed,
    ),
    internalSynthEnabled: asBoolean(
      raw.internalSynthEnabled,
      def.internalSynthEnabled,
    ),
    synthParams: {
      attack: clampNumber(rawSynth.attack, 0.005, 2.0, def.synthParams.attack),
      decay: clampNumber(rawSynth.decay, 0.005, 2.0, def.synthParams.decay),
      sustain: clampNumber(rawSynth.sustain, 0.0, 1.0, def.synthParams.sustain),
      release: clampNumber(
        rawSynth.release,
        0.005,
        3.0,
        def.synthParams.release,
      ),
      stereo: clampNumber(rawSynth.stereo, 0.0, 1.0, def.synthParams.stereo),
      index: Math.round(
        clampNumber(rawSynth.index, 1, 128, def.synthParams.index),
      ),
      ratio: snappedRatio,
      indexAttack: clampNumber(
        rawSynth.indexAttack,
        0.005,
        2.0,
        def.synthParams.indexAttack,
      ),
      indexDecay: clampNumber(
        rawSynth.indexDecay,
        0.01,
        5.0,
        def.synthParams.indexDecay,
      ),
      indexSustain: clampNumber(
        rawSynth.indexSustain,
        0.0,
        1.0,
        def.synthParams.indexSustain,
      ),
    },
    effectParams: {
      reverbWet: clampNumber(
        rawEffect.reverbWet,
        0.0,
        1.0,
        def.effectParams.reverbWet,
      ),
      reverbDecay: clampNumber(
        rawEffect.reverbDecay,
        0.1,
        6.0,
        def.effectParams.reverbDecay,
      ),
    },
  };
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access restriction errors
  }
  return null;
}

export function loadSequencerSettings(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): PersistedSequencerSettings {
  if (storage === null) {
    return sanitizeSequencerSettings(null);
  }
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return sanitizeSequencerSettings(null);
    }
    return sanitizeSequencerSettings(JSON.parse(raw));
  } catch {
    return sanitizeSequencerSettings(null);
  }
}

export function saveSequencerSettings(
  settings: PersistedSequencerSettings,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): void {
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}
