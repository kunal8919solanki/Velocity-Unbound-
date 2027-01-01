// ============================================================
//  VELOCITY UNBOUND — vehicles/vehicle.js
//  Raycast-suspension vehicle physics on a cannon-es rigid body
// ============================================================

import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { clamp, lerp } from '../core/utils.js';
import { computeFinalDrive } from './vehicleSpecs.js';
import { buildCarModel, applyPaint, applyGlassTint, applyHeadlightColor, disposeCarModel } from './carModels.js';

// Surface grip multipliers (1.0 = dry asphalt)
export const SURFACE_GRIP = {
  asphalt: 1.00,
  wet: 0.78,
  dirt: 0.74,
  gravel: 0.68,
  sand: 0.58,
  snow: 0.46,
  ice: 0.22,
  grass: 0.66,
  rock: 0.88,
  concrete: 0.98,
  metal: 0.92
};

// Rolling resistance per surface
const SURFACE_ROLL = {
  asphalt: 1.0, wet: 1.05, dirt: 1.5, gravel: 1.8, sand: 2.6,
  snow: 2.0, ice: 0.7, grass: 1.7, rock: 1.4, concrete: 1.0, metal: 0.9
};

const GRAVITY = 12.0;
const FIXED_DT = 1 / 120;

export class Vehicle {
  constructor(spec, world, physicsWorld, customization = {}) {
    this.spec = spec;
    this.world = world;
    this.physicsWorld = physicsWorld;
    this.customization = customization;
    this.finalDrive = computeFinalDrive(spec);

    // ---- Physics body ----
    const body = new CANNON.Body({
      mass: spec.mass,
      material: new CANNON.Material('chassis'),
      linearDamping: 0.008,
      angularDamping: 0.30,
      allowSleep: false
    });
    const halfY = spec.height * 0.32;
    body.addShape(
      new CANNON.Box(new CANNON.Vec3(spec.width * 0.46, halfY, spec.length * 0.48)),
      new CANNON.Vec3(0, spec.height * 0.06, 0)
    );
    body.updateMassProperties();
    this.body = body;
    this.halfExtents = { x: spec.width * 0.46, y: halfY, z: spec.length * 0.48, oy: spec.height * 0.06 };

    // ---- Wheels ----
    const wb = spec.wheelbase, tr = spec.track;
    this.wheels = [
      { lx: -tr / 2, lz: -wb / 2, front: true, drive: spec.driveBias > 0.05 },
      { lx: tr / 2, lz: -wb / 2, front: true, drive: spec.driveBias > 0.05 },
      { lx: -tr / 2, lz: wb / 2, front: false, drive: spec.driveBias < 0.95 },
      { lx: tr / 2, lz: wb / 2, front: false, drive: spec.driveBias < 0.95 }
    ].map((w) => ({
      ...w,
      steerAngle: 0,
      spinAngle: 0,
      compression: 0.06,
      prevCompression: 0.06,
      contact: false,
      normalLoad: 0,
      surface: 'asphalt',
      vLong: 0,
      vLat: 0,
      slip: 0,
      skid: 0,
      worldContact: new CANNON.Vec3()
    }));

    // ---- State ----
    this.gear = 0;
    this.rpm = spec.idleRpm || 800;
    this.shiftTimer = 0;
    this.reverseMode = false;
    this.forwardSpeed = 0;
    this.speed = 0;
    this.speedKmh = 0;
    this.wheelSpin = 0;
    this.throttleOut = 0;
    this.brakeOut = 0;
    this.steerOut = 0;
    this.steerVisual = 0;
    this.airborne = false;
    this.airTime = 0;
    this.driftAmount = 0;
    this.driftScore = 0;
    this.driftCombo = 0;
    this.condition = 100;
    this.grounded = 0;
    this.engineLoad = 0;
    this.longAccel = 0;
    this.prevSpeed = 0;
    this.headlightsOn = false;
    this.surface = 'asphalt';
    this.wheelSurfaceGrip = 1;
    this.weatherGrip = 1;
    this.odometer = 0;
    this.collisionImpulse = 0;

    // ---- Visual model ----
    const built = buildCarModel(spec, customization);
    this.model = built.group;
    this.parts = built.parts;
    this.rideHeight = built.rideHeight;
    this.model.position.copy(body.position);
    this.model.quaternion.copy(body.quaternion);
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // wheels should not receive heavy shadows
    for (const w of this.parts.wheels) w.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });

    // ---- Temp vectors ----
    this._v1 = new CANNON.Vec3();
    this._v2 = new CANNON.Vec3();
    this._v3 = new CANNON.Vec3();
    this._v4 = new CANNON.Vec3();
    this._q = new CANNON.Quaternion();

    // collision callback
    this._onCollide = (e) => {
      const v = e.contact.getImpactVelocityAlongNormal();
      if (Math.abs(v) > 1.5) {
        this.collisionImpulse = Math.max(this.collisionImpulse, Math.abs(v));
        this.damage(Math.min(14, Math.abs(v) * 0.55));
        if (this.onCollision) this.onCollision(Math.abs(v));
      }
    };
    body.addEventListener('collide', this._onCollide);
  }

  addToScene(scene) { scene.add(this.model); }
  addToPhysics() { this.physicsWorld.addBody(this.body); }

  dispose(scene) {
    this.body.removeEventListener('collide', this._onCollide);
    if (this.body.world) this.body.world.removeBody(this.body);
    if (scene) scene.remove(this.model);
    disposeCarModel(this.model);
  }

  /** Place the vehicle at a position, facing a yaw angle (radians, 0 = -Z) */
  spawn(x, y, z, yaw = 0) {
    this.body.position.set(x, y, z);
    this.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    this.body.velocity.setZero();
    this.body.angularVelocity.setZero();
    this.body.force.setZero();
    this.body.torque.setZero();
    this.body.wakeUp();
    this.gear = 0;
    this.rpm = this.spec.idleRpm || 800;
    this.reverseMode = false;
    this.condition = 100;
    this.driftScore = 0;
    this.driftCombo = 0;
    this.syncVisual();
  }

  damage(amount) {
    this.condition = clamp(this.condition - amount, 0, 100);
  }

  repair() { this.condition = 100; }

  /** Apply a customization config (rebuilds the visual model) */
  setCustomization(cfg, scene) {
    this.customization = cfg;
    const parent = this.model.parent;
    const pos = this.model.position.clone();
    const quat = this.model.quaternion.clone();
    disposeCarModel(this.model);
    if (parent) parent.remove(this.model);
    const built = buildCarModel(this.spec, cfg);
    this.model = built.group;
    this.parts = built.parts;
    this.rideHeight = built.rideHeight;
    this.model.position.copy(pos);
    this.model.quaternion.copy(quat);
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (parent) parent.add(this.model);
  }

  setHeadlights(on) {
    this.headlightsOn = on;
    if (this.parts.headMat) this.parts.headMat.emissiveIntensity = on ? 2.6 : 0.55;
  }

  // ============================================================
  //  PHYSICS STEP
  // ============================================================
  step(dt, input) {
    const spec = this.spec;
    const body = this.body;
    const world = this.world;

    const throttle = clamp(input.throttle || 0, 0, 1);
    const brakeIn = clamp(input.brake || 0, 0, 1);
    const steerIn = clamp(input.steer || 0, -1, 1);
    const handbrake = !!input.handbrake;

    // ---------- Chassis basis ----------
    const q = body.quaternion;
    const upW = q.vmult(new CANNON.Vec3(0, 1, 0), this._v1);
    const fwdW = q.vmult(new CANNON.Vec3(0, 0, -1), this._v2);
    const rightW = q.vmult(new CANNON.Vec3(1, 0, 0), this._v3);

    // ---------- Steering ----------
    const speedFactor = 1 - clamp(this.speed / 62, 0, 1) * 0.62; // speed-sensitive steering
    const maxSteer = spec.steerMax * speedFactor;
    const targetSteer = steerIn * maxSteer;
    const steerRate = spec.steerSpeed * (Math.abs(steerIn) > 0.01 ? 1 : 1.9);
    this.steerOut += clamp(targetSteer - this.steerOut, -steerRate * dt, steerRate * dt);
    this.steerVisual = lerp(this.steerVisual, this.steerOut, clamp(dt * 16, 0, 1));

    // ---------- Engine / gearbox ----------
    const avgWheelSpeed = this._avgWheelSpeed();
    this.forwardSpeed = avgWheelSpeed;
    this.speed = Math.hypot(body.velocity.x, body.velocity.z);
    this.speedKmh = this.speed * 3.6;

    // reverse logic
    if (this.reverseMode) {
      if (throttle > 0.15) this.reverseMode = false;
    } else if (brakeIn > 0.15 && this.forwardSpeed < 0.9) {
      this.reverseMode = true;
    }

    const gearCount = spec.gears.length;
    if (this.shiftTimer > 0) this.shiftTimer -= dt;

    let gearRatio;
    if (this.reverseMode) {
      gearRatio = spec.gears[0] * 0.72;
    } else {
      gearRatio = spec.gears[this.gear];
    }

    // RPM from wheel speed
    const wheelRad = Math.abs(this.forwardSpeed) / spec.wheelRadius;
    let rpmTarget = wheelRad * gearRatio * this.finalDrive * 60 / (Math.PI * 2);
    if (spec.electric) {
      rpmTarget = clamp(rpmTarget, 0, spec.maxRpm);
    }
    const idle = spec.idleRpm || 0;
    rpmTarget = clamp(rpmTarget, idle, spec.maxRpm);

    // shift logic
    if (!spec.electric && this.shiftTimer <= 0 && !this.reverseMode) {
      if (rpmTarget > spec.maxRpm * 0.94 && this.gear < gearCount - 1) {
        this.gear++; this.shiftTimer = 0.22;
        if (this.onShift) this.onShift(this.gear);
      } else if (this.gear > 0 && rpmTarget < spec.maxRpm * 0.42) {
        this.gear--; this.shiftTimer = 0.16;
        if (this.onShift) this.onShift(this.gear);
      }
    }
    // recompute with new gear
    gearRatio = this.reverseMode ? spec.gears[0] * 0.72 : spec.gears[this.gear];
    rpmTarget = clamp(wheelRad * gearRatio * this.finalDrive * 60 / (Math.PI * 2), idle, spec.maxRpm);
    // free-rev when stationary and on throttle
    if (this.speed < 1.2 && throttle > 0.05) {
      rpmTarget = lerp(rpmTarget, idle + (spec.maxRpm - idle) * 0.42 * throttle, 0.85);
    }
    this.rpm = lerp(this.rpm, rpmTarget, clamp(dt * 9, 0, 1));

    // torque curve
    let torqueFactor;
    if (spec.electric) {
      torqueFactor = 1.0;
    } else {
      const t = clamp(this.rpm / spec.maxRpm, 0, 1);
      torqueFactor = 0.60 + 0.40 * Math.sin(Math.PI * Math.min(1, t * 1.06));
    }
    if (this.shiftTimer > 0) torqueFactor *= 0.25; // cut torque during shift

    const eff = 0.92;
    let driveForce = spec.maxTorque * torqueFactor * gearRatio * this.finalDrive * eff / spec.wheelRadius;
    // limit by top speed
    const vTop = spec.topSpeed / 3.6;
    if (this.speed > vTop) driveForce *= Math.max(0, 1 - (this.speed - vTop) / 12);

    let throttleApplied = 0;
    let brakeApplied = 0;
    if (this.reverseMode) {
      throttleApplied = -brakeIn;
      brakeApplied = throttle * 0.9;
    } else {
      throttleApplied = throttle;
      brakeApplied = brakeIn;
    }
    this.throttleOut = throttleApplied;
    this.brakeOut = brakeApplied;

    // ---------- Per-wheel forces ----------
    let groundedCount = 0;
    let totalLoad = 0;
    let skidSum = 0;
    let slipSum = 0;

    const suspRest = spec.suspRest;
    const radius = spec.wheelRadius;
    const rayLen = suspRest + radius;
    const travel = spec.suspTravel;

    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.prevCompression = w.compression;

      // anchor in world space
      const anchor = q.vmult(new CANNON.Vec3(w.lx, 0, w.lz), this._v1);
      const ax = body.position.x + anchor.x;
      const ay = body.position.y + anchor.y;
      const az = body.position.z + anchor.z;

      const gh = world.getHeight(ax, az);
      const dist = ay - gh;

      if (dist < rayLen && dist > -2.5) {
        // ---- contact ----
        const compression = clamp(rayLen - dist, 0, travel * 1.6);
        w.compression = compression;
        w.contact = true;
        groundedCount++;

        const nrm = world.getNormal(ax, az, this._v4);
        // suspension force
        const compVel = (compression - w.prevCompression) / dt;
        let springF = spec.suspStiffness * compression - spec.suspDamping * compVel;
        springF = Math.max(0, springF);
        // clamp to avoid explosions
        springF = Math.min(springF, spec.mass * 90);

        w.normalLoad = springF;
        totalLoad += springF;

        // surface
        const surf = world.getSurface(ax, az);
        w.surface = surf;
        const surfGrip = (SURFACE_GRIP[surf] !== undefined ? SURFACE_GRIP[surf] : 1.0) * this.weatherGrip;
        const surfRoll = SURFACE_ROLL[surf] !== undefined ? SURFACE_ROLL[surf] : 1.0;

        // apply suspension along terrain normal at the anchor
        const fSusp = new CANNON.Vec3(nrm.x * springF, nrm.y * springF, nrm.z * springF);
        body.applyForce(fSusp, anchor);

        // ---- wheel frame in the contact plane ----
        const steer = w.front ? this.steerOut : 0;
        w.steerAngle = steer;
        const cs = Math.cos(steer), sn = Math.sin(steer);
        // rotate fwdW around upW by steer
        const upCrossFwd = upW.cross(fwdW);
        const wFwd = new CANNON.Vec3(
          fwdW.x * cs + upCrossFwd.x * sn,
          fwdW.y * cs + upCrossFwd.y * sn,
          fwdW.z * cs + upCrossFwd.z * sn
        );
        // project onto contact plane
        const dotN = wFwd.dot(nrm);
        wFwd.x -= nrm.x * dotN; wFwd.y -= nrm.y * dotN; wFwd.z -= nrm.z * dotN;
        const fl = Math.hypot(wFwd.x, wFwd.y, wFwd.z) || 1;
        wFwd.x /= fl; wFwd.y /= fl; wFwd.z /= fl;
        const wRight = wFwd.cross(nrm);

        // contact point relative to body centre
        const r = new CANNON.Vec3(anchor.x, ay - gh - radius + anchor.y - anchor.y, anchor.z);
        // contact point is at ground level under the anchor
        const contactRel = new CANNON.Vec3(anchor.x, gh - body.position.y, anchor.z);

        // velocity at contact
        const cv = body.velocity.vadd(body.angularVelocity.cross(contactRel));

        const vLong = cv.dot(wFwd);
        const vLat = cv.dot(wRight);
        w.vLong = vLong;
        w.vLat = vLat;

        // ---- lateral force ----
        const mu = (w.front ? spec.gripFront : spec.gripRear) * surfGrip;
        let gripMul = 1;
        if (handbrake && !w.front) gripMul *= 0.42;
        const maxF = mu * springF * gripMul;

        const slipAngle = Math.atan2(vLat, Math.abs(vLong) + 0.55);
        let Fy = -clamp(slipAngle * spec.latStiff, -1, 1) * maxF;
        // extra low-speed lateral damping to stop jitter
        if (Math.abs(vLong) < 1.2) Fy += -vLat * spec.mass * 0.9;

        // ---- longitudinal force ----
        let Fx = 0;
        const driveShare = w.drive ? driveForce * throttleApplied : 0;
        Fx += driveShare;

        if (brakeApplied > 0.001) {
          const bf = spec.brakeForce * brakeApplied * 0.25 * (w.front ? 1.15 : 0.85);
          const stop = Math.min(bf, Math.abs(vLong) * spec.mass * 6);
          Fx -= Math.sign(vLong || 1) * stop;
        }
        if (handbrake && !w.front) {
          const hb = spec.brakeForce * 0.55;
          const stop = Math.min(hb, Math.abs(vLong) * spec.mass * 6);
          Fx -= Math.sign(vLong || 1) * stop;
        }
        // rolling resistance
        Fx -= Math.sign(vLong || 1) * spec.rollResist * surfRoll * springF;

        // friction circle
        const mag = Math.hypot(Fx, Fy);
        if (mag > maxF && mag > 1e-4) {
          const s = maxF / mag;
          Fx *= s; Fy *= s;
        }

        // apply combined tire force
        const fTire = new CANNON.Vec3(
          wFwd.x * Fx + wRight.x * Fy,
          wFwd.y * Fx + wRight.y * Fy,
          wFwd.z * Fx + wRight.z * Fy
        );
        body.applyForce(fTire, contactRel);

        // skid metric for audio / particles
        const latSlip = Math.abs(vLat);
        w.skid = clamp((latSlip - 2.2) / 9, 0, 1) + clamp((Math.abs(vLong) - Math.abs(avgWheelSpeed) - 3) / 12, 0, 1);
        w.slip = slipAngle;
        skidSum += w.skid;
        slipSum += Math.abs(slipAngle);

        // wheel spin visual
        const spin = handbrake && !w.front ? 0 : vLong / radius;
        w.spinAngle += spin * dt;
        w._spinVel = spin;
      } else {
        // ---- airborne ----
        w.contact = false;
        w.normalLoad = 0;
        w.compression = lerp(w.compression, 0, clamp(dt * 8, 0, 1));
        w.skid = 0;
        w.vLong = this.forwardSpeed;
        w.vLat = 0;
        // free wheel spin decays
        w._spinVel = (w._spinVel || 0) * (1 - clamp(dt * 1.2, 0, 1));
        w.spinAngle += w._spinVel * dt;
      }
    }

    // ---------- Anti-roll bars ----------
    const arFront = (this.wheels[0].compression - this.wheels[1].compression);
    const arRear = (this.wheels[2].compression - this.wheels[3].compression);
    const arK = spec.suspStiffness * 0.55;
    body.applyForce(new CANNON.Vec3(0, -arFront * arK, 0), q.vmult(new CANNON.Vec3(-spec.track / 2, 0, -spec.wheelbase / 2), this._v1));
    body.applyForce(new CANNON.Vec3(0, arFront * arK, 0), q.vmult(new CANNON.Vec3(spec.track / 2, 0, -spec.wheelbase / 2), this._v1));
    body.applyForce(new CANNON.Vec3(0, -arRear * arK, 0), q.vmult(new CANNON.Vec3(-spec.track / 2, 0, spec.wheelbase / 2), this._v1));
    body.applyForce(new CANNON.Vec3(0, arRear * arK, 0), q.vmult(new CANNON.Vec3(spec.track / 2, 0, spec.wheelbase / 2), this._v1));

    // ---------- Aerodynamics ----------
    const v2 = body.velocity.lengthSquared();
    if (v2 > 0.5) {
      const dragMag = spec.dragCoef * v2;
      const vn = body.velocity.clone();
      vn.normalize();
      body.applyForce(new CANNON.Vec3(-vn.x * dragMag, -vn.y * dragMag, -vn.z * dragMag), new CANNON.Vec3(0, 0, 0));
      // downforce
      const down = spec.dragCoef * 0.85 * v2;
      body.applyForce(new CANNON.Vec3(0, -down, 0), new CANNON.Vec3(0, spec.height * 0.2, 0));
    }

    // ---------- Grounded / airborne state ----------
    this.grounded = groundedCount;
    const wasAir = this.airborne;
    this.airborne = groundedCount === 0;
    if (this.airborne) this.airTime += dt;
    else {
      if (wasAir && this.airTime > 0.35) {
        if (this.onLand) this.onLand(this.airTime);
      }
      this.airTime = 0;
    }

    // ---------- Drift detection ----------
    const avgSlip = slipSum / Math.max(1, groundedCount);
    this.driftAmount = clamp((avgSlip - 0.12) / 0.5, 0, 1) * clamp(this.speed / 12, 0, 1);
    if (this.driftAmount > 0.35 && this.speed > 9 && groundedCount >= 2) {
      this.driftScore += this.driftAmount * this.speed * dt * 12;
      this.driftCombo = Math.min(5, this.driftCombo + dt * 0.6);
    } else if (this.driftAmount < 0.12) {
      this.driftCombo = Math.max(0, this.driftCombo - dt * 1.4);
    }

    // ---------- Stats ----------
    this.longAccel = (this.speed - this.prevSpeed) / dt;
    this.prevSpeed = this.speed;
    this.odometer += this.speed * dt;
    this.engineLoad = clamp(Math.abs(throttleApplied), 0, 1);
    this.wheelSpin = skidSum / 4;
    this.surface = this.wheels[0].surface;

    // ---------- Terrain penetration safety ----------
    this._resolveTerrainPenetration();
  }

  _avgWheelSpeed() {
    const body = this.body;
    const q = body.quaternion;
    const fwdW = q.vmult(new CANNON.Vec3(0, 0, -1), new CANNON.Vec3());
    let sum = 0, n = 0;
    for (const w of this.wheels) {
      if (!w.contact) continue;
      sum += w.vLong;
      n++;
    }
    if (n > 0) return sum / n;
    // airborne: project body velocity on forward axis
    return body.velocity.dot(fwdW);
  }

  _resolveTerrainPenetration() {
    const body = this.body;
    const h = this.halfExtents;
    const q = body.quaternion;
    let maxPen = 0;
    const corners = [
      [-h.x, -h.y, -h.z], [h.x, -h.y, -h.z], [-h.x, -h.y, h.z], [h.x, -h.y, h.z],
      [-h.x, h.y, -h.z], [h.x, h.y, -h.z], [-h.x, h.y, h.z], [h.x, h.y, h.z]
    ];
    for (const c of corners) {
      const p = q.vmult(new CANNON.Vec3(c[0], c[1] + h.oy, c[2]), new CANNON.Vec3());
      const wx = body.position.x + p.x, wy = body.position.y + p.y, wz = body.position.z + p.z;
      const gh = this.world.getHeight(wx, wz);
      const pen = gh - wy;
      if (pen > maxPen) maxPen = pen;
    }
    if (maxPen > 0.001) {
      body.position.y += maxPen * 0.85;
      if (body.velocity.y < 0) body.velocity.y *= 0.15;
      body.velocity.x *= 0.92;
      body.velocity.z *= 0.92;
      body.angularVelocity.scale(0.86, body.angularVelocity);
    }
  }

  /** Visual sync after physics */
  syncVisual() {
    const body = this.body;
    this.model.position.set(body.position.x, body.position.y, body.position.z);
    this.model.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);

    const spec = this.spec;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const mesh = this.parts.wheels[i];
      if (!mesh) continue;
      const comp = clamp(w.compression, 0, spec.suspTravel * 1.4);
      mesh.position.y = spec.wheelRadius + (comp - 0.06);
      // steer around Y, then spin around the (steered) local X axle
      mesh.rotation.set(0, w.front ? this.steerVisual : 0, 0);
      mesh.rotateX(w.spinAngle);
    }
  }

  get position() { return this.model.position; }
  get speedMps() { return this.speed; }
  get speedKmh() { return this.speedKmh; }
  get speedMph() { return this.speedKmh * 0.621371; }
  get gearLabel() {
    if (this.reverseMode) return 'R';
    if (this.speed < 0.4 && this.throttleOut < 0.05) return 'N';
    return String(this.gear + 1);
  }
  get rpmNormalized() { return clamp(this.rpm / this.spec.maxRpm, 0, 1); }
}

export { GRAVITY, FIXED_DT };
