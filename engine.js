// ============================================================
//  VELOCITY UNBOUND — core/engine.js
//  WebGL renderer, scene root, main loop
// ============================================================

import * as THREE from 'three';
import { getGraphicsConfig, getSettings } from './settings.js';

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.running = false;
    this.updaters = [];
    this.frame = 0;
    this.fpsSamples = [];
    this.fps = 60;
    this.autoQuality = true;
    this.lowFpsFrames = 0;

    const gfx = getGraphicsConfig();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: gfx.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false
    });
    this.renderer.setPixelRatio(Math.min(gfx.pixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = gfx.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.35, gfx.viewDistance * 2.2);
    this.camera.position.set(0, 6, 14);

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', () => setTimeout(this._onResize, 220));

    this._loop = this._loop.bind(this);
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.applyGraphics();
  }

  applyGraphics() {
    const gfx = getGraphicsConfig();
    const s = getSettings();
    const pr = Math.min(gfx.pixelRatio, 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = gfx.shadows;
    this.camera.far = gfx.viewDistance * 2.2;
    this.camera.updateProjectionMatrix();
    this.renderer.toneMappingExposure = 1.05;
    if (this.scene.fog) {
      // fog far is managed by weather; just keep sane
    }
    if (this.onGraphicsChange) this.onGraphicsChange(gfx, s);
  }

  addUpdater(fn) { this.updaters.push(fn); return () => { const i = this.updaters.indexOf(fn); if (i >= 0) this.updaters.splice(i, 1); }; }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    requestAnimationFrame(this._loop);
  }

  stop() { this.running = false; }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    let dt = this.clock.getDelta();
    if (dt > 0.1) dt = 0.1; // clamp after tab switch
    this.frame++;
    this._trackFps(dt);
    for (let i = 0; i < this.updaters.length; i++) {
      try { this.updaters[i](dt, this.frame); }
      catch (e) { console.error('[engine] updater error', e); }
    }
    this.renderer.render(this.scene, this.camera);
  }

  _trackFps(dt) {
    if (dt <= 0) return;
    this.fpsSamples.push(1 / dt);
    if (this.fpsSamples.length > 60) this.fpsSamples.shift();
    let sum = 0;
    for (const f of this.fpsSamples) sum += f;
    this.fps = sum / this.fpsSamples.length;
    // Adaptive quality: if sustained low fps, drop render scale once
    if (this.autoQuality && this.fpsSamples.length >= 60) {
      if (this.fps < 26) {
        this.lowFpsFrames++;
        if (this.lowFpsFrames > 3) {
          this.lowFpsFrames = 0;
          const s = getSettings();
          if (s.renderScale > 60) {
            s.renderScale = Math.max(60, s.renderScale - 15);
            this.applyGraphics();
            if (this.onAutoQuality) this.onAutoQuality(s.renderScale);
          }
        }
      } else {
        this.lowFpsFrames = 0;
      }
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
