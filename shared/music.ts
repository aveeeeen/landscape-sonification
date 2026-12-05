import { rgbToHsb } from './color.js';
import type { MappedNote, NoteRoot, PixelRGB, ScaleType } from './types.js';

export const NOTE_ROOTS: readonly NoteRoot[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const SCALE_TYPES: readonly ScaleType[] = [
  'Major',
  'Minor',
  'Maj-pent',
  'Min-pent',
];

export const SCALE_INTERVALS: Record<ScaleType, readonly number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  'Maj-pent': [
    0, 2, 4, 7, 9,
    0, 2, 4, 7, 9,
    0, 2, 4, 7, 9,
    0, 2, 4, 7, 9,
    0, 2, 4, 7, 9,
    0, 2, 4, 7, 9
  ],
  'Min-pent': [
    0, 3, 5, 7, 10, 
    0, 3, 5, 7, 10,
    0, 3, 5, 7, 10, 
    0, 3, 5, 7, 10,
    0, 3, 5, 7, 10, 
    0, 3, 5, 7, 10
  ],
};

export const DEFAULT_REST_BRIGHTNESS_THRESHOLD = 10;

export function midiToNoteName(midi: number): string {
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_ROOTS[noteIndex]}${octave}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function pixelToMappedNote(
  pixel: PixelRGB,
  root: NoteRoot,
  scale: ScaleType,
  restThreshold: number = DEFAULT_REST_BRIGHTNESS_THRESHOLD,
): MappedNote {
  const hsb = rgbToHsb(pixel);

  if (hsb.b < restThreshold) {
    return {
      midiNote: null,
      noteName: '--',
      velocity: 0,
      hsb,
    };
  }

  const intervals = SCALE_INTERVALS[scale];
  const rootIndex = NOTE_ROOTS.indexOf(root);
  const safeRootIndex = rootIndex === -1 ? 0 : rootIndex;

  const degree = Math.floor((hsb.h / 360) * intervals.length) % intervals.length;
  const normalizedBri = (hsb.b - restThreshold) / Math.max(1, 100 - restThreshold);
  const octaveOffset = Math.min(2, Math.max(0, Math.floor(normalizedBri * 3)));

  const interval = intervals[degree] ?? 0;
  const midiNote = 48 + safeRootIndex + octaveOffset * 12 + interval;
  const velocity = Math.min(127, Math.max(40, Math.round(40 + (hsb.b / 100) * 87)));

  return {
    midiNote,
    noteName: midiToNoteName(midiNote),
    velocity,
    hsb,
  };
}

export interface StepDivision {
  readonly label: '1/16' | '1/8' | '1/4' | '1/2' | '1';
  readonly sixteenths: number;
}

export const STEP_DIVISIONS: readonly StepDivision[] = [
  { label: '1/16', sixteenths: 1 },
  { label: '1/8', sixteenths: 2 },
  { label: '1/4', sixteenths: 4 },
  { label: '1/2', sixteenths: 8 },
  { label: '1', sixteenths: 16 },
];

export function saturationToStepDivision(saturation: number): StepDivision {
  const clamped = Math.min(100, Math.max(0, saturation));
  const normalized = 1 - clamped / 100;
  const index = Math.min(
    STEP_DIVISIONS.length - 1,
    Math.floor(normalized * STEP_DIVISIONS.length),
  );
  return STEP_DIVISIONS[index]!;
}

export function pixelToStepDivision(pixel: PixelRGB): StepDivision {
  return saturationToStepDivision(rgbToHsb(pixel).s);
}
