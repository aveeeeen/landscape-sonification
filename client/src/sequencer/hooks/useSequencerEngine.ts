import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultPixels } from '../../../../shared/color.js';
import {
  STEP_DIVISIONS,
  pixelToMappedNote,
  pixelToStepDivision,
} from '../../../../shared/music.js';
import type {
  EffectParams,
  NoteRoot,
  PixelRGB,
  ScaleType,
  SequencePayload,
  SequencerStatus,
  SynthParams,
} from '../../../../shared/types.js';
import { StereoFmSynth } from '../audio/fmSynth.js';
import { SequencerScheduler } from '../audio/scheduler.js';
import { WebMidiBridge, type MidiPortInfo } from '../midi/webMidi.js';
import {
  loadSequencerSettings,
  saveSequencerSettings,
  type PersistedSequencerSettings,
} from '../storage/settingsStorage.js';

const SIGNAL_TIMEOUT_MS = 3000;
const MIDI_CLOCK_TIMEOUT_MS = 1000;

export function useSequencerEngine() {
  const initialSettingsRef = useRef<PersistedSequencerSettings | null>(null);
  if (initialSettingsRef.current === null) {
    initialSettingsRef.current = loadSequencerSettings();
  }
  const initial = initialSettingsRef.current;

  const [pixels, setPixels] = useState<PixelRGB[]>(() => createDefaultPixels());
  const latestPixelsRef = useRef<PixelRGB[]>(pixels);
  const activePixelsRef = useRef<PixelRGB[]>(pixels);

  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [isReceivingSignal, setIsReceivingSignal] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [bpm, setBpmState] = useState(initial.bpm);
  const [root, setRoot] = useState<NoteRoot>(initial.root);
  const [scale, setScale] = useState<ScaleType>(initial.scale);

  const [syncClockWithStrudel, setSyncClockWithStrudel] = useState(
    initial.syncClockWithStrudel,
  );
  const [sendNotesToStrudel, setSendNotesToStrudel] = useState(
    initial.sendNotesToStrudel,
  );
  const [mapSaturationToFm, setMapSaturationToFm] = useState(
    initial.mapSaturationToFm,
  );
  const [mapSaturationToSpeed, setMapSaturationToSpeed] = useState(
    initial.mapSaturationToSpeed,
  );
  const [internalSynthEnabled, setInternalSynthEnabled] = useState(
    initial.internalSynthEnabled,
  );
  const [isClockSynced, setIsClockSynced] = useState(false);

  const [synthParams, setSynthParamsState] = useState<SynthParams>(
    initial.synthParams,
  );
  const [effectParams, setEffectParamsState] = useState<EffectParams>(
    initial.effectParams,
  );

  const [midiSupported, setMidiSupported] = useState(true);
  const [midiInputs, setMidiInputs] = useState<MidiPortInfo[]>([]);
  const [midiOutputs, setMidiOutputs] = useState<MidiPortInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState('');
  const [selectedOutputId, setSelectedOutputId] = useState('');

  const rootRef = useRef(root);
  const scaleRef = useRef(scale);
  const sendNotesRef = useRef(sendNotesToStrudel);
  const mapSatRef = useRef(mapSaturationToFm);
  const mapSatToSpeedRef = useRef(mapSaturationToSpeed);
  const lastClockPulseAtRef = useRef<number>(0);

  rootRef.current = root;
  scaleRef.current = scale;
  sendNotesRef.current = sendNotesToStrudel;
  mapSatRef.current = mapSaturationToFm;
  mapSatToSpeedRef.current = mapSaturationToSpeed;

  const synthRef = useRef<StereoFmSynth | null>(null);
  const midiRef = useRef<WebMidiBridge | null>(null);
  const schedulerRef = useRef<SequencerScheduler | null>(null);
  const uiTimersRef = useRef<number[]>([]);

  if (synthRef.current === null) {
    synthRef.current = new StereoFmSynth(
      initial.synthParams,
      initial.effectParams,
    );
  }
  if (midiRef.current === null) {
    midiRef.current = new WebMidiBridge();
  }

  useEffect(() => {
    const synth = synthRef.current!;
    const midi = midiRef.current!;
    const bootSettings = initialSettingsRef.current!;

    const scheduler = new SequencerScheduler({
      getAudioTime: () => synth.getCurrentTime(),
      getStepSixteenths: (stepIndex) => {
        if (!mapSatToSpeedRef.current) {
          return 1;
        }
        const pixel = activePixelsRef.current[stepIndex];
        if (pixel === undefined) {
          return 1;
        }
        return pixelToStepDivision(pixel).sixteenths;
      },
      onLoopStart: () => {
        const nextPixels = latestPixelsRef.current;
        activePixelsRef.current = nextPixels;
        setPixels(nextPixels);
      },
      onSyncedBpm: (syncedBpm) => {
        setBpmState(syncedBpm);
      },
      onStep: (stepIndex, audioTime, stepDurationSec) => {
        const currentPixel = activePixelsRef.current[stepIndex];
        if (currentPixel === undefined) {
          return;
        }

        const mapped = pixelToMappedNote(
          currentPixel,
          rootRef.current,
          scaleRef.current,
        );
        const gateSeconds = Math.max(0.03, stepDurationSec * 0.8);
        const delayMs = Math.max(0, (audioTime - synth.getCurrentTime()) * 1000);

        const uiTimer = window.setTimeout(() => {
          setCurrentStep(stepIndex);
          uiTimersRef.current = uiTimersRef.current.filter((id) => id !== uiTimer);
        }, delayMs);
        uiTimersRef.current.push(uiTimer);

        if (mapped.midiNote !== null) {
          synth.triggerNote(
            mapped.midiNote,
            mapped.velocity,
            gateSeconds,
            mapped.hsb.s,
            mapSatRef.current,
            audioTime,
          );

          if (sendNotesRef.current) {
            const perfOffsetMs = Math.max(0, (audioTime - synth.getCurrentTime()) * 1000);
            const noteOnTimeMs = performance.now() + perfOffsetMs;
            const noteOffTimeMs = noteOnTimeMs + gateSeconds * 1000;

            if (mapSatRef.current) {
              const ccVal = Math.round((mapped.hsb.s / 100) * 127);
              midi.sendControlChange(1, ccVal, noteOnTimeMs);
            }
            midi.sendNoteOn(mapped.midiNote, mapped.velocity, noteOnTimeMs);
            midi.sendNoteOff(mapped.midiNote, noteOffTimeMs);
          }
        }
      },
    });
    scheduler.setBpm(bootSettings.bpm);
    scheduler.setMode(
      bootSettings.syncClockWithStrudel ? 'midi-clock' : 'internal',
    );
    synth.setMuted(!bootSettings.internalSynthEnabled);
    schedulerRef.current = scheduler;

    midi.setCallbacks({
      onPortsChanged: (inputs, outputs) => {
        setMidiInputs(inputs);
        setMidiOutputs(outputs);
        setSelectedInputId(midi.getSelectedInputId());
        setSelectedOutputId(midi.getSelectedOutputId());
      },
      onClockPulse: (ts) => {
        lastClockPulseAtRef.current = Date.now();
        setIsClockSynced(true);
        scheduler.handleMidiClockPulse(ts);
      },
      onClockStart: () => {
        lastClockPulseAtRef.current = Date.now();
        setIsClockSynced(true);
        scheduler.handleMidiStart();
        setIsPlaying(scheduler.isPlaying());
      },
      onClockStop: () => {
        scheduler.handleMidiStop();
        setIsPlaying(scheduler.isPlaying());
        midi.allNotesOff();
      },
    });

    void midi.init().then((supported) => {
      setMidiSupported(supported);
      setMidiInputs(midi.getInputs());
      setMidiOutputs(midi.getOutputs());
      setSelectedInputId(midi.getSelectedInputId());
      setSelectedOutputId(midi.getSelectedOutputId());
    });

    return () => {
      for (const id of uiTimersRef.current) {
        window.clearTimeout(id);
      }
      uiTimersRef.current = [];
      scheduler.dispose();
      midi.dispose();
      synth.dispose();
    };
  }, []);

  useEffect(() => {
    let active = true;

    const pollSequence = async () => {
      try {
        const res = await fetch('/sequence');
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as SequencePayload;
        if (!active || !Array.isArray(data.pixels)) {
          return;
        }
        latestPixelsRef.current = data.pixels;
        setLastUpdatedAt(data.updatedAt);

        if (!schedulerRef.current?.isPlaying()) {
          activePixelsRef.current = data.pixels;
          setPixels(data.pixels);
        }
      } catch {
        // Ignore transient network errors during polling
      }
    };

    void pollSequence();
    const pollTimer = window.setInterval(() => {
      void pollSequence();
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(pollTimer);
    };
  }, []);

  useEffect(() => {
    const checkHealth = () => {
      const now = Date.now();
      setIsReceivingSignal(
        lastUpdatedAt !== null && now - lastUpdatedAt < SIGNAL_TIMEOUT_MS,
      );
      setIsClockSynced(
        syncClockWithStrudel &&
          lastClockPulseAtRef.current > 0 &&
          now - lastClockPulseAtRef.current < MIDI_CLOCK_TIMEOUT_MS,
      );
    };

    checkHealth();
    const timer = window.setInterval(checkHealth, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [lastUpdatedAt, syncClockWithStrudel]);

  useEffect(() => {
    schedulerRef.current?.setMode(
      syncClockWithStrudel ? 'midi-clock' : 'internal',
    );
  }, [syncClockWithStrudel]);

  useEffect(() => {
    synthRef.current?.setMuted(!internalSynthEnabled);
  }, [internalSynthEnabled]);

  useEffect(() => {
    if (!sendNotesToStrudel) {
      midiRef.current?.allNotesOff();
    }
  }, [sendNotesToStrudel]);

  useEffect(() => {
    saveSequencerSettings({
      bpm,
      root,
      scale,
      syncClockWithStrudel,
      sendNotesToStrudel,
      mapSaturationToFm,
      mapSaturationToSpeed,
      internalSynthEnabled,
      synthParams,
      effectParams,
    });
  }, [
    bpm,
    root,
    scale,
    syncClockWithStrudel,
    sendNotesToStrudel,
    mapSaturationToFm,
    mapSaturationToSpeed,
    internalSynthEnabled,
    synthParams,
    effectParams,
  ]);

  const togglePlay = useCallback(async () => {
    const synth = synthRef.current;
    const scheduler = schedulerRef.current;
    const midi = midiRef.current;
    if (synth === null || scheduler === null || midi === null) {
      return;
    }

    await synth.resume();

    if (scheduler.isPlaying()) {
      scheduler.stop();
      midi.allNotesOff();
      setIsPlaying(false);
    } else {
      activePixelsRef.current = latestPixelsRef.current;
      setPixels(latestPixelsRef.current);
      setCurrentStep(0);
      scheduler.start();
      setIsPlaying(true);
    }
  }, []);

  const setBpm = useCallback((nextBpm: number) => {
    const clamped = Math.min(300, Math.max(20, Math.round(nextBpm)));
    setBpmState(clamped);
    schedulerRef.current?.setBpm(clamped);
  }, []);

  const setSynthParams = useCallback((next: SynthParams) => {
    setSynthParamsState(next);
    synthRef.current?.setSynthParams(next);
  }, []);

  const setEffectParams = useCallback((next: EffectParams) => {
    setEffectParamsState(next);
    synthRef.current?.setEffectParams(next);
  }, []);

  const selectMidiInput = useCallback((id: string) => {
    setSelectedInputId(id);
    midiRef.current?.selectInput(id);
  }, []);

  const selectMidiOutput = useCallback((id: string) => {
    setSelectedOutputId(id);
    midiRef.current?.selectOutput(id);
  }, []);

  const currentPixel = pixels[currentStep] ?? pixels[0] ?? { r: 0, g: 0, b: 0 };
  const mappedCurrent = pixelToMappedNote(currentPixel, root, scale);
  const stepDivision = mapSaturationToSpeed
    ? pixelToStepDivision(currentPixel)
    : STEP_DIVISIONS[0]!;

  const status: SequencerStatus = {
    isReceivingSignal,
    isSequencing: isPlaying || isReceivingSignal,
    isPlaying,
    isSyncWithStrudel: syncClockWithStrudel && isClockSynced,
    isSendingToStrudel: sendNotesToStrudel && selectedOutputId !== '',
  };

  return {
    pixels,
    currentStep,
    currentPixel,
    mappedCurrent,
    status,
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
    synthParams,
    effectParams,
    midiSupported,
    midiInputs,
    midiOutputs,
    selectedInputId,
    selectedOutputId,
    togglePlay,
    setBpm,
    setRoot,
    setScale,
    setSyncClockWithStrudel,
    setSendNotesToStrudel,
    setMapSaturationToFm,
    setMapSaturationToSpeed,
    setInternalSynthEnabled,
    setSynthParams,
    setEffectParams,
    selectMidiInput,
    selectMidiOutput,
  };
}
