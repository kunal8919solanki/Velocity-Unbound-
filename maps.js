// ============================================================
//  VELOCITY UNBOUND — worlds/maps.js
//  Five open-world map definitions
// ============================================================

import { rand, randRange, TAU, clamp, lerp, fbm2 } from '../core/utils.js';

export const WORLD_SIZE = 2400;
export const HALF_SIZE = WORLD_SIZE / 2;

// ---------- Road path helpers ----------
function ringPath(rng, radius, segments, jitter = 0.16, squash = 1) {
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    const r = radius * (1 - jitter + rng() * jitter * 2);
    pts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * squash });
  }
  return pts;
}

function radialPath(rng, angle, radius, wobble = 0.18, steps = 9) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = t * radius;
    const a = angle + Math.sin(t * Math.PI * 2.2) * wobble * (1 - t * 0.4);
    pts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return pts;
}

function windingPath(rng, startX, startZ, angle, length, turns, amp, steps = 26) {
  const pts = [];
  let x = startX, z = startZ;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = angle + Math.sin(t * Math.PI * 2 * turns) * amp;
    pts.push({ x, z });
    x += Math.cos(a) * (length / steps);
    z += Math.sin(a) * (length / steps);
  }
  return pts;
}

function townGrid(rng, cx, cz, radius, spacing, blocks = 3) {
  const roads = [];
  const n = blocks;
  const half = (n * spacing) / 2;
  for (let i = 0; i <= n; i++) {
    const off = -half + i * spacing;
    const jitter = () => randRange(rng, -spacing * 0.06, spacing * 0.06);
    // horizontal
    roads.push([
      { x: cx - half + jitter(), z: cz + off + jitter() },
      { x: cx + jitter(), z: cz + off + jitter() },
      { x: cx + half + jitter(), z: cz + off + jitter() }
    ]);
    // vertical
    roads.push([
      { x: cx + off + jitter(), z: cz - half + jitter() },
      { x: cx + off + jitter(), z: cz + jitter() },
      { x: cx + off + jitter(), z: cz + half + jitter() }
    ]);
  }
  return roads;
}

function trailPath(rng, startX, startZ, angle, length, turns, amp, steps = 18) {
  return windingPath(rng, startX, startZ, angle, length, turns, amp, steps);
}

