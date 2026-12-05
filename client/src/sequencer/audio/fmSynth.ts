import { midiToFrequency } from '../../../../shared/music.js';
import type { EffectParams, SynthParams } from '../../../../shared/types.js';

interface ActiveVoicePair {
  stopAt: number;
  forceStop: (when: number) => void;
}

const MAX_ACTIVE_PAIRS = 8;
const MAX_DETUNE_CENTS = 25;
const MIN_GAIN = 0.0001;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildReverbImpulseResponse(
  ctx: BaseAudioContext,
  decaySeconds: number,
): AudioBuffer {
  const safeDecay = clamp(decaySeconds, 0.1, 6.0);
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * safeDecay));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, 2.8);
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
  }
  return buffer;
}

export class StereoFmSynth {
  private ctx: AudioContext | null = null;
  private voiceBus: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;

  private synthParams: SynthParams;
  private effectParams: EffectParams;
  private muted = false;
  private activeVoices: ActiveVoicePair[] = [];
  private reverbTimer: number | null = null;
  private lastBuiltDecay: number | null = null;

  constructor(initialSynth: SynthParams, initialEffect: EffectParams) {
    this.synthParams = { ...initialSynth };
    this.effectParams = { ...initialEffect };
  }

  ensureContext(): AudioContext {
    if (this.ctx !== null) {
      return this.ctx;
    }

    const ctx = new AudioContext();
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 1;

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    const convolver = ctx.createConvolver();
    convolver.buffer = buildReverbImpulseResponse(ctx, this.effectParams.reverbDecay);
    this.lastBuiltDecay = this.effectParams.reverbDecay;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : 1;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 12;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    voiceBus.connect(dryGain);
    voiceBus.connect(convolver);
    convolver.connect(wetGain);

    dryGain.connect(masterGain);
    wetGain.connect(masterGain);
    masterGain.connect(limiter);
    limiter.connect(ctx.destination);

    this.ctx = ctx;
    this.voiceBus = voiceBus;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.convolver = convolver;
    this.masterGain = masterGain;
    this.limiter = limiter;

    this.applyEffectGains();
    return ctx;
  }

  async resume(): Promise<AudioContext> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  getCurrentTime(): number {
    return this.ctx !== null ? this.ctx.currentTime : 0;
  }

  setSynthParams(next: SynthParams): void {
    this.synthParams = { ...next };
  }

