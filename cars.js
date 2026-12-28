// The four candy cars. Forward is +Z, the ground is y = 0, a car is about 4 units long.
//   const car = createCar('gummy');  scene.add(car);
//   updateCar(car, dt, { speed, steer, cheer });   // speed: units/s, steer: -1..1 (positive = left)
import * as THREE from 'three';

export const CARS = [
  { id: 'gummy',  name: 'גומי ספלאש', color: '#e01f30', player: true },
  { id: 'pistachio', name: 'דובי דובאי', color: '#74832a', player: false },
  { id: 'fox',    name: 'שולי בין', color: '#dc1f2c', player: false },
  { id: 'toffee', name: 'שוקולד קרנבל', color: '#ff7300', player: false },
];

const WHEEL_R = 0.5;
const candy = (color, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, ...extra });

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const ball = (r) => new THREE.SphereGeometry(r, 32, 24);

function roundedBox(w, h, d, r = 0.08) {
  const b = Math.min(r, w / 2.1, h / 2.1, d / 2.1);
  const s = new THREE.Shape();
  const x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4,
  });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}

function discTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function drawSwirl(g, colors, twist, R = 135) {
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    for (let r = 0; r <= R; r += 2) {
      const a = (i / n) * Math.PI * 2 + (r / R) * twist;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (let r = R; r >= 0; r -= 2) {
      const a = ((i + 1.03) / n) * Math.PI * 2 + (r / R) * twist;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fillStyle = colors[i];
    g.fill();
  }
}

function addWheels(car, texture, tireColor, {
  track = 1.02, backTrack = track, front = 1.2, back = -1.2, frontR = WHEEL_R, backR = WHEEL_R,
  tube = 0.2, width = 1.9, tread = false, hub,   // tube: tire thickness as a share of the radius
} = {}) {
  const tire = candy(tireColor, { roughness: 0.5, clearcoat: 0.4 });
  const face = candy('#ffffff', { map: texture });
  car.userData.wheels = [];
  car.userData.steering = [];
  for (const z of [front, back]) for (const side of [-1, 1]) {
    const R = z === front ? frontR : backR, t = R * tube, half = t * width;
    const pivot = new THREE.Group();
    pivot.position.set(side * (z === front ? track : backTrack), R, z);
    const spin = new THREE.Group();
    spin.userData.radius = R;
    pivot.add(spin);
    const rim = add(spin, new THREE.TorusGeometry(R - t, t, 16, 40), tire);
    rim.rotation.y = Math.PI / 2;
    rim.scale.z = width;
    const disc = add(spin, new THREE.CylinderGeometry(R - t * 0.8, R - t * 0.8, half * 2, 40), [tire, face, face]);
    disc.rotation.z = -Math.PI / 2;
    if (hub) hub(spin, side, half, R);
    else add(spin, ball(R * 0.18), candy('#ffffff'), side * half, 0, 0);
    if (tread) addTread(spin, tire, R, half);
    car.add(pivot);
    car.userData.wheels.push(spin);
    if (z === front) car.userData.steering.push(pivot);
  }
}

// Chevron grooves around the tire.
function addTread(spin, material, R, half) {
  const n = 20, m = new THREE.InstancedMesh(roundedBox(half * 0.95, 0.07, 0.07, 0.02), material, n * 2);
  const o = new THREE.Object3D();
  o.rotation.order = 'XYZ';
  for (let i = 0; i < n * 2; i++) {
    const s = i % 2 ? 1 : -1, a = (Math.floor(i / 2) / n) * Math.PI * 2;
    o.position.set(s * half * 0.42, Math.cos(a) * (R - 0.025), Math.sin(a) * (R - 0.025));
    o.rotation.set(a, s * 0.55, -s * 0.22);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.castShadow = true;
  spin.add(m);
}

// Seats a driver: body, head and two arms that hold the wheel (or go up to cheer).
function addDriver(car, { y, z, limb, torso, hand, wheelColor = '#ffffff', buildHead }) {
  const driver = new THREE.Group();
  driver.position.set(0, y, z);
  car.add(driver);
  add(driver, new THREE.CapsuleGeometry(0.29, 0.3, 8, 20), torso ?? limb, 0, 0.1, 0);

  const head = new THREE.Group();
  head.position.y = 0.72;
  driver.add(head);
  buildHead(head);

  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3, 0.27, 0.04);
    const upper = add(arm, new THREE.CapsuleGeometry(0.075, 0.36, 6, 12), limb, 0, 0, 0.22);
    upper.rotation.x = Math.PI / 2;
    add(arm, ball(0.115), hand ?? limb, 0, 0, 0.46);
    driver.add(arm);
    return arm;
  });

  const wheel = new THREE.Group();
  wheel.position.set(0, 0.2, 0.56);
  wheel.rotation.x = -0.35;
  add(wheel, new THREE.TorusGeometry(0.24, 0.045, 12, 32), candy(wheelColor));
  add(wheel, roundedBox(0.44, 0.06, 0.05, 0.02), candy('#ff4f6d'));
  driver.add(wheel);
  Object.assign(car.userData, { driver, head, arms, steeringWheel: wheel });
}

// Diagonal candy-cane stripes on a tube that follows `points`.
function caneTube(parent, points, radius, colors, { closed = false, stripe = 0.13 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), w = 128 / colors.length;
  for (let k = -colors.length; k < colors.length; k++) {
    g.fillStyle = colors[(k + colors.length) % colors.length];
    g.beginPath();
    g.moveTo(k * w, 0); g.lineTo((k + 1) * w + 1, 0);
    g.lineTo((k + 1) * w + 129, 128); g.lineTo(k * w + 128, 128);
    g.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.x = Math.max(1, Math.round(curve.getLength() / (stripe * colors.length)));
  return add(parent, new THREE.TubeGeometry(curve, 64, radius, 16, closed), candy('#ffffff', { map }));
}

// ---- Shared parts for the detailed racers ----

// The hull is one surface: z runs along the car, angle 0 is straight up, +PI/2 is the +X side.
function makeHull(car, radiusAt) {
  const on = (z, angle, lift = 0) => {
    const r = radiusAt(z) + lift;
    return [Math.sin(angle) * r * 1.1, 0.68 - 0.06 * z + Math.cos(angle) * r * 0.92, z];
  };
  // Lays a flat geometry on the hull; `map` turns its x, y into [z, angle].
  const wrap = (geometry, material, map, lift = 0) => {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...on(...map(p.getX(i), p.getY(i)), lift));
    geometry.computeVertexNormals();
    material.side = THREE.DoubleSide;
    return add(car, geometry, material);
  };
  const section = (from, to, material, ease = (u) => u) =>
    wrap(new THREE.PlaneGeometry(1, 1, 36, 64), material,
      (x, y) => [from + (to - from) * ease(x + 0.5), Math.PI + y * Math.PI * 2]);
  const tube = (points, radius, material, closed = false, segments = 48) => add(car, new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), segments, radius, 12, closed), material);
  return { radiusAt, on, wrap, section, tube };
}

