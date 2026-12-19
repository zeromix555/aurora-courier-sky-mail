// The Ember Isles: a hand-shaped archipelago of volcanic islands, a river
// valley, a harbour town and one mail runway, all from one height function.

export const RUNWAY = { x: 0, z0: 1680, z1: 2240, alt: 14, width: 64 };
export const TOWN = { x: 460, z: 1900 };

// Island peaks: [x, z, radius, height]. The route threads between them.
const ISLANDS = [
  [-520, -1150, 620, 210], [560, -820, 540, 170], [-760, -260, 700, 300],
  [720, 60, 640, 260], [-620, 620, 660, 340], [780, 900, 700, 300],
  [-1150, 1400, 760, 300], [1250, 1560, 720, 260], [0, 2150, 1050, 55],
  [-1500, -700, 900, 360], [1550, -350, 950, 390], [-1600, 900, 1000, 420],
  [1650, 1250, 980, 400], [120, -1900, 800, 190], [-300, 2750, 1100, 300],
  [900, 2900, 1000, 280],
];

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0041 + z * 0.0027) * 26
    + Math.sin(x * 0.011 - z * 0.0073) * 13
    + Math.sin((x + z) * 0.021) * 5;
}

// Terrain height in metres. Sea level is 0; the runway plateau is flattened.
export function heightAt(x, z) {
  let h = -26 + ridgeNoise(x, z) * 0.35;
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h += peak * Math.exp(-d2 * 1.65);
  }
  if (h > 4) h += ridgeNoise(x, z) * Math.min(1, h / 160);
  h = h < 0 ? h : h * 0.6; // gentle isles, not cliff walls
  // A river valley carves the big western island down to the sea.
  const river = Math.abs(x + 620 - Math.sin(z * 0.004) * 130);
  if (z > 150 && z < 1150 && river < 90) h = Math.min(h, 2 + river * 0.22);
  // Flatten the airfield plateau and the town shelf.
  const rx = Math.max(0, Math.abs(x - RUNWAY.x) - 130);
  const rz = Math.max(0, Math.max(RUNWAY.z0 - 190 - z, z - (RUNWAY.z1 + 190)));
  const rd = Math.hypot(rx, rz);
  if (rd < 340) {
    const t = Math.min(1, rd / 340);
    h = RUNWAY.alt + (h - RUNWAY.alt) * (t * t * (3 - 2 * t));
  }
  const td = Math.hypot(x - TOWN.x, z - TOWN.z);
  if (td < 300) {
    const t = Math.min(1, td / 300);
    h = 16 + (h - 16) * (t * t * (3 - 2 * t));
  }
  return h;
}

// Colour for one terrain quad, by height, slope and a checker of fields.
export function terrainColour(h, slope, x, z, t) {
  if (h < 1.5) { // sea, with a slow dawn sparkle
    const s = 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.037 + t * 1.7);
    return `rgb(${18 + s * 14},${92 + s * 26},${128 + s * 30})`;
  }
  if (h < 7) return '#e8cf96';                       // sand
  if (slope > 1.7) return h > 265 ? '#eef3f7' : '#8a7a63'; // rock / snow
  if (h > 275) return '#f2f6f9';                     // snow caps
  if (h > 165) return '#7d8f57';                     // bare volcanic shoulder
  const field = (Math.floor(x / 180) + Math.floor(z / 180)) % 2 === 0;
  if (h < 42) return field ? '#5da653' : '#82b954';  // patchwork fields
  return field ? '#2f7d46' : '#3c8a4c';              // forest
}

// The mail route: glowing rings threading the isles to the runway.
export function buildRoute(level) {
  const rings = [];
  const n = 7 + level;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    rings.push({
      x: Math.sin(f * Math.PI * 2.2 + level) * 430 * (1 - f * 0.75),
      z: -980 + f * 2450,
      alt: 295 + Math.sin(f * Math.PI * 3 + 1) * 80 - f * 110,
      r: 62 - Math.min(18, level * 3),
      done: false,
    });
  }
  return rings;
}

// Harbour town buildings and lighthouse, placed once from a seeded rng.
export function buildTown(rng) {
  const houses = [];
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2, d = 40 + rng() * 230;
    const x = TOWN.x + Math.cos(a) * d, z = TOWN.z + Math.sin(a) * d * 0.8;
    if (Math.abs(x) < 150) continue;
    houses.push({ x, z, w: 18 + rng() * 24, h: 12 + rng() * 30, hue: rng() });
  }
  return houses;
}

// Pine trees scattered on the forested slopes.
export function buildTrees(rng) {
  const trees = [];
  for (let i = 0; i < 2600 && trees.length < 700; i++) {
    const x = (rng() - 0.5) * 3600, z = -2100 + rng() * 5200;
    const h = heightAt(x, z);
    if (h > 16 && h < 130) trees.push({ x, z, h, s: 0.7 + rng() * 0.9 });
  }
  return trees;
}

// Clouds drifting over the isles.
export function buildClouds(rng) {
  const clouds = [];
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: (rng() - 0.5) * 4200, z: -2300 + rng() * 5600,
      alt: 540 + rng() * 300, s: 55 + rng() * 105, drift: 2 + rng() * 4,
    });
  }
  return clouds;
}

export function seededRng(seedText) {
  let s = 2166136261;
  for (const ch of String(seedText)) { s ^= ch.codePointAt(0); s = Math.imul(s, 16777619); }
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519);
    s ^= s >>> 13;
    return ((s >>> 0) % 100000) / 100000;
  };
}
