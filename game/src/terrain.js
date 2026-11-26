// Skyward Isle: the terrain, sea, runway and landmarks of Zephyr Run.
// One analytic height function drives both the visible mesh and the flight
// model's ground checks, so what you see is exactly what you can hit.

import * as THREE from 'three';

// The Gullwing Field strip: 680 m of asphalt pointing north, on a plateau.
export const RUNWAY = {
  x: 0,
  y: 12,
  width: 30,
  zNorth: -170,   // far end
  zSouth: 510,    // near end / start of the roll
  startZ: 468,
  heading: 0,     // take off toward -Z
};

export function runwayAt(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 2 && z >= RUNWAY.zNorth - 6 && z <= RUNWAY.zSouth + 6;
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Distance outside an axis-aligned rectangle (0 when inside it).
function rectOutsideDistance(x, z, x0, x1, z0, z1) {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return Math.hypot(dx, dz);
}

// Raw terrain height in metres. Negative is seabed; the sea surface is 0.
export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  const land = 1 - smoothstep(1000, 1800, d);
  let h = -7 + land * 20;
  const hills =
    20 * Math.sin(x * 0.0042 + 1.7) * Math.cos(z * 0.0036 - 0.6) +
    11 * Math.sin(x * 0.0107 + 0.3) * Math.sin(z * 0.0091 + 2.1) +
    6 * Math.sin(x * 0.023) * Math.cos(z * 0.019 + 1.2);
  h += land * hills;
  // Mount Gull, the island's one real peak, north-west.
  const peak = Math.exp(-((x + 720) ** 2 + (z + 560) ** 2) / (2 * 260 * 260));
  h += peak * 168 * land;
  // Flatten the airfield plateau and its safety apron.
  const rd = rectOutsideDistance(x, z, -70, 70, -280, 640);
  const flat = 1 - smoothstep(0, 200, rd);
  return h * (1 - flat) + RUNWAY.y * flat;
}

// What the wheels meet: terrain, or the sea surface when over water.
export function surfaceHeightAt(x, z) {
  return Math.max(heightAt(x, z), 0);
}

// Deterministic scatter so every visit — and every screenshot — matches.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKY_TOP = new THREE.Color(0x2f6cb3);
const SKY_HORIZON = new THREE.Color(0xcfe7f2);

export function buildWorld() {
  const group = new THREE.Group();
  const rand = mulberry32(20261126);

  group.add(buildSkyDome());
  group.add(buildTerrain());
  group.add(buildSea());
  group.add(buildRunway());
  group.add(buildTrees(rand));
  const town = buildTown(rand);
  group.add(town);
  group.add(buildLighthouse());
  const clouds = buildClouds(rand);
  group.add(clouds);
  return { group, clouds };
}

function buildSkyDome() {
  const geo = new THREE.SphereGeometry(5200, 24, 12);
  const colors = [];
  const pos = geo.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 5200 + 0.12));
    c.copy(SKY_HORIZON).lerp(SKY_TOP, Math.pow(t, 0.65));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -10;
  return dome;
}

function buildTerrain() {
  const size = 4400;
  const seg = 150;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const sand = new THREE.Color(0xd9c08a);
  const grass = new THREE.Color(0x63a355);
  const meadow = new THREE.Color(0x86b364);
  const forest = new THREE.Color(0x3e7042);
  const rock = new THREE.Color(0x8a8378);
  const snow = new THREE.Color(0xe9edee);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    if (h < 2.2) c.copy(sand);
    else if (h < 24) c.copy(grass).lerp(meadow, 0.5 + 0.5 * Math.sin(x * 0.02 + z * 0.017));
    else if (h < 62) c.copy(forest).lerp(grass, 0.35);
    else if (h < 118) c.copy(rock);
    else c.copy(snow);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildSea() {
  const geo = new THREE.CircleGeometry(5200, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a6f97, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.94 });
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = 0;
  return sea;
}