// The plump round-nosed hull, from z = 2.2 to z = -2.
function makeRoundHull(car, material) {
  const TIP = 2.2, WIDEST = -0.35, TAIL = -2;
  const hull = makeHull(car, (z) => z >= WIDEST
    ? 0.84 * Math.sqrt(Math.max(0, 1 - ((z - WIDEST) / (TIP - WIDEST)) ** 2.4))
    : 0.84 * Math.sqrt(Math.max(0, 1 - ((WIDEST - z) / (WIDEST - TAIL)) ** 3.2)));
  hull.section(TIP, WIDEST, material, (u) => u * u);
  hull.section(WIDEST, TAIL, material, (u) => 1 - (1 - u) ** 2);
  return hull;
}

// Glowing headlight pods on the sides of the nose.
function addPods(car, [x, y, z], color, ring = '#ffffff') {
  for (const s of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(s * x, y, z);
    pod.rotation.y = s * 0.12;
    const shell = add(pod, new THREE.SphereGeometry(0.19, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), candy(color));
    shell.rotation.x = -Math.PI / 2;
    shell.scale.y = 1.5;
    add(pod, new THREE.TorusGeometry(0.18, 0.036, 12, 36), candy(ring));
    add(pod, ball(0.165), candy('#fff0a0', { emissive: '#ffd23e', emissiveIntensity: 0.8 })).scale.z = 0.45;
    car.add(pod);
  }
}

function addCaneStruts(car) {
  for (const s of [-1, 1]) caneTube(car, [[s * 0.45, 1.2, -1.6], [s * 0.45, 1.6, -1.66], [s * 0.45, 1.96, -1.72]], 0.095, ['#f0344f', '#ffffff']);
}

// Point on the cockpit's edge at angle t (k > 1 is outside it), as [z, angle] on the hull.
const cockpitEdge = (t, k = 1) => [-0.12 + Math.cos(t) * 0.62 * k, Math.sin(t) * 0.72 * k];

function addCockpit(car, hull, rimMaterial, rimRadius) {
  const brown = candy('#4a2413', { roughness: 0.5 });
  hull.wrap(new THREE.RingGeometry(0.001, 1, 48, 8), brown,
    (x, y) => cockpitEdge(Math.atan2(y, x), Math.hypot(x, y)), 0.015);
  hull.tube(Array.from({ length: 40 }, (_, i) => hull.on(...cockpitEdge((i / 40) * Math.PI * 2), 0.02)), rimRadius, rimMaterial, true);
  add(car, roundedBox(0.72, 0.62, 0.16, 0.07), brown, 0, 1.6, -0.62).rotation.x = -0.15;
  addWindscreen(car);
}

