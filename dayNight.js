// ============================================================
//  VELOCITY UNBOUND — systems/dayNight.js
//  Sun, moon, ambient lighting, sky + fog colouring
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/utils.js';

const C = (hex) => new THREE.Color(hex);

const PALETTE = {
  nightZenith: C('#04060f'),
  nightHorizon: C('#0d1424'),
  dayZenith: C('#1462b8'),
  dayHorizon: C('#cfe8f8'),
  duskZenith: C('#1e3a6e'),
  duskHorizon: C('#ff9a52'),
  sunHigh: C('#fff6e0'),
  sunLow: C('#ff8a3a'),
  moon: C('#8fa8d8'),
  ambientNight: C('#1a2440'),
  ambientDay: C('#a8c8e8'),
  groundNight: C('#0a0e18'),
  groundDay: C('#6a7a5a')
};

export class DayNightSystem {
  constructor(scene, sky, opts = {}) {
    this.scene = scene;
    this.sky = sky;
    this.hour = opts.hour !== undefined ? opts.hour : 10;
    this.autoCycle = opts.autoCycle !== undefined ? opts.autoCycle : true;
    this.cycleSpeed = opts.cycleSpeed || 1 / 55; // hours per second (full day ~ 22 min)
    this.baseSky = opts.baseSky || {};
    this.weatherDim = 0;      // 0..1 cloud dimming
    this.weatherWarm = 0;     // 0..1 storm tint
    this.flash = 0;           // lightning flash 0..1

    // ---- Lights ----
    this.sun = new THREE.DirectionalLight(0xffffff, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 420;
    const d = 150;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.9;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0x9fc4e8, 0x4a5a3a, 0.8);
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(this.ambient);

    this.moonLight = new THREE.DirectionalLight(PALETTE.moon, 0.0);
    scene.add(this.moonLight);
    scene.add(this.moonLight.target);

    this.sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
    this.sunColor = new THREE.Color('#ffffff');
    this.nightFactor = 0;
    this.dayFactor = 1;
    this.fogColor = new THREE.Color('#cfe8f8');
    this.sunIntensity = 2.6;

    this._tmpA = new THREE.Color();
    this._tmpB = new THREE.Color();
    this.update(0, null);
  }

  setHour(h) { this.hour = ((h % 24) + 24) % 24; }

