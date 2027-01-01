// ============================================================
//  VELOCITY UNBOUND — core/settings.js
//  Persistent settings store + quality presets
// ============================================================

import { getSave, writeSave } from './saveSystem.js';

export const QUALITY_PRESETS = {
  low: {
    shadowMapSize: 1024, shadows: true, pixelRatio: 0.75, antialias: false,
    textureQuality: 0, viewDistance: 900, effectsQuality: 0, ambientEffects: false,
    vegetationDensity: 0.45, cloudQuality: 0, particleScale: 0.4, waterDetail: 0
  },
  medium: {
    shadowMapSize: 1536, shadows: true, pixelRatio: 1.0, antialias: false,
    textureQuality: 1, viewDistance: 1400, effectsQuality: 1, ambientEffects: true,
    vegetationDensity: 0.7, cloudQuality: 1, particleScale: 0.7, waterDetail: 1
  },
  high: {
    shadowMapSize: 2048, shadows: true, pixelRatio: 1.35, antialias: true,
    textureQuality: 2, viewDistance: 2000, effectsQuality: 2, ambientEffects: true,
    vegetationDensity: 1.0, cloudQuality: 2, particleScale: 1.0, waterDetail: 2
  },
  ultra: {
    shadowMapSize: 4096, shadows: true, pixelRatio: 2.0, antialias: true,
    textureQuality: 3, viewDistance: 2800, effectsQuality: 3, ambientEffects: true,
    vegetationDensity: 1.35, cloudQuality: 3, particleScale: 1.4, waterDetail: 3
  }
};

export const DEFAULT_SETTINGS = {
  quality: 'high',
  shadowQuality: 2,      // 0 off, 1 low, 2 med, 3 high
  renderScale: 100,      // 60..130 %
  antialias: true,
  textureQuality: 2,     // 0..3
  viewDistance: 2000,    // 600..3000
  effectsQuality: 2,     // 0..3
  ambientEffects: true,

  steeringSensitivity: 1.0,   // 0.5 .. 2.0
  cameraSensitivity: 1.0,     // 0.4 .. 2.0
  cameraDistance: 1.0,        // 0.6 .. 1.6
  controlType: 'keyboard',    // keyboard | touch | hybrid
  hudVisible: true,
  speedUnits: 'kmh',          // kmh | mph
  cameraShake: true,
  autoDayNight: true,

  masterVolume: 0.85,
  engineVolume: 0.8,
  environmentVolume: 0.7,
  musicVolume: 0.35,
  uiVolume: 0.7
};

let settings = null;

export function getSettings() {
  if (settings) return settings;
  const save = getSave();
  settings = { ...DEFAULT_SETTINGS, ...(save.settings || {}) };
  // clamp
  settings.steeringSensitivity = clampNum(settings.steeringSensitivity, 0.4, 2.2);
  settings.cameraSensitivity = clampNum(settings.cameraSensitivity, 0.3, 2.2);
  settings.cameraDistance = clampNum(settings.cameraDistance, 0.6, 1.7);
  settings.renderScale = clampNum(settings.renderScale, 55, 140);
  settings.viewDistance = clampNum(settings.viewDistance, 600, 3200);
  return settings;
}

function clampNum(v, a, b) {
  v = Number(v);
  if (!isFinite(v)) return a;
  return Math.min(b, Math.max(a, v));
}

export function saveSettings() {
  const s = getSettings();
  const save = getSave();
  save.settings = { ...s };
  writeSave();
}

export function setSetting(key, value) {
  const s = getSettings();
  s[key] = value;
  saveSettings();
  return s;
}

export function applyQualityPreset(name) {
  const p = QUALITY_PRESETS[name];
  if (!p) return getSettings();
  const s = getSettings();
  s.quality = name;
  s.shadowQuality = name === 'low' ? 1 : name === 'medium' ? 2 : 3;
  s.renderScale = Math.round(p.pixelRatio * 100);
  s.antialias = p.antialias;
  s.textureQuality = p.textureQuality;
  s.viewDistance = p.viewDistance;
  s.effectsQuality = p.effectsQuality;
  s.ambientEffects = p.ambientEffects;
  saveSettings();
  return s;
}

export function resetSettings() {
  settings = { ...DEFAULT_SETTINGS };
  saveSettings();
  return settings;
}

// Derived graphics values used by the renderer
export function getGraphicsConfig() {
  const s = getSettings();
  const shadowSizes = [512, 1024, 2048, 4096];
  return {
    shadowMapSize: shadowSizes[Math.min(3, Math.max(0, s.shadowQuality))],
    shadows: s.shadowQuality > 0,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2) * (s.renderScale / 100),
    antialias: s.antialias,
    textureQuality: s.textureQuality,
    viewDistance: s.viewDistance,
    effectsQuality: s.effectsQuality,
    ambientEffects: s.ambientEffects
  };
}