function addWindscreen(car) {
  const glass = new THREE.MeshPhysicalMaterial({ color: '#fff1ea', transparent: true, opacity: 0.38, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  add(car, new THREE.CylinderGeometry(0.3, 0.48, 0.32, 32, 1, true, -1, 2), glass, 0, 1.42, 0.08).castShadow = false;
}

// A round picture on both sides of the hull.
function addBadge(hull, map, lift = 0.02) {
  for (const s of [-1, 1]) {
    hull.wrap(new THREE.RingGeometry(0.001, 1, 48, 6), candy('#ffffff', { map }),
      (x, y) => [0.12 - s * x * 0.27, s * (1.62 - (y * 0.27) / 0.75)], lift);
  }
}

function addNumber(hull, text, color) {
  addBadge(hull, discTexture((g) => {
    g.fillStyle = '#fff'; g.fillRect(-128, -128, 256, 256);
    g.fillStyle = color; g.beginPath(); g.arc(0, 0, 108, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '900 128px "Arial Rounded MT Bold", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 8);
  }));
}

// Candy-cane exhausts, roll hoops and smoke puffs.
function addPipes(car, colors = ['#f0344f', '#ffffff', '#ff8a1f', '#ffffff'], hoops = true) {
  car.userData.puffs = [];
  for (const s of [-1, 1]) {
    caneTube(car, [[0.72, 0.42, 0.62], [0.96, 0.36, 0.4], [1.02, 0.42, -0.05], [1.0, 0.78, -0.42], [0.98, 1.22, -0.8], [0.98, 1.42, -1.5], [1.0, 1.55, -2.1]]
      .map(([x, y, z]) => [s * x, y, z]), 0.075, colors);
    if (hoops) caneTube(car, [[0.2, 1.4, -0.75], [0.2, 1.8, -0.8], [0.2, 1.95, -1.02], [0.2, 1.8, -1.24], [0.2, 1.35, -1.3]]
      .map(([x, y, z]) => [s * x, y, z]), 0.055, ['#f0344f', '#ffffff']);
    for (let i = 0; i < 3; i++) {
      const puff = add(car, ball(0.11), candy('#ffffff', { roughness: 0.9, clearcoat: 0 }));
      puff.userData = { x: s, phase: i / 3 };
      car.userData.puffs.push(puff);
    }
  }
}

function addWing(car, { y, z, width, depth, plate, tilt }, blade, ends) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  g.rotation.x = tilt;
  add(g, roundedBox(width, 0.09, depth, 0.04), blade);
  for (const s of [-1, 1]) add(g, roundedBox(0.13, plate, depth + 0.14, 0.06), ends, s * width / 2, 0.02, 0);
  car.add(g);
  return g;
}
const FRONT_WING = { y: 0.33, z: 1.95, width: 1.9, depth: 0.4, plate: 0.24, tilt: 0.05 };
const BACK_WING = { y: 2.0, z: -1.75, width: 2.1, depth: 0.6, plate: 0.36, tilt: 0.14 };

// Big licorice tires; `texture` is the rim, `hub` can replace the plain hub cap.
function addRacerWheels(car, texture, axleColor, hub) {
  addWheels(car, texture, '#1f1d1d', { front: 1.12, back: -1.2, track: 1.12, backTrack: 1.3, frontR: 0.48, backR: 0.62, tube: 0.36, width: 1.15, tread: true, hub });
  for (const [y, z, w] of [[0.48, 1.12, 2.1], [0.62, -1.2, 2.4]]) {
    add(car, new THREE.CylinderGeometry(0.06, 0.06, w, 14), candy(axleColor), 0, y, z).rotation.z = Math.PI / 2;
  }
}

// Open-face helmet with goggles pushed up on it. stripes: [x, tube radius, widening, color]
function addHelmet(head, { R, open, trim, stripes, color = '#d92b2b', goggles = '#ff8a1f' }) {
  const shell = candy(color, { side: THREE.DoubleSide }), cy = 0.08;
  add(head, new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.4), shell, 0, cy, 0);
  add(head, new THREE.SphereGeometry(R, 40, 16, Math.PI / 2 + open, Math.PI * 2 - 2 * open, Math.PI * 0.4, Math.PI * 0.32), shell, 0, cy, 0);
  const edge = (a, t) => new THREE.Vector3(Math.sin(a) * Math.sin(t) * R, cy + Math.cos(t) * R, Math.cos(a) * Math.sin(t) * R);
  const top = Math.PI * 0.4, low = Math.PI * 0.72, line = [];
  for (let i = 0; i <= 5; i++) line.push(edge(-open, low + ((top - low) * i) / 5));
  for (let i = 1; i <= 10; i++) line.push(edge(-open + (2 * open * i) / 10, top));
  for (let i = 1; i <= 5; i++) line.push(edge(open, top + ((low - top) * i) / 5));
  for (let i = 1; i < 16; i++) line.push(edge(open + ((2 * Math.PI - 2 * open) * i) / 16, low));
  add(head, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, true), 120, 0.04, 10, true), candy(trim));
  for (const [x, tubeR, wide, color] of stripes) {
    const band = add(head, new THREE.TorusGeometry(Math.sqrt(R * R - x * x) - 0.012, tubeR, 10, 48, Math.PI * 0.88), candy(color), x, cy, 0);
    band.rotation.y = Math.PI / 2;
    band.scale.z = wide;
  }
  const strap = add(head, new THREE.TorusGeometry(R * 0.877, 0.045, 10, 48), candy('#4a2413', { roughness: 0.5 }), 0, cy + R * 0.49, 0);
  strap.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.17, cy + R * 0.526, R * 0.877);
    eye.rotation.set(-0.5, s * 0.3, 0);
    add(eye, new THREE.TorusGeometry(0.125, 0.035, 12, 30), candy(goggles)).scale.x = 1.15;
    add(eye, ball(0.12), candy('#ffd9d2', { roughness: 0.05 })).scale.set(1.15, 1, 0.3);
    head.add(eye);
  }
}

function addScarf(head, wool = ['#ff8a1f', '#ffffff']) {
  caneTube(head, Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6) * 0.34, -0.38, Math.sin(i * Math.PI / 6) * 0.34 + 0.04]), 0.085, wool, { closed: true });
  caneTube(head, [[0.25, -0.38, -0.2], [0.42, -0.34, -0.42], [0.5, -0.4, -0.62], [0.6, -0.34, -0.8]], 0.075, wool);
}

function addSmallEyes(head, z, dark, x = 0.15, y = 0.05) {
  for (const s of [-1, 1]) {
    add(head, ball(0.065), dark, s * x, y, z).scale.set(0.85, 1.15, 0.5);
    add(head, ball(0.02), candy('#ffffff'), s * x + 0.02, y + 0.035, z + 0.033);
    add(head, new THREE.CapsuleGeometry(0.014, 0.07, 4, 8), dark, s * x, y + 0.115, z).rotation.z = Math.PI / 2 - s * 0.25;
  }
}

function addOpenMouth(head, y, z, r, dark) {
  const half = new THREE.Shape().absarc(0, 0, r, Math.PI, Math.PI * 2);
  add(head, new THREE.ExtrudeGeometry(half, { depth: 0.02, bevelEnabled: false, curveSegments: 24 }), dark, 0, y, z - 0.01);
  add(head, ball(r * 0.45), candy('#ff6f61'), 0, y - r * 0.64, z + 0.005).scale.set(1, 0.55, 0.3);
}

// ---- The racers ----

