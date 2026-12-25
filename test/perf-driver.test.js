import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createScenarioDriver } from '../scripts/perf-driver.mjs';
import { fixtures } from '../scripts/perf-fixtures.mjs';

test('driver aims, fires and checks new damage for each scheduled burst', () => {
  let yaw = 0, pitch = 0, firing = false, shots = 0, intact = [true, true, true];
  const game = {
    aim: () => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)],
    eye: () => [0.468, 4.85, -1.95],
    look: (h, v) => { yaw -= h; pitch += v; },
    setFiring: value => { firing = value; },
    shoot: () => { shots++; },
    reload: () => true,
    snapshot: () => ({ shots, intact: [...intact] }),
  };
  const driver = createScenarioDriver(fixtures.breach, game, 0);
  for (let i = 0; i < 3; i++) {
    const time = (5 + i * 15) * 1000;
    driver.tick(time); assert.equal(firing, true); intact[i] = false; driver.tick(time + 1000);
    if (i < 2) driver.tick((12 + i * 15) * 1000);
  }
  const result = driver.stop();
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.events.filter(e => e.type === 'burst').map(e => [e.shots, e.broken]), [[1, 1], [1, 1], [1, 1]]);
  assert.equal(firing, false);
});
