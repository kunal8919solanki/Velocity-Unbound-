// ============================================================
//  VELOCITY UNBOUND — vehicles/vehicleSpecs.js
//  Vehicle catalogue: 14 original fictional vehicles
// ============================================================

const KMH = 1 / 3.6;

/**
 * spec fields
 *  mass (kg), length/width/height (m), wheelbase (m), track (m)
 *  wheelRadius (m), wheelWidth (m)
 *  maxTorque (Nm), maxRpm, idleRpm, gears (ratios), topSpeed (km/h)
 *  brakeForce (N), steerMax (rad), steerSpeed
 *  suspRest (m), suspStiffness (N/m), suspDamping, suspTravel (m)
 *  gripFront, gripRear (friction coeff), latStiff (lateral response)
 *  dragCoef (0.5*rho*Cd*A), rollResist
 *  audio: { base, timbre, cylinders }
 */
export const VEHICLE_SPECS = [
  {
    id: 'vortex_gt', name: 'Vortex GT', category: 'Sports', price: 0,
    desc: 'Balanced rear-drive sports coupe. Sharp turn-in, forgiving limits — the perfect starting point.',
    bodyStyle: 'coupe', color: '#e02b3c', accent: '#111418',
    mass: 1380, length: 4.42, width: 1.92, height: 1.24, wheelbase: 2.62, track: 1.62,
    wheelRadius: 0.34, wheelWidth: 0.26,
    maxTorque: 520, maxRpm: 7600, idleRpm: 900, gears: [3.6, 2.3, 1.62, 1.22, 0.98, 0.82],
    topSpeed: 268, brakeForce: 15000, steerMax: 0.56, steerSpeed: 3.4,
    suspRest: 0.34, suspStiffness: 46000, suspDamping: 4200, suspTravel: 0.16,
    gripFront: 1.28, gripRear: 1.34, latStiff: 9.5,
    dragCoef: 0.42, rollResist: 0.016, driveBias: 0.0, // 0 = RWD, 1 = FWD
    audio: { base: 62, timbre: 'sport', cylinders: 6 }
  },
  {
    id: 'velox_s', name: 'Velox S', category: 'Sports', price: 16000,
    desc: 'Lightweight front-engine coupe with a rev-happy inline six and razor-sharp steering.',
    bodyStyle: 'coupe', color: '#1f6fe0', accent: '#0d1016',
    mass: 1290, length: 4.30, width: 1.86, height: 1.22, wheelbase: 2.55, track: 1.58,
    wheelRadius: 0.33, wheelWidth: 0.25,
    maxTorque: 470, maxRpm: 8200, idleRpm: 950, gears: [3.7, 2.4, 1.7, 1.28, 1.02, 0.84],
    topSpeed: 258, brakeForce: 14200, steerMax: 0.58, steerSpeed: 3.8,
    suspRest: 0.32, suspStiffness: 44000, suspDamping: 4000, suspTravel: 0.15,
    gripFront: 1.32, gripRear: 1.30, latStiff: 10.0,
    dragCoef: 0.40, rollResist: 0.015, driveBias: 0.0,
    audio: { base: 68, timbre: 'sport', cylinders: 6 }
  },
  {
    id: 'apex_r9', name: 'Apex R9', category: 'Supercar', price: 42000,
    desc: 'Mid-engine supercar with enormous mechanical grip and a howling twin-turbo V8.',
    bodyStyle: 'super', color: '#f5c518', accent: '#0b0d12',
    mass: 1520, length: 4.58, width: 2.02, height: 1.16, wheelbase: 2.68, track: 1.70,
    wheelRadius: 0.36, wheelWidth: 0.32,
    maxTorque: 700, maxRpm: 8000, idleRpm: 950, gears: [3.5, 2.2, 1.55, 1.18, 0.94, 0.78],
    topSpeed: 322, brakeForce: 19000, steerMax: 0.52, steerSpeed: 3.6,
    suspRest: 0.30, suspStiffness: 58000, suspDamping: 5200, suspTravel: 0.13,
    gripFront: 1.44, gripRear: 1.52, latStiff: 11.0,
    dragCoef: 0.44, rollResist: 0.014, driveBias: 0.0,
    audio: { base: 74, timbre: 'super', cylinders: 8 }
  },
  {
    id: 'phantom_zr', name: 'Phantom ZR', category: 'Supercar', price: 68000,
    desc: 'Track-bred all-wheel-drive weapon. Launches hard and refuses to let go.',
    bodyStyle: 'super', color: '#8a2be2', accent: '#0a0c11',
    mass: 1610, length: 4.66, width: 2.06, height: 1.14, wheelbase: 2.70, track: 1.74,
    wheelRadius: 0.37, wheelWidth: 0.34,
    maxTorque: 780, maxRpm: 8200, idleRpm: 950, gears: [3.4, 2.15, 1.52, 1.16, 0.92, 0.76],
    topSpeed: 336, brakeForce: 20500, steerMax: 0.50, steerSpeed: 3.5,
    suspRest: 0.29, suspStiffness: 62000, suspDamping: 5600, suspTravel: 0.12,
    gripFront: 1.50, gripRear: 1.56, latStiff: 11.5,
    dragCoef: 0.45, rollResist: 0.013, driveBias: 0.45,
    audio: { base: 80, timbre: 'super', cylinders: 8 }
  },
  {
    id: 'nova_hyperion', name: 'Nova Hyperion', category: 'Hypercar', price: 180000,
    desc: 'Carbon-monocoque hypercar. 1000+ horsepower, active aero, physics-bending acceleration.',
    bodyStyle: 'hyper', color: '#00e5ff', accent: '#06080c',
    mass: 1480, length: 4.78, width: 2.10, height: 1.08, wheelbase: 2.76, track: 1.78,
    wheelRadius: 0.38, wheelWidth: 0.36,
    maxTorque: 980, maxRpm: 8800, idleRpm: 1000, gears: [3.2, 2.0, 1.45, 1.12, 0.90, 0.74, 0.64],
    topSpeed: 372, brakeForce: 23000, steerMax: 0.48, steerSpeed: 3.4,
    suspRest: 0.27, suspStiffness: 72000, suspDamping: 6400, suspTravel: 0.11,
    gripFront: 1.58, gripRear: 1.66, latStiff: 12.5,
    dragCoef: 0.46, rollResist: 0.012, driveBias: 0.5,
    audio: { base: 92, timbre: 'hyper', cylinders: 12 }
  },
  {
    id: 'aurora_e', name: 'Aurora E', category: 'Hypercar', price: 120000,
    desc: 'Electric hyper-GT. Instant torque, silent surge, four driven wheels.',
    bodyStyle: 'hyper', color: '#e8f4ff', accent: '#0a1220',
    mass: 1880, length: 4.86, width: 2.04, height: 1.20, wheelbase: 2.90, track: 1.74,
    wheelRadius: 0.37, wheelWidth: 0.33,
    maxTorque: 900, maxRpm: 12000, idleRpm: 0, gears: [1.0], // single speed
    topSpeed: 330, brakeForce: 22000, steerMax: 0.50, steerSpeed: 3.5,
    suspRest: 0.30, suspStiffness: 66000, suspDamping: 6000, suspTravel: 0.12,
    gripFront: 1.54, gripRear: 1.60, latStiff: 11.8,
    dragCoef: 0.40, rollResist: 0.014, driveBias: 0.6, electric: true,
    audio: { base: 180, timbre: 'electric', cylinders: 0 }
  },
  {
    id: 'thunderbolt_440', name: 'Thunderbolt 440', category: 'Muscle', price: 28000,
    desc: 'Big-block V8 muscle. Brutal straight-line punch, lazy steering, endless smoke.',
    bodyStyle: 'muscle', color: '#ff6a00', accent: '#0d0d0d',
    mass: 1760, length: 4.86, width: 1.98, height: 1.34, wheelbase: 2.86, track: 1.66,
    wheelRadius: 0.35, wheelWidth: 0.30,
    maxTorque: 780, maxRpm: 6200, idleRpm: 750, gears: [3.2, 2.0, 1.4, 1.0, 0.78],
    topSpeed: 262, brakeForce: 13500, steerMax: 0.54, steerSpeed: 2.6,
    suspRest: 0.36, suspStiffness: 38000, suspDamping: 3600, suspTravel: 0.18,
    gripFront: 1.14, gripRear: 1.22, latStiff: 7.6,
    dragCoef: 0.52, rollResist: 0.018, driveBias: 0.0,
    audio: { base: 46, timbre: 'muscle', cylinders: 8 }
  },
  {
    id: 'sierra_x7', name: 'Sierra X7', category: 'SUV', price: 24000,
    desc: 'Full-size luxury SUV. Heavy, planted and surprisingly quick for its size.',
    bodyStyle: 'suv', color: '#2f3b4a', accent: '#0f1216',
    mass: 2280, length: 4.98, width: 2.02, height: 1.78, wheelbase: 2.96, track: 1.72,
    wheelRadius: 0.40, wheelWidth: 0.30,
    maxTorque: 640, maxRpm: 6000, idleRpm: 800, gears: [3.4, 2.1, 1.45, 1.05, 0.82, 0.68],
    topSpeed: 232, brakeForce: 16000, steerMax: 0.52, steerSpeed: 2.7,
    suspRest: 0.44, suspStiffness: 44000, suspDamping: 4800, suspTravel: 0.22,
    gripFront: 1.16, gripRear: 1.18, latStiff: 7.4,
    dragCoef: 0.72, rollResist: 0.020, driveBias: 0.55,
    audio: { base: 44, timbre: 'suv', cylinders: 6 }
  },
  {
    id: 'titan_pickup', name: 'Titan Pickup', category: 'SUV', price: 20000,
    desc: 'Rugged crew-cab pickup. Tows anything, shrugs off rough ground.',
    bodyStyle: 'pickup', color: '#7a1f1f', accent: '#141414',
    mass: 2420, length: 5.32, width: 2.04, height: 1.86, wheelbase: 3.22, track: 1.74,
    wheelRadius: 0.42, wheelWidth: 0.32,
    maxTorque: 700, maxRpm: 5400, idleRpm: 780, gears: [3.6, 2.2, 1.5, 1.08, 0.84, 0.70],
    topSpeed: 210, brakeForce: 15500, steerMax: 0.50, steerSpeed: 2.5,
    suspRest: 0.48, suspStiffness: 42000, suspDamping: 4600, suspTravel: 0.26,
    gripFront: 1.12, gripRear: 1.14, latStiff: 7.0,
    dragCoef: 0.80, rollResist: 0.022, driveBias: 0.35,
    audio: { base: 40, timbre: 'suv', cylinders: 8 }
  },
  {
    id: 'trail_blazer', name: 'Trail Blazer', category: 'Off-Road', price: 0,
    desc: 'Lifted 4x4 with long-travel suspension. Happiest when the road runs out.',
    bodyStyle: 'offroad', color: '#3f6b2e', accent: '#12140f',
    mass: 1960, length: 4.52, width: 1.98, height: 1.92, wheelbase: 2.72, track: 1.72,
    wheelRadius: 0.46, wheelWidth: 0.34,
    maxTorque: 620, maxRpm: 5600, idleRpm: 820, gears: [3.8, 2.3, 1.55, 1.1, 0.86, 0.72],
    topSpeed: 196, brakeForce: 14800, steerMax: 0.54, steerSpeed: 2.8,
    suspRest: 0.54, suspStiffness: 40000, suspDamping: 4200, suspTravel: 0.30,
    gripFront: 1.18, gripRear: 1.22, latStiff: 7.2,
    dragCoef: 0.86, rollResist: 0.024, driveBias: 0.45,
    audio: { base: 42, timbre: 'offroad', cylinders: 6 }
  },
  {
    id: 'dune_ranger', name: 'Dune Ranger', category: 'Off-Road', price: 0,
    desc: 'Tube-frame desert buggy. Long-travel springs, huge tyres, zero weight.',
    bodyStyle: 'buggy', color: '#ff9f1a', accent: '#1a1a1a',
    mass: 1240, length: 3.94, width: 1.94, height: 1.62, wheelbase: 2.56, track: 1.76,
    wheelRadius: 0.48, wheelWidth: 0.36,
    maxTorque: 560, maxRpm: 6800, idleRpm: 900, gears: [3.4, 2.1, 1.5, 1.1, 0.86],
    topSpeed: 208, brakeForce: 13200, steerMax: 0.60, steerSpeed: 3.2,
    suspRest: 0.58, suspStiffness: 34000, suspDamping: 3600, suspTravel: 0.34,
    gripFront: 1.20, gripRear: 1.28, latStiff: 7.8,
    dragCoef: 0.74, rollResist: 0.024, driveBias: 0.0,
    audio: { base: 56, timbre: 'offroad', cylinders: 4 }
  },
  {
    id: 'rally_storm', name: 'Rally Storm', category: 'Rally', price: 32000,
    desc: 'Homologation rally special. AWD, short gears and a chassis that loves loose surfaces.',
    bodyStyle: 'rally', color: '#0f7bd6', accent: '#f2f2f2',
    mass: 1340, length: 4.16, width: 1.88, height: 1.40, wheelbase: 2.52, track: 1.64,
    wheelRadius: 0.35, wheelWidth: 0.28,
    maxTorque: 620, maxRpm: 7400, idleRpm: 950, gears: [3.6, 2.35, 1.68, 1.26, 1.0, 0.84],
    topSpeed: 236, brakeForce: 16200, steerMax: 0.62, steerSpeed: 4.0,
    suspRest: 0.38, suspStiffness: 42000, suspDamping: 4200, suspTravel: 0.24,
    gripFront: 1.34, gripRear: 1.32, latStiff: 9.8,
    dragCoef: 0.50, rollResist: 0.017, driveBias: 0.5,
    audio: { base: 60, timbre: 'rally', cylinders: 4 }
  },
  {
    id: 'rally_fury', name: 'Rally Fury', category: 'Rally', price: 45000,
    desc: 'Turbocharged gravel weapon with active centre diff. Loose-surface king.',
    bodyStyle: 'rally', color: '#d81e2c', accent: '#111111',
    mass: 1290, length: 4.22, width: 1.92, height: 1.38, wheelbase: 2.56, track: 1.68,
    wheelRadius: 0.36, wheelWidth: 0.30,
    maxTorque: 700, maxRpm: 7800, idleRpm: 980, gears: [3.5, 2.3, 1.66, 1.24, 0.99, 0.82],
    topSpeed: 248, brakeForce: 17200, steerMax: 0.64, steerSpeed: 4.2,
    suspRest: 0.39, suspStiffness: 46000, suspDamping: 4600, suspTravel: 0.26,
    gripFront: 1.40, gripRear: 1.38, latStiff: 10.4,
    dragCoef: 0.52, rollResist: 0.016, driveBias: 0.55,
    audio: { base: 66, timbre: 'rally', cylinders: 4 }
  },
  {
    id: 'classic_roadster', name: 'Classic Roadster', category: 'Classic', price: 0,
    desc: '1960s open-top roadster. Light, delicate and gloriously analogue.',
    bodyStyle: 'classic', color: '#1f6b4f', accent: '#e8e2d0',
    mass: 1020, length: 4.02, width: 1.66, height: 1.22, wheelbase: 2.36, track: 1.38,
    wheelRadius: 0.32, wheelWidth: 0.20,
    maxTorque: 300, maxRpm: 6200, idleRpm: 800, gears: [3.4, 2.1, 1.4, 1.0],
    topSpeed: 196, brakeForce: 9800, steerMax: 0.62, steerSpeed: 3.0,
    suspRest: 0.34, suspStiffness: 28000, suspDamping: 2800, suspTravel: 0.18,
    gripFront: 1.06, gripRear: 1.10, latStiff: 7.0,
    dragCoef: 0.60, rollResist: 0.020, driveBias: 0.0,
    audio: { base: 50, timbre: 'classic', cylinders: 4 }
  },
  {
    id: 'classic_coupe', name: 'Classic GT Coupe', category: 'Classic', price: 14000,
    desc: 'Grand-touring fastback from the golden era. Heavy steering, lovely noise.',
    bodyStyle: 'classic', color: '#b3242a', accent: '#d8d2c0',
    mass: 1320, length: 4.46, width: 1.76, height: 1.30, wheelbase: 2.62, track: 1.46,
    wheelRadius: 0.34, wheelWidth: 0.22,
    maxTorque: 420, maxRpm: 6000, idleRpm: 780, gears: [3.3, 2.0, 1.36, 1.0, 0.82],
    topSpeed: 218, brakeForce: 11500, steerMax: 0.58, steerSpeed: 2.8,
    suspRest: 0.35, suspStiffness: 32000, suspDamping: 3200, suspTravel: 0.19,
    gripFront: 1.10, gripRear: 1.14, latStiff: 7.4,
    dragCoef: 0.58, rollResist: 0.019, driveBias: 0.0,
    audio: { base: 48, timbre: 'classic', cylinders: 6 }
  }
];

