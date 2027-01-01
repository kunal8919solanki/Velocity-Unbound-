// ============================================================
//  VELOCITY UNBOUND — ui/ui.js
//  Screen manager, toasts, loading screen, DOM helpers
// ============================================================

import { audio } from '../systems/audio.js';

export const UI = {
  root: null,
  screens: new Map(),
  current: null,
  stack: [],

  init(root) {
    this.root = root || document.getElementById('ui-root');
    if (!this.root) {
      console.error('UI: ui-root element not found');
      return;
    }
    this.toastWrap = document.createElement('div');
    this.toastWrap.id = 'toast-wrap';
    this.root.appendChild(this.toastWrap);
  },

  add(id, el) {
    el.id = id;
    el.classList.add('screen');
    if (this.root) this.root.appendChild(el);
    this.screens.set(id, el);
    return el;
  },

  get(id) { return this.screens.get(id); },

  show(id) {
    const el = this.screens.get(id);
    if (!el) return;
    if (this.current && this.current !== el) {
      this.current.classList.remove('active');
    }
    el.classList.add('active');
    this.current = el;
  },

  hide(id) {
    const el = this.screens.get(id);
    if (el) el.classList.remove('active');
    if (this.current === el) this.current = null;
  },

  isActive(id) {
    const el = this.screens.get(id);
    return !!(el && el.classList.contains('active'));
  },

  toast(msg, type = '', dur = 2400) {
    if (!this.toastWrap) return;
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    this.toastWrap.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity 0.3s, transform 0.3s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(-10px)';
      setTimeout(() => t.remove(), 320);
    }, dur);
  },

  fade(on) {
    const f = document.getElementById('fade-layer');
    if (!f) return;
    f.classList.toggle('on', !!on);
  }
};

// ---------- DOM helpers ----------
export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

/** Button with a click sound */
export function btn(label, opts = {}) {
  const b = h('button', { class: `btn ${opts.class || ''}`.trim() });
  if (opts.icon) b.appendChild(h('span', { class: 'ico', text: opts.icon }));
  b.appendChild(h('span', { text: label }));
  b.addEventListener('click', (e) => {
    if (opts.sound !== false) audio.uiClick();
    if (opts.onClick) opts.onClick(e);
  });
  if (opts.disabled) b.disabled = true;
  return b;
}

// ---------- Loading screen ----------
export function createLoadingScreen() {
  const el = h('div', { class: 'screen', id: 'screen-loading' });
  const box = h('div', { class: 'loader-box' });
  const logo = h('div', { class: 'loader-logo', text: 'VELOCITY UNBOUND' });
  const sub = h('div', { class: 'loader-sub', text: 'Loading' });
  const bar = h('div', { class: 'loader-bar' });
  const fill = h('div', { class: 'loader-fill' });
  bar.appendChild(fill);
  const info = h('div', { class: 'loader-info' });
  const label = h('span', { text: 'Initialising' });
  const pct = h('span', { text: '0%' });
  info.appendChild(label); info.appendChild(pct);
  box.appendChild(logo); box.appendChild(sub); box.appendChild(bar); box.appendChild(info);
  el.appendChild(box);
  UI.add('loading', el);

  return {
    el,
    set(p, text) {
      const v = Math.round(Math.max(0, Math.min(1, p)) * 100);
      fill.style.width = `${v}%`;
      pct.textContent = `${v}%`;
      if (text) label.textContent = text;
    },
    show() { UI.show('loading'); },
    hide() { UI.hide('loading'); }
  };
}

// ---------- Small shared widgets ----------
export function statBar(label, value, max = 100) {
  const row = h('div', { class: 'stat-row' });
  row.appendChild(h('span', { text: label }));
  const bar = h('div', { class: 'bar' });
  const i = h('i');
  i.style.width = `${Math.round((value / max) * 100)}%`;
  bar.appendChild(i);
  row.appendChild(bar);
  row.appendChild(h('span', { class: 'num', text: String(Math.round(value)) }));
  return row;
}

export function segControl(options, value, onChange) {
  const wrap = h('div', { class: 'seg' });
  const buttons = [];
  for (const opt of options) {
    const b = h('button', { text: opt.label, class: opt.value === value ? 'on' : '' });
    b.addEventListener('click', () => {
      audio.uiClick();
      buttons.forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      onChange(opt.value);
    });
    buttons.push(b);
    wrap.appendChild(b);
  }
  return wrap;
}

export function sliderRow(label, value, min, max, step, onChange, fmt) {
  const row = h('div', { class: 'settings-row' });
  row.appendChild(h('div', { class: 'lbl', text: label }));
  const ctrl = h('div', { class: 'ctrl' });
  const input = h('input', { type: 'range', min, max, step, value });
  const val = h('div', { class: 'val', text: fmt ? fmt(value) : String(value) });
  const update = () => {
    const pct = ((input.value - min) / (max - min)) * 100;
    input.style.setProperty('--pct', `${pct}%`);
    val.textContent = fmt ? fmt(Number(input.value)) : String(input.value);
  };
  input.addEventListener('input', () => { update(); onChange(Number(input.value)); });
  update();
  ctrl.appendChild(input);
  ctrl.appendChild(val);
  row.appendChild(ctrl);
  return row;
}

export function toggleRow(label, value, onChange) {
  const row = h('div', { class: 'toggle' });
  row.appendChild(h('div', { class: 'lbl', text: label }));
  const sw = h('div', { class: `sw ${value ? 'on' : ''}` });
  sw.addEventListener('click', () => {
    audio.uiClick();
    const on = !sw.classList.contains('on');
    sw.classList.toggle('on', on);
    onChange(on);
  });
  row.appendChild(sw);
  return row;
}

export function topbar(title, subtitle, onBack) {
  const bar = h('div', { class: 'topbar' });
  const left = h('div', { class: 'title-block' });
  if (subtitle) left.appendChild(h('div', { class: 'eyebrow', text: subtitle }));
  left.appendChild(h('h2', { text: title }));
  bar.appendChild(left);
  const right = h('div', { class: 'row' });
  if (onBack) {
    right.appendChild(btn('Back', { class: 'ghost sm', icon: '←', onClick: onBack }));
  }
  bar.appendChild(right);
  return bar;
}
