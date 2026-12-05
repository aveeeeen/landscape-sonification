import type { PixelRGB } from '../../shared/types.js';
import type { PixelRepository } from '../domain/pixelRepository.js';
import {
  createInitialPixelSequence,
  type PixelSequence,
} from '../domain/pixelSequence.js';

function clonePixels(pixels: readonly PixelRGB[]): PixelRGB[] {
  return pixels.map((pixel) => ({ r: pixel.r, g: pixel.g, b: pixel.b }));
}

export class InMemoryPixelRepository implements PixelRepository {
  private current: PixelSequence;

  constructor(initial: PixelSequence = createInitialPixelSequence()) {
    this.current = {
      pixels: clonePixels(initial.pixels),
      updatedAt: initial.updatedAt,
    };
  }

  getCurrent(): PixelSequence {
    return {
      pixels: clonePixels(this.current.pixels),
      updatedAt: this.current.updatedAt,
    };
  }

  save(pixels: readonly PixelRGB[], updatedAt: number): PixelSequence {
    this.current = {
      pixels: clonePixels(pixels),
      updatedAt,
    };
    return this.getCurrent();
  }
}
