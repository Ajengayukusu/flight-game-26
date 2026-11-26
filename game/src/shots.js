// Deterministic scene poses for the maker's screenshots (see shots.json).
// ?shot=<name> parks the flight state in a composed moment — same island,
// same light, same framing every load — so the 3 or 4 captures in
// screenshots/ are honest renders of the game itself, taken in a browser.

const POSES = {
  // Head-on to ring 3, island spread out below, gauges lit, sea beyond.
  cover: {
    x: 973, y: 130, z: -615, heading: 3.09, pitch: 0.02, roll: -0.1,
    speed: 63, throttle: 0.82, fuel: 76, verticalSpeed: 0.6,
    onGround: false, ringsDone: 2, elapsed: 68, score: 640,
  },
  // The takeoff roll at Gullwing Field, windsock and strip lights in frame.
  takeoff: {
    x: 0, y: 13.55, z: 235, heading: 0, pitch: 0.05, roll: 0,
    speed: 27, throttle: 1, fuel: 97, verticalSpeed: 0,
    onGround: true, ringsDone: 0, elapsed: 6, score: 0,
  },
  // Short final, all rings home, runway filling the windscreen.
  approach: {
    x: 95, y: 42, z: 655, heading: -0.284, pitch: -0.07, roll: 0.05,
    speed: 34, throttle: 0.22, fuel: 38, verticalSpeed: -3.1,
    onGround: false, ringsDone: 8, elapsed: 171, score: 2140,
  },
  // High over the island: town, lighthouse point and Mount Gull in one frame.
  island: {
    x: -1080, y: 305, z: 1080, heading: 0.785, pitch: -0.04, roll: 0.1,
    speed: 56, throttle: 0.6, fuel: 63, verticalSpeed: -0.4,
    onGround: false, ringsDone: 4, elapsed: 122, score: 1330,
  },
};

export function readShotPose() {
  const name = new URLSearchParams(window.location.search).get('shot');
  if (!name || !POSES[name]) return null;
  return { name, pose: POSES[name] };
}