// Red gummy racer with a pink gummy bear, number 08, after the user's own design.
function buildGummy(car) {
  const jelly = candy('#e01f30', { roughness: 0.12, emissive: '#8a0014', emissiveIntensity: 0.35 });
  const lemon = candy('#ffd21f', { roughness: 0.1, emissive: '#b87800', emissiveIntensity: 0.3, transparent: true, opacity: 0.88 });
  const white = candy('#ffffff');

  const TIP = 2.2, TAIL = -2;
  const hull = makeRoundHull(car, jelly);
  addCockpit(car, hull, jelly, 0.06);
  addNumber(hull, '08', '#e8962e');

  // Hood stripe: lemon jelly with a white icing outline, rounded at the nose.
  const halfWidth = (z) => (0.27 - 0.06 * (z - 0.5)) * (z > 1.45 ? Math.sqrt(Math.max(0, 1 - ((z - 1.45) / 0.2) ** 2)) : 1);
  const stripeAt = (z, side) => [z, (side * halfWidth(z)) / hull.radiusAt(z)];
  hull.wrap(new THREE.PlaneGeometry(1, 1, 60, 10), candy('#f5b21c'), (x, y) => stripeAt(1.075 + x * 1.15, y * 2), 0.012);
  const outline = [];
  for (let i = 0; i <= 14; i++) outline.push(hull.on(...stripeAt(0.5 + (0.95 * i) / 14, -1), 0.015));
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI, z = 1.45 + Math.sin(a) * 0.2;
    outline.push(hull.on(z, (-Math.cos(a) * (0.27 - 0.06 * (z - 0.5))) / hull.radiusAt(z), 0.015));
  }
  for (let i = 14; i >= 0; i--) outline.push(hull.on(...stripeAt(0.5 + (0.95 * i) / 14, 1), 0.015));
  hull.tube(outline, 0.032, white, false, 160);

  // Sugar speckles all over the jelly, except on the cockpit, stripe and numbers.
  const colors = ['#ffd23e', '#ff9d2e', '#5fb8ff', '#7ddc5a', '#ff9ec4', '#fff3d6'].map((c) => new THREE.Color(c));
  const spots = [];
  for (let i = 0; i < 420; i++) {
    const z = TAIL + 0.12 + ((i * 0.618034) % 1) * (TIP - TAIL - 0.3), a = (((i * 0.754878) % 1) * 2 - 1) * 2.3;
    const inCockpit = Math.hypot((z + 0.12) / 0.62, a / 0.72) < 1.15;
    const inStripe = z > 0.4 && z < 1.72 && Math.abs(a) * hull.radiusAt(z) < 0.33;
    const inNumber = Math.hypot(z - 0.12, (Math.abs(a) - 1.62) * 0.8) < 0.33;
    if (!inCockpit && !inStripe && !inNumber) spots.push([z, a]);
  }
  const speckles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), candy('#ffffff'), spots.length);
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 0, 1);
  spots.forEach(([z, a], i) => {
    o.position.set(...hull.on(z, a));
    o.quaternion.setFromUnitVectors(up, new THREE.Vector3(Math.sin(a), Math.cos(a), 0));
    const k = 0.013 + (i % 4) * 0.004;
    o.scale.set(k * 1.5, k, 0.008);
    o.updateMatrix();
    speckles.setMatrixAt(i, o.matrix);
    speckles.setColorAt(i, colors[i % colors.length]);
  });
  car.add(speckles);

  addPods(car, hull.on(1.42, 1, 0.1), '#ffc21f');
  addPipes(car);
  addWing(car, FRONT_WING, jelly, jelly);
  addWing(car, BACK_WING, lemon, lemon);
  addCaneStruts(car);

  // Jelly beans inside the rims.
  const rim = discTexture((g) => {
    g.fillStyle = '#ef4a4a'; g.fillRect(-128, -128, 256, 256);
    g.fillStyle = '#a81626'; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill();
  });
  const beans = ['#ff7a2e', '#ffcf2e', '#2f9be0', '#ec2f6b', '#6cc832', '#9b45d6'];
  addRacerWheels(car, rim, '#f3c6cb', (spin, side, half, R) => {
    add(spin, ball(R * 0.15), candy('#f0502e'), side * half, 0, 0);
    beans.forEach((color, i) => {
      const a = (i / 6) * Math.PI * 2;
      const bean = add(spin, ball(R * 0.15), candy(color), side * half, Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36);
      bean.rotation.x = a;
      bean.scale.y = 1.2;
    });
  });

  const pink = candy('#f5609f', { roughness: 0.12, emissive: '#b01858', emissiveIntensity: 0.22 });
  addDriver(car, { y: 1.42, z: -0.22, limb: pink, hand: white, wheelColor: '#1f1d1d', buildHead(head) {
    const dark = candy('#3a1710');
    add(head, ball(0.45), pink, 0, 0, 0.03).scale.set(1, 0.95, 0.95);
    add(head, ball(0.2), candy('#ffe3cf', { roughness: 0.4 }), 0, -0.12, 0.36).scale.set(1.1, 0.85, 0.7);
    add(head, ball(0.06), dark, 0, -0.03, 0.49).scale.set(1.3, 0.85, 0.7);
    addSmallEyes(head, 0.43, dark, 0.18, 0.08);
    addOpenMouth(head, -0.12, 0.505, 0.075, dark);
    addHelmet(head, { R: 0.55, open: 0.95, trim: '#b81d24', stripes: [[0, 0.035, 3.4, '#fff6e2']] });
    for (const s of [-1, 1]) {
      add(head, ball(0.17), pink, s * 0.42, 0.5, -0.05).scale.z = 0.6;
      add(head, ball(0.1), candy('#ffb3d3'), s * 0.42, 0.5, 0.04).scale.z = 0.4;
    }
    addScarf(head);
  } });
}

