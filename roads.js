// ============================================================
//  VELOCITY UNBOUND — worlds/roads.js
//  Road network: spatial hash queries + ribbon mesh generation
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, resamplePath, smoothPath, closestOnSegment } from '../core/utils.js';

export class RoadNetwork {
  constructor(grid, opts = {}) {
    this.grid = grid;
    this.roads = [];
    this.segments = [];
    this.cellSize = opts.cellSize || 56;
    this.hash = new Map();
    this.waterLevel = opts.waterLevel !== undefined ? opts.waterLevel : -9999;
    this._cache = { x: 1e9, z: 1e9, r: null };
  }

  addRoad(points, opts = {}) {
    const road = {
      id: this.roads.length,
      points: [],
      width: opts.width || 13,
      surface: opts.surface || 'asphalt',
      closed: !!opts.closed,
      name: opts.name || `Road ${this.roads.length + 1}`,
      type: opts.type || 'road',
      bridge: false,
      length: 0
    };

    // resample + smooth
    let pts = resamplePath(points, opts.spacing || 9, road.closed);
    if (pts.length < 3) return road;
    pts = smoothPath(pts, opts.smooth !== undefined ? opts.smooth : 2);

    // sample heights
    const ys = pts.map((p) => this.grid.heightAt(p.x, p.z));
    // smooth elevation profile
    const win = opts.elevSmooth || 5;
    const sy = ys.slice();
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < ys.length; i++) {
        let sum = 0, n = 0;
        for (let k = -win; k <= win; k++) {
          const j = road.closed ? ((i + k) % ys.length + ys.length) % ys.length : clamp(i + k, 0, ys.length - 1);
          sum += sy[j]; n++;
        }
        ys[i] = sum / n;
      }
    }

    // bridges over water
    const bridgeMin = this.waterLevel + (opts.bridgeClearance || 5.5);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const groundH = this.grid.heightAt(p.x, p.z);
      let y = ys[i];
      let isBridge = false;
      if (groundH < this.waterLevel + 1.2 && this.waterLevel > -9000) {
        y = Math.max(y, bridgeMin);
        isBridge = true;
        road.bridge = true;
      }
      road.points.push({ x: p.x, z: p.z, y, bridge: isBridge, ground: groundH });
    }

    // length
    let len = 0;
    for (let i = 1; i < road.points.length; i++) {
      len += Math.hypot(road.points[i].x - road.points[i - 1].x, road.points[i].z - road.points[i - 1].z);
    }
    road.length = len;

    this.roads.push(road);
    return road;
  }

  build() {
    this.segments.length = 0;
    this.hash.clear();
    const cs = this.cellSize;
    for (const road of this.roads) {
      const pts = road.points;
      const n = pts.length;
      const count = road.closed ? n : n - 1;
      for (let i = 0; i < count; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const seg = {
          ax: a.x, az: a.z, ay: a.y, bx: b.x, bz: b.z, by: b.y,
          road, i, bridge: a.bridge && b.bridge
        };
        const idx = this.segments.push(seg) - 1;
        // insert into covered cells
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cs * 0.6)));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
          const cx = Math.floor(x / cs), cz = Math.floor(z / cs);
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const key = `${cx + dx},${cz + dz}`;
              let arr = this.hash.get(key);
              if (!arr) { arr = []; this.hash.set(key, arr); }
              if (arr[arr.length - 1] !== idx) arr.push(idx);
            }
          }
        }
      }
    }
  }

  /** Nearest road info within maxDist. Returns null if none. */
  query(x, z, maxDist = 14) {
    const c = this._cache;
    if (Math.abs(c.x - x) < 0.6 && Math.abs(c.z - z) < 0.6 && c.r && c.r.maxDist === maxDist) return c.r;
    const cs = this.cellSize;
    const cx = Math.floor(x / cs), cz = Math.floor(z / cs);
    const reach = Math.max(1, Math.ceil(maxDist / cs));
    let best = null, bestDist = maxDist;
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const arr = this.hash.get(`${cx + dx},${cz + dz}`);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const seg = this.segments[arr[k]];
          const r = closestOnSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
          if (r.dist < bestDist) {
            bestDist = r.dist;
            best = { seg, dist: r.dist, t: r.t, x: r.x, z: r.z };
          }
        }
      }
    }
    let out = null;
    if (best) {
      const seg = best.seg;
      const y = lerp(seg.ay, seg.by, best.t);
      out = {
        road: seg.road,
        dist: best.dist,
        halfWidth: seg.road.width / 2,
        surface: seg.road.surface,
        y,
        onRoad: best.dist <= seg.road.width / 2 + 0.6,
        bridge: seg.bridge,
        x: best.x, z: best.z,
        maxDist
      };
    }
    c.x = x; c.z = z; c.r = out;
    return out;
  }

  /** Distance to nearest road centre (for terrain flattening / prop placement) */
  distanceToRoad(x, z, maxDist = 60) {
    const q = this.query(x, z, maxDist);
    return q ? q.dist : maxDist;
  }

  /** Sample a point along the network for spawning / POIs */
  samplePoint(roadIndex, t) {
    const road = this.roads[roadIndex];
    if (!road) return null;
    const n = road.points.length;
    const f = clamp(t, 0, 1) * (n - 1);
    const i = Math.floor(f), frac = f - i;
    const a = road.points[i], b = road.points[Math.min(n - 1, i + 1)];
    return {
      x: lerp(a.x, b.x, frac),
      y: lerp(a.y, b.y, frac),
      z: lerp(a.z, b.z, frac),
      yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z))
    };
  }
}

