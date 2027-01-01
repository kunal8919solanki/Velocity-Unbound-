// ============================================================
//  VELOCITY UNBOUND — core/input.js
//  Unified keyboard + touch input state for driving
// ============================================================

export const InputState = {
  throttle: 0,     // 0..1
  brake: 0,        // 0..1
  steer: 0,        // -1..1  (negative = left)
  handbrake: false,
  reverse: false,
  // raw digital flags
  keyLeft: false, keyRight: false, keyUp: false, keyDown: false,
  touchLeft: false, touchRight: false, touchGas: false, touchBrake: false, touchHand: false,
  // one-shot events consumed by game
  events: []
};

const listeners = new Set();

export function onInputEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(type) { listeners.forEach((f) => f(type)); }

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'hand',
  KeyC: 'camera',
  KeyR: 'reset',
  Escape: 'pause',
  KeyM: 'map',
  KeyH: 'hud',
  KeyF: 'headlight'
};

let enabled = false;

export function initInput() {
  window.addEventListener('keydown', (e) => {
    const act = KEYMAP[e.code];
    if (!act) return;
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (['up', 'down', 'left', 'right', 'hand'].includes(act)) e.preventDefault();
    if (act === 'up') InputState.keyUp = true;
    else if (act === 'down') InputState.keyDown = true;
    else if (act === 'left') InputState.keyLeft = true;
    else if (act === 'right') InputState.keyRight = true;
    else if (act === 'hand') InputState.keyHand = true;
    if (!e.repeat) {
      if (act === 'camera') emit('camera');
      if (act === 'reset') emit('reset');
      if (act === 'pause') emit('pause');
      if (act === 'map') emit('map');
      if (act === 'hud') emit('hud');
      if (act === 'headlight') emit('headlight');
    }
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    const act = KEYMAP[e.code];
    if (!act) return;
    if (act === 'up') InputState.keyUp = false;
    else if (act === 'down') InputState.keyDown = false;
    else if (act === 'left') InputState.keyLeft = false;
    else if (act === 'right') InputState.keyRight = false;
    else if (act === 'hand') InputState.keyHand = false;
  });

  window.addEventListener('blur', () => clearAll());
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
}

export function clearAll() {
  InputState.keyUp = InputState.keyDown = InputState.keyLeft = InputState.keyRight = InputState.keyHand = false;
  InputState.touchLeft = InputState.touchRight = InputState.touchGas = InputState.touchBrake = InputState.touchHand = false;
  InputState.throttle = InputState.brake = InputState.steer = 0;
  InputState.handbrake = false;
}

export function setTouch(which, value) {
  if (which === 'left') InputState.touchLeft = value;
  else if (which === 'right') InputState.touchRight = value;
  else if (which === 'gas') InputState.touchGas = value;
  else if (which === 'brake') InputState.touchBrake = value;
  else if (which === 'hand') InputState.touchHand = value;
}

export function setInputEnabled(v) {
  enabled = v;
  if (!v) clearAll();
}

export function updateInputState() {
  if (!enabled) {
    InputState.throttle = 0; InputState.brake = 0; InputState.steer = 0; InputState.handbrake = false;
    return InputState;
  }
  const left = InputState.keyLeft || InputState.touchLeft;
  const right = InputState.keyRight || InputState.touchRight;
  const up = InputState.keyUp || InputState.touchGas;
  const down = InputState.keyDown || InputState.touchBrake;

  InputState.throttle = up ? 1 : 0;
  InputState.brake = down ? 1 : 0;
  InputState.handbrake = InputState.keyHand || InputState.touchHand;
  InputState.steer = (right ? 1 : 0) - (left ? 1 : 0);
  return InputState;
}
