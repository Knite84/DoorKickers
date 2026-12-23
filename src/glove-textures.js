import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// Two tileable linear maps packed as height, cavity, roughness and dye.
// All first-person items sample the same pair. Generate once, offline from
// the render loop, without requiring an asset fetch or image decoder.
let tiles;
export function gloveTextures() {
  if (tiles) return tiles;
  const size = 256, cloth = new Uint8Array(size * size * 4), hide = new Uint8Array(cloth.length);
  let seed = 6813;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cells = 22;
  const pores = Array.from({ length: cells * cells }, () => [random(), random(), random()]);
  const byte = x => Math.round(Math.max(0, Math.min(1, x)) * 255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (x + size * y) * 4, u = x / size, v = y / size, fleck = random() - 0.5;
    // A staggered over-under weave, with a finer fibre inside each yarn.
    const a = Math.PI * 32 * u, b = Math.PI * 32 * v;
    const over = Math.cos(a) * Math.cos(b);
    const warp = Math.cos(a * 2), weft = Math.cos(b * 2);
    const yarn = 0.5 + 0.22 * (warp + weft) + 0.22 * over * (warp - weft);
    cloth[i] = byte(yarn + 0.12 * fleck);
    cloth[i + 1] = byte(0.62 + 0.38 * yarn);
    cloth[i + 2] = byte(0.95 - 0.15 * yarn + 0.08 * fleck);
    cloth[i + 3] = byte(0.4 + 0.22 * over + 0.44 * fleck);

    // Distances to the closest two cells give irregular recessed boundaries
    // and smoother, slightly burnished centres in the synthetic leather.
    const px = u * cells, py = v * cells;
    let first = Infinity, second = Infinity, tone = 0;
    for (let j = Math.floor(py) - 1; j <= Math.floor(py) + 1; j++) {
      for (let k = Math.floor(px) - 1; k <= Math.floor(px) + 1; k++) {
        const cell = pores[(k + cells) % cells + ((j + cells) % cells) * cells];
        const d = (px - k - cell[0]) ** 2 + (py - j - cell[1]) ** 2;
        if (d < first) { second = first; first = d; tone = cell[2]; }
        else if (d < second) second = d;
      }
    }
    const grain = 1 - Math.exp(-6 * (second - first));
    hide[i] = byte(0.13 + 0.52 * grain + 0.2 * tone + 0.17 * fleck);
    hide[i + 1] = byte(0.68 + 0.32 * grain);
    hide[i + 2] = byte(0.72 - 0.26 * grain + 0.12 * tone);
    hide[i + 3] = byte(0.28 + 0.43 * tone + 0.35 * fleck);
  }
  const tile = (name, data) => {
    const map = new DataTexture(data, size, size);
    map.name = name;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.magFilter = LinearFilter; map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true; map.needsUpdate = true;
    return map;
  };
  tiles = { cloth: tile('Glove weave', cloth), leather: tile('Glove grain', hide) };
  return tiles;
}
