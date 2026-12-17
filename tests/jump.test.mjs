import test from 'node:test';
import assert from 'node:assert/strict';
import { Jump, defaults, track, ground, step, weathers, rad } from '../src/physics.ts';

function jump({ lead = 0.115, approach = 0.34, trim = () => 0, mouse = false, ...options } = {}) {
  const jump = new Jump({ ...defaults, ...options });
  const f = jump.frame;
  const phases = new Set();
  for (let i = 0; i < 24 / step && f.phase !== 'finish'; i++) {
    phases.add(f.phase);
    if (f.phase === 'inrun' && !jump.takeoffPressed && f.s >= -f.speed * lead) {
      assert.ok(jump.press());
      assert.equal(jump.press(), false);
    }
    if (f.phase === 'flight' && !jump.landingPressed && f.estimated < approach) {
      jump.press();
    }
    if (mouse && f.phase === 'flight' && i % 12 === 0) jump.leanBy(-0.6 * f.error);
    jump.advance(trim(f));
    assert.ok(Number.isFinite(f.x + f.y + f.z + f.speed + f.angle) && f.height >= 0);
  }
  assert.equal(f.phase, 'finish');
  assert.deepEqual([...phases], ['gate', 'inrun', 'flight', 'outrun']);
  assert.ok(jump.result);
  return jump.result;
}

test('Ramp lip, landing profile and arc length use one coordinate system', () => {
  assert.equal(track(0).y, -3.13);
  assert.ok(Math.abs(track(-0.01).angle / rad + 11) < 0.01);
  assert.ok(Math.abs(track(125).angle / rad + 34.3) < 0.01);
  for (let s = 0; s < 300; s += 0.71) assert.ok(Math.abs(ground(track(s).x).s - s) < 1e-6);
});

test('Takeoff timing and pitch control affect flight independently', () => {
  const base = jump(),
    missed = jump({ lead: 0 }),
    early = jump({ lead: 0.24 });
  const ahead = jump({ trim: () => 1 });
  const balanced = jump({ trim: (f) => Math.max(-1, Math.min(1, -f.error * 4)) });
  assert.ok(base.speed > 89 && base.speed < 95);
  assert.ok(balanced.meters >= 130 && balanced.meters <= 150);
  assert.ok(missed.meters < early.meters && early.meters < base.meters - 10);
  assert.ok(ahead.meters < base.meters - 15);
  assert.ok(balanced.meters > base.meters + 20);
  assert.equal(ahead.landing, 'Upadek');
});

test('Telemark requires a balanced flight as well as a correctly timed landing', () => {
  const r = jump({ mouse: true }),
    parallel = jump({ mouse: true, approach: 0 });
  assert.equal(jump().landing, 'Równolegle');
  assert.equal(r.landing, 'Telemark');
  assert.equal(parallel.landing, 'Równolegle');
  assert.ok(r.style > parallel.style);
  assert.equal(r.judges.length, 5);
  assert.equal(
    r.style,
    [...r.judges]
      .sort((a, b) => a - b)
      .slice(1, -1)
      .reduce((a, b) => a + b),
  );
  assert.equal(r.total, Math.round((r.style + r.windPoints + r.gatePoints + r.lengthPoints) * 10) / 10);
});

test('Early jump leaves the ice, hits the slope and slides without a score, even close to the lip', () => {
  for (const distance of [92, 81, 60, 44, 35, 29, 17, 12, 8, 6.8]) {
    const j = new Jump(defaults),
      f = j.frame;
    for (let i = 0; i < 1200 && (f.phase !== 'inrun' || f.s < -distance); i++) j.advance(0);
    assert.ok(j.press());
    assert.equal(j.press(), false);
    assert.equal(f.phase, 'stumble');
    let highest = 0,
      firstImpact = null;
    for (let i = 0; i < 1200 && f.phase !== 'finish'; i++) {
      j.advance(0);
      assert.ok(Number.isFinite(f.x + f.y + f.speed) && f.height >= 0);
      highest = Math.max(highest, f.height);
      if (f.roll > 0 && firstImpact === null) firstImpact = f.s;
    }
    assert.ok(highest > 0.15 && firstImpact !== null);
    if (distance >= 17) assert.ok(firstImpact < 0);
    assert.ok(f.s > firstImpact);
    assert.ok(j.early.distanceToLip > 6.5);
    assert.equal(f.phase, 'finish');
    assert.equal(f.landing, 'Upadek');
    assert.equal(j.result, null);
  }
});

test('Relative mouse control is inertial and clamped and stops after the landing input', () => {
  const j = new Jump(defaults),
    f = j.frame;
  for (let i = 0; i < 1500 && f.phase !== 'flight'; i++) j.advance(0);
  assert.equal(f.phase, 'flight');
  j.leanBy(100);
  j.advance(0);
  assert.ok(f.trim > 0 && f.trim < 1);
  for (let i = 0; i < 60; i++) j.advance(0);
  assert.ok(f.trim > 0.98 && f.trim <= 1);
  j.leanBy(-2);
  for (let i = 0; i < 60; i++) j.advance(0);
  assert.ok(f.trim < -0.98 && f.trim >= -1);
  assert.ok(j.press());
  j.leanBy(2);
  for (let i = 0; i < 16; i++) j.advance(0);
  assert.ok(f.trim < -0.98);
});

test('Continuously correcting the position improves distance and style in changing winds', () => {
  for (const weather of [0, 1, 2, 3])
    for (const seed of [0, 0.9, 2, 4, 5.6]) {
      const opts = { weather, seed, wind: weathers[weather].wind };
      const idle = jump(opts),
        controlled = jump({ ...opts, mouse: true });
      assert.ok(controlled.meters > idle.meters + 5);
      assert.ok(controlled.style > idle.style);
    }
});

test('Headwind helps distance and is offset in scoring, higher gates add speed', () => {
  const head = jump({ wind: 2 }),
    tail = jump({ wind: -2 });
  assert.ok(head.meters > tail.meters && head.windPoints < 0 && tail.windPoints > 0);
  const low = jump({ gate: 8 }),
    high = jump({ gate: 16 });
  assert.ok(low.speed < high.speed && low.meters < high.meters && low.gatePoints > high.gatePoints);
  assert.deepEqual(jump(), jump());
});

test('All weathers finish at extreme winds, gates and five gust phases, even without input', () => {
  for (let weather = 0; weather < weathers.length; weather++)
    for (const wind of [-3, 0, 3])
      for (const gate of [8, 12, 16])
        for (const seed of [0, 1.3, 2.4, 3.8, 5.1]) {
          for (const lead of [0, 0.115]) {
            const r = jump({ weather, wind, gate, seed, lead, approach: lead ? 0.34 : 0 });
            assert.ok(r.total >= 0 && r.meters > 15 && r.meters < 175 && r.duration > 0);
            assert.equal((r.meters * 2) % 1, 0);
            assert.ok(r.judges.every((n) => n >= 0 && n <= 20));
          }
        }
});