export const VEHICLE_BY_ID = Object.fromEntries(VEHICLE_SPECS.map((v) => [v.id, v]));

export const CATEGORIES = ['Sports', 'Supercar', 'Hypercar', 'Muscle', 'SUV', 'Off-Road', 'Rally', 'Classic'];

export const CATEGORY_ICON = {
  Sports: '🏎️', Supercar: '🚀', Hypercar: '⚡', Muscle: '🔥',
  SUV: '🚙', 'Off-Road': '🏔️', Rally: '🏁', Classic: '🕰️'
};

export function getSpec(id) {
  return VEHICLE_BY_ID[id] || VEHICLE_SPECS[0];
}

/** Derived performance numbers for UI stat bars (0..100) */
export function vehicleStatBars(spec) {
  const accel = Math.min(100, (spec.maxTorque / spec.mass) * 26);
  const speed = Math.min(100, (spec.topSpeed / 372) * 100);
  const handling = Math.min(100, ((spec.gripFront + spec.gripRear) / 2 / 1.66) * 100 * 0.7 + (spec.latStiff / 12.5) * 30);
  const braking = Math.min(100, (spec.brakeForce / spec.mass / 13) * 100);
  return {
    accel: Math.round(accel),
    speed: Math.round(speed),
    handling: Math.round(Math.min(100, handling)),
    braking: Math.round(braking)
  };
}

/** Compute final drive ratio so the car reaches its stated top speed at redline */
export function computeFinalDrive(spec) {
  const topGear = spec.gears[spec.gears.length - 1];
  const vTop = spec.topSpeed * KMH;
  const wheelRadPerSec = vTop / spec.wheelRadius;
  const engineRadPerSec = wheelRadPerSec * topGear;
  const rpm = engineRadPerSec * 60 / (Math.PI * 2);
  if (rpm <= 0) return 3.5;
  return Math.max(1.6, Math.min(6.5, spec.maxRpm / rpm));
}
