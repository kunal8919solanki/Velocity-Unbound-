// ============================================================
//  VELOCITY UNBOUND — worlds/props.js
//  Instanced buildings, vegetation, rocks, lights, bridges
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, rand, randRange, pick, TAU } from '../core/utils.js';

// ---------- Instancing helper ----------
export class PropBuilder {
  constructor() {
    this.buckets = new Map();
    this.colliders = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
  }

  _bucket(key, geometry, material, opts = {}) {
    let b = this.buckets.get(key);
    if (!b) {
      b = {
        geometry, material, matrices: [], colors: [],
        castShadow: opts.castShadow !== undefined ? opts.castShadow : true,
        receiveShadow: opts.receiveShadow !== undefined ? opts.receiveShadow : true,
        useColor: !!opts.useColor
      };
      this.buckets.set(key, b);
    }
    return b;
  }

  add(key, geometry, material, x, y, z, sx, sy, sz, ry = 0, color = null, opts = {}) {
    const b = this._bucket(key, geometry, material, opts);
    this._p.set(x, y, z);
    this._e.set(0, ry, 0);
    this._q.setFromEuler(this._e);
    this._s.set(sx, sy, sz);
    this._m.compose(this._p, this._q, this._s);
    b.matrices.push(this._m.clone());
    if (color) { b.colors.push(new THREE.Color(color)); b.useColor = true; }
    else b.colors.push(null);
  }

  addCollider(x, y, z, hx, hy, hz, ry = 0) {
    this.colliders.push({ x, y, z, hx, hy, hz, ry });
  }

  build() {
    const group = new THREE.Group();
    group.name = 'props';
    const disposables = [];
    for (const [key, b] of this.buckets) {
      if (!b.matrices.length) continue;
      const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length);
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      mesh.frustumCulled = false;
      mesh.name = key;
      const hasColor = b.colors.some((c) => c);
      for (let i = 0; i < b.matrices.length; i++) {
        mesh.setMatrixAt(i, b.matrices[i]);
        if (hasColor) mesh.setColorAt(i, b.colors[i] || new THREE.Color(0xffffff));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      group.add(mesh);
      disposables.push(mesh);
    }
    return {
      group,
      colliders: this.colliders,
      dispose() {
        disposables.forEach((m) => { if (m.dispose) m.dispose(); });
      }
    };
  }
}

// ---------- Shared geometries ----------
export function propGeometries() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const cone = new THREE.ConeGeometry(0.5, 1, 8);
  const ico = new THREE.IcosahedronGeometry(0.5, 1);
  const sphere = new THREE.SphereGeometry(0.5, 10, 8);
  const plane = new THREE.PlaneGeometry(1, 1);
  return { box, cyl, cone, ico, sphere, plane };
}

// ---------- Window texture for buildings ----------
let _windowTex = null;
export function windowTexture() {
  if (_windowTex) return _windowTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0d12';
  ctx.fillRect(0, 0, size, size);
  const cols = 8, rows = 8;
  const cw = size / cols, ch = size / rows;
  const rng = rand(9911);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = rng() > 0.42;
      const b = lit ? 150 + rng() * 105 : 26 + rng() * 22;
      const warm = rng() > 0.72;
      ctx.fillStyle = lit
        ? `rgb(${b | 0},${(b * (warm ? 0.86 : 0.94)) | 0},${(b * (warm ? 0.62 : 0.88)) | 0})`
        : `rgb(${b | 0},${(b * 1.05) | 0},${(b * 1.2) | 0})`;
      ctx.fillRect(x * cw + cw * 0.16, y * ch + ch * 0.16, cw * 0.68, ch * 0.62);
    }
  }
  _windowTex = new THREE.CanvasTexture(c);
  _windowTex.wrapS = _windowTex.wrapT = THREE.RepeatWrapping;
  _windowTex.colorSpace = THREE.SRGBColorSpace;
  _windowTex.anisotropy = 4;
  return _windowTex;
}

