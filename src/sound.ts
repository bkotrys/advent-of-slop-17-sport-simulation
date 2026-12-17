import type { Frame } from './physics';

// All effects are synthesized locally. Filters track airspeed and contact with the snow.
export class StadiumAudio {
  private ctx?: AudioContext;
  private output?: GainNode;
  private channels: { filter: BiquadFilterNode; level: GainNode }[] = [];
  private phase = '';
  muted = false;
  start() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.output = ctx.createGain();
      this.output.gain.value = 0;
      this.output.connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (let i = 0; i < 4; i++) {
        const src = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter(),
          level = ctx.createGain();
        level.gain.value = 0;
        src.buffer = noise;
        src.loop = true;
        filter.type = i === 0 ? 'lowpass' : 'bandpass';
        filter.Q.value = [0.52, 1.3, 3, 1][i]!;
        src.connect(filter).connect(level).connect(this.output);
        src.start(0, i * 0.53);
        this.channels.push({ filter, level });
      }
    }
    void this.ctx.resume().catch(() => {});
    this.phase = '';
  }
  off() {
    if (!this.ctx || !this.output) return;
    this.output.gain.setTargetAtTime(0, this.ctx.currentTime, 0.028);
  }
  private tone(hz: number, duration: number, volume: number, wait = 0, end = hz) {
    const c = this.ctx!;
    const start = c.currentTime + wait;
    const oscillator = c.createOscillator(),
      level = c.createGain();
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(end, start + duration);
    oscillator.connect(level).connect(this.output!);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(volume, start + 0.007);
    level.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }
  update(f: Frame) {
    if (!this.ctx || !this.output) return;
    const t = this.ctx.currentTime,
      air = f.phase === 'flight' || (f.phase === 'stumble' && f.height > 0),
      roll = f.phase === 'outrun' || (f.phase === 'stumble' && !air),
      run = f.phase === 'inrun';
    const phase = f.phase === 'stumble' ? (air ? 'hop' : 'crash') : f.phase;
    if (phase !== this.phase) {
      this.phase = phase;
      if (f.phase === 'gate') this.tone(740, 0.19, 0.075);
      if (run) this.tone(1100, 0.29, 0.094);
      if (roll || air) {
        this.tone(roll ? 155 : 268, 0.27, roll ? 0.34 : 0.14, 0, 45);
        this.tone(roll ? 100 : 180, 0.18, 0.13, 0.087, 39);
      }
      if (roll && f.landing === 'Telemark') {
        for (let i = 0; i < 11; i++) {
          const a = Math.random() * 2.2,
            b = 560 + Math.random() * 270;
          this.tone(b, 0.28, 0.022, a);
          this.tone(b * 1.72, 0.24, 0.011, a);
        }
      }
    }
    const crowd =
      (0.058 + 0.23 * Math.min(1, Math.max(0, f.s / 132)) + (roll ? 0.17 : 0)) *
      (1 + 0.09 * Math.sin(f.time * 4));
    const speed = f.speed / 33;
    const gain = [
      0.15 + speed * 0.49 + Math.abs(f.head) * 0.038,
      (run ? 0.41 : roll ? (f.landing === 'Upadek' ? 0.78 : 0.34) : 0) * speed,
      crowd,
      crowd * 0.36,
    ];
    const freq = [
      178 + speed * 438 + Math.sin(7 * f.time) * 24,
      840 + speed * 2460,
      513 + 93 * Math.sin(f.time * 2),
      1024,
    ];
    this.output.gain.setTargetAtTime(this.muted ? 0 : 0.65, t, 0.033);
    this.channels.forEach(({ level, filter }, i) => {
      level.gain.setTargetAtTime(gain[i]!, t, 0.053);
      filter.frequency.setTargetAtTime(freq[i]!, t, 0.08);
    });
  }
}
