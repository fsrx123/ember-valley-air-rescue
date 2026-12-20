// input.js — keyboard and mouse-drag flight controls with edge-triggered actions.
export const keys = new Set();
export const pressed = new Set();
let drag = null;

export function initInput(canvas, onAnyKey) {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code); onAnyKey && onAnyKey(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dx = (e.clientX - drag.x) / 130; drag.dy = (e.clientY - drag.y) / 130;
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

export function readFlightInput() {
  const has = (...codes) => codes.some((c) => keys.has(c));
  let pitch = (has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0);
  let roll = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
  if (drag && drag.dx !== undefined) {
    roll += Math.max(-1, Math.min(1, drag.dx));
    pitch += Math.max(-1, Math.min(1, -drag.dy));
  }
  return {
    throttleDelta: (has('KeyW', 'ShiftLeft', 'ShiftRight') ? 1 : 0)
      - (has('KeyS', 'ControlLeft', 'ControlRight') ? 1 : 0),
    pitch: Math.max(-1, Math.min(1, pitch)),
    roll: Math.max(-1, Math.min(1, roll)),
    rudder: (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0),
    brakes: has('KeyB'),
  };
}

export function consumePressed(code) {
  if (pressed.has(code)) { pressed.delete(code); return true; }
  return false;
}
export function clearPressed() { pressed.clear(); }