// ============================================================
//  BUILDINGS
// ============================================================
export function placeBuildings(builder, world, cfg) {
  const rng = rand(cfg.seed || 5);
  const geos = propGeometries();
  const winTex = windowTexture();
  const isCity = cfg.style === 'city';
  const isVillage = cfg.style === 'village';

  const bodyMat = new THREE.MeshStandardMaterial({
    map: winTex,
    emissiveMap: winTex,
    emissive: new THREE.Color(cfg.windowColor || '#ffd9a0'),
    emissiveIntensity: cfg.emissiveIntensity !== undefined ? cfg.emissiveIntensity : 0.0,
    roughness: 0.82,
    metalness: isCity ? 0.28 : 0.05,
    color: 0xffffff
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.9, metalness: 0.05, vertexColors: false
  });

  const palette = cfg.palette || ['#8a8f99', '#6d7480', '#9aa2ad', '#5b6270'];
  const roofPalette = cfg.roofPalette || ['#3a3f47', '#4a4038', '#2f343c'];
  const count = cfg.count || 40;
  const zones = cfg.zones || [];
  if (!zones.length) return { bodyMat, roofMat };

  const net = world.network;
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 30) {
    guard++;
    const zone = zones[Math.floor(rng() * zones.length) % zones.length];
    const ang = rng() * TAU;
    const rad = Math.sqrt(rng()) * zone.radius;
    const x = zone.x + Math.cos(ang) * rad;
    const z = zone.z + Math.sin(ang) * rad;

    // keep off roads
    const q = net.query(x, z, 40);
    const minRoadDist = (q ? q.halfWidth : 0) + (isCity ? 6 : 9);
    if (q && q.dist < minRoadDist) continue;
    if (q && q.bridge) continue;

    const h = world.getHeight(x, z);
    if (world.waterLevel > -9000 && h < world.waterLevel + 0.6) continue;
    if (world.slopeAt(x, z) > 0.30) continue;

    let w, d, bh;
    if (isCity) {
      w = randRange(rng, 11, 22); d = randRange(rng, 11, 22);
      bh = randRange(rng, 22, 78) * (zone.heightScale || 1);
      if (rng() > 0.86) bh *= 1.7;
    } else if (isVillage) {
      w = randRange(rng, 7, 12); d = randRange(rng, 7, 12);
      bh = randRange(rng, 5, 9);
    } else {
      w = randRange(rng, 8, 16); d = randRange(rng, 8, 16);
      bh = randRange(rng, 7, 20);
    }

    // avoid overlaps with existing colliders
    let overlap = false;
    for (const c of builder.colliders) {
      if (Math.abs(c.x - x) < (c.hx + w / 2) && Math.abs(c.z - z) < (c.hz + d / 2)) { overlap = true; break; }
    }
    if (overlap) continue;

    const ry = Math.round(rng() * 4) * (Math.PI / 2) + randRange(rng, -0.12, 0.12);
    const color = pick(rng, palette);
    const baseY = h;

    builder.add('bld_body', geos.box, bodyMat, x, baseY + bh / 2, z, w, bh, d, ry, color, { castShadow: true });
    // roof cap
    const roofH = isCity ? 1.2 : 1.8;
    builder.add('bld_roof', geos.box, roofMat, x, baseY + bh + roofH / 2, z, w * 1.06, roofH, d * 1.06, ry, pick(rng, roofPalette), { castShadow: true });
    builder.addCollider(x, baseY + bh / 2, z, w / 2, bh / 2, d / 2, ry);

    // neon accents for city
    if (isCity && cfg.neon && rng() > 0.55) {
      const nc = pick(rng, cfg.neon);
      const neonMat = world.neonMaterial(nc);
      const bandH = randRange(rng, 0.5, 1.4);
      builder.add('bld_neon', geos.box, neonMat, x, baseY + bh * randRange(rng, 0.55, 0.92), z, w * 1.02, bandH, d * 1.02, ry, null, { castShadow: false, receiveShadow: false });
    }
    placed++;
  }
  return { bodyMat, roofMat };
}

