export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private proximityGain: GainNode | null = null;
  private ambientOscs: OscillatorNode[] = [];
  private noiseSource: AudioBufferSourceNode | null = null;
  private masterVol = 0.8;
  private ambientVol = 0.75;
  private creakTimer = 8;
  private started = false;
  private disposed = false;

  public start(): void {
    if (this.disposed || this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    void this.ctx.resume();
    this.started = true;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterVol;
    this.masterGain.connect(this.ctx.destination);

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.ambientVol;
    this.ambientGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.sfxGain.connect(this.masterGain);

    // Fluorescent electrical hum (subtle beating between 50 Hz and 51.6 Hz)
    for (const freq of [50, 51.6, 100.3]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = freq > 80 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.value = freq > 80 ? 0.012 : 0.028;
      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start();
      this.ambientOscs.push(osc);
    }

    // Low air-conditioning rumble using looped filtered noise buffer
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 3, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.2;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 160;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.08;
    noise.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(this.ambientGain);
    noise.start();
    this.noiseSource = noise;

    // Proximity dread drone (modulated by Wanderer distance)
    const dreadOsc = this.ctx.createOscillator();
    dreadOsc.type = 'sawtooth';
    dreadOsc.frequency.value = 38;
    const dreadFilter = this.ctx.createBiquadFilter();
    dreadFilter.type = 'lowpass';
    dreadFilter.frequency.value = 95;
    this.proximityGain = this.ctx.createGain();
    this.proximityGain.gain.value = 0.0;
    dreadOsc.connect(dreadFilter);
    dreadFilter.connect(this.proximityGain);
    this.proximityGain.connect(this.masterGain);
    dreadOsc.start();
    this.ambientOscs.push(dreadOsc);
  }

  public setVolumes(master: number, ambient: number): void {
    this.masterVol = master;
    this.ambientVol = ambient;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(master, this.ctx.currentTime, 0.05);
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(ambient, this.ctx.currentTime, 0.05);
    }
  }

  public setPaused(paused: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const target = paused ? 0.08 * this.masterVol : this.masterVol;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public update(delta: number, entityProximity: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.proximityGain) {
      const target = Math.pow(Math.max(0, Math.min(1, entityProximity)), 1.6) * 0.22;
      this.proximityGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
    this.creakTimer -= delta;
    if (this.creakTimer <= 0) {
      this.creakTimer = 11 + Math.random() * 14;
      this.playDistantCreak();
    }
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    osc.type = 'triangle';
    const baseFreq = sprinting ? 105 + Math.random() * 20 : 82 + Math.random() * 14;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (sprinting ? 0.09 : 0.12));
    filter.type = 'lowpass';
    filter.frequency.value = sprinting ? 340 : 220;
    const vol = sprinting ? 0.22 : 0.12;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playEntityFootstep(proximity: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain || proximity <= 0.02) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62 + Math.random() * 10, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    const vol = Math.min(0.32, 0.04 + proximity * 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playChaseStinger(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const freq of [110, 116.5, 220]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.85);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.85);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.92);
    }
  }

  public playFlashlightClick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playPickup(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 440 : 660, now + i * 0.07);
      gain.gain.setValueAtTime(0.0001, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.09, now + i * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.17);
    }
  }

  public playExitPowered(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const [idx, freq] of [261.6, 329.6, 392.0, 523.2].entries()) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.08, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.38);
    }
  }

  public playDoorSound(opened: boolean, locked = false): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = locked ? 'square' : 'triangle';
    if (locked) {
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.setValueAtTime(140, now + 0.06);
    } else {
      osc.frequency.setValueAtTime(opened ? 110 : 145, now);
      osc.frequency.exponentialRampToValueAtTime(opened ? 165 : 78, now + 0.22);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(locked ? 0.08 : 0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (locked ? 0.14 : 0.25));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playButtonClick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBlackout(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 1.15);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.3);
  }

  public playAlarmKlaxon(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.42;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, start);
      osc.frequency.linearRampToValueAtTime(460, start + 0.28);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.085, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.34);
    }
  }

  public playSlideRide(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 2.2);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(350, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 1.4);
    bp.frequency.exponentialRampToValueAtTime(420, now + 2.1);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 2.2);
  }

  public playWaterFootstep(sprinting: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.16);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = sprinting ? 1400 : 950;
    bp.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.16 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  private playDistantCreak(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    osc.type = 'sine';
    const startF = 180 + Math.random() * 140;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.62, now + 0.7);
    filter.type = 'bandpass';
    filter.frequency.value = startF;
    filter.Q.value = 6;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public dispose(): void {
    this.disposed = true;
    for (const osc of this.ambientOscs) {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    }
    this.ambientOscs = [];
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
      } catch {
        // already stopped
      }
      this.noiseSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
