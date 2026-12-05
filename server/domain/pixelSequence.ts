import { createDefaultPixels } from '../../shared/color.js';
import { PIXEL_COUNT, type PixelRGB } from '../../shared/types.js';

export interface PixelSequence {
  readonly pixels: readonly PixelRGB[];
  readonly updatedAt: number | null;
}

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}

function isValidChannel(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;
}

export function parsePixelArray(input: unknown): PixelRGB[] {
  if (!Array.isArray(input)) {
    throw new DomainValidationError('pixels must be an array');
  }
  if (input.length !== PIXEL_COUNT) {
    throw new DomainValidationError(`pixels must contain exactly ${PIXEL_COUNT} items`);
  }

  return input.map((item, index) => {
    if (typeof item !== 'object' || item === null) {
      throw new DomainValidationError(`pixels[${index}] must be an object`);
    }
    const candidate = item as Record<string, unknown>;
    if (
      !isValidChannel(candidate.r) ||
      !isValidChannel(candidate.g) ||
      !isValidChannel(candidate.b)
    ) {
      throw new DomainValidationError(
        `pixels[${index}] must have integer r, g, b values between 0 and 255`,
      );
    }
    return {
      r: candidate.r,
      g: candidate.g,
      b: candidate.b,
    };
  });
}

export function createInitialPixelSequence(): PixelSequence {
  return {
    pixels: createDefaultPixels(),
    updatedAt: null,
  };
}
