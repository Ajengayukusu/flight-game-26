// Zephyr Run — the conductor. Owns the renderer, the state machine
// (menu → flying → paused → results), scoring, and the frame loop that
// ties input, flight model, course, camera, HUD and sound together.

import * as THREE from 'three';
import { createInput } from './input.js';
import { createFlightState, resetOnRunway, stepFlight, forwardVector } from './flight.js';
import { buildWorld, RUNWAY, runwayAt, surfaceHeightAt } from './terrain.js';
import { buildAircraft, animateAircraft } from './aircraft.js';
import { createCourse } from './course.js';
import { createCameraRig } from './camera.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { readShotPose } from './shots.js';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe7f2, 1000, 4700);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 13000);

const sun = new THREE.DirectionalLight(0xfff1da, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.camera.far = 900;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xbfdcff, 0x5d7a4a, 0.95));

const world = buildWorld();
scene.add(world.group);

const aircraft = buildAircraft();
scene.add(aircraft.group);

const course = createCourse();
scene.add(course.group);

const input = createInput();
const hud = createHud(document.getElementById('hud'));
const audio = createAudio();
const rig = createCameraRig();
const flight = createFlightState();

const menuEl = document.getElementById('menu');
const endEl = document.getElementById('end');
const pausedEl = document.getElementById('paused');

let phase = 'menu'; // menu | flying | paused | done
let score = 0;
let elapsed = 0;
let clockTime = 0;
let message = null;
let shotMode = false;

const _prev = new THREE.Vector3();
const _now = new THREE.Vector3();
const _fwd = { x: 0, y: 0, z: 0 };

function showMessage(title, sub, seconds = 2.4) {
  message = { title, sub, from: clockTime, until: clockTime + seconds };
}

function reset() {
  resetOnRunway(flight, RUNWAY);
  course.reset();
  score = 0;
  elapsed = 0;
  message = null;
  rig.reset();
  syncPlane();
}

function syncPlane() {
  aircraft.group.position.set(flight.x, flight.y, flight.z);
  aircraft.group.rotation.order = 'YXZ';
  aircraft.group.rotation.set(flight.pitch, -flight.heading, -flight.roll);
}

function startFlying() {
  audio.start();
  reset();
  phase = 'flying';
  menuEl.classList.add('hidden');
  endEl.classList.add('hidden');
  pausedEl.classList.add('hidden');
  showMessage('CLEARED FOR TAKEOFF', 'Full throttle — rotate at 50 knots', 2.6);
}

document.getElementById('start-btn').addEventListener('click', startFlying);
document.getElementById('again-btn').addEventListener('click', startFlying);

// ---- scoring & sortie end -------------------------------------------------

const GRADE_POINTS = { silky: 300, smooth: 200, firm: 100, hard: 0 };
const GRADE_WORDS = {
  silky: 'Silky. The passengers never noticed.',
  smooth: 'Smooth and tidy.',
  firm: 'Firm — the mail felt that one.',
  hard: 'Hard arrival. The airframe will remember it.',
};

function finish(kind, detail) {
  if (phase === 'done') return;
  phase = 'done';
  const rows = [];
  rows.push(['Rings & flying', score]);
  let total = score;
  if (kind === 'landed' || kind === 'early' || kind === 'field') {
    const gradeBonus = Math.round((GRADE_POINTS[detail.grade] ?? 0) * (kind === 'field' ? 0.5 : 1));
    rows.push([`Landing — ${detail.grade}`, gradeBonus]);
    total += gradeBonus;
    if (kind === 'landed') {
      const timeBonus = Math.max(0, Math.round(600 - elapsed * 2));
      const fuelBonus = Math.round(flight.fuel * 4);
      rows.push(['Time bonus', timeBonus]);
      rows.push(['Fuel saved', fuelBonus]);
      total += timeBonus + fuelBonus;
    }
  }
  rows.push(['TOTAL', total]);

  const titles = {
    landed: ['MAIL DELIVERED', 'Sortie complete'],
    early: ['DOWN EARLY', 'Landed with rings still out there'],
    field: ['FIELD LANDING', 'Down safe, away from home'],
    crashed: ['SORTIE LOST', 'The Zephyr did not come home'],
  };
  const [kicker, title] = titles[kind];
  document.getElementById('end-kicker').textContent = kicker;
  document.getElementById('end-title').textContent = title;
  let detailText = detail.text || '';
  if (kind === 'landed') detailText = `${GRADE_WORDS[detail.grade]} All 8 rings threaded and the mail is dry.`;
  if (kind === 'early') detailText = `${GRADE_WORDS[detail.grade]} You put her down at Gullwing with ${course.total - course.nextIndex} ring(s) unflown.`;
  if (kind === 'field') detailText = `${GRADE_WORDS[detail.grade]} A field landing off the strip — walked away, mail delayed.`;
  if (kind === 'crashed') detailText = detail.reason || 'The Zephyr did not come home.';
  document.getElementById('end-detail').textContent = detailText;
  document.getElementById('end-table').innerHTML =
    rows.map(([k, v], i) => `<tr${i === rows.length - 1 ? ' class="total"' : ''}><td>${k}</td><td>${v}</td></tr>`).join('');
  endEl.classList.remove('hidden');
  if (kind === 'landed') audio.fanfare();
}

