// ============================================================
//  VELOCITY UNBOUND — systems/weather.js
//  Weather presets + GPU particle systems (rain/snow/dust)
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, damp, rand } from '../core/utils.js';

export const WEATHER_TYPES = {
  clear: {
    label: 'Clear', icon: '☀️', cloudCover: 0.18, fogMul: 1.0, wetness: 0, snowCover: 0,
    grip: 1.0, particles: null, wind: 0.15, thunder: 0, dim: 0.0, warm: 0
  },
  cloudy: {
    label: 'Cloudy', icon: '☁️', cloudCover: 0.72, fogMul: 0.72, wetness: 0.05, snowCover: 0,
    grip: 0.99, particles: null, wind: 0.4, thunder: 0, dim: 0.30, warm: 0
  },
  lightRain: {
    label: 'Light Rain', icon: '🌦️', cloudCover: 0.80, fogMul: 0.58, wetness: 0.65, snowCover: 0,
    grip: 0.84, particles: { mode: 'rain', count: 2600, size: 1.0, speed: 34 }, wind: 0.5, thunder: 0, dim: 0.42, warm: 0
  },
  heavyRain: {
    label: 'Heavy Rain', icon: '🌧️', cloudCover: 0.94, fogMul: 0.44, wetness: 1.0, snowCover: 0,
    grip: 0.72, particles: { mode: 'rain', count: 5200, size: 1.5, speed: 46 }, wind: 0.8, thunder: 0.12, dim: 0.58, warm: 0
  },
  thunderstorm: {
    label: 'Thunderstorm', icon: '⛈️', cloudCover: 1.0, fogMul: 0.36, wetness: 1.0, snowCover: 0,
    grip: 0.68, particles: { mode: 'rain', count: 6200, size: 1.7, speed: 54 }, wind: 1.0, thunder: 1.0, dim: 0.70, warm: 0.12
  },
  fog: {
    label: 'Fog', icon: '🌫️', cloudCover: 0.55, fogMul: 0.20, wetness: 0.35, snowCover: 0,
    grip: 0.92, particles: null, wind: 0.08, thunder: 0, dim: 0.40, warm: 0
  },
  snowfall: {
    label: 'Snowfall', icon: '🌨️', cloudCover: 0.84, fogMul: 0.50, wetness: 0.25, snowCover: 0.75,
    grip: 0.62, particles: { mode: 'snow', count: 3200, size: 1.6, speed: 5 }, wind: 0.45, thunder: 0, dim: 0.45, warm: 0
  },
  snowstorm: {
    label: 'Snowstorm', icon: '❄️', cloudCover: 1.0, fogMul: 0.22, wetness: 0.3, snowCover: 1.0,
    grip: 0.48, particles: { mode: 'snow', count: 6500, size: 2.2, speed: 9 }, wind: 1.4, thunder: 0, dim: 0.62, warm: 0
  },
  sandstorm: {
    label: 'Sandstorm', icon: '🌪️', cloudCover: 0.5, fogMul: 0.16, wetness: 0, snowCover: 0,
    grip: 0.78, particles: { mode: 'dust', count: 5200, size: 2.4, speed: 22 }, wind: 1.8, thunder: 0, dim: 0.35, warm: 0.85
  }
};

const PARTICLE_VERT = /* glsl */`
  attribute float aRand;
  uniform vec3 uCamPos;
  uniform float uTime;
  uniform vec3 uBox;
  uniform vec3 uVel;
  uniform float uSize;
  uniform float uSway;
  varying float vAlpha;
  varying float vRand;
  void main() {
    vec3 p = position;
    p += uVel * uTime * (0.55 + aRand * 0.9);
    p.x += sin(uTime * 1.3 + aRand * 40.0) * uSway;
    p.z += cos(uTime * 1.1 + aRand * 33.0) * uSway;
    p = mod(p - uCamPos + uBox * 0.5, uBox) - uBox * 0.5 + uCamPos;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    gl_PointSize = uSize * (260.0 / max(dist, 1.0)) * (0.55 + aRand * 0.9);
    vAlpha = smoothstep(0.0, 4.0, dist) * (1.0 - smoothstep(uBox.x * 0.40, uBox.x * 0.52, length(p.xz - uCamPos.xz)));
    vRand = aRand;
  }
`;