// ============================================================
//  MAP 01 — ALPINE SNOWLAND
// ============================================================
const alpine = {
  id: 'alpine',
  name: 'Alpine Snowland',
  subtitle: 'Frozen Peaks',
  emoji: '🏔️',
  description: 'Vast snow-covered mountain ranges, frozen lakes and cliffside highways winding through silent pine forests and mountain villages.',
  tags: ['Snow', 'Mountains', 'Ice', 'Tunnels'],
  cardColors: ['#1b2b44', '#7fb8e8', '#dff0ff'],
  weather: ['clear', 'cloudy', 'snowfall', 'snowstorm', 'fog'],
  defaultWeather: 'snowfall',
  seasons: ['winter'],
  defaultSeason: 'winter',
  defaultTime: 9.5,
  waterLevel: 4,
  waterFrozen: true,
  waterColors: { deep: '#1d4a6b', shallow: '#8fc6e8' },
  terrain: {
    seed: 101, scale: 0.0011, amplitude: 70, base: 34,
    mountainAmp: 210, mountainScale: 0.00055, roughness: 4, ridgeMix: 0.7, flatCenter: 0.30
  },
  terrainColors: (h, slope, x, z) => {
    const snow = [0.93, 0.96, 1.0];
    const rock = [0.36, 0.38, 0.44];
    const forest = [0.16, 0.24, 0.20];
    const ice = [0.72, 0.86, 0.96];
    let c = snow;
    if (slope > 0.34) c = rock;
    else if (h < 26) c = [lerp(forest[0], snow[0], 0.5), lerp(forest[1], snow[1], 0.5), lerp(forest[2], snow[2], 0.5)];
    else if (h < 12) c = ice;
    const v = 0.94 + fbm2(x * 0.02, z * 0.02, 2, 5) * 0.12;
    return [c[0] * v, c[1] * v, c[2] * v];
  },
  sky: {
    sunColor: '#eaf4ff', sunIntensity: 2.5, ambient: '#9fc4e8', ambientIntensity: 0.85,
    hemiGround: '#c8d8e8', fogColor: '#c3d8ea', fogNear: 180, fogFar: 1250,
    skyTop: '#1e4f8f', skyBottom: '#cfe4f5', cloudColor: '#e8f0f8', cloudCover: 0.55
  },
  roads(net, rng) {
    net.addRoad(ringPath(rng, 880, 20, 0.10), { width: 17, surface: 'asphalt', closed: true, type: 'highway', name: 'Frost Ridge Highway' });
    net.addRoad(ringPath(rng, 520, 16, 0.14), { width: 13, surface: 'asphalt', closed: true, type: 'road', name: 'Glacier Loop' });
    net.addRoad(radialPath(rng, 0.4, 900, 0.16), { width: 13, surface: 'asphalt', type: 'road', name: 'North Pass' });
    net.addRoad(radialPath(rng, 2.4, 900, 0.16), { width: 13, surface: 'asphalt', type: 'road', name: 'East Descent' });
    net.addRoad(radialPath(rng, 4.2, 900, 0.18), { width: 12, surface: 'asphalt', type: 'road', name: 'West Valley Road' });
    net.addRoad(windingPath(rng, -300, -250, 1.2, 720, 1.6, 0.55), { width: 11, surface: 'snow', type: 'road', name: 'Serpentine Climb' });
    net.addRoad(windingPath(rng, 260, 300, 3.6, 640, 1.4, 0.5), { width: 11, surface: 'snow', type: 'road', name: 'Old Timber Trail' });
    for (const r of townGrid(rng, -430, 340, 150, 62, 3)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Village Lane' });
    }
    for (const r of townGrid(rng, 420, -380, 140, 58, 2)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Station Road' });
    }
    net.addRoad(trailPath(rng, -700, -520, 0.9, 520, 1.2, 0.6), { width: 7, surface: 'snow', type: 'trail', name: 'Snow Trail' });
    net.addRoad(trailPath(rng, 620, 560, 3.9, 480, 1.1, 0.55), { width: 7, surface: 'snow', type: 'trail', name: 'Ridge Track' });
  },
  props: [
    { fn: 'buildings', style: 'village', count: 46, seed: 21, palette: ['#8a6f5a', '#6f5a48', '#9a8a72', '#5c4a3c'], roofPalette: ['#e8eef5', '#cfd9e4', '#b9c6d4'], zones: [{ x: -430, z: 340, radius: 190 }, { x: 420, z: -380, radius: 170 }] },
    { fn: 'vegetation', type: 'pine', count: 1500, seed: 33, scaleMin: 0.8, scaleMax: 1.7, palette: ['#1f4a33', '#2a5c3e', '#163a28'], trunkColor: '#3a2f24', maxHeight: 78, maxSlope: 0.5 },
    { fn: 'rocks', count: 320, seed: 44, palette: ['#5a6068', '#4a5058', '#6b727a'] },
    { fn: 'streetLights', spacing: 62, color: '#ffe9c4', intensity: 1.3, maxRoads: 6 },
    { fn: 'bridges', deckColor: 0x7b8492, pillarColor: 0x5e6672, railColor: 0xa8b2be }
  ],
  spawns: [
    { x: 0, z: 520, yaw: Math.PI },
    { x: -430, z: 340, yaw: 0.6 },
    { x: 420, z: -380, yaw: 2.1 }
  ],
  pois: [
    { id: 'frost_peak', name: 'Frost Peak Summit', x: 0, z: -880, icon: '⛰️' },
    { id: 'frozen_lake', name: 'Mirror Lake', x: 640, z: 620, icon: '🧊' },
    { id: 'village', name: 'Timber Hollow', x: -430, z: 340, icon: '🏘️' },
    { id: 'station', name: 'Frostline Station', x: 420, z: -380, icon: '🚉' },
    { id: 'glacier', name: 'Glacier Overlook', x: -820, z: -120, icon: '🔭' },
    { id: 'tunnel', name: 'Northgate Tunnel', x: 120, z: -640, icon: '🚇' }
  ]
};

