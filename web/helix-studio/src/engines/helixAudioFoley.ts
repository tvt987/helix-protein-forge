/**
 * Wave 19 Opt-In Procedural Web Audio Biophysics & Cryo-EM Foley Engine.
 *
 * - Muted by default (zero AudioContext created until user opts in via Sound pill).
 * - Synthesizes delicate molecular harmonic chime chords on ligand docking &
 *   low-energy fold lock + subtle cryo-lab ambient sheen using pure Web Audio API.
 * - Auto-silences on `tvt:pause-bg-webgl`, `document.hidden` (`visibilitychange`),
 *   Docs drawer open, or scene pause.
 * - Safe, zero-throw fallback in headless/SSR/non-WebAudio environments.
 */

import type { BiolabPhaseId } from './biolabActivityDirector';

export type FoleyCueType =
  | 'CRYO_SCAN'
  | 'LIGAND_DOCK'
  | 'HBOND_LOCK'
  | 'LEAD_VALIDATED'
  | 'STERIC_CLASH'
  | 'TOUR_STOP';

export interface HelixAudioFoleySnapshot {
  readonly enabled: boolean;
  readonly suspended: boolean;
  readonly supported: boolean;
  readonly contextState: string;
  readonly cueCount: number;
  readonly lastCue: FoleyCueType | null;
}

interface MinimalAudioParam {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  setTargetAtTime(target: number, startTime: number, timeConstant: number): unknown;
  cancelScheduledValues?(cancelTime: number): unknown;
}

interface MinimalAudioNode {
  connect(destination: MinimalAudioNode): unknown;
  disconnect?(): void;
}

interface MinimalGainNode extends MinimalAudioNode {
  readonly gain: MinimalAudioParam;
}

interface MinimalOscillatorNode extends MinimalAudioNode {
  type: OscillatorType;
  readonly frequency: MinimalAudioParam;
  start(when?: number): void;
  stop(when?: number): void;
}

interface MinimalBiquadFilterNode extends MinimalAudioNode {
  type: BiquadFilterType;
  readonly frequency: MinimalAudioParam;
  readonly Q: MinimalAudioParam;
}

export interface MinimalAudioContext {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: MinimalAudioNode;
  createOscillator(): MinimalOscillatorNode;
  createGain(): MinimalGainNode;
  createBiquadFilter(): MinimalBiquadFilterNode;
  resume?(): Promise<void> | void;
  suspend?(): Promise<void> | void;
  close?(): Promise<void> | void;
}

export type AudioContextFactory = () => MinimalAudioContext | null;

const DEFAULT_AMBIENT_GAIN = 0.022;
const MASTER_ACTIVE_GAIN = 0.28;
const TOUR_STOP_FREQS = [523.25, 587.33, 659.25, 783.99] as const;

function getDefaultAudioContextFactory(): AudioContextFactory {
  return () => {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: new () => MinimalAudioContext;
      webkitAudioContext?: new () => MinimalAudioContext;
    };
    const Ctor = win.AudioContext ?? win.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    try {
      return new Ctor();
    } catch {
      return null;
    }
  };
}

export function isWebAudioSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    AudioContext?: unknown;
    webkitAudioContext?: unknown;
  };
  return typeof win.AudioContext === 'function' || typeof win.webkitAudioContext === 'function';
}

export class HelixAudioFoley {
  private readonly factory: AudioContextFactory;
  private ctx: MinimalAudioContext | null = null;
  private masterGain: MinimalGainNode | null = null;
  private ambientGain: MinimalGainNode | null = null;
  private ambientOscA: MinimalOscillatorNode | null = null;
  private ambientOscB: MinimalOscillatorNode | null = null;
  private ambientLfo: MinimalOscillatorNode | null = null;
  private ambientLfoGain: MinimalGainNode | null = null;

  private enabled = false;
  private externalSuspended = false;
  private modalPaused = false;
  private docHidden = false;
  private disposed = false;
  private cueCount = 0;
  private lastCue: FoleyCueType | null = null;
  private lastCueAtMs = 0;
  private readonly supported: boolean;