const PARTICLE_FRAG = /* glsl */`
  precision mediump float;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uMode;   // 0 rain, 1 snow, 2 dust
  varying float vAlpha;
  varying float vRand;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a;
    if (uMode < 0.5) {
      // rain streak
      float dx = abs(c.x);
      a = smoothstep(0.30, 0.02, dx) * smoothstep(0.5, 0.30, abs(c.y));
      a *= 0.85;
    } else if (uMode < 1.5) {
      float d = length(c);
      a = smoothstep(0.5, 0.12, d);
    } else {
      float d = length(c * vec2(1.0, 1.6));
      a = smoothstep(0.5, 0.05, d) * 0.55;
    }
    a *= vAlpha * uOpacity * (0.65 + vRand * 0.5);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export class WeatherSystem {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.type = opts.type || 'clear';
    this.preset = WEATHER_TYPES[this.type] || WEATHER_TYPES.clear;
    this.target = { ...this.preset };
    this.current = { ...this.preset };
    this.particles = null;
    this.particleMode = null;
    this.thunderTimer = 3;
    this.flash = 0;
    this.windDir = new THREE.Vector2(1, 0.35).normalize();
    this.windStrength = 0;
    this.allowed = opts.allowed || Object.keys(WEATHER_TYPES);
    this._tmpV = new THREE.Vector3();
  }

  setType(type, instant = false) {
    const p = WEATHER_TYPES[type];
    if (!p) return;
    this.type = type;
    this.preset = p;
    this.target = { ...p };
    if (instant) {
      this.current = { ...p };
      this._applyParticles();
    }
  }

  get gripMultiplier() { return this.current.grip; }
  get wetness() { return this.current.wetness; }
  get snowCover() { return this.current.snowCover; }
  get label() { return this.preset.label; }
  get icon() { return this.preset.icon; }

  _applyParticles() {
    const want = this.target.particles ? this.target.particles.mode : null;
    if (want === this.particleMode) {
      if (this.particles) {
        this.particles.material.uniforms.uOpacity.value = this.target.particles ? 1 : 0;
      }
      return;
    }
    this._disposeParticles();
    if (!want) { this.particleMode = null; return; }
    this.particleMode = want;
    this.particles = this._createParticles(want, this.target.particles);
    this.scene.add(this.particles);
  }

  _createParticles(mode, cfg) {
    const count = Math.min(cfg.count || 3000, 7000);
    const box = new THREE.Vector3(150, 90, 150);
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    const rng = rand(1234);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rng() - 0.5) * box.x;
      pos[i * 3 + 1] = (rng() - 0.5) * box.y;
      pos[i * 3 + 2] = (rng() - 0.5) * box.z;
      rnd[i] = rng();
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));

    const vel = mode === 'rain'
      ? new THREE.Vector3(2.5, -cfg.speed, 1.2)
      : mode === 'snow'
        ? new THREE.Vector3(1.6, -cfg.speed, 0.9)
        : new THREE.Vector3(14, -1.2, 6);

    const uniforms = {
      uCamPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uBox: { value: box },
      uVel: { value: vel },
      uSize: { value: cfg.size || 1.4 },
      uSway: { value: mode === 'snow' ? 1.8 : mode === 'dust' ? 3.0 : 0.2 },
      uColor: { value: new THREE.Color(mode === 'rain' ? '#bcd8f0' : mode === 'snow' ? '#ffffff' : '#e0c090') },
      uOpacity: { value: 1 },
      uMode: { value: mode === 'rain' ? 0 : mode === 'snow' ? 1 : 2 }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 5;
    points.name = `particles_${mode}`;
    return points;
  }

  _disposeParticles() {
    if (!this.particles) return;
    this.scene.remove(this.particles);
    this.particles.geometry.dispose();
    this.particles.material.dispose();
    this.particles = null;
  }

  update(dt, cameraPos, dayNight) {
    const t = this.target, c = this.current;
    const k = clamp(dt * 1.4, 0, 1);
    for (const key of ['cloudCover', 'fogMul', 'wetness', 'snowCover', 'grip', 'wind', 'thunder', 'dim', 'warm']) {
      if (typeof t[key] === 'number') c[key] = lerp(c[key], t[key], k);
    }
    this._applyParticles();

    if (this.particles) {
      const u = this.particles.material.uniforms;
      u.uTime.value += dt;
      if (cameraPos) u.uCamPos.value.copy(cameraPos);
      const wind = c.wind || 0;
      u.uVel.value.x = (this.particleMode === 'dust' ? 16 : 2.4) * (0.4 + wind);
      u.uVel.value.z = (this.particleMode === 'dust' ? 7 : 1.1) * (0.4 + wind);
    }

    // thunder
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (c.thunder > 0.15) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 3 + Math.random() * 9;
        this.flash = 0.6 + Math.random() * 0.5;
        if (this.onThunder) this.onThunder();
      }
    }

    if (dayNight) {
      dayNight.weatherDim = c.dim;
      dayNight.weatherWarm = c.warm;
      dayNight.flash = this.flash;
      if (dayNight.sky) {
        dayNight.sky.uniforms.uCloudCover.value = c.cloudCover;
        dayNight.sky.uniforms.uStorm.value = clamp((c.dim - 0.4) / 0.5, 0, 1);
      }
      const baseFar = dayNight.baseSky.fogFar || 1400;
      const baseNear = dayNight.baseSky.fogNear || 200;
      if (this.scene.fog) {
        this.scene.fog.near = baseNear * c.fogMul;
        this.scene.fog.far = baseFar * c.fogMul;
      }
      if (dayNight.sun) {
        dayNight.sun.shadow.camera.far = 420;
      }
    }
  }

  dispose() {
    this._disposeParticles();
  }
}
