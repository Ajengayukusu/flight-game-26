// The chase camera: sits behind and above the Zephyr, lags a breath behind
// her turns so the world swings the way it should, and never rolls all the
// way with the wings — a horizon that stays readable is a camera that helps.
// Mode two is the pilot's seat: nose in frame, world over the cowling.

import * as THREE from 'three';
import { forwardVector } from './flight.js';

const _fwd = { x: 0, y: 0, z: 0 };
const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _pos = new THREE.Vector3();

export function createCameraRig() {
  let mode = 0; // 0 = chase, 1 = cockpit
  let primed = false;

  return {
    get mode() { return mode; },
    toggle() { mode = (mode + 1) % 2; primed = false; },
    reset() { primed = false; },

    update(camera, s, dt) {
      forwardVector(s.heading, s.pitch, _fwd);
      if (mode === 1) {
        // Pilot's eye: at the canopy, looking where the nose points.
        _pos.set(s.x + _fwd.x * 0.6, s.y + 1.05, s.z + _fwd.z * 0.6);
        camera.position.copy(_pos);
        _look.set(s.x + _fwd.x * 120, s.y + 1.05 + _fwd.y * 120 - 2.2, s.z + _fwd.z * 120);
        camera.up.set(Math.sin(-s.roll) * 0.55, 1, 0).normalize();
        camera.lookAt(_look);
        return;
      }
      camera.up.set(0, 1, 0);
      // Chase: behind the tail and a little above, pitch following at 60%
      // so climbs tilt the view without burying the nose in the ground.
      forwardVector(s.heading, s.pitch * 0.6, _fwd);
      _desired.set(
        s.x - _fwd.x * 13.5,
        s.y - _fwd.y * 13.5 + 4.4,
        s.z - _fwd.z * 13.5,
      );
      if (!primed) {
        camera.position.copy(_desired);
        primed = true;
      } else {
        const k = 1 - Math.exp(-dt * 4.2);
        camera.position.lerp(_desired, k);
      }
      forwardVector(s.heading, s.pitch, _fwd);
      _look.set(s.x + _fwd.x * 30, s.y + _fwd.y * 30 + 1.2, s.z + _fwd.z * 30);
      camera.lookAt(_look);
    },
  };
}
