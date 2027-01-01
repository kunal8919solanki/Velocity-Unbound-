// ============================================================
//  VELOCITY UNBOUND — systems/career.js
//  Career missions, checkpoint generation, mission runner
// ============================================================

import * as THREE from 'three';
import { clamp, rand, randRange, fmtTime } from '../core/utils.js';
import { getSave, updateSave, addCredits } from '../core/saveSystem.js';

// ---------- Career mission definitions ----------
export const CAREER_MISSIONS = [
  { id: 'c1', name: 'First Light', world: 'alpine', type: 'checkpoints', checkpoints: 4, timeLimit: 180, reward: 1200, desc: 'Learn the mountain roads. Pass every checkpoint before the clock runs out.' },
  { id: 'c2', name: 'Glacier Sprint', world: 'alpine', type: 'timetrial', checkpoints: 5, timeLimit: 150, reward: 1800, desc: 'A tight time trial across the frozen loop. Carry speed through the sweepers.' },
  { id: 'c3', name: 'Snow Drift', world: 'alpine', type: 'drift', targetScore: 3500, timeLimit: 150, reward: 2000, desc: 'Score points by sliding the car sideways on the icy mountain roads.' },
  { id: 'c4', name: 'Coastal Cruise', world: 'tropical', type: 'checkpoints', checkpoints: 5, timeLimit: 200, reward: 1500, desc: 'Cruise the coastline highway and hit every checkpoint.' },
  { id: 'c5', name: 'Island Hop', world: 'tropical', type: 'explore', pois: 3, timeLimit: 0, reward: 2200, desc: 'Discover three locations across the islands.' },
  { id: 'c6', name: 'Sunset Rush', world: 'tropical', type: 'timetrial', checkpoints: 6, timeLimit: 175, reward: 2400, desc: 'Beat the sun to the finish. Six checkpoints, one clock.' },
  { id: 'c7', name: 'Dune Runner', world: 'desert', type: 'checkpoints', checkpoints: 5, timeLimit: 210, reward: 1800, desc: 'Cross the open desert and reach every marker.' },
  { id: 'c8', name: 'Canyon Carve', world: 'desert', type: 'drift', targetScore: 5000, timeLimit: 170, reward: 2600, desc: 'Carve the canyon rim road for a big drift score.' },
  { id: 'c9', name: 'Neon Circuit', world: 'neon', type: 'checkpoints', checkpoints: 6, timeLimit: 200, reward: 2000, desc: 'Race through the neon downtown grid.' },
  { id: 'c10', name: 'Midnight Express', world: 'neon', type: 'timetrial', checkpoints: 7, timeLimit: 190, reward: 3000, desc: 'The city never sleeps. Neither does the clock.' },
  { id: 'c11', name: 'Valley Tour', world: 'valley', type: 'checkpoints', checkpoints: 5, timeLimit: 220, reward: 1700, desc: 'A relaxed tour through the countryside.' },
  { id: 'c12', name: 'Long Haul', world: 'valley', type: 'distance', distance: 6000, timeLimit: 0, reward: 2800, desc: 'Cover six kilometres of country road in a single run.' }
];

export const CHALLENGES = [
  { id: 'ch1', name: 'Speed Demon', world: 'desert', type: 'speed', targetSpeed: 300, timeLimit: 120, reward: 1500, desc: 'Reach 300 km/h on the open desert highway.' },
  { id: 'ch2', name: 'Drift King', world: 'neon', type: 'drift', targetScore: 8000, timeLimit: 180, reward: 2500, desc: 'Bank 8,000 drift points in the city.' },
  { id: 'ch3', name: 'Checkpoint Blitz', world: 'alpine', type: 'checkpoints', checkpoints: 8, timeLimit: 210, reward: 2200, desc: 'Eight checkpoints. No second chances.' },
  { id: 'ch4', name: 'Precision Drive', world: 'valley', type: 'precision', checkpoints: 6, timeLimit: 180, reward: 2000, desc: 'Pass every checkpoint without damaging the car.' },
  { id: 'ch5', name: 'Off-Road Trial', world: 'desert', type: 'checkpoints', checkpoints: 5, timeLimit: 200, reward: 1900, desc: 'Take the trails. The asphalt is for tourists.' },
  { id: 'ch6', name: 'Endurance Run', world: 'tropical', type: 'distance', distance: 9000, timeLimit: 0, reward: 2600, desc: 'Drive nine kilometres without stopping.' },
  { id: 'ch7', name: 'Night Rider', world: 'neon', type: 'timetrial', checkpoints: 6, timeLimit: 150, reward: 2800, desc: 'A fast city time trial after dark.' },
  { id: 'ch8', name: 'Explorer', world: 'valley', type: 'explore', pois: 4, timeLimit: 0, reward: 2400, desc: 'Find four hidden locations in the valley.' }
];