// ============================================================
//  VEGETATION
// ============================================================
export function placeVegetation(builder, world, cfg) {
  const rng = rand(cfg.seed || 77);
  const geos = propGeometries();
  const count = cfg.count || 900;
  const type = cfg.type || 'pine';
  const worldHalf = world.halfSize - 40;

  const trunkMat = new THREE.MeshStandardMaterial({ color: cfg.trunkColor || '#4a3a2a', roughness: 0.95, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.88, metalness: 0.0, flatShading: type === 'pine'
  });

  const scaleMin = cfg.scaleMin || 0.7;
  const scaleMax = cfg.scaleMax || 1.5;
  const palette = cfg.palette || ['#2f6b34', '#3a7a3e', '#255a2c'];

  let placed = 0, guard = 0;
  const maxGuard = count * 12;
  while (placed < count && guard < maxGuard) {
    guard++;
    let x, z;
    if (cfg.zones && cfg.zones.length) {
      const zone = cfg.zones[Math.floor(rng() * cfg.zones.length) % cfg.zones.length];
      const ang = rng() * TAU;
      const rad = Math.sqrt(rng()) * zone.radius;
      x = zone.x + Math.cos(ang) * rad;
      z = zone.z + Math.sin(ang) * rad;
    } else {
      x = randRange(rng, -worldHalf, worldHalf);
      z = randRange(rng, -worldHalf, worldHalf);
    }
    if (Math.abs(x) > worldHalf || Math.abs(z) > worldHalf) continue;

    const q = world.network.query(x, z, 26);
    if (q && q.dist < q.halfWidth + 3.5) continue;
    if (q && q.bridge) continue;

    const h = world.getHeight(x, z);
    if (world.waterLevel > -9000 && h < world.waterLevel + 0.8) continue;
    if (world.slopeAt(x, z) > (cfg.maxSlope || 0.42)) continue;
    if (cfg.minHeight !== undefined && h < cfg.minHeight) continue;
    if (cfg.maxHeight !== undefined && h > cfg.maxHeight) continue;

    const s = randRange(rng, scaleMin, scaleMax);
    const ry = rng() * TAU;
    const color = pick(rng, palette);

    if (type === 'pine') {
      const trunkH = 2.2 * s;
      builder.add('tree_trunk', geos.cyl, trunkMat, x, h + trunkH / 2, z, 0.34 * s, trunkH, 0.34 * s, ry, null, { castShadow: true });
      const tiers = 3;
      for (let t = 0; t < tiers; t++) {
        const f = t / tiers;
        const ch = (3.4 - f * 1.1) * s;
        const cr = (1.9 - f * 0.85) * s;
        builder.add('tree_leaf', geos.cone, leafMat, x, h + trunkH + ch * 0.5 + f * 2.1 * s, z, cr * 2, ch, cr * 2, ry, color, { castShadow: true });
      }
    } else if (type === 'palm') {
      const trunkH = 5.6 * s;
      const lean = randRange(rng, -0.16, 0.16);
      builder.add('tree_trunk', geos.cyl, trunkMat, x + lean * 2, h + trunkH / 2, z, 0.26 * s, trunkH, 0.26 * s, ry, null, { castShadow: true });
      const fronds = 7;
      for (let f = 0; f < fronds; f++) {
        const a = (f / fronds) * TAU + ry;
        const fx = x + Math.cos(a) * 1.5 * s;
        const fz = z + Math.sin(a) * 1.5 * s;
        builder.add('palm_frond', geos.box, leafMat, fx + lean * 2, h + trunkH + 0.1, fz, 3.0 * s, 0.10 * s, 0.85 * s, a, color, { castShadow: true });
      }
    } else {
      // broadleaf
      const trunkH = 2.6 * s;
      builder.add('tree_trunk', geos.cyl, trunkMat, x, h + trunkH / 2, z, 0.30 * s, trunkH, 0.30 * s, ry, null, { castShadow: true });
      const canopyR = 2.3 * s;
      builder.add('tree_leaf', geos.ico, leafMat, x, h + trunkH + canopyR * 0.55, z, canopyR * 2, canopyR * 1.75, canopyR * 2, ry, color, { castShadow: true });
      builder.add('tree_leaf', geos.ico, leafMat, x + canopyR * 0.55, h + trunkH + canopyR * 0.15, z + canopyR * 0.35, canopyR * 1.3, canopyR * 1.1, canopyR * 1.3, ry * 1.7, color, { castShadow: true });
    }
    placed++;
  }
  return { trunkMat, leafMat };
}

// ============================================================
//  ROCKS
// ============================================================
export function placeRocks(builder, world, cfg) {
  const rng = rand(cfg.seed || 313);
  const geos = propGeometries();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.02, flatShading: true });
  const count = cfg.count || 260;
  const worldHalf = world.halfSize - 30;
  const palette = cfg.palette || ['#6b6f76', '#585c63', '#7d8188'];
  let placed = 0, guard = 0;
  while (placed < count && guard < count * 10) {
    guard++;
    const x = randRange(rng, -worldHalf, worldHalf);
    const z = randRange(rng, -worldHalf, worldHalf);
    const q = world.network.query(x, z, 22);
    if (q && q.dist < q.halfWidth + 2) continue;
    const h = world.getHeight(x, z);
    if (world.waterLevel > -9000 && h < world.waterLevel - 0.4) continue;
    const s = randRange(rng, 0.8, 3.4);
    builder.add('rock', geos.ico, mat, x, h + s * 0.28, z, s * randRange(rng, 0.8, 1.5), s * randRange(rng, 0.6, 1.1), s * randRange(rng, 0.8, 1.5), rng() * TAU, pick(rng, palette), { castShadow: true });
    if (s > 1.8) builder.addCollider(x, h + s * 0.28, z, s * 0.55, s * 0.4, s * 0.55, 0);
    placed++;
  }
  return { mat };
}

