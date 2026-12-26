import { nearestRank } from './performance-stats.js';

const ceilings = { '720p': [1280, 720], '900p': [1600, 900], '1080p': [1920, 1080] };
const positive = value => Number.isFinite(value) && value > 0;

export function scaleBounds(width, height, dpr, preset) {
  if (!positive(width) || !positive(height)) return null;
  const base = Math.min(positive(dpr) ? dpr : 1, 2) * preset.resolution;
  const cap = ceilings[preset.maxBuffer];
  const upper = cap ? Math.min(base, cap[0] / width, cap[1] / height) : base;
  const lower = Math.min(upper, Math.max(upper * 0.60, Math.min(960 / width, 540 / height)));
  return { upper, lower };
}

export function bufferSize(width, height, ratio) {
  if (!positive(width) || !positive(height) || !positive(ratio)) return null;
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}

// Changing an independent effect does not invalidate the resolution history.
// The caller handles actual CSS/DPR changes and new missions separately.
export function requiresScaleReset(previous, next, oldBounds, newBounds) {
  return previous.preset !== next.preset || (previous.targetFps ?? 0) !== (next.targetFps ?? 0) ||
    oldBounds?.upper !== newBounds?.upper || oldBounds?.lower !== newBounds?.lower;
}

// One step is 5% of the upper bound. A final partial step lands exactly on
// the floor, then the next upward step rejoins the same grid.
export function createScaleController() {
  let upper = 1, lower = 1, step = 20, budget = 0, reason = 'reset';
  let last = null, readyAt = null, elapsed = 0, now = 0;
  let fast = 0, neutral = 0, slowWindow = null;
  let probe = null, probeBlockedUntil = 0, holdUntil = 0;
  let reduction = null, ineffectiveFrom = null;
  const intervals = [];
  const ratio = () => step === 20 ? upper : Math.max(lower, upper * (step / 20));

  function clearStreaks() {
    slowWindow = null;
    fast = neutral = 0;
  }

  function suspend() {
    clearStreaks();
    reduction = ineffectiveFrom = probe = null;
    intervals.length = elapsed = 0;
    last = readyAt = null;
  }

  function reset(bounds, targetFps) {
    suspend();
    upper = bounds?.upper ?? 1;
    lower = bounds?.lower ?? upper;
    step = 20;
    reason = 'reset';
    budget = bounds && (targetFps === 30 || targetFps === 60) ? 1000 / targetFps : 0;
    holdUntil = probeBlockedUntil = 0;
  }

  function adjust(next, why) {
    step = Math.max(Math.floor(20 * lower / upper + 1e-9), Math.min(20, next));
    reason = why;
    clearStreaks();
    readyAt = now + 1000;
  }

  function evaluate() {
    const p75 = nearestRank(intervals, 0.75);
    const slow = p75 > 1.10 * budget + 1e-9;
    const quick = p75 < 0.85 * budget - 1e-9;
    if (probe) {
      if (slow) {
        adjust(probe.from, 'probe reverted');
        probeBlockedUntil = now + 30000;
        probe = null;
        return;
      }
      if (--probe.remaining === 0) probe = null;
    }
    if (!slow) {
      reduction = ineffectiveFrom = slowWindow = null;
      fast = quick ? fast + 1 : 0;
      neutral = !quick && p75 <= 1.03 * budget + 1e-9 ? neutral + 1 : 0;
      if (step === 20) return;
      if (fast >= 5) adjust(step + 1, 'fast');
      else if (neutral >= 10 && now >= probeBlockedUntil) {
        probe = { from: step, remaining: 2 };
        adjust(step + 1, 'probe');
      }
      return;
    }

    fast = neutral = 0;
    if (now < holdUntil) return;
    if (!slowWindow) {
      slowWindow = intervals.slice();
      return;
    }
    // This pair is both the result of the previous reduction and the
    // baseline for the next. Keep the two windows weighted by interval count.
    const median = nearestRank(slowWindow.concat(intervals), 0.5);
    slowWindow = null;
    if (reduction) {
      const ineffective = median > reduction.median * 0.95 + 1e-9;
      if (ineffective && ineffectiveFrom !== null) {
        adjust(ineffectiveFrom, 'Limited benefit');
        holdUntil = now + 15000;
        ineffectiveFrom = reduction = null;
        return;
      }
      ineffectiveFrom = ineffective ? reduction.from : null;
      reduction = null;
    }
    if (ratio() > lower + 1e-9) {
      reduction = { from: step, median };
      adjust(step - 2, 'slow');
    }
  }

  function sample(timestamp) {
    if (!budget || upper === lower || !Number.isFinite(timestamp)) return;
    now = timestamp;
    if (readyAt === null) readyAt = now + 2000;
    if (now < readyAt) return;
    if (last === null || last < readyAt) {
      last = now;
      return;
    }
    if (now <= last) return;
    const interval = now - last;
    last = now;
    intervals.push(interval);
    elapsed += interval;
    if (elapsed >= 1000 - 1e-9 && intervals.length >= 5) {
      evaluate();
      elapsed = intervals.length = 0;
    }
  }

  return {
    reset, suspend, sample,
    get ratio() { return ratio(); },
    get limited() { return now < holdUntil; },
    get reason() { return reason; },
  };
}
