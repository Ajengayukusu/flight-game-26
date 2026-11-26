// The Zephyr's flight model: an arcade model with real discipline in it.
// Throttle buys speed, speed buys lift, bank buys turn. Fly slow and she
// stalls and sinks; dive and she overspeeds; arrive at the ground with too
// much sink or speed and the arrival is a crash, not a landing.
//
// Plain data in, plain data out — main.js owns the events this returns.

export const STALL_SPEED = 24;      // m/s, below this the wing stops holding her up
export const MAX_SPEED = 108;       // m/s, drag wall
const GEAR_HEIGHT = 1.55;           // metres from origin to wheel bottoms
const GRAVITY = 9.81;

export function createFlightState() {
  return {
    x: 0, y: 0, z: 0,
    heading: 0,          // radians, 0 = north (-Z), grows turning right
    pitch: 0,            // radians, positive = nose up
    roll: 0,             // radians, positive = right wing down
    speed: 0,            // m/s along the flight path
    throttle: 0,         // 0..1
    fuel: 100,           // percent
    hull: 100,           // percent
    onGround: true,
    verticalSpeed: 0,    // m/s, for the HUD and touchdown grading
    stalled: false,
    engineDead: false,
  };
}

// Place the plane on the runway threshold, engine idling, ready to roll.
export function resetOnRunway(s, runway) {
  s.x = runway.x;
  s.z = runway.startZ;
  s.y = runway.y + GEAR_HEIGHT;
  s.heading = runway.heading;
  s.pitch = 0;
  s.roll = 0;
  s.speed = 0;
  s.throttle = 0;
  s.fuel = 100;
  s.hull = 100;
  s.onGround = true;
  s.verticalSpeed = 0;
  s.stalled = false;
  s.engineDead = false;
}

// The unit forward vector for a heading/pitch pair (three.js axes: -Z north).
export function forwardVector(heading, pitch, out) {
  const cp = Math.cos(pitch);
  out.x = Math.sin(heading) * cp;
  out.y = Math.sin(pitch);
  out.z = -Math.cos(heading) * cp;
  return out;
}

