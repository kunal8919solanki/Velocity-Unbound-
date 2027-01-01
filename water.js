// ============================================================
//  VELOCITY UNBOUND — worlds/water.js
//  Animated water / ice surface shader
// ============================================================

import * as THREE from 'three';

const WATER_VERT = /* glsl */`
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveScale;
  varying vec3 vWorldPos;
  varying vec2 vUv2;
  #include <fog_pars_vertex>

  void main() {
    vec3 pos = position;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    float w = sin(wp.x * uWaveScale + uTime * 1.1) * cos(wp.z * uWaveScale * 0.83 - uTime * 0.9);
    w += sin((wp.x + wp.z) * uWaveScale * 1.7 + uTime * 1.7) * 0.5;
    wp.y += w * uWaveAmp;
    vWorldPos = wp.xyz;
    vUv2 = wp.xz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const WATER_FRAG = /* glsl */`
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uOpacity;
  uniform float uFrozen;
  varying vec3 vWorldPos;
  varying vec2 vUv2;
  #include <fog_pars_fragment>

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    // procedural ripples
    float t = uTime * (uFrozen > 0.5 ? 0.15 : 1.0);
    float n1 = sin(vUv2.x * 0.55 + t * 1.3) * cos(vUv2.y * 0.48 - t * 1.1);
    float n2 = sin((vUv2.x + vUv2.y) * 0.9 + t * 2.1);
    float n3 = sin(vUv2.x * 1.9 - t * 1.7) * sin(vUv2.y * 1.6 + t * 0.8);
    vec3 N = normalize(vec3((n1 * 0.5 + n2 * 0.25) * 0.30, 1.0, (n3 * 0.5 + n2 * 0.2) * 0.30));

    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 waterCol = mix(uDeep, uShallow, clamp(fres * 1.4 + 0.15, 0.0, 1.0));

    // sun specular
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 140.0) * 2.2;
    float spec2 = pow(max(dot(N, H), 0.0), 18.0) * 0.25;

    vec3 col = waterCol + uSunColor * (spec + spec2) * (1.0 - uFrozen * 0.55);
    // frozen cracks
    if (uFrozen > 0.5) {
      float cr = abs(sin(vUv2.x * 0.13 + n1 * 2.0) * sin(vUv2.y * 0.11 + n2 * 2.0));
      col = mix(col, vec3(0.86, 0.93, 1.0), smoothstep(0.86, 0.99, cr) * 0.55);
    }
    gl_FragColor = vec4(col, uOpacity);
    #include <fog_fragment>
  }
`;

export function createWater(opts = {}) {
  const size = opts.size || 6000;
  const geo = new THREE.PlaneGeometry(size, size, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uWaveAmp: { value: opts.waveAmp !== undefined ? opts.waveAmp : 0.16 },
      uWaveScale: { value: opts.waveScale !== undefined ? opts.waveScale : 0.035 },
      uDeep: { value: new THREE.Color(opts.deep || '#06263f') },
      uShallow: { value: new THREE.Color(opts.shallow || '#1a7fa8') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      uSunColor: { value: new THREE.Color('#ffffff') },
      uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.86 },
      uFrozen: { value: opts.frozen ? 1 : 0 }
    }
  ]);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    fog: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = opts.level !== undefined ? opts.level : 0;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.name = 'water';

  return {
    mesh,
    material: mat,
    uniforms,
    update(dt, sunDir, sunColor) {
      uniforms.uTime.value += dt;
      if (sunDir) uniforms.uSunDir.value.copy(sunDir);
      if (sunColor) uniforms.uSunColor.value.copy(sunColor);
    },
    setFrozen(v) { uniforms.uFrozen.value = v ? 1 : 0; },
    dispose() { geo.dispose(); mat.dispose(); }
  };
}
