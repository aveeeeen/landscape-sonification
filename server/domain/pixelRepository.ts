import type { PixelRGB } from '../../shared/types.js';
import type { PixelSequence } from './pixelSequence.js';

export interface PixelRepository {
  getCurrent(): PixelSequence;
  save(pixels: readonly PixelRGB[], updatedAt: number): PixelSequence;
}