// Candy-cane racer with a fox, after the user's own design.
function buildFox(car) {
  const red = candy('#dc1f2c', { roughness: 0.12, emissive: '#7a0010', emissiveIntensity: 0.3 });
  const white = candy('#fff8f0'), RED = '#e0242f', WHITE = '#ffffff';
  const hull = makeRoundHull(car, red);

  // White bands spiral around the hull; the slope makes them meet under the car.
  const PITCH = 0.785, slope = (2 * PITCH) / (Math.PI * 2);
  for (let i = 0; i < 6; i++) {
    hull.wrap(new THREE.PlaneGeometry(1, 1, 8, 96), white, (x, y) => {
      const a = y * Math.PI * 2;
      return [THREE.MathUtils.clamp(1.2 - i * PITCH - slope * a + x * 0.24, -1.99, 2.19), a];
    }, 0.008);
  }
  addCockpit(car, hull, red, 0.06);

  // Peppermints on the sides and in the rims.
  const stripes = Array.from({ length: 20 }, (_, i) => (i % 2 ? WHITE : RED));
  addBadge(hull, discTexture((g) => drawSwirl(g, stripes, 1.1)), 0.045);
  for (const s of [-1, 1]) hull.tube(Array.from({ length: 32 }, (_, i) => {
    const t = (i / 32) * Math.PI * 2;
    return hull.on(0.12 + Math.cos(t) * 0.27, s * (1.62 + (Math.sin(t) * 0.27) / 0.75), 0.02);
  }), 0.035, red, true, 96);
  addRacerWheels(car, discTexture((g) => {
    g.fillStyle = RED; g.fillRect(-128, -128, 256, 256);
    drawSwirl(g, stripes, 0.9, 104);
  }), '#f3c6cb', (spin, side, half, R) => add(spin, ball(R * 0.16), red, side * half, 0, 0).scale.x = 0.6);

  addPods(car, hull.on(1.42, 1, 0.1), RED);
  addPipes(car, [RED, WHITE], false);
  const jelly = candy('#ee2b30', { roughness: 0.08, emissive: '#a00010', emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });
  addWing(car, FRONT_WING, jelly, jelly);
  addWing(car, BACK_WING, jelly, jelly);
  addCaneStruts(car);

  const orange = candy('#f5821f', { roughness: 0.3 }), cream = candy('#fff0dc', { roughness: 0.4 });
  const dark = candy('#3a1c12');
  addDriver(car, { y: 1.42, z: -0.22, limb: orange, hand: candy(WHITE), wheelColor: '#1f1d1d', buildHead(head) {
    add(head, ball(0.45), orange, 0, 0, 0.03).scale.set(1.02, 0.95, 0.95);
    // Cream cheeks with a pointed tuft on each side, and a small snout.
    for (const s of [-1, 1]) {
      add(head, ball(0.25), cream, s * 0.17, -0.17, 0.26).scale.set(1.05, 0.75, 0.75);
      const tuft = add(head, new THREE.ConeGeometry(0.11, 0.26, 20), cream, s * 0.42, -0.15, 0.32);
      tuft.rotation.z = -s * 1.35;
      tuft.scale.z = 0.6;
      add(head, ball(0.06), candy('#ff9d86'), s * 0.27, -0.1, 0.425).scale.z = 0.3;
      // Ears stand through the helmet.
      const ear = new THREE.Group();
      ear.position.set(s * 0.33, 0.66, -0.05);
      ear.rotation.z = -s * 0.22;
      add(ear, new THREE.ConeGeometry(0.18, 0.46, 28), orange).scale.z = 0.55;
      add(ear, new THREE.ConeGeometry(0.085, 0.205, 28), dark, 0, 0.14, 0).scale.z = 0.6;
      add(ear, new THREE.ConeGeometry(0.115, 0.3, 28), cream, 0, -0.04, 0.05).scale.z = 0.5;
      head.add(ear);
    }
    add(head, ball(0.15), cream, 0, -0.1, 0.41).scale.set(1.05, 0.75, 0.75);
    add(head, ball(0.05), dark, 0, -0.03, 0.52).scale.set(1.25, 0.85, 0.7);
    addSmallEyes(head, 0.435, dark, 0.18, 0.09);
    addOpenMouth(head, -0.13, 0.515, 0.07, dark);
    addHelmet(head, { R: 0.55, open: 0.95, trim: '#b81d24', stripes: [[0, 0.035, 3.4, '#fff6e2']] });
    addScarf(head, [RED, WHITE]);
  } });
  add(car.userData.driver, ball(0.23), cream, 0, 0.1, 0.12).scale.set(0.9, 1.3, 0.85);

  // Bushy tail: a tube that swells and tapers, with a zigzag cream tip.
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.12, 0.25, -0.1], [0.24, 0.5, -0.1], [0.3, 0.75, 0], [0.42, 0.95, 0.06]].map((p) => new THREE.Vector3(...p)));
  const RINGS = 80, SIDES = 28, g = new THREE.TubeGeometry(curve, RINGS, 1, SIDES);
  const p = g.attributes.position, colors = [], v = new THREE.Vector3();
  const fur = new THREE.Color('#f5821f'), tip = new THREE.Color('#fff0dc');
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS, center = curve.getPointAt(t);
    const r = 0.25 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.75 + 0.002;
    for (let j = 0; j <= SIDES; j++) {
      const k = i * (SIDES + 1) + j;
      v.fromBufferAttribute(p, k).sub(center).multiplyScalar(r).add(center);
      p.setXYZ(k, v.x, v.y, v.z);
      const zigzag = Math.abs(((j / SIDES) * 7) % 1 - 0.5) * 0.18;
      (t > 0.55 + zigzag ? tip : fur).toArray(colors, k * 3);
    }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const tail = new THREE.Group();
  tail.position.set(0.12, 1.32, -0.98);
  add(tail, g, candy('#ffffff', { vertexColors: true, roughness: 0.4 }));
  car.add(tail);
  car.userData.tail = tail;
}

