import test from 'node:test';
import assert from 'node:assert/strict';
import { Jump, defaults, track, ground, step, weathers, rad } from '../src/physics.ts';

function jump({ lead = 0.115, approach = 0.34, trim = () => 0, ...options } = {}) {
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
    early = jump({ lead: 0.47 });
  const ahead = jump({ trim: () => 1 });
  const balanced = jump({ trim: (f) => Math.max(-1, Math.min(1, -f.error * 4)) });
  assert.ok(base.speed > 89 && base.speed < 95);
  assert.ok(base.meters >= 125 && base.meters <= 140);
  assert.ok(missed.meters < early.meters && early.meters < base.meters - 25);
  assert.ok(ahead.meters < base.meters - 15);
  assert.ok(balanced.meters > base.meters + 5);
  assert.equal(ahead.landing, 'Upadek');
});

test('Telemark versus parallel landing and five judges', () => {
  const r = jump(),
    parallel = jump({ approach: 0 });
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
