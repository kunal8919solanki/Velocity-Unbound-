// ============================================================
//  VELOCITY UNBOUND — worlds/world.js
//  Builds and manages one open-world map
// ============================================================

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { HeightGrid, buildTerrainMesh, makeTerrainFn } from './terrain.js';
import { RoadNetwork, buildRoadMeshes } from './roads.js';
import { PropBuilder, placeBuildings, placeVegetation, placeRocks, placeStreetLights, placeBridges, placeScatter } from './props.js';
import { createWater } from './water.js';
import { getSurfaceTexture } from '../core/textures.js';
import { clamp, rand, lerp } from '../core/utils.js';
import { WORLD_SIZE, HALF_SIZE } from './maps.js';

const GRID = 288;

const GROUND_SURFACE = {
  alpine: (h, slope) => (h < 6 ? 'ice' : slope > 0.40 ? 'rock' : 'snow'),
  tropical: (h, slope) => (h < 7 ? 'sand' : slope > 0.42 ? 'rock' : 'grass'),
  desert: (h, slope) => (slope > 0.36 ? 'rock' : 'sand'),
  neon: () => 'concrete',
  valley: (h, slope) => (h < 9 ? 'dirt' : slope > 0.38 ? 'rock' : 'grass')
};

export class World {
  constructor(mapCfg, scene, physicsWorld) {
    this.map = mapCfg;
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.id = mapCfg.id;
    this.halfSize = HALF_SIZE;
    this.waterLevel = mapCfg.waterLevel;
    this.group = new THREE.Group();
    this.group.name = `world_${mapCfg.id}`;
    this.neonMaterials = new Map();
    this.disposables = [];
    this.bodies = [];
    this.time = 0;
    this.wetness = 0;
    this.snowCover = 0;
    this.built = false;
  }

  // ---------- Fast queries ----------
  getHeight(x, z) { return this.grid.heightAt(x, z); }
  getNormal(x, z, out) { return this.grid.normalAt(x, z, out); }
  slopeAt(x, z) { return this.grid.slopeAt(x, z); }

  getSurface(x, z) {
    const q = this.network.query(x, z, 16);
    if (q && q.onRoad) return q.surface;
    const h = this.grid.heightAt(x, z);
    const slope = this.grid.slopeAt(x, z);
    const fn = GROUND_SURFACE[this.id] || GROUND_SURFACE.valley;
    return fn(h, slope);
  }

