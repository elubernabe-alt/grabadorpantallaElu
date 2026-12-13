import { AudioLevels } from '../types/studio';

export class RealtimeAudioMixer {
  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;

  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;

  private systemSource: MediaStreamAudioSourceNode | null = null;
  private systemGain: GainNode | null = null;
  private systemAnalyser: AnalyserNode | null = null;

  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;

  private micBuffer: Uint8Array<ArrayBuffer> | null = null;
  private systemBuffer: Uint8Array<ArrayBuffer> | null = null;
  private masterBuffer: Uint8Array<ArrayBuffer> | null = null;

  private ensureContext(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.destination = this.ctx.createMediaStreamDestination();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.masterBuffer = new Uint8Array(this.masterAnalyser.frequencyBinCount);

      this.masterGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public async resume(): Promise<void> {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public setMicStream(stream: MediaStream | null, volume: number, muted: boolean): void {
    this.disconnectMic();
    if (!stream || stream.getAudioTracks().length === 0) return;

    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    this.micSource = this.ctx.createMediaStreamSource(stream);
    this.micGain = this.ctx.createGain();
    this.micGain.gain.value = muted ? 0 : volume;
    this.micAnalyser = this.ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micBuffer = new Uint8Array(this.micAnalyser.frequencyBinCount);

    this.micSource.connect(this.micGain);
    this.micGain.connect(this.micAnalyser);
    this.micAnalyser.connect(this.masterGain);
  }

  public setSystemStream(stream: MediaStream | null, volume: number, muted: boolean): void {
    this.disconnectSystem();
    if (!stream || stream.getAudioTracks().length === 0) return;

    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    // Create an audio-only MediaStream from the display stream's audio tracks
    const audioOnlyStream = new MediaStream(stream.getAudioTracks());
    this.systemSource = this.ctx.createMediaStreamSource(audioOnlyStream);
    this.systemGain = this.ctx.createGain();
    this.systemGain.gain.value = muted ? 0 : volume;
    this.systemAnalyser = this.ctx.createAnalyser();
    this.systemAnalyser.fftSize = 256;
    this.systemBuffer = new Uint8Array(this.systemAnalyser.frequencyBinCount);

    this.systemSource.connect(this.systemGain);
    this.systemGain.connect(this.systemAnalyser);
    this.systemAnalyser.connect(this.masterGain);
  }

  public updateMicMix(volume: number, muted: boolean): void {
    if (this.micGain && this.ctx) {
      this.micGain.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.015);
    }
  }

  public updateSystemMix(volume: number, muted: boolean): void {
    if (this.systemGain && this.ctx) {
      this.systemGain.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.015);
    }
  }

  public getOutputTracks(): MediaStreamTrack[] {
    if (!this.destination) return [];
    const hasAnySource = Boolean(this.micSource || this.systemSource);
    return hasAnySource ? this.destination.stream.getAudioTracks() : [];
  }

  public hasActiveAudio(): boolean {
    return Boolean(this.micSource || this.systemSource);
  }

  private readRms(analyser: AnalyserNode | null, buffer: Uint8Array<ArrayBuffer> | null): number {
    if (!analyser || !buffer) return 0;
    analyser.getByteTimeDomainData(buffer);
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      const normalized = (buffer[i] - 128) / 128;
      sum += normalized * normalized;
    }
    const rms = Math.sqrt(sum / buffer.length);
    return Math.min(1, rms * 2.8);
  }

  public getLevels(): AudioLevels {
    return {
      mic: this.readRms(this.micAnalyser, this.micBuffer),
      system: this.readRms(this.systemAnalyser, this.systemBuffer),
      master: this.readRms(this.masterAnalyser, this.masterBuffer),
    };
  }

  private disconnectMic(): void {
    try {
      this.micSource?.disconnect();
      this.micGain?.disconnect();
      this.micAnalyser?.disconnect();
    } catch {
      // Ignore already disconnected nodes
    }
    this.micSource = null;
    this.micGain = null;
    this.micAnalyser = null;
    this.micBuffer = null;
  }

  private disconnectSystem(): void {
    try {
      this.systemSource?.disconnect();
      this.systemGain?.disconnect();
      this.systemAnalyser?.disconnect();
    } catch {
      // Ignore already disconnected nodes
    }
    this.systemSource = null;
    this.systemGain = null;
    this.systemAnalyser = null;
    this.systemBuffer = null;
  }

  public destroy(): void {
    this.disconnectMic();
    this.disconnectSystem();
    try {
      this.masterGain?.disconnect();
      this.masterAnalyser?.disconnect();
    } catch {
      // Ignore
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.destination = null;
    this.masterGain = null;
    this.masterAnalyser = null;
    this.masterBuffer = null;
  }
}
