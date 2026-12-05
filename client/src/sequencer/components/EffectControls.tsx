import type { EffectParams } from '../../../../shared/types.js';

interface EffectControlsProps {
  params: EffectParams;
  onChange: (next: EffectParams) => void;
}

export function EffectControls({ params, onChange }: EffectControlsProps) {
  return (
    <section className="module-box">
      <h3 className="module-heading">Effect controls</h3>
      <div className="effect-sliders">
        <label className="effect-row">
          <span className="effect-label">reverb wet</span>
          <input
            type="range"
            min={0.0}
            max={1.0}
            step={0.01}
            value={params.reverbWet}
            onChange={(e) =>
              onChange({ ...params, reverbWet: Number(e.target.value) })
            }
            className="h-slider"
          />
          <span className="mini-val-box">{params.reverbWet.toFixed(2)}</span>
        </label>
        <label className="effect-row">
          <span className="effect-label">reverb decay</span>
          <input
            type="range"
            min={0.1}
            max={6.0}
            step={0.1}
            value={params.reverbDecay}
            onChange={(e) =>
              onChange({ ...params, reverbDecay: Number(e.target.value) })
            }
            className="h-slider"
          />
          <span className="mini-val-box">{params.reverbDecay.toFixed(1)}</span>
        </label>
      </div>
    </section>
  );
}
