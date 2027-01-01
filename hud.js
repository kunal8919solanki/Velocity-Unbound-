// ============================================================
//  VELOCITY UNBOUND — ui/hud.js
//  Driving HUD: speedo, minimap, gauges, touch controls
// ============================================================

import { h, UI, clear } from './ui.js';
import { setTouch, InputState } from '../core/input.js';
import { getSettings, setSetting } from '../core/settings.js';
import { audio } from '../systems/audio.js';
import { WEATHER_TYPES } from '../systems/weather.js';
import { timeOfDayLabel, formatHour } from '../systems/dayNight.js';
import { clamp } from '../core/utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = h('div', { class: 'screen', id: 'screen-hud' });
    this.built = false;
    this.lastSpeed = -1;
    this.lastGear = '';
    this._build();
    UI.add('hud', this.el);
  }

  _build() {
    const el = this.el;

    // ---------- Top left: world / weather / time ----------
    this.chipWorld = h('div', { class: 'hud-chip' });
    this.chipWorld.appendChild(h('span', { class: 'ico', text: '🗺️' }));
    this.chipWorldVal = h('span', { class: 'val', text: '—' });
    this.chipWorld.appendChild(this.chipWorldVal);

    this.chipWx = h('div', { class: 'hud-chip' });
    this.chipWxIcon = h('span', { class: 'ico', text: '☀️' });
    this.chipWx.appendChild(this.chipWxIcon);
    this.chipWxVal = h('span', { class: 'val', text: 'Clear' });
    this.chipWx.appendChild(this.chipWxVal);

    this.chipTime = h('div', { class: 'hud-chip' });
    this.chipTime.appendChild(h('span', { class: 'ico', text: '🕒' }));
    this.chipTimeVal = h('span', { class: 'val', text: '09:00' });
    this.chipTime.appendChild(this.chipTimeVal);

    const topLeft = h('div', { class: 'hud-topleft' }, [this.chipWorld, this.chipWx, this.chipTime]);
    el.appendChild(topLeft);

    // ---------- Top center: objective ----------
    this.objWrap = h('div', { class: 'hud-objective' });
    this.objCard = h('div', { class: 'obj-card' });
    this.objTitle = h('div', { class: 'ot', text: 'FREE ROAM' });
    this.objDesc = h('div', { class: 'od', text: 'Explore the world' });
    this.objMeta = h('div', { class: 'om' });
    this.objCard.appendChild(this.objTitle);
    this.objCard.appendChild(this.objDesc);
    this.objCard.appendChild(this.objMeta);
    this.objTimer = h('div', { class: 'obj-timer' });
    this.objWrap.appendChild(this.objCard);
    this.objWrap.appendChild(this.objTimer);
    el.appendChild(this.objWrap);

    // ---------- Top right: minimap ----------
    this.minimap = h('canvas', { id: 'minimap', width: 304, height: 304 });
    this.minimap.addEventListener('click', () => { audio.uiClick(); this.game.openMap(); });
    const miniMeta = h('div', { class: 'hud-mini-meta' });
    this.mmBtn = h('button', { class: 'tc-mini hud-tap', text: '🗺️', style: 'width:40px;height:40px;border-radius:10px;background:rgba(10,16,24,0.7);border:1px solid rgba(120,190,255,0.3);color:#cfe9ff;font-size:15px;cursor:pointer;' });
    this.mmBtn.addEventListener('click', () => { audio.uiClick(); this.game.openMap(); });
    miniMeta.appendChild(this.mmBtn);
    const topRight = h('div', { class: 'hud-topright' }, [this.minimap, miniMeta]);
    el.appendChild(topRight);

    // ---------- Bottom right: speedo ----------
    const speedo = h('div', { class: 'speedo' });
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    const defs = document.createElementNS(SVG_NS, 'defs');
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    grad.setAttribute('id', 'spGrad');
    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '1'); grad.setAttribute('y2', '1');
    const s1 = document.createElementNS(SVG_NS, 'stop');
    s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#23d3ff');
    const s2 = document.createElementNS(SVG_NS, 'stop');
    s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#ff7a1a');
    grad.appendChild(s1); grad.appendChild(s2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    // arc geometry: 270° sweep starting bottom-left
    this.arcLen = 2 * Math.PI * 40 * 0.75;
    const mkCircle = (cls, dash) => {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '40');
      c.setAttribute('class', cls);
      c.setAttribute('transform', 'rotate(135 50 50)');
      if (dash !== undefined) {
        c.setAttribute('stroke-dasharray', `${this.arcLen} ${2 * Math.PI * 40}`);
        c.setAttribute('stroke-dashoffset', dash);
      }
      return c;
    };
    this.spBg = mkCircle('sp-bg');
    this.spFg = mkCircle('sp-fg', this.arcLen);
    this.spRpmBg = mkCircle('sp-rpm');
    this.spRpmFg = mkCircle('sp-rpm-fg', this.arcLen);
    this.spRpmBg.setAttribute('r', '33');
    this.spRpmFg.setAttribute('r', '33');
    svg.appendChild(this.spBg);
    svg.appendChild(this.spFg);
    svg.appendChild(this.spRpmBg);
    svg.appendChild(this.spRpmFg);
    speedo.appendChild(svg);

    const core = h('div', { class: 'sp-core' });
    this.spVal = h('div', { class: 'sp-val', text: '0' });
    this.spUnit = h('div', { class: 'sp-unit', text: 'KM/H' });
    core.appendChild(this.spVal);
    core.appendChild(this.spUnit);
    speedo.appendChild(core);
    this.spGear = h('div', { class: 'sp-gear', text: 'N' });
    speedo.appendChild(this.spGear);

    const side = h('div', { class: 'hud-side' });
    const mkGauge = (cls) => {
      const g = h('div', { class: `hud-gauge ${cls}` });
      const lbl = h('div', { class: 'gl' });
      const bar = h('div', { class: 'gb' });
      const fill = h('i');
      bar.appendChild(fill);
      g.appendChild(lbl);
      g.appendChild(bar);
      return { g, lbl, fill };
    };
    this.condGauge = mkGauge('cond');
    this.condGauge.lbl.textContent = 'COND';
    this.driftGauge = mkGauge('drift');
    this.driftGauge.lbl.textContent = 'DRIFT';
    side.appendChild(this.condGauge.g);
    side.appendChild(this.driftGauge.g);

    const cluster = h('div', { class: 'hud-cluster' }, [side, speedo]);
    el.appendChild(cluster);

    // ---------- Bottom left: vehicle name ----------
    const bl = h('div', { class: 'hud-bottomleft' });
    const veh = h('div', { class: 'hud-veh' });
    this.vehName = h('div', { class: 'vn', text: '—' });
    this.vehCat = h('div', { class: 'vc', text: '—' });
    veh.appendChild(this.vehName);
    veh.appendChild(this.vehCat);
    bl.appendChild(veh);
    el.appendChild(bl);

    // ---------- Nav arrow ----------
    this.navArrow = h('div', { class: 'nav-arrow' });
    this.navArrowIcon = h('div', { text: '➤' });
    this.navDist = h('div', { class: 'nav-dist', text: '' });
    this.navArrow.appendChild(this.navArrowIcon);
    el.appendChild(this.navArrow);
    el.appendChild(this.navDist);

    // ---------- Touch controls ----------
    this._buildTouch();
  }

  _buildTouch() {
    const wrap = h('div', { id: 'touch-controls' });
    this.touchWrap = wrap;

    const mkBtn = (label, sub, cls, which) => {
      const b = h('div', { class: `tc-btn ${cls}` });
      b.appendChild(h('span', { text: label }));
      if (sub) b.appendChild(h('span', { class: 'tl', text: sub }));
      const press = (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.classList.add('pressed');
        setTouch(which, true);
        if (b.setPointerCapture && e.pointerId !== undefined) {
          try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
      };
      const release = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        b.classList.remove('pressed');
        setTouch(which, false);
      };
      b.addEventListener('pointerdown', press);
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      b.addEventListener('pointerleave', release);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    };

    const leftPad = h('div', { class: 'tc-pad tc-left' }, [
      mkBtn('◀', 'LEFT', '', 'left'),
      mkBtn('▶', 'RIGHT', '', 'right')
    ]);

    const brakeBtn = mkBtn('▼', 'BRAKE', 'big accent', 'brake');
    const gasBtn = mkBtn('▲', 'GAS', 'big', 'gas');
    const handBtn = mkBtn('✋', 'DRIFT', 'small', 'hand');

    const rightPad = h('div', { class: 'tc-pad tc-right' }, [
      h('div', { class: 'tc-stack' }, [handBtn, brakeBtn]),
      gasBtn
    ]);

    const top = h('div', { class: 'tc-top' });
    const camBtn = h('div', { class: 'tc-mini', text: '📷' });
    camBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.uiClick(); this.game.cycleCamera(); });
    const pauseBtn = h('div', { class: 'tc-mini', text: '⏸' });
    pauseBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.uiClick(); this.game.pause(); });
    top.appendChild(camBtn);
    top.appendChild(pauseBtn);

    wrap.appendChild(leftPad);
    wrap.appendChild(rightPad);
    wrap.appendChild(top);
    this.el.appendChild(wrap);
  }

  setTouchVisible(on) {
    this.touchWrap.classList.toggle('on', !!on);
  }

  setHudVisible(on) {
    this.el.classList.toggle('hud-hidden', !on);
  }

  setWorldInfo(map, weatherType, hour) {
    this.chipWorldVal.textContent = map.name;
    const wx = WEATHER_TYPES[weatherType] || WEATHER_TYPES.clear;
    this.chipWxIcon.textContent = wx.icon;
    this.chipWxVal.textContent = wx.label;
    this.chipTimeVal.textContent = `${formatHour(hour)} · ${timeOfDayLabel(hour)}`;
  }

  setVehicle(spec) {
    this.vehName.textContent = spec.name;
    this.vehCat.textContent = `${spec.category} · ${spec.drivetrain}`;
  }

  setObjective(title, desc, meta) {
    this.objTitle.textContent = title;
    this.objDesc.textContent = desc;
    this.objMeta.innerHTML = meta || '';
    this.objWrap.style.display = title ? '' : 'none';
  }

  setTimer(seconds) {
    if (seconds === null || seconds === undefined) { this.objTimer.textContent = ''; return; }
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    this.objTimer.textContent = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    this.objTimer.style.color = s < 10 ? '#ff4d5e' : '';
  }

  update(dt) {
    const g = this.game;
    const v = g.vehicle;
    if (!v) return;
    const s = getSettings();

    // speed
    const mph = s.speedUnits === 'mph';
    const spd = Math.round(mph ? v.speedMph : v.speedKmh);
    if (spd !== this.lastSpeed) {
      this.spVal.textContent = String(spd);
      this.lastSpeed = spd;
    }
    this.spUnit.textContent = mph ? 'MPH' : 'KM/H';

    const gear = v.gearLabel;
    if (gear !== this.lastGear) {
      this.spGear.textContent = gear;
      this.lastGear = gear;
    }

    // arcs
    const maxSpeed = mph ? v.spec.topSpeed * 0.621371 : v.spec.topSpeed;
    const spNorm = clamp(spd / Math.max(1, maxSpeed), 0, 1);
    this.spFg.setAttribute('stroke-dashoffset', String(this.arcLen * (1 - spNorm)));
    const rpmNorm = clamp(v.rpmNormalized, 0, 1);
    this.spRpmFg.setAttribute('stroke-dashoffset', String(this.arcLen * (1 - rpmNorm)));
    this.spRpmFg.setAttribute('stroke', rpmNorm > 0.9 ? '#ff4d5e' : '#ff7a1a');

    // gauges
    const cond = clamp(v.condition, 0, 100);
    this.condGauge.fill.style.width = `${cond}%`;
    this.condGauge.g.classList.toggle('warn', cond < 65 && cond >= 35);
    this.condGauge.g.classList.toggle('bad', cond < 35);
    this.driftGauge.fill.style.width = `${clamp(v.driftAmount * 100, 0, 100)}%`;

    // minimap
    if (g.nav) g.nav.drawMinimap(this.minimap, v.position.x, v.position.z, g.heading, { zoom: 1 });

    // nav arrow
    this._updateNavArrow();

    // objective timer
    if (g.missions) {
      const t = g.missions.timeLeft;
      this.setTimer(t === null ? null : t);
    }
  }

  _updateNavArrow() {
    const g = this.game;
    if (!g.nav || !g.nav.destination || !g.vehicle) {
      this.navArrow.classList.remove('on');
      this.navDist.textContent = '';
      return;
    }
    const dest = g.nav.destination;
    const p = g.vehicle.position;
    const dx = dest.x - p.x;
    const dz = dest.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 22) {
      this.navArrow.classList.remove('on');
      this.navDist.textContent = '';
      return;
    }
    const cam = g.engine.camera;
    const v = new THREEV().set(dest.x, p.y + 2, dest.z).project(cam);
    const w = window.innerWidth, hgt = window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (-v.y * 0.5 + 0.5) * hgt;
    const onScreen = v.z < 1 && sx > 40 && sx < w - 40 && sy > 40 && sy < hgt - 40;
    if (onScreen) {
      this.navArrow.classList.remove('on');
      this.navDist.textContent = '';
      return;
    }
    // clamp to screen edge
    const cx = w / 2, cy = hgt / 2;
    let ax = sx - cx, ay = sy - cy;
    if (v.z >= 1) { ax = -ax; ay = -ay; }
    const ang = Math.atan2(ay, ax);
    const rx = Math.min(w / 2 - 60, hgt / 2 - 60);
    const px = cx + Math.cos(ang) * rx;
    const py = cy + Math.sin(ang) * rx;
    this.navArrow.style.left = `${px}px`;
    this.navArrow.style.top = `${py}px`;
    this.navArrowIcon.style.transform = `rotate(${ang + Math.PI / 2}rad)`;
    this.navArrow.classList.add('on');
    this.navDist.style.left = `${px}px`;
    this.navDist.style.top = `${py + 30}px`;
    this.navDist.textContent = `${Math.round(dist)} m`;
  }

  show() { UI.show('hud'); }
  hide() { UI.hide('hud'); }
}

// tiny helper so we don't import THREE just for projection
class THREEV {
  constructor() { this.x = 0; this.y = 0; this.z = 0; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  project(camera) {
    const m = camera.matrixWorldInverse.elements;
    const p = camera.projectionMatrix.elements;
    const x = this.x, y = this.y, z = this.z;
    const ix = m[0] * x + m[4] * y + m[8] * z + m[12];
    const iy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const iz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const iw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = p[0] * ix + p[4] * iy + p[8] * iz + p[12] * iw;
    const cy = p[1] * ix + p[5] * iy + p[9] * iz + p[13] * iw;
    const cz = p[2] * ix + p[6] * iy + p[10] * iz + p[14] * iw;
    const cw = p[3] * ix + p[7] * iy + p[11] * iz + p[15] * iw;
    const iwd = cw === 0 ? 1 : 1 / cw;
    return { x: cx * iwd, y: cy * iwd, z: cz * iwd };
  }
}