  setEffectParams(next: EffectParams): void {
    const decayChanged = Math.abs(next.reverbDecay - this.effectParams.reverbDecay) > 0.01;
    this.effectParams = { ...next };
    this.applyEffectGains();

    if (decayChanged && this.ctx !== null) {
      if (this.reverbTimer !== null) {
        window.clearTimeout(this.reverbTimer);
      }
      this.reverbTimer = window.setTimeout(() => {
        if (this.ctx !== null && this.convolver !== null) {
          if (this.lastBuiltDecay !== this.effectParams.reverbDecay) {
            this.convolver.buffer = buildReverbImpulseResponse(
              this.ctx,
              this.effectParams.reverbDecay,
            );
            this.lastBuiltDecay = this.effectParams.reverbDecay;
          }
        }
      }, 120);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx !== null && this.masterGain !== null) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 1,
        this.ctx.currentTime,
        0.01,
      );
    }
  }

  private applyEffectGains(): void {
    if (this.ctx === null || this.dryGain === null || this.wetGain === null) {
      return;
    }
    const wet = clamp(this.effectParams.reverbWet, 0, 1);
    const now = this.ctx.currentTime;
    this.dryGain.gain.setTargetAtTime(1 - wet * 0.5, now, 0.015);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.015);
  }

  triggerNote(
    midiNote: number,
    velocity: number,
    gateSeconds: number,
    saturation: number,
    mapSaturationToFm: boolean,
    startTime?: number,
  ): void {
    const ctx = this.ensureContext();
    if (this.voiceBus === null) {
      return;
    }

    const t0 = startTime ?? ctx.currentTime;
    const p = this.synthParams;
    const baseFreq = midiToFrequency(midiNote);
    const stereo = clamp(p.stereo, 0, 1);
    const detuneCents = stereo * MAX_DETUNE_CENTS;

    const satFactor = mapSaturationToFm ? 0.2 + 1.8 * clamp(saturation / 100, 0, 1) : 1;
    const effectiveIndex = Math.max(0, p.index * satFactor);

    const ampAtk = Math.max(0.005, p.attack);
    const ampDec = Math.max(0.005, p.decay);
    const ampSus = clamp(p.sustain, 0, 1);
    const ampRel = Math.max(0.005, p.release);

    const idxAtk = Math.max(0.005, p.indexAttack);
    const idxDec = Math.max(0.01, p.indexDecay);
    const idxSus = clamp(p.indexSustain, 0, 1);

    const peakAmp = clamp(velocity / 127, 0.1, 1) * 0.18;
    const noteOffTime = t0 + Math.max(0.02, gateSeconds);
    const stopTime = noteOffTime + ampRel + 0.04;

    if (this.activeVoices.length >= MAX_ACTIVE_PAIRS) {
      const oldest = this.activeVoices.shift();
      oldest?.forceStop(t0);
    }

    const voices = [-1, 1].map((side) =>
      this.spawnSingleVoice({
        ctx,
        destination: this.voiceBus!,
        baseFreq,
        detuneCents: side * detuneCents,
        pan: side * stereo,
        ratio: Math.max(0.1, p.ratio),
        effectiveIndex,
        peakAmp,
        ampAtk,
        ampDec,
        ampSus,
        ampRel,
        idxAtk,
        idxDec,
        idxSus,
        t0,
        noteOffTime,
        stopTime,
      }),
    );

    const pair: ActiveVoicePair = {
      stopAt: stopTime,
      forceStop: (when: number) => {
        for (const stop of voices) {
          stop(when);
        }
      },
    };
    this.activeVoices.push(pair);

    window.setTimeout(() => {
      this.activeVoices = this.activeVoices.filter((entry) => entry !== pair);
    }, Math.max(0, (stopTime - ctx.currentTime) * 1000 + 100));
  }

  private spawnSingleVoice(config: {
    ctx: AudioContext;
    destination: AudioNode;
    baseFreq: number;
    detuneCents: number;
    pan: number;
    ratio: number;
    effectiveIndex: number;
    peakAmp: number;
    ampAtk: number;
    ampDec: number;
    ampSus: number;
    ampRel: number;
    idxAtk: number;
    idxDec: number;
    idxSus: number;
    t0: number;
    noteOffTime: number;
    stopTime: number;
  }): (when: number) => void {
    const {
      ctx,
      destination,
      baseFreq,
      detuneCents,
      pan,
      ratio,
      effectiveIndex,
      peakAmp,
      ampAtk,
      ampDec,
      ampSus,
      ampRel,
      idxAtk,
      idxDec,
      idxSus,
      t0,
      noteOffTime,
      stopTime,
    } = config;

    const carrierFreq = baseFreq * Math.pow(2, detuneCents / 1200);
    const modFreq = carrierFreq * ratio;
    const modPeakHz = effectiveIndex * modFreq;
    const modSustainHz = modPeakHz * idxSus;

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, t0);

    const modulator = ctx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(modFreq, t0);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(0, t0);
    modGain.gain.linearRampToValueAtTime(modPeakHz, t0 + idxAtk);
    modGain.gain.linearRampToValueAtTime(
      modSustainHz,
      Math.max(t0 + idxAtk + 0.001, t0 + idxAtk + idxDec),
    );
    modGain.gain.setValueAtTime(modSustainHz, noteOffTime);
    modGain.gain.linearRampToValueAtTime(0, noteOffTime + ampRel);

    const ampGain = ctx.createGain();
    const sustainLevel = Math.max(MIN_GAIN, peakAmp * ampSus);
    ampGain.gain.setValueAtTime(MIN_GAIN, t0);
    ampGain.gain.linearRampToValueAtTime(peakAmp, t0 + ampAtk);
    const decayEnd = Math.min(noteOffTime, t0 + ampAtk + ampDec);
    ampGain.gain.linearRampToValueAtTime(sustainLevel, Math.max(t0 + ampAtk + 0.001, decayEnd));
    ampGain.gain.setValueAtTime(sustainLevel, noteOffTime);
    ampGain.gain.exponentialRampToValueAtTime(MIN_GAIN, noteOffTime + ampRel);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, t0);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(ampGain);
    ampGain.connect(panner);
    panner.connect(destination);

    carrier.start(t0);
    modulator.start(t0);
    carrier.stop(stopTime);
    modulator.stop(stopTime);

    carrier.onended = () => {
      carrier.disconnect();
      modulator.disconnect();
      modGain.disconnect();
      ampGain.disconnect();
      panner.disconnect();
    };

    return (when: number) => {
      try {
        ampGain.gain.cancelScheduledValues(when);
        ampGain.gain.setValueAtTime(Math.max(MIN_GAIN, ampGain.gain.value), when);
        ampGain.gain.exponentialRampToValueAtTime(MIN_GAIN, when + 0.015);
        carrier.stop(when + 0.02);
        modulator.stop(when + 0.02);
      } catch {
        // Ignore already-stopped oscillator
      }
    };
  }

  dispose(): void {
    if (this.reverbTimer !== null) {
      window.clearTimeout(this.reverbTimer);
      this.reverbTimer = null;
    }
    for (const pair of this.activeVoices) {
      pair.forceStop(this.getCurrentTime());
    }
    this.activeVoices = [];
    if (this.ctx !== null) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
