/**
 * src/audio/SoundEngine.ts
 *
 * 《最后的会计师 / The Last Accountant》
 * 纯 Web Audio API 程序化合成音效引擎（零外部音频资源，单文件、可离线运行）。
 *
 * 设计要点：
 *  - 单例 AudioContext，首次 unlock() 时创建/恢复（浏览器自动播放策略）。
 *  - 所有一次性音效都经过：瞬时包络起音（避免 click/pop）+ 指数衰减 + 节点自动安全释放。
 *  - 环境音为长生命周期节点集，切模式时统一淡出并停止，避免内存泄漏。
 *  - 全部使用 try/catch 包裹节点创建，避免在异常环境中抛出。
 */

import { MusicEngine, MusicTrack } from './MusicEngine';

export type { MusicTrack };
export type AmbienceMode = 'off' | 'room' | 'overload' | 'finale' | 'gas';

interface AmbienceLayer {
  /** 立即停止并释放所有节点（fadeSeconds 为 ≤ 0 时立刻停止） */
  stop(fadeSeconds: number): void;
}

/** 常数：指数衰减目标值（Web Audio 不允许目标为 0） */
const EPS = 0.0001;

export class SoundEngine {
  private ctx: AudioContext | null = null;

  /** 所有音频的最终汇合点与独立音乐/音效总线 */
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private musicMuted = false;
  private sfxMuted = false;

  private ambienceMode: AmbienceMode = 'off';
  private ambienceLayer: AmbienceLayer | null = null;
  private music: MusicEngine | null = null;
  private musicTrack: MusicTrack = 'off';
  private musicDay = 1;
  private musicSan = 100;

  // 复用的白噪声缓冲（懒加载）
  private noiseBuffer: AudioBuffer | null = null;

  private readonly targetSampleRateHint = 44100;

  /** 兼容不同浏览器的 AudioContext 构造器 */
  private static getAudioContextCtor(): typeof AudioContext | null {
    const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
    const g =
      typeof globalThis !== 'undefined'
        ? (globalThis as unknown as Record<string, unknown>)
        : null;

    const candidates: unknown[] = [
      w?.['AudioContext'],
      w?.['webkitAudioContext'],
      g?.['AudioContext'],
      g?.['webkitAudioContext'],
    ];

    for (const c of candidates) {
      if (typeof c === 'function') {
        return c as typeof AudioContext;
      }
    }
    return null;
  }

