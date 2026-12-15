export function initInput({ $, renderer, tapSteer, save }) {
  const keys = { left: false, right: false, up: false, down: false };
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  const stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
  });
  window.addEventListener('blur', () => {
    Object.keys(keys).forEach((k) => (keys[k] = false));
    held.clear();
  });

  // tap steering: each finger down holds a side (-1 left, +1 right); sliding across the middle switches side
  const held = new Map(); // pointerId -> { side, t0 }
  const nudges = []; // quick taps keep turning briefly so they still register
  const MIN_TAP = 0.16; // seconds
  // holding a side eases from a gentle turn up to full turn speed, so short holds give fine corrections
  const RAMP = { start: 0.45, time: 0.5 };
  const sideOf = (x) => (x < window.innerWidth / 2 ? -1 : 1);
  function showHeldSides() {
    const now = performance.now() / 1000;
    const active = [...held.values(), ...nudges.filter((n) => n.until > now)];
    $('steer-sides').children[0].classList.toggle('on', active.some((h) => h.side < 0));
    $('steer-sides').children[1].classList.toggle('on', active.some((h) => h.side > 0));
  }
  function tapTurn() {
    const now = performance.now() / 1000;
    while (nudges.length && nudges[0].until <= now) nudges.shift();
    const strength = (side) => {
      const on = [...held.values(), ...nudges].filter((h) => h.side === side);
      if (!on.length) return 0;
      const t = Math.min(1, (now - Math.min(...on.map((h) => h.t0))) / RAMP.time);
      return RAMP.start + (1 - RAMP.start) * t * t * (3 - 2 * t);
    };
    return strength(1) - strength(-1); // both thumbs down = straight on
  }

  // touch / mouse: drag anywhere for a virtual joystick (or hold a side, in tap steering)
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (tapSteer()) {
      held.set(e.pointerId, { side: sideOf(e.clientX), t0: performance.now() / 1000 });
      showHeldSides();
      return;
    }
    if (stick.id !== null) return;
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
    const j = $('joystick');
    j.style.left = `${e.clientX}px`;
    j.style.top = `${e.clientY}px`;
    j.classList.add('on');
  });
  window.addEventListener('pointermove', (e) => {
    const h = held.get(e.pointerId);
    if (h) {
      const side = sideOf(e.clientX);
      if (side !== h.side) Object.assign(h, { side, t0: performance.now() / 1000 }); // a new direction eases in again
      showHeldSides();
      return;
    }
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0;
    const len = Math.hypot(dx, dy);
    if (len > 55) { dx *= 55 / len; dy *= 55 / len; }
    stick.dx = dx / 55;
    stick.dy = dy / 55;
    $('knob').style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const release = (e) => {
    const h = held.get(e.pointerId);
    if (h) {
      held.delete(e.pointerId);
      if (performance.now() / 1000 - h.t0 < MIN_TAP) {
        nudges.push({ side: h.side, t0: h.t0, until: h.t0 + MIN_TAP });
        setTimeout(showHeldSides, MIN_TAP * 1000);
      }
      showHeldSides();
      return;
    }
    if (e.pointerId !== stick.id) return;
    stick.id = null;
    stick.dx = stick.dy = 0;
    $('joystick').classList.remove('on');
    $('knob').style.transform = '';
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  function readInput() {
    let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + stick.dx;
    let throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) - stick.dy;
    if (Math.abs(stick.dx) < 0.15 && stick.id !== null && !keys.left && !keys.right) steer = 0;
    if (tapSteer()) steer += tapTurn();
    // tap steering always rolls forward
    if ((save.autoRoll || tapSteer()) && !keys.down && stick.dy < 0.3) throttle = 1;
    return { steer: Math.max(-1, Math.min(1, steer)), throttle: Math.max(-1, Math.min(1, throttle)) };
  }

  return { keys, held, readInput, KEYMAP };
}