// ---------- Checkpoint visuals ----------
export class CheckpointVisuals {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'checkpoints';
    scene.add(this.group);
    this.markers = [];
    this.pool = [];
    this._t = 0;
  }

  _makeMarker() {
    const g = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(7, 0.42, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x23d3ff, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const beamGeo = new THREE.CylinderGeometry(6.4, 6.4, 26, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x23d3ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 13;
    g.add(beam);

    const arrowGeo = new THREE.ConeGeometry(2.2, 4.2, 4);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x23d3ff, transparent: true, opacity: 0.85 });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.y = 9;
    arrow.rotation.x = Math.PI;
    g.add(arrow);

    g.userData = { ring, beam, arrow, ringMat, beamMat, arrowMat };
    return g;
  }

  setCheckpoints(points) {
    this.clear();
    for (const p of points) {
      const m = this._makeMarker();
      m.position.set(p.x, p.y, p.z);
      this.group.add(m);
      this.markers.push(m);
    }
  }

  setActive(index) {
    this.markers.forEach((m, i) => {
      const active = i === index;
      const done = i < index;
      m.visible = !done;
      const u = m.userData;
      const col = active ? 0x23d3ff : 0x4a6a80;
      u.ringMat.color.setHex(col);
      u.beamMat.color.setHex(col);
      u.arrowMat.color.setHex(col);
      u.beamMat.opacity = active ? 0.16 : 0.05;
      u.ringMat.opacity = active ? 0.95 : 0.35;
      m.scale.setScalar(active ? 1 : 0.7);
    });
  }

  update(dt) {
    this._t += dt;
    for (const m of this.markers) {
      if (!m.visible) continue;
      m.userData.ring.rotation.z += dt * 0.8;
      m.userData.arrow.position.y = 9 + Math.sin(this._t * 2.2) * 0.9;
      m.userData.arrow.rotation.y += dt * 1.4;
    }
  }

  clear() {
    for (const m of this.markers) {
      this.group.remove(m);
      m.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
    this.markers.length = 0;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
  }
}

// ---------- Mission runner ----------
export class MissionRunner {
  constructor(checkpointVisuals) {
    this.visuals = checkpointVisuals;
    this.active = null;
    this.state = 'idle'; // idle | running | done | failed
    this.elapsed = 0;
    this.remaining = 0;
    this.checkpointIndex = 0;
    this.checkpoints = [];
    this.driftScore = 0;
    this.distance = 0;
    this.topSpeed = 0;
    this.damageTaken = 0;
    this.startPos = null;
    this.onComplete = null;
    this.onFail = null;
    this.onCheckpoint = null;
    this.onTick = null;
    this._lastPos = null;
  }

  start(mission, world, vehicle) {
    this.active = mission;
    this.world = world;
    this.vehicle = vehicle;
    this.state = 'running';
    this.elapsed = 0;
    this.remaining = mission.timeLimit || 0;
    this.checkpointIndex = 0;
    this.driftScore = 0;
    this.distance = 0;
    this.topSpeed = 0;
    this.damageTaken = 0;
    this.checkpoints = [];
    this._lastPos = null;

    const body = vehicle.body;
    this.startPos = { x: body.position.x, z: body.position.z };

    if (mission.type === 'checkpoints' || mission.type === 'timetrial' || mission.type === 'precision') {
      this.checkpoints = this._generateCheckpoints(world, mission.checkpoints || 4, body.position);
      this.visuals.setCheckpoints(this.checkpoints);
      this.visuals.setActive(0);
    } else if (mission.type === 'explore') {
      const pois = (world.map.pois || []).slice(0, mission.pois || 3);
      this.checkpoints = pois.map((p) => ({ x: p.x, y: world.getHeight(p.x, p.z) + 1, z: p.z, poi: p.id, name: p.name }));
      this.visuals.setCheckpoints(this.checkpoints);
      this.visuals.setActive(0);
    } else if (mission.type === 'drift' || mission.type === 'speed' || mission.type === 'distance') {
      this.visuals.clear();
    }
    return this;
  }