  /**
   * 在用户首次交互时调用，创建或恢复 AudioContext。
   * 若已存在且为 suspended 状态，则恢复。
   */
  public unlock(): void {
    try {
      const Ctor = SoundEngine.getAudioContextCtor();
      if (!Ctor) {
        return; // 环境不支持 Web Audio
      }

      if (!this.ctx) {
        const ctx = new Ctor();
        this.ctx = ctx;

        const master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
        this.masterGain = master;

        const musicBus = ctx.createGain();
        musicBus.gain.value = this.musicMuted ? 0 : 1;
        musicBus.connect(master);
        this.musicGain = musicBus;

        const sfxBus = ctx.createGain();
        sfxBus.gain.value = this.sfxMuted ? 0 : 1;
        sfxBus.connect(master);
        this.sfxGain = sfxBus;

        this.music = new MusicEngine(ctx, musicBus);
        this.music.setProgression(this.musicDay, this.musicSan);
        if (this.musicTrack !== 'off') {
          this.music.setTrack(this.musicTrack);
        }

        // 若此前在未解锁时请求过环境音，这里补上
        if (this.ambienceMode !== 'off') {
          const mode = this.ambienceMode;
          this.ambienceMode = 'off';
          this.setAmbience(mode);
        }
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* 忽略：可能在非用户手势下被拒绝 */
        });
      }
    } catch {
      /* 忽略：环境不支持 */
    }
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (this.ctx && this.musicGain) {
      try {
        const now = this.ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
      } catch {
        /* 忽略 */
      }
    }
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (this.ctx && this.sfxGain) {
      try {
        const now = this.ctx.currentTime;
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
      } catch {
        /* 忽略 */
      }
    }
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public setMuted(muted: boolean): void {
    this.setMusicMuted(muted);
    this.setSfxMuted(muted);
  }

  public isMuted(): boolean {
    return this.musicMuted && this.sfxMuted;
  }

  public setMusic(track: MusicTrack, day: number, san: number): void {
    this.musicTrack = track;
    this.musicDay = day;
    this.musicSan = san;
    if (this.music) {
      this.music.setProgression(day, san);
      this.music.setTrack(track);
    }
  }

  public dispose(): void {
    try {
      this.music?.dispose();
      this.music = null;
      this.ambienceLayer?.stop(0.05);
    } catch {
      /* 忽略 */
    }
    this.ambienceLayer = null;
    this.ambienceMode = 'off';

    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close().catch(() => {
          /* 忽略 */
        });
      }
    } catch {
      /* 忽略 */
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
  }

  // ---------------------------------------------------------------------------
  // 内部工具
  // ---------------------------------------------------------------------------

  private ensureReady(): AudioContext | null {
    if (!this.ctx) {
      this.unlock();
    }
    const ctx = this.ctx;
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        /* 忽略 */
      });
    }
    return ctx;
  }

  private getMaster(ctx: AudioContext): GainNode {
    if (this.sfxGain) return this.sfxGain;
    const master = this.masterGain ?? ctx.createGain();
    if (!this.masterGain) {
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      this.masterGain = master;
    }
    const sfx = ctx.createGain();
    sfx.gain.value = this.sfxMuted ? 0 : 1;
    sfx.connect(master);
    this.sfxGain = sfx;
    return sfx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;

    const length = Math.max(1, Math.floor(ctx.sampleRate * 2));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // 简单可重复的白噪声
    let seed = 0x1234567;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      // 转换为 [-1, 1)
      data[i] = (seed / 0x100000000) * 2 - 1;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private makeNoiseSource(ctx: AudioContext, loop = true, offset?: number): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = loop;
    if (offset !== undefined) {
      // 支持循环噪声的相位偏移
      try {
        src.loopStart = 0;
        src.loopEnd = src.buffer ? src.buffer.duration : 0;
      } catch {
        /* 忽略 */
      }
    }
    return src;
  }

  /**
   * 一次性音效的公共创建封装：
   *   gain 参数：启动包络从 0 → peak → 指数衰减到 EPS。
   * 返回 gain 节点，供调用方连接其音源。
   */
  private createEnvelope(
    ctx: AudioContext,
    out: AudioNode,
    startTime: number,
    peakGain: number,
    attack: number,
    decay: number,
  ): GainNode {
    const g = ctx.createGain();
    const safeAttack = Math.max(0.001, attack);
    const safeDecay = Math.max(0.005, decay);
    const atkEnd = startTime + safeAttack;
    const stopTime = atkEnd + safeDecay;

    g.gain.setValueAtTime(EPS, startTime);
    g.gain.exponentialRampToValueAtTime(Math.max(EPS * 2, peakGain), atkEnd);
    g.gain.exponentialRampToValueAtTime(EPS, stopTime);

    g.connect(out);

    // 到期自动断开连接，避免泄漏
    const delayMs = Math.max(50, Math.ceil((stopTime - ctx.currentTime + 0.15) * 1000));
    window.setTimeout(() => {
      try {
        g.disconnect();
      } catch {
        /* 忽略 */
      }
    }, delayMs);
    return g;
  }

  private safeStart(node: AudioScheduledSourceNode, when: number, duration?: number): void {
    try {
      if (duration !== undefined) {
        node.start(when);
        node.stop(when + duration + 0.05);
      } else {
        node.start(when);
      }
    } catch {
      /* 忽略：重复启动 */
    }
  }

  private safeStop(node: AudioScheduledSourceNode, when: number): void {
    try {
      node.stop(when);
    } catch {
      /* 忽略 */
    }
  }

  // ---------------------------------------------------------------------------
  // 环境音
  // ---------------------------------------------------------------------------

  public setAmbience(mode: AmbienceMode): void {
    if (mode === this.ambienceMode) return;

    // 停止旧环境音
    if (this.ambienceLayer) {
      try {
        this.ambienceLayer.stop(0.25);
      } catch {
        /* 忽略 */
      }
      this.ambienceLayer = null;
    }

    this.ambienceMode = mode;

    if (mode === 'off') return;

    const ctx = this.ensureReady();
    if (!ctx) return;

    try {
      const layer = this.buildAmbience(ctx, mode);
      this.ambienceLayer = layer;
    } catch {
      this.ambienceLayer = null;
    }
  }

  private buildAmbience(ctx: AudioContext, mode: AmbienceMode): AmbienceLayer {
    const master = this.getMaster(ctx);
    const now = ctx.currentTime;
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];

    const disposeAll = (fadeSeconds: number): void => {
      const stopAt = ctx.currentTime + Math.max(0, fadeSeconds);
      for (const s of sources) {
        this.safeStop(s, stopAt + 0.02);
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* 忽略 */
        }
      }
    };

    if (mode === 'room') {
      // 微弱 50Hz + 100Hz 灯管嗡鸣 + 极低通风白噪
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(EPS, now);
      bus.gain.setTargetAtTime(0.6, now, 0.4);
      bus.connect(master);
      nodes.push(bus);

      const hum50 = ctx.createOscillator();
      hum50.type = 'sine';
      hum50.frequency.value = 50;
      const hum50G = ctx.createGain();
      hum50G.gain.value = 0.12;
      hum50.connect(hum50G).connect(bus);
      sources.push(hum50);
      nodes.push(hum50G);

      const hum100 = ctx.createOscillator();
      hum100.type = 'sine';
      hum100.frequency.value = 100;
      const hum100G = ctx.createGain();
      hum100G.gain.value = 0.055;
      hum100.connect(hum100G).connect(bus);
      sources.push(hum100);
      nodes.push(hum100G);

      const hum150 = ctx.createOscillator();
      hum150.type = 'triangle';
      hum150.frequency.value = 150;
      const hum150G = ctx.createGain();
      hum150G.gain.value = 0.02;
      hum150.connect(hum150G).connect(bus);
      sources.push(hum150);
      nodes.push(hum150G);

      // 通风白噪
      const noise = this.makeNoiseSource(ctx, true);
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 620;
      noiseFilter.Q.value = 0.6;
      const noiseG = ctx.createGain();
      noiseG.gain.value = 0.015;
      noise.connect(noiseFilter).connect(noiseG).connect(bus);
      sources.push(noise);
      nodes.push(noiseFilter, noiseG);

      // 缓慢 LFO 调整哼鸣音量，避免机械重复感
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.07;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 0.02;
      lfo.connect(lfoG).connect(hum50G.gain);
      sources.push(lfo);
      nodes.push(lfoG);

      for (const s of sources) this.safeStart(s, now);

      return { stop: disposeAll };
    }

    if (mode === 'overload') {
      // 急促焦虑的低频脉冲 + 刺耳电流干扰
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(EPS, now);
      bus.gain.setTargetAtTime(0.55, now, 0.25);
      bus.connect(master);
      nodes.push(bus);

      // 低频脉冲（约 7Hz 调幅）
      const pulseOsc = ctx.createOscillator();
      pulseOsc.type = 'sawtooth';
      pulseOsc.frequency.value = 62;
      const pulseFilter = ctx.createBiquadFilter();
      pulseFilter.type = 'lowpass';
      pulseFilter.frequency.value = 180;
      pulseFilter.Q.value = 4;
      const pulseG = ctx.createGain();
      pulseG.gain.value = 0.06;

      const pulseLfo = ctx.createOscillator();
      pulseLfo.type = 'square';
      pulseLfo.frequency.value = 7.2;
      const pulseLfoG = ctx.createGain();
      pulseLfoG.gain.value = 0.06;
      pulseLfo.connect(pulseLfoG).connect(pulseG.gain);

      pulseOsc.connect(pulseFilter).connect(pulseG).connect(bus);
      sources.push(pulseOsc, pulseLfo);
      nodes.push(pulseFilter, pulseG, pulseLfoG);

      // 刺耳电流干扰：高频噪声 + 带通 + 慢扫
      const zNoise = this.makeNoiseSource(ctx, true);
      const zFilter = ctx.createBiquadFilter();
      zFilter.type = 'bandpass';
      zFilter.frequency.value = 3200;
      zFilter.Q.value = 12;
      const zG = ctx.createGain();
      zG.gain.value = 0.028;
      zNoise.connect(zFilter).connect(zG).connect(bus);
      sources.push(zNoise);
      nodes.push(zFilter, zG);

      const sweep = ctx.createOscillator();
      sweep.type = 'sine';
      sweep.frequency.value = 0.6;
      const sweepG = ctx.createGain();
      sweepG.gain.value = 1400;
      sweep.connect(sweepG).connect(zFilter.frequency);
      sources.push(sweep);
      nodes.push(sweepG);

      for (const s of sources) this.safeStart(s, now);

      return { stop: disposeAll };
    }

    if (mode === 'finale') {
      // 深邃宏大的数据中心低频轰鸣
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(EPS, now);
      bus.gain.setTargetAtTime(0.8, now, 0.9);
      bus.connect(master);
      nodes.push(bus);

      const freqs = [28, 41.5, 55, 82, 110];
      const gains = [0.16, 0.12, 0.10, 0.055, 0.03];

      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;

        const g = ctx.createGain();
        g.gain.value = gains[i] ?? 0.04;

        // 独立缓慢呼吸 LFO
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.05 + i * 0.017;
        const lfoG = ctx.createGain();
        lfoG.gain.value = (gains[i] ?? 0.04) * 0.35;
        lfo.connect(lfoG).connect(g.gain);

        osc.connect(g).connect(bus);
        sources.push(osc, lfo);
        nodes.push(g, lfoG);
      });

      // 低频气流铺底
      const air = this.makeNoiseSource(ctx, true);
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = 220;
      airFilter.Q.value = 0.5;
      const airG = ctx.createGain();
      airG.gain.value = 0.05;
      air.connect(airFilter).connect(airG).connect(bus);
      sources.push(air);
      nodes.push(airFilter, airG);

      for (const s of sources) this.safeStart(s, now);

      return { stop: disposeAll };
    }

    // mode === 'gas'
    // 持续的高频滤波嘶嘶声（麻醉气体注入）
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(EPS, now);
    bus.gain.setTargetAtTime(0.5, now, 0.5);
    bus.connect(master);
    nodes.push(bus);

    const hiss = this.makeNoiseSource(ctx, true);
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'highpass';
    hissFilter.frequency.value = 5200;
    hissFilter.Q.value = 0.8;

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'peaking';
    shelf.frequency.value = 8200;
    shelf.Q.value = 2.5;
    shelf.gain.value = 6;

    const hissG = ctx.createGain();
    hissG.gain.value = 0.085;

    hiss.connect(hissFilter).connect(shelf).connect(hissG).connect(bus);

    // 呼吸般的缓慢起伏
    const breathe = ctx.createOscillator();
    breathe.type = 'sine';
    breathe.frequency.value = 0.18;
    const breatheG = ctx.createGain();
    breatheG.gain.value = 0.035;
    breathe.connect(breatheG).connect(hissG.gain);

    sources.push(hiss, breathe);
    nodes.push(hissFilter, shelf, hissG, breatheG);

    for (const s of sources) this.safeStart(s, now);

    return { stop: disposeAll };
  }

  // ---------------------------------------------------------------------------
  // 一次性音效
  // ---------------------------------------------------------------------------

  /** 07:00 刺耳工业电子闹钟（三连短鸣） */
  public playAlarm(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;
      const baseFreqs = [1760, 2217]; // A6 + C#7 尖锐工业味
      const beepDur = 0.085;
      const gap = 0.135;

      for (let repeat = 0; repeat < 3; repeat++) {
        const start = now + repeat * gap * 2;
        for (let k = 0; k < 2; k++) {
          const t = start + k * 0.0; // 同时发声，形成双音刺耳感
          for (let fi = 0; fi < baseFreqs.length; fi++) {
            const osc = ctx.createOscillator();
            osc.type = 'square';
            osc.frequency.value = baseFreqs[fi]! + repeat * 0.0;

            // 用方波加次谐波增强"电子"感
            const env = this.createEnvelope(ctx, out, t, 0.10, 0.004, beepDur);
            osc.connect(env);

            this.safeStart(osc, t, beepDur);
            // 手动释放
            const releaseAt = t + beepDur + 0.05;
            osc.onended = () => {
              try {
                osc.disconnect();
              } catch {
                /* 忽略 */
              }
            };
            void releaseAt;
          }
        }
      }
    } catch {
      /* 忽略 */
    }
  }

  /** 金属管道滑落撞击：低频金属"咚"响 + 金属残留泛音 */
  public playChuteDrop(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;

      // 低频撞击
      const thud = ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(150, now);
      thud.frequency.exponentialRampToValueAtTime(38, now + 0.16);

      const thudEnv = this.createEnvelope(ctx, out, now, 0.55, 0.004, 0.34);
      thud.connect(thudEnv);
      this.safeStart(thud, now, 0.4);
      thud.onended = () => {
        try {
          thud.disconnect();
        } catch {
          /* 忽略 */
        }
      };

      // 金属管腔泛音
      const partials = [233, 372, 561, 812];
      partials.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f * (1 + i * 0.011);

        const oscEnv = this.createEnvelope(ctx, out, now, 0.05 / (i + 1), 0.003, 0.26 + i * 0.05);
        osc.connect(oscEnv);
        this.safeStart(osc, now, 0.4);
        osc.onended = () => {
          try {
            osc.disconnect();
          } catch {
            /* 忽略 */
          }
        };
      });

      // 金属碰撞的短促噪声撞击
      const click = this.makeNoiseSource(ctx, false);
      const clickFilter = ctx.createBiquadFilter();
      clickFilter.type = 'bandpass';
      clickFilter.frequency.value = 2400;
      clickFilter.Q.value = 6;
      const clickEnv = this.createEnvelope(ctx, out, now, 0.12, 0.002, 0.035);
      click.connect(clickFilter).connect(clickEnv);
      this.safeStart(click, now, 0.1);
      click.onended = () => {
        try {
          click.disconnect();
          clickFilter.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /** 咖啡机滴滤/倒水声：短促滤波噪声 */
  public playCoffee(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;
      const dur = 0.35;

      const noise = this.makeNoiseSource(ctx, false);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.linearRampToValueAtTime(900, now + dur);
      filter.Q.value = 1.4;

      const env = this.createEnvelope(ctx, out, now, 0.16, 0.02, dur);

      // 加一点低频"滴落"共振
      const drip = ctx.createOscillator();
      drip.type = 'sine';
      drip.frequency.setValueAtTime(420, now);
      drip.frequency.exponentialRampToValueAtTime(180, now + 0.12);
      const dripEnv = this.createEnvelope(ctx, out, now, 0.07, 0.005, 0.14);

      noise.connect(filter).connect(env);
      drip.connect(dripEnv);

      this.safeStart(noise, now, dur);
      this.safeStart(drip, now, 0.16);

      noise.onended = () => {
        try {
          noise.disconnect();
          filter.disconnect();
        } catch {
          /* 忽略 */
        }
      };
      drip.onended = () => {
        try {
          drip.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /**
   * 厚重印章盖下声。
   *  - approved=true  ：沉稳低频"咚"
   *  - approved=false ：退回，带清脆机械咔哒
   */
  public playStamp(approved: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;

      // 共同："压下"的低中频主体
      const body = ctx.createOscillator();
      body.type = 'sine';
      const startF = approved ? 130 : 165;
      const endF = approved ? 52 : 74;
      body.frequency.setValueAtTime(startF, now);
      body.frequency.exponentialRampToValueAtTime(endF, now + 0.11);

      const bodyEnv = this.createEnvelope(ctx, out, now, approved ? 0.5 : 0.28, 0.004, approved ? 0.24 : 0.16);
      body.connect(bodyEnv);
      this.safeStart(body, now, 0.35);
      body.onended = () => {
        try {
          body.disconnect();
        } catch {
          /* 忽略 */
        }
      };

      // 纸张被压实的宽带噪声
      const pressNoise = this.makeNoiseSource(ctx, false);
      const pressFilter = ctx.createBiquadFilter();
      pressFilter.type = 'bandpass';
      pressFilter.frequency.value = approved ? 900 : 1400;
      pressFilter.Q.value = 1.0;
      const pressEnv = this.createEnvelope(ctx, out, now, approved ? 0.14 : 0.18, 0.003, 0.07);
      pressNoise.connect(pressFilter).connect(pressEnv);
      this.safeStart(pressNoise, now, 0.12);
      pressNoise.onended = () => {
        try {
          pressNoise.disconnect();
          pressFilter.disconnect();
        } catch {
          /* 忽略 */
        }
      };

      if (approved) {
        // 低调的木质/橡胶手柄回弹
        const rebound = ctx.createOscillator();
        rebound.type = 'triangle';
        rebound.frequency.setValueAtTime(220, now + 0.05);
        rebound.frequency.exponentialRampToValueAtTime(140, now + 0.17);
        const reboundEnv = this.createEnvelope(ctx, out, now + 0.05, 0.09, 0.006, 0.11);
        rebound.connect(reboundEnv);
        this.safeStart(rebound, now + 0.05, 0.2);
        rebound.onended = () => {
          try {
            rebound.disconnect();
          } catch {
            /* 忽略 */
          }
        };
      } else {
        // 清脆机械咔哒：高频短促带通 + 方波瞬态
        const clickTime = now + 0.045;

        const clickOsc = ctx.createOscillator();
        clickOsc.type = 'square';
        clickOsc.frequency.setValueAtTime(2100, clickTime);
        clickOsc.frequency.exponentialRampToValueAtTime(1200, clickTime + 0.035);
        const clickEnv = this.createEnvelope(ctx, out, clickTime, 0.16, 0.002, 0.045);
        clickOsc.connect(clickEnv);
        this.safeStart(clickOsc, clickTime, 0.07);
        clickOsc.onended = () => {
          try {
            clickOsc.disconnect();
          } catch {
            /* 忽略 */
          }
        };

        const clickNoise = this.makeNoiseSource(ctx, false);
        const clickFilter = ctx.createBiquadFilter();
        clickFilter.type = 'bandpass';
        clickFilter.frequency.value = 3400;
        clickFilter.Q.value = 9;
        const clickNoiseEnv = this.createEnvelope(ctx, out, clickTime, 0.1, 0.002, 0.03);
        clickNoise.connect(clickFilter).connect(clickNoiseEnv);
        this.safeStart(clickNoise, clickTime, 0.06);
        clickNoise.onended = () => {
          try {
            clickNoise.disconnect();
            clickFilter.disconnect();
          } catch {
            /* 忽略 */
          }
        };
      }
    } catch {
      /* 忽略 */
    }
  }

  /** 纸张翻页/抽取：短促带通白噪 */
  public playPaper(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;
      const dur = 0.22;

      const noise = this.makeNoiseSource(ctx, false);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3400, now);
      filter.frequency.linearRampToValueAtTime(1500, now + dur);
      filter.Q.value = 1.7;

      // 略微的"摩擦起伏"：加入第二个短促峰值
      const env = ctx.createGain();
      env.gain.setValueAtTime(EPS, now);
      env.gain.exponentialRampToValueAtTime(0.13, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.02, now + 0.09);
      env.gain.exponentialRampToValueAtTime(0.08, now + 0.13);
      env.gain.exponentialRampToValueAtTime(EPS, now + dur);
      env.connect(out);

      noise.connect(filter).connect(env);
      this.safeStart(noise, now, dur + 0.05);
      noise.onended = () => {
        try {
          noise.disconnect();
          filter.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /** 反抗者隐秘通讯 / 低 SAN 失真干扰音：高频短促调频 + 比特失真 */
  public playGlitch(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;
      const dur = 0.3;
      const slices = 6;
      const sliceDur = dur / slices;

      // 高频调频载波
      for (let i = 0; i < slices; i++) {
        const t = now + i * sliceDur;
        const osc = ctx.createOscillator();
        osc.type = i % 3 === 0 ? 'square' : 'sawtooth';

        const base = 900 + ((i * 371) % 1900);
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * (i % 2 === 0 ? 2.4 : 0.55), t + sliceDur * 0.8);

        const env = this.createEnvelope(ctx, out, t, 0.075, 0.002, sliceDur * 0.9);
        osc.connect(env);
        this.safeStart(osc, t, sliceDur);
        osc.onended = () => {
          try {
            osc.disconnect();
          } catch {
            /* 忽略 */
          }
        };
      }

      // 比特失真段：方形 LFO 调幅
      const bitNoise = this.makeNoiseSource(ctx, true);
      const bitFilter = ctx.createBiquadFilter();
      bitFilter.type = 'bandpass';
      bitFilter.frequency.setValueAtTime(2600, now);
      bitFilter.frequency.linearRampToValueAtTime(4200, now + dur);
      bitFilter.Q.value = 5;

      const bitG = ctx.createGain();
      bitG.gain.setValueAtTime(EPS, now);
      bitG.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
      bitG.gain.exponentialRampToValueAtTime(EPS, now + dur);

      const amLfo = ctx.createOscillator();
      amLfo.type = 'square';
      amLfo.frequency.value = 38; // 粗糙的机械感调制
      const amG = ctx.createGain();
      amG.gain.value = 0.035;
      amLfo.connect(amG).connect(bitG.gain);

      bitNoise.connect(bitFilter).connect(bitG).connect(out);

      this.safeStart(bitNoise, now, dur);
      this.safeStart(amLfo, now, dur);

      bitNoise.onended = () => {
        try {
          bitNoise.disconnect();
          bitFilter.disconnect();
          bitG.disconnect();
        } catch {
          /* 忽略 */
        }
      };
      amLfo.onended = () => {
        try {
          amLfo.disconnect();
          amG.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /** 低频双拍心跳声 */
  public playHeartbeat(intensity = 1): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const i = Math.max(0.15, Math.min(1.6, Number.isFinite(intensity) ? intensity : 1));
      const now = ctx.currentTime;

      const beat = (when: number, freqStart: number, freqEnd: number, peak: number): void => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqStart, when);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, when + 0.12);

        // 轻微失谐的次谐波，增加胸腔感
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(freqStart * 0.5, when);
        sub.frequency.exponentialRampToValueAtTime(freqEnd * 0.5, when + 0.12);

        const env = this.createEnvelope(ctx, out, when, peak * 0.55, 0.012, 0.17);
        const subEnv = this.createEnvelope(ctx, out, when, peak * 0.22, 0.014, 0.19);

        osc.connect(env);
        sub.connect(subEnv);

        this.safeStart(osc, when, 0.24);
        this.safeStart(sub, when, 0.24);

        osc.onended = () => {
          try {
            osc.disconnect();
          } catch {
            /* 忽略 */
          }
        };
        sub.onended = () => {
          try {
            sub.disconnect();
          } catch {
            /* 忽略 */
          }
        };
      };

      // "咚-哒"：第一拍偏低，第二拍略高
      beat(now, 72, 38, i);
      beat(now + 0.26, 64, 34, i * 0.82);
    } catch {
      /* 忽略 */
    }
  }

  /** 第 7 天厚重混凝土墙体液压升起：持续低频机械轰鸣，约 3.5 秒 */
  public playWallOpen(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);

    try {
      const now = ctx.currentTime;
      const dur = 3.5;

      // 主体：低频液压引擎
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(EPS, now);
      bus.gain.exponentialRampToValueAtTime(0.6, now + 0.35);
      bus.gain.setValueAtTime(0.6, now + dur - 0.5);
      bus.gain.exponentialRampToValueAtTime(EPS, now + dur);
      bus.connect(out);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(42, now);
      osc1.frequency.linearRampToValueAtTime(64, now + dur * 0.7);
      osc1.frequency.linearRampToValueAtTime(36, now + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.linearRampToValueAtTime(340, now + dur * 0.6);
      filter.frequency.linearRampToValueAtTime(110, now + dur);

      osc1.connect(filter);
      filter.connect(bus);
      osc1.start(now);
      osc1.stop(now + dur + 0.05);

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.getNoiseBuffer(ctx);
      noiseSrc.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(220, now);
      nFilter.Q.value = 1.2;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      noiseSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(bus);
      noiseSrc.start(now);
      noiseSrc.stop(now + dur + 0.05);
      osc1.onended = () => {
        try {
          osc1.disconnect();
          filter.disconnect();
          noiseSrc.disconnect();
          nFilter.disconnect();
          nGain.disconnect();
          bus.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /** 复古 CRT 按键轻响 */
  public playUiClick(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.035);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(EPS, now + 0.045);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.05);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          /* 忽略 */
        }
      };
    } catch {
      /* 忽略 */
    }
  }

  /** 指纹识别器激光扫描与验证通过声 */
  public playFingerprintScan(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      // 扫频激光声 + 双响验证确认
      const scanOsc = ctx.createOscillator();
      const scanGain = ctx.createGain();
      scanOsc.type = 'sine';
      scanOsc.frequency.setValueAtTime(520, now);
      scanOsc.frequency.linearRampToValueAtTime(1180, now + 0.22);
      scanGain.gain.setValueAtTime(0.06, now);
      scanGain.gain.exponentialRampToValueAtTime(EPS, now + 0.25);
      scanOsc.connect(scanGain);
      scanGain.connect(out);
      scanOsc.start(now);
      scanOsc.stop(now + 0.26);

      const beep = (t: number, freq: number) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(EPS, t + 0.08);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.09);
      };
      beep(now + 0.24, 980);
      beep(now + 0.34, 1320);
    } catch {
      /* 忽略 */
    }
  }

  /** 自动液压印章机重型下压盖章声 */
  public playHydraulicStamp(approved: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      // 气压嗤声
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(approved ? 1400 : 900, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.11, now);
      hg.gain.exponentialRampToValueAtTime(EPS, now + 0.14);
      hiss.connect(hp);
      hp.connect(hg);
      hg.connect(out);
      hiss.start(now);
      hiss.stop(now + 0.15);

      // 重型机械砸下低频撞击
      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(approved ? 128 : 96, now + 0.09);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.26);
      tg.gain.setValueAtTime(0.42, now + 0.09);
      tg.gain.exponentialRampToValueAtTime(EPS, now + 0.28);
      thud.connect(tg);
      tg.connect(out);
      thud.start(now + 0.09);
      thud.stop(now + 0.3);
    } catch {
      /* 忽略 */
    }
  }

  /** 归档真空管道负压吸走声（“呼——咻！”） */
  public playVacuumSuck(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.36);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.5);

      const g = ctx.createGain();
      g.gain.setValueAtTime(EPS, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.14);
      g.gain.exponentialRampToValueAtTime(EPS, now + 0.52);

      noise.connect(bp);
      bp.connect(g);
      g.connect(out);
      noise.start(now);
      noise.stop(now + 0.55);
    } catch {
      /* 忽略 */
    }
  }

  /** 自动印章机两侧排气孔喷出高压蒸汽“嗤——！” */
  public playSteamHiss(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800, now);
      hp.frequency.exponentialRampToValueAtTime(900, now + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(EPS, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.04);
      g.gain.exponentialRampToValueAtTime(EPS, now + 0.48);
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.5);
    } catch {
      /* 忽略 */
    }
  }

  /** 敲击右侧真空管道金属壁的空心回响 */
  public playPipeKnock(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(295, now);
      o1.frequency.exponentialRampToValueAtTime(180, now + 0.18);
      o2.frequency.setValueAtTime(612, now);
      o2.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(EPS, now + 0.24);
      o1.connect(g);
      o2.connect(g);
      g.connect(out);
      o1.start(now);
      o2.start(now);
      o1.stop(now + 0.26);
      o2.stop(now + 0.26);
    } catch {
      /* 忽略 */
    }
  }

  /** 管道深处传来的两下沉闷回敲暗号 */
  public playPipeReply(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const knock = (t: number) => {
        const o = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(210, t);
        o.frequency.exponentialRampToValueAtTime(120, t + 0.16);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(480, t);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(EPS, t + 0.22);
        o.connect(lp);
        lp.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.24);
      };
      knock(now + 0.35);
      knock(now + 0.68);
    } catch {
      /* 忽略 */
    }
  }

  /** 拧动翘起六角螺丝的金属摩擦吱呀声 */
  public playScrewTurn(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(920, now);
      o.frequency.linearRampToValueAtTime(1450, now + 0.08);
      o.frequency.linearRampToValueAtTime(760, now + 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1200, now);
      bp.Q.value = 4;
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(EPS, now + 0.18);
      o.connect(bp);
      bp.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.2);
    } catch {
      /* 忽略 */
    }
  }

  /** 隐藏检修暗格弹开的清脆金属咔哒声 */
  public playHatchOpen(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(EPS, now + 0.16);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.18);
    } catch {
      /* 忽略 */
    }
  }

  /** 进食与饮水声 */
  public playEatDrink(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.18;
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(650 + i * 180, t);
        bp.Q.value = 2.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(EPS, t + 0.12);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(t);
        src.stop(t + 0.13);
      }
    } catch {
      /* 忽略 */
    }
  }

  /** 给绿植浇水的柔和滴水声 */
  public playWaterPlant(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      [0, 0.16, 0.34].forEach((offset, idx) => {
        const t = now + offset;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(620 + idx * 90, t);
        o.frequency.exponentialRampToValueAtTime(1180 + idx * 120, t + 0.08);
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(EPS, t + 0.1);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.11);
      });
    } catch {
      /* 忽略 */
    }
  }

  /** AI 摸鱼警告 / 监控滴声 */
  public playWarningBeep(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const out = this.getMaster(ctx);
    try {
      const now = ctx.currentTime;
      [0, 0.18].forEach((offset) => {
        const t = now + offset;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(740, t);
        g.gain.setValueAtTime(0.13, t);
        g.gain.exponentialRampToValueAtTime(EPS, t + 0.12);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.13);
      });
    } catch {
      /* 忽略 */
    }
  }
}
