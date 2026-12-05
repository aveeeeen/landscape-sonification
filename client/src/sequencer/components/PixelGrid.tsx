import { rgbToCss } from '../../../../shared/color.js';
import type { PixelRGB } from '../../../../shared/types.js';

interface PixelGridProps {
  pixels: PixelRGB[];
  currentStep: number;
  isPlaying: boolean;
}

export function PixelGrid({ pixels, currentStep, isPlaying }: PixelGridProps) {
  return (
    <section className="pixel-grid" aria-label="16-Step Pixel Sequencer Grid">
      {pixels.map((pixel, index) => {
        const isCurrent = index === currentStep;
        return (
          <div
            key={index}
            className="pixel-tile"
            style={{ backgroundColor: rgbToCss(pixel) }}
            data-step={index}
          >
            {isCurrent && (
              <span
                className={`step-ring${isPlaying ? ' playing' : ''}`}
                aria-label={`Step ${index + 1}`}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}
