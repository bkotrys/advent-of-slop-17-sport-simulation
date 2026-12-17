import './game.css';
import {
  createIcons,
  createElement,
  Play,
  Gamepad2,
  Wind,
  Layers2,
  SlidersHorizontal,
  Trophy,
  ArrowLeft,
  ArrowRight,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Pause,
  X,
  House,
  RotateCcw,
  Clapperboard,
  Sunset,
  Sun,
  CloudSnow,
  MoonStar,
} from 'lucide';
import { Jump, defaults, clamp, step, smooth, weathers, type Frame, type Result } from './physics';
import { StadiumAudio } from './sound';
import type { World } from './world';

createIcons({
  icons: {
    Play,
    Gamepad2,
    Wind,
    Layers2,
    SlidersHorizontal,
    Trophy,
    ArrowLeft,
    ArrowRight,
    SkipForward,
    Video,
    Volume2,
    Maximize,
    Pause,
    X,
    House,
    RotateCcw,
    Clapperboard,
  },
});
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const dialog = (id: string) => $<HTMLDialogElement>(id);
const button = (id: string) => $<HTMLButtonElement>(id);
const windRange = $<HTMLInputElement>('windRange'),
  gateRange = $<HTMLInputElement>('gateRange');
const number = (n: number) => n.toFixed(1).replace('.', ',');
const signed = (n: number) => (n > 0 ? '+' : '') + number(n);
const windName = (n: number) => (n > 0.049 ? 'Pod narty' : n < -0.049 ? 'W plecy' : 'Cisza');
const conditions = { ...defaults };
const icons = [Sunset, Sun, CloudSnow, MoonStar];
const sound = new StadiumAudio();
let best = 0;
try {
  best = Number(localStorage.getItem('krokiew.best')) || 0;
} catch {}
function menuStats() {
  const cfg = weathers[conditions.weather]!;
  $('weatherName').textContent = cfg.name;
  $('temp').textContent = cfg.temp + '°C';
  $('weatherIcon').replaceChildren(createElement(icons[conditions.weather]!));
  $('windTitle').textContent = windName(conditions.wind);
  $('wind').textContent = number(Math.abs(conditions.wind)) + ' m/s';
  $('gate').textContent = String(conditions.gate);
  $('best').textContent = best ? number(best) + ' m' : '— m';
  $('conditions').setAttribute('aria-label', 'Zmień warunki skoku. ' + $('conditions').innerText);
}
menuStats();
let assist = true;
const assistBox = $<HTMLInputElement>('assist');
let proposal = 0;
function sliders() {
  const w = Number(windRange.value);
  $('windOut').textContent = number(Math.abs(w)) + ' m/s · ' + windName(w).toLowerCase();
  $('gateOut').textContent = gateRange.value;
  [...$('choices').children].forEach((el, i) => el.setAttribute('aria-pressed', String(i === proposal)));
}
weathers.forEach((cfg, i) => {
  const b = document.createElement('button');
  b.append(createElement(icons[i]!), cfg.name);
  b.onclick = () => {
    proposal = i;
    windRange.value = cfg.wind.toFixed(1);
    sliders();
  };
  $('choices').append(b);
});
windRange.oninput = gateRange.oninput = sliders;
$('conditions').onclick = () => {
  proposal = conditions.weather;
  assistBox.checked = assist;
  windRange.value = String(conditions.wind);
  gateRange.value = String(conditions.gate);
  sliders();
  dialog('settings').showModal();
};
$('save').onclick = () => {
  assist = assistBox.checked;
  conditions.weather = proposal;
  conditions.wind = +windRange.value;
  conditions.gate = +gateRange.value;
  menuStats();
  dialog('settings').close();
};
$('how').onclick = () => dialog('manual').showModal();
document
  .querySelectorAll<HTMLButtonElement>('.close')
  .forEach((b) => (b.onclick = () => b.closest('dialog')!.close()));
