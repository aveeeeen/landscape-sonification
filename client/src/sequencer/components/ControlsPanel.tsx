import { NOTE_ROOTS, SCALE_TYPES, type StepDivision } from '../../../../shared/music.js';
import type { NoteRoot, ScaleType } from '../../../../shared/types.js';
import type { MidiPortInfo } from '../midi/webMidi.js';

interface ControlsPanelProps {
  isPlaying: boolean;
  bpm: number;
  root: NoteRoot;
  scale: ScaleType;
  syncClockWithStrudel: boolean;
  sendNotesToStrudel: boolean;
  mapSaturationToFm: boolean;
  mapSaturationToSpeed: boolean;
  stepDivision: StepDivision;
  internalSynthEnabled: boolean;
  midiSupported: boolean;
  midiInputs: MidiPortInfo[];
  midiOutputs: MidiPortInfo[];
  selectedInputId: string;
  selectedOutputId: string;
  onTogglePlay: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeRoot: (root: NoteRoot) => void;
  onChangeScale: (scale: ScaleType) => void;
  onToggleSyncClock: (next: boolean) => void;
  onToggleSendNotes: (next: boolean) => void;
  onToggleMapSaturation: (next: boolean) => void;
  onToggleMapSaturationToSpeed: (next: boolean) => void;
  onToggleInternalSynth: (next: boolean) => void;
  onSelectInput: (id: string) => void;
  onSelectOutput: (id: string) => void;
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <label className="toggle-row">
      <span className="toggle-label">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`toggle-switch${checked ? ' on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-knob" />
      </button>
    </label>
  );
}

export function ControlsPanel({
  isPlaying,
  bpm,
  root,
  scale,
  syncClockWithStrudel,
  sendNotesToStrudel,
  mapSaturationToFm,
  mapSaturationToSpeed,
  stepDivision,
  internalSynthEnabled,
  midiSupported,
  midiInputs,
  midiOutputs,
  selectedInputId,
  selectedOutputId,
  onTogglePlay,
  onChangeBpm,
  onChangeRoot,
  onChangeScale,
  onToggleSyncClock,
  onToggleSendNotes,
  onToggleMapSaturation,
  onToggleMapSaturationToSpeed,
  onToggleInternalSynth,
  onSelectInput,
  onSelectOutput,
}: ControlsPanelProps) {
  return (
    <div className="controls-left">
      <div className="toggles-group">
        <ToggleRow
          label="Sync Clock With Strudel"
          checked={syncClockWithStrudel}
          onChange={onToggleSyncClock}
        />
        <ToggleRow
          label="Send Notes To Strudel"
          checked={sendNotesToStrudel}
          onChange={onToggleSendNotes}
        />
        <ToggleRow
          label="Map Saturation to FM"
          checked={mapSaturationToFm}
          onChange={onToggleMapSaturation}
        />
        <ToggleRow
          label="Map Saturation to Speed"
          checked={mapSaturationToSpeed}
          onChange={onToggleMapSaturationToSpeed}
        />
        <ToggleRow
          label="Internal Synth"
          checked={internalSynthEnabled}
          onChange={onToggleInternalSynth}
        />
      </div>

      <div className="midi-ports">
        {!midiSupported ? (
          <div className="midi-warning">Web MIDI API not available in this browser</div>
        ) : (
          <>
            <label className="midi-port-row">
              <span>Clock In</span>
              <select
                className="compact-select"
                value={selectedInputId}
                onChange={(e) => onSelectInput(e.target.value)}
              >
                {midiInputs.length === 0 ? (
                  <option value="">No MIDI Inputs</option>
                ) : (
                  midiInputs.map((port) => (
                    <option key={port.id} value={port.id}>
                      {port.name}
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className="midi-port-row">
              <span>Note Out</span>
              <select
                className="compact-select"
                value={selectedOutputId}
                onChange={(e) => onSelectOutput(e.target.value)}
              >
                {midiOutputs.length === 0 ? (
                  <option value="">No MIDI Outputs</option>
                ) : (
                  midiOutputs.map((port) => (
                    <option key={port.id} value={port.id}>
                      {port.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          </>
        )}
      </div>

      <div className="transport-row">
        <div className="play-column">
          <button
            type="button"
            className={`play-button${isPlaying ? ' playing' : ''}`}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <span className="pause-icon">
                <span />
                <span />
              </span>
            ) : (
              <span className="play-icon" />
            )}
          </button>
          <span className="play-caption">{isPlaying ? 'pause' : 'play'}</span>
        </div>

        <div className="tempo-scale-column">
          <div className="control-field">
            <label htmlFor="tempo-input" className="field-label">
              Tempo
            </label>
            <div className="tempo-input-row">
              <input
                id="tempo-input"
                type="number"
                min={20}
                max={300}
                value={bpm}
                disabled={syncClockWithStrudel}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (!Number.isNaN(parsed)) {
                    onChangeBpm(parsed);
                  }
                }}
                className="tempo-input"
              />
              <span className="unit-label">BPM</span>
              <span className="division-badge" title="Active step subdivision">
                {stepDivision.label}
              </span>
            </div>
          </div>

          <div className="control-field">
            <span className="field-label">Scale</span>
            <div className="scale-selects">
              <select
                aria-label="Scale Root"
                value={root}
                onChange={(e) => onChangeRoot(e.target.value as NoteRoot)}
                className="scale-select"
              >
                {NOTE_ROOTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                aria-label="Scale Type"
                value={scale}
                onChange={(e) => onChangeScale(e.target.value as ScaleType)}
                className="scale-select"
              >
                {SCALE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
