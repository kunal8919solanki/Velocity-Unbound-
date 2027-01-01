// ============================================================
//  VELOCITY UNBOUND — systems/cameraRig.js
//  Chase / close / hood / cockpit / cinematic / free cameras
// ============================================================

import * as THREE from 'three';
import { clamp, lerp, damp } from '../core/utils.js';
import { getSettings } from '../core/settings.js';

export const CAMERA_MODES = ['chase', 'close', 'hood', 'cockpit', 'cinematic'];
export const CAMERA_LABELS = {
  chase: 'Chase', close: 'Close Chase', hood: 'Hood', cockpit: 'Cockpit', cinematic: 'Cinematic'
};

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase';
    this.target = new THREE.Vector3();
    this.current = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.baseFov = 62;
    this.fov = 62;
    this.shake = 0;
    this.shakeTime = 0;
    this.initialized = false;
    this.cineAngle = 0;
    this.cineTimer = 0;
    this.cineMode = 0;
    this.freeYaw = 0;
    this.freePitch = 0.3;
    this.freeDist = 12;
    this.freeTarget = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this.world = null;
    this.vehicle = null;
  }

  setMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return;
    this.mode = mode;
    this.initialized = false;
    this.cineTimer = 0;
  }

  cycle() {
    const i = CAMERA_MODES.indexOf(this.mode);
    this.setMode(CAMERA_MODES[(i + 1) % CAMERA_MODES.length]);
    return this.mode;
  }

  addShake(amount) {
    if (!getSettings().cameraShake) return;
    this.shake = Math.min(1.4, this.shake + amount);
  }

  update(dt, vehicle, world) {
    if (!vehicle) return;
    this.vehicle = vehicle;
    this.world = world;
    const s = getSettings();
    const distMul = s.cameraDistance;
    const sens = s.cameraSensitivity;
    const body = vehicle.body;
    const pos = new THREE.Vector3(body.position.x, body.position.y, body.position.z);
    const q = new THREE.Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    const speed = vehicle.speed;
    const speedNorm = clamp(speed / 70, 0, 1);

    // vehicle forward / up
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);

    let desired = new THREE.Vector3();
    let lookTarget = new THREE.Vector3();
    let fovTarget = this.baseFov;

    switch (this.mode) {
      case 'chase': {
        const back = 7.4 * distMul + speedNorm * 2.2;
        const height = 3.0 * distMul + speedNorm * 0.5;
        const flatFwd = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
        desired.copy(pos).addScaledVector(flatFwd, -back);
        desired.y = pos.y + height + Math.max(0, -fwd.y) * 2;
        lookTarget.copy(pos).addScaledVector(flatFwd, 6 * distMul).add(new THREE.Vector3(0, 1.1, 0));
        fovTarget = this.baseFov + speedNorm * 12;
        break;
      }
      case 'close': {
        const back = 4.2 * distMul + speedNorm * 1.0;
        const height = 1.9 * distMul;
        const flatFwd = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
        desired.copy(pos).addScaledVector(flatFwd, -back);
        desired.y = pos.y + height;
        lookTarget.copy(pos).addScaledVector(flatFwd, 8).add(new THREE.Vector3(0, 1.0, 0));
        fovTarget = this.baseFov + 4 + speedNorm * 10;
        break;
      }
      case 'hood': {
        desired.copy(pos).addScaledVector(fwd, 0.9).addScaledVector(up, 1.05);
        lookTarget.copy(pos).addScaledVector(fwd, 22).addScaledVector(up, 1.1);
        fovTarget = this.baseFov + 6 + speedNorm * 8;
        break;
      }
      case 'cockpit': {
        const spec = vehicle.spec;
        const off = new THREE.Vector3(-spec.width * 0.20, spec.height * 0.30, spec.length * 0.06);
        desired.copy(pos).add(off.applyQuaternion(q));
        lookTarget.copy(pos).addScaledVector(fwd, 24).addScaledVector(up, spec.height * 0.24);
        fovTarget = this.baseFov + 2 + speedNorm * 6;
        break;
      }
      case 'cinematic': {
        this.cineTimer -= dt;
        if (this.cineTimer <= 0) {
          this.cineTimer = 5 + Math.random() * 4;
          this.cineMode = (this.cineMode + 1) % 4;
          this.cineAngle = Math.random() * Math.PI * 2;
        }
        this.cineAngle += dt * 0.22;
        const r = 9 + Math.sin(this.cineTimer * 0.7) * 3;
        const h = 2.2 + Math.sin(this.cineTimer * 0.5) * 1.6;
        desired.set(
          pos.x + Math.cos(this.cineAngle) * r,
          pos.y + h,
          pos.z + Math.sin(this.cineAngle) * r
        );
        lookTarget.copy(pos).add(new THREE.Vector3(0, 0.9, 0));
        fovTarget = 54;
        break;
      }
      default:
        desired.copy(pos).add(new THREE.Vector3(0, 4, 10));
        lookTarget.copy(pos);
    }

    // ---- terrain collision avoidance ----
    if (world && this.mode !== 'hood' && this.mode !== 'cockpit') {
      const gh = world.getHeight(desired.x, desired.z);
      const minY = gh + 1.4;
      if (desired.y < minY) desired.y = minY;
      // also check a point between the car and the camera
      const mid = this._v1.copy(pos).lerp(desired, 0.55);
      const midH = world.getHeight(mid.x, mid.z) + 1.2;
      if (mid.y < midH) {
        desired.y += (midH - mid.y) * 0.8;
      }
    }

    // ---- smoothing ----
    if (!this.initialized) {
      this.current.copy(desired);
      this.lookAt.copy(lookTarget);
      this.initialized = true;
    } else {
      const posLambda = this.mode === 'hood' || this.mode === 'cockpit' ? 26 : 9.5 * sens;
      const lookLambda = this.mode === 'hood' || this.mode === 'cockpit' ? 30 : 11 * sens;
      this.current.x = damp(this.current.x, desired.x, posLambda, dt);
      this.current.y = damp(this.current.y, desired.y, posLambda * 0.9, dt);
      this.current.z = damp(this.current.z, desired.z, posLambda, dt);
      this.lookAt.x = damp(this.lookAt.x, lookTarget.x, lookLambda, dt);
      this.lookAt.y = damp(this.lookAt.y, lookTarget.y, lookLambda, dt);
      this.lookAt.z = damp(this.lookAt.z, lookTarget.z, lookLambda, dt);
    }

    // ---- shake ----
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const shakeAmt = this.shake * this.shake * 0.55;
    this.shakeTime += dt * 42;

    this.camera.position.copy(this.current);
    if (shakeAmt > 0.0005) {
      this.camera.position.x += Math.sin(this.shakeTime * 1.7) * shakeAmt;
      this.camera.position.y += Math.cos(this.shakeTime * 2.3) * shakeAmt * 0.8;
      this.camera.position.z += Math.sin(this.shakeTime * 1.1 + 1.3) * shakeAmt;
    }
    this.camera.lookAt(this.lookAt);
    if (shakeAmt > 0.0005) {
      this.camera.rotateZ(Math.sin(this.shakeTime * 0.9) * shakeAmt * 0.05);
    }

    // ---- fov ----
    this.fov = damp(this.fov, fovTarget, 4, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Free orbit camera for garage / menus */
  updateFree(dt, targetPos, opts = {}) {
    const s = getSettings();
    this.freeTarget.lerp(targetPos, 1 - Math.exp(-6 * dt));
    const dist = (opts.distance || this.freeDist) * s.cameraDistance;
    const x = this.freeTarget.x + Math.cos(this.freeYaw) * Math.cos(this.freePitch) * dist;
    const y = this.freeTarget.y + Math.sin(this.freePitch) * dist;
    const z = this.freeTarget.z + Math.sin(this.freeYaw) * Math.cos(this.freePitch) * dist;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.freeTarget);
  }

  dispose() { }
}
