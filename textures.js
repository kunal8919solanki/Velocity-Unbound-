// ============================================================
//  VELOCITY UNBOUND — core/textures.js
//  Procedural PBR texture generation (canvas based, cached)
// ============================================================

import * as THREE from 'three';
import { valueNoise2, fbm2, clamp, rand } from './utils.js';

const cache = new Map();

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function tileNoise(x, y, freq, seed) {
  // seamless-ish tiling via blending of 4 corners
  const n = valueNoise2(x * freq, y * freq, seed);
  return n;
}

/**
 * Generate a tiling albedo + roughness pair from a per-pixel callback.
 * fn(u, v, n1, n2) -> [r,g,b, roughness]
 */
function generate(key, size, fn) {
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n1 = fbm2(u * 8, v * 8, 4, 17);
      const n2 = fbm2(u * 32, v * 32, 3, 91);
      const [r, g, b, rough] = fn(u, v, n1, n2, x, y);
      const i = (y * size + x) * 4;
      d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(b, 0, 255); d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // roughness canvas
  const rc = makeCanvas(size);
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(size, size);
  const rd = rimg.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n1 = fbm2(u * 8, v * 8, 4, 17);
      const n2 = fbm2(u * 32, v * 32, 3, 91);
      const rough = fn(u, v, n1, n2, x, y)[3];
      const i = (y * size + x) * 4;
      const rv = clamp(rough * 255, 0, 255);
      rd[i] = rd[i + 1] = rd[i + 2] = rv; rd[i + 3] = 255;
    }
  }
  rctx.putImageData(rimg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const roughMap = new THREE.CanvasTexture(rc);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  roughMap.anisotropy = 2;

  const out = { map, roughnessMap: roughMap, canvas: c };
  cache.set(key, out);
  return out;
}

// ---------- Surface definitions ----------
export const SURFACES = {
  asphalt: () => generate('asphalt', 256, (u, v, n1, n2) => {
    const grain = n2 * 0.55 + n1 * 0.45;
    const base = 34 + grain * 26;
    const speck = (n2 > 0.72 ? 18 : 0);
    return [base + speck, base + speck, base + speck + 4, 0.82 - grain * 0.18];
  }),
  concrete: () => generate('concrete', 256, (u, v, n1, n2) => {
    const g = n1 * 0.6 + n2 * 0.4;
    const b = 118 + g * 46;
    return [b, b * 0.99, b * 0.96, 0.78 - g * 0.16];
  }),
  snow: () => generate('snow', 256, (u, v, n1, n2) => {
    const g = n1 * 0.6 + n2 * 0.4;
    const b = 218 + g * 34;
    return [b, b + 2, b + 8, 0.55 + (1 - g) * 0.3];
  }),
  ice: () => generate('ice', 256, (u, v, n1, n2) => {
    const g = n1 * 0.7 + n2 * 0.3;
    const b = 168 + g * 60;
    return [b * 0.86, b * 0.95, b, 0.16 + g * 0.14];
  }),
  sand: () => generate('sand', 256, (u, v, n1, n2) => {
    const g = n1 * 0.5 + n2 * 0.5;
    return [196 + g * 44, 168 + g * 38, 118 + g * 30, 0.88 - g * 0.1];
  }),
  grass: () => generate('grass', 256, (u, v, n1, n2) => {
    const g = n1 * 0.55 + n2 * 0.45;
    return [52 + g * 54, 104 + g * 68, 42 + g * 34, 0.86 - g * 0.14];
  }),
  dirt: () => generate('dirt', 256, (u, v, n1, n2) => {
    const g = n1 * 0.5 + n2 * 0.5;
    return [104 + g * 44, 82 + g * 36, 58 + g * 26, 0.9 - g * 0.1];
  }),
  gravel: () => generate('gravel', 256, (u, v, n1, n2) => {
    const g = n2 * 0.7 + n1 * 0.3;
    const b = 96 + g * 70;
    return [b, b * 0.98, b * 0.94, 0.9 - g * 0.12];
  }),
  rock: () => generate('rock', 256, (u, v, n1, n2) => {
    const g = n1 * 0.6 + n2 * 0.4;
    const b = 88 + g * 62;
    return [b, b * 0.97, b * 0.93, 0.86 - g * 0.16];
  }),
  metal: () => generate('metal', 128, (u, v, n1, n2) => {
    const g = n1 * 0.4 + n2 * 0.6;
    const b = 150 + g * 40;
    return [b, b, b + 6, 0.32 + g * 0.2];
  }),
  marble: () => generate('marble', 256, (u, v, n1, n2) => {
    const vein = Math.abs(Math.sin((u * 6 + n1 * 3.2) * Math.PI));
    const b = 40 + vein * 26;
    return [b * 1.0, b * 1.05, b * 1.2, 0.12 + vein * 0.1];
  })
};

export function getSurfaceTexture(name) {
  const fn = SURFACES[name] || SURFACES.asphalt;
  return fn();
}

/** Standard PBR material from a named surface */
export function surfaceMaterial(name, opts = {}) {
  const tex = getSurfaceTexture(name);
  const repeat = opts.repeat || 1;
  const map = tex.map.clone();
  map.needsUpdate = true;
  map.repeat.set(repeat, repeat);
  const roughnessMap = tex.roughnessMap.clone();
  roughnessMap.needsUpdate = true;
  roughnessMap.repeat.set(repeat, repeat);
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    color: opts.color !== undefined ? opts.color : 0xffffff,
    roughness: opts.roughness !== undefined ? opts.roughness : 1.0,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.0,
    transparent: !!opts.transparent,
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
    side: opts.side || THREE.FrontSide,
    envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 1.0,
    flatShading: !!opts.flatShading
  });
}

/** Simple radial gradient sprite texture (for particles, glows) */
export function radialSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 64) {
  const key = `radial_${inner}_${outer}_${size}`;
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Soft cloud puff texture */
export function cloudSprite() {
  if (cache.has('cloudpuff')) return cache.get('cloudpuff');
  const size = 128;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const rng = rand(4242);
  for (let i = 0; i < 26; i++) {
    const r = 14 + rng() * 26;
    const x = size / 2 + (rng() - 0.5) * size * 0.55;
    const y = size / 2 + (rng() - 0.5) * size * 0.4;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('cloudpuff', t);
  return t;
}

export function clearTextureCache() {
  for (const v of cache.values()) {
    if (v.map) v.map.dispose();
    if (v.roughnessMap) v.roughnessMap.dispose();
    if (v.dispose) v.dispose();
  }
  cache.clear();
}
