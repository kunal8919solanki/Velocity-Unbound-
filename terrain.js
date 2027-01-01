// ============================================================
//  VELOCITY UNBOUND — worlds/terrain.js
//  Height grid + procedural terrain mesh
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, smoothstep, fbm2, ridged2, valueNoise2 } from '../core/utils.js';

export class HeightGrid {
  constructor(size, worldSize) {
    this.size = size;
    this.worldSize = worldSize;
    this.cell = worldSize / (size - 1);
    this.half = worldSize / 2;
    this.data = new Float32Array(size * size);
  }

  worldToGrid(x, z) {
    return [(x + this.half) / this.cell, (z + this.half) / this.cell];
  }

  gridToWorld(ix, iz) {
    return [ix * this.cell - this.half, iz * this.cell - this.half];
  }

  heightAt(x, z) {
    const gx = clamp((x + this.half) / this.cell, 0, this.size - 1.001);
    const gz = clamp((z + this.half) / this.cell, 0, this.size - 1.001);
    const x0 = gx | 0, z0 = gz | 0;
    const fx = gx - x0, fz = gz - z0;
    const s = this.size, d = this.data;
    const i00 = z0 * s + x0, i10 = i00 + 1, i01 = i00 + s, i11 = i01 + 1;
    return lerp(lerp(d[i00], d[i10], fx), lerp(d[i01], d[i11], fx), fz);
  }

  normalAt(x, z, out) {
    const e = this.cell * 0.8;
    const hl = this.heightAt(x - e, z);
    const hr = this.heightAt(x + e, z);
    const hd = this.heightAt(x, z - e);
    const hu = this.heightAt(x, z + e);
    let nx = hl - hr, ny = 2 * e, nz = hd - hu;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (out) { out.x = nx; out.y = ny; out.z = nz; return out; }
    return { x: nx, y: ny, z: nz };
  }

  slopeAt(x, z) {
    const n = this.normalAt(x, z);
    return 1 - n.y;
  }

  /** Fill grid from a height function fn(x, z) -> y */
  fillFrom(fn) {
    const s = this.size;
    for (let iz = 0; iz < s; iz++) {
      for (let ix = 0; ix < s; ix++) {
        const [x, z] = this.gridToWorld(ix, iz);
        this.data[iz * s + ix] = fn(x, z);
      }
    }
  }

  /** Smooth the whole grid (box blur) */
  blur(iterations = 1, strength = 1) {
    const s = this.size;
    const tmp = new Float32Array(this.data.length);
    for (let it = 0; it < iterations; it++) {
      for (let iz = 0; iz < s; iz++) {
        for (let ix = 0; ix < s; ix++) {
          let sum = 0, n = 0;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const jx = clamp(ix + dx, 0, s - 1), jz = clamp(iz + dz, 0, s - 1);
              sum += this.data[jz * s + jx]; n++;
            }
          }
          tmp[iz * s + ix] = lerp(this.data[iz * s + ix], sum / n, strength);
        }
      }
      this.data.set(tmp);
    }
  }

  /** Flatten a disc around (cx, cz) to height h with a falloff radius */
  flattenDisc(cx, cz, radius, height, strength = 1, falloff = 0.45) {
    const [gx, gz] = this.worldToGrid(cx, cz);
    const rCells = radius / this.cell;
    const x0 = Math.max(0, Math.floor(gx - rCells)), x1 = Math.min(this.size - 1, Math.ceil(gx + rCells));
    const z0 = Math.max(0, Math.floor(gz - rCells)), z1 = Math.min(this.size - 1, Math.ceil(gz + rCells));
    const inner = rCells * (1 - falloff);
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const d = Math.hypot(ix - gx, iz - gz);
        if (d > rCells) continue;
        const t = d <= inner ? 1 : 1 - smoothstep(inner, rCells, d);
        const i = iz * this.size + ix;
        this.data[i] = lerp(this.data[i], height, t * strength);
      }
    }
  }

  /** Carve a depression (lake / crater) */
  carveDisc(cx, cz, radius, depth, falloff = 0.5) {
    const [gx, gz] = this.worldToGrid(cx, cz);
    const rCells = radius / this.cell;
    const x0 = Math.max(0, Math.floor(gx - rCells)), x1 = Math.min(this.size - 1, Math.ceil(gx + rCells));
    const z0 = Math.max(0, Math.floor(gz - rCells)), z1 = Math.min(this.size - 1, Math.ceil(gz + rCells));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const d = Math.hypot(ix - gx, iz - gz) / rCells;
        if (d > 1) continue;
        const t = 1 - smoothstep(1 - falloff, 1, d);
        const i = iz * this.size + ix;
        this.data[i] -= depth * t;
      }
    }
  }
}

// ---------- Terrain mesh ----------
/**
 * @param {HeightGrid} grid
 * @param {function(number,number,number,number): [number,number,number]} colorFn (h, slope, x, z) -> rgb 0..1
 * @param {object} opts
 */
export function buildTerrainMesh(grid, colorFn, opts = {}) {
  const size = grid.size;
  const geo = new THREE.PlaneGeometry(grid.worldSize, grid.worldSize, size - 1, size - 1);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = grid.heightAt(x, z);
    pos.setY(i, h);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const slope = 1 - nrm.getY(i);
    const c = colorFn(y, slope, x, z);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const uv = geo.attributes.uv;
  const repeat = opts.textureRepeat || 70;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat);
  }
  uv.needsUpdate = true;

  const mat = opts.material;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  mesh.name = 'terrain';
  return mesh;
}

// ---------- Height function factories ----------
export function makeTerrainFn(cfg) {
  const seed = cfg.seed || 1;
  const scale = cfg.scale || 0.0012;
  const amp = cfg.amplitude || 90;
  const base = cfg.base || 0;
  const mountainAmp = cfg.mountainAmp || 0;
  const mountainScale = cfg.mountainScale || 0.0006;
  const rough = cfg.roughness || 4;
  const ridgeMix = cfg.ridgeMix !== undefined ? cfg.ridgeMix : 0.5;
  const flatCenter = cfg.flatCenter || 0;
  const worldHalf = cfg.worldHalf || 1200;

  return (x, z) => {
    const nx = x * scale, nz = z * scale;
    let h = base;
    // rolling base terrain
    h += (fbm2(nx * 2.2, nz * 2.2, rough, seed) - 0.5) * amp;
    // mountains
    if (mountainAmp > 0) {
      const r = ridged2(x * mountainScale, z * mountainScale, 4, seed + 77);
      const mask = smoothstep(0.35, 0.85, fbm2(x * mountainScale * 0.6, z * mountainScale * 0.6, 3, seed + 31));
      h += r * r * mountainAmp * (0.35 + mask * 0.9);
    }
    // ridged detail
    if (ridgeMix > 0) {
      const rr = ridged2(nx * 6, nz * 6, 3, seed + 11);
      h += (rr - 0.5) * amp * 0.22 * ridgeMix;
    }
    // gentle centre flattening so spawn areas are usable
    if (flatCenter > 0) {
      const d = Math.hypot(x, z) / worldHalf;
      const t = smoothstep(flatCenter, 0.15, d);
      h = lerp(h, base, t * 0.85);
    }
    return h;
  };
}
