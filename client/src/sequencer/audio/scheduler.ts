import { PIXEL_COUNT } from '../../../../shared/types.js';

export type ClockMode = 'internal' | 'midi-clock';

export interface SchedulerCallbacks {
  getAudioTime: () => number;
  getStepSixteenths: (stepIndex: number) => number;
  onLoopStart: () => void;
  onStep: (stepIndex: number, audioTime: number, stepDurationSec: number) => void;
  onSyncedBpm?: (bpm: number) => void;
}

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.1;
const PULSES_PER_16TH_STEP = 6;
const PULSES_PER_QUARTER = 24;

export class SequencerScheduler {
  private mode: ClockMode = 'internal';
  private playing = false;
  private bpm = 120;
  private currentStep = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;

  private pulseCount = 0;
  private targetPulsesForStep = PULSES_PER_16TH_STEP;
  private pulseTimestamps: number[] = [];

  constructor(private readonly callbacks: SchedulerCallbacks) {}

  setMode(mode: ClockMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    this.pulseCount = 0;
    this.targetPulsesForStep = PULSES_PER_16TH_STEP;
    this.pulseTimestamps = [];
    if (this.playing) {
      if (mode === 'internal') {
        this.nextNoteTime = this.callbacks.getAudioTime() + 0.02;
        this.startInternalTimer();
      } else {
        this.stopInternalTimer();
      }
    }
  }

  setBpm(bpm: number): void {
    this.bpm = Math.min(300, Math.max(20, bpm));
  }

  isPlaying(): boolean {
    return this.playing;
  }

  start(): void {
    if (this.playing) {
      return;
    }
    this.playing = true;
    this.currentStep = 0;
    this.pulseCount = 0;
    this.targetPulsesForStep = PULSES_PER_16TH_STEP;
    this.pulseTimestamps = [];

    if (this.mode === 'internal') {
      this.nextNoteTime = this.callbacks.getAudioTime() + 0.02;
      this.startInternalTimer();
    }
  }

  stop(): void {
    this.playing = false;
    this.stopInternalTimer();
    this.pulseCount = 0;
    this.targetPulsesForStep = PULSES_PER_16TH_STEP;
    this.pulseTimestamps = [];
  }

  handleMidiStart(): void {
    this.currentStep = 0;
    this.pulseCount = 0;
    this.targetPulsesForStep = PULSES_PER_16TH_STEP;
    this.pulseTimestamps = [];
    if (this.mode === 'midi-clock') {
      this.playing = true;
    }
  }

  handleMidiStop(): void {
    if (this.mode === 'midi-clock') {
      this.playing = false;
      this.pulseCount = 0;
      this.targetPulsesForStep = PULSES_PER_16TH_STEP;
    }
  }

  handleMidiClockPulse(timestampMs: number): void {
    this.pulseTimestamps.push(timestampMs);
    if (this.pulseTimestamps.length > PULSES_PER_QUARTER + 1) {
      this.pulseTimestamps.shift();
    }

    let estimatedBpm = this.bpm;
    if (this.pulseTimestamps.length >= 6) {
      const first = this.pulseTimestamps[0] ?? timestampMs;
      const last = this.pulseTimestamps[this.pulseTimestamps.length - 1] ?? timestampMs;
      const spanMs = last - first;
      const intervals = this.pulseTimestamps.length - 1;
      if (spanMs > 0 && intervals > 0) {
        const avgPulseMs = spanMs / intervals;
        const computed = Math.round(60000 / (avgPulseMs * PULSES_PER_QUARTER));
        if (computed >= 20 && computed <= 300) {
          estimatedBpm = computed;
          this.bpm = estimatedBpm;
          this.callbacks.onSyncedBpm?.(estimatedBpm);
        }
      }
    }

    if (this.mode !== 'midi-clock' || !this.playing) {
      return;
    }

    if (this.pulseCount === 0) {
      const stepIndex = this.currentStep;
      if (stepIndex === 0) {
        this.callbacks.onLoopStart();
      }
      const sixteenths = Math.max(
        1,
        Math.round(this.callbacks.getStepSixteenths(stepIndex)),
      );
      this.targetPulsesForStep = PULSES_PER_16TH_STEP * sixteenths;
      const stepDurationSec = (60 / estimatedBpm / 4) * sixteenths;
      this.callbacks.onStep(
        stepIndex,
        this.callbacks.getAudioTime(),
        stepDurationSec,
      );
      this.currentStep = (this.currentStep + 1) % PIXEL_COUNT;
    }

    this.pulseCount += 1;
    if (this.pulseCount >= this.targetPulsesForStep) {
      this.pulseCount = 0;
    }
  }

  private startInternalTimer(): void {
    this.stopInternalTimer();
    this.timerId = window.setInterval(() => {
      this.scheduleAhead();
    }, LOOKAHEAD_MS);
    this.scheduleAhead();
  }

  private stopInternalTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.playing || this.mode !== 'internal') {
      return;
    }

    const now = this.callbacks.getAudioTime();

    if (this.nextNoteTime < now - 0.5) {
      this.nextNoteTime = now + 0.02;
    }

    while (this.nextNoteTime < now + SCHEDULE_AHEAD_SEC) {
      const stepIndex = this.currentStep;
      if (stepIndex === 0) {
        this.callbacks.onLoopStart();
      }
      const sixteenths = Math.max(
        1,
        Math.round(this.callbacks.getStepSixteenths(stepIndex)),
      );
      const stepDurationSec = (60 / this.bpm / 4) * sixteenths;
      this.callbacks.onStep(stepIndex, this.nextNoteTime, stepDurationSec);
      this.nextNoteTime += stepDurationSec;
      this.currentStep = (this.currentStep + 1) % PIXEL_COUNT;
    }
  }

  dispose(): void {
    this.stop();
  }
}
