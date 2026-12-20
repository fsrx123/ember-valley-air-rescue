// terrain.js — deterministic Ember Valley heightfield: mesas, canyon river, fields, strips.
import { WORLD } from './config.js';

// Small seeded hash noise so the valley is identical on every load.
function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// The river snakes north–south through the valley floor.
export function riverCenterX(z) { return 420 * Math.sin(z / 950) + 180 * Math.sin(z / 430 + 1.7); }
export function riverDistance(x, z) { return Math.abs(x - riverCenterX(z)); }

const MESAS = [
  [-1450, -900, 620, 238], [-1850, 350, 700, 300], [1650, -500, 760, 330],
  [1850, 950, 680, 270], [-900, -1850, 800, 350], [900, -1950, 820, 380],
  [-1950, -1600, 760, 360], [2000, -1750, 720, 340], [150, 2250, 900, 120],
];

export function terrainHeight(x, z) {
  const edge = clamp((Math.max(Math.abs(x), Math.abs(z)) - 1500) / 1100, 0, 1);
  let h = 38 + smoothNoise(x, z, 900) * 46 + smoothNoise(x, z, 260) * 14;
  h += edge * edge * 420;                                   // valley walls
  for (const [mx, mz, r, top] of MESAS) {
    const d = Math.hypot(x - mx, z - mz) / r;
    if (d < 1.25) {
      const t = clamp((1.25 - d) / 0.45, 0, 1);
      const plateau = top + smoothNoise(x, z, 300) * 10;
      h = Math.max(h, lerp(h, plateau, t * t * (3 - 2 * t)));
    }
  }
  const rd = riverDistance(x, z);
  if (rd < 210) h = lerp(14, h, clamp((rd - 55) / 155, 0, 1));   // carve the river bed
  // Flatten both strips so landings are honest.
  for (const s of [WORLD.runway, WORLD.mesaStrip]) {
    const dx = x - s.x, dz = z - s.z;
    const along = dx * Math.sin(s.heading) + dz * Math.cos(s.heading);
    const across = dx * Math.cos(s.heading) - dz * Math.sin(s.heading);
    const da = Math.abs(along) - s.length / 2, dc = Math.abs(across) - s.width;
    const d = Math.max(da, dc);
    if (d < 190) h = lerp(s.elev, h, clamp(d / 190, 0, 1));
  }
  return h;
}

export function groundColor(x, z, h) {
  const rd = riverDistance(x, z);
  if (rd < 62 && h < 30) return [38, 110, 138];                    // river water
  if (rd < 95 && h < 40) return [196, 164, 110];                  // sandy bank
  const patch = smoothNoise(x + 5000, z - 3000, 420);
  if (h > 300) return [122, 74, 62];                               // high rock
  if (h > 210) return [158, 92, 64];                               // mesa cap rock
  if (h > 130) return [178, 112, 70];                              // scree slope
  if (patch > 0.62 && h < 95) return [104, 128, 66];               // irrigated fields
  if (patch < 0.3 && h < 90) return [150, 132, 74];                // dry grass
  return [186, 128, 78];                                           // valley floor
}

// Deterministic scatter: pines on slopes, cacti and rocks on the floor, town lights.
export function scatterProps() {
  const props = [];
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 0) / 4294967296); };
  for (let i = 0; i < 900; i++) {
    const x = (rnd() - 0.5) * 4600, z = (rnd() - 0.5) * 4600;
    const h = terrainHeight(x, z);
    if (riverDistance(x, z) < 90) continue;
    if (Math.abs(x - WORLD.runway.x) < 160 && Math.abs(z - WORLD.runway.z) < 480) continue;
    const kind = h > 120 ? 'pine' : (rnd() < 0.45 ? 'cactus' : (rnd() < 0.6 ? 'rock' : 'pine'));
    props.push({ kind, x, z, h, s: 0.7 + rnd() * 0.9, lean: rnd() * 0.14 - 0.07 });
  }
  const town = [];
  for (let i = 0; i < 46; i++) {
    const x = 330 + rnd() * 520, z = 1450 + rnd() * 620;
    town.push({ x, z, h: terrainHeight(x, z), w: 14 + rnd() * 22, d: 12 + rnd() * 18,
      tall: 9 + rnd() * 20, warm: 0.55 + rnd() * 0.45 });
  }
  return { props, town };
}

export const FIRES_SEED = 987654;