// ============================================================
//  MAP 02 — TROPICAL PARADISE
// ============================================================
const tropical = {
  id: 'tropical',
  name: 'Tropical Paradise',
  subtitle: 'Sun & Surf',
  emoji: '🏝️',
  description: 'A huge tropical coastline with sandy beaches, palm forests, ocean-side highways and long bridges linking multiple islands.',
  tags: ['Beach', 'Islands', 'Ocean', 'Sunset'],
  cardColors: ['#0d5b6b', '#22c1a8', '#ffe6a8'],
  weather: ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunderstorm', 'fog'],
  defaultWeather: 'clear',
  seasons: ['summer'],
  defaultSeason: 'summer',
  defaultTime: 17.2,
  waterLevel: 0,
  waterFrozen: false,
  waterColors: { deep: '#04384f', shallow: '#28b8c8' },
  terrain: {
    seed: 202, scale: 0.0013, amplitude: 42, base: 14,
    mountainAmp: 96, mountainScale: 0.0007, roughness: 4, ridgeMix: 0.45, flatCenter: 0.34
  },
  terrainColors: (h, slope, x, z) => {
    const sand = [0.90, 0.82, 0.62];
    const grass = [0.24, 0.52, 0.22];
    const rock = [0.42, 0.40, 0.36];
    const wet = [0.72, 0.66, 0.48];
    let c = grass;
    if (h < 2.4) c = wet;
    else if (h < 7) c = sand;
    else if (slope > 0.42) c = rock;
    const v = 0.92 + fbm2(x * 0.02, z * 0.02, 2, 9) * 0.16;
    return [c[0] * v, c[1] * v, c[2] * v];
  },
  sky: {
    sunColor: '#fff2d6', sunIntensity: 3.0, ambient: '#a8d8e8', ambientIntensity: 0.95,
    hemiGround: '#d8c9a0', fogColor: '#bfe4ee', fogNear: 260, fogFar: 1600,
    skyTop: '#1462b8', skyBottom: '#d8f0f8', cloudColor: '#ffffff', cloudCover: 0.42
  },
  roads(net, rng) {
    // coastal highway loop
    net.addRoad(ringPath(rng, 900, 22, 0.08, 0.94), { width: 18, surface: 'asphalt', closed: true, type: 'highway', name: 'Coastline Highway' });
    net.addRoad(ringPath(rng, 470, 16, 0.16), { width: 12, surface: 'asphalt', closed: true, type: 'road', name: 'Palm Circuit' });
    net.addRoad(radialPath(rng, 0.15, 920, 0.10), { width: 14, surface: 'asphalt', type: 'road', name: 'Causeway North' });
    net.addRoad(radialPath(rng, 3.3, 920, 0.10), { width: 14, surface: 'asphalt', type: 'road', name: 'Causeway South' });
    net.addRoad(radialPath(rng, 1.7, 880, 0.14), { width: 12, surface: 'asphalt', type: 'road', name: 'East Shore Road' });
    net.addRoad(radialPath(rng, 4.8, 880, 0.14), { width: 12, surface: 'asphalt', type: 'road', name: 'West Shore Road' });
    // beach roads
    net.addRoad(windingPath(rng, -640, 300, 0.2, 700, 1.2, 0.35), { width: 10, surface: 'sand', type: 'road', name: 'Lagoon Beach Road' });
    net.addRoad(windingPath(rng, 520, -420, 3.4, 640, 1.1, 0.32), { width: 10, surface: 'sand', type: 'road', name: 'Sunset Sands' });
    for (const r of townGrid(rng, 300, 300, 120, 58, 2)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Harbour Street' });
    }
    for (const r of townGrid(rng, -320, -330, 110, 54, 2)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Village Road' });
    }
    net.addRoad(trailPath(rng, 700, 480, 2.6, 420, 1.0, 0.5), { width: 7, surface: 'dirt', type: 'trail', name: 'Jungle Track' });
  },
  props: [
    { fn: 'buildings', style: 'village', count: 40, seed: 121, palette: ['#e8dcc0', '#d8c8a8', '#f0e4cc', '#c8b494'], roofPalette: ['#b04a3a', '#8a5a3a', '#c46a4a'], zones: [{ x: 300, z: 300, radius: 160 }, { x: -320, z: -330, radius: 140 }] },
    { fn: 'vegetation', type: 'palm', count: 1100, seed: 133, scaleMin: 0.75, scaleMax: 1.5, palette: ['#2f7a3a', '#3a8a44', '#276a32'], trunkColor: '#6a5236', maxSlope: 0.5 },
    { fn: 'vegetation', type: 'broadleaf', count: 700, seed: 137, scaleMin: 0.7, scaleMax: 1.4, palette: ['#1f6a2c', '#2a7a34', '#185a24'], trunkColor: '#4a3a2a', minHeight: 9, maxSlope: 0.5 },
    { fn: 'rocks', count: 200, seed: 144, palette: ['#7a7468', '#6a6458', '#8a8478'] },
    { fn: 'streetLights', spacing: 70, color: '#fff0cc', intensity: 1.1, maxRoads: 4 },
    { fn: 'bridges', deckColor: 0x9aa4ae, pillarColor: 0x8a949e, railColor: 0xd0d8e0 }
  ],
  spawns: [
    { x: 0, z: 620, yaw: Math.PI },
    { x: 300, z: 300, yaw: 1.2 },
    { x: -320, z: -330, yaw: 0.4 }
  ],
  pois: [
    { id: 'harbour', name: 'Coral Harbour', x: 300, z: 300, icon: '⚓' },
    { id: 'lagoon', name: 'Turquoise Lagoon', x: -640, z: 420, icon: '🏖️' },
    { id: 'waterfall', name: 'Cascade Falls', x: -700, z: -520, icon: '💧' },
    { id: 'island', name: 'Palm Island', x: 820, z: -120, icon: '🌴' },
    { id: 'sunset', name: 'Sunset Point', x: 520, z: 700, icon: '🌅' },
    { id: 'village', name: 'Banyan Village', x: -320, z: -330, icon: '🏘️' }
  ]
};

