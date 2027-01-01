import towerBellUrl from '../assets/audio/tower-bell.m4a';
import { detectIsIOS } from './gravitySensor';

/**
 * Bulletproof 3-Tier Real-World Cathedral Bell Audio Engine:
 * - Tier 1 (iOS Safari / WeChat): Unlocked 4-voice HTML5 <audio playsinline> pool
 *   -> Uses iOS AVAudioSession Playback category (PLAYS EVEN WITH HARDWARE MUTE SWITCH ON!)
 *   -> Immune to Web Audio `interrupted` state and `decodeAudioData` failures
 * - Tier 1 (Desktop / Android): Pre-decoded Web Audio API AudioBufferSourceNode (<1ms precision)
 *   -> Automatic instant fallback to HTML5 <audio> pool if buffer not yet decoded or context suspended
 * - Tier 3 (Universal emergency fallback): Pure Web Audio synthesized bronze bell
 * Zero external CDN dependencies.
 */

type AudioStateListener = (state: AudioContextState | 'uninitialized') => void;

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: string;
  };
}

const AUDIO_POOL_SIZE = 4;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rawBellBytesPromise: Promise<ArrayBuffer | null> | null = null;
  private decodedBellBuffer: AudioBuffer | null = null;
  private decodePromise: Promise<AudioBuffer | null> | null = null;

  // 4-voice HTML5 <audio> pool for overlapping real cathedral bells (bypasses iOS mute switch!)
  private htmlPool: HTMLAudioElement[] = [];
  private htmlVoiceUnlocked: boolean[] = [];
  private htmlVoicePlayToken: number[] = [];
  private htmlPoolCursor = 0;
  private htmlPoolUnlocked = false;
  private readonly isIOS = detectIsIOS();

  private muted = false;
  private listeners = new Set<AudioStateListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      if (typeof fetch !== 'undefined') {
        void this.prefetchRawBell();
      }
      this.initHtmlPool();
    }
  }

  private initHtmlPool(): void {
    if (this.htmlPool.length > 0 || typeof Audio === 'undefined') return;
    for (let i = 0; i < AUDIO_POOL_SIZE; i++) {
      const el = new Audio(towerBellUrl);
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      this.htmlPool.push(el);
      this.htmlVoiceUnlocked.push(false);
      this.htmlVoicePlayToken.push(0);
    }
  }

  private prefetchRawBell(): Promise<ArrayBuffer | null> {
    if (this.rawBellBytesPromise) return this.rawBellBytesPromise;
    this.rawBellBytesPromise = fetch(towerBellUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    return this.rawBellBytesPromise;
  }

  private getAudioContextCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const w = window as WebkitWindow;
    return window.AudioContext ?? w.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) return null;

    const ctx = new Ctor();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-6, ctx.currentTime);
    compressor.knee.setValueAtTime(14, ctx.currentTime);
    compressor.ratio.setValueAtTime(3, ctx.currentTime);
    compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    compressor.release.setValueAtTime(0.25, ctx.currentTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0 : 0.96, ctx.currentTime);

    const dry = ctx.createGain();
    dry.gain.setValueAtTime(0.95, ctx.currentTime);

    const wet = ctx.createGain();
    wet.gain.setValueAtTime(0.14, ctx.currentTime);

    const reverb = ctx.createConvolver();
    reverb.buffer = this.createSubtleAirImpulse(ctx, 1.6, 2.6);

    dry.connect(compressor);
    reverb.connect(wet);
    wet.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.dryGain = dry;
    this.reverbNode = reverb;
    this.noiseBuffer = this.createStrikeNoiseBuffer(ctx);

    ctx.onstatechange = () => {
      this.notifyListeners();
    };

    return ctx;
  }

  private async ensureBellDecoded(): Promise<AudioBuffer | null> {
    if (this.decodedBellBuffer) return this.decodedBellBuffer;
    const ctx = this.ensureContext();
    if (!ctx) return null;

    if (!this.decodePromise) {
      this.decodePromise = (async () => {
        const raw = await this.prefetchRawBell();
        if (!raw) return null;
        try {
          const decoded = await ctx.decodeAudioData(raw.slice(0));
          this.decodedBellBuffer = decoded;
          return decoded;
        } catch {
          return null;
        }
      })();
    }
    return this.decodePromise;
  }

  private createSubtleAirImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, length, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.65 + white * 0.35;
        data[i] = lp * env * 0.45;
      }
    }
    return buffer;
  }

  private createStrikeNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.012);
    }
    return buffer;
  }

  private notifyListeners(): void {
    const state = this.getState();
    this.listeners.forEach((cb) => cb(state));
  }

  public subscribeState(cb: AudioStateListener): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  public getState(): AudioContextState | 'uninitialized' {
    if (this.htmlPoolUnlocked && (!this.ctx || this.ctx.state !== 'running')) {
      // On iOS, HTML5 audio pool remains playable even if AudioContext was interrupted
      return this.ctx ? this.ctx.state : 'running';
    }
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.96, now, 0.02);
    }
    for (const el of this.htmlPool) {
      el.muted = muted;
      if (muted) {
        try {
          el.pause();
        } catch {
          // Ignore pause errors
        }
      }
    }
  }

  /**
   * Synchronously unlocks BOTH HTML5 <audio> pool AND Web Audio API inside a direct user click.
   * Must be called BEFORE any async awaits or permission popups to preserve Safari gesture tokens!
   */
  public unlockAudio(playPreview = true): Promise<boolean> {
    if (typeof navigator !== 'undefined') {
      const nav = navigator as NavigatorWithAudioSession;
      if (nav.audioSession) {
        try {
          nav.audioSession.type = 'playback';
        } catch {
          // Ignore unsupported session type
        }
      }
    }

    this.initHtmlPool();

    // 1. Synchronously unlock every HTML5 <audio> voice inside the click gesture
    for (let i = 0; i < this.htmlPool.length; i++) {
      const el = this.htmlPool[i];
      try {
        if (i === 0 && playPreview && !this.muted) {
          // Voice 0 plays the real preview cathedral bell IMMEDIATELY on tap!
          this.htmlVoicePlayToken[i] += 1;
          el.muted = false;
          el.volume = 0.86;
          el.currentTime = 0;
          const p = el.play();
          if (p) {
            p.then(() => {
              this.htmlVoiceUnlocked[i] = true;
              this.htmlPoolUnlocked = true;
            }).catch(() => {
              // Fall back to Web Audio if HTML5 play fails
              this.playWebAudioFallbackPreview();
            });
          } else {
            this.htmlVoiceUnlocked[i] = true;
            this.htmlPoolUnlocked = true;
          }
          this.htmlPoolCursor = 1 % this.htmlPool.length;
        } else {
          // Silently unlock remaining overlapping pool voices without clobbering any real chime
          const unlockToken = this.htmlVoicePlayToken[i];
          el.muted = true;
          el.volume = 0.9;
          const p = el.play();
          if (p) {
            p.then(() => {
              this.htmlVoiceUnlocked[i] = true;
              this.htmlPoolUnlocked = true;
              if (this.htmlVoicePlayToken[i] === unlockToken) {
                el.pause();
                el.currentTime = 0;
                el.muted = this.muted;
              }
            }).catch(() => {
              if (this.htmlVoicePlayToken[i] === unlockToken) {
                el.muted = this.muted;
              }
            });
          }
        }
      } catch {
        // Non-fatal
      }
    }

    // 2. Synchronously create and resume Web Audio API inside the same gesture
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(this.htmlPoolUnlocked);

    const resumePromise =
      ctx.state !== 'running'
        ? ctx.resume().catch(() => undefined)
        : Promise.resolve();

    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Non-fatal
    }

    // Kick off non-blocking background AudioBuffer decode
    void this.ensureBellDecoded();

    return resumePromise.then(() => {
      this.notifyListeners();
      return (ctx.state as AudioContextState) === 'running' || this.htmlPoolUnlocked;
    });
  }

  private playWebAudioFallbackPreview(): void {
    if (this.muted) return;
    if (!this.playSampledWebAudioBell(0.84, 1.0)) {
      this.playFallbackSynthBell(196.0, 0.78, 4.4);
    }
  }

  /**
   * Call inside any secondary user click (PREVIEW, CHIME, etc.) to keep both audio pipelines warm.
   */
  public warmUpFromGesture(): void {
    if (this.ctx && this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => this.notifyListeners()).catch(() => undefined);
    }
    if (!this.decodedBellBuffer) {
      void this.ensureBellDecoded();
    }
    if (this.htmlPool.length > 0) {
      for (let i = 0; i < this.htmlPool.length; i++) {
        if (this.htmlVoiceUnlocked[i]) continue;
        const el = this.htmlPool[i];
        if (!el.paused) continue;
        try {
          const unlockToken = this.htmlVoicePlayToken[i];
          el.muted = true;
          const p = el.play();
          if (p) {
            p.then(() => {
              this.htmlVoiceUnlocked[i] = true;
              this.htmlPoolUnlocked = true;
              if (this.htmlVoicePlayToken[i] === unlockToken) {
                el.pause();
                el.currentTime = 0;
                el.muted = this.muted;
              }
            }).catch(() => {
              if (this.htmlVoicePlayToken[i] === unlockToken) {
                el.muted = this.muted;
              }
            });
          }
        } catch {
          // Ignore
        }
      }
    }
  }

  public async resumeIfNeeded(): Promise<boolean> {
    const ctx = this.ctx;
    if (!ctx) return this.htmlPoolUnlocked;
    if (ctx.state === 'running') return true;
    try {
      await ctx.resume();
      this.notifyListeners();
      return (ctx.state as AudioContextState) === 'running';
    } catch {
      this.notifyListeners();
      return this.htmlPoolUnlocked;
    }
  }

  private routeToOutput(node: AudioNode, sendReverb = true): void {
    if (this.dryGain) node.connect(this.dryGain);
    if (sendReverb && this.reverbNode) node.connect(this.reverbNode);
  }

  private playHtmlPoolBell(volume: number, onFail?: () => void): boolean {
    if (this.muted || this.htmlPool.length === 0) return false;

    // Prefer already-unlocked voices in round-robin order so we never hit an un-unlocked slot
    let chosenIdx = this.htmlPoolCursor % this.htmlPool.length;
    if (this.htmlPoolUnlocked) {
      for (let offset = 0; offset < this.htmlPool.length; offset++) {
        const candidate = (this.htmlPoolCursor + offset) % this.htmlPool.length;
        if (this.htmlVoiceUnlocked[candidate]) {
          chosenIdx = candidate;
          break;
        }
      }
    }
    const el = this.htmlPool[chosenIdx];
    this.htmlPoolCursor = (chosenIdx + 1) % this.htmlPool.length;
    this.htmlVoicePlayToken[chosenIdx] += 1;

    try {
      if (!el.paused) {
        el.pause();
      }
      el.muted = false;
      el.volume = Math.min(1, Math.max(0.05, volume));
      el.currentTime = 0;
      const p = el.play();
      if (p) {
        p.then(() => {
          this.htmlVoiceUnlocked[chosenIdx] = true;
          this.htmlPoolUnlocked = true;
        }).catch(() => {
          onFail?.();
        });
      }
      return true;
    } catch {
      onFail?.();
      return false;
    }
  }

  private playSampledWebAudioBell(gainLevel: number, playbackRate = 1.0): boolean {
    const ctx = this.ctx;
    const buffer = this.decodedBellBuffer;
    if (!ctx || !buffer) return false;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
      return false;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, now);

    src.connect(gain);
    this.routeToOutput(gain, true);
    src.start(now);
    return true;
  }

  /** Instant preview chime on CHIME tap (synchronous within gesture!) */
  public playPreviewBell(): void {
    if (this.muted) return;
    if (this.ctx && this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => undefined);
    }

    // Play immediately via HTML5 audio pool on iOS (bypasses mute switch!) or if Web Audio buffer not decoded yet
    if (this.isIOS || !this.decodedBellBuffer || this.ctx?.state !== 'running') {
      this.playHtmlPoolBell(0.86, () => {
        if (!this.playSampledWebAudioBell(0.86, 1.0)) {
          this.playFallbackSynthBell(196.0, 0.78, 4.4);
        }
      });
      return;
    }

    if (!this.playSampledWebAudioBell(0.86, 1.0)) {
      this.playHtmlPoolBell(0.86, () => this.playFallbackSynthBell(196.0, 0.78, 4.4));
    }
  }

  /**
   * Subtle mechanical timepiece escapement click for the final 10-second countdown.
   */
  public playTick(digit: number): void {
    if (this.muted) return;
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
      return;
    }

    const now = ctx.currentTime;
    const isFinalThree = digit <= 3;

    if (this.noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isFinalThree ? 2400 : 1850, now);
      bp.Q.setValueAtTime(3.2, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isFinalThree ? 0.26 : 0.18, now + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      click.connect(bp);
      bp.connect(g);
      this.routeToOutput(g, false);

      click.start(now);
      click.stop(now + 0.032);
    }

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(isFinalThree ? 520 : 420, now);
    body.frequency.exponentialRampToValueAtTime(160, now + 0.028);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(isFinalThree ? 0.1 : 0.068, now + 0.0015);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    body.connect(bodyGain);
    this.routeToOutput(bodyGain, false);
    body.start(now);
    body.stop(now + 0.04);
  }

  /**
   * Plays one strike of the real recorded cathedral bell for each of the 12 midnight grapes.
   * 3-tier zero-silence fallback guarantees sound on iPhone (even muted switch!), WeChat, Android & Desktop.
   */
  public playBell(index: number, isFinal = false): void {
    if (this.muted) return;
    const finalBell = isFinal || index === 11;
    const gainLevel = finalBell ? 1.0 : 0.88 + (index % 2 === 0 ? 0.03 : -0.02);

    if (this.isIOS) {
      // On iOS Safari / WeChat: HTML5 <audio> pool plays even with hardware silent switch ON
      const started = this.playHtmlPoolBell(gainLevel, () => {
        if (!this.playSampledWebAudioBell(gainLevel, 1.0)) {
          this.playFallbackSynthBell(196.0, finalBell ? 0.92 : 0.8, finalBell ? 5.2 : 4.2);
        }
      });
      if (started) return;
    }

    // Desktop & Android: prefer sample-accurate Web Audio buffer, fallback to HTML5 pool -> synth
    if (this.playSampledWebAudioBell(gainLevel, 1.0)) {
      return;
    }
    const htmlOk = this.playHtmlPoolBell(gainLevel, () => {
      this.playFallbackSynthBell(196.0, finalBell ? 0.92 : 0.8, finalBell ? 5.2 : 4.2);
    });
    if (!htmlOk) {
      this.playFallbackSynthBell(196.0, finalBell ? 0.92 : 0.8, finalBell ? 5.2 : 4.2);
    }
  }

  /**
   * Celebratory distant cathedral harmonic chime after the 12th grape finishes.
   */
  public playCelebration(): void {
    if (this.muted) return;
    if (this.ctx?.state === 'running' && this.decodedBellBuffer) {
      window.setTimeout(() => {
        if (!this.muted) this.playSampledWebAudioBell(0.28, 1.498);
      }, 120);
      window.setTimeout(() => {
        if (!this.muted) this.playSampledWebAudioBell(0.22, 2.0);
      }, 420);
      return;
    }
    // Gentle real bell echo via HTML pool if Web Audio wasn't running
    window.setTimeout(() => {
      if (!this.muted) this.playHtmlPoolBell(0.35);
    }, 140);
  }

  /** Emergency pure Web Audio bronze bell fallback */
  private playFallbackSynthBell(strikeFreq: number, velocity: number, decaySec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;

    const partials: Array<[number, number, number]> = [
      [0.5, 0.32, 1.25],
      [1.0, 0.34, 1.0],
      [1.189, 0.2, 0.72],
      [1.506, 0.14, 0.56],
      [2.0, 0.22, 0.42],
      [2.997, 0.08, 0.18],
    ];

    for (const [ratio, amp, decayRatio] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const d = decaySec * decayRatio;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(strikeFreq * ratio, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp * velocity, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + d);
      osc.connect(gain);
      this.routeToOutput(gain, true);
      osc.start(now);
      osc.stop(now + d + 0.05);
    }
  }
}

export const soundEngine = new SoundEngine();
