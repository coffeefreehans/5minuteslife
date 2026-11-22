// Pure Web Audio API procedural 4-stage ambient soundscape synthesizer
// Zero external audio files; safe unlock on user gesture; SSR/Node-safe.
import { clamp } from './math';

export type SoundStage = 1 | 2 | 3 | 4;

const STAGE_SCALES: Record<SoundStage, number[]> = {
  // Stage 1 (0-12): High pentatonic sine chimes (C5, D5, E5, G5, A5, C6)
  1: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  // Stage 2 (13-29): Warm mid-range major7 / pentatonic (C4, E4, G4, B4, D5, E5)
  2: [261.63, 329.63, 392.0, 493.88, 587.33, 659.25],
  // Stage 3 (30-59): Grounded, contemplative low-mid chords (A3, C4, E4, G4, A4)
  3: [220.0, 261.63, 329.63, 392.0, 440.0],
  // Stage 4 (60+ / Epilogue): Deep slow sine drones (C3, G3, A3, D4)
  4: [130.81, 196.0, 220.0, 293.66],
};

function createImpulseResponse(ctx: AudioContext, durationSec = 3.2, decay = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
  }
  return impulse;
}

export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private volume = 0.65;
  private stage: SoundStage = 1;
  private running = false;

  private targetGainValue(): number {
    return this.muted ? 0 : clamp(this.volume, 0, 1) * 0.24;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const convolver = ctx.createConvolver();
      convolver.buffer = createImpulseResponse(ctx, 3.2, 2.8);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1600;

      const compressor = ctx.createDynamicsCompressor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.targetGainValue();

      convolver.connect(filter);
      filter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.convolver = convolver;
      this.filter = filter;
      this.masterGain = masterGain;
    }

    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.targetGainValue(), now, 0.15);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(vol: number): void {
    this.volume = clamp(vol, 0, 1);
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.targetGainValue(), now, 0.12);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public static stageForAge(age: number, isDead = false): SoundStage {
    if (isDead || age >= 60) return 4;
    if (age >= 30) return 3;
    if (age >= 13) return 2;
    return 1;
  }

  public setStage(age: number, isDead = false): void {
    const nextStage = SoundscapeEngine.stageForAge(age, isDead);
    this.stage = nextStage;

    if (this.filter && this.ctx) {
      const cutoff =
        nextStage === 1 ? 2200 : nextStage === 2 ? 1600 : nextStage === 3 ? 850 : 520;
      this.filter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.6);
    }
  }

  public start(age = 0, isDead = false): void {
    this.unlock();
    this.setStage(age, isDead);
    if (this.running) return;
    this.running = true;

    this.playAmbientNote();
    this.timerId = setInterval(() => {
      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        this.playAmbientNote();
      }
    }, 3400);
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private playAmbientNote(): void {
    if (!this.ctx || !this.filter || !this.convolver || this.muted) return;
    const now = this.ctx.currentTime;
    const scale = STAGE_SCALES[this.stage];
    const freq = scale[Math.floor(Math.random() * scale.length)];

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = this.stage === 2 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const attack = this.stage === 4 ? 1.4 : this.stage === 3 ? 0.8 : 0.18;
    const release = this.stage === 4 ? 5.2 : this.stage === 3 ? 3.5 : 2.4;
    const peak = this.stage === 1 ? 0.22 : this.stage === 2 ? 0.18 : 0.25;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

    osc.connect(env);
    env.connect(this.convolver);
    env.connect(this.filter);

    osc.start(now);
    osc.stop(now + attack + release + 0.1);
  }

  public playChime(kind: 'birth' | 'decision' | 'milestone' | 'death'): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.filter || !this.convolver) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes =
      kind === 'birth'
        ? [523.25, 659.25, 783.99]
        : kind === 'milestone'
          ? [440.0, 554.37, 659.25]
          : kind === 'death'
            ? [220.0, 164.81, 130.81]
            : [392.0, 493.88];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const dur = kind === 'death' ? 3.4 : 1.5;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(this.convolver!);
      env.connect(this.filter!);

      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }
}

export const soundscape = new SoundscapeEngine();