// ============================================================
//  STREET LIGHTS
// ============================================================
export function placeStreetLights(builder, world, cfg) {
  const rng = rand(cfg.seed || 909);
  const geos = propGeometries();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.7 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: new THREE.Color(cfg.color || '#ffe6b0'),
    emissiveIntensity: cfg.intensity !== undefined ? cfg.intensity : 1.6, roughness: 0.3
  });
  const spacing = cfg.spacing || 46;
  const net = world.network;
  const maxRoads = cfg.maxRoads || net.roads.length;

  for (let r = 0; r < Math.min(maxRoads, net.roads.length); r++) {
    const road = net.roads[r];
    if (road.type === 'trail') continue;
    const pts = road.points;
    let acc = 0;
    let side = 1;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      acc += segLen;
      if (acc < spacing) continue;
      acc = 0;
      side *= -1;
      const p = b;
      const tx = b.x - a.x, tz = b.z - a.z;
      const tl = Math.hypot(tx, tz) || 1;
      const px = -tz / tl, pz = tx / tl;
      const off = road.width / 2 + 1.4;
      const x = p.x + px * off * side;
      const z = p.z + pz * off * side;
      const gy = world.getHeight(x, z);
      const baseY = p.bridge ? p.y : gy;
      const poleH = 7.5;
      builder.add('light_pole', geos.cyl, poleMat, x, baseY + poleH / 2, z, 0.16, poleH, 0.16, 0, null, { castShadow: true });
      builder.add('light_lamp', geos.sphere, lampMat, x, baseY + poleH + 0.15, z, 0.62, 0.42, 0.62, 0, null, { castShadow: false, receiveShadow: false });
      if (rng() > 0.7) builder.addCollider(x, baseY + poleH / 2, z, 0.2, poleH / 2, 0.2, 0);
    }
  }
  return { poleMat, lampMat };
}

// ============================================================
//  BRIDGES
// ============================================================
export function placeBridges(builder, world, cfg) {
  const geos = propGeometries();
  const deckMat = new THREE.MeshStandardMaterial({ color: cfg.deckColor || 0x6e7480, roughness: 0.85, metalness: 0.15 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: cfg.pillarColor || 0x5a6068, roughness: 0.9, metalness: 0.1 });
  const railMat = new THREE.MeshStandardMaterial({ color: cfg.railColor || 0x9aa2ad, roughness: 0.6, metalness: 0.4 });

  for (const road of world.network.roads) {
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!a.bridge && !b.bridge) continue;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (a.y + b.y) / 2;
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) + 0.6;
      const yaw = Math.atan2(dx, dz);
      const w = road.width + 3.0;
      // deck
      builder.add('bridge_deck', geos.box, deckMat, mx, my - 0.55, mz, w, 0.9, len, yaw, null, { castShadow: true });
      // rails
      const px = Math.cos(yaw), pz = -Math.sin(yaw);
      for (const s of [-1, 1]) {
        builder.add('bridge_rail', geos.box, railMat, mx + px * (w / 2 - 0.2) * s, my + 0.75, mz + pz * (w / 2 - 0.2) * s, 0.28, 1.1, len, yaw, null, { castShadow: false });
      }
      // pillars every ~24 m
      if (i % 3 === 0) {
        const groundY = world.getHeight(mx, mz);
        const ph = Math.max(1.5, my - 0.9 - groundY);
        builder.add('bridge_pillar', geos.box, pillarMat, mx, groundY + ph / 2, mz, 2.4, ph, 2.4, yaw, null, { castShadow: true });
      }
      builder.addCollider(mx, my - 0.55, mz, w / 2, 0.6, len / 2, yaw);
    }
  }
}

// ============================================================
//  GENERIC SCATTER (barriers, crates, signs, hay bales...)
// ============================================================
export function placeScatter(builder, world, cfg) {
  const rng = rand(cfg.seed || 1234);
  const geos = propGeometries();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: cfg.metalness || 0.1 });
  const count = cfg.count || 120;
  const worldHalf = world.halfSize - 40;
  const palette = cfg.palette || ['#8a6a3a', '#6d5a44', '#9a8a6a'];
  const sizeRange = cfg.size || [1.0, 2.4];
  let placed = 0, guard = 0;
  while (placed < count && guard < count * 10) {
    guard++;
    const x = randRange(rng, -worldHalf, worldHalf);
    const z = randRange(rng, -worldHalf, worldHalf);
    const q = world.network.query(x, z, 20);
    if (q && q.dist < q.halfWidth + 2.5) continue;
    const h = world.getHeight(x, z);
    if (world.waterLevel > -9000 && h < world.waterLevel + 0.3) continue;
    const s = randRange(rng, sizeRange[0], sizeRange[1]);
    builder.add('scatter', geos.box, mat, x, h + s * 0.35, z, s, s * 0.7, s, rng() * TAU, pick(rng, palette), { castShadow: true });
    if (s > 1.4) builder.addCollider(x, h + s * 0.35, z, s / 2, s * 0.35, s / 2, 0);
    placed++;
  }
  return { mat };
}
