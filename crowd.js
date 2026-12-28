// Stage 4 of the candy world: a crowd of candy characters on wafer grandstands, waving their arms.
//   const crowd = createCrowd(scene, track, spotsU);   crowd.update(dt);
//   crowd.keepOut: circles the decor should leave empty.
// Everything is instanced; only arm and hand matrices change each frame.
import * as THREE from 'three';
import { ROAD_WIDTH } from './track.js';

const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, ...extra });
const COLORS = ['#ff3b4f', '#ff9a2e', '#ffd23e', '#6fdc5a', '#3fb4ff', '#b98bff', '#ff7fc0', '#ffffff', '#5fe0d0'];

// Body types: geometry, shoulder height, half width, eye height, front depth
function bodyTypes() {
  const gum = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  gum.scale(1, 1.6, 1);
  const bean = new THREE.CapsuleGeometry(0.75, 1.1, 6, 16);
  bean.translate(0, 1.3, 0);
  const wrapped = new THREE.SphereGeometry(1, 24, 16);
  wrapped.scale(1.05, 1, 0.9);
  wrapped.translate(0, 1.1, 0);
  const mallow = new THREE.CylinderGeometry(0.9, 0.9, 1.9, 24);
  mallow.translate(0, 0.95, 0);
  return [
    { geo: gum, shoulder: 0.9, half: 0.85, eye: 1.05, front: 0.62 },
    { geo: bean, shoulder: 1.5, half: 0.72, eye: 1.85, front: 0.62 },
    { geo: wrapped, shoulder: 1.2, half: 1.0, eye: 1.35, front: 0.72, wrapper: true },
    { geo: mallow, shoulder: 1.25, half: 0.88, eye: 1.4, front: 0.88 },
  ];
}

class Batch {
  constructor(geo, mat, max, parent) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.castShadow = true;
    this.n = 0;
    parent.add(this.mesh);
  }
  set(i, m, color) { this.mesh.setMatrixAt(i, m); if (color) this.mesh.setColorAt(i, color); }
  push(m, color) { this.set(this.n, m, color); return this.n++; }
  finish() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
}

// Wafer grandstand: `rows` steps rising away from the road, with a candy-cane rail in front.
function grandstand(group, length, rows) {
  const waf = document.createElement('canvas');
  waf.width = waf.height = 64;
  const g = waf.getContext('2d');
  g.fillStyle = '#e8b06a'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#b7783a'; g.lineWidth = 4;
  for (let i = 0; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
  const tex = new THREE.CanvasTexture(waf);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(length / 4, 1);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fff3e2', roughness: 0.7 });
  for (let r = 0; r < rows; r++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(length, 1.4 * (r + 1), 3), mat);
    step.position.set(0, 0.7 * (r + 1), -r * 3);
    step.castShadow = step.receiveShadow = true;
    group.add(step);
    const icing = new THREE.Mesh(new THREE.BoxGeometry(length, 0.25, 3.05), cream);
    icing.position.set(0, 1.4 * (r + 1) + 0.1, -r * 3);
    group.add(icing);
  }
  // Pink frosting roof on candy-cane poles
  const caneMat = glossy('#ffffff', { map: (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#e8243c';
    for (let i = -1; i < 3; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16 + 8, 0); x.lineTo(i * 16 + 40, 32); x.lineTo(i * 16 + 32, 32); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); t.colorSpace = THREE.SRGBColorSpace; return t;
  })() });
  const top = 1.4 * rows + 6;
  for (let k = -1; k <= 1; k += 2) for (const z of [1.2, -(rows - 1) * 3 - 1.2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, top), caneMat);
    pole.position.set(k * (length / 2 - 0.5), top / 2, z);
    group.add(pole);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 3, 0.8, rows * 3 + 4), glossy('#ff9cc4'));
  roof.position.set(0, top, -(rows - 1) * 1.5);
  roof.rotation.x = -0.08;
  roof.castShadow = true;
  group.add(roof);
  // scalloped drips along the roof front
  for (let x = -length / 2; x <= length / 2; x += 1.6) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glossy('#ff9cc4'));
    d.rotation.x = Math.PI;
    d.position.set(x, top - 0.3, 2.6);
    group.add(d);
  }
}

