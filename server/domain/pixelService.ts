import type { PixelRepository } from './pixelRepository.js';
import { parsePixelArray, type PixelSequence } from './pixelSequence.js';

export class PixelService {
  constructor(
    private readonly repository: PixelRepository,
    private readonly now: () => number = () => Date.now(),
  ) {}

  updatePixels(rawPixels: unknown): PixelSequence {
    const validated = parsePixelArray(rawPixels);
    return this.repository.save(validated, this.now());
  }

  getSequence(): PixelSequence {
    return this.repository.getCurrent();
  }
}
