import { rgbToCss } from '../../../../shared/color.js';
import type { MappedNote, PixelRGB } from '../../../../shared/types.js';

interface CurrentPixelPanelProps {
  pixel: PixelRGB;
  mapped: MappedNote;
}

export function CurrentPixelPanel({ pixel, mapped }: CurrentPixelPanelProps) {
  return (
    <section className="current-pixel-panel">
      <h2 className="section-heading">Current Pixel</h2>

      <div className="current-swatch-row">
        <span className="sub-label">pixel</span>
        <div
          className="color-swatch"
          style={{ backgroundColor: rgbToCss(pixel) }}
          title={`RGB(${pixel.r}, ${pixel.g}, ${pixel.b})`}
        />
      </div>

      <div className="hsb-grid">
        <div className="hsb-cell">
          <span className="hsb-label">hue</span>
          <div className="value-box">{mapped.hsb.h}</div>
        </div>
        <div className="hsb-cell">
          <span className="hsb-label">sat</span>
          <div className="value-box">{mapped.hsb.s}</div>
        </div>
        <div className="hsb-cell">
          <span className="hsb-label">bri</span>
          <div className="value-box">{mapped.hsb.b}</div>
        </div>
      </div>

      <div className="playing-note-row">
        <span className="sub-label">playing</span>
        <span className="note-display">{mapped.noteName}</span>
      </div>
    </section>
  );
}