// ============================================================
//  MAP 03 — DESERT KINGDOM
// ============================================================
const desert = {
  id: 'desert',
  name: 'Desert Kingdom',
  subtitle: 'Dunes & Canyons',
  emoji: '🏜️',
  description: 'Massive desert dunes, deep canyons and rocky mountains crossed by long open highways and abandoned settlements.',
  tags: ['Sand', 'Canyons', 'Dunes', 'Heat'],
  cardColors: ['#7a3f1a', '#e0a04a', '#ffe0a0'],
  weather: ['clear', 'cloudy', 'sandstorm', 'fog'],
  defaultWeather: 'clear',
  seasons: ['summer'],
  defaultSeason: 'summer',
  defaultTime: 18.4,
  waterLevel: -9999,
  waterFrozen: false,
  waterColors: { deep: '#0a4a5a', shallow: '#3aa8b8' },
  terrain: {
    seed: 303, scale: 0.0010, amplitude: 58, base: 26,
    mountainAmp: 150, mountainScale: 0.00062, roughness: 5, ridgeMix: 0.35, flatCenter: 0.22
  },
  terrainColors: (h, slope, x, z) => {
    const sand = [0.86, 0.68, 0.42];
    const dune = [0.92, 0.76, 0.50];
    const rock = [0.56, 0.38, 0.26];
    const dark = [0.44, 0.30, 0.22];
    let c = sand;
    if (slope > 0.36) c = rock;
    else if (h > 90) c = dark;
    else if (h > 40) c = dune;
    const v = 0.90 + fbm2(x * 0.018, z * 0.018, 2, 3) * 0.20;
    return [c[0] * v, c[1] * v, c[2] * v];
  },
  sky: {
    sunColor: '#ffdca8', sunIntensity: 3.3, ambient: '#e8c090', ambientIntensity: 0.9,
    hemiGround: '#c8a070', fogColor: '#e8c898', fogNear: 220, fogFar: 1500,
    skyTop: '#1e6ab0', skyBottom: '#f0d8b0', cloudColor: '#f8e8d0', cloudCover: 0.22
  },
  roads(net, rng) {
    net.addRoad(ringPath(rng, 900, 20, 0.09), { width: 18, surface: 'asphalt', closed: true, type: 'highway', name: 'Sun Highway' });
    net.addRoad(ringPath(rng, 430, 14, 0.18), { width: 12, surface: 'asphalt', closed: true, type: 'road', name: 'Canyon Loop' });
    net.addRoad(radialPath(rng, 0.9, 920, 0.12), { width: 14, surface: 'asphalt', type: 'road', name: 'Route 9' });
    net.addRoad(radialPath(rng, 2.9, 920, 0.12), { width: 14, surface: 'asphalt', type: 'road', name: 'Route 12' });
    net.addRoad(radialPath(rng, 4.9, 900, 0.14), { width: 12, surface: 'asphalt', type: 'road', name: 'Old Mine Road' });
    net.addRoad(windingPath(rng, -700, 200, 0.4, 760, 1.5, 0.5), { width: 10, surface: 'dirt', type: 'road', name: 'Dune Track' });
    net.addRoad(windingPath(rng, 640, -240, 3.2, 700, 1.4, 0.48), { width: 10, surface: 'gravel', type: 'road', name: 'Canyon Rim Road' });
    for (const r of townGrid(rng, 0, 0, 130, 64, 3)) {
      net.addRoad(r, { width: 11, surface: 'asphalt', type: 'street', name: 'Market Street' });
    }
    for (const r of townGrid(rng, -560, -420, 110, 56, 2)) {
      net.addRoad(r, { width: 9, surface: 'gravel', type: 'street', name: 'Ruins Lane' });
    }
    net.addRoad(trailPath(rng, 300, 620, 1.4, 520, 1.2, 0.6), { width: 7, surface: 'sand', type: 'trail', name: 'Sand Trail' });
    net.addRoad(trailPath(rng, -320, -640, 5.2, 480, 1.1, 0.55), { width: 7, surface: 'sand', type: 'trail', name: 'Oasis Path' });
  },
  props: [
    { fn: 'buildings', style: 'village', count: 44, seed: 221, palette: ['#c8a878', '#b89868', '#d8b888', '#a88858'], roofPalette: ['#8a6a48', '#7a5a38', '#9a7a58'], zones: [{ x: 0, z: 0, radius: 180 }, { x: -560, z: -420, radius: 140 }] },
    { fn: 'rocks', count: 620, seed: 244, palette: ['#8a5a3a', '#7a4a2a', '#9a6a4a', '#6a4020'] },
    { fn: 'vegetation', type: 'palm', count: 120, seed: 233, scaleMin: 0.7, scaleMax: 1.2, palette: ['#5a7a3a', '#6a8a44'], trunkColor: '#6a5236', maxHeight: 60 },
    { fn: 'streetLights', spacing: 88, color: '#ffe0b0', intensity: 1.0, maxRoads: 3 },
    { fn: 'scatter', count: 180, seed: 255, palette: ['#8a6a3a', '#6d5a44', '#9a8a6a'], size: [1.2, 2.8] }
  ],
  spawns: [
    { x: 0, z: 560, yaw: Math.PI },
    { x: 0, z: 0, yaw: 0 },
    { x: -560, z: -420, yaw: 1.4 }
  ],
  pois: [
    { id: 'oasis', name: 'Emerald Oasis', x: -320, z: -640, icon: '🌴' },
    { id: 'canyon', name: 'Red Canyon', x: 640, z: -240, icon: '🏞️' },
    { id: 'ruins', name: 'Lost Ruins', x: -560, z: -420, icon: '🏛️' },
    { id: 'market', name: 'Sunmarket', x: 0, z: 0, icon: '🏘️' },
    { id: 'dunes', name: 'Great Dunes', x: 780, z: 620, icon: '🏜️' },
    { id: 'mine', name: 'Abandoned Mine', x: -780, z: 320, icon: '⛏️' }
  ]
};

