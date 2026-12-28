// Candy Race: candies that pop up on the road, get held over the driver's head and thrown with Space.
//   pink  - bubble gum: flies at the car ahead, inflates, sticks it in place for half a second
//   blue  - blue gum: flies straight, slows the car it hits for a few seconds
//   turbo - gummy with a lightning bolt: not held, driving into it gives 5 seconds of speed
// createItems(scene, track, cars, { laneM }) -> { update(dt, raceOn), use(i) }
// Car state lives in car.userData: u, lane, speed (read) and held, stuck, slow, boost (written here).
import * as THREE from 'three';

export const ITEMS = {
  pink: { name: 'מסטיק מתנפח', color: '#ff5fae' },
  blue: { name: 'מסטיק כחול', color: '#2f9bff' },
  turbo: { name: 'גומי טורבו', color: '#ffb020' },
};
const TYPES = Object.keys(ITEMS);
const STUCK = 0.5, SLOW = 3, BOOST = 5;               // seconds
const SPAWN_EVERY = [5, 5], MAX_ON_ROAD = 10;     // seconds between candies, how many at once
const THROW_SPEED = 45, THROW_RANGE = 270;            // m/s on top of the car's own speed, metres until it misses

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.3, ...extra });

function boltShape() {
  const s = new THREE.Shape();
  [[0.1, 0.6], [-0.3, 0], [0, 0], [-0.15, -0.6], [0.3, 0.1], [0, 0.1], [0.2, 0.6]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return s;
}
const boltGeo = new THREE.ExtrudeGeometry(boltShape(), { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06);
const ballGeo = new THREE.SphereGeometry(0.75, 24, 16);
const shineGeo = new THREE.SphereGeometry(0.2, 10, 8);

function makeCandy(type) {
  const g = new THREE.Group();
  if (type === 'turbo') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.5, 6, 16), mat('#ff8a1f', { transparent: true, opacity: 0.85, roughness: 0.15 }));
    const ears = [-0.32, 0.32].map((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), body.material); e.position.set(x, 0.75, 0); return e; });
    const bolt = new THREE.Mesh(boltGeo, mat('#fff200', { emissive: '#ffd000', emissiveIntensity: 0.8 }));
    bolt.position.z = 0.48;
    const bolt2 = bolt.clone(); bolt2.position.z = -0.48; bolt2.rotation.y = Math.PI;
    g.add(body, ...ears, bolt, bolt2);
  } else {
    const ball = new THREE.Mesh(ballGeo, mat(ITEMS[type].color));
    const shine = new THREE.Mesh(shineGeo, mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.4 }));
    shine.position.set(-0.3, 0.35, 0.5);
    g.add(ball, shine);
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function createItems(scene, track, cars, { laneM = 6 } = {}) {
  const L = track.length;
  const ahead = (from, to) => ((((to - from) % 1) + 1.5) % 1 - 0.5) * L;   // metres from u=from to u=to, signed
  const pickups = [], shots = [];
  let spawnIn = 1;

  // per-car extras: the held gum (placed in the raised hands by holdPose), a gum bubble
  cars.forEach((car) => {
    const d = car.userData;
    Object.assign(d, { held: null, holdTime: 0, stuck: 0, slow: 0, boost: 0, seek: null });
    d.heldMeshes = Object.fromEntries(['pink', 'blue'].map((t) => { const m = makeCandy(t); m.scale.setScalar(0.6); m.visible = false; car.add(m); return [t, m]; }));
    d.bubble = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 16), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.45, roughness: 0.1 }));
    d.bubble.position.y = 1.2; d.bubble.visible = false; car.add(d.bubble);
  });

  const flat = (u) => [-6, -3, 0, 3, 6].every((m) => Math.abs(track.pointAt(u + m / L).position.y) < 0.05)
    && Math.abs(ahead(track.bridgeU, u)) > track.bridgeHalf + 10;
  function spawn() {
    const lead = cars[0].userData.u;
    for (let k = 0; k < 10; k++) {
      // mostly just ahead of the player so one is always coming up; sometimes anywhere on the loop
      const u = Math.random() < 0.75 ? lead + (50 + Math.random() * 200) / L : Math.random();
      if (!flat(u)) continue;
      const type = TYPES[Math.floor(Math.random() * TYPES.length)];
      const mesh = makeCandy(type); mesh.scale.setScalar(1.3);
      scene.add(mesh);
      pickups.push({ type, u, lane: (Math.random() * 2 - 1) * 0.8, mesh, t: Math.random() * 6 });
      if (pickups.length > MAX_ON_ROAD) scene.remove(pickups.shift().mesh);
      return;
    }
  }

  function use(i) {
    const d = cars[i].userData, type = d.held;
    if (!type) return;
    d.held = null;
    const mesh = makeCandy(type); scene.add(mesh);
    shots.push({ type, owner: i, u: d.u + 3 / L, lane: d.lane, speed: Math.max(d.speed, 0) + THROW_SPEED, gone: 0, mesh });
  }

  function hit(car, type) {
    const d = car.userData;
    if (type === 'pink') { d.stuck = STUCK + 0.4; d.speed = 0; } // + a moment to pop the bubble
    else d.slow = SLOW;
  }

  function update(dt, raceOn) {
    if (raceOn && (spawnIn -= dt) <= 0) { spawn(); spawnIn = SPAWN_EVERY[0] + Math.random() * (SPAWN_EVERY[1] - SPAWN_EVERY[0]); }

    // candies on the road: spin, bob, get picked up by a car with empty hands
    for (let k = pickups.length - 1; k >= 0; k--) {
      const p = pickups[k];
      p.t += dt;
      const { position } = track.pointAt(p.u, p.lane);
      p.mesh.position.copy(position).y += 1.5 + Math.sin(p.t * 3) * 0.3;
      p.mesh.rotation.y = p.t * 2;
      const taker = cars.find((c) => (p.type === 'turbo' || !c.userData.held) && Math.abs(ahead(c.userData.u, p.u)) < 2.6 && Math.abs(c.userData.lane - p.lane) * laneM < 2.2);
      if (taker && p.type === 'turbo') { taker.userData.boost = BOOST; scene.remove(p.mesh); pickups.splice(k, 1); continue; }
      if (taker) { taker.userData.held = p.type; taker.userData.holdTime = 0; scene.remove(p.mesh); pickups.splice(k, 1); }
    }

    // thrown gum: flies along the road; pink homes in on the car ahead and inflates on the way
    for (let k = shots.length - 1; k >= 0; k--) {
      const s = shots[k], step = s.speed * dt;
      s.u += step / L; s.gone += step;
      if (s.type === 'pink') {
        const target = cars.filter((c, i) => i !== s.owner).map((c) => ({ c, m: ahead(s.u, c.userData.u) })).filter((o) => o.m > 0 && o.m < 120).sort((a, b) => a.m - b.m)[0];
        if (target) s.lane += THREE.MathUtils.clamp(target.c.userData.lane - s.lane, -dt * 1.5, dt * 1.5);
        s.mesh.scale.setScalar(0.8 + Math.min(1, s.gone / 60) * 1.4);
      }
      const { position } = track.pointAt(s.u, s.lane);
      s.mesh.position.copy(position).y += 1.3;
      s.mesh.rotation.x += dt * 10;
      const victim = cars.find((c, i) => i !== s.owner && Math.abs(ahead(s.u, c.userData.u)) < 2.8 && Math.abs(c.userData.lane - s.lane) * laneM < 2.2);
      if (victim) hit(victim, s.type);
      if (victim || s.gone > THROW_RANGE) { scene.remove(s.mesh); shots.splice(k, 1); }
    }

    cars.forEach((car, i) => {
      const d = car.userData;
      d.stuck = Math.max(0, d.stuck - dt); d.slow = Math.max(0, d.slow - dt); d.boost = Math.max(0, d.boost - dt);
      for (const t in d.heldMeshes) d.heldMeshes[t].visible = d.held === t;
      if (d.held) { d.holdTime += dt; d.heldMeshes[d.held].rotation.y += dt * 2; }
      d.bubble.visible = d.stuck > 0 || d.slow > 0;
      if (d.bubble.visible) {
        d.bubble.material.color.set(d.stuck > 0 ? ITEMS.pink.color : ITEMS.blue.color);
        d.bubble.scale.setScalar(d.stuck > 0 ? Math.min(1, d.stuck * 4) : 0.8 + Math.sin(d.slow * 12) * 0.05);
      }
      if (i === 0 || !raceOn) return;

      // computer drivers: steer for a candy ahead, throw when someone is in front, turbo after a moment
      const near = !d.held && pickups.map((p) => ({ p, m: ahead(d.u, p.u) })).filter((o) => o.m > 5 && o.m < 70).sort((a, b) => a.m - b.m)[0];
      d.seek = near ? near.p.lane : null;
      if (!d.held) return;
      const front = cars.some((c) => c !== car && ahead(d.u, c.userData.u) > 8 && ahead(d.u, c.userData.u) < 80
        && (d.held === 'pink' || Math.abs(c.userData.lane - d.lane) * laneM < 2));
      if ((front && d.holdTime > 0.8) || d.holdTime > 10) use(i);
    });
  }

  // after updateCar: bring the hands together straight up and put the gum between them
  const hand = new THREE.Vector3(), other = new THREE.Vector3();
  function holdPose(car) {
    const d = car.userData;
    if (!d.held) return;
    d.arms.forEach((arm, i) => { arm.rotation.x = -1.6; arm.rotation.y = (i ? 1 : -1) * 0.18; arm.scale.z = 2.6; });
    car.updateMatrixWorld(true);
    d.arms[0].localToWorld(hand.set(0, 0, 0.46)); d.arms[1].localToWorld(other.set(0, 0, 0.46));
    car.worldToLocal(hand.add(other).multiplyScalar(0.5));
    d.heldMeshes[d.held].position.copy(hand).y += 0.4;
  }

  return { update, use, holdPose };
}
