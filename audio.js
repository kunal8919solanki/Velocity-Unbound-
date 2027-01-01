// ============================================================
//  VELOCITY UNBOUND — systems/audio.js
//  Fully procedural WebAudio engine, tyres, ambience and UI
// ============================================================

import { clamp } from '../core/utils.js';
import { getSettings } from '../core/settings.js';

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.nodes = {};
    this.engineOn = false;
    this.currentTimbre = 'sport';
    this._musicPlaying = false;
    this._musicStep = 0;
    this._musicNext = 0;
    this._ambienceType = null;
    this._noiseBuffer = null;
  }

  async init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(this.ctx.destination);

    this.busEngine = this.ctx.createGain(); this.busEngine.gain.value = 0.8;
    this.busEnv = this.ctx.createGain(); this.busEnv.gain.value = 0.7;
    this.busUI = this.ctx.createGain(); this.busUI.gain.value = 0.7;
    this.busMusic = this.ctx.createGain(); this.busMusic.gain.value = 0.35;
    for (const b of [this.busEngine, this.busEnv, this.busUI, this.busMusic]) b.connect(this.master);

    this._noiseBuffer = this._makeNoise(2.0);
    this.applyVolumes();
    this.ready = true;
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch (e) { /* ignore */ }
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _makeNoise(seconds) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    return buf;
  }

  applyVolumes() {
    if (!this.ready) return;
    const s = getSettings();
    this.master.gain.value = clamp(s.masterVolume, 0, 1);
    this.busEngine.gain.value = clamp(s.engineVolume, 0, 1);
    this.busEnv.gain.value = clamp(s.environmentVolume, 0, 1);
    this.busUI.gain.value = clamp(s.uiVolume, 0, 1);
    this.busMusic.gain.value = clamp(s.musicVolume, 0, 1);
  }

  // ============================================================
  //  ENGINE
  // ============================================================
  startEngine(timbre = 'sport') {
    if (!this.ready) return;
    if (this.engineOn) this.stopEngine();
    this.currentTimbre = timbre;
    const ctx = this.ctx;

    const out = ctx.createGain();
    out.gain.value = 0.0001;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    lp.Q.value = 0.7;
    out.connect(lp);
    lp.connect(this.busEngine);

    const baseFreq = 60;
    const oscs = [];
    const harmonics = timbre === 'electric' ? [1, 2, 3] : [1, 2, 3, 4.02, 6.01];
    const gains = timbre === 'electric' ? [0.5, 0.28, 0.14] : [0.55, 0.32, 0.18, 0.10, 0.06];
    for (let i = 0; i < harmonics.length; i++) {
      const o = ctx.createOscillator();
      o.type = timbre === 'electric' ? 'sine' : i === 0 ? 'sawtooth' : 'square';
      o.frequency.value = baseFreq * harmonics[i];
      const g = ctx.createGain();
      g.gain.value = gains[i];
      o.connect(g); g.connect(out);
      o.start();
      oscs.push({ osc: o, gain: g, ratio: harmonics[i] });
    }

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = baseFreq * 0.5;
    const subG = ctx.createGain();
    subG.gain.value = timbre === 'muscle' ? 0.5 : 0.28;
    sub.connect(subG); subG.connect(out);
    sub.start();
    oscs.push({ osc: sub, gain: subG, ratio: 0.5 });

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;
    noise.loop = true;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 420;
    nFilter.Q.value = 1.1;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.13;
    noise.connect(nFilter); nFilter.connect(nGain); nGain.connect(out);
    noise.start();

    this.nodes.engine = { out, oscs, noise, nFilter, nGain, lp, sub, subG };
    this.engineOn = true;
    out.gain.setTargetAtTime(0.4, ctx.currentTime, 0.3);
  }

  stopEngine() {
    if (!this.engineOn || !this.nodes.engine) return;
    const e = this.nodes.engine;
    const t = this.ctx.currentTime;
    try {
      e.out.gain.setTargetAtTime(0.0001, t, 0.12);
      setTimeout(() => {
        e.oscs.forEach((o) => { try { o.osc.stop(); } catch (err) { /* ignore */ } });
        try { e.noise.stop(); } catch (err) { /* ignore */ }
      }, 420);
    } catch (err) { /* ignore */ }
    this.nodes.engine = null;
    this.engineOn = false;
  }

  updateEngine(rpmNorm, throttle, speed) {
    if (!this.engineOn || !this.nodes.engine) return;
    const e = this.nodes.engine;
    const t = this.ctx.currentTime;
    const base = 32 + rpmNorm * 168;
    const load = clamp(throttle, 0, 1);
    for (const o of e.oscs) {
      o.osc.frequency.setTargetAtTime(base * o.ratio * (1 + load * 0.06), t, 0.035);
    }
    e.nFilter.frequency.setTargetAtTime(300 + rpmNorm * 1800 + load * 900, t, 0.05);
    e.nGain.gain.setTargetAtTime(0.07 + load * 0.16 + rpmNorm * 0.05, t, 0.06);
    e.lp.frequency.setTargetAtTime(900 + rpmNorm * 3600 + load * 1400, t, 0.06);
    e.out.gain.setTargetAtTime(0.24 + load * 0.4, t, 0.08);
  }

  // ============================================================
  //  TYRES
  // ============================================================
  updateSkid(amount, speed) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (!this.nodes.skid) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(this.busEnv);
      src.start();
      this.nodes.skid = { src, bp, g };
    }
    const s = this.nodes.skid;
    const target = clamp(amount, 0, 1) * clamp(speed / 20, 0, 1) * 0.4;
    s.g.gain.setTargetAtTime(target, t, 0.05);
    s.bp.frequency.setTargetAtTime(1100 + clamp(amount, 0, 1) * 1400, t, 0.08);
  }

  // ============================================================
  //  ONE-SHOTS
  // ============================================================
  _blip(freq, dur, type = 'sine', vol = 0.18, bus = null, sweepTo = null) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(bus || this.busUI);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  _noiseBurst(dur, freq, q, vol, bus = null, sweepTo = null) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, ctx.currentTime);
    if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(bp); bp.connect(g); g.connect(bus || this.busEnv);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);
  }

  uiClick() { this._blip(720, 0.06, 'sine', 0.13); this._blip(1080, 0.05, 'triangle', 0.06); }
  uiHover() { this._blip(520, 0.04, 'sine', 0.045); }
  uiBack() { this._blip(420, 0.09, 'sine', 0.12, null, 260); }
  uiConfirm() { this._blip(560, 0.09, 'triangle', 0.14); setTimeout(() => this._blip(880, 0.14, 'triangle', 0.12), 70); }
  uiError() { this._blip(180, 0.16, 'square', 0.10, null, 120); }

  gearShift() {
    this._noiseBurst(0.09, 900, 3.0, 0.10, this.busEngine);
    this._blip(140, 0.07, 'square', 0.06, this.busEngine);
  }

  collision(force) {
    const v = clamp(force / 22, 0.12, 1);
    this._noiseBurst(0.22 + v * 0.2, 260, 0.9, 0.32 * v, this.busEnv, 90);
    this._blip(70, 0.22, 'sine', 0.24 * v, this.busEnv, 40);
  }

  checkpoint() {
    this._blip(880, 0.10, 'sine', 0.16);
    setTimeout(() => this._blip(1320, 0.16, 'sine', 0.13), 90);
  }

  missionComplete() {
    [523, 659, 784, 1046].forEach((n, i) => setTimeout(() => this._blip(n, 0.30, 'triangle', 0.15), i * 110));
  }

  missionFail() {
    [392, 330, 262].forEach((n, i) => setTimeout(() => this._blip(n, 0.32, 'sawtooth', 0.10), i * 140));
  }

  thunder() {
    const d = 1.6 + Math.random() * 1.4;
    this._noiseBurst(d, 120, 0.6, 0.42, this.busEnv, 42);
    setTimeout(() => this._noiseBurst(d * 0.7, 90, 0.5, 0.28, this.busEnv, 34), 180);
  }

  // ============================================================
  //  AMBIENCE
  // ============================================================
  setAmbience(type) {
    if (!this.ready) return;
    if (this._ambienceType === type) return;
    this._ambienceType = type;
    const ctx = this.ctx;
    if (this.nodes.amb) {
      const a = this.nodes.amb;
      a.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      setTimeout(() => { try { a.src.stop(); } catch (e) { /* ignore */ } }, 1200);
      this.nodes.amb = null;
    }
    if (!type || type === 'none') return;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    g.gain.value = 0;
    let target = 0.10;
    if (type === 'rain') { f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.6; target = 0.16; }
    else if (type === 'storm') { f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 0.5; target = 0.24; }
    else if (type === 'snow') { f.type = 'lowpass'; f.frequency.value = 900; target = 0.13; }
    else if (type === 'wind') { f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.9; target = 0.10; }
    else if (type === 'desert') { f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = 0.7; target = 0.14; }
    else { f.type = 'lowpass'; f.frequency.value = 1400; target = 0.07; }
    src.connect(f); f.connect(g); g.connect(this.busEnv);
    src.start();
    g.gain.setTargetAtTime(target, ctx.currentTime, 0.8);
    this.nodes.amb = { src, f, g };
  }

  // ============================================================
  //  PROCEDURAL MUSIC
  // ============================================================
  startMusic() {
    if (!this.ready || this._musicPlaying) return;
    this._musicPlaying = true;
    this._musicStep = 0;
    this._musicNext = this.ctx.currentTime + 0.1;
  }

  stopMusic() { this._musicPlaying = false; }

  updateMusic() {
    if (!this._musicPlaying || !this.ready) return;
    const ctx = this.ctx;
    const bpm = 96;
    const stepDur = 60 / bpm / 2;
    if (this._musicNext < ctx.currentTime - 0.5) this._musicNext = ctx.currentTime + 0.05;
    let guard = 0;
    while (this._musicNext < ctx.currentTime + 0.25 && guard < 16) {
      guard++;
      this._scheduleMusicStep(this._musicStep, this._musicNext, stepDur);
      this._musicStep = (this._musicStep + 1) % 32;
      this._musicNext += stepDur;
    }
  }

  _scheduleMusicStep(step, when, dur) {
    const ctx = this.ctx;
    const scale = [0, 3, 5, 7, 10, 12, 15];
    const root = 55;
    const chordRoots = [0, 0, 5, 3];
    const chord = chordRoots[Math.floor(step / 8) % 4];

    if (step % 4 === 0) {
      const f = root * Math.pow(2, scale[chord % scale.length] / 12);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.16, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 3.2);
      o.connect(g); g.connect(this.busMusic);
      o.start(when); o.stop(when + dur * 3.4);
    }
    if (step % 2 === 0) {
      const idx = Math.floor(step / 2 + chord) % scale.length;
      const f = root * 4 * Math.pow(2, scale[idx] / 12);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.045, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.6);
      o.connect(g); g.connect(this.busMusic);
      o.start(when); o.stop(when + dur * 1.8);
    }
    if (step % 8 === 0) {
      const f = root * 2 * Math.pow(2, scale[chord % scale.length] / 12);
      for (const mult of [1, 1.5, 2]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(0.03 / mult, when + 0.4);
        g.gain.linearRampToValueAtTime(0.0001, when + dur * 7);
        o.connect(g); g.connect(this.busMusic);
        o.start(when); o.stop(when + dur * 7.2);
      }
    }
  }

  suspendAll() {
    this.stopEngine();
    this.setAmbience(null);
    if (this.nodes.skid) {
      try { this.nodes.skid.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); } catch (e) { /* ignore */ }
    }
  }
}

export const audio = new AudioSystem();
