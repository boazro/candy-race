// Stage 3 of the candy world: scattered dressing, all instanced so thousands stay cheap.
//   createDecor(scene, track, keepOut)   keepOut: [{ x, z, r }] circles to leave empty (landmarks)
// Lollipops, cotton-candy trees, gumdrops, candy canes, marshmallows, wafer stacks,
// rock-candy crystals, and glowing chevron arrows on the road.
import * as THREE from 'three';
import { ROAD_WIDTH, riverDistance, WORLD_RADIUS } from './track.js';

let seed = 12345;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, ...extra });

function canvasTexture(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const swirlTexture = (cols) => canvasTexture(256, 256, (g, w) => {
  const c = w / 2;
  for (let r = c; r > 0; r -= 2) {
    for (let i = 0; i < cols.length; i++) {
      g.fillStyle = cols[i];
      g.beginPath();
      const a0 = (i / cols.length) * Math.PI * 2 + r * 0.06;
      g.moveTo(c, c); g.arc(c, c, r, a0, a0 + (Math.PI * 2) / cols.length); g.fill();
    }
  }
});
const stripes = (a, b) => canvasTexture(64, 64, (g, w, h) => {
  g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = a;
  for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 80, h); g.lineTo(i * 32 + 64, h); g.fill(); }
}, true);

// Instanced helper: one geometry + material, many transforms (and optional colours).
class Batch {
  constructor(geometry, material, max) { this.mesh = new THREE.InstancedMesh(geometry, material, max); this.n = 0; this.mesh.castShadow = true; this.mesh.receiveShadow = true; }
  add(pos, rot, scale, color) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), scale);
    this.mesh.setMatrixAt(this.n, m);
    if (color) this.mesh.setColorAt(this.n, new THREE.Color(color));
    this.n++;
  }
  done(parent) { this.mesh.count = this.n; parent.add(this.mesh); }
}