  neonMaterial(hex) {
    if (this.neonMaterials.has(hex)) return this.neonMaterials.get(hex);
    const m = new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: new THREE.Color(hex), emissiveIntensity: 2.6,
      roughness: 0.4, metalness: 0.1, toneMapped: true
    });
    this.neonMaterials.set(hex, m);
    return m;
  }

  // ---------- Build ----------
  async build(progress = () => {}) {
    const map = this.map;
    const step = async (p, label) => { progress(p, label); await new Promise((r) => setTimeout(r, 0)); };

    await step(0.05, 'Generating terrain heightfield…');
    this.grid = new HeightGrid(GRID, WORLD_SIZE);
    const fn = makeTerrainFn({ ...map.terrain, worldHalf: HALF_SIZE });
    this.grid.fillFrom(fn);

    // carve lakes / basins
    if (map.waterLevel > -9000) {
      const rng = rand(map.terrain.seed + 555);
      const lakeCount = map.id === 'alpine' ? 4 : map.id === 'tropical' ? 3 : map.id === 'valley' ? 4 : 0;
      for (let i = 0; i < lakeCount; i++) {
        const a = rng() * Math.PI * 2;
        const r = 300 + rng() * 480;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        this.grid.carveDisc(lx, lz, 110 + rng() * 90, 26 + rng() * 18, 0.55);
      }
    }

    await step(0.16, 'Laying out road network…');
    this.network = new RoadNetwork(this.grid, { waterLevel: map.waterLevel });
    const rng = rand(map.terrain.seed + 7);
    map.roads(this.network, rng);

    await step(0.28, 'Grading roads into terrain…');
    // flatten terrain under roads
    for (const road of this.network.roads) {
      const r = road.width / 2 + 9;
      for (const p of road.points) {
        if (p.bridge) continue;
        this.grid.flattenDisc(p.x, p.z, r, p.y, 0.95, 0.62);
      }
    }
    this.grid.blur(1, 0.35);

    // re-sync road heights with the final grid (non-bridge)
    for (const road of this.network.roads) {
      for (const p of road.points) {
        if (!p.bridge) p.y = this.grid.heightAt(p.x, p.z);
      }
    }
    this.network.build();

    await step(0.40, 'Building terrain mesh…');
    // ---- terrain mesh ----
    const rockTex = getSurfaceTexture('rock');
    const terrainMap = rockTex.map.clone();
    terrainMap.needsUpdate = true;
    terrainMap.repeat.set(1, 1);
    const terrainRough = rockTex.roughnessMap.clone();
    terrainRough.needsUpdate = true;
    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrainMap,
      roughnessMap: terrainRough,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.55
    });
    this.disposables.push(terrainMap, terrainRough, terrainMat);

    const colorFn = map.terrainColors;
    this.terrainMesh = buildTerrainMesh(this.grid, colorFn, { material: terrainMat, textureRepeat: 90 });
    this.group.add(this.terrainMesh);

    await step(0.52, 'Paving roads…');
    // ---- road meshes ----
    const roadMats = {};
    const surfaceDefs = {
      asphalt: { repeat: 1, roughness: 0.92 },
      snow: { repeat: 1, roughness: 0.75 },
      sand: { repeat: 1, roughness: 0.95 },
      dirt: { repeat: 1, roughness: 0.95 },
      gravel: { repeat: 1, roughness: 0.95 },
      ice: { repeat: 1, roughness: 0.35 }
    };
    for (const key of Object.keys(surfaceDefs)) {
      const tex = getSurfaceTexture(key === 'ice' ? 'ice' : key);
      const m = tex.map.clone(); m.needsUpdate = true;
      const r = tex.roughnessMap.clone(); r.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: m, roughnessMap: r,
        roughness: surfaceDefs[key].roughness, metalness: 0.03,
        color: 0xffffff, envMapIntensity: 0.8
      });
      roadMats[key] = mat;
      this.disposables.push(m, r, mat);
    }
    this.roadMats = roadMats;
    const roadBuilt = buildRoadMeshes(this.network, roadMats);
    this.group.add(roadBuilt.group);
    this.disposables.push(roadBuilt);

    await step(0.64, 'Placing buildings & vegetation…');
    // ---- props ----
    const builder = new PropBuilder();
    for (const p of map.props) {
      if (p.fn === 'buildings') placeBuildings(builder, this, p);
      else if (p.fn === 'vegetation') placeVegetation(builder, this, p);
      else if (p.fn === 'rocks') placeRocks(builder, this, p);
      else if (p.fn === 'streetLights') placeStreetLights(builder, this, p);
      else if (p.fn === 'bridges') placeBridges(builder, this, p);
      else if (p.fn === 'scatter') placeScatter(builder, this, p);
    }
    const propBuilt = builder.build();
    this.group.add(propBuilt.group);
    this.disposables.push(propBuilt);

    await step(0.78, 'Adding collision bodies…');
    // ---- physics colliders ----
    const groundMat = new CANNON.Material('ground');
    this.groundMaterial = groundMat;
    for (const c of propBuilt.colliders) {
      const body = new CANNON.Body({ mass: 0, material: groundMat });
      body.addShape(new CANNON.Box(new CANNON.Vec3(c.hx, c.hy, c.hz)));
      body.position.set(c.x, c.y, c.z);
      if (c.ry) body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), c.ry);
      body.collisionFilterGroup = 2;
      this.physicsWorld.addBody(body);
      this.bodies.push(body);
    }

    await step(0.88, 'Filling lakes and rivers…');
    // ---- water ----
    if (map.waterLevel > -9000) {
      this.water = createWater({
        level: map.waterLevel,
        size: WORLD_SIZE * 2.4,
        frozen: map.waterFrozen,
        deep: map.waterColors.deep,
        shallow: map.waterColors.shallow,
        waveAmp: map.waterFrozen ? 0.03 : 0.16
      });
      this.group.add(this.water.mesh);
      this.disposables.push(this.water);
    }

    await step(0.96, 'Finalising world…');
    this.scene.add(this.group);
    this.built = true;
    progress(1, 'Ready');
  }

  /** Find a safe spawn point near a road */
  findSpawn(index = 0) {
    const spawns = this.map.spawns || [{ x: 0, z: 0, yaw: 0 }];
    const s = spawns[index % spawns.length];
    let x = s.x, z = s.z, yaw = s.yaw || 0;
    const q = this.network.query(x, z, 60);
    if (q && q.dist > q.halfWidth) {
      // snap onto the nearest road
      x = q.x; z = q.z;
      const seg = q.seg;
      yaw = Math.atan2(-(seg.bx - seg.ax), -(seg.bz - seg.az));
    }
    const y = this.getHeight(x, z) + 1.2;
    return { x, y, z, yaw };
  }

  /** Find the closest road point to a world position */
  nearestRoadPoint(x, z) {
    const q = this.network.query(x, z, 200);
    if (!q) return null;
    return { x: q.x, z: q.z, y: q.y, surface: q.surface };
  }

  update(dt, sunDir, sunColor) {
    this.time += dt;
    if (this.water) this.water.update(dt, sunDir, sunColor);
  }

  /** Adjust road material for wetness / snow cover (0..1) */
  setWetness(w) {
    this.wetness = clamp(w, 0, 1);
    if (!this.roadMats) return;
    const asphalt = this.roadMats.asphalt;
    if (asphalt) {
      asphalt.roughness = lerp(0.92, 0.32, this.wetness);
      asphalt.color.setScalar(lerp(1.0, 0.62, this.wetness));
      asphalt.metalness = lerp(0.03, 0.35, this.wetness);
    }
    const terrainMat = this.terrainMesh ? this.terrainMesh.material : null;
    if (terrainMat) {
      terrainMat.roughness = lerp(1.0, 0.72, this.wetness * 0.8);
    }
  }

  setSnowCover(s) {
    this.snowCover = clamp(s, 0, 1);
    if (!this.roadMats) return;
    for (const k of ['asphalt', 'dirt', 'gravel', 'sand', 'snow']) {
      const m = this.roadMats[k];
      if (!m) continue;
      const base = k === 'snow' ? 1.0 : 0.0;
      m.color.setScalar(lerp(1.0, 1.35, this.snowCover * (1 - base)));
    }
  }

  dispose() {
    if (this.scene) this.scene.remove(this.group);
    for (const b of this.bodies) this.physicsWorld.removeBody(b);
    this.bodies.length = 0;
    this.group.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
      }
    });
    for (const d of this.disposables) {
      if (d && d.dispose) { try { d.dispose(); } catch (e) { /* ignore */ } }
    }
    this.disposables.length = 0;
    for (const m of this.neonMaterials.values()) m.dispose();
    this.neonMaterials.clear();
    this.built = false;
  }
}