// ============================================================
//  MAP 04 — NEON MEGACITY
// ============================================================
const neon = {
  id: 'neon',
  name: 'Neon Megacity',
  subtitle: 'After Dark',
  emoji: '🌃',
  description: 'A vast metropolitan city of skyscrapers, multi-lane highways, flyovers, tunnels and neon-lit wet streets across six districts.',
  tags: ['City', 'Night', 'Neon', 'Highways'],
  cardColors: ['#0a0a1e', '#7a2bff', '#00e5ff'],
  weather: ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunderstorm', 'fog'],
  defaultWeather: 'lightRain',
  seasons: ['spring', 'summer', 'autumn', 'winter'],
  defaultSeason: 'summer',
  defaultTime: 21.5,
  waterLevel: -9999,
  waterFrozen: false,
  waterColors: { deep: '#061a2a', shallow: '#1a6a8a' },
  terrain: {
    seed: 404, scale: 0.0016, amplitude: 14, base: 12,
    mountainAmp: 0, mountainScale: 0.0008, roughness: 3, ridgeMix: 0.2, flatCenter: 0.85
  },
  terrainColors: (h, slope, x, z) => {
    const concrete = [0.30, 0.32, 0.36];
    const park = [0.16, 0.34, 0.18];
    const asphalt = [0.16, 0.17, 0.20];
    const d = Math.hypot(x, z);
    let c = concrete;
    if (d > 700) c = asphalt;
    else if (d < 260) c = concrete;
    const v = 0.88 + fbm2(x * 0.03, z * 0.03, 2, 13) * 0.22;
    return [c[0] * v, c[1] * v, c[2] * v];
  },
  sky: {
    sunColor: '#c8d8ff', sunIntensity: 1.4, ambient: '#4a5a8a', ambientIntensity: 0.7,
    hemiGround: '#2a2a4a', fogColor: '#101828', fogNear: 140, fogFar: 900,
    skyTop: '#05060f', skyBottom: '#1a2440', cloudColor: '#2a3350', cloudCover: 0.6
  },
  neonColors: ['#00e5ff', '#ff2d95', '#7a2bff', '#39ff88', '#ffb300', '#ff4d5e'],
  roads(net, rng) {
    // outer ring highway
    net.addRoad(ringPath(rng, 880, 24, 0.03), { width: 22, surface: 'asphalt', closed: true, type: 'highway', name: 'Perimeter Expressway' });
    net.addRoad(ringPath(rng, 560, 20, 0.03), { width: 20, surface: 'asphalt', closed: true, type: 'highway', name: 'Inner Ring' });
    // radials
    for (let i = 0; i < 4; i++) {
      net.addRoad(radialPath(rng, i * Math.PI / 2 + 0.2, 900, 0.05), { width: 20, surface: 'asphalt', type: 'highway', name: `Radial ${i + 1}` });
    }
    // downtown grid
    for (const r of townGrid(rng, 0, 0, 300, 88, 5)) {
      net.addRoad(r, { width: 14, surface: 'asphalt', type: 'street', name: 'Downtown Ave' });
    }
    // residential district
    for (const r of townGrid(rng, 620, 520, 200, 70, 3)) {
      net.addRoad(r, { width: 11, surface: 'asphalt', type: 'street', name: 'Residential St' });
    }
    // industrial
    for (const r of townGrid(rng, -640, 480, 200, 76, 3)) {
      net.addRoad(r, { width: 12, surface: 'asphalt', type: 'street', name: 'Industrial Way' });
    }
    // commercial
    for (const r of townGrid(rng, 600, -520, 190, 72, 3)) {
      net.addRoad(r, { width: 12, surface: 'asphalt', type: 'street', name: 'Commercial Blvd' });
    }
    // park loop
    net.addRoad(ringPath(rng, 330, 14, 0.05), { width: 11, surface: 'asphalt', closed: true, type: 'road', name: 'Central Park Loop' });
  },
  props: [
    { fn: 'buildings', style: 'city', count: 240, seed: 321, neon: ['#00e5ff', '#ff2d95', '#7a2bff', '#39ff88', '#ffb300'], windowColor: '#ffe0a8', emissiveIntensity: 1.5, palette: ['#2a2f3a', '#1e2430', '#343a48', '#22283a', '#3a4050'], roofPalette: ['#1a1f28', '#242a34'], zones: [{ x: 0, z: 0, radius: 340, heightScale: 1.25 }, { x: 620, z: 520, radius: 220, heightScale: 0.4 }, { x: -640, z: 480, radius: 220, heightScale: 0.5 }, { x: 600, z: -520, radius: 210, heightScale: 0.55 }] },
    { fn: 'vegetation', type: 'broadleaf', count: 420, seed: 333, scaleMin: 0.6, scaleMax: 1.1, palette: ['#1a4a24', '#225a2c', '#143a1c'], trunkColor: '#3a2f24', zones: [{ x: 0, z: 0, radius: 330 }], maxSlope: 0.6 },
    { fn: 'streetLights', spacing: 42, color: '#cfe4ff', intensity: 2.0, maxRoads: 12 },
    { fn: 'scatter', count: 90, seed: 355, palette: ['#2a2f3a', '#1e2430'], size: [1.2, 2.4], metalness: 0.6 }
  ],
  spawns: [
    { x: 0, z: 420, yaw: Math.PI },
    { x: 0, z: 0, yaw: 0 },
    { x: 620, z: 520, yaw: 1.2 }
  ],
  pois: [
    { id: 'downtown', name: 'Neon Core', x: 0, z: 0, icon: '🌆' },
    { id: 'park', name: 'Central Park', x: 330, z: 0, icon: '🌳' },
    { id: 'residential', name: 'Aurora Heights', x: 620, z: 520, icon: '🏘️' },
    { id: 'industrial', name: 'Ironworks District', x: -640, z: 480, icon: '🏭' },
    { id: 'commercial', name: 'Pulse Plaza', x: 600, z: -520, icon: '🛍️' },
    { id: 'underpass', name: 'Skyway Underpass', x: 0, z: -560, icon: '🌉' }
  ]
};

