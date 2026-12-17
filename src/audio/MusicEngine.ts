export type MusicTrack = 'off' | 'bureaucracy' | 'overload' | 'finale';

const MASTER_VOLUME = 0.22;

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

/** 官僚低音循环（D 小调 / 弗里吉亚）：D2-D2-A1-Bb1-D2-D2-C2-A1 */
const BUREAUCRACY_BASS: number[] = [38, 38, 33, 34, 38, 38, 36, 33];

/** 极简主旋律：D4-F4-Eb4-D4 ... Ab4(三全音) ... A4-Ab4-D4 */
const BUREAUCRACY_MELODY: (number | null)[] = [
  62, null, 65, null, 63, null, 62, null,
  null, null, 68, null, 65, null, null, null,
  62, null, 65, null, 63, null, 65, null,
  null, null, 69, null, 68, null, null, null,
];

/** 过载：八度跳跃锯齿低音（D 小调 / 减七） */
const OVERLOAD_BASS: number[] = [
  38, 50, 38, 50, 38, 50, 41, 53,
  44, 56, 44, 56, 47, 59, 48, 60,
];

/** 过载：减七和弦高速琶音循环 D-F-Ab-B-D-Ab-A-F */
const OVERLOAD_ARP: number[] = [62, 65, 68, 71, 74, 71, 68, 65];

/** 终幕：D1 -> Bb0 -> G1 -> A1 */
const FINALE_ROOTS: number[] = [26, 22, 31, 33];

/** 终幕：四段和弦琶音（Dm9 / Bbmaj9 / Gm7 / A7#5） */
const FINALE_ARP: number[][] = [
  [50, 57, 60, 64],
  [46, 53, 57, 60],
  [43, 50, 53, 58],
  [45, 52, 57, 61],
];

/** 终幕：悲壮小调九和弦主旋律（D5-F5-A5-Bb5-D6-G5-A5-E5） */
const FINALE_MELODY: (number | null)[] = [
  74, null, null, null, 77, null, null, null,
  82, null, null, null, 81, null, null, null,
  79, null, null, null, 82, null, null, null,
  81, null, null, null, 76, null, null, null,
];

interface ToneOptions {
  type: OscillatorType;
  freq: number;
  time: number;
  dur: number;
  gain: number;
  detune?: number;
  filterHz?: number;
  filterQ?: number;
  attack?: number;
  sweepTo?: number;
  sweepDur?: number;
}

interface NoiseOptions {
  time: number;
  dur: number;
  gain: number;
  filterHz?: number;
  filterType?: BiquadFilterType;
  q?: number;
}

