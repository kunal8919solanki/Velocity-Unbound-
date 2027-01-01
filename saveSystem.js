// ============================================================
//  VELOCITY UNBOUND — core/saveSystem.js
//  Persistent local save (localStorage) with corruption safety
// ============================================================

const KEY = 'velocity_unbound_save_v1';
const BACKUP_KEY = 'velocity_unbound_save_v1_bak';

export const DEFAULT_SAVE = () => ({
  version: 1,
  credits: 5000,
  selectedVehicle: 'vortex_gt',
  selectedWorld: 'alpine',
  unlockedVehicles: ['vortex_gt', 'dune_ranger', 'trail_blazer', 'classic_roadster'],
  customization: {},           // per-vehicle config
  careerProgress: {},          // missionId -> { done, best, stars }
  challengesCompleted: {},     // challengeId -> { best, stars }
  discovered: {},              // worldId -> [poiId,...]
  settings: null,              // filled by settings module
  stats: { distance: 0, topSpeed: 0, drifts: 0, playTime: 0, collisions: 0 },
  lastPlayed: Date.now()
});

let cache = null;

function safeParse(str) {
  try {
    const o = JSON.parse(str);
    if (!o || typeof o !== 'object') return null;
    return o;
  } catch (e) { return null; }
}

function mergeDefaults(obj) {
  const d = DEFAULT_SAVE();
  const out = { ...d, ...obj };
  out.stats = { ...d.stats, ...(obj.stats || {}) };
  out.careerProgress = obj.careerProgress || {};
  out.challengesCompleted = obj.challengesCompleted || {};
  out.customization = obj.customization || {};
  out.discovered = obj.discovered || {};
  if (!Array.isArray(out.unlockedVehicles) || !out.unlockedVehicles.length) out.unlockedVehicles = d.unlockedVehicles;
  if (typeof out.credits !== 'number' || !isFinite(out.credits)) out.credits = d.credits;
  return out;
}

export function loadSave() {
  if (cache) return cache;
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  let parsed = raw ? safeParse(raw) : null;
  if (!parsed) {
    // try backup
    try { raw = localStorage.getItem(BACKUP_KEY); } catch (e) { raw = null; }
    parsed = raw ? safeParse(raw) : null;
  }
  cache = mergeDefaults(parsed || {});
  return cache;
}

export function writeSave() {
  if (!cache) return;
  cache.lastPlayed = Date.now();
  try {
    const str = JSON.stringify(cache);
    localStorage.setItem(KEY, str);
    localStorage.setItem(BACKUP_KEY, str);
  } catch (e) {
    console.warn('[save] write failed', e);
  }
}

export function getSave() {
  return loadSave();
}

export function updateSave(mutator) {
  const s = loadSave();
  mutator(s);
  writeSave();
  return s;
}

export function resetProgress() {
  const settings = cache ? cache.settings : null;
  cache = DEFAULT_SAVE();
  if (settings) cache.settings = settings;
  writeSave();
  return cache;
}

export function addCredits(amount) {
  return updateSave((s) => { s.credits = Math.max(0, (s.credits || 0) + amount); });
}

export function spendCredits(amount) {
  const s = loadSave();
  if ((s.credits || 0) < amount) return false;
  s.credits -= amount;
  writeSave();
  return true;
}

export function unlockVehicle(id) {
  return updateSave((s) => {
    if (!s.unlockedVehicles.includes(id)) s.unlockedVehicles.push(id);
  });
}

export function isUnlocked(id) {
  return loadSave().unlockedVehicles.includes(id);
}

export function getCustomization(vehicleId) {
  const s = loadSave();
  return s.customization[vehicleId] || null;
}

export function setCustomization(vehicleId, cfg) {
  return updateSave((s) => { s.customization[vehicleId] = cfg; });
}

export function markDiscovered(worldId, poiId) {
  const s = loadSave();
  const list = s.discovered[worldId] || (s.discovered[worldId] = []);
  if (!list.includes(poiId)) {
    list.push(poiId);
    writeSave();
    return true;
  }
  return false;
}

export function isDiscovered(worldId, poiId) {
  const list = loadSave().discovered[worldId];
  return !!list && list.includes(poiId);
}

export function recordStat(key, value, mode = 'max') {
  return updateSave((s) => {
    if (mode === 'max') s.stats[key] = Math.max(s.stats[key] || 0, value);
    else s.stats[key] = (s.stats[key] || 0) + value;
  });
}