// ---------- Road mesh generation ----------
/**
 * Build ribbon geometry for all roads.
 * @returns {{group: THREE.Group, dispose: function}}
 */
export function buildRoadMeshes(network, materials) {
  const group = new THREE.Group();
  group.name = 'roads';
  const disposables = [];

  // group roads by surface so we can batch
  const bySurface = new Map();
  for (const road of network.roads) {
    if (!bySurface.has(road.surface)) bySurface.set(road.surface, []);
    bySurface.get(road.surface).push(road);
  }

  for (const [surface, roads] of bySurface) {
    const positions = [];
    const uvs = [];
    const normals = [];
    const indices = [];
    let vOffset = 0;

    for (const road of roads) {
      const pts = road.points;
      const n = pts.length;
      const count = road.closed ? n + 1 : n;
      if (n < 2) continue;
      const halfW = road.width / 2;
      let dist = 0;
      const baseIndex = positions.length / 3;

      for (let k = 0; k < count; k++) {
        const i = k % n;
        const p = pts[i];
        const prev = pts[(i - 1 + n) % n];
        const next = pts[(i + 1) % n];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        // perpendicular
        const px = -tz, pz = tx;

        if (k > 0) dist += Math.hypot(p.x - pts[(i - 1 + n) % n].x, p.z - pts[(i - 1 + n) % n].z);

        const yLift = 0.10;
        // left edge
        positions.push(p.x + px * halfW, p.y + yLift, p.z + pz * halfW);
        uvs.push(0, dist / 9);
        normals.push(0, 1, 0);
        // right edge
        positions.push(p.x - px * halfW, p.y + yLift, p.z - pz * halfW);
        uvs.push(1, dist / 9);
        normals.push(0, 1, 0);

        if (k > 0) {
          const a = baseIndex + (k - 1) * 2;
          const b = baseIndex + k * 2;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }

    if (!positions.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = materials[surface] || materials.asphalt;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.name = `road_${surface}`;
    group.add(mesh);
    disposables.push(geo);
  }

  // ---- Centre-line markings for asphalt roads ----
  const markPositions = [];
  const markUvs = [];
  const markIndices = [];
  for (const road of network.roads) {
    if (road.surface !== 'asphalt' || road.width < 9) continue;
    const pts = road.points;
    const n = pts.length;
    const count = road.closed ? n + 1 : n;
    const baseIndex = markPositions.length / 3;
    const w = 0.30;
    let dist = 0;
    for (let k = 0; k < count; k++) {
      const i = k % n;
      const p = pts[i];
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      let tx = next.x - prev.x, tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const px = -tz, pz = tx;
      if (k > 0) dist += Math.hypot(p.x - pts[(i - 1 + n) % n].x, p.z - pts[(i - 1 + n) % n].z);
      markPositions.push(p.x + px * w, p.y + 0.14, p.z + pz * w);
      markUvs.push(0, dist / 6);
      markPositions.push(p.x - px * w, p.y + 0.14, p.z - pz * w);
      markUvs.push(1, dist / 6);
      if (k > 0) {
        const a = baseIndex + (k - 1) * 2;
        const b = baseIndex + k * 2;
        markIndices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  if (markPositions.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(markPositions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(markUvs, 2));
    geo.setIndex(markIndices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({
      map: dashTexture(), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'road_markings';
    group.add(mesh);
    disposables.push(geo, mat);
  }

  return { group, dispose: () => disposables.forEach((d) => d.dispose && d.dispose()) };
}

let _dashTex = null;
function dashTexture() {
  if (_dashTex) return _dashTex;
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 16, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(4, 6, 8, 34);
  _dashTex = new THREE.CanvasTexture(c);
  _dashTex.wrapS = _dashTex.wrapT = THREE.RepeatWrapping;
  _dashTex.colorSpace = THREE.SRGBColorSpace;
  return _dashTex;
}
