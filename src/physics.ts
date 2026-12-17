// SI units. s follows the hill surface, x is horizontal, y is up, z points right.
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const rad = Math.PI / 180;
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const step = 1 / 120;
export const K = 125,
  HS = 140,
  table = 6.5;
export const gate = (level: number) => -91.5 - (level - 12) * 0.6;

function slope(s: number) {
  if (s < 0) return -rad * (11 + 24 * smooth((-s - table) / 45));
  if (s < 68) return -rad * mix(10, 36.8, Math.sin((s / 68) * Math.PI * 0.5));
  if (s < K) return -rad * mix(36.8, 34.3, ((s - 68) / (K - 68)) ** 2);
  if (s < HS) return -rad * mix(34.3, 31.8, (s - K) / (HS - K));
  return -rad * 31.8 * (1 - smooth((s - HS) / 82));
}

export interface Point {
  x: number;
  y: number;
  angle: number;
  s: number;
}
function profile(dir: 1 | -1) {
  const list: Point[] = [];
  let x = 0,
    y = dir === 1 ? -3.13 : 0;
  for (let i = 0; i <= (dir === 1 ? 1500 : 470); i++) {
    const s = i * dir * 0.25,
      a = slope(s + dir * 0.125);
    list.push({ x, y, angle: slope(i === 0 && dir < 0 ? -0.001 : s), s });
    x += Math.cos(a) * dir * 0.25;
    y += Math.sin(a) * dir * 0.25;
  }
  return list;
}
const ramp = profile(-1),
  hill = profile(1);
function interpolate(a: Point, b: Point, t: number): Point {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), angle: mix(a.angle, b.angle, t), s: mix(a.s, b.s, t) };
}
export function track(s: number): Point {
  const path = s < 0 ? ramp : hill;
  const n = clamp(Math.abs(s) * 4, 0, path.length - 1);
  const a = Math.min(Math.floor(n), path.length - 2);
  return interpolate(path[a]!, path[a + 1]!, n - a);
}
export function ground(x: number): Point {
  let l = 0,
    h = hill.length - 1;
  while (h - l > 1) {
    const mid = (l + h) >> 1;
    if (hill[mid]!.x < x) l = mid;
    else h = mid;
  }
  const a = hill[l]!,
    b = hill[h]!;
  return interpolate(a, b, (x - a.x) / (b.x - a.x));
}

export const weathers = [
  { name: 'Zmierzch', temp: -6, wind: 1.2, gust: 0.55, cross: 0.42, snow: 0.34, friction: 0.021 },
  { name: 'Słońce', temp: -3, wind: 0.25, gust: 0.24, cross: 0.16, snow: 0, friction: 0.016 },
  { name: 'Śnieżyca', temp: -10, wind: -1.25, gust: 2.1, cross: 1.65, snow: 1, friction: 0.04 },
  { name: 'Noc', temp: -12, wind: 1.8, gust: 1.35, cross: 0.93, snow: 0.13, friction: 0.019 },
];
export interface Conditions {
  weather: number;
  wind: number;
  gate: number;
  seed: number;
}
export const defaults: Conditions = { weather: 0, wind: 1.2, gate: 12, seed: 0.75 };
export function windAt(opts: Conditions, t: number, s: number) {
  const w = weathers[opts.weather]!,
    f = opts.seed + t * 0.52 + s * 0.017;
  return {
    head:
      opts.wind +
      w.gust * (0.58 * Math.sin(f) + 0.34 * Math.sin(2.6 * f + 0.1) + 0.21 * Math.sin(t * 4.2 + 1.4)),
    side: w.cross * (Math.cos(1.6 * f) + 0.36 * Math.sin(2.35 * f)),
  };
}
export type Phase = 'gate' | 'inrun' | 'flight' | 'outrun' | 'finish';
export type Landing = 'Telemark' | 'Równolegle' | 'Podparcie' | 'Upadek';
export interface Result {
  meters: number;
  speed: number;
  height: number;
  duration: number;
  takeoff: number;
  style: number;
  wind: number;
  lengthPoints: number;
  gatePoints: number;
  windPoints: number;
  total: number;
  judges: number[];
  landing: Landing;
  timing: number;
  quality: number;
  advice: string;
}
export interface Frame extends Point {
  phase: Phase;
  time: number;
  speed: number;
  z: number;
  head: number;
  side: number;
  trim: number;
  error: number;
  height: number;
  launch: number;
  flight: number;
  approach: number;
  landing: Landing;
  roll: number;
  estimated: number;
  contact: number;
  contactZ: number;
}