// Candy-corn racer with a toffee driver, number 24, after the user's own design.
function buildToffee(car) {
  const cream = candy('#fff6e2'), yellow = candy('#ffca18');
  const toffee = candy('#b8621b', { roughness: 0.3 }), caramel = candy('#a6501a', { roughness: 0.15 });

  const TIP = 2.25, SEAM = -0.35, TAIL = -2;
  const hull = makeHull(car, (z) => z >= SEAM
    ? 0.84 * (Math.max(0, TIP - z) / (TIP - SEAM)) ** 0.55
    : 0.84 * Math.sqrt(Math.max(0, 1 - ((SEAM - z) / (SEAM - TAIL)) ** 3.2)));
  hull.section(TIP, 1.2, cream, (u) => u * u);
  hull.section(1.2, SEAM, candy('#ff7300'));
  hull.section(SEAM, TAIL, yellow, (u) => 1 - (1 - u) ** 2);
  addCockpit(car, hull, caramel, 0.075);

  // How far the caramel has run at angle t: a wavy edge with a few long drops.
  const drops = [[0.45, 0.14], [0.98, 0.36], [1.42, 0.16], [1.85, 0.5], [2.3, 0.18], [2.75, 0.26]];
  const edgeAt = (t) => {
    const a = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
    return 1.16 + drops.reduce((sum, [at, len]) => sum + len * Math.exp(-(((a - at) / 0.13) ** 4)), 0);
  };
  hull.wrap(new THREE.RingGeometry(1, 2, 220, 10), caramel, (x, y) => {
    const t = Math.atan2(y, x);
    return cockpitEdge(t, 1 + (Math.hypot(x, y) - 1) * (edgeAt(t) - 1));
  }, 0.03);
  hull.tube(Array.from({ length: 220 }, (_, i) => {
    const t = (i / 220) * Math.PI * 2;
    return hull.on(...cockpitEdge(t, edgeAt(t)), 0.008);
  }), 0.036, caramel, true, 440);

  // Hood stripes, caramel swirls and the number.
  for (const s of [-1, 1]) {
    hull.wrap(new THREE.PlaneGeometry(1, 1, 24, 6), candy('#ffffff'), (x, y) => [0.92 + x * 0.55, s * 0.17 + y * 0.14], 0.012);
    for (const [z, a, size] of [[0.93, 0.85, 0.15], [0.62, 1.35, 0.14]]) {
      hull.tube(Array.from({ length: 30 }, (_, i) => {
        const t = i * 0.42, k = size * (0.12 + (0.88 * i) / 29);
        return hull.on(z + Math.cos(t) * k, s * (a + (Math.sin(t) * k) / hull.radiusAt(z)), 0.01);
      }), 0.02, caramel);
    }
  }
  addNumber(hull, '24', '#a6501a');
  addPipes(car);

  addWing(car, FRONT_WING, toffee, yellow);
  const back = addWing(car, BACK_WING, toffee, yellow);
  for (const s of [-1, 1]) {
    add(back, roundedBox(0.12, 0.1, 0.62, 0.03), cream, s * 0.14, 0.012, 0);
    add(car, roundedBox(0.13, 0.7, 0.22, 0.05), toffee, s * 0.45, 1.6, -1.66).rotation.x = -0.15;
  }

  addRacerWheels(car, discTexture((g) => {
    g.fillStyle = '#fff6e2'; g.fillRect(-128, -128, 256, 256);
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 12; i++) {
      g.fillStyle = (i + ring) % 2 ? '#ff7a1a' : '#ffcf2e';
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, ring ? 62 : 104, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6); g.fill();
    }
  }), '#e63946');

  addDriver(car, { y: 1.42, z: -0.22, limb: toffee, hand: candy('#ffffff'), wheelColor: '#1f1d1d', buildHead(head) {
    const dark = candy('#2a1008'), z = 0.415;
    add(head, roundedBox(0.72, 0.74, 0.62, 0.15), toffee, 0, 0, 0.1);
    addSmallEyes(head, z, dark);
    for (const s of [-1, 1]) add(head, ball(0.06), candy('#ff6f61'), s * 0.25, -0.06, z).scale.z = 0.3;
    addOpenMouth(head, -0.06, z, 0.11, dark);
    addHelmet(head, { R: 0.57, open: 0.92, trim: '#fff6e2', stripes: [[0, 0.035, 3, '#ffca18'], [-0.15, 0.03, 1, '#fff6e2'], [0.15, 0.03, 1, '#fff6e2']] });
    addScarf(head);
  } });
}

// Repeatable "random" number in 0..1, so the car looks the same every time.
const rnd = (i, k = 0) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

// Many small copies of one shape; place(o, i) positions each one.
function scatter(parent, geometry, material, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count), o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    place(o, i);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}

// One square of a chocolate bar: sloped sides, flat top at y = h.
function chocolateSquare(w, d, h) {
  const b = Math.min(w, d) * 0.17, s = new THREE.Shape(), x = w / 2 - b, y = d / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: h, bevelSize: b, bevelSegments: 3 });
  g.rotateX(-Math.PI / 2);
  return g;
}