  public constructor(factory?: AudioContextFactory) {
    this.factory = factory ?? getDefaultAudioContextFactory();
    this.supported = factory ? true : isWebAudioSupported();
    this.attachLifecycleListeners();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isAudible(): boolean {
    return (
      !this.disposed &&
      this.enabled &&
      !this.externalSuspended &&
      !this.modalPaused &&
      !this.docHidden &&
      this.ctx !== null
    );
  }

  public getSnapshot(): HelixAudioFoleySnapshot {
    return {
      enabled: this.enabled,
      suspended: this.externalSuspended || this.modalPaused || this.docHidden,
      supported: this.supported,
      contextState: this.ctx?.state ?? 'uninitialized',
      cueCount: this.cueCount,
      lastCue: this.lastCue,
    };
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) return false;
    if (!nextEnabled) {
      this.enabled = false;
      this.applyMasterGainState();
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applyMasterGainState();
    this.playCryoScanPulse();
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setSuspended(suspended: boolean): void {
    if (this.disposed) return;
    this.externalSuspended = suspended;
    this.applyMasterGainState();
  }

  public playPhaseCue(phase: BiolabPhaseId): void {
    switch (phase) {
      case 'CRYO_SCAN':
        this.playCryoScanPulse();
        break;
      case 'LIGAND_DOCK':
        this.playLigandDockChime();
        break;
      case 'HBOND_LOCK':
        this.playHBondLockChord();
        break;
      case 'LEAD_VALIDATED':
        this.playLeadValidatedChord();
        break;
    }
  }

  public playCryoScanPulse(): void {
    if (!this.canFireCue('CRYO_SCAN', 140)) return;
    // Delicate crystalline Cryo-EM glass ping (D5 -> A5 harmonic)
    this.triggerTone(587.33, 0, 0.42, 0.14, 'sine');
    this.triggerTone(880.0, 0.08, 0.48, 0.1, 'triangle');
  }

  public playLigandDockChime(): void {
    if (!this.canFireCue('LIGAND_DOCK', 180)) return;
    // Ascending Cmaj7 crystalline arpeggio for electrostatic pocket glide
    const freqs = [523.25, 659.25, 783.99, 987.77];
    for (let i = 0; i < freqs.length; i++) {
      this.triggerTone(freqs[i], i * 0.065, 0.72, 0.12 - i * 0.014, 'sine');
    }
  }

  public playHBondLockChord(): void {
    if (!this.canFireCue('HBOND_LOCK', 200)) return;
    // Low-energy fold lock luminous Dmaj9 molecular chime chord
    const freqs = [587.33, 739.99, 880.0, 1108.73, 1318.51];
    for (let i = 0; i < freqs.length; i++) {
      this.triggerTone(
        freqs[i],
        i * 0.045,
        0.96,
        0.11 - i * 0.012,
        i % 2 === 0 ? 'sine' : 'triangle',
      );
    }
  }

  public playLeadValidatedChord(): void {
    if (!this.canFireCue('LEAD_VALIDATED', 200)) return;
    // Warm resonant emerald stability chord (G4 + D5 + B5 + F#6 shimmer)
    const freqs = [392.0, 587.33, 987.77, 1479.98];
    for (let i = 0; i < freqs.length; i++) {
      this.triggerTone(freqs[i], i * 0.055, 1.12, 0.1 - i * 0.014, 'sine');
    }
  }

  public playStericClashAlert(): void {
    if (!this.canFireCue('STERIC_CLASH', 220)) return;
    // Soft muted clinical warning pulse (low minor-second damping, never harsh)
    this.triggerTone(196.0, 0, 0.24, 0.11, 'triangle');
    this.triggerTone(207.65, 0.02, 0.22, 0.09, 'triangle');
  }

  public playTourStopCue(stopIndex: number): void {
    if (!this.canFireCue('TOUR_STOP', 140)) return;
    const idx =
      ((Math.floor(stopIndex) % TOUR_STOP_FREQS.length) + TOUR_STOP_FREQS.length) %
      TOUR_STOP_FREQS.length;
    const base = TOUR_STOP_FREQS[idx];
    this.triggerTone(base, 0, 0.45, 0.11, 'sine');
    this.triggerTone(base * 1.5, 0.055, 0.52, 0.07, 'sine');
  }

  private canFireCue(type: FoleyCueType, minGapMs: number): boolean {
    if (!this.isAudible()) return false;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.lastCue === type && nowMs - this.lastCueAtMs < minGapMs) {
      return false;
    }
    this.lastCue = type;
    this.lastCueAtMs = nowMs;
    this.cueCount += 1;
    return true;
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx && this.masterGain && this.ambientGain) {
      return true;
    }
    try {
      const ctx = this.factory();
      if (!ctx) return false;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      // Subtle cryo-lab ambient sheen: warm lowpass filtered fifth drone + slow breathing LFO
      const ambientFilter = ctx.createBiquadFilter();
      ambientFilter.type = 'lowpass';
      ambientFilter.frequency.setValueAtTime(640, ctx.currentTime);
      ambientFilter.Q.setValueAtTime(0.9, ctx.currentTime);

      const ambientGain = ctx.createGain();
      ambientGain.gain.setValueAtTime(DEFAULT_AMBIENT_GAIN, ctx.currentTime);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(110.0, ctx.currentTime);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(164.81, ctx.currentTime);

      const oscBGain = ctx.createGain();
      oscBGain.gain.setValueAtTime(0.32, ctx.currentTime);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.18, ctx.currentTime);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.006, ctx.currentTime);