export class Jump {
  readonly opts: Conditions;
  frame: Frame;
  result: Result | null = null;
  private density: number;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private timed: number | null = null;
  private placed: number | null = null;
  private trimSpeed = 0;
  private maxHeight = 0;
  private speedAtTable = 0;
  private totalWind = 0;
  private loss = 0;
  private when = 0;
  private quality = 0;
  private taken = 0;
  constructor(options: Conditions) {
    this.opts = { ...options };
    this.density = 91000 / (287.05 * (273.15 + weathers[options.weather]!.temp));
    const s = gate(options.gate);
    this.frame = {
      ...track(s),
      ...windAt(options, 0, s),
      phase: 'gate',
      speed: 0,
      time: 0,
      z: 0,
      trim: 0,
      error: 0,
      height: 0,
      launch: 0,
      flight: 0,
      approach: 0,
      landing: 'Równolegle',
      roll: 0,
      estimated: 100,
      contact: 0,
      contactZ: 0,
    };
  }
  // One decision for each timing window. The sweet spot is shortly before leaving the lip.
  press() {
    const f = this.frame;
    if (f.phase === 'inrun' && this.timed === null && f.s > -35) {
      this.timed = f.s / Math.max(1, f.speed);
      return true;
    }
    if (f.phase === 'flight' && f.flight > 0.85 && this.placed === null) {
      this.placed = f.time;
      return true;
    }
    return false;
  }
  get takeoffPressed() {
    return this.timed !== null;
  }
  get landingPressed() {
    return this.placed !== null;
  }
  get takeoffQuality() {
    return this.quality;
  }
  advance(input: number) {
    const f = this.frame,
      dt = step;
    if (f.phase === 'finish') return;
    f.time += dt;
    Object.assign(f, windAt(this.opts, f.time, f.s));
    const speed = f.speed,
      g = 9.81;
    if (f.phase === 'gate') {
      if (f.time >= 1.65) {
        f.phase = 'inrun';
        f.speed = 1.65;
      }
    } else if (f.phase === 'inrun') {
      const w = weathers[this.opts.weather]!;
      const curve = (track(Math.min(-0.001, f.s + 0.1)).angle - f.angle) * 10;
      const drag = (0.5 * this.density * (speed + f.head * 0.18) ** 2 * (0.177 + f.launch * 0.19)) / 68;
      const friction = w.friction * (g * Math.cos(f.angle) + speed ** 2 * Math.max(0, curve));
      f.speed += (-g * Math.sin(f.angle) - friction - drag) * dt;
      if (this.timed !== null) f.launch = clamp(f.launch + dt / 0.205);
      Object.assign(f, track(Math.min(-0.0001, f.s + (speed + f.speed) * 0.5 * dt)));
      if (f.s >= -0.00011) {
        this.speedAtTable = f.speed * 3.6;
        this.quality = this.timed === null ? 0 : Math.exp(-((this.timed + 0.115) ** 2) / 0.059);
        const force = 0.18 + 2.25 * this.quality;
        this.vx = f.speed * Math.cos(f.angle) - force * Math.sin(f.angle);
        this.vy = f.speed * Math.sin(f.angle) + force * Math.cos(f.angle);
        f.phase = 'flight';
        f.x = 0;
        f.y = 0;
        f.s = 0;
        f.height = 3.13;
      }
    } else if (f.phase === 'flight') {
      f.flight += dt;
      f.launch = clamp(f.launch + dt / 0.24);
      const alpha = smooth(f.flight / 0.92);
      if (this.placed !== null) f.approach = smooth((f.time - this.placed) / 0.48);
      // Pitch inertia and gusts. Positive trim moves the skier forward and lowers incidence.
      const ideal =
        0.34 * Math.sin(f.flight * 1.35 + 0.4) - 0.14 * Math.sin(f.flight * 2.7) + 0.035 * (f.head - 1);
      this.trimSpeed += (input * 3.55 - f.trim * 0.77 - this.trimSpeed * 3.08 + f.side * 0.34) * dt;
      f.trim = clamp(f.trim + this.trimSpeed * dt, -1, 1);
      f.error = f.trim - ideal;
      const airX = this.vx + f.head,
        airY = this.vy;
      const air = Math.hypot(airX, airY);
      const q = (0.5 * this.density * air * air) / 68;
      const deviation = Math.abs(f.error);
      const efficiency = clamp(1 - 0.55 * deviation ** 1.55, 0.18, 1);
      const lift =
        q *
        (0.16 + alpha * (0.297 + clamp(f.flight / 4) * 0.162)) *
        efficiency *
        (1 - 0.42 * f.approach) *
        (0.76 + 0.24 * this.quality);
      const drag = q * (0.184 + 0.092 * alpha + 0.17 * deviation ** 2 + 0.23 * f.approach);
      this.vx += ((-airX * drag - airY * lift) / air) * dt;
      this.vy += ((airX * lift - airY * drag) / air - g) * dt;
      this.vz += ((f.side - this.vz) * 0.48 - 0.24 * f.z) * dt;
      f.z += this.vz * dt;
      f.x += this.vx * dt;
      f.y += this.vy * dt;
      const snow = ground(f.x);
      f.speed = Math.hypot(this.vx, this.vy);
      f.s = snow.s;
      f.height = f.y - snow.y;
      const closing = Math.tan(snow.angle) * this.vx - this.vy;
      f.estimated = closing > 0.25 ? Math.max(f.height, 0) / closing : 100;
      this.maxHeight = Math.max(this.maxHeight, f.height);
      this.totalWind += f.head * dt;
      this.loss += deviation * dt;
      const skiPitch = clamp(Math.atan2(this.vy, airX) + rad * (24 - f.error * 12), -0.39, 0.36);
      const align = Math.max(f.approach, smooth((0.27 - f.estimated) / 0.27));
      f.angle = mix(mix(-11 * rad, skiPitch, alpha), snow.angle, align);
      if (f.height <= 0) {
        const back = -f.height / Math.max(0.5, closing);
        const contact = ground(f.x - this.vx * back);
        Object.assign(f, contact);
        f.contact = f.s;
        f.contactZ = f.z;
        f.height = 0;
        this.when = f.time - back;
        this.taken = this.placed === null ? -1 : this.when - this.placed;
        f.speed = this.vx * Math.cos(contact.angle) + this.vy * Math.sin(contact.angle);
        this.score(closing * Math.cos(contact.angle));
        f.phase = 'outrun';
      }
    } else {
      f.roll += dt;
      const stop = f.landing === 'Upadek' ? 10.5 : mix(1.55, 9.3, smooth((f.s - 183) / 38));
      f.speed = Math.max(0, speed + (-g * Math.sin(f.angle) - stop - 0.0027 * speed * speed) * dt);
      Object.assign(f, track(f.s + f.speed * dt));
      f.z += this.vz * dt;
      this.vz *= 0.98;
      if (f.roll > 3.1 || f.speed < 0.6 || f.s > 295) f.phase = 'finish';
    }
  }
  private score(impact: number) {
    const f = this.frame,
      round = (n: number) => Math.round(n * 10) / 10;
    const meters = Math.round(f.s * 2) / 2;
    const err = Math.abs(this.taken - 0.33);
    const telemark = err < 0.235 && Math.abs(f.error) < 0.85 && impact < 6.9;
    const fall =
      impact > 8.5 ||
      Math.abs(f.error) > 1.02 ||
      (this.placed !== null && this.taken < 0.045 && impact > 5.5);
    f.landing = fall
      ? 'Upadek'
      : telemark
        ? 'Telemark'
        : impact > 6.8 || Math.abs(f.error) > 0.92
          ? 'Podparcie'
          : 'Równolegle';
    const deduction = { Telemark: err * 2, Równolegle: 2.8, Podparcie: 5, Upadek: 9 }[f.landing];
    const quality = this.quality;
    const target = 20 - 1.6 * (1 - quality) - (this.loss / f.flight) * 4.5 - deduction;
    const judges = Array.from({ length: 5 }, (_, i) =>
      clamp(Math.round(2 * target + Math.sin(meters + i * 8.6 + f.time) * 1.32) / 2, 0, 20),
    );
    const style = judges.reduce((a, b) => a + b, 0) - Math.min(...judges) - Math.max(...judges);
    const wind = this.totalWind / f.flight;
    const windPoints = round(-wind * (wind > 0 ? 4.1 : 4.8));
    const gatePoints = round((12 - this.opts.gate) * 3.2);
    const lengthPoints = round(60 + 1.8 * (meters - K));
    const total = Math.max(0, round(style + lengthPoints + windPoints + gatePoints));
    const advice =
      quality < 0.63
        ? this.timed === null
          ? 'Wybij się tuż przed końcem progu.'
          : this.timed < -0.115
            ? 'Za wcześnie! Poczekaj na zielone pole.'
            : 'Rozpocznij wybicie trochę wcześniej.'
        : Math.abs(f.error) > 0.8 || this.loss / f.flight > 0.48
          ? 'Koryguj sylwetkę krótkimi ruchami i trzymaj wskaźnik pośrodku.'
          : this.taken < 0
            ? 'Przed kontaktem ze śniegiem wciśnij telemark.'
            : err >= 0.235
              ? this.taken > 0.33
                ? 'Za wcześnie otwierasz sylwetkę. Poczekaj z telemarkiem.'
                : 'Wyciągnij nogę wcześniej, gdy znacznik wejdzie w zielone pole.'
              : fall || f.landing === 'Podparcie'
                ? 'Za mocne uderzenie. Spróbuj niższej belki.'
                : 'Czyste lądowanie! Spróbuj powtórzyć ten skok przy silniejszym wietrze.';
    this.result = {
      meters,
      speed: round(this.speedAtTable),
      height: round(this.maxHeight),
      duration: round(f.flight),
      takeoff: this.timed ?? -2,
      style,
      wind: round(wind),
      windPoints,
      gatePoints,
      lengthPoints,
      total,
      judges,
      landing: f.landing,
      timing: this.taken,
      quality,
      advice,
    };
  }
}