export function createDecor(scene, track, keepOut = []) {
  const group = new THREE.Group();
  scene.add(group);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), E = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z);

  // Road samples for clearance checks (a coarse grid keeps it quick).
  const roadPts = [];
  for (let i = 0; i < 1000; i++) roadPts.push(track.pointAt(i / 1000).position);
  const cell = 40, grid = new Map();
  for (const p of roadPts) {
    const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    (grid.get(k) ?? grid.set(k, []).get(k)).push(p);
  }
  const roadDist = (x, z) => {
    let best = Infinity;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      for (const p of grid.get(`${cx + dx},${cz + dz}`) ?? []) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    }
    return best;
  };
  const free = (x, z, clear) =>
    roadDist(x, z) > ROAD_WIDTH / 2 + clear && riverDistance(x, z) > 16 + clear &&
    Math.hypot(x, z) < WORLD_RADIUS * 1.2 && keepOut.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + clear);
  // A spot near the road (most dressing hugs the track like in the picture), or anywhere.
  const spot = (near, clear) => {
    for (let t = 0; t < 30; t++) {
      let x, z;
      if (near) {
        const { position, tangent } = track.pointAt(rand());
        const side = rand() < 0.5 ? 1 : -1, off = ROAD_WIDTH / 2 + clear + 2 + rand() ** 2 * 70;
        x = position.x + tangent.z * off * side; z = position.z - tangent.x * off * side;
      } else {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * WORLD_RADIUS * 1.15;
        x = Math.cos(a) * r; z = Math.sin(a) * r;
      }
      if (free(x, z, clear)) return [x, z];
    }
    return null;
  };

  // ---- Lollipops: four swirl styles
  const popStyles = [['#ff4f7b', '#ffffff'], ['#3fc4ff', '#ffffff', '#ffd23e'], ['#ff9a2e', '#ffffff', '#ff4f7b', '#7be07b'], ['#b98bff', '#ffffff', '#ff86b4']];
  const discGeo = new THREE.CylinderGeometry(1, 1, 0.25, 40);
  discGeo.rotateX(Math.PI / 2);
  const pops = popStyles.map((c) => new Batch(discGeo, glossy('#ffffff', { map: swirlTexture(c) }), 120));
  const stickGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 8);
  stickGeo.translate(0, 0.5, 0);
  const sticks = new Batch(stickGeo, glossy('#ffffff', { roughness: 0.6 }), 480);
  for (let i = 0; i < 420; i++) {
    const s = spot(rand() < 0.8, 3);
    if (!s) continue;
    const size = 2 + rand() * 4, h = size * (2.2 + rand() * 1.5), yaw = rand() * Math.PI * 2;
    sticks.add(V(s[0], 0, s[1]), E(0, 0, (rand() - 0.5) * 0.15), V(size / 3, h, size / 3));
    pick(pops).add(V(s[0], h + size * 0.9, s[1]), E(0, yaw, 0), V(size, size, size));
  }

  // ---- Cotton-candy trees: a candy-stripe trunk and three fluffy puffs
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 1, 10);
  trunkGeo.translate(0, 0.5, 0);
  const trunkTex = stripes('#ff86b4', '#ffffff'); trunkTex.repeat.set(1, 4);
  const trunks = new Batch(trunkGeo, glossy('#ffffff', { map: trunkTex }), 400);
  const puffGeo = new THREE.SphereGeometry(1, 32, 20);
  // lumpy puff
  const pp = puffGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) { const v = V(pp.getX(i), pp.getY(i), pp.getZ(i)); v.multiplyScalar(1 + 0.07 * Math.sin(v.x * 5 + 1) * Math.cos(v.y * 4 + v.z * 4)); pp.setXYZ(i, v.x, v.y, v.z); }
  puffGeo.computeVertexNormals();
  const puffs = new Batch(puffGeo, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#ffffff') }), 1200);
  const fluff = ['#ffb3d6', '#b8e4ff', '#d9c2ff', '#c4f2de', '#fff0a8', '#ffc9e0'];
  for (let i = 0; i < 380; i++) {
    const s = spot(rand() < 0.55, 8);
    if (!s) continue;
    const k = 0.7 + rand() * 0.9, h = 10 * k, col = pick(fluff);
    trunks.add(V(s[0], 0, s[1]), E(), V(k * 1.3, h, k * 1.3));
    puffs.add(V(s[0], h + 4 * k, s[1]), E(rand(), rand(), 0), V(6 * k, 5.5 * k, 6 * k), col);
    puffs.add(V(s[0] + 3 * k, h + 1.5 * k, s[1] + rand() * 2), E(), V(4 * k, 3.6 * k, 4 * k), col);
    puffs.add(V(s[0] - 3 * k, h + 2 * k, s[1] - rand() * 2), E(), V(4.2 * k, 3.8 * k, 4.2 * k), col);
  }

  // ---- Gumdrops: sugared domes in every colour, close to the road
  const dropGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  dropGeo.scale(1, 1.25, 1);
  const drops = new Batch(dropGeo, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.65, clearcoat: 0.3, transparent: true, opacity: 0.95 }), 900);
  const gumCols = ['#ff3b4f', '#ff9a2e', '#ffd23e', '#6fdc5a', '#3fb4ff', '#b98bff', '#ff7fc0'];
  for (let i = 0; i < 850; i++) {
    const s = spot(rand() < 0.85, 1.5);
    if (!s) continue;
    const r = 0.8 + rand() * 2.4;
    drops.add(V(s[0], 0, s[1]), E(0, rand() * 6, 0), V(r, r, r), pick(gumCols));
  }

  // ---- Candy canes stuck in the ground
  const hook = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 6, 0), V(0, 8, 0), V(0.8, 9.3, 0), V(2, 9.3, 0), V(2.6, 8.4, 0), V(2.7, 7.4, 0)]);
  const caneTex = stripes('#e8243c', '#ffffff'); caneTex.repeat.set(10, 1);
  const canes = new Batch(new THREE.TubeGeometry(hook, 40, 0.38, 10), glossy('#ffffff', { map: caneTex }), 300);
  for (let i = 0; i < 260; i++) {
    const s = spot(rand() < 0.8, 2);
    if (!s) continue;
    const k = 0.6 + rand() * 0.9;
    canes.add(V(s[0], 0, s[1]), E((rand() - 0.5) * 0.2, rand() * 6, (rand() - 0.5) * 0.2), V(k, k, k));
  }

  // ---- Marshmallows lying about
  const mallow = new Batch(new THREE.CylinderGeometry(1, 1, 1.5, 24), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.8, sheen: 1 }), 500);
  for (let i = 0; i < 460; i++) {
    const s = spot(rand() < 0.75, 1.5);
    if (!s) continue;
    const r = 0.9 + rand() * 1.4, lie = rand() < 0.4;
    mallow.add(V(s[0], lie ? r : r * 0.75, s[1]), E(lie ? Math.PI / 2 : 0, rand() * 6, 0), V(r, r, r), pick(['#ffffff', '#fff5f8', '#ffd6e6', '#fff0f0']));
  }

  // ---- Wafer stacks (cream between wafers), clustered like the picture's corners
  const waf = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#e8b06a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b7783a'; g.lineWidth = 5;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  }, true);
  const wafers = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: waf, roughness: 0.85 }), 600);
  const creams = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#fff3e2', roughness: 0.7 }), 600);
  for (let i = 0; i < 70; i++) {
    const s = spot(rand() < 0.5, 12);
    if (!s) continue;
    for (let k = 0; k < 3 + Math.floor(rand() * 3); k++) {
      const w = 8 + rand() * 6, d = 4 + rand() * 3, yaw = rand() * 6;
      const x = s[0] + (rand() - 0.5) * 12, z = s[1] + (rand() - 0.5) * 12;
      const lean = rand() < 0.35 ? 1.2 : 0;
      for (let l = 0; l < 3; l++) {
        wafers.add(V(x, 0.6 + l * 1.6 + (lean ? w / 2 - 1 : 0), z), E(0, yaw, lean), V(w, 1.1, d));
        creams.add(V(x, 1.4 + l * 1.6 + (lean ? w / 2 - 1 : 0), z), E(0, yaw, lean), V(w * 0.97, 0.5, d * 0.97));
      }
    }
  }

  // ---- Rock-candy crystal clusters
  const crystalGeo = new THREE.OctahedronGeometry(1, 0);
  crystalGeo.scale(0.45, 1.6, 0.45);
  crystalGeo.translate(0, 1.2, 0);
  const crystals = new Batch(crystalGeo, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.6, thickness: 1, clearcoat: 1, emissive: '#ffffff', emissiveIntensity: 0.05 }), 700);
  for (let i = 0; i < 90; i++) {
    const s = spot(rand() < 0.6, 4);
    if (!s) continue;
    const col = pick(['#9fe3ff', '#c6a8ff', '#ffb3e6', '#a8ffe0']), k = 1 + rand() * 1.8;
    for (let c = 0; c < 6; c++) {
      crystals.add(V(s[0] + (rand() - 0.5) * 3 * k, 0, s[1] + (rand() - 0.5) * 3 * k), E((rand() - 0.5) * 0.9, rand() * 6, (rand() - 0.5) * 0.9), V(k, k * (0.6 + rand() * 0.8), k), col);
    }
  }

  // ---- Glowing chevrons on the road (future boost pads), yellow and cyan, only on flat ground
  const chev = new THREE.Shape();
  chev.moveTo(-3, 0); chev.lineTo(0, 2.2); chev.lineTo(3, 0); chev.lineTo(3, 1.3); chev.lineTo(0, 3.5); chev.lineTo(-3, 1.3); chev.closePath();
  const chevGeo = new THREE.ExtrudeGeometry(chev, { depth: 0.08, bevelEnabled: false });
  chevGeo.rotateX(-Math.PI / 2);
  const glowY = new Batch(chevGeo, new THREE.MeshStandardMaterial({ color: '#fff59a', emissive: '#ffd23e', emissiveIntensity: 1.6 }), 200);
  const glowC = new Batch(chevGeo, new THREE.MeshStandardMaterial({ color: '#c9f6ff', emissive: '#41d3ff', emissiveIntensity: 1.6 }), 200);
  const pads = [];
  const count = Math.floor(track.length / 170);
  for (let i = 1; i < count; i++) {
    const u = i / count;
    const lane = [-0.5, 0, 0.5][i % 3];
    const pts = [0, 4.5, 9].map((d) => track.pointAt(u + d / track.length, lane));
    if (pts.some((p) => Math.abs(p.position.y) > 0.05 || Math.abs(p.slope) > 0.01)) continue;
    if (keepOut.some((o) => Math.hypot(pts[0].position.x - o.x, pts[0].position.z - o.z) < o.r * 0.5)) continue;
    const batch = i % 2 ? glowY : glowC;
    for (const p of pts) batch.add(p.position.clone().setY(0.1), E(0, Math.atan2(p.tangent.x, p.tangent.z) + Math.PI, 0), V(1, 1, 1));
    pads.push({ u, lane });
  }

  for (const b of [...pops, sticks, trunks, puffs, drops, canes, mallow, wafers, creams, crystals, glowY, glowC]) b.done(group);
  glowY.mesh.castShadow = glowC.mesh.castShadow = false;
  return { group, pads };
}