      lfo.connect(lfoGain);
      lfoGain.connect(ambientGain);
      oscA.connect(ambientFilter);
      oscB.connect(oscBGain);
      oscBGain.connect(ambientFilter);
      ambientFilter.connect(ambientGain);
      ambientGain.connect(master);

      oscA.start(ctx.currentTime);
      oscB.start(ctx.currentTime);
      lfo.start(ctx.currentTime);

      this.ctx = ctx;
      this.masterGain = master;
      this.ambientGain = ambientGain;
      this.ambientOscA = oscA;
      this.ambientOscB = oscB;
      this.ambientLfo = lfo;
      this.ambientLfoGain = lfoGain;
      return true;
    } catch {
      return false;
    }
  }

  private triggerTone(
    freqHz: number,
    delaySec: number,
    durationSec: number,
    peakGain: number,
    waveform: OscillatorType,
  ): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    try {
      const start = ctx.currentTime + Math.max(0, delaySec);
      const attackEnd = start + 0.022;
      const stopAt = start + Math.max(0.08, durationSec);

      const osc = ctx.createOscillator();
      osc.type = waveform;
      osc.frequency.setValueAtTime(freqHz, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3600, freqHz * 2.6), start);
      filter.Q.setValueAtTime(1.1, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peakGain, attackEnd);
      env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      osc.connect(filter);
      filter.connect(env);
      env.connect(master);

      osc.start(start);
      osc.stop(stopAt + 0.02);
    } catch {
      // Defensive catch for mock or restricted audio backends
    }
  }

  private applyMasterGainState(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const shouldPlay = this.isAudible();
    const now = ctx.currentTime;
    try {
      if (shouldPlay) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          void Promise.resolve(ctx.resume()).catch(() => undefined);
        }
        master.gain.setTargetAtTime(MASTER_ACTIVE_GAIN, now, 0.06);
      } else {
        master.gain.setTargetAtTime(0.0001, now, 0.04);
        if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void Promise.resolve(ctx.suspend()).catch(() => undefined);
        }
      }
    } catch {
      // Defensive fallback
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.docHidden = document.hidden;
    this.applyMasterGainState();
  };

  private readonly handleModalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean } | boolean>).detail;
    this.modalPaused = typeof detail === 'boolean' ? detail : Boolean(detail && detail.paused);
    this.applyMasterGainState();
  };

  private attachLifecycleListeners(): void {
    if (typeof document !== 'undefined') {
      this.docHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause as EventListener);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause as EventListener);
    }

    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      this.ambientLfo?.stop();
      this.ambientOscA?.disconnect?.();
      this.ambientOscB?.disconnect?.();
      this.ambientLfo?.disconnect?.();
      this.ambientLfoGain?.disconnect?.();
      this.ambientGain?.disconnect?.();
      this.masterGain?.disconnect?.();
    } catch {
      // Ignore cleanup errors on stopped nodes
    }

    if (this.ctx && typeof this.ctx.close === 'function') {
      void Promise.resolve(this.ctx.close()).catch(() => undefined);
    }

    this.ambientOscA = null;
    this.ambientOscB = null;
    this.ambientLfo = null;
    this.ambientLfoGain = null;
    this.ambientGain = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