function handleFlightEvent(ev) {
  if (ev.type === 'takeoff') {
    audio.takeoff();
    showMessage('AIRBORNE', 'Climb out and hunt ring 1', 2);
  } else if (ev.type === 'touchdown') {
    audio.touchdown(ev.grade === 'hard');
    if (ev.onRunway && course.allDone) {
      finish('landed', { grade: ev.grade });
    } else if (ev.onRunway) {
      finish('early', { grade: ev.grade });
    } else {
      finish('field', { grade: ev.grade });
    }
  } else if (ev.type === 'crash') {
    audio.crash();
    finish('crashed', { reason: ev.reason });
  }
}

// ---- shot mode -------------------------------------------------------------

const shot = readShotPose();
if (shot) {
  shotMode = true;
  const p = shot.pose;
  Object.assign(flight, {
    x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, roll: p.roll,
    speed: p.speed, throttle: p.throttle, fuel: p.fuel,
    verticalSpeed: p.verticalSpeed, onGround: p.onGround,
  });
  course.setProgress(p.ringsDone);
  score = p.score;
  elapsed = p.elapsed;
  phase = 'flying';
  menuEl.classList.add('hidden');
  if (shot.name === 'approach') showMessage('FINAL APPROACH', 'Runway ahead — ease her down', 30);
  syncPlane();
} else {
  reset();
}

// ---- frame loop ------------------------------------------------------------

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hud.resize();
}
window.addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();

function frame() {
  requestAnimationFrame(frame);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  clockTime += dt;

  const flags = input.consumeFlags();
  if (flags.camera && phase === 'flying') rig.toggle();
  if (flags.restart && phase !== 'menu') startFlying();
  if (flags.pause) {
    if (phase === 'flying') { phase = 'paused'; pausedEl.classList.remove('hidden'); }
    else if (phase === 'paused') { phase = 'flying'; pausedEl.classList.add('hidden'); }
  }

  if (phase === 'flying' && !shotMode) {
    elapsed += dt;
    const controls = input.poll();
    _prev.set(flight.x, flight.y, flight.z);
    const sub = 2;
    for (let i = 0; i < sub; i++) {
      const events = stepFlight(flight, controls, dt / sub, surfaceHeightAt, runwayAt);
      events.forEach(handleFlightEvent);
      if (phase !== 'flying') break;
    }
    _now.set(flight.x, flight.y, flight.z);
    if (phase === 'flying' && !flight.onGround) {
      const pass = course.tryPass(_prev, _now);
      if (pass) {
        const points = 150 + Math.round(150 * pass.accuracy);
        score += points;
        audio.ring();
        if (course.allDone) {
          showMessage('ALL RINGS HOME', 'Now land on the runway at Gullwing Field', 3.2);
        } else {
          const praise = pass.accuracy > 0.8 ? 'DEAD CENTRE!' : pass.accuracy > 0.45 ? 'Clean through' : 'Scraped through';
          showMessage(`RING ${pass.index} OF ${course.total}  +${points}`, praise, 2.2);
        }
      }
    }
    audio.setFlight(flight, clockTime);
  }

  if (phase === 'menu') {
    // A slow admiring orbit of the parked Zephyr for the menu backdrop.
    const t = clockTime * 0.14;
    camera.up.set(0, 1, 0);
    camera.position.set(flight.x + Math.sin(t) * 15, flight.y + 4.5, flight.z + Math.cos(t) * 15);
    camera.lookAt(flight.x, flight.y + 0.6, flight.z);
    animateAircraft(aircraft, { throttle: 0.12, speed: 0 }, clockTime, dt);
  } else {
    syncPlane();
    animateAircraft(aircraft, flight, clockTime, dt);
    rig.update(camera, flight, shotMode ? 0.016 : dt);
  }

  // The sun and its shadow box travel with the plane.
  sun.position.set(flight.x + 190, flight.y + 280, flight.z + 90);
  sun.target.position.set(flight.x, flight.y, flight.z);

  // Clouds drift east, slowly.
  for (const cloud of world.clouds.children) {
    cloud.position.x += cloud.userData.speed * dt;
    if (cloud.position.x > 2200) cloud.position.x = -2200;
  }
  course.update(clockTime);

  // HUD data: where is the next ring, and which way?
  let nextDist = null;
  let nextBearing = 0;
  const next = course.nextRing();
  if (next) {
    nextDist = Math.hypot(next.center.x - flight.x, next.center.y - flight.y, next.center.z - flight.z);
    const needed = Math.atan2(next.center.x - flight.x, -(next.center.z - flight.z));
    nextBearing = wrapAngle(needed - flight.heading);
  }
  hud.draw({
    s: flight,
    ringsDone: course.nextIndex,
    ringsTotal: course.total,
    nextDist,
    nextBearing,
    elapsed,
    score,
    message,
    phase,
  }, clockTime);

  renderer.render(scene, camera);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

frame();
