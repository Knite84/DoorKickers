import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createBreachSchedule, sweepYaw } from '../scripts/perf-schedule.mjs';
import { fixtures } from '../scripts/perf-fixtures.mjs';

test('sweep has the specified amplitude and period', () => {
  assert.ok(Math.abs(sweepYaw(0.2, 2.5) - (0.2 + Math.PI / 4)) < 1e-12);
  assert.ok(Math.abs(sweepYaw(0.2, 7.5) - (0.2 - Math.PI / 4)) < 1e-12);
  assert.ok(Math.abs(sweepYaw(0.2, 10) - 0.2) < 1e-12);
});

test('breach events occur at simulation ticks and skipped bursts are flagged', () => {
  const schedule = createBreachSchedule(fixtures.breach.bursts);
  assert.deepEqual(schedule.tick(5), { active: 0, started: 0, ended: null, reload: false, missed: [] });
  assert.equal(schedule.tick(5).started, null);
  assert.equal(schedule.tick(6).ended, 0);
  assert.equal(schedule.tick(12).reload, true);
  assert.equal(schedule.tick(20).started, 1);
  assert.equal(schedule.tick(21).ended, 1);
  assert.equal(schedule.tick(27).reload, true);
  assert.equal(schedule.tick(35).started, 2);
  assert.equal(schedule.tick(36).ended, 2);
  assert.throws(() => schedule.tick(35), /backwards/);
  assert.deepEqual(createBreachSchedule(fixtures.breach.bursts).tick(6.1).missed, [0]);
});