function buildRunway() {
  const g = new THREE.Group();
  const length = RUNWAY.zSouth - RUNWAY.zNorth;
  const centerZ = (RUNWAY.zNorth + RUNWAY.zSouth) / 2;
  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.width, 0.3, length),
    new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.95 }),
  );
  asphalt.position.set(RUNWAY.x, RUNWAY.y + 0.02, centerZ);
  asphalt.receiveShadow = true;
  g.add(asphalt);

  const paint = new THREE.MeshBasicMaterial({ color: 0xf2efe4 });
  // Centreline dashes.
  for (let z = RUNWAY.zNorth + 26; z < RUNWAY.zSouth - 10; z += 44) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 20), paint);
    dash.position.set(RUNWAY.x, RUNWAY.y + 0.2, z);
    g.add(dash);
  }
  // Threshold bars at both ends.
  for (const endZ of [RUNWAY.zNorth + 8, RUNWAY.zSouth - 8]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 9), paint);
      bar.position.set(RUNWAY.x + i * 3.6, RUNWAY.y + 0.2, endZ);
      g.add(bar);
    }
  }
  // Edge lights, warm white, so the strip reads from the air at any hour.
  const lightGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xffca7a, emissive: 0xffa63d, emissiveIntensity: 2.2 });
  for (let z = RUNWAY.zNorth + 6; z <= RUNWAY.zSouth; z += 56) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo, lightMat);
      bulb.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 2.2), RUNWAY.y + 0.55, z);
      g.add(bulb);
    }
  }
  // Windsock by the apron.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.6 }),
  );
  pole.position.set(26, RUNWAY.y + 3, 330);
  g.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a29, roughness: 0.8 }),
  );
  sock.rotation.z = Math.PI / 2.4;
  sock.position.set(27.8, RUNWAY.y + 5.8, 330);
  g.add(sock);
  return g;
}

function buildTrees(rand) {
  const g = new THREE.Group();
  const spots = [];
  let guard = 0;
  while (spots.length < 430 && guard++ < 6000) {
    const x = (rand() * 2 - 1) * 1550;
    const z = (rand() * 2 - 1) * 1550;
    const h = heightAt(x, z);
    if (h < 3 || h > 88) continue;
    if (rectOutsideDistance(x, z, -80, 80, -300, 660) < 12) continue;
    spots.push({ x, z, h, s: 0.8 + rand() * 0.9, r: rand() * Math.PI });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.45, 2.6, 5);
  const crownGeo = new THREE.ConeGeometry(2.5, 8.5, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4a2f, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f6134, roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  spots.forEach((t, i) => {
    e.set(0, t.r, 0);
    q.setFromEuler(e);
    sc.set(t.s, t.s, t.s);
    v.set(t.x, t.h + 1.2 * t.s, t.z);
    m.compose(v, q, sc);
    trunks.setMatrixAt(i, m);
    v.set(t.x, t.h + (2.6 + 4.2) * t.s, t.z);
    m.compose(v, q, sc);
    crowns.setMatrixAt(i, m);
  });
  crowns.castShadow = true;
  g.add(trunks, crowns);
  return g;
}

function buildTown(rand) {
  const g = new THREE.Group();
  const wallColors = [0xf3e9d2, 0xe8dcc3, 0xdfe8ea, 0xf0d9c8, 0xe6e0ef];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb5563c, roughness: 0.9, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const x = 560 + rand() * 260;
    const z = 470 + rand() * 240;
    const h = heightAt(x, z);
    if (h < 2) continue;
    const w = 9 + rand() * 7;
    const dpt = 8 + rand() * 6;
    const ht = 5 + rand() * 3.5;
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(w, ht, dpt),
      new THREE.MeshStandardMaterial({ color: wallColors[i % wallColors.length], roughness: 0.95 }),
    );
    walls.position.set(x, h + ht / 2, z);
    walls.rotation.y = rand() * Math.PI;
    walls.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, dpt) * 0.78, 3.6, 4), roofMat);
    roof.position.set(x, h + ht + 1.8, z);
    roof.rotation.y = walls.rotation.y + Math.PI / 4;
    roof.castShadow = true;
    g.add(walls, roof);
  }
  return g;
}

function buildLighthouse() {
  const g = new THREE.Group();
  const x = 1180;
  const z = -920;
  const h = Math.max(heightAt(x, z), 1);
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.4 - i * 0.35, 3.7 - i * 0.35, 5, 10), i % 2 ? red : white);
    band.position.set(x, h + 2.5 + i * 5, z);
    band.castShadow = true;
    g.add(band);
  }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc84d, emissiveIntensity: 2.6 }),
  );
  lamp.position.set(x, h + 21.5, z);
  g.add(lamp);
  return g;
}

function buildClouds(rand) {
  const g = new THREE.Group();
  // Basic material: clouds stay bright against the sky at any sun angle.
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
  for (let i = 0; i < 22; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const r = 14 + rand() * 22;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), mat);
      puff.position.set(j * 20 - puffs * 10 + rand() * 8, rand() * 5, rand() * 14 - 7);
      puff.scale.y = 0.38;
      cloud.add(puff);
    }
    cloud.position.set((rand() * 2 - 1) * 1900, 305 + rand() * 165, (rand() * 2 - 1) * 1900);
    cloud.userData.speed = 1.2 + rand() * 1.6;
    g.add(cloud);
  }
  return g;
}
