// Audio utilities for Gemini Live 16kHz PCM input, 24kHz PCM output, and UI chimes

export function downsampleTo16k(float32: Float32Array, inputSampleRate: number): Float32Array {
  if (!inputSampleRate || inputSampleRate === 16000) {
    return float32;
  }
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.max(1, Math.floor(float32.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += float32[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : float32[start] ?? 0;
  }
  return result;
}

export function float32ToPcm16Base64(float32: Float32Array, inputSampleRate = 16000): string {
  const samples = downsampleTo16k(float32, inputSampleRate);
  const int16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export class Pcm24kPlayer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private nextStartTime = 0;
  private activeSources: Set<AudioBufferSourceNode> = new Set();

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext({ sampleRate: 24000 });
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.connect(this.ctx.destination);
      this.nextStartTime = 0;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
  }

  public enqueuePcmBase64(base64: string, onEndAll?: () => void) {
    const ctx = this.ensureContext();
    const samples = base64Pcm16ToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (this.analyser) {
      source.connect(this.analyser);
    } else {
      source.connect(ctx.destination);
    }

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && onEndAll) {
        onEndAll();
      }
    };
    source.start(startAt);
  }

  public getOutputLevel(): number {
    if (!this.analyser || this.activeSources.size === 0) return 0;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i];
    }
    return Math.min(1, sum / (data.length * 140));
  }

  public isPlaying(): boolean {
    return this.activeSources.size > 0;
  }

  public stopAll() {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
  }

  public close() {
    this.stopAll();
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close();
    }
    this.ctx = null;
    this.analyser = null;
  }
}

let sharedFxCtx: AudioContext | null = null;

function getSharedFxContext(): AudioContext | null {
  try {
    if (!sharedFxCtx || sharedFxCtx.state === "closed") {
      sharedFxCtx = new AudioContext();
    }
    if (sharedFxCtx.state === "suspended") {
      void sharedFxCtx.resume();
    }
    return sharedFxCtx;
  } catch {
    return null;
  }
}

export function playRobotChime(kind: "wake" | "success" | "timer" | "tap") {
  try {
    const ctx = getSharedFxContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, gainPeak = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    if (kind === "wake") {
      playTone(520, now, 0.12);
      playTone(780, now + 0.09, 0.18);
    } else if (kind === "success") {
      playTone(587.33, now, 0.1);
      playTone(880, now + 0.08, 0.2);
    } else if (kind === "tap") {
      playTone(660, now, 0.09, 0.05);
    } else if (kind === "timer") {
      playTone(880, now, 0.16, 0.12);
      playTone(880, now + 0.22, 0.16, 0.12);
      playTone(1174.66, now + 0.44, 0.28, 0.12);
    }
  } catch {
    // ignore audio context restrictions
  }
}

export function playRobotMelody(style: "happy" | "calm" | "upbeat" = "happy") {
  try {
    const ctx = getSharedFxContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const scales: Record<"happy" | "calm" | "upbeat", Array<{ f: number; d: number }>> = {
      happy: [
        { f: 523.25, d: 0.22 },
        { f: 587.33, d: 0.22 },
        { f: 659.25, d: 0.28 },
        { f: 783.99, d: 0.28 },
        { f: 659.25, d: 0.22 },
        { f: 880.0, d: 0.35 },
        { f: 783.99, d: 0.45 },
      ],
      calm: [
        { f: 392.0, d: 0.35 },
        { f: 440.0, d: 0.35 },
        { f: 493.88, d: 0.4 },
        { f: 587.33, d: 0.5 },
        { f: 493.88, d: 0.4 },
        { f: 440.0, d: 0.55 },
      ],
      upbeat: [
        { f: 523.25, d: 0.16 },
        { f: 659.25, d: 0.16 },
        { f: 783.99, d: 0.18 },
        { f: 1046.5, d: 0.24 },
        { f: 783.99, d: 0.16 },
        { f: 880.0, d: 0.2 },
        { f: 1046.5, d: 0.36 },
      ],
    };

    const notes = scales[style];
    let cursor = now + 0.04;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === "calm" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(note.f, cursor);

      gain.gain.setValueAtTime(0.0001, cursor);
      gain.gain.exponentialRampToValueAtTime(0.075, cursor + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, cursor + note.d);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(cursor);
      osc.stop(cursor + note.d + 0.02);
      cursor += note.d * 0.92;
    }
  } catch {
    // ignore audio context restrictions
  }
}