export class MusicEngine {
  private readonly ctx: AudioContext;
  private readonly musicGain: GainNode;
  private readonly noiseBuffer: AudioBuffer | null;
  private track: MusicTrack = 'off';
  private timer: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  private day = 1;
  private san = 100;
  private creep = 0;
  private disposed = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    try {
      this.musicGain.connect(destination);
    } catch {
      /* 忽略总线连接异常 */
    }
    this.noiseBuffer = this.buildNoiseBuffer();
  }

  public setTrack(track: MusicTrack): void {
    if (this.disposed || track === this.track) return;
    this.track = track;
    this.step = 0;
    this.clearTimer();
    if (track === 'off') {
      this.fadeMaster(0, 0.18);
      return;
    }
    this.fadeMaster(MASTER_VOLUME, 0.16);
    this.nextStepTime = this.ctx.currentTime + 0.08;
    try {
      this.timer = window.setInterval(() => this.tick(), 50);
    } catch {
      this.timer = null;
    }
    this.tick();
  }

  public setProgression(day: number, san: number): void {
    this.day = clamp(Math.round(day), 1, 7);
    this.san = clamp(san, 0, 100);
    const daySkew = clamp((this.day - 1) / 6, 0, 1);
    const sanSkew = clamp((50 - this.san) / 50, 0, 1);
    this.creep = clamp(daySkew * 0.45 + sanSkew * 0.75, 0, 1);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimer();
    this.track = 'off';
    this.fadeMaster(0, 0.12);
    try {
      window.setTimeout(() => {
        try {
          this.musicGain.disconnect();
        } catch {
          /* ignore */
        }
      }, 240);
    } catch {
      /* ignore */
    }
  }

  private fadeMaster(target: number, fade: number): void {
    try {
      const now = this.ctx.currentTime;
      const param = this.musicGain.gain;
      const current = Math.max(0.0001, param.value);
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
      param.linearRampToValueAtTime(Math.max(0, target), now + fade);
    } catch {
      /* ignore */
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      try {
        window.clearInterval(this.timer);
      } catch {
        /* ignore */
      }
      this.timer = null;
    }
  }

  private buildNoiseBuffer(): AudioBuffer | null {
    try {
      const rate = this.ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * 0.5));
      const buffer = this.ctx.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return buffer;
    } catch {
      return null;
    }
  }

  private currentStepDur(): number {
    switch (this.track) {
      case 'bureaucracy':
        return 60 / 98 / 4;
      case 'overload':
        return 60 / 152 / 4;
      case 'finale':
        return 60 / 78 / 4;
      default:
        return 0.15;
    }
  }

  private tick(): void {
    if (this.disposed || this.track === 'off') return;
    try {
      const now = this.ctx.currentTime;
      if (this.nextStepTime < now) this.nextStepTime = now + 0.05;
      const horizon = now + 0.12;
      const dur = this.currentStepDur();
      let guard = 0;
      while (this.nextStepTime < horizon && guard < 64) {
        this.scheduleStep(this.step, this.nextStepTime);
        this.step += 1;
        this.nextStepTime += dur;
        guard += 1;
      }
    } catch {
      /* ignore scheduling errors */
    }
  }

  private scheduleStep(step: number, time: number): void {
    switch (this.track) {
      case 'bureaucracy':
        this.scheduleBureaucracy(step, time);
        break;
      case 'overload':
        this.scheduleOverload(step, time);
        break;
      case 'finale':
        this.scheduleFinale(step, time);
        break;
      default:
        break;
    }
  }

  private tone(o: ToneOptions): void {
    if (this.disposed) return;
    try {
      const t = Math.max(o.time, this.ctx.currentTime);
      const atk = o.attack ?? 0.005;
      const end = t + Math.max(atk + 0.02, o.dur);
      const osc = this.ctx.createOscillator();
      osc.type = o.type;
      osc.frequency.setValueAtTime(Math.max(1, o.freq), t);
      if (o.detune !== undefined) osc.detune.setValueAtTime(o.detune, t);
      if (o.sweepTo !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.sweepTo), t + (o.sweepDur ?? o.dur));
      }
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      gain.connect(this.musicGain);
      let head: AudioNode = osc;
      if (o.filterHz !== undefined) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(o.filterHz, t);
        filter.Q.setValueAtTime(o.filterQ ?? 0.7, t);
        osc.connect(filter);
        head = filter;
      }
      head.connect(gain);
      osc.start(t);
      osc.stop(end + 0.03);
      osc.onended = (): void => {
        try {
          osc.disconnect();
          head.disconnect();
          gain.disconnect();
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore node errors */
    }
  }

  private noise(o: NoiseOptions): void {
    if (this.disposed || this.noiseBuffer === null) return;
    try {
      const t = Math.max(o.time, this.ctx.currentTime);
      const end = t + Math.max(0.02, o.dur);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      gain.connect(this.musicGain);
      let head: AudioNode = src;
      if (o.filterHz !== undefined) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = o.filterType ?? 'bandpass';
        filter.frequency.setValueAtTime(o.filterHz, t);
        filter.Q.setValueAtTime(o.q ?? 1, t);
        src.connect(filter);
        head = filter;
      }
      head.connect(gain);
      src.start(t, Math.random() * 0.4);
      src.stop(end + 0.03);
      src.onended = (): void => {
        try {
          src.disconnect();
          head.disconnect();
          gain.disconnect();
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore node errors */
    }
  }

  private kick(time: number, gain: number, dur: number): void {
    this.tone({
      type: 'sine', freq: 165, sweepTo: 44, sweepDur: dur * 0.8,
      time, dur, gain, attack: 0.002,
    });
  }

  private timpani(time: number): void {
    this.tone({ type: 'sine', freq: 96, sweepTo: 38, sweepDur: 0.42, time, dur: 1.1, gain: 0.55, attack: 0.004 });
    this.tone({ type: 'triangle', freq: 62, sweepTo: 30, sweepDur: 0.3, time, dur: 0.7, gain: 0.22, attack: 0.004 });
    this.noise({ time, dur: 0.16, gain: 0.09, filterHz: 220, filterType: 'lowpass', q: 0.9 });
  }

  private scheduleBureaucracy(step: number, time: number): void {
    const sd = this.currentStepDur();
    const s = step % 32;
    if (s % 2 === 0) {
      const midi = BUREAUCRACY_BASS[(s / 2) % BUREAUCRACY_BASS.length];
      this.tone({ type: 'triangle', freq: midiToFreq(midi), time, dur: sd * 1.95, gain: 0.3 });
    }
    const mel = BUREAUCRACY_MELODY[s];
    if (mel !== null) {
      const cents = this.creep * 15 * (s % 8 < 4 ? 1 : -1);
      this.tone({
        type: 'square', freq: midiToFreq(mel), time, dur: sd * 1.7, gain: 0.105,
        detune: cents, filterHz: 1800, filterQ: 0.6, attack: 0.008,
      });
    }
    if (s % 4 === 0) {
      this.noise({
        time, dur: sd * 0.6, gain: s % 8 === 0 ? 0.05 : 0.028,
        filterHz: 3400, filterType: 'bandpass', q: 1.4,
      });
    }
    if (this.creep > 0.18 && (s === 11 || s === 27) && Math.random() < this.creep * 0.65) {
      const ghost = 84 + Math.floor(Math.random() * 6);
      this.tone({
        type: 'triangle', freq: midiToFreq(ghost), time, dur: sd * 3.4, gain: 0.05,
        detune: this.creep * 24, filterHz: 2800, attack: 0.05,
      });
    }
  }

  private scheduleOverload(step: number, time: number): void {
    const sd = this.currentStepDur();
    const s = step % 16;
    this.tone({
      type: 'sawtooth', freq: midiToFreq(OVERLOAD_BASS[s]), time, dur: sd * 0.85,
      gain: 0.19, filterHz: 1500, filterQ: 1.6,
    });
    if (s % 2 === 1) {
      const arp = OVERLOAD_ARP[Math.floor(s / 2)];
      this.tone({
        type: 'square', freq: midiToFreq(arp), time, dur: sd * 0.8,
        gain: 0.08, filterHz: 3600, filterQ: 0.7,
      });
      this.noise({ time, dur: sd * 0.35, gain: 0.045, filterHz: 7000, filterType: 'highpass', q: 0.7 });
    }
    if (s % 4 === 0 || s === 14) this.kick(time, s === 0 ? 0.5 : 0.38, 0.13);
    if (s % 4 === 2) {
      this.noise({ time, dur: sd * 1.3, gain: 0.15, filterHz: 1900, filterType: 'bandpass', q: 0.9 });
    }
  }

  private scheduleFinale(step: number, time: number): void {
    const sd = this.currentStepDur();
    const s = step % 32;
    const seg = Math.floor(s / 8);
    const pos = s % 8;
    const root = FINALE_ROOTS[seg];
    if (pos === 0) {
      this.tone({ type: 'triangle', freq: midiToFreq(root), time, dur: sd * 7.9, gain: 0.34, attack: 0.06 });
      this.tone({
        type: 'square', freq: midiToFreq(root), time, dur: sd * 7.5,
        gain: 0.055, filterHz: 300, filterQ: 0.8, attack: 0.1,
      });
    }
    if (pos === 4) {
      this.tone({ type: 'triangle', freq: midiToFreq(root + 7), time, dur: sd * 3.9, gain: 0.19, attack: 0.05 });
      this.tone({ type: 'sine', freq: midiToFreq(root + 19), time, dur: sd * 3.6, gain: 0.06, attack: 0.05 });
    }
    if (pos % 2 === 0) {
      const note = FINALE_ARP[seg][pos / 2];
      this.tone({
        type: 'square', freq: midiToFreq(note), time, dur: sd * 1.9,
        gain: 0.06, detune: -7, filterHz: 2500, attack: 0.02,
      });
      this.tone({
        type: 'triangle', freq: midiToFreq(note + 12), time, dur: sd * 1.9,
        gain: 0.05, detune: 9, attack: 0.02,
      });
    }
    const mel = FINALE_MELODY[s];
    if (mel !== null) {
      this.tone({
        type: 'square', freq: midiToFreq(mel), time, dur: sd * 4.2,
        gain: 0.075, detune: -9, filterHz: 3000, filterQ: 0.6, attack: 0.035,
      });
      this.tone({
        type: 'square', freq: midiToFreq(mel), time, dur: sd * 4.2,
        gain: 0.055, detune: 11, filterHz: 3000, filterQ: 0.6, attack: 0.035,
      });
    }
    if (s === 0 || s === 16) this.timpani(time);
  }
}