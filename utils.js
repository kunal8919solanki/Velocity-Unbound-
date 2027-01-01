// ============================================================
//  VELOCITY UNBOUND — core/utils.js
//  Math helpers, deterministic noise, formatting utilities
// ============================================================

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));
export const moveToward = (cur, target, maxDelta) => {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + Math.sign(d) * maxDelta;
};
export const rand = (seed) => {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const randRange = (rng, a, b) => a + rng() * (b - a);
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

// ---------- Deterministic value noise (2D) ----------
function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm2(x, y, octaves = 4, seed = 0, lacunarity = 2.0, gain = 0.5) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

// Ridged multifractal — good for mountain ranges
export function ridged2(x, y, octaves = 4, seed = 0) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2(x * freq, y * freq, seed + i * 733);
    const r = 1 - Math.abs(n * 2 - 1);
    sum += amp * r * r;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

// ---------- Formatting ----------
export function fmtTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
export function fmtTimeShort(seconds) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function fmtCredits(n) {
  return Math.round(n).toLocaleString('en-US');
}
export function fmtDist(meters, units = 'km') {
  if (units === 'mi') {
    const mi = meters / 1609.34;
    return mi < 0.1 ? `${Math.round(meters * 3.28084)} ft` : `${mi.toFixed(2)} mi`;
  }
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
}

// ---------- Geometry helpers ----------
export function dist2D(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

// Closest point on segment (2D). Returns {t, x, z, dist}
export function closestOnSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-9 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const x = ax + abx * t, z = az + abz * t;
  const dx = px - x, dz = pz - z;
  return { t, x, z, dist: Math.sqrt(dx * dx + dz * dz) };
}

// Catmull-Rom sample of a closed or open polyline (array of {x,z})
export function resamplePath(points, spacing, closed = false) {
  const out = [];
  const n = points.length;
  if (n < 2) return out;
  const get = (i) => {
    if (closed) return points[((i % n) + n) % n];
    return points[clamp(i, 0, n - 1)];
  };
  const segs = closed ? n : n - 1;
  let carry = 0;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const approxLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(2, Math.ceil(approxLen / 4));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      const prev = out.length ? out[out.length - 1] : null;
      if (!prev) { out.push({ x, z }); carry = 0; continue; }
      carry += Math.hypot(x - prev.x, z - prev.z);
      if (carry >= spacing) { out.push({ x, z }); carry = 0; }
    }
  }
  return out;
}

// Simple 2D convex-ish smoothing of a path
export function smoothPath(points, iterations = 2) {
  let pts = points.map((p) => ({ x: p.x, z: p.z }));
  for (let it = 0; it < iterations; it++) {
    const next = pts.map((p) => ({ ...p }));
    for (let i = 1; i < pts.length - 1; i++) {
      next[i].x = (pts[i - 1].x + pts[i].x * 2 + pts[i + 1].x) * 0.25;
      next[i].z = (pts[i - 1].z + pts[i].z * 2 + pts[i + 1].z) * 0.25;
    }
    pts = next;
  }
  return pts;
}

// Bilinear sample of a regular grid (Float32Array, size x size)
export function sampleGrid(grid, size, x, z) {
  // grid covers [-1,1] normalized domain mapped by caller; here x,z in [0, size-1] space
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const fx = x - x0, fz = z - z0;
  const cx0 = clamp(x0, 0, size - 1), cx1 = clamp(x0 + 1, 0, size - 1);
  const cz0 = clamp(z0, 0, size - 1), cz1 = clamp(z0 + 1, 0, size - 1);
  const a = grid[cz0 * size + cx0], b = grid[cz0 * size + cx1];
  const c = grid[cz1 * size + cx0], d = grid[cz1 * size + cx1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

export function srgbToLinear(c) {
  return c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