// Advance the model by dt seconds. groundAt(x, z) returns the terrain height
// there; runwayAt(x, z) returns true on the paved strip. Returns an array of
// event objects: {type:'takeoff'} | {type:'touchdown', ...} | {type:'crash', reason}.
export function stepFlight(s, input, dt, groundAt, runwayAt) {
  const events = [];
  const wasGround = s.onGround;

  // Throttle lever, and an engine that dies with an empty tank.
  s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (s.fuel <= 0) { s.fuel = 0; s.engineDead = true; }
  if (s.engineDead) s.throttle = 0;
  s.fuel = Math.max(0, s.fuel - dt * (0.09 + 0.52 * s.throttle * s.throttle));

  // Control deflections. Pitch and roll ease toward the stick, with a gentle
  // self-centring when the stick is released, stronger on roll than pitch.
  // On the ground the surfaces bite only as the airflow builds: a parked
  // Zephyr cannot bank on her gear, and the wings sit level.
  const authority = s.onGround ? clamp(s.speed / STALL_SPEED, 0.06, 1) : 1;
  const pitchRate = 1.05 * (s.onGround ? 0.55 : 1);
  s.pitch += input.pitch * pitchRate * authority * dt;
  if (input.pitch === 0) s.pitch -= s.pitch * 0.35 * dt;
  s.pitch = clamp(s.pitch, -0.62, 0.62);
  s.roll += input.roll * 2.1 * authority * dt;
  if (input.roll === 0 || s.onGround) s.roll -= s.roll * (s.onGround ? 6 : 1.5) * dt;
  s.roll = clamp(s.roll, -1.1, 1.1);

  // Bank turns the nose; the turn is weak at taxi speed and honest in flight.
  const turnAuthority = clamp((s.speed - 4) / 30, 0, 1);
  s.heading += Math.sin(s.roll) * 0.62 * turnAuthority * dt * (s.onGround ? 0.45 : 1);
  s.heading = wrapAngle(s.heading);

  // Speed: thrust against drag, with gravity helping or taxing along the path.
  const thrust = s.throttle * 23;
  const drag = 0.0038 * s.speed * s.speed + 1.1;
  const slopePush = -GRAVITY * Math.sin(s.pitch) * (s.onGround ? 0 : 0.92);
  s.speed += (thrust - drag + slopePush) * dt;
  if (s.onGround) {
    s.speed -= (input.brake ? 14 : 1.6) * dt * (s.speed > 0 ? 1 : 0);
    s.speed = Math.max(0, s.speed);
    // No rolling backwards, and no pitch tricks below rotation speed.
    if (s.speed < STALL_SPEED * 0.8 && s.pitch > 0.06) s.pitch = 0.06;
  }
  s.speed = clamp(s.speed, 0, MAX_SPEED);

  // Move along the flight path.
  const f = forwardVector(s.heading, s.pitch, _f);
  const prevY = s.y;
  s.x += f.x * s.speed * dt;
  s.z += f.z * s.speed * dt;
  if (!s.onGround) s.y += f.y * s.speed * dt;

  // Lift bookkeeping: below the stall the nose may be up but she still sinks.
  s.stalled = !s.onGround && s.speed < STALL_SPEED;
  if (s.stalled) {
    const sink = (1 - s.speed / STALL_SPEED) * 8.5;
    s.y -= sink * dt;
    s.pitch -= 0.12 * dt; // the nose drops through a stall
  }

  const groundY = groundAt(s.x, s.z);
  const floorY = groundY + GEAR_HEIGHT;

  if (s.onGround) {
    s.y = floorY;
    s.verticalSpeed = 0;
    // Rotation: enough speed, nose up, and she leaves the ground.
    if (s.speed >= STALL_SPEED && s.pitch > 0.1) {
      s.onGround = false;
      s.y = floorY + 0.05;
      events.push({ type: 'takeoff' });
    } else if (!runwayAt(s.x, s.z) && groundY > 13.5 && s.speed > 30) {
      // Rolled off the strip onto rising rough ground at speed.
      events.push({ type: 'crash', reason: 'You left the runway and the rough ground caught the gear.' });
    }
  } else {
    s.verticalSpeed = dt > 0 ? (s.y - prevY) / dt : 0;
    if (s.y <= floorY) {
      // First contact this frame: grade the arrival before settling.
      const arrival = gradeArrival(s, groundAt, runwayAt);
      s.y = floorY;
      if (arrival.kind === 'crash') {
        events.push({ type: 'crash', reason: arrival.reason });
        s.speed = 0;
      } else {
        s.onGround = true;
        s.pitch = Math.max(0, s.pitch * 0.3);
        if (arrival.kind === 'hard') s.hull = Math.max(0, s.hull - 26);
        events.push({
          type: 'touchdown',
          grade: arrival.kind,
          sink: -s.verticalSpeed,
          speed: s.speed,
          onRunway: runwayAt(s.x, s.z),
        });
        if (s.hull <= 0) events.push({ type: 'crash', reason: 'The airframe gave up after that arrival.' });
      }
    }
  }

  // The island is wide but not endless: soft wall of weather turns her back.
  const r = Math.hypot(s.x, s.z);
  if (r > 2300) {
    const back = Math.atan2(-s.x, -s.z) + Math.PI; // heading that points home
    s.heading += shortestTurn(s.heading, back) * 0.8 * dt;
  }

  if (!wasGround && s.onGround) s.verticalSpeed = 0;
  return events;
}

function gradeArrival(s, groundAt, runwayAt) {
  const sink = -s.verticalSpeed;
  const onRunway = runwayAt(s.x, s.z);
  const overWater = groundAt(s.x, s.z) <= 0.4;
  if (overWater) return { kind: 'crash', reason: 'You ditched in the sea. The mail is very wet now.' };
  if (sink > 7.6) return { kind: 'crash', reason: 'You came down far too hard — the gear collapsed.' };
  if (s.speed > 78) return { kind: 'crash', reason: 'You touched down way too fast and ran out of control.' };
  if (!onRunway && s.speed > 44) return { kind: 'crash', reason: 'Too fast for a field landing — the rough ground tore the gear off.' };
  if (Math.abs(s.roll) > 0.5) return { kind: 'crash', reason: 'A wingtip caught the ground on arrival.' };
  if (sink > 4.6) return { kind: 'hard' };
  if (sink > 2.4 || s.speed > 46) return { kind: 'firm' };
  if (sink > 1.1) return { kind: 'smooth' };
  return { kind: 'silky' };
}

const _f = { x: 0, y: 0, z: 0 };
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function shortestTurn(from, to) { return wrapAngle(to - from); }
