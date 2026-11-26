// The Zephyr: a cheerful single-prop mail plane built from primitives —
// tapered fuselage, high wing, glass canopy, fixed gear with fat tundra
// tyres, and a two-blade prop that spins with the engine.

import * as THREE from 'three';

const PAINT = 0xff7a29;   // mail-plane orange
const CREAM = 0xf6efdd;
const DARK = 0x22303c;

export function buildAircraft() {
  const plane = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: PAINT, roughness: 0.45, metalness: 0.15 });
  const cream = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.55, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.08, metalness: 0.55 });

  // Fuselage: a capsule stretched along Z, nose toward -Z.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.58, 4.1, 6, 12), paint);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  plane.add(body);

  // Belly fairing in cream, so she reads two-tone from below.
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 3.4, 4, 10), cream);
  belly.rotation.x = Math.PI / 2;
  belly.position.y = -0.22;
  belly.scale.set(0.82, 0.7, 1);
  plane.add(belly);

  // Glasshouse canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 10), glass);
  canopy.position.set(0, 0.48, -0.55);
  canopy.scale.set(0.92, 0.78, 1.7);
  plane.add(canopy);

  // High wing with cream tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.14, 1.2), paint);
  wing.position.set(0, 0.62, -0.35);
  wing.castShadow = true;
  plane.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 1.2), cream);
    tip.position.set(side * 3.85, 0.62, -0.35);
    plane.add(tip);
    // Wing struts down to the fuselage.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 5), dark);
    strut.position.set(side * 1.55, 0.18, -0.35);
    strut.rotation.z = side * 0.62;
    plane.add(strut);
  }

  // Tail feathers.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.11, 0.85), paint);
  tailplane.position.set(0, 0.18, 2.75);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.95), paint);
  fin.position.set(0, 0.62, 2.75);
  plane.add(fin);
  const rudderStripe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.95), cream);
  rudderStripe.position.set(0, 0.95, 2.75);
  plane.add(rudderStripe);

  // The mail satchel, strapped under the wing for all to see.
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.3), cream);
  satchel.position.set(0, -0.62, 0.4);
  plane.add(satchel);
  const satchelBand = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.57, 0.22), new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.7 }));
  satchelBand.position.copy(satchel.position);
  plane.add(satchelBand);

  // Fixed gear: two mains and a tail wheel, legs in dark steel.
  const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6);
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, dark);
    leg.position.set(side * 0.72, -0.85, -0.55);
    leg.rotation.z = side * 0.35;
    plane.add(leg);
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.9, -1.32, -0.55);
    wheel.castShadow = true;
    plane.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 10), dark);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.62, 2.8);
  plane.add(tailWheel);

  // Propeller: spinner cone plus a two-blade group the animator spins.
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 10), cream);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0, -2.95);
  plane.add(spinner);
  const prop = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(0.17, 2.7, 0.05);
  const blade = new THREE.Mesh(bladeGeo, dark);
  prop.add(blade);
  const bladeTipGeo = new THREE.BoxGeometry(0.18, 0.4, 0.055);
  for (const side of [-1, 1]) {
    const tipB = new THREE.Mesh(bladeTipGeo, new THREE.MeshBasicMaterial({ color: 0xffca3d }));
    tipB.position.y = side * 1.2;
    prop.add(tipB);
  }
  prop.position.set(0, 0, -2.78);
  plane.add(prop);

  // Navigation lights: red left, green right, white tail.
  const navGeo = new THREE.SphereGeometry(0.09, 6, 5);
  const navL = new THREE.Mesh(navGeo, new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xff2222, emissiveIntensity: 2.4 }));
  navL.position.set(-4.32, 0.62, -0.35);
  const navR = new THREE.Mesh(navGeo, new THREE.MeshStandardMaterial({ color: 0x44ff77, emissive: 0x22dd55, emissiveIntensity: 2.4 }));
  navR.position.set(4.32, 0.62, -0.35);
  plane.add(navL, navR);

  return { group: plane, prop };
}

// Spin the prop with engine effort and wobble the whole airframe a little
// with speed, so she feels alive rather than modelled.
export function animateAircraft(parts, s, t, dt) {
  parts.prop.rotation.z -= dt * (3.5 + s.throttle * 58 + s.speed * 0.12);
  parts.group.position.y += Math.sin(t * 31) * 0.004 * (s.speed / 60);
}
