import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEQUENCER_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSequencerSettings,
  sanitizeSequencerSettings,
  saveSequencerSettings,
  type PersistedSequencerSettings,
} from '../client/src/sequencer/storage/settingsStorage.js';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('settingsStorage', () => {
  it('returns default settings when storage is empty or corrupted', () => {
    const emptyStorage = createMemoryStorage();
    expect(loadSequencerSettings(emptyStorage)).toEqual(
      DEFAULT_SEQUENCER_SETTINGS,
    );

    const corruptStorage = createMemoryStorage();
    corruptStorage.setItem(SETTINGS_STORAGE_KEY, '{not-valid-json');
    expect(loadSequencerSettings(corruptStorage)).toEqual(
      DEFAULT_SEQUENCER_SETTINGS,
    );
  });

  it('round-trips valid settings through localStorage interface', () => {
    const storage = createMemoryStorage();
    const custom: PersistedSequencerSettings = {
      bpm: 138,
      root: 'A',
      scale: 'Minor',
      syncClockWithStrudel: true,
      sendNotesToStrudel: true,
      mapSaturationToFm: true,
      mapSaturationToSpeed: false,
      internalSynthEnabled: false,
      synthParams: {
        attack: 0.25,
        decay: 0.4,
        sustain: 0.65,
        release: 0.9,
        stereo: 0.72,
        index: 64,
        ratio: 3.5,
        indexAttack: 0.15,
        indexDecay: 1.8,
        indexSustain: 0.45,
      },
      effectParams: {
        reverbWet: 0.52,
        reverbDecay: 3.4,
      },
    };

    saveSequencerSettings(custom, storage);
    expect(loadSequencerSettings(storage)).toEqual(custom);
  });

  it('clamps out-of-range values and falls back on invalid enums', () => {
    const sanitized = sanitizeSequencerSettings({
      bpm: 999,
      root: 'H',
      scale: 'Dorian',
      mapSaturationToFm: 'yes',
      synthParams: {
        index: 500.4,
        ratio: 2.3,
        stereo: -1,
      },
      effectParams: {
        reverbWet: 2.5,
      },
    });

    expect(sanitized.bpm).toBe(300);
    expect(sanitized.root).toBe(DEFAULT_SEQUENCER_SETTINGS.root);
    expect(sanitized.scale).toBe(DEFAULT_SEQUENCER_SETTINGS.scale);
    expect(sanitized.mapSaturationToFm).toBe(
      DEFAULT_SEQUENCER_SETTINGS.mapSaturationToFm,
    );
    expect(sanitized.synthParams.index).toBe(128);
    expect(sanitized.synthParams.ratio).toBe(2.5);
    expect(sanitized.synthParams.stereo).toBe(0);
    expect(sanitized.effectParams.reverbWet).toBe(1);
  });
});
