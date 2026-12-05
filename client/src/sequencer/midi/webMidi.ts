export interface MidiPortInfo {
  id: string;
  name: string;
}

export interface MidiBridgeCallbacks {
  onPortsChanged?: (inputs: MidiPortInfo[], outputs: MidiPortInfo[]) => void;
  onClockPulse?: (timestampMs: number) => void;
  onClockStart?: () => void;
  onClockStop?: () => void;
}

const MIDI_CLOCK = 0xf8;
const MIDI_START = 0xfa;
const MIDI_CONTINUE = 0xfb;
const MIDI_STOP = 0xfc;

export class WebMidiBridge {
  private access: MIDIAccess | null = null;
  private selectedInputId = '';
  private selectedOutputId = '';
  private activeNotes = new Set<number>();
  private callbacks: MidiBridgeCallbacks = {};

  setCallbacks(callbacks: MidiBridgeCallbacks): void {
    this.callbacks = callbacks;
  }

  async init(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
      return false;
    }

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = () => {
        this.syncPorts();
      };
      this.syncPorts();
      return true;
    } catch {
      return false;
    }
  }

  getInputs(): MidiPortInfo[] {
    if (this.access === null) {
      return [];
    }
    return Array.from(this.access.inputs.values()).map((port) => ({
      id: port.id,
      name: port.name ?? `Input ${port.id}`,
    }));
  }

  getOutputs(): MidiPortInfo[] {
    if (this.access === null) {
      return [];
    }
    return Array.from(this.access.outputs.values()).map((port) => ({
      id: port.id,
      name: port.name ?? `Output ${port.id}`,
    }));
  }

  getSelectedInputId(): string {
    return this.selectedInputId;
  }

  getSelectedOutputId(): string {
    return this.selectedOutputId;
  }

  selectInput(id: string): void {
    if (this.access === null) {
      this.selectedInputId = id;
      return;
    }

    for (const input of this.access.inputs.values()) {
      input.onmidimessage = null;
    }

    this.selectedInputId = id;
    const target = this.access.inputs.get(id);
    if (target !== undefined) {
      target.onmidimessage = (event) => {
        this.handleMidiMessage(event);
      };
    }
  }

  selectOutput(id: string): void {
    this.allNotesOff();
    this.selectedOutputId = id;
  }

  private syncPorts(): void {
    const inputs = this.getInputs();
    const outputs = this.getOutputs();

    if (
      this.selectedInputId === '' ||
      !inputs.some((port) => port.id === this.selectedInputId)
    ) {
      const bus1 =
        inputs.find((port) => /iac.*bus\s*1/i.test(port.name)) ??
        inputs.find((port) => /iac/i.test(port.name)) ??
        inputs[0];
      this.selectInput(bus1?.id ?? '');
    } else {
      this.selectInput(this.selectedInputId);
    }

    if (
      this.selectedOutputId === '' ||
      !outputs.some((port) => port.id === this.selectedOutputId)
    ) {
      const bus2 =
        outputs.find((port) => /iac.*bus\s*2/i.test(port.name)) ??
        outputs.filter((port) => /iac/i.test(port.name))[1] ??
        outputs.find((port) => /iac/i.test(port.name)) ??
        outputs[0];
      this.selectedOutputId = bus2?.id ?? '';
    }

    this.callbacks.onPortsChanged?.(inputs, outputs);
  }

  private handleMidiMessage(event: MIDIMessageEvent): void {
    const data = event.data;
    if (data === null || data.length === 0) {
      return;
    }
    const status = data[0];
    if (status === MIDI_CLOCK) {
      this.callbacks.onClockPulse?.(event.timeStamp);
    } else if (status === MIDI_START || status === MIDI_CONTINUE) {
      this.callbacks.onClockStart?.();
    } else if (status === MIDI_STOP) {
      this.callbacks.onClockStop?.();
    }
  }

  sendNoteOn(midiNote: number, velocity: number, timestampMs?: number): void {
    const output = this.getSelectedOutput();
    if (output === null) {
      return;
    }
    const clampedNote = Math.min(127, Math.max(0, Math.round(midiNote)));
    const clampedVel = Math.min(127, Math.max(1, Math.round(velocity)));
    this.activeNotes.add(clampedNote);
    output.send([0x90, clampedNote, clampedVel], timestampMs);
  }

  sendNoteOff(midiNote: number, timestampMs?: number): void {
    const output = this.getSelectedOutput();
    if (output === null) {
      return;
    }
    const clampedNote = Math.min(127, Math.max(0, Math.round(midiNote)));
    this.activeNotes.delete(clampedNote);
    output.send([0x80, clampedNote, 0], timestampMs);
  }

  sendControlChange(cc: number, value: number, timestampMs?: number): void {
    const output = this.getSelectedOutput();
    if (output === null) {
      return;
    }
    const clampedCc = Math.min(127, Math.max(0, Math.round(cc)));
    const clampedVal = Math.min(127, Math.max(0, Math.round(value)));
    output.send([0xb0, clampedCc, clampedVal], timestampMs);
  }

  allNotesOff(): void {
    const output = this.getSelectedOutput();
    if (output === null) {
      this.activeNotes.clear();
      return;
    }
    for (const note of this.activeNotes) {
      output.send([0x80, note, 0]);
    }
    this.activeNotes.clear();
    output.send([0xb0, 123, 0]);
  }

  private getSelectedOutput(): MIDIOutput | null {
    if (this.access === null || this.selectedOutputId === '') {
      return null;
    }
    return this.access.outputs.get(this.selectedOutputId) ?? null;
  }

  dispose(): void {
    this.allNotesOff();
    if (this.access !== null) {
      for (const input of this.access.inputs.values()) {
        input.onmidimessage = null;
      }
      this.access.onstatechange = null;
    }
  }
}