  _generateCheckpoints(world, count, fromPos) {
    const rng = rand(Math.floor(Math.random() * 1e6));
    const net = world.network;
    const out = [];
    let guard = 0;
    const minSep = 130;
    const startX = fromPos.x, startZ = fromPos.z;
    while (out.length < count && guard < 800) {
      guard++;
      const road = net.roads[Math.floor(rng() * net.roads.length) % net.roads.length];
      if (!road || road.points.length < 4) continue;
      const t = rng();
      const p = net.samplePoint(road.id, t);
      if (!p) continue;
      const dStart = Math.hypot(p.x - startX, p.z - startZ);
      if (dStart < 90) continue;
      let ok = true;
      for (const o of out) {
        if (Math.hypot(o.x - p.x, o.z - p.z) < minSep) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ x: p.x, y: world.getHeight(p.x, p.z) + 1.0, z: p.z });
    }
    return out;
  }

  abort() {
    this.state = 'idle';
    this.active = null;
    this.visuals.clear();
  }

  update(dt, vehicle) {
    if (this.state !== 'running' || !this.active) return;
    const m = this.active;
    this.elapsed += dt;
    if (m.timeLimit) {
      this.remaining = Math.max(0, m.timeLimit - this.elapsed);
      if (this.remaining <= 0) { this._fail('Out of time'); return; }
    }

    const body = vehicle.body;
    const px = body.position.x, pz = body.position.z;

    // distance
    if (this._lastPos) {
      this.distance += Math.hypot(px - this._lastPos.x, pz - this._lastPos.z);
    }
    this._lastPos = { x: px, z: pz };
    this.topSpeed = Math.max(this.topSpeed, vehicle.speedKmh);
    this.damageTaken = Math.max(this.damageTaken, 100 - vehicle.condition);

    if (m.type === 'drift') {
      this.driftScore = vehicle.driftScore;
      if (this.driftScore >= m.targetScore) { this._complete(); return; }
    } else if (m.type === 'speed') {
      if (vehicle.speedKmh >= m.targetSpeed) { this._complete(); return; }
    } else if (m.type === 'distance') {
      if (this.distance >= m.distance) { this._complete(); return; }
    } else if (this.checkpoints.length) {
      const cp = this.checkpoints[this.checkpointIndex];
      if (cp) {
        const d = Math.hypot(px - cp.x, pz - cp.z);
        if (d < 16) {
          this.checkpointIndex++;
          if (this.onCheckpoint) this.onCheckpoint(this.checkpointIndex, this.checkpoints.length);
          if (this.checkpointIndex >= this.checkpoints.length) {
            if (m.type === 'precision' && this.damageTaken > 12) {
              this._fail('Vehicle damaged — precision failed');
              return;
            }
            this._complete();
            return;
          }
          this.visuals.setActive(this.checkpointIndex);
        }
      }
    }

    if (this.onTick) this.onTick(this);
  }

  _complete() {
    this.state = 'done';
    const m = this.active;
    const result = {
      mission: m,
      success: true,
      time: this.elapsed,
      distance: this.distance,
      topSpeed: this.topSpeed,
      driftScore: this.driftScore,
      damage: this.damageTaken,
      stars: this._stars()
    };
    // rewards
    const reward = Math.round(m.reward * (0.7 + result.stars * 0.15));
    addCredits(reward);
    result.reward = reward;
    updateSave((s) => {
      const key = m.id;
      const isCareer = CAREER_MISSIONS.some((x) => x.id === key);
      const store = isCareer ? s.careerProgress : s.challengesCompleted;
      const prev = store[key] || { best: Infinity, stars: 0 };
      store[key] = {
        done: true,
        best: Math.min(prev.best === undefined ? Infinity : prev.best, this.elapsed),
        stars: Math.max(prev.stars || 0, result.stars)
      };
    });
    this.visuals.clear();
    if (this.onComplete) this.onComplete(result);
  }

  _stars() {
    const m = this.active;
    if (m.type === 'drift') {
      const r = this.driftScore / m.targetScore;
      return r >= 1.6 ? 3 : r >= 1.25 ? 2 : 1;
    }
    if (m.type === 'speed') {
      const r = this.topSpeed / m.targetSpeed;
      return r >= 1.15 ? 3 : r >= 1.05 ? 2 : 1;
    }
    if (m.type === 'distance') {
      const r = this.distance / m.distance;
      return r >= 1.3 ? 3 : r >= 1.12 ? 2 : 1;
    }
    if (m.timeLimit) {
      const r = this.remaining / m.timeLimit;
      return r >= 0.35 ? 3 : r >= 0.16 ? 2 : 1;
    }
    return 1;
  }

  _fail(reason) {
    this.state = 'failed';
    this.visuals.clear();
    if (this.onFail) this.onFail({ mission: this.active, reason });
  }

  get progressText() {
    if (!this.active) return '';
    const m = this.active;
    if (m.type === 'drift') return `${Math.round(this.driftScore)} / ${m.targetScore}`;
    if (m.type === 'speed') return `${Math.round(this.topSpeed)} / ${m.targetSpeed} km/h`;
    if (m.type === 'distance') return `${(this.distance / 1000).toFixed(2)} / ${(m.distance / 1000).toFixed(1)} km`;
    return `${this.checkpointIndex} / ${this.checkpoints.length}`;
  }
}

export function isCareerDone(id) {
  const s = getSave();
  return !!(s.careerProgress[id] && s.careerProgress[id].done);
}
export function isChallengeDone(id) {
  const s = getSave();
  return !!(s.challengesCompleted[id] && s.challengesCompleted[id].done);
}
export function getMissionRecord(id) {
  const s = getSave();
  return s.careerProgress[id] || s.challengesCompleted[id] || null;
}