const mute = () => {
  sound.muted = !sound.muted;
  const b = $('audio');
  b.replaceChildren(createElement(sound.muted ? VolumeX : Volume2));
  b.title = sound.muted ? 'Włącz dźwięk (M)' : 'Wycisz (M)';
  b.setAttribute('aria-label', b.title);
  if (sound.muted) sound.off();
  else if (active()) sound.start();
};
$('audio').onclick = mute;
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen().catch(() => {});
};
document.onfullscreenchange = () => {
  const b = $('full');
  b.replaceChildren(createElement(document.fullscreenElement ? Minimize : Maximize));
  b.title = document.fullscreenElement ? 'Zamknij pełny ekran' : 'Pełny ekran';
  b.setAttribute('aria-label', b.title);
};

type Mode = 'home' | 'loading' | 'playing' | 'replay' | 'scores';
let mode: Mode = 'home',
  paused = false;
let world: World | undefined;
let jump = new Jump(conditions);
let trace: Frame[] = [],
  view = 0,
  liveCamera = 0,
  replayCursor = 0;
let last = 0,
  elapsed = 0,
  frames = 0;
const held = new Set<string>();
let mouseX: number | null = null;
const touch = matchMedia('(pointer:coarse)');
const active = () => mode === 'playing' || mode === 'replay';
const ready = () => active() && !paused;
const frame = () => (mode === 'replay' ? trace[Math.floor(replayCursor)]! : jump.frame);
function closePanels() {
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
}
function menus() {
  $('home').hidden = mode !== 'home' && mode !== 'loading';
  $('game').hidden = !active();
  $('controls').hidden = mode === 'scores';
  $('camera').hidden = $('pause').hidden = !active();
  $('skip').hidden = mode !== 'replay';
  $('guide').hidden = mode === 'replay';
  $('feedback').textContent = '';
}
function clear() {
  held.clear();
  mouseX = null;
  $('left').classList.remove('held');
  $('right').classList.remove('held');
}
function home() {
  mode = 'home';
  paused = false;
  clear();
  closePanels();
  menus();
  menuStats();
  sound.off();
}
async function start() {
  if (mode === 'loading') return;
  closePanels();
  clear();
  paused = false;
  mode = 'loading';
  sound.start();
  if (!world) {
    button('play').disabled = true;
    const label = $('play').lastChild!;
    label.textContent = ' Ładowanie 3D…';
    try {
      const { World } = await import('./world');
      world = new World($<HTMLCanvasElement>('world'));
    } catch (error) {
      console.error(error);
      home();
      dialog('unavailable').showModal();
      return;
    } finally {
      button('play').disabled = false;
      label.textContent = ' Rozpocznij skok';
    }
  }
  conditions.seed = Math.random() * Math.PI * 2;
  jump = new Jump(conditions);
  trace = [];
  frames = 0;
  elapsed = 0;
  view = liveCamera;
  world.setup(conditions);
  mode = 'playing';
  menus();
  paint();
  last = performance.now();
}
function pause() {
  if (!ready()) return;
  paused = true;
  sound.off();
  clear();
  dialog('intermission').showModal();
}
function resume() {
  dialog('intermission').close();
  paused = false;
  last = performance.now();
  sound.start();
}
function changeCamera() {
  if (!active()) return;
  view = (view + 1) % 3;
  if (mode === 'playing') liveCamera = view;
  world?.render(frame(), view);
}
function replay() {
  closePanels();
  clear();
  sound.start();
  mode = 'replay';
  paused = false;
  view = 1;
  const event = trace.findIndex((f) => f.phase === 'stumble' || f.phase === 'flight');
  replayCursor = Math.max(0, event - Math.round(1.7 / (3 * step)));
  last = performance.now();
  menus();
  paint();
}
function scores(repeated = false) {
  mode = 'scores';
  clear();
  sound.off();
  menus();
  if (!repeated) {
    $('results').classList.toggle('failed', !!jump.early);
    if (jump.early) {
      $('personal').textContent = 'Próba nieważna';
      $('length').textContent = 'Upadek';
      $('total').textContent = '0 pkt';
      $('marks').innerHTML = '<b>Za wczesne wybicie</b><span>' + number(jump.early.speed) + ' km/h</span>';
      $('timing').textContent = 'Wybicie ' + number(jump.early.distanceToLip) + ' m przed krawędzią progu';
      $('judges').replaceChildren();
      $('points').replaceChildren();
      $('advice').textContent =
        'Poczekaj z wybiciem, aż znacznik wejdzie w zielone pole tuż przy końcu najazdu.';
    } else summary(jump.result!);
  }
  dialog('results').showModal();
}
function summary(r: Result) {
  const high = r.landing !== 'Upadek' && r.meters > best;
  $('personal').textContent = high ? 'Nowy rekord osobisty' : 'Wynik skoku';
  if (high) {
    best = r.meters;
    try {
      localStorage.setItem('krokiew.best', String(best));
    } catch {}
  }
  $('length').textContent = number(r.meters) + ' m';
  $('total').textContent = number(r.total) + ' pkt';
  $('marks').innerHTML =
    '<b>' +
    r.landing +
    '</b><span>' +
    number(r.speed) +
    ' km/h</span><span>Lot ' +
    number(r.duration) +
    ' s</span><span>↑ ' +
    number(r.height) +
    ' m</span>';
  const when = r.takeoff === -2 ? 'brak' : number((-r.takeoff * r.speed) / 3.6) + ' m przed progiem';
  $('timing').innerHTML =
    '<span>Wybicie <b>' + when + '</b></span><span>Wiatr <b>' + signed(r.wind) + ' m/s</b></span>';
  const lo = r.judges.indexOf(Math.min(...r.judges)),
    hi = r.judges.lastIndexOf(Math.max(...r.judges));
  $('judges').innerHTML = r.judges
    .map((v, i) => '<b class="' + (i === lo || i === hi ? 'drop' : '') + '">' + number(v) + '</b>')
    .join('');
  $('points').innerHTML = [
    ['Odległość', number(r.lengthPoints)],
    ['Styl', number(r.style)],
    ['Wiatr', signed(r.windPoints)],
    ['Belka', signed(r.gatePoints)],
  ]
    .map(([n, v]) => '<span><small>' + n + '</small><b>' + v + '</b></span>')
    .join('');
  $('advice').textContent = r.advice;
}
for (const id of ['play', 'practice', 'again', 'restart']) $(id).onclick = start;
$('pause').onclick = pause;
$('resume').onclick = resume;
$('camera').onclick = changeCamera;
$('replay').onclick = replay;
$('skip').onclick = () => scores(true);
document.querySelectorAll<HTMLButtonElement>('.back').forEach((b) => (b.onclick = home));
dialog('intermission').oncancel = (e) => {
  e.preventDefault();
  resume();
};
dialog('results').oncancel = (e) => {
  e.preventDefault();
  home();
};
window.onblur = () => {
  clear();
  pause();
};
document.onvisibilitychange = () => {
  if (document.hidden) pause();
};
const act = button('act');
function action() {
  if (!ready() || mode !== 'playing') return;
  jump.press();
}
// Use the entire scene as a trigger. The separate toolbar and steering
// controls must never fire a takeoff or landing.
$('game').onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest('#left,#right,#skip')) return;
  e.preventDefault();
  if (e.pointerType === 'mouse') mouseX = e.clientX;
  action();
};
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !ready() || mode !== 'playing') return;
  const dx = mouseX === null ? e.movementX : e.clientX - mouseX;
  mouseX = e.clientX;
  if (!(e.target as Element).closest('#game') || held.has('left') || held.has('right')) return;
  jump.leanBy(dx / clamp(innerWidth * 0.14, 100, 215));
});
act.onclick = (e) => {
  if (e.detail === 0) action();
};
for (const id of ['left', 'right']) {
  const b = $(id);
  b.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    held.add(id);
    b.classList.add('held');
  };
  b.onlostpointercapture = () => {
    held.delete(id);
    b.classList.remove('held');
  };
}
function direction() {
  return (
    Number(held.has('right') || held.has('KeyD') || held.has('ArrowRight')) -
    Number(held.has('left') || held.has('KeyA') || held.has('ArrowLeft'))
  );
}
window.onkeyup = (e) => {
  held.delete(e.code);
};
window.onkeydown = (e) => {
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.composedPath().some((el) => el instanceof HTMLElement && el.tagName === 'ADVENT-BADGE')
  )
    return;
  if (dialog('settings').open || dialog('manual').open || dialog('unavailable').open) return;
  if (e.code === 'Escape') {
    if (ready()) {
      e.preventDefault();
      pause();
    }
    return;
  }
  if (paused) return;
  if (e.code === 'Space') {
    if (
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      !active() &&
      !['again', 'play'].includes(e.target.id)
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    if (mode === 'home' || mode === 'scores') void start();
    else if (mode === 'replay') scores(true);
    else action();
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyM') mute();
  if (e.code === 'KeyR' && mode !== 'home') void start();
  if (e.code === 'KeyC') changeCamera();
  if (ready()) held.add(e.code);
};
function meter(value: number, low: number, high: number) {
  $('meter').hidden = false;
  $('needle').style.left = clamp(value) * 100 + '%';
  $('zone').style.left = low * 100 + '%';
  $('zone').style.width = (high - low) * 100 + '%';
  act.classList.toggle('ready', value >= low && value <= high);
}
function set(id: string, text: string) {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
}
function hud(f: Frame) {
  const run = f.phase === 'inrun',
    flight = f.phase === 'flight',
    gate = f.phase === 'gate';
  const stumble = f.phase === 'stumble';
  const after = !run && !gate && !flight && !stumble;
  const inReplay = mode === 'replay';
  set(
    'state',
    inReplay
      ? 'Powtórka  ×0,65'
      : gate
        ? 'Belka ' + conditions.gate
        : stumble
          ? f.roll > 0
            ? 'Upadek'
            : 'Wybicie'
          : run
            ? 'Najazd'
            : flight
              ? 'Odległość'
              : 'Wynik',
  );
  set('metric', number(after ? jump.result!.meters : flight ? f.s : f.speed * 3.6));
  set('unit', run || gate || stumble ? 'km/h' : 'm');
  set(
    'gust',
    number(Math.abs(f.head)) +
      ' m/s · ' +
      windName(f.head).toLowerCase() +
      (f.side > 0.55 ? ' →' : f.side < -0.55 ? ' ←' : ''),
  );
  $('airData').hidden = !flight;
  if (flight) set('airData', number(f.height) + ' m nad śniegiem');
  if (inReplay) return;
  let tip = '',
    msg = '',
    command = '',
    steer = false;
  $('balance').hidden = true;
  $('meter').hidden = true;
  act.classList.remove('ready');
  if (gate) {
    tip = 'Najazd ruszy sam. Poczekaj na zielone pole.';
    msg = weathers[conditions.weather]!.name + ' · ' + weathers[conditions.weather]!.temp + '°C';
  } else if (run) {
    if (jump.takeoffPressed) {
      tip = 'Wybicie';
    } else {
      tip =
        f.s <= -35
          ? 'Poczekaj · do progu ' + Math.round(-f.s) + ' m'
          : touch.matches
            ? 'Wybij się w zielonym polu'
            : 'Kliknij, gdy znacznik wejdzie w zielone pole';
      command = 'Wybicie';
      meter(f.s < -35 ? (0.27 * (1 + f.s / 96)) / (1 - 35 / 96) : 1 + (0.73 * f.s) / 35, 0.885, 0.99);
    }
  } else if (stumble) {
    msg = f.roll > 0 ? 'Upadek' : 'Za wczesne wybicie';
    tip = 'Wybicie ' + number(jump.early!.distanceToLip) + ' m przed krawędzią progu';
  } else if (flight) {
    if (f.flight < 1.6)
      msg =
        jump.takeoffQuality > 0.86
          ? 'Świetne wybicie'
          : jump.takeoffQuality > 0.48
            ? 'Dobre wybicie'
            : jump.takeoffPressed
              ? 'Za wcześnie'
              : 'Brak wybicia';
    if (jump.landingPressed) {
      tip = 'Przygotowanie do lądowania';
    } else {
      steer = true;
      $('balance').hidden = false;
      $('lean').style.left = clamp(0.5 + f.error * 0.43) * 100 + '%';
      const correction = f.error < -0.22 ? 1 : f.error > 0.22 ? -1 : 0;
      $('balance').classList.toggle('off', correction !== 0);
      set('correction', correction === 1 ? 'W prawo →' : correction === -1 ? '← W lewo' : 'Równowaga');
      if (f.estimated < 1.85 && f.flight > 0.85) {
        command = 'Telemark';
        tip = touch.matches ? 'Telemark w zielonym polu' : 'Kliknij w zielonym polu · telemark';
        meter(1 - f.estimated / 1.85, 0.7, 0.936);
      } else tip = touch.matches ? 'Utrzymaj znacznik pośrodku' : 'Poruszaj myszą, by utrzymać pozycję';
    }
  } else {
    msg = f.landing;
    tip = number(jump.result!.meters) + ' m  ·  ' + number(jump.result!.total) + ' pkt';
  }
  set('tip', tip);
  set('feedback', msg);
  $('game').classList.toggle('clickable', !!command);
  $('left').hidden = $('right').hidden = !steer;
  act.hidden = !command;
  set('command', command);
}
function paint() {
  const f = frame();
  hud(f);
  world!.render(f, view);
  sound.update(f);
}
function tick(dt: number) {
  if (mode === 'replay') {
    replayCursor += (dt * 0.65) / (step * 3);
    if (replayCursor >= trace.length - 1) {
      scores(true);
      return;
    }
  } else {
    const f = jump.frame;
    const slow = !assist
      ? 1
      : f.phase === 'inrun'
        ? 1 - 0.5 * smooth((21 + f.s) / 13)
        : f.phase === 'stumble'
          ? 0.64 + 0.36 * smooth((f.stumble - 0.75) / 0.6)
          : f.phase === 'flight'
            ? 1 - 0.51 * smooth((1.57 - f.estimated) / 0.89)
            : 1;
    elapsed += dt * slow;
    while (elapsed >= step && f.phase !== 'finish') {
      jump.advance(direction());
      elapsed -= step;
      if (frames++ % 3 === 0) trace.push({ ...f });
    }
    if (f.phase === 'finish') {
      scores();
      return;
    }
  }
  paint();
}
const snow = $<HTMLCanvasElement>('flakes'),
  g = snow.getContext('2d')!;
const dots = Array.from({ length: 138 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() ** 3 * 2 + 0.32,
}));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lastDraw = -100;
function resize() {
  world?.resize();
  if (world && active()) world.render(frame(), view);
  snow.width = innerWidth;
  snow.height = innerHeight;
  lastDraw = -100;
}
window.addEventListener('resize', resize);
resize();
function menuSnow(t: number) {
  if ((reduced.matches && lastDraw >= 0) || t - lastDraw < 34) return;
  lastDraw = t;
  g.clearRect(0, 0, snow.width, snow.height);
  g.fillStyle = 'rgba(236,245,255,.62)';
  for (const d of dots) {
    g.beginPath();
    g.arc(
      (d.x * snow.width + t * 0.021 * d.r) % snow.width,
      (d.y * snow.height + t * 0.046 * d.r) % snow.height,
      d.r,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
}
function loop(t: number) {
  requestAnimationFrame(loop);
  if (mode === 'home') menuSnow(t);
  else if (ready()) tick(clamp((t - last) / 1000, 0, 0.085));
  last = t;
}
requestAnimationFrame(loop);
