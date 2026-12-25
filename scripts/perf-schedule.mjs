// Pure benchmark schedule. The caller must apply actions through the game at simulation ticks.
export function sweepYaw(initialYaw, seconds) {
  if (!Number.isFinite(initialYaw) || !Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid sweep input');
  return initialYaw + Math.PI / 4 * Math.sin(2 * Math.PI * seconds / 10);
}

export function createBreachSchedule(bursts, reloads = [12, 27]) {
  if (!Array.isArray(bursts) || bursts.length !== 3 || bursts.some((burst, i) => !Number.isFinite(burst.at) || !Number.isFinite(burst.seconds) || burst.at < 0 || burst.seconds <= 0 || (i > 0 && burst.at < bursts[i - 1].at + bursts[i - 1].seconds))) throw new RangeError('Invalid bursts');
  if (!Array.isArray(reloads) || reloads.some((time, i) => !Number.isFinite(time) || time < 0 || (i && time <= reloads[i - 1]) || bursts.some(burst => time >= burst.at && time < burst.at + burst.seconds))) throw new RangeError('Invalid reload times');
  let previous = 0, current = -1, nextReload = 0;
  return {
    tick(seconds) {
      if (!Number.isFinite(seconds) || seconds < previous) throw new RangeError('Schedule time went backwards');
      const active = bursts.findIndex(burst => seconds >= burst.at && seconds < burst.at + burst.seconds);
      const missed = bursts.flatMap((burst, i) => previous < burst.at && seconds >= burst.at + burst.seconds ? [i] : []);
      const ended = current >= 0 && current !== active ? current : null;
      const started = active >= 0 && active !== current ? active : null;
      let reload = false;
      if (nextReload < reloads.length && seconds >= reloads[nextReload]) {
        reload = true;
        while (nextReload < reloads.length && seconds >= reloads[nextReload]) nextReload++;
      }
      previous = seconds; current = active;
      return { active: active < 0 ? null : active, started, ended, reload, missed };
    },
  };
}
