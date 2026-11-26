// Keyboard, mouse and touch input for Zephyr Run.
// Exposes a single state object the flight model reads every frame:
// pitch/roll are -1..1 deflections, throttleDelta is -1..1, plus edge
// triggered flags the main loop consumes (pausePressed, restartPressed...).

export function createInput() {
  const keys = new Set();
  const state = {
    pitch: 0,
    roll: 0,
    throttleDelta: 0,
    brake: false,
    pausePressed: false,
    restartPressed: false,
    cameraPressed: false,
    anyKey: false,
  };

  let mouseSteer = null; // {x, y} in -1..1 while the pointer is held down

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    keys.add(ev.code);
    state.anyKey = true;
    if (ev.code === 'KeyP' || ev.code === 'Escape') state.pausePressed = true;
    if (ev.code === 'KeyR') state.restartPressed = true;
    if (ev.code === 'KeyC') state.cameraPressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  });
  window.addEventListener('keyup', (ev) => keys.delete(ev.code));
  window.addEventListener('blur', () => keys.clear());

  window.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button') || ev.target.closest('.card')) return;
    mouseSteer = { x: 0, y: 0 };
    updateMouse(ev);
  });
  window.addEventListener('pointermove', (ev) => { if (mouseSteer) updateMouse(ev); });
  window.addEventListener('pointerup', () => { mouseSteer = null; });
  window.addEventListener('pointercancel', () => { mouseSteer = null; });

  function updateMouse(ev) {
    mouseSteer.x = (ev.clientX / window.innerWidth) * 2 - 1;
    mouseSteer.y = (ev.clientY / window.innerHeight) * 2 - 1;
  }

  // Recompute the continuous axes from the held keys; called once per frame.
  function poll() {
    let pitch = 0;
    let roll = 0;
    if (keys.has('ArrowDown')) pitch += 1;   // pull back: nose up
    if (keys.has('ArrowUp')) pitch -= 1;     // push: nose down
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (mouseSteer) {
      roll += mouseSteer.x * 0.9;
      pitch += -mouseSteer.y * 0.9;
    }
    state.pitch = clamp(pitch, -1, 1);
    state.roll = clamp(roll, -1, 1);
    state.throttleDelta = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    state.brake = keys.has('Space');
    return state;
  }

  function consumeFlags() {
    const flags = {
      pause: state.pausePressed,
      restart: state.restartPressed,
      camera: state.cameraPressed,
    };
    state.pausePressed = state.restartPressed = state.cameraPressed = false;
    return flags;
  }

  return { state, poll, consumeFlags };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
