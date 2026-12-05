import type { SynthParams } from '../../../../shared/types.js';

interface SynthControlsProps {
  params: SynthParams;
  onChange: (next: SynthParams) => void;
}

interface VerticalParam {
  key: 'attack' | 'decay' | 'sustain' | 'release';
  label: string;
  min: number;
  max: number;
  step: number;
}

interface HorizontalParam {
  key: 'stereo' | 'index' | 'ratio' | 'indexAttack' | 'indexDecay' | 'indexSustain';
  label: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
}

const ADSR_PARAMS: VerticalParam[] = [
  { key: 'attack', label: 'A', min: 0.005, max: 2.0, step: 0.005 },
  { key: 'decay', label: 'D', min: 0.005, max: 2.0, step: 0.005 },
  { key: 'sustain', label: 'S', min: 0.0, max: 1.0, step: 0.01 },
  { key: 'release', label: 'R', min: 0.005, max: 3.0, step: 0.005 },
];

const FM_PARAMS: HorizontalParam[] = [
  { key: 'stereo', label: 'stereo', min: 0.0, max: 1.0, step: 0.01, decimals: 2 },
  { key: 'index', label: 'index', min: 0.0, max: 20.0, step: 0.1, decimals: 1 },
  { key: 'ratio', label: 'ratio', min: 0.5, max: 12.0, step: 0.1, decimals: 1 },
  { key: 'indexAttack', label: 'atk(idx)', min: 0.005, max: 2.0, step: 0.01, decimals: 2 },
  { key: 'indexDecay', label: 'dec(idx)', min: 0.01, max: 5.0, step: 0.05, decimals: 1 },
  { key: 'indexSustain', label: 'sus(idx)', min: 0.0, max: 1.0, step: 0.01, decimals: 2 },
];

export function SynthControls({ params, onChange }: SynthControlsProps) {
  const updateField = <K extends keyof SynthParams>(key: K, value: number) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <section className="module-box">
      <h3 className="module-heading">Synth controls</h3>
      <div className="synth-layout">
        <div className="adsr-group">
          {ADSR_PARAMS.map((item) => (
            <div key={item.key} className="adsr-column">
              <div className="mini-val-box">{params[item.key].toFixed(2)}</div>
              <div className="vertical-slider-wrap">
                <input
                  type="range"
                  aria-label={`Amp ${item.label}`}
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={params[item.key]}
                  onChange={(e) => updateField(item.key, Number(e.target.value))}
                  className="vertical-slider"
                />
              </div>
              <span className="adsr-letter">{item.label}</span>
            </div>
          ))}
        </div>

        <div className="fm-sliders">
          {FM_PARAMS.map((item) => (
            <label key={item.key} className="h-slider-row">
              <span className="h-slider-label">{item.label}</span>
              <input
                type="range"
                min={item.min}
                max={item.max}
                step={item.step}
                value={params[item.key]}
                onChange={(e) => updateField(item.key, Number(e.target.value))}
                className="h-slider"
              />
              <span className="mini-val-box">
                {params[item.key].toFixed(item.decimals)}
              </span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
