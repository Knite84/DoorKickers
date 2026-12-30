// North-up tactical map navigation in world metres, independent of the player and overhead camera.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const center = bounds => [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
const fitSpan = (bounds, aspect) => Math.max(bounds.maxZ - bounds.minZ, (bounds.maxX - bounds.minX) / aspect) * 1.14;

export function createMapNavigation(site, area = site) {
  let aspect = 1, position = center(site), span = fitSpan(site, aspect), fitted = site;
  const constrain = () => {
    span = clamp(span, 10, Math.max(10, fitSpan(area, aspect)));
    const half = [span * aspect / 2, span / 2];
    position = position.map((value, i) => {
      const low = i ? area.minZ : area.minX, high = i ? area.maxZ : area.maxX;
      return clamp(value, low - half[i] * .25, high + half[i] * .25);
    });
  };
  function fit(bounds) {
    fitted = bounds; position = center(bounds); span = fitSpan(bounds, aspect); constrain();
  }
  return {
    resize(width, height) {
      if (!(width > 0 && height > 0)) return;
      aspect = width / height;
      if (fitted) fit(fitted); else constrain();
    },
    overview: () => fit(area),
    house: () => fit(site),
    centerOn(point) { fitted = null; position = [...point]; constrain(); },
    // Screen coordinates in [0,1], with z increasing down the screen.
    zoom(factor, x = .5, y = .5) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      const next = clamp(span * factor, 10, Math.max(10, fitSpan(area, aspect)));
      if (next === span) return;
      fitted = null;
      position[0] += (x - .5) * aspect * (span - next);
      position[1] += (y - .5) * (span - next);
      span = next; constrain();
    },
    pan(dx, dy) {
      fitted = null;
      position[0] -= dx * aspect * span; position[1] -= dy * span; constrain();
    },
    project([x, z]) { return [(.5 + (x - position[0]) / (span * aspect)), (.5 + (z - position[1]) / span)]; },
    get view() { return { position: [...position], span, aspect }; },
  };
}

// Exact target house center in the playable map's coordinate frame.
export function targetHouse(map) {
  if (!map.area || !map.origin) return null;
  const lot = map.area.lots.find(l => l.position[0] === map.origin[0] && l.position[2] === map.origin[1]);
  if (!lot) return null;
  const [x, z] = lot.houseOffset ?? [0, 0];
  return [x * Math.cos(lot.yaw) + z * Math.sin(lot.yaw), -x * Math.sin(lot.yaw) + z * Math.cos(lot.yaw)];
}
