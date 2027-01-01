// ============================================================
//  VELOCITY UNBOUND — systems/navigation.js
//  Road graph, A* routing, minimap + full-map rendering
// ============================================================

import { clamp, lerp } from '../core/utils.js';
import { WORLD_SIZE, HALF_SIZE } from '../worlds/maps.js';

export class Navigation {
  constructor(world) {
    this.world = world;
    this.nodes = [];
    this.edges = [];
    this.grid = new Map();
    this.cellSize = 60;
    this.route = null;
    this.routeIndex = 0;
    this.destination = null;
    this.mapCanvas = null;
    this.mapScale = 1;
    this.buildGraph();
    this.buildMapCanvas();
  }

  // ---------- Graph ----------
  buildGraph() {
    const net = this.world.network;
    let id = 0;
    for (const road of net.roads) {
      const ids = [];
      for (const p of road.points) {
        const n = { id: id++, x: p.x, z: p.z, y: p.y, road: road.id, edges: [] };
        this.nodes.push(n);
        ids.push(n.id);
      }
      for (let i = 0; i < ids.length - 1; i++) {
        const a = this.nodes[ids[i]], b = this.nodes[ids[i + 1]];
        const w = Math.hypot(b.x - a.x, b.z - a.z);
        a.edges.push({ to: b.id, w });
        b.edges.push({ to: a.id, w });
      }
      if (road.closed && ids.length > 2) {
        const a = this.nodes[ids[ids.length - 1]], b = this.nodes[ids[0]];
        const w = Math.hypot(b.x - a.x, b.z - a.z);
        a.edges.push({ to: b.id, w });
        b.edges.push({ to: a.id, w });
      }
    }
    // spatial hash
    for (const n of this.nodes) {
      const key = `${Math.floor(n.x / this.cellSize)},${Math.floor(n.z / this.cellSize)}`;
      let arr = this.grid.get(key);
      if (!arr) { arr = []; this.grid.set(key, arr); }
      arr.push(n.id);
    }
    // connect nearby nodes from different roads
    const LINK_DIST = 26;
    for (const n of this.nodes) {
      const cx = Math.floor(n.x / this.cellSize), cz = Math.floor(n.z / this.cellSize);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const arr = this.grid.get(`${cx + dx},${cz + dz}`);
          if (!arr) continue;
          for (const oid of arr) {
            if (oid === n.id) continue;
            const o = this.nodes[oid];
            if (o.road === n.road) continue;
            const d = Math.hypot(o.x - n.x, o.z - n.z);
            if (d < LINK_DIST) {
              n.edges.push({ to: oid, w: d + 8 });
            }
          }
        }
      }
    }
  }

  nearestNode(x, z) {
    const cx = Math.floor(x / this.cellSize), cz = Math.floor(z / this.cellSize);
    let best = -1, bestD = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const arr = this.grid.get(`${cx + dx},${cz + dz}`);
          if (!arr) continue;
          for (const id of arr) {
            const n = this.nodes[id];
            const d = Math.hypot(n.x - x, n.z - z);
            if (d < bestD) { bestD = d; best = id; }
          }
        }
      }
    }
    return best >= 0 ? best : null;
  }

  /** A* over the road graph */
  findRoute(fromX, fromZ, toX, toZ) {
    const start = this.nearestNode(fromX, fromZ);
    const goal = this.nearestNode(toX, toZ);
    if (start === null || goal === null) return null;
    if (start === goal) return [{ x: toX, z: toZ }];

    const open = [start];
    const inOpen = new Set(open);
    const cameFrom = new Map();
    const gScore = new Map([[start, 0]]);
    const fScore = new Map([[start, 0]]);
    const goalNode = this.nodes[goal];
    const closed = new Set();

    const h = (id) => {
      const n = this.nodes[id];
      return Math.hypot(n.x - goalNode.x, n.z - goalNode.z);
    };

    let iterations = 0;
    while (open.length && iterations < 4000) {
      iterations++;
      // pick lowest f
      let bestI = 0;
      for (let i = 1; i < open.length; i++) {
        if ((fScore.get(open[i]) ?? Infinity) < (fScore.get(open[bestI]) ?? Infinity)) bestI = i;
      }
      const current = open.splice(bestI, 1)[0];
      inOpen.delete(current);
      if (current === goal) {
        const path = [];
        let c = current;
        while (c !== undefined) {
          const n = this.nodes[c];
          path.push({ x: n.x, z: n.z });
          c = cameFrom.get(c);
        }
        path.reverse();
        path.push({ x: toX, z: toZ });
        return path;
      }
      closed.add(current);
      const node = this.nodes[current];
      for (const e of node.edges) {
        if (closed.has(e.to)) continue;
        const tentative = (gScore.get(current) ?? Infinity) + e.w;
        if (tentative < (gScore.get(e.to) ?? Infinity)) {
          cameFrom.set(e.to, current);
          gScore.set(e.to, tentative);
          fScore.set(e.to, tentative + h(e.to));
          if (!inOpen.has(e.to)) { open.push(e.to); inOpen.add(e.to); }
        }
      }
    }
    return null;
  }

  setDestination(x, z, name) {
    this.destination = { x, z, name };
    this.route = this.findRoute(x, z, x, z); // placeholder replaced below
    return this.destination;
  }

  updateRoute(px, pz) {
    if (!this.destination) { this.route = null; return; }
    if (!this.route || this._routeDirty) {
      this.route = this.findRoute(px, pz, this.destination.x, this.destination.z);
      this._routeDirty = false;
      this.routeIndex = 0;
    }
  }

  clearDestination() {
    this.destination = null;
    this.route = null;
  }

  routeRemainingDistance(px, pz) {
    if (!this.destination) return 0;
    if (!this.route) return Math.hypot(this.destination.x - px, this.destination.z - pz);
    let d = 0;
    let started = false;
    for (let i = 0; i < this.route.length - 1; i++) {
      const a = this.route[i], b = this.route[i + 1];
      if (!started) {
        if (Math.hypot(a.x - px, a.z - pz) < 60) started = true;
        else continue;
      }
      d += Math.hypot(b.x - a.x, b.z - a.z);
    }
    return d;
  }

  // ---------- Map canvas (pre-rendered) ----------
  buildMapCanvas() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, size, size);
    const scale = size / WORLD_SIZE;
    const toPx = (v) => (v + HALF_SIZE) * scale;

    const net = this.world.network;
    // terrain hint
    const grd = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.62);
    grd.addColorStop(0, 'rgba(30,50,70,0.55)');
    grd.addColorStop(1, 'rgba(10,16,24,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, size, size);

    // roads by type
    const drawRoads = (filter, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of net.roads) {
        if (!filter(road)) continue;
        ctx.beginPath();
        const pts = road.points;
        for (let i = 0; i < pts.length; i++) {
          const x = toPx(pts[i].x), y = toPx(pts[i].z);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        if (road.closed) ctx.closePath();
        ctx.stroke();
      }
    };
    drawRoads((r) => r.type === 'highway', 'rgba(60,140,200,0.55)', 9);
    drawRoads((r) => r.type === 'road', 'rgba(90,150,190,0.45)', 5);
    drawRoads((r) => r.type === 'street', 'rgba(80,120,150,0.35)', 3);
    drawRoads((r) => r.type === 'trail', 'rgba(150,130,90,0.30)', 2);

    // water
    if (this.world.waterLevel > -9000) {
      ctx.fillStyle = 'rgba(20,70,110,0.22)';
      ctx.fillRect(0, 0, size, size);
    }

    this.mapCanvas = c;
    this.mapScale = scale;
  }

  // ---------- Minimap ----------
  drawMinimap(canvas, px, pz, heading, opts = {}) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 152;
    const cssH = canvas.clientHeight || 152;
    if (canvas.width !== Math.round(cssW * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2;
    const viewMeters = opts.viewMeters || 420;
    const k = (W / viewMeters);

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // circular clip
    ctx.beginPath();
    ctx.arc(cx, cy, W / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(6,10,16,0.86)';
    ctx.fillRect(0, 0, W, H);

    // rotate so heading is up
    ctx.translate(cx, cy);
    ctx.rotate(-heading);
    ctx.scale(k, k);
    ctx.translate(-px, -pz);

    // draw the pre-rendered map
    if (this.mapCanvas) {
      const s = 1 / this.mapScale;
      ctx.drawImage(this.mapCanvas, -HALF_SIZE, -HALF_SIZE, WORLD_SIZE, WORLD_SIZE);
      void s;
    }

    // route
    if (this.route && this.route.length > 1) {
      ctx.strokeStyle = 'rgba(35,211,255,0.85)';
      ctx.lineWidth = 3.2 / k * 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.route.length; i++) {
        const p = this.route[i];
        if (i === 0) ctx.moveTo(p.x, p.z); else ctx.lineTo(p.x, p.z);
      }
      ctx.stroke();
    }

    // POIs
    for (const poi of (this.world.map.pois || [])) {
      const d = Math.hypot(poi.x - px, poi.z - pz);
      if (d > viewMeters * 0.9) continue;
      const found = opts.isDiscovered ? opts.isDiscovered(poi.id) : true;
      ctx.beginPath();
      ctx.arc(poi.x, poi.z, 5 / k * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = found ? 'rgba(255,197,61,0.95)' : 'rgba(120,140,160,0.7)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1.4 / k * 1.4;
      ctx.stroke();
    }

    // destination
    if (this.destination) {
      const dx = this.destination.x, dz = this.destination.z;
      ctx.beginPath();
      ctx.arc(dx, dz, 7 / k * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,77,94,0.95)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 / k * 1.4;
      ctx.stroke();
    }

    ctx.restore();

    // player arrow (always centre, pointing up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -W * 0.052);
    ctx.lineTo(W * 0.038, W * 0.042);
    ctx.lineTo(0, W * 0.022);
    ctx.lineTo(-W * 0.038, W * 0.042);
    ctx.closePath();
    ctx.fillStyle = '#23d3ff';
    ctx.shadowColor = 'rgba(35,211,255,0.9)';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // north indicator
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-heading);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `bold ${Math.round(W * 0.075)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -H / 2 + W * 0.075);
    ctx.restore();
  }

  // ---------- Full map ----------
  drawFullMap(canvas, px, pz, heading, opts = {}) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 500;
    const cssH = canvas.clientHeight || 500;
    if (canvas.width !== Math.round(cssW * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const zoom = opts.zoom || 1;
    const panX = opts.panX || 0, panY = opts.panY || 0;

    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, W, H);

    const baseScale = Math.min(W, H) / WORLD_SIZE;
    const scale = baseScale * zoom;
    ctx.save();
    ctx.translate(W / 2 + panX, H / 2 + panY);
    ctx.scale(scale, scale);
    ctx.translate(-0, -0);

    if (this.mapCanvas) {
      ctx.drawImage(this.mapCanvas, -HALF_SIZE, -HALF_SIZE, WORLD_SIZE, WORLD_SIZE);
    }

    // route
    if (this.route && this.route.length > 1) {
      ctx.strokeStyle = 'rgba(35,211,255,0.9)';
      ctx.lineWidth = 5 / scale;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.route.length; i++) {
        const p = this.route[i];
        if (i === 0) ctx.moveTo(p.x, p.z); else ctx.lineTo(p.x, p.z);
      }
      ctx.stroke();
    }

    // POIs
    for (const poi of (this.world.map.pois || [])) {
      const found = opts.isDiscovered ? opts.isDiscovered(poi.id) : true;
      ctx.beginPath();
      ctx.arc(poi.x, poi.z, 9 / scale, 0, Math.PI * 2);
      ctx.fillStyle = found ? 'rgba(255,197,61,0.95)' : 'rgba(110,130,150,0.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 2 / scale;
      ctx.stroke();
      ctx.fillStyle = found ? 'rgba(230,240,255,0.95)' : 'rgba(150,165,180,0.75)';
      ctx.font = `600 ${Math.round(13 / scale * 1.0)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(found ? poi.name : '???', poi.x, poi.z - 16 / scale);
    }

    // destination
    if (this.destination) {
      ctx.beginPath();
      ctx.arc(this.destination.x, this.destination.z, 12 / scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,77,94,0.95)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3 / scale;
      ctx.stroke();
    }

    // player
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-heading);
    ctx.beginPath();
    ctx.moveTo(0, -16 / scale);
    ctx.lineTo(11 / scale, 12 / scale);
    ctx.lineTo(0, 6 / scale);
    ctx.lineTo(-11 / scale, 12 / scale);
    ctx.closePath();
    ctx.fillStyle = '#23d3ff';
    ctx.shadowColor = 'rgba(35,211,255,1)';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // frame
    ctx.strokeStyle = 'rgba(120,160,210,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }
}
