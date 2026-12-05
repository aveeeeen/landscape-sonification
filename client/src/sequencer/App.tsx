import { ControlsPanel } from './components/ControlsPanel.js';
import { CurrentPixelPanel } from './components/CurrentPixelPanel.js';
import { EffectControls } from './components/EffectControls.js';
import { PixelGrid } from './components/PixelGrid.js';
import { StatusPanel } from './components/StatusPanel.js';
import { SynthControls } from './components/SynthControls.js';
import { useSequencerEngine } from './hooks/useSequencerEngine.js';

export function App() {
  const engine = useSequencerEngine();

  return (
    <main className="sequencer-shell">
      <div className="top-section">
        <PixelGrid
          pixels={engine.pixels}
          currentStep={engine.currentStep}
          isPlaying={engine.isPlaying}
        />

        <div className="top-right-column">
          <StatusPanel status={engine.status} />
          <CurrentPixelPanel
            pixel={engine.currentPixel}
            mapped={engine.mappedCurrent}
          />
        </div>
      </div>

      <section className="controls-panel">
        <h2 className="controls-heading">Controls</h2>
        <div className="controls-body">
          <ControlsPanel
            isPlaying={engine.isPlaying}
            bpm={engine.bpm}
            root={engine.root}
            scale={engine.scale}
            syncClockWithStrudel={engine.syncClockWithStrudel}
            sendNotesToStrudel={engine.sendNotesToStrudel}
            mapSaturationToFm={engine.mapSaturationToFm}
            mapSaturationToSpeed={engine.mapSaturationToSpeed}
            stepDivision={engine.stepDivision}
            internalSynthEnabled={engine.internalSynthEnabled}
            midiSupported={engine.midiSupported}
            midiInputs={engine.midiInputs}
            midiOutputs={engine.midiOutputs}
            selectedInputId={engine.selectedInputId}
            selectedOutputId={engine.selectedOutputId}
            onTogglePlay={() => void engine.togglePlay()}
            onChangeBpm={engine.setBpm}
            onChangeRoot={engine.setRoot}
            onChangeScale={engine.setScale}
            onToggleSyncClock={engine.setSyncClockWithStrudel}
            onToggleSendNotes={engine.setSendNotesToStrudel}
            onToggleMapSaturation={engine.setMapSaturationToFm}
            onToggleMapSaturationToSpeed={engine.setMapSaturationToSpeed}
            onToggleInternalSynth={engine.setInternalSynthEnabled}
            onSelectInput={engine.selectMidiInput}
            onSelectOutput={engine.selectMidiOutput}
          />

          <div className="controls-right">
            <SynthControls
              params={engine.synthParams}
              onChange={engine.setSynthParams}
            />
            <EffectControls
              params={engine.effectParams}
              onChange={engine.setEffectParams}
            />
          </div>
        </div>
      </section>
    </main>
  );
}
