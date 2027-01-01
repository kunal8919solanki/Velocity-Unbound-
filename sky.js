// ============================================================
//  VELOCITY UNBOUND — systems/sky.js
//  Procedural sky dome: atmospheric gradient, sun, cloud layer
// ============================================================

import * as THREE from 'three';

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const SKY_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uSunDir;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform float uTime;
  uniform float uCloudCover;
  uniform float uCloudQuality;
  uniform float uNight;
  uniform float uStorm;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(13.7, 7.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = clamp(dir.y, -1.0, 1.0);

    // ---- base atmospheric gradient ----
    float t = pow(clamp(up, 0.0, 1.0), 0.52);
    vec3 col = mix(uHorizon, uZenith, t);

    // ---- sun ----
    float sd = max(dot(dir, uSunDir), 0.0);
    float sunUp = smoothstep(-0.18, 0.12, uSunDir.y);
    // horizon glow near the sun
    float horizGlow = pow(sd, 6.0) * (1.0 - clamp(up * 1.4, 0.0, 1.0)) * 0.85;
    col += uSunColor * horizGlow * sunUp;
    // disc
    col += uSunColor * pow(sd, 1600.0) * 12.0 * sunUp;
    col += uSunColor * pow(sd, 60.0) * 0.55 * sunUp;

    // ---- stars at night ----
    if (uNight > 0.01 && up > 0.0) {
      vec2 sp = dir.xz / max(dir.y, 0.08) * 26.0;
      float st = hash21(floor(sp));
      float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + st * 40.0);
      float star = smoothstep(0.9955, 1.0, st) * twinkle;
      col += vec3(0.9, 0.95, 1.0) * star * uNight * 1.6 * smoothstep(0.0, 0.35, up);
    }

    // ---- cloud layer (ray / plane intersection) ----
    if (up > 0.015) {
      float cloudH = 1.0;
      vec2 cuv = dir.xz / max(up, 0.05) * 0.55;
      cuv += vec2(uTime * 0.0045, uTime * 0.0022);
      float f;
      if (uCloudQuality < 0.5) {
        f = vnoise(cuv * 1.6);
      } else if (uCloudQuality < 1.5) {
        f = fbm(cuv * 1.5) * 0.7 + vnoise(cuv * 4.0) * 0.3;
      } else {
        f = fbm(cuv * 1.5) * 0.62 + fbm(cuv * 3.6 + 11.0) * 0.30 + vnoise(cuv * 9.0) * 0.08;
      }
      float cover = uCloudCover;
      float density = smoothstep(1.0 - cover - 0.06, 1.0 - cover + 0.34, f);
      density *= smoothstep(0.0, 0.16, up);
      // shading: sample slightly toward the sun
      vec2 sunOff = normalize(uSunDir.xz + 0.0001) * 0.09;
      float f2 = fbm((cuv + sunOff) * 1.5) * 0.7 + vnoise((cuv + sunOff) * 4.0) * 0.3;
      float lit = clamp((f - f2) * 3.2 + 0.55, 0.0, 1.0);
      vec3 cloudLit = mix(uCloudColor * 0.42, uCloudColor * 1.25, lit);
      cloudLit += uSunColor * pow(sd, 8.0) * 0.35 * sunUp;
      cloudLit = mix(cloudLit, cloudLit * 0.42, uStorm);
      col = mix(col, cloudLit, clamp(density, 0.0, 0.96));
    }

    // ---- ground haze below horizon ----
    if (up < 0.0) {
      col = mix(uHorizon, uGround, clamp(-up * 3.2, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSky(opts = {}) {
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uZenith: { value: new THREE.Color(opts.skyTop || '#1462b8') },
    uHorizon: { value: new THREE.Color(opts.skyBottom || '#d8f0f8') },
    uGround: { value: new THREE.Color(opts.ground || '#3a4a3a') },
    uSunColor: { value: new THREE.Color(opts.sunColor || '#fff2d6') },
    uCloudColor: { value: new THREE.Color(opts.cloudColor || '#ffffff') },
    uTime: { value: 0 },
    uCloudCover: { value: opts.cloudCover !== undefined ? opts.cloudCover : 0.45 },
    uCloudQuality: { value: 2 },
    uNight: { value: 0 },
    uStorm: { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(1);
  mesh.renderOrder = -1000;
  mesh.frustumCulled = false;
  mesh.name = 'sky';

  return {
    mesh,
    uniforms,
    material: mat,
    update(dt, camera) {
      uniforms.uTime.value += dt;
      if (camera) {
        mesh.position.copy(camera.position);
        // keep it just inside the far plane
        const dist = Math.min(camera.far * 0.85, 4200);
        mesh.scale.setScalar(dist);
      }
    },
    setColors({ zenith, horizon, ground, sun, cloud }) {
      if (zenith) uniforms.uZenith.value.set(zenith);
      if (horizon) uniforms.uHorizon.value.set(horizon);
      if (ground) uniforms.uGround.value.set(ground);
      if (sun) uniforms.uSunColor.value.set(sun);
      if (cloud) uniforms.uCloudColor.value.set(cloud);
    },
    dispose() { geo.dispose(); mat.dispose(); }
  };
}