// ============================================================
//  MAP 05 — GREEN VALLEY
// ============================================================
const valley = {
  id: 'valley',
  name: 'Green Valley',
  subtitle: 'Countryside',
  emoji: '🌲',
  description: 'Vast green valleys, dense forests, rolling hills, rivers, lakes and rural villages linked by winding country roads.',
  tags: ['Forest', 'Hills', 'Rivers', 'Rural'],
  cardColors: ['#1a3a1e', '#4a9a4a', '#c8e8a0'],
  weather: ['clear', 'cloudy', 'lightRain', 'heavyRain', 'fog', 'thunderstorm'],
  defaultWeather: 'clear',
  seasons: ['spring', 'summer', 'autumn'],
  defaultSeason: 'spring',
  defaultTime: 7.4,
  waterLevel: 6,
  waterFrozen: false,
  waterColors: { deep: '#0a3a2a', shallow: '#3a9a7a' },
  terrain: {
    seed: 505, scale: 0.0012, amplitude: 62, base: 28,
    mountainAmp: 128, mountainScale: 0.00066, roughness: 4, ridgeMix: 0.5, flatCenter: 0.28
  },
  terrainColors: (h, slope, x, z) => {
    const grass = [0.26, 0.52, 0.22];
    const deepGrass = [0.18, 0.40, 0.18];
    const rock = [0.44, 0.42, 0.38];
    const field = [0.52, 0.62, 0.26];
    const shore = [0.56, 0.50, 0.36];
    let c = grass;
    if (h < 9) c = shore;
    else if (slope > 0.38) c = rock;
    else if (h > 70) c = deepGrass;
    else if (h > 30) c = field;
    const v = 0.92 + fbm2(x * 0.02, z * 0.02, 2, 7) * 0.16;
    return [c[0] * v, c[1] * v, c[2] * v];
  },
  sky: {
    sunColor: '#fff6e0', sunIntensity: 2.8, ambient: '#a8c8e0', ambientIntensity: 0.9,
    hemiGround: '#7a9a5a', fogColor: '#c8dce0', fogNear: 200, fogFar: 1500,
    skyTop: '#1a6ac0', skyBottom: '#d0e8f0', cloudColor: '#ffffff', cloudCover: 0.45
  },
  roads(net, rng) {
    net.addRoad(ringPath(rng, 900, 22, 0.09), { width: 17, surface: 'asphalt', closed: true, type: 'highway', name: 'Valley Highway' });
    net.addRoad(ringPath(rng, 460, 16, 0.17), { width: 12, surface: 'asphalt', closed: true, type: 'road', name: 'Riverside Loop' });
    net.addRoad(radialPath(rng, 0.6, 920, 0.14), { width: 13, surface: 'asphalt', type: 'road', name: 'Hill Road' });
    net.addRoad(radialPath(rng, 2.6, 920, 0.16), { width: 13, surface: 'asphalt', type: 'road', name: 'Mill Road' });
    net.addRoad(radialPath(rng, 4.6, 900, 0.15), { width: 12, surface: 'asphalt', type: 'road', name: 'Forest Road' });
    net.addRoad(windingPath(rng, -420, -320, 1.0, 760, 1.7, 0.55), { width: 11, surface: 'asphalt', type: 'road', name: 'Winding Ridge' });
    net.addRoad(windingPath(rng, 380, 340, 3.5, 700, 1.5, 0.5), { width: 10, surface: 'gravel', type: 'road', name: 'Farm Track' });
    for (const r of townGrid(rng, 420, -400, 120, 58, 2)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Village Green' });
    }
    for (const r of townGrid(rng, -400, 420, 120, 56, 2)) {
      net.addRoad(r, { width: 10, surface: 'asphalt', type: 'street', name: 'Mill Street' });
    }
    net.addRoad(trailPath(rng, 700, -520, 2.2, 520, 1.2, 0.6), { width: 7, surface: 'dirt', type: 'trail', name: 'Woodland Trail' });
    net.addRoad(trailPath(rng, -700, 520, 0.8, 500, 1.1, 0.55), { width: 7, surface: 'dirt', type: 'trail', name: 'Meadow Path' });
  },
  props: [
    { fn: 'buildings', style: 'village', count: 48, seed: 421, palette: ['#d8c8a8', '#c8b898', '#e8dcc0', '#b8a888'], roofPalette: ['#8a4a3a', '#6a5a3a', '#9a5a4a'], zones: [{ x: 420, z: -400, radius: 160 }, { x: -400, z: 420, radius: 160 }] },
    { fn: 'vegetation', type: 'broadleaf', count: 2100, seed: 433, scaleMin: 0.75, scaleMax: 1.7, palette: ['#1f5a26', '#2a6a30', '#184a1e', '#3a7a34'], trunkColor: '#4a3a2a', maxSlope: 0.5 },
    { fn: 'vegetation', type: 'pine', count: 900, seed: 437, scaleMin: 0.7, scaleMax: 1.5, palette: ['#1a4a2c', '#225a34'], trunkColor: '#3a2f24', minHeight: 55, maxSlope: 0.55 },
    { fn: 'rocks', count: 280, seed: 444, palette: ['#6a6f76', '#585c63', '#7d8188'] },
    { fn: 'streetLights', spacing: 74, color: '#ffe9c4', intensity: 1.1, maxRoads: 4 },
    { fn: 'bridges', deckColor: 0x8a7a5a, pillarColor: 0x6a5a44, railColor: 0xb8a888 },
    { fn: 'scatter', count: 200, seed: 455, palette: ['#c8b070', '#a89058', '#8a7a4a'], size: [1.4, 2.4] }
  ],
  spawns: [
    { x: 0, z: 560, yaw: Math.PI },
    { x: 420, z: -400, yaw: 1.0 },
    { x: -400, z: 420, yaw: 2.4 }
  ],
  pois: [
    { id: 'lake', name: 'Silver Lake', x: 0, z: -520, icon: '🏞️' },
    { id: 'village', name: 'Millbrook', x: 420, z: -400, icon: '🏘️' },
    { id: 'forest', name: 'Deepwood', x: -700, z: -520, icon: '🌲' },
    { id: 'meadow', name: 'Clover Meadow', x: -400, z: 420, icon: '🌾' },
    { id: 'ridge', name: 'Windmill Ridge', x: 760, z: 260, icon: '🌄' },
    { id: 'bridge', name: 'Old Stone Bridge', x: 0, z: 180, icon: '🌉' }
  ]
};

export const MAPS = [alpine, tropical, desert, neon, valley];
export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m]));

export function getMap(id) {
  return MAP_BY_ID[id] || MAPS[0];
}

// Season colour tinting for terrain (applied at build time)
export const SEASON_TINT = {
  spring: { tint: [1.0, 1.05, 0.95], snowLine: 9999, label: 'Spring' },
  summer: { tint: [1.05, 1.02, 0.92], snowLine: 9999, label: 'Summer' },
  autumn: { tint: [1.18, 0.92, 0.62], snowLine: 9999, label: 'Autumn' },
  winter: { tint: [0.92, 0.96, 1.08], snowLine: 9999, label: 'Winter' }
};
