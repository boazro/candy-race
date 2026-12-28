// Candy Race: chocolate traffic cones set out in slaloms. Touching one knocks it flying and slows the car.
// createCones(scene, track, cars, { laneM }) -> { update(dt) }   (call after the items update: it steers the computer cars round them)
import * as THREE from 'three';

const SLALOMS = 4, PER_SLALOM = 7, GAP = 24;    // how many slaloms, cones in each, metres between cones
const HIT_SLOW = 0.55, BACK_AFTER = 8;          // speed kept after a hit, seconds until a knocked cone is put back

function coneMesh() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#4a2412', roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.5), dark);
  base.position.y = 0.09;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.6, 1.7, 24), dark);
  body.position.y = 1.03;
  g.add(base, body);
  // two white-chocolate stripes
  for (const [y, r1, r2] of [[0.75, 0.47, 0.52], [1.3, 0.3, 0.36]]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.02, r2 + 0.02, 0.22, 24), white);
    band.position.y = y;
    g.add(band);
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function createCones(scene, track, cars, { laneM = 6 } = {}) {
  const L = track.length;
  const ahead = (from, to) => ((((to - from) % 1) + 1.5) % 1 - 0.5) * L;
  const flat = (u) => Math.abs(track.pointAt(u).position.y) < 0.05;
  const clear = (u0) => {
    for (let m = -30; m <= PER_SLALOM * GAP + 30; m += 5) if (!flat(u0 + m / L)) return false;
    return Math.abs(ahead(track.bridgeU, u0)) > track.bridgeHalf + 40 && Math.abs(ahead(0, u0)) > 120; // away from the bridge and the start
  };

  const cones = [];
  for (let s = 0; s < SLALOMS; s++) {
    let u0 = (s + 0.5) / SLALOMS;
    for (let k = 0; k < 80 && !clear(u0); k++) u0 += 0.004;   // slide forward to a flat stretch
    if (!clear(u0)) continue;
    for (let c = 0; c < PER_SLALOM; c++) {
      const cone = { u: u0 + (c * GAP) / L, lane: c % 2 ? 0.45 : -0.45, mesh: coneMesh(), down: 0, fly: null };
      scene.add(cone.mesh);
      cones.push(cone);
    }
  }

  function stand(c) {
    const { position, tangent } = track.pointAt(c.u, c.lane);
    c.mesh.position.copy(position);
    c.mesh.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
  }
  cones.forEach(stand);

  function update(dt) {
    for (const c of cones) {
      if (c.down > 0) {
        c.down -= dt;
        if (c.fly) {   // tumbling away
          c.fly.v.y -= 30 * dt;
          c.mesh.position.addScaledVector(c.fly.v, dt);
          c.mesh.rotation.x += c.fly.spin * dt;
          if (c.mesh.position.y < c.fly.floor) { c.mesh.position.y = c.fly.floor; c.fly.v.set(0, 0, 0); c.fly.spin = 0; }
        }
        if (c.down <= 0) { c.fly = null; c.mesh.rotation.x = 0; stand(c); }
        continue;
      }
      for (const car of cars) {
        const d = car.userData;
        if (Math.abs(ahead(d.u, c.u)) > 2.8 || Math.abs(d.lane - c.lane) * laneM > 1.9) continue;
        // knocked over: flies forward and to the side, the car loses speed and shakes
        const { tangent } = track.pointAt(c.u);
        const side = new THREE.Vector3(tangent.z, 0, -tangent.x).multiplyScalar(Math.sign(c.lane - d.lane) || 1);
        c.fly = { v: tangent.clone().multiplyScalar(Math.max(d.speed, 5) * 0.6).addScaledVector(side, 6).setY(9), spin: 9, floor: c.mesh.position.y };
        c.down = BACK_AFTER;
        d.speed *= HIT_SLOW;
        d.wobble = 0.08;
        break;
      }
    }
    // computer drivers weave: if a standing cone is coming up in their lane, aim for the other side of it
    cars.forEach((car, i) => {
      if (i === 0) return;
      const d = car.userData;
      const next = cones.filter((c) => c.down <= 0).map((c) => ({ c, m: ahead(d.u, c.u) })).filter((o) => o.m > 0 && o.m < 30).sort((a, b) => a.m - b.m)[0];
      if (next && Math.abs(d.lane - next.c.lane) * laneM < 2.6) d.seek = next.c.lane > 0 ? next.c.lane - 0.95 : next.c.lane + 0.95;
    });
  }

  return { update, cones };
}