// Pistachio chocolate-bar racer with a white bear cub, after the user's own design.
function buildPistachio(car) {
  const green = candy('#74832a', { roughness: 0.3, clearcoat: 0.7 });
  const cream = candy('#93a83a', { roughness: 0.15 });
  const brown = candy('#6b371c', { roughness: 0.32, clearcoat: 0.7 }), leather = candy('#4a2216', { roughness: 0.45, clearcoat: 0.4 });
  const crumb = candy('#dd9c34', { roughness: 0.7, clearcoat: 0.1 });
  const gold = new THREE.MeshStandardMaterial({ color: '#f0b840', metalness: 0.8, roughness: 0.3 });
  const nut = candy('#b5c93a', { roughness: 0.5, clearcoat: 0.3 });

  // A bar of squares, with optional chocolate drizzle, pistachio bits and gold leaf on top.
  const bar = (parent, cols, rows, w, d, y, material, { h = 0.08, drizzle = 0, nuts = 0, leaf = 0 } = {}) => {
    const cw = w / cols, cd = d / rows, square = chocolateSquare(cw * 0.96, cd * 0.96, h);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      add(parent, square, material, (c - (cols - 1) / 2) * cw, y, (r - (rows - 1) / 2) * cd);
    }
    // A random spot on the flat top of some square.
    const spot = (i, k) => [
      (Math.floor(rnd(i, k) * cols) - (cols - 1) / 2 + (rnd(i, k + 1) - 0.5) * 0.5) * cw, y + h + 0.012,
      (Math.floor(rnd(i, k + 2) * rows) - (rows - 1) / 2 + (rnd(i, k + 3) - 0.5) * 0.5) * cd];
    if (drizzle) scatter(parent, new THREE.CapsuleGeometry(0.014, cw * 0.55, 4, 8), brown, drizzle, (o, i) => {
      const n = (i * 5) % (cols * rows);
      o.position.set((n % cols - (cols - 1) / 2) * cw, y + h + 0.012, (Math.floor(n / cols) - (rows - 1) / 2) * cd);
      o.rotation.set(0, (rnd(i, 9) - 0.5) * 0.9, Math.PI / 2);
    });
    if (nuts) scatter(parent, new THREE.TetrahedronGeometry(0.034), nut, nuts, (o, i) => {
      o.position.set(...spot(i, 1));
      o.rotation.set(rnd(i, 5) * 6, rnd(i, 6) * 6, 0);
      o.scale.setScalar(0.6 + rnd(i, 7) * 0.7);
    });
    if (leaf) scatter(parent, new THREE.CircleGeometry(0.045, 5), gold, leaf, (o, i) => {
      o.position.set(...spot(i, 11));
      o.rotation.set(-Math.PI / 2, 0, rnd(i, 15) * 6);
      o.scale.set(0.5 + rnd(i, 16), 0.4 + rnd(i, 17) * 0.6, 1);
    });
  };
  // Crispy golden shreds between two points.
  const shreds = (parent, a, b, count, spread = 0.04) => scatter(parent, new THREE.CapsuleGeometry(0.012, 0.09, 3, 6), crumb, count, (o, i) => {
    const t = rnd(i, 1);
    o.position.set(...a.map((v, k) => v + (b[k] - v) * t + (rnd(i, k + 2) - 0.5) * spread));
    o.rotation.set(rnd(i, 6) * 6, rnd(i, 7) * 6, rnd(i, 8) * 6);
  });
  const drip = (parent, x, y, z, length, material) => {
    const r = 0.035 + length * 0.05;
    add(parent, new THREE.CapsuleGeometry(r * 0.9, length, 6, 12), material, x, y - length / 2, z);
    add(parent, ball(r), material, x, y - length, z);
  };

  // Hood, tilted down towards the nose.
  const hood = new THREE.Group();
  hood.position.set(0, 0.76, 1.27);
  hood.rotation.x = 0.08;
  car.add(hood);
  add(hood, roundedBox(1.36, 0.66, 1.48, 0.09), green);
  add(hood, roundedBox(1.4, 0.05, 1.46, 0.02), crumb, 0, 0.33, 0);
  bar(hood, 3, 4, 1.38, 1.46, 0.35, green, { drizzle: 9, nuts: 34, leaf: 6 });
  for (const s of [-1, 1]) {
    shreds(hood, [s * 0.7, 0.33, -0.7], [s * 0.7, 0.33, 0.7], 90);
    shreds(hood, [s * 0.69, 0.3, -0.72], [s * 0.69, -0.25, -0.72], 50);
    [[-0.45, 0.12, brown], [-0.32, 0.2, brown], [-0.18, 0.1, brown], [0.1, 0.1, cream], [0.3, 0.16, cream], [0.52, 0.09, cream]]
      .forEach(([z, length, material]) => drip(hood, s * 0.685, 0.32, z, length, material));
  }
  // Grille: a bitten-open mouth with crispy filling and pistachio cream.
  add(hood, roundedBox(0.86, 0.3, 0.08, 0.035), leather, 0, 0.06, 0.73);
  add(hood, roundedBox(0.76, 0.2, 0.08, 0.03), crumb, 0, 0.06, 0.75);
  shreds(hood, [-0.36, 0.06, 0.79], [0.36, 0.06, 0.79], 90, 0.12);
  add(hood, new THREE.CapsuleGeometry(0.045, 0.66, 6, 14), cream, 0, 0.13, 0.8).rotation.z = Math.PI / 2;
  [[-0.28, 0.1], [-0.13, 0.17], [0.04, 0.09], [0.2, 0.2], [0.31, 0.08]].forEach(([x, length]) => drip(hood, x, 0.13, 0.81, length, cream));

  // Open cabin with chocolate-bar doors.
  add(car, roundedBox(1.6, 0.76, 1.35, 0.05), leather, 0, 0.7, -0.08);
  add(car, roundedBox(1.72, 1.0, 0.16, 0.05), green, 0, 0.8, 0.54);
  for (const s of [-1, 1]) {
    add(car, roundedBox(0.16, 1.0, 1.4, 0.05), green, s * 0.79, 0.8, -0.08);
    const door = new THREE.Group();
    door.position.set(s * 0.86, 0.79, -0.08);
    door.rotation.z = -s * Math.PI / 2;
    car.add(door);
    bar(door, 2, 3, 0.94, 1.36, 0, green, { h: 0.06, leaf: 9 });
    // Gold cocoa medal.
    const medal = new THREE.Group();
    medal.position.set(s * 0.96, 0.9, 0.12);
    medal.rotation.y = s * Math.PI / 2;
    add(medal, new THREE.CylinderGeometry(0.24, 0.24, 0.07, 40), gold).rotation.x = Math.PI / 2;
    add(medal, new THREE.TorusGeometry(0.23, 0.025, 10, 40), gold, 0, 0, 0.035);
    add(medal, new THREE.TorusGeometry(0.165, 0.01, 8, 40), gold, 0, 0, 0.038);
    const bean = add(medal, ball(0.1), gold, 0, 0, 0.035);
    bean.scale.set(0.55, 1.15, 0.35);
    bean.rotation.z = -0.6;
    car.add(medal);
  }
  const rounded = (v) => Math.sign(v) * Math.abs(v) ** 0.4;
  const loop = Array.from({ length: 56 }, (_, i) => {
    const t = (i / 56) * Math.PI * 2;
    return new THREE.Vector3(rounded(Math.cos(t)) * 0.76, 1.31, -0.08 + rounded(Math.sin(t)) * 0.6);
  });
  add(car, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 160, 0.055, 12, true), leather);
  for (const x of [-0.42, 0, 0.42]) add(car, roundedBox(0.44, 0.62, 0.2, 0.09), leather, x, 1.42, -0.68).rotation.x = -0.12;
  addWindscreen(car);

  // Rear deck: a filled bar with the filling showing.
  add(car, roundedBox(1.62, 0.98, 1.24, 0.09), green, 0, 0.84, -1.4);
  add(car, roundedBox(1.62, 0.09, 1.22, 0.03), crumb, 0, 1.36, -1.4);
  add(car, roundedBox(1.6, 0.1, 1.2, 0.04), green, 0, 1.44, -1.4);
  bar(car.children.at(-1), 4, 3, 1.58, 1.18, 0.04, green, { drizzle: 8, nuts: 30, leaf: 4 });
  for (const s of [-1, 1]) {
    shreds(car, [s * 0.82, 1.36, -0.82], [s * 0.82, 1.36, -1.98], 90, 0.05);
    for (const [z, length] of [[-0.9, 0.14], [-1.1, 0.07], [-1.35, 0.16], [-1.6, 0.09], [-1.85, 0.14]]) drip(car, s * 0.815, 1.35, z, length, cream);
  }
  shreds(car, [-0.78, 1.36, -2.02], [0.78, 1.36, -2.02], 90, 0.05);

  // Wings made of chocolate bars, on wafer struts.
  const front = addWing(car, FRONT_WING, brown, brown);
  bar(front, 4, 1, 1.76, 0.4, 0.04, brown, { leaf: 14 });
  add(front, new THREE.CapsuleGeometry(0.03, 1.7, 6, 12), cream, 0, -0.03, 0.2).rotation.z = Math.PI / 2;
  for (let i = 0; i < 9; i++) drip(front, -0.78 + i * 0.195, -0.03, 0.205, 0.02 + rnd(i) * 0.06, cream);
  const back = addWing(car, BACK_WING, green, green);
  bar(back, 4, 1, 1.94, 0.6, 0.04, green, { h: 0.09, nuts: 26 });
  add(back, roundedBox(1.92, 0.05, 0.62, 0.02), crumb, 0, -0.06, 0);
  shreds(back, [-0.95, -0.06, 0.31], [0.95, -0.06, 0.31], 110);
  const waffle = discTexture((g) => {
    g.fillStyle = '#d99b52'; g.fillRect(-128, -128, 256, 256);
    g.strokeStyle = '#9c6227'; g.lineWidth = 34; g.strokeRect(-128, -128, 256, 256);
  });
  waffle.wrapS = waffle.wrapT = THREE.RepeatWrapping;
  waffle.repeat.set(14, 14);
  for (const s of [-1, 1]) add(car, roundedBox(0.22, 0.6, 0.12, 0.02), candy('#ffffff', { map: waffle, roughness: 0.6, clearcoat: 0.1 }), s * 0.45, 1.68, -1.66).rotation.x = -0.15;

  addPods(car, [0.74, 0.92, 1.76], '#74832a', '#e8ac38');
  addPipes(car, ['#5d2f18', '#f0d2a0'], false);
  const swirl = Array.from({ length: 20 }, (_, i) => (i % 2 ? '#e3b04b' : '#74832a'));
  addRacerWheels(car, discTexture((g) => {
    g.fillStyle = '#d99f35'; g.fillRect(-128, -128, 256, 256);
    drawSwirl(g, swirl, 0.9, 104);
  }), '#a5662f', (spin, side, half, R) => {
    add(spin, ball(R * 0.17), gold, side * half, 0, 0).scale.x = 0.6;
    add(spin, new THREE.TorusGeometry(R * 0.62, R * 0.035, 8, 40), gold, side * half, 0, 0).rotation.y = Math.PI / 2;
  });

  const fur = candy('#eef0f2', { roughness: 0.75, clearcoat: 0 }), grey = candy('#aab0ba', { roughness: 0.75, clearcoat: 0 });
  addDriver(car, { y: 1.42, z: -0.22, limb: fur, hand: candy('#ffffff'), wheelColor: '#2b1a14', buildHead(head) {
    const dark = candy('#1d1512');
    add(head, ball(0.45), fur, 0, 0, 0.03).scale.set(1.04, 0.95, 0.95);
    for (const s of [-1, 1]) {
      const patch = add(head, ball(0.15), grey, s * 0.2, 0.08, 0.35);
      patch.scale.set(0.95, 1.15, 0.5);
      patch.rotation.z = s * 0.5;
      add(head, ball(0.18), fur, s * 0.42, 0.5, -0.05).scale.z = 0.6;
      add(head, ball(0.11), grey, s * 0.42, 0.5, 0.045).scale.z = 0.4;
    }
    add(head, ball(0.18), candy('#ffffff', { roughness: 0.6, clearcoat: 0 }), 0, -0.12, 0.37).scale.set(1.15, 0.8, 0.7);
    add(head, ball(0.055), dark, 0, -0.04, 0.495).scale.set(1.3, 0.85, 0.7);
    addSmallEyes(head, 0.435, dark, 0.18, 0.08);
    addOpenMouth(head, -0.13, 0.5, 0.075, dark);
    addHelmet(head, { R: 0.55, open: 0.95, color: '#74832a', trim: '#59681d', goggles: '#e8ac38', stripes: [[0, 0.035, 3.4, '#e3b04b']] });
    addScarf(head, ['#d9a23a', '#ffffff']);
  } });
}