  /** Apply shadow quality settings */
  applyShadowQuality(level) {
    const sizes = [512, 1024, 2048, 4096];
    const s = sizes[clamp(level, 0, 3)];
    this.sun.shadow.mapSize.set(s, s);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    const d = level === 0 ? 90 : level === 1 ? 120 : level === 2 ? 150 : 190;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  update(dt, focusPos) {
    if (this.autoCycle) {
      this.hour += dt * this.cycleSpeed * 24 / 24;
      this.hour = ((this.hour % 24) + 24) % 24;
    }

    // ---- sun direction ----
    const theta = ((this.hour - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(theta);
    const azim = Math.cos(theta);
    this.sunDir.set(azim * 0.82, elev, 0.42 + azim * 0.12).normalize();

    const e = this.sunDir.y;
    const day = smoothstep(-0.10, 0.20, e);
    const night = 1 - day;
    const golden = Math.max(0, 1 - Math.abs(e) / 0.34) * day;
    this.dayFactor = day;
    this.nightFactor = night;

    // ---- colours ----
    const base = this.baseSky;
    const dayZen = this._tmpA.set(base.skyTop || '#1462b8');
    const dayHor = this._tmpB.set(base.skyBottom || '#cfe8f8');

    const zenith = new THREE.Color().copy(PALETTE.nightZenith).lerp(dayZen, day);
    zenith.lerp(PALETTE.duskZenith, golden * 0.6);
    const horizon = new THREE.Color().copy(PALETTE.nightHorizon).lerp(dayHor, day);
    horizon.lerp(PALETTE.duskHorizon, golden * 0.72);

    // weather dimming
    if (this.weatherDim > 0) {
      const dimC = new THREE.Color().setHSL(0.6, 0.12, 0.22);
      zenith.lerp(dimC, this.weatherDim * 0.75);
      horizon.lerp(dimC.clone().multiplyScalar(1.5), this.weatherDim * 0.75);
    }
    if (this.weatherWarm > 0) {
      horizon.lerp(new THREE.Color('#c8a070'), this.weatherWarm * 0.5);
      zenith.lerp(new THREE.Color('#6a5a44'), this.weatherWarm * 0.45);
    }

    const sunCol = new THREE.Color().copy(PALETTE.sunHigh).lerp(PALETTE.sunLow, golden);
    this.sunColor.copy(sunCol);

    // ---- light intensities ----
    const dimMul = 1 - this.weatherDim * 0.55;
    this.sunIntensity = (0.15 + day * 3.1) * dimMul;
    this.sun.color.copy(sunCol);
    this.sun.intensity = this.sunIntensity;
    this.sun.visible = day > 0.02;

    // moon
    this.moonLight.intensity = night * 0.55 * dimMul;
    this.moonLight.position.copy(this.sunDir).multiplyScalar(-1).multiplyScalar(200);
    this.moonLight.target.position.set(0, 0, 0);

    // hemisphere / ambient
    const ambCol = new THREE.Color().copy(PALETTE.ambientNight).lerp(PALETTE.ambientDay, day);
    const grdCol = new THREE.Color().copy(PALETTE.groundNight).lerp(PALETTE.groundDay, day);
    if (this.weatherDim > 0) ambCol.lerp(new THREE.Color('#6a7488'), this.weatherDim * 0.6);
    this.hemi.color.copy(ambCol);
    this.hemi.groundColor.copy(grdCol);
    this.hemi.intensity = (0.30 + day * 0.75) * dimMul;
    this.ambient.intensity = (0.10 + day * 0.22) * dimMul;
    this.ambient.color.copy(ambCol);

    // lightning flash
    if (this.flash > 0.001) {
      this.ambient.intensity += this.flash * 1.8;
      this.hemi.intensity += this.flash * 1.4;
    }

    // ---- shadow camera follows the focus ----
    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;
    const fy = focusPos ? focusPos.y : 0;
    this.sun.position.set(fx + this.sunDir.x * 180, fy + this.sunDir.y * 180 + 20, fz + this.sunDir.z * 180);
    this.sun.target.position.set(fx, fy, fz);
    this.sun.target.updateMatrixWorld();
    this.moonLight.position.set(fx - this.sunDir.x * 180, fy + 120, fz - this.sunDir.z * 180);
    this.moonLight.target.position.set(fx, fy, fz);
    this.moonLight.target.updateMatrixWorld();

    // ---- fog ----
    this.fogColor.copy(horizon);
    if (this.scene.fog) {
      this.scene.fog.color.copy(this.fogColor);
    }

    // ---- sky uniforms ----
    if (this.sky) {
      const u = this.sky.uniforms;
      u.uSunDir.value.copy(this.sunDir);
      u.uZenith.value.copy(zenith);
      u.uHorizon.value.copy(horizon);
      u.uSunColor.value.copy(sunCol);
      u.uNight.value = night;
      u.uCloudColor.value.set(base.cloudColor || '#ffffff');
      if (night > 0.5) u.uCloudColor.value.multiplyScalar(0.35);
      u.uCloudColor.value.lerp(new THREE.Color('#ffb070'), golden * 0.5);
      u.uGround.value.copy(horizon).multiplyScalar(0.55);
    }

    return {
      sunDir: this.sunDir,
      sunColor: sunCol,
      nightFactor: night,
      dayFactor: day,
      golden,
      fogColor: this.fogColor
    };
  }

  dispose() {
    this.scene.remove(this.sun, this.sun.target, this.hemi, this.ambient, this.moonLight, this.moonLight.target);
  }
}

export function formatHour(h) {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.floor((h % 1) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function timeOfDayLabel(h) {
  const hh = ((h % 24) + 24) % 24;
  if (hh < 5) return 'Night';
  if (hh < 7) return 'Sunrise';
  if (hh < 11) return 'Morning';
  if (hh < 15) return 'Midday';
  if (hh < 17.5) return 'Afternoon';
  if (hh < 19.5) return 'Sunset';
  if (hh < 22) return 'Dusk';
  return 'Night';
}
