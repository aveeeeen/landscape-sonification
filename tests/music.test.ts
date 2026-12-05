import { describe, expect, it } from 'vitest';
import {
  NOTE_ROOTS,
  SCALE_INTERVALS,
  SCALE_TYPES,
  STEP_DIVISIONS,
  midiToFrequency,
  midiToNoteName,
  pixelToMappedNote,
  pixelToStepDivision,
  saturationToStepDivision,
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
          expect(mapped.midiNote).toBeGreaterThanOrEqual(48);
          expect(allowedPitchClasses.has(mapped.midiNote! % 12)).toBe(true);
          expect(mapped.velocity).toBeGreaterThanOrEqual(40);
          expect(mapped.velocity).toBeLessThanOrEqual(127);
        }
      }
    }
  });

  it('uses octave 3 (e.g. F3 = MIDI 53) as the minimum octave', () => {
    const mapped = pixelToMappedNote({ r: 38, g: 0, b: 0 }, 'F', 'Maj-pent');
    expect(mapped.midiNote).toBe(53);
    expect(mapped.noteName).toBe('F3');
  });
});

describe('pixelToStepDivision & saturationToStepDivision', () => {
  it('maps each individual pixel saturation to its step division', () => {
    expect(pixelToStepDivision({ r: 255, g: 0, b: 0 })).toEqual({
      label: '1/16',
      sixteenths: 1,
    });
    expect(pixelToStepDivision({ r: 200, g: 100, b: 100 })).toEqual({
      label: '1/4',
      sixteenths: 4,
    });
    expect(pixelToStepDivision({ r: 200, g: 200, b: 200 })).toEqual({
      label: '1',
      sixteenths: 16,
    });
  });

  it('maps high saturation to 1/16 and lower saturation progressively slower down to 1 across 5 divisions', () => {
    expect(STEP_DIVISIONS.map((d) => d.label)).toEqual([
      '1/16',
      '1/8',
      '1/4',
      '1/2',
      '1',
    ]);
    expect(saturationToStepDivision(100)).toEqual({ label: '1/16', sixteenths: 1 });
    expect(saturationToStepDivision(85)).toEqual({ label: '1/16', sixteenths: 1 });
    expect(saturationToStepDivision(70)).toEqual({ label: '1/8', sixteenths: 2 });
    expect(saturationToStepDivision(50)).toEqual({ label: '1/4', sixteenths: 4 });
    expect(saturationToStepDivision(30)).toEqual({ label: '1/2', sixteenths: 8 });
    expect(saturationToStepDivision(10)).toEqual({ label: '1', sixteenths: 16 });
    expect(saturationToStepDivision(0)).toEqual({ label: '1', sixteenths: 16 });

    expect(saturationToStepDivision(150)).toEqual(STEP_DIVISIONS[0]);
    expect(saturationToStepDivision(-10)).toEqual(
      STEP_DIVISIONS[STEP_DIVISIONS.length - 1],
    );
  });
});