export function createCrowd(scene, track, spotsU) {
  const root = new THREE.Group();
  scene.add(root);
  const types = bodyTypes();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const MAX = 600;
  const bodies = types.map((t) => new Batch(t.geo, bodyMat, MAX, root));
  const wrapperGeo = new THREE.ConeGeometry(0.6, 0.9, 12);
  const wrappers = new Batch(wrapperGeo, bodyMat, MAX * 2, root);
  const eyeWhite = new Batch(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), MAX * 2, root);
  const pupils = new Batch(new THREE.SphereGeometry(0.12, 10, 6), new THREE.MeshStandardMaterial({ color: '#2a1018', roughness: 0.2 }), MAX * 2, root);
  const smileGeo = new THREE.TorusGeometry(0.22, 0.05, 6, 16, Math.PI);
  smileGeo.rotateZ(Math.PI);
  const smiles = new Batch(smileGeo, new THREE.MeshStandardMaterial({ color: '#7a1830' }), MAX, root);
  const armGeo = new THREE.CapsuleGeometry(0.13, 1.0, 4, 8);
  armGeo.translate(0, 0.6, 0);
  const arms = new Batch(armGeo, bodyMat, MAX * 2, root);
  const hands = new Batch(new THREE.SphereGeometry(0.24, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), MAX * 2, root);

  const people = [];
  const keepOut = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  let seed = 99;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (const [k, { u, side }] of spotsU.entries()) {
    const length = 44, rows = 4;
    const { position, tangent } = track.pointAt(u);
    const left = new THREE.Vector3(tangent.z, 0, -tangent.x).multiplyScalar(side);
    const stand = new THREE.Group();
    stand.position.copy(position).setY(0).addScaledVector(left, ROAD_WIDTH / 2 + 5);
    stand.lookAt(stand.position.clone().sub(left));   // local +z faces the road
    root.add(stand);
    grandstand(stand, length, rows);
    stand.updateMatrixWorld(true);
    keepOut.push({ x: stand.position.x - left.x * 6, z: stand.position.z - left.z * 6, r: length / 2 + 8 });
    keepOut.push({ x: stand.position.x + left.x * 6, z: stand.position.z + left.z * 6, r: length / 2 + 8 });
    for (let r = 0; r < rows; r++) for (let x = -length / 2 + 1.6; x < length / 2 - 1; x += 2.6 + rand() * 0.6) {
      const ti = Math.floor(rand() * types.length), t = types[ti];
      const color = new THREE.Color(COLORS[Math.floor(rand() * COLORS.length)]);
      const size = 0.85 + rand() * 0.3;
      const local = new THREE.Matrix4().compose(new THREE.Vector3(x, 1.4 * (r + 1) + 0.2, -r * 3 + (rand() - 0.5) * 0.6), q.setFromEuler(new THREE.Euler(0, (rand() - 0.5) * 0.5, 0)), new THREE.Vector3(size, size, size));
      const base = stand.matrixWorld.clone().multiply(local);
      const p = { base, t, color, phase: x * 0.25 + k, speed: 4 + rand() * 3, style: Math.floor(rand() * 3), bodyId: bodies[ti].push(base, color), ti };
      // face: eyes, pupils, smile (static)
      for (const s of [-1, 1]) {
        m.compose(new THREE.Vector3(s * 0.3, t.eye, t.front), q.identity(), one);
        eyeWhite.push(base.clone().multiply(m));
        m.compose(new THREE.Vector3(s * 0.3, t.eye, t.front + 0.15), q.identity(), one);
        pupils.push(base.clone().multiply(m));
        if (t.wrapper) {
          m.compose(new THREE.Vector3(s * 1.35, 1.1, 0), q.setFromEuler(new THREE.Euler(0, 0, s * Math.PI / 2)), one);
          wrappers.push(base.clone().multiply(m), color);
        }
      }
      m.compose(new THREE.Vector3(0, t.eye - 0.4, t.front - 0.02), q.identity(), one);
      smiles.push(base.clone().multiply(m));
      p.arm = [arms.push(base, color), arms.push(base, color)];
      p.hand = [hands.push(base), hands.push(base)];
      people.push(p);
    }
  }
  for (const b of [...bodies, wrappers, eyeWhite, pupils, smiles, arms, hands]) b.finish();
  smiles.mesh.castShadow = pupils.mesh.castShadow = eyeWhite.mesh.castShadow = false;

  let time = 0;
  const armLocal = new THREE.Matrix4(), handLocal = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3();
  function update(dt) {
    time += dt;
    for (const p of people) {
      const w = Math.sin(time * p.speed + p.phase);
      const hop = 0;
      for (const s of [0, 1]) {
        const sign = s ? 1 : -1;
        // style 0: both arms wave overhead; 1: one arm waves, the other cheers; 2: arms pump up and down
        let angle;
        if (p.style === 0) angle = sign * (-0.35 - 0.45 * w);
        else if (p.style === 1) angle = s ? -0.4 - 0.6 * w : 0.25;
        else angle = sign * (-0.2 - 1.0 * (0.5 + 0.5 * w));
        v.set(sign * p.t.half, p.t.shoulder + hop, 0);
        armLocal.compose(v, q.setFromEuler(e.set(0, 0, angle)), one);
        arms.mesh.setMatrixAt(p.arm[s], p.base.clone().multiply(armLocal));
        handLocal.makeTranslation(0, 1.25, 0);
        hands.mesh.setMatrixAt(p.hand[s], p.base.clone().multiply(armLocal).multiply(handLocal));
      }
    }
    for (const b of [arms, hands]) b.mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { group: root, update, keepOut, count: people.length };
}
