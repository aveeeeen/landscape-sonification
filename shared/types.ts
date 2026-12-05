export const PIXEL_COUNT = 16;

export interface PixelRGB {
  r: number;
  g: number;
  b: number;
}

export interface PixelHSB {
  h: number;
  s: number;
  b: number;
}

export interface SequencePayload {
  pixels: PixelRGB[];
  updatedAt: number | null;
}

export type NoteRoot =
  | 'C'
  | 'C#'
  | 'D'
  | 'D#'
  | 'E'
  | 'F'
  | 'F#'
  | 'G'
  | 'G#'
  | 'A'
  | 'A#'
  | 'B';

export type ScaleType = 'Major' | 'Minor' | 'Maj-pent' | 'Min-pent';

export interface MappedNote {
  midiNote: number | null;
  noteName: string;
  velocity: number;
  hsb: PixelHSB;
}

export interface SynthParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  stereo: number;
  index: number;
  ratio: number;
  indexAttack: number;
  indexDecay: number;
  indexSustain: number;
}

export interface EffectParams {
  reverbWet: number;
  reverbDecay: number;
}

export interface SequencerStatus {
  isReceivingSignal: boolean;
  isSequencing: boolean;
  isPlaying: boolean;
  isSyncWithStrudel: boolean;
  isSendingToStrudel: boolean;
}
