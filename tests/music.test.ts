import { describe, expect, it } from 'vitest';
import {
  NOTE_ROOTS,
  SCALE_INTERVALS,
  SCALE_TYPES,
  midiToFrequency,
  midiToNoteName,
  pixelToMappedNote,
} from '../shared/music.js';

describe('midiToNoteName & midiToFrequency', () => {
  it('formats standard MIDI note names', () => {
    expect(midiToNoteName(36)).toBe('C2');
    expect(midiToNoteName(41)).toBe('F2');
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(69)).toBe('A4');
  });

  it('computes A4 as 440Hz', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 5);
  });
});

describe('pixelToMappedNote', () => {
  it('treats dark pixels below brightness threshold as rests', () => {
    const mapped = pixelToMappedNote({ r: 10, g: 12, b: 15 }, 'F', 'Maj-pent');
    expect(mapped.midiNote).toBeNull();
    expect(mapped.noteName).toBe('--');
    expect(mapped.velocity).toBe(0);
  });

  it('quantizes notes strictly within the selected root and scale', () => {
    const samples = [
      { r: 240, g: 30, b: 30 },
      { r: 220, g: 200, b: 40 },
      { r: 40, g: 210, b: 80 },
      { r: 50, g: 120, b: 230 },
      { r: 190, g: 80, b: 220 },
    ];

    for (const root of NOTE_ROOTS) {
      const rootIndex = NOTE_ROOTS.indexOf(root);
      for (const scale of SCALE_TYPES) {
        const allowedPitchClasses = new Set(
          SCALE_INTERVALS[scale].map((interval) => (rootIndex + interval) % 12),
        );
        for (const pixel of samples) {
          const mapped = pixelToMappedNote(pixel, root, scale);
          expect(mapped.midiNote).not.toBeNull();
          expect(allowedPitchClasses.has(mapped.midiNote! % 12)).toBe(true);
          expect(mapped.velocity).toBeGreaterThanOrEqual(40);
          expect(mapped.velocity).toBeLessThanOrEqual(127);
        }
      }
    }
  });
});