const BUILDERS = { gummy: buildGummy, pistachio: buildPistachio, fox: buildFox, toffee: buildToffee };

export function createCar(id) {
  const car = new THREE.Group();
  car.name = id;
  car.userData.time = Math.random() * 10;
  BUILDERS[id](car);
  car.userData.armPose = 0;
  updateCar(car, 0);
  return car;
}

export function updateCar(car, dt, { speed = 0, steer = 0, cheer = false } = {}) {
  const u = car.userData;
  u.time += dt;
  for (const w of u.wheels) w.rotation.x += (speed / w.userData.radius) * dt;
  for (const p of u.steering) p.rotation.y = steer * 0.45;
  for (const puff of u.puffs ?? []) {
    const k = (u.time * 1.4 + puff.userData.phase) % 1;
    puff.visible = speed > 0;
    puff.position.set(puff.userData.x, 1.6 + k * 0.35, -2.2 - k * 0.8);
    puff.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 0.9);
  }
  if (u.tail) u.tail.rotation.z = Math.sin(u.time * (speed ? 7 : 2.5)) * 0.08 + steer * 0.15;
  u.steeringWheel.rotation.z = -steer * 0.9;
  u.head.rotation.z = -steer * 0.18 + Math.sin(u.time * 3) * 0.03;
  u.head.position.y = 0.72 + Math.sin(u.time * (speed ? 14 : 3)) * 0.015;
  u.armPose += ((cheer ? 1 : 0) - u.armPose) * Math.min(1, dt * 9);
  u.arms.forEach((arm, i) => {
    const side = i ? 1 : -1;
    const wave = Math.sin(u.time * 11 + i) * 0.25;
    arm.rotation.x = -0.05 - u.armPose * 1.45 + side * steer * 0.2 * (1 - u.armPose);
    arm.rotation.y = side * (-0.22 * (1 - u.armPose) + (0.75 + wave) * u.armPose);
    arm.scale.z = 1 + 0.5 * u.armPose;
  });
}
