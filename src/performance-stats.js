// Measurement primitives shared by the HUD and, later, automatic resolution.
// CPU timings and GPU timings overlap and must never be added together.
export function nearestRank(values, fraction) {
  if (!values.length) return null;
  if (!(fraction > 0 && fraction <= 1)) throw new RangeError('Invalid percentile');
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(fraction * sorted.length) - 1];
}

// Wrap the complete final render path, including any shadow and post passes.
// The output object is reused by the scene, including when stats are hidden.
export function renderWithInfo(info, draw, output) {
  const previous = info.autoReset;
  info.reset(); info.autoReset = false;
  try {
    draw();
    output.calls = info.render.calls;
    output.triangles = info.render.triangles;
  } finally {
    info.autoReset = previous;
  }
}

export function createPerformanceStats({ now = () => performance.now(), keepFull = false } = {}) {
  let frames = [], previousDraw = null, losses = [], hasGpu = false;
  return {
    callback(rawDeltaMs) {
      // Skipped draws can still lose simulation time. Keep these events independent of draws.
      if (Number.isFinite(rawDeltaMs) && rawDeltaMs > 50) {
        const timestamp = now();
        if (!keepFull) losses = losses.filter(loss => loss.timestamp >= timestamp - 2500);
        losses.push({ timestamp, ms: rawDeltaMs - 50 });
      }
    },
    drawn(timestamp, values = {}) {
      if (!Number.isFinite(timestamp) || previousDraw !== null && timestamp <= previousDraw) throw new RangeError('Draw timestamps must increase');
      const interval = previousDraw === null ? null : timestamp - previousDraw;
      previousDraw = timestamp;
      frames.push({ ...values, timestamp, interval });
      // The normal HUD needs only a rolling window; benchmark capture can retain all frames.
      if (!keepFull && frames.length && timestamp - frames[0].timestamp > 2500) {
        const first = frames.findIndex(frame => frame.timestamp >= timestamp - 2000);
        frames = frames.slice(Math.max(0, first));
      }
    },
    gpu(id, ms) {
      if (!Number.isFinite(ms) || ms <= 0) return;
      for (let i = frames.length - 1; i >= 0; i--) if (frames[i].id === id) { frames[i].gpuMs = ms; hasGpu = true; break; }
    },
    clearGpu() { if (hasGpu) { for (const frame of frames) delete frame.gpuMs; hasGpu = false; } },
    snapshot(windowMs = Infinity) {
      const cutoff = now() - windowMs;
      const selected = frames.filter(frame => frame.timestamp >= cutoff);
      const lostMs = losses.reduce((total, loss) => loss.timestamp >= cutoff ? total + loss.ms : total, 0);
      const intervals = selected.map(frame => frame.interval).filter(value => value !== null);
      const sum = intervals.reduce((total, value) => total + value, 0);
      const median = key => nearestRank(selected.map(frame => frame[key]).filter(Number.isFinite), 0.5);
      return { fps: intervals.length ? 1000 * intervals.length / sum : null, p50: nearestRank(intervals, 0.5), p95: nearestRank(intervals, 0.95),
        simMs: median('simMs'), submitMs: median('submitMs'), otherMs: median('otherMs'), jsMs: median('jsMs'), gpuMs: median('gpuMs'),
        over50: intervals.filter(value => value > 50).length, over100: intervals.filter(value => value > 100).length, lostMs };
    },
    records: () => frames.map(frame => ({ ...frame })),
    reset() { frames = []; previousDraw = null; losses = []; hasGpu = false; },
  };
}

// Queries are polled only on subsequent frames; never wait for the GPU.
export function createGpuTimer(gl) {
  const getExtension = () => { try { return gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch { return null; } };
  let extension = getExtension(), active = null, pending = [], justEnded = null, disjoint = false;
  const valid = () => { try { return !gl.isContextLost(); } catch { return false; } };
  function remove(query) { if (valid()) { try { gl.deleteQuery(query); } catch { /* The context may have just been lost. */ } } }
  function forget() { active = null; pending = []; justEnded = null; }
  function clear() {
    if (active && valid()) { try { gl.endQuery(extension.TIME_ELAPSED_EXT); } catch { /* Context or another query changed. */ } }
    if (active) remove(active.query);
    for (const item of pending) remove(item.query);
    forget();
  }
  return {
    available: () => !!extension && valid(),
    begin(id) {
      justEnded = null;
      if (!extension || !valid() || active || pending.length >= 4) return false;
      let query;
      try {
        if (gl.getQuery(extension.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return false;
        query = gl.createQuery();
      } catch { return false; }
      if (!query) return false;
      try { gl.beginQuery(extension.TIME_ELAPSED_EXT, query); active = { id, query }; return true; }
      catch { remove(query); return false; }
    },
    end() {
      if (!active) return;
      const item = active; active = null;
      try { gl.endQuery(extension.TIME_ELAPSED_EXT); pending.push(item); justEnded = item; }
      catch { remove(item.query); }
    },
    poll() {
      if (!extension || !valid()) { disjoint = true; forget(); return []; }
      try {
        disjoint = Boolean(gl.getParameter(extension.GPU_DISJOINT_EXT));
        if (disjoint) { clear(); return []; }
        const completed = [], remaining = [];
        for (const item of pending) {
          if (item !== justEnded && gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)) {
            const ns = gl.getQueryParameter(item.query, gl.QUERY_RESULT);
            if (Number.isFinite(ns) && ns > 0) completed.push({ id: item.id, ms: ns / 1e6 });
          } else remaining.push(item);
        }
        for (const item of pending) if (!remaining.includes(item)) remove(item.query);
        justEnded = null; pending = remaining; return completed;
      } catch { disjoint = true; clear(); return []; }
    },
    reset: clear,
    // A restored context must never receive query handles from the lost context.
    restore() { forget(); extension = getExtension(); disjoint = false; },
    dispose: clear,
    pending: () => pending.length,
    disjoint: () => disjoint,
  };
}
