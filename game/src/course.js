// The mail-run course: eight sky rings in a loop around Skyward Isle.
// Thread them in order — the next ring burns amber with a pillar of light —
// then the course is done and the only task left is the landing.

import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const RING_RADIUS = 13;

// x, z, altitude for each ring, in flying order. Altitudes are raised at
// build time so no ring ever sits inside a hillside.
const RING_SPOTS = [
  { x: 0, z: -380, y: 58 },
  { x: 430, z: -800, y: 92 },
  { x: 980, z: -480, y: 132 },
  { x: 1020, z: 300, y: 102 },
  { x: 480, z: 800, y: 78 },
  { x: -320, z: 900, y: 64 },
  { x: -900, z: 380, y: 118 },
  { x: -560, z: -420, y: 74 },
];

// Where the final ring sends you: the long final down to Gullwing Field.
const FINAL_POINT = new THREE.Vector3(0, 40, 680);

const COLOR_NEXT = new THREE.Color(0xffb340);
const COLOR_WAIT = new THREE.Color(0x3fa7a0);
const COLOR_DONE = new THREE.Color(0x51d66b);

export function createCourse() {
  const group = new THREE.Group();
  const rings = [];

  const centers = RING_SPOTS.map((s) => new THREE.Vector3(s.x, Math.max(s.y, heightAt(s.x, s.z) + 30), s.z));

  centers.forEach((center, i) => {
    const target = i + 1 < centers.length ? centers[i + 1] : FINAL_POINT;
    const normal = target.clone().sub(center).normalize();

    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 0.85, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.4 }),
    );
    torus.position.copy(center);
    torus.lookAt(center.clone().add(normal));
    group.add(torus);

    // A soft pillar of light so the active ring reads from across the island.
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 340, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb340, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    pillar.position.set(center.x, center.y - 120, center.z);
    group.add(pillar);

    // A small buoy sphere at the centre: the bullseye to aim for.
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.8, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }),
    );
    heart.position.copy(center);
    group.add(heart);

    rings.push({ center, normal, torus, pillar, heart, done: false });
  });

  let nextIndex = 0;
  paintRings();

  function paintRings() {
    rings.forEach((ring, i) => {
      const mat = ring.torus.material;
      if (ring.done) {
        mat.color.copy(COLOR_DONE); mat.emissive.copy(COLOR_DONE); mat.emissiveIntensity = 0.55;
        ring.pillar.visible = false;
        ring.heart.visible = false;
      } else if (i === nextIndex) {
        mat.color.copy(COLOR_NEXT); mat.emissive.copy(COLOR_NEXT); mat.emissiveIntensity = 1.9;
        ring.pillar.visible = true;
        ring.heart.visible = true;
        ring.heart.material.emissive.copy(COLOR_NEXT);
      } else {
        mat.color.copy(COLOR_WAIT); mat.emissive.copy(COLOR_WAIT); mat.emissiveIntensity = 0.8;
        ring.pillar.visible = false;
        ring.heart.visible = true;
        ring.heart.material.emissive.copy(COLOR_WAIT);
      }
    });
  }

  return {
    group,
    rings,
    get nextIndex() { return nextIndex; },
    get total() { return rings.length; },
    get allDone() { return nextIndex >= rings.length; },
    nextRing() { return nextIndex < rings.length ? rings[nextIndex] : null; },

    reset() {
      nextIndex = 0;
      rings.forEach((r) => { r.done = false; });
      paintRings();
    },

    setProgress(doneCount) {
      rings.forEach((r, i) => { r.done = i < doneCount; });
      nextIndex = doneCount;
      paintRings();
    },

    // Gentle pulse on the active ring so it breathes against the sky.
    update(t) {
      const ring = rings[nextIndex];
      if (!ring) return;
      const pulse = 1 + Math.sin(t * 3.2) * 0.035;
      ring.torus.scale.setScalar(pulse);
      ring.pillar.material.opacity = 0.11 + Math.sin(t * 3.2) * 0.035;
    },

    // Crossing test: the plane's segment prev->now pierces the ring's disc.
    // Returns { accuracy: 0..1 } on a pass (1 = dead centre), else null.
    tryPass(prev, now) {
      const ring = rings[nextIndex];
      if (!ring) return null;
      const dPrev = prev.clone().sub(ring.center).dot(ring.normal);
      const dNow = now.clone().sub(ring.center).dot(ring.normal);
      if (dPrev === 0 || dPrev * dNow > 0) return null; // never crossed the plane
      const t = dPrev / (dPrev - dNow);
      const hit = prev.clone().lerp(now, t);
      const radial = hit.sub(ring.center).length();
      if (radial > RING_RADIUS) return null;
      ring.done = true;
      nextIndex += 1;
      paintRings();
      return { accuracy: 1 - radial / RING_RADIUS, index: nextIndex };
    },
  };
}
