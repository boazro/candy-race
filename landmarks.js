// Stage 2 of the candy world: the big landmarks from the reference picture.
//   const landmarks = createLandmarks(scene, track);   landmarks.update(dt);
//   landmarks.spots: { arch, cake, castle, wheel } world positions, for camera shortcuts.
import * as THREE from 'three';
import { ROAD_WIDTH } from './track.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
const glossy = (color, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, ...extra });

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
const caneTexture = (a = '#e8243c', b = '#ffffff') => canvasTexture(64, 64, (g, w, h) => {
  g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.fillStyle = a;
  for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + 64, h); g.lineTo(i * 32 + 64, h); g.fill(); }
}, true);
const waffleTexture = () => canvasTexture(128, 128, (g, w, h) => {
  g.fillStyle = '#dda060'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#a8662e'; g.lineWidth = 7;
  for (let i = 0; i <= w; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
  }
}, true);

function shadowed(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

// Place a group on the road at u, `offset` units to the left of the centre line, facing along the track.
function onTrack(track, u, offset = 0) {
  const { position, tangent } = track.pointAt(u);
  const side = new THREE.Vector3(tangent.z, 0, -tangent.x);
  const g = new THREE.Group();
  g.position.copy(position).addScaledVector(side, offset);
  g.rotation.y = Math.atan2(tangent.x, tangent.z);
  return g;
}

function sprinkles(parent, count, place) {
  const colors = ['#ff4f7b', '#3fc4ff', '#ffd23e', '#7be07b', '#b98bff', '#ffffff'];
  const geo = new THREE.CapsuleGeometry(0.12, 0.45, 2, 6);
  const mats = colors.map((c) => glossy(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const meshes = mats.map((mat) => new THREE.InstancedMesh(geo, mat, Math.ceil(count / mats.length)));
  const used = meshes.map(() => 0);
  for (let i = 0; i < count; i++) {
    const k = i % mats.length, p = place(i);
    e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    m.compose(p, q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    meshes[k].setMatrixAt(used[k]++, m);
  }
  meshes.forEach((mesh, k) => { mesh.count = used[k]; parent.add(mesh); });
}

// ---------- Donut start arch ----------
function buildArch(track) {
  const g = onTrack(track, 0.004);
  const half = ROAD_WIDTH / 2 + 2;
  const cane = caneTexture();
  cane.repeat.set(14, 1);
  const pts = [[-half, -0.5], [-half - 0.6, 8], [-half + 2.5, 14.5], [-4, 17], [4, 17], [half - 2.5, 14.5], [half + 0.6, 8], [half, -0.5]]
    .map(([x, y]) => new THREE.Vector3(x, y, 0));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 1, 16), glossy('#ffffff', { map: cane })));
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 1, 24), glossy('#3fb7c9'));
    foot.position.set(s * half, 0.3, 0);
    g.add(foot);
  }
  // Donut: dough ring with pink icing on both faces, sprinkles on the front.
  const donut = new THREE.Group();
  donut.position.set(0, 21.5, 0);
  const dough = new THREE.Mesh(new THREE.TorusGeometry(4.6, 2.3, 24, 48), std('#e0a35e', { roughness: 0.75 }));
  dough.scale.z = 0.85;
  donut.add(dough);
  for (const s of [-1, 1]) {
    const icing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 2.15, 24, 48), glossy('#ff86b4'));
    icing.scale.z = 0.55;
    icing.position.z = s * 0.75;
    donut.add(icing);
    sprinkles(donut, 70, () => {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3.3;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, s * (1.75 + Math.sin(((r - 4.6) / 2.3) * 1.2 + 1.57) * 0.3));
    });
  }
  g.add(donut);
  // Timer board hanging under the donut
  const board = new THREE.Group();
  board.position.set(0, 13.2, 0);
  board.add(new THREE.Mesh(new THREE.BoxGeometry(11, 3, 0.8), glossy('#2b8fa0')));
  const timer = canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = '#10202a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff9a2e'; c.font = 'bold 96px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('00:00.00', w / 2, h / 2 + 4);
  });
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.3), std('#ffffff', { map: timer, emissive: '#ffffff', emissiveMap: timer, emissiveIntensity: 0.9 }));
    face.position.z = s * 0.41;
    face.rotation.y = s < 0 ? Math.PI : 0;
    board.add(face);
  }
  g.add(board);
  // Checkered flags on both sides
  const check = canvasTexture(64, 48, (c) => { for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 16, y * 16, 16, 16); } });
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 12), std('#dddddd', { metalness: 0.6 }));
    pole.position.set(s * (half + 4.5), 6, 1.5);
    pole.rotation.z = -s * 0.12;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(4, 3, 8, 1), std('#fff', { map: check, side: THREE.DoubleSide }));
    flag.position.set(-s * 2, 4.8, 0);
    pole.add(flag);
    g.add(pole);
    g.userData.flags = [...(g.userData.flags ?? []), flag];
  }
  return shadowed(g);
}

// ---------- Giant birthday cake; the road runs through a tunnel in its bottom tier ----------
// Built at a base size and scaled up by CAKE_SCALE, so the tunnel is cut in base units.
const CAKE_SCALE = 3;

// Vertical cake wall (radius r, height h) with arched openings where the road (local z axis) passes.
function wallWithTunnel(r, h, tunnelR, material) {
  const seg = 320, rows = 48, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, y = (j / rows) * h;
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
    uv.push(i / seg * 8, j / rows);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = ((i + 0.5) / seg) * Math.PI * 2, y = ((j + 0.5) / rows) * h, x = Math.sin(a) * r;
    if (Math.abs(x) < tunnelR && y < Math.sqrt(tunnelR * tunnelR - x * x)) continue;
    const k = j * (seg + 1) + i;
    idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function buildCake(track, u) {
  const root = onTrack(track, u);
  const cake = new THREE.Group();
  cake.scale.setScalar(CAKE_SCALE);
  root.add(cake);
  const sponge = std('#e7b06e', { roughness: 0.8, side: THREE.DoubleSide });
  const cream = glossy('#fff6ea', { roughness: 0.35 });
  const berry = glossy('#e8243c');
  const tunnelR = (ROAD_WIDTH / 2 + 7) / CAKE_SCALE;
  const tiers = [[27, 10], [21, 9], [15, 8], [10, 7]];
  let y = 0;
  tiers.forEach(([r, h], ti) => {
    if (ti === 0) {
      cake.add(wallWithTunnel(r, h, tunnelR, sponge));
      // Tunnel lining: a sponge vault running right through, with cream rims at both mouths
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(tunnelR, tunnelR, r * 2, 40, 1, true, Math.PI / 2, Math.PI), sponge);
      vault.rotation.x = Math.PI / 2;
      cake.add(vault);
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(tunnelR, 0.45, 12, 40, Math.PI), cream);
        rim.position.z = s * (r - 0.2);
        cake.add(rim);
      }
      // Warm lights along the tunnel ceiling
      const bulb = std('#fff3c4', { emissive: '#ffcf6a', emissiveIntensity: 1.6 });
      for (let z = -r + 3; z < r - 2; z += 4) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), bulb);
        l.position.set(0, tunnelR - 0.3, z);
        cake.add(l);
      }
    } else {
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64, 1, true), sponge);
      tier.position.y = y + h / 2;
      cake.add(tier);
    }
    const filling = new THREE.Mesh(new THREE.TorusGeometry(r + 0.05, 0.4, 8, 96), cream);
    filling.rotation.x = Math.PI / 2;
    filling.position.y = y + h * 0.55;
    cake.add(filling);
    y += h;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.4, r + 0.4, 1.2, 64), cream);
    top.position.y = y;
    cake.add(top);
    const drips = Math.round(r * 1.1);
    for (let i = 0; i < drips; i++) {
      const a = (i / drips) * Math.PI * 2, len = 1.5 + ((i * 7) % 5) * 0.6;
      const x = Math.cos(a) * (r + 0.25);
      if (ti === 0 && Math.abs(x) < tunnelR + 1) continue; // keep the tunnel mouths clear
      const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, len, 4, 8), cream);
      d.position.set(x, y - len / 2 - 0.4, Math.sin(a) * (r + 0.25));
      cake.add(d);
    }
    const berries = Math.round(r * 0.55);
    for (let i = 0; i < berries; i++) {
      const a = (i / berries) * Math.PI * 2 + ti;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), berry);
      b.scale.y = 1.25;
      b.position.set(Math.cos(a) * (r - 1.6), y + 1.4, Math.sin(a) * (r - 1.6));
      cake.add(b);
    }
  });
  const candle = std('#ffffff', { map: caneTexture('#ff7fb0', '#fff7d6') });
  const flame = std('#ffcf4a', { emissive: '#ff9a1f', emissiveIntensity: 2 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6, 12), candle);
    c.position.set(Math.cos(a) * 6, y + 3.6, Math.sin(a) * 6);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), flame);
    f.scale.y = 1.8;
    f.position.y = 4;
    c.add(f);
    cake.add(c);
  }
  sprinkles(cake, 700, () => {
    const t = Math.floor(Math.random() * tiers.length);
    const [r] = tiers[t];
    const top = tiers.slice(0, t + 1).reduce((s, [, h]) => s + h, 0);
    const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
    return new THREE.Vector3(Math.cos(a) * rr, top + 0.65, Math.sin(a) * rr);
  });
  return shadowed(root);
}

// ---------- Giant marshmallow castle (background landmark, built at base size then scaled) ----------
const CASTLE_SCALE = 8;
const marshMat = (color) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4,
});
// A marshmallow: a cylinder with soft rounded edges (lathe of a rounded rectangle).
function marshmallow(r, h, material) {
  const c = Math.min(r, h) * 0.32, pts = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, c + Math.sin(a) * c)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, h - c + Math.sin(a) * c)); }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 40), material);
}
function heartShape(s) {
  const p = new THREE.Shape();
  p.moveTo(0, -s);
  p.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.9, s * 0.9, 0, s * 0.35);
  p.bezierCurveTo(s * 0.9, s * 0.9, s * 1.4, -s * 0.2, 0, -s);
  return p;
}

function buildCastle(x, z, facing) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = facing;
  const g = new THREE.Group();
  g.scale.setScalar(CASTLE_SCALE);
  root.add(g);
  const colors = { pink: marshMat('#ffc2d6'), white: marshMat('#fff8f4'), mint: marshMat('#c4f0de'), lilac: marshMat('#e2d2ff'), peach: marshMat('#ffd9bd') };
  const stackPalette = [colors.white, colors.pink, colors.white, colors.mint, colors.white, colors.lilac];
  const roofCols = ['#ff8fbf', '#b79cff', '#8fe0c8', '#ffd36e', '#ff8fbf', '#9fd8ff', '#ffb36e'];
  const sparkleSpots = [];
  const stack = (px, pz, r, n, pieceH, start = 0) => {
    let y = start;
    for (let i = 0; i < n; i++) {
      const m = marshmallow(r * (1 - i * 0.03), pieceH, stackPalette[(i + Math.round(px)) % stackPalette.length]);
      m.position.set(px, y, pz);
      g.add(m);
      for (let k = 0; k < 6; k++) { const a = Math.random() * Math.PI * 2; sparkleSpots.push(new THREE.Vector3(px + Math.cos(a) * r * 1.02, y + Math.random() * pieceH, pz + Math.sin(a) * r * 1.02)); }
      y += pieceH * 0.96;
    }
    return y;
  };
  const crown = (px, pz, r, y, mat, n = 10) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = marshmallow(r * 0.22, r * 0.45, mat);
      m.position.set(px + Math.cos(a) * r * 0.85, y, pz + Math.sin(a) * r * 0.85);
      g.add(m);
    }
  };
  const swirlRoof = (px, pz, r, y, color, i) => {
    const mat = glossy(color);
    for (let k = 0; k < 5; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * (1.05 - k * 0.2), r * 0.27 * (1 - k * 0.14), 12, 36), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, y + 0.6 + k * r * 0.38, pz);
      g.add(ring);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, r * 1.1, 16), mat);
    tip.position.set(px, y + 0.6 + 5 * r * 0.38, pz);
    g.add(tip);
    const top = y + 0.6 + 5 * r * 0.38 + r * 0.55;
    // Topper: a lollipop swirl or a heart, alternating
    if (i % 2) {
      const pop = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.4, 32), std('#ffffff', { map: swirlTex }));
      pop.rotation.x = Math.PI / 2;
      pop.position.set(px, top + r * 0.8, pz);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, r * 0.8), std('#ffffff'));
      stick.position.set(px, top + r * 0.3, pz);
      g.add(pop, stick);
    } else {
      const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape(r * 0.4), { depth: 0.4, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }), glossy('#ff4f8a'));
      heart.position.set(px, top + r * 0.4, pz);
      g.add(heart);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4), std('#ffffff'));
    pole.position.set(px + r * 0.6, y + 2, pz);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), std(roofCols[(i + 2) % roofCols.length], { side: THREE.DoubleSide }));
    flag.position.set(1.2, 1.2, 0);
    pole.add(flag);
    g.add(pole);
  };
  const swirlTex = canvasTexture(256, 256, (c, w) => {
    const cols = ['#ff4f7b', '#ffffff', '#3fc4ff', '#ffffff', '#ffd23e', '#ffffff'];
    for (let i = 0; i < 24; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.moveTo(w / 2, w / 2); c.arc(w / 2, w / 2, w / 2, (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2); c.fill(); }
  });

  // Soft pink hill it stands on
  const hill = marshmallow(48, 4, colors.pink);
  hill.position.y = -1;
  g.add(hill);
  // Main keep: three big marshmallow layers
  let y = 3;
  for (const [r, h, m] of [[30, 12, colors.white], [26, 10, colors.pink], [21, 9, colors.white]]) {
    const layer = marshmallow(r, h, m);
    layer.position.y = y; g.add(layer);
    for (let k = 0; k < 40; k++) { const a = Math.random() * Math.PI * 2; sparkleSpots.push(new THREE.Vector3(Math.cos(a) * r, y + Math.random() * h, Math.sin(a) * r)); }
    crown(0, 0, r, y + h - 0.5, colors.lilac, 14);
    y += h;
  }
  // Big gate with a candy-cane frame and a heart above it
  const gate = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 2, 32, 1, false, -Math.PI / 2, Math.PI), std('#b5713f'));
  gate.rotation.set(Math.PI / 2, 0, 0);
  gate.position.set(0, 3 + 7, 29.5);
  const door = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 2), std('#b5713f'));
  door.position.set(0, 3 + 3.5, 29.5);
  g.add(gate, door);
  const cane = caneTexture(); cane.repeat.set(10, 1);
  const frame = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    [-6.5, 3], [-6.5, 10], [-4.5, 14.5], [0, 16.5], [4.5, 14.5], [6.5, 10], [6.5, 3]].map(([a, b]) => new THREE.Vector3(a, b, 30.7))), 60, 0.7, 12), glossy('#ffffff', { map: cane }));
  g.add(frame);
  const bigHeart = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape(3), { depth: 1, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 4 }), glossy('#ff4f8a'));
  bigHeart.position.set(0, 21, 26.5);
  g.add(bigHeart);
  // Towers: a central tall one and a ring of six
  const top = stack(0, 0, 10, 7, 9, y - 1);
  crown(0, 0, 10, top - 0.5, colors.pink, 12);
  swirlRoof(0, 0, 10, top, roofCols[0], 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.sin(a) * 31, pz = Math.cos(a) * 31, r = 6 + (i % 2), n = 5 + (i % 3);
    const t = stack(px, pz, r, n, 8);
    crown(px, pz, r, t - 0.4, colors.white, 9);
    swirlRoof(px, pz, r, t, roofCols[(i + 1) % roofCols.length], i + 1);
    for (let w = 0; w < 2; w++) {
      const win = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape(1.2), { depth: 0.3, bevelEnabled: false }), std('#ff7fb0', { emissive: '#ff4f8a', emissiveIntensity: 0.6 }));
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      win.position.set(px + out.x * (r + 0.1), 16 + w * 14, pz + out.z * (r + 0.1));
      win.rotation.y = a;
      g.add(win);
    }
  }
  // Gumdrops and candy balls scattered around the base
  const gumCols = ['#ff4f7b', '#3fc4ff', '#ffd23e', '#7be07b', '#b98bff', '#ff9a2e'];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, r = 40 + (i % 3) * 3;
    const gum = new THREE.Mesh(new THREE.SphereGeometry(2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glossy(gumCols[i % gumCols.length], { roughness: 0.5 }));
    gum.scale.y = 1.3;
    gum.position.set(Math.cos(a) * r, 2.8, Math.sin(a) * r);
    g.add(gum);
  }
  // Glitter: little stars all over that twinkle
  const sparkleGeo = new THREE.OctahedronGeometry(0.45);
  const sparkles = new THREE.InstancedMesh(sparkleGeo, new THREE.MeshBasicMaterial({ color: '#fffbe6' }), sparkleSpots.length);
  const phases = sparkleSpots.map(() => Math.random() * 10);
  g.add(sparkles);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  root.userData.twinkle = (t) => {
    sparkleSpots.forEach((p, i) => {
      const s = Math.max(0, Math.sin(t * 2.2 + phases[i])) ** 3;
      sc.set(s, s * 1.8, s);
      m4.compose(p, q, sc);
      sparkles.setMatrixAt(i, m4);
    });
    sparkles.instanceMatrix.needsUpdate = true;
  };
  root.userData.twinkle(0);
  shadowed(root);
  sparkles.castShadow = false;
  return root;
}

// ---------- Ferris wheel standing across the road in a bend; cars drive through its middle ----------
function gummyBear(color) {
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.88,
    emissive: color, emissiveIntensity: 0.12,
  });
  const bear = new THREE.Group();
  const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    bear.add(m);
    return m;
  };
  const ball = new THREE.SphereGeometry(1, 20, 14);
  part(ball, 0, 0, 0, 1.9, 2.3, 1.5);          // belly
  part(ball, 0, 2.9, 0, 1.6, 1.4, 1.3);        // head
  part(ball, 0, 2.55, 1.05, 0.7, 0.5, 0.45);   // snout
  for (const s of [-1, 1]) {
    part(ball, s * 1.1, 4.05, 0, 0.55, 0.55, 0.4); // ears
    part(ball, s * 1.85, 0.7, 0.4, 0.6, 0.95, 0.55).rotation.z = s * 0.6; // arms
    part(ball, s * 1.0, -2.0, 0.5, 0.75, 0.6, 0.85); // feet
  }
  const dark = std('#3a1a20');
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), dark);
    eye.position.set(s * 0.5, 3.2, 1.2);
    bear.add(eye);
  }
  return bear;
}

function buildWheel(track, u) {
  const root = onTrack(track, u);
  const R = 34, CY = 30;                    // ring centre above the road; its bottom dips under the ground
  const frame = glossy('#ff9cc4');
  const cane = caneTexture('#ff5a8a', '#ffffff');
  cane.repeat.set(60, 1);
  // Cradles where the ring meets the ground on each side of the road
  const groundX = Math.sqrt(R * R - CY * CY);
  for (const s of [-1, 1]) {
    const cradle = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 6, 32), glossy('#ffd23e'));
    cradle.position.set(s * (groundX + 1), 2, 0);
    root.add(cradle);
    for (const z of [-4, 4]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3, 20), frame);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(s * (groundX + 1), 5.5, z * 0.9);
      root.add(roller);
    }
  }
  const wheel = new THREE.Group();
  wheel.position.y = CY;
  root.add(wheel);
  for (const z of [-3, 3]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.9, 14, 160), std('#ffffff', { map: cane }));
    rim.position.z = z;
    wheel.add(rim);
  }
  const bulb = std('#fff3c4', { emissive: '#ffcf6a', emissiveIntensity: 1.5 });
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 6), frame);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    wheel.add(tie);
    if (i % 2) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), bulb);
      l.position.set(Math.cos(a) * (R + 1.2), Math.sin(a) * (R + 1.2), 0);
      wheel.add(l);
    }
  }
  const bearColors = ['#ff3b4f', '#ff9a2e', '#ffd23e', '#6fdc5a', '#ffffff', '#ff7fc0', '#3fb4ff'];
  const cabins = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    const cabin = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2), std('#ffffff'));
    rod.position.y = -1;
    const bear = gummyBear(bearColors[i % bearColors.length]);
    bear.position.y = -6.6;
    bear.rotation.y = i % 2 ? 0 : Math.PI;    // half face each way down the road
    cabin.add(rod, bear);
    holder.add(cabin);
    wheel.add(holder);
    cabins.push({ holder, cabin, a });
  }
  root.userData.spin = (dt) => {
    wheel.rotation.z += dt * 0.15;
    for (const c of cabins) {
      c.cabin.rotation.z = -wheel.rotation.z;
      // A bear that would hang into the road or under the ground stays hidden until it rises again
      c.cabin.visible = CY + Math.sin(c.a + wheel.rotation.z) * R > 12;
    }
  };
  return shadowed(root);
}

// ---------- Sliding Belgian-waffle bridge over the chocolate river ----------
// The road stops on both banks; this waffle slides left and right across the gap.
export const BRIDGE_SLIDE = { amplitude: 7, speed: 0.9 };

function buildWaffleBridge(track) {
  const root = onTrack(track, track.bridgeU);
  const deck = new THREE.Group();
  root.add(deck);
  const L = track.bridgeHalf * 2 + 8, W = ROAD_WIDTH + 4, T = 1.6;
  const dough = glossy('#e7a24e', { roughness: 0.55, clearcoat: 0.4 });
  const crust = glossy('#c97c2c', { roughness: 0.5, clearcoat: 0.5 });
  // Thick slab with rounded ends
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, T, L, 1, 1, 1), crust);
  slab.position.y = -T / 2 + 0.1;
  deck.add(slab);
  const rimGeo = new THREE.CapsuleGeometry(T / 2, L, 6, 12);
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(rimGeo, crust);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(s * W / 2, -T / 2 + 0.1, 0);
    deck.add(rim);
  }
  // Deep square pockets: a grid of raised ridges on top
  const cell = 3.4, ridge = 0.9, h = 0.7;
  const nx = Math.floor(W / cell), nz = Math.floor(L / cell);
  const ridgesX = new THREE.InstancedMesh(new THREE.BoxGeometry(W, h, ridge), dough, nz + 1);
  const ridgesZ = new THREE.InstancedMesh(new THREE.BoxGeometry(ridge, h, L), dough, nx + 1);
  const m = new THREE.Matrix4();
  for (let k = 0; k <= nz; k++) { m.makeTranslation(0, 0.1 + h / 2, -L / 2 + (k * L) / nz); ridgesX.setMatrixAt(k, m); }
  for (let k = 0; k <= nx; k++) { m.makeTranslation(-W / 2 + (k * W) / nx, 0.1 + h / 2, 0); ridgesZ.setMatrixAt(k, m); }
  deck.add(ridgesX, ridgesZ);
  // Pocket floors slightly darker, a dusting of powdered sugar on the ridges, syrup in a few pockets
  const sugar = std('#ffffff', { roughness: 1 });
  sprinklesOf(deck, 260, sugar, new THREE.SphereGeometry(0.16, 6, 4), () =>
    new THREE.Vector3((Math.random() - 0.5) * W, 0.1 + h + 0.02, (Math.random() - 0.5) * L));
  const syrup = new THREE.MeshPhysicalMaterial({ color: '#8a3f10', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 14; i++) {
    const px = Math.floor(Math.random() * nx), pz = Math.floor(Math.random() * nz);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(cell - ridge - 0.1, 0.35, L / nz - ridge - 0.1), syrup);
    pool.position.set(-W / 2 + (px + 0.5) * (W / nx), 0.3, -L / 2 + (pz + 0.5) * (L / nz));
    deck.add(pool);
  }
  // Syrup drips down the long sides
  for (let i = 0; i < 18; i++) {
    const s = i % 2 ? 1 : -1, len = 1 + (i % 4) * 0.7;
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, len, 4, 8), syrup);
    d.position.set(s * (W / 2 + 0.75), -len / 2, -L / 2 + ((i + 0.5) / 18) * L);
    deck.add(d);
  }
  root.userData.slide = (t) => {
    deck.position.x = Math.sin(t * BRIDGE_SLIDE.speed) * BRIDGE_SLIDE.amplitude;
  };
  root.userData.deck = deck;
  return shadowed(root);
}

function sprinklesOf(parent, count, material, geo, place) {
  const inst = new THREE.InstancedMesh(geo, material, count), m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) { m.makeTranslation(place(i)); inst.setMatrixAt(i, m); }
  parent.add(inst);
}

// ---------- Giant chocolate fondue inside a bend; chocolate bubbles up and keeps spilling over ----------
const chocolateMat = () => new THREE.MeshPhysicalMaterial({ color: '#5a2a12', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
function flowTexture() {
  const t = canvasTexture(64, 256, (g, w, h) => {
    g.fillStyle = '#5a2a12'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 2 ? 'rgba(140,70,35,0.5)' : 'rgba(40,15,5,0.4)';
      g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 6, 20 + Math.random() * 60);
    }
  }, true);
  return t;
}

function strawberry(size, dipped) {
  const g = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16, y = -1 + k * 1.6;
    const r = Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) ** 0.8 * 0.78 * (k > 0.8 ? Math.cos((k - 0.8) / 0.2 * Math.PI / 2) ** 0.5 : 1);
    prof.push(new THREE.Vector2(Math.max(r, 0.001), y));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), glossy('#e3242f', { roughness: 0.3 }));
  g.add(body);
  // seeds
  const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 5, 4), std('#ffe07a'), 70);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) {
    const k = 0.08 + Math.random() * 0.75, p = prof[Math.round(k * 16)], a = Math.random() * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * p.x * 1.01, p.y, Math.sin(a) * p.x * 1.01);
    seeds.setMatrixAt(i, m);
  }
  g.add(seeds);
  const leaf = std('#3fa83a', { roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 4), leaf);
    l.scale.z = 0.3;
    l.position.set(Math.cos(a) * 0.3, 0.58, Math.sin(a) * 0.3);
    l.rotation.set(0, -a, Math.PI / 2 + 0.3);
    l.rotation.order = 'YXZ';
    l.rotation.set(0, -a + Math.PI / 2, 0);
    l.rotateX(Math.PI / 2 + 0.35);
    g.add(l);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.35), leaf);
  stem.position.y = 0.75;
  g.add(stem);
  if (dipped) {
    // Chocolate poured over the top half, with drips running down
    const choc = chocolateMat();
    const cap = new THREE.Mesh(new THREE.LatheGeometry(prof.slice(7).map((p) => new THREE.Vector2(p.x * 1.05 + 0.01, p.y + 0.01)), 28), choc);
    g.add(cap);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3, len = 0.2 + (i % 3) * 0.18;
      const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, len, 3, 6), choc);
      const r = prof[7].x * 1.02 - len * 0.12;
      d.position.set(Math.cos(a) * r, prof[7].y - len / 2, Math.sin(a) * r);
      g.add(d);
    }
  }
  g.scale.setScalar(size);
  return g;
}

function buildFondue(center, room) {
  const root = new THREE.Group();
  root.position.copy(center).setY(0);
  const R = Math.min(55, room * 0.5);           // pot radius (giant: the whole loop wraps around it)
  const potH = R * 0.85, lift = R * 0.32;        // pot height, gap under it for the burner
  const choc = chocolateMat();
  const flowTex = flowTexture();
  flowTex.repeat.set(1, 3);
  const flowMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: flowTex, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });

  // Puddle of chocolate spreading on the ground
  const puddleGeo = new THREE.CircleGeometry(1, 96);
  const pp = puddleGeo.attributes.position;
  for (let i = 1; i < pp.count; i++) {
    const a = Math.atan2(pp.getY(i), pp.getX(i)), k = 1 + 0.12 * Math.sin(a * 5) + 0.07 * Math.sin(a * 11 + 1);
    pp.setXY(i, pp.getX(i) * k, pp.getY(i) * k);
  }
  const puddle = new THREE.Mesh(puddleGeo, choc);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.12;
  puddle.scale.setScalar(Math.min(room - 2, R * 1.7));
  root.add(puddle);

  // Stand and burner
  const metal = std('#d9d2cc', { metalness: 0.8, roughness: 0.3 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.04, R * 0.05, lift + R * 0.5), metal);
    leg.position.set(Math.cos(a) * R * 0.85, (lift + R * 0.5) / 2, Math.sin(a) * R * 0.85);
    root.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.9, R * 0.04, 8, 64), metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = lift + R * 0.35;
  root.add(ring);
  const flameMat = std('#ffb52e', { emissive: '#ff7a1a', emissiveIntensity: 2.5, transparent: true, opacity: 0.9 });
  const flames = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = new THREE.Mesh(new THREE.ConeGeometry(R * 0.07, R * 0.3, 12), flameMat);
    f.position.set(Math.cos(a) * R * 0.25, lift * 0.45, Math.sin(a) * R * 0.25);
    root.add(f);
    flames.push(f);
  }
  const burner = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.4, R * 0.45, lift * 0.25, 32), metal);
  burner.position.y = lift * 0.12;
  root.add(burner);

  // The pot: glossy red enamel bowl with a white rim and handles
  const prof = [];
  for (let i = 0; i <= 20; i++) {
    const k = i / 20, a = k * Math.PI / 2;
    prof.push(new THREE.Vector2(Math.sin(a) * R * 0.35 + R * 0.65 * Math.sin(a) ** 0.6, (1 - Math.cos(a)) * potH));
  }
  const potOuter = prof.map((p) => p.clone());
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potOuter, 64), glossy('#d42b3a', { side: THREE.DoubleSide }));
  pot.position.y = lift;
  root.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.06, 12, 96), glossy('#fff4ec'));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = lift + potH;
  root.add(rim);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(R * 0.16, R * 0.04, 10, 24, Math.PI), glossy('#fff4ec'));
    h.position.set(s * (R + R * 0.12), lift + potH * 0.8, 0);
    h.rotation.z = -s * Math.PI / 2;
    root.add(h);
  }

  // Chocolate surface, domed a little above the rim and always moving
  const surfY = lift + potH + R * 0.02;
  const surfGeo = new THREE.CircleGeometry(R * 0.98, 64, 0, Math.PI * 2);
  surfGeo.rotateX(-Math.PI / 2);
  const base = Float32Array.from(surfGeo.attributes.position.array);
  const surface = new THREE.Mesh(surfGeo, choc);
  surface.position.y = surfY;
  root.add(surface);
  const bubbles = Array.from({ length: 26 }, () => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), choc);
    root.add(b);
    return { b, t: Math.random() * 2, life: 1.2 + Math.random(), size: R * (0.05 + Math.random() * 0.06) };
  });
  const placeBubble = (o) => {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.85;
    o.b.position.set(Math.cos(a) * r, surfY, Math.sin(a) * r);
  };
  bubbles.forEach(placeBubble);

  // Overflow: streams over the rim, down the pot and the stand, into the puddle
  const streams = [];
  const nStreams = 9;
  for (let i = 0; i < nStreams; i++) {
    const a = (i / nStreams) * Math.PI * 2 + 0.2 * Math.sin(i * 3);
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const pts = [dir.clone().multiplyScalar(R * 0.85).setY(surfY + 0.3), dir.clone().multiplyScalar(R * 1.06).setY(lift + potH + R * 0.05)];
    // Hug the pot a little, then fall straight down as a curtain into the puddle
    pts.push(dir.clone().multiplyScalar(R * 1.1).setY(lift + potH * 0.8));
    pts.push(dir.clone().multiplyScalar(R * 1.13).setY(lift + potH * 0.35));
    pts.push(dir.clone().multiplyScalar(R * 1.15).setY(R * 0.15));
    pts.push(dir.clone().multiplyScalar(R * 1.3).setY(0.15));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, R * (0.06 + (i % 3) * 0.025), 10), flowMat);
    tube.scale.set(1, 1, 1);
    root.add(tube);
    streams.push(tube);
  }

  // Giant strawberries: on skewers leaning out of the pot, and lying around the puddle
  const berries = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.6;
    const skewer = new THREE.Group();
    skewer.position.set(Math.cos(a) * R * 0.45, surfY - R * 0.2, Math.sin(a) * R * 0.45);
    skewer.lookAt(Math.cos(a) * R * 3, surfY + R * 2.2, Math.sin(a) * R * 3);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.02, R * 0.02, R * 1.3), metal);
    stick.rotation.x = Math.PI / 2;
    stick.position.z = R * 0.65;
    const sb = strawberry(R * 0.2, i % 2 === 0);
    sb.rotation.x = -Math.PI / 2;
    sb.position.z = R * 1.35;
    skewer.add(stick, sb);
    root.add(skewer);
  }
  const around = 14;
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2 + 0.1;
    const r = R * (1.15 + (i % 3) * 0.17);
    if (r > room - 4) continue;
    const s = strawberry(R * (0.13 + (i % 4) * 0.025), i % 3 !== 1);
    s.position.set(Math.cos(a) * r, R * 0.1, Math.sin(a) * r);
    s.rotation.set(0.3 * Math.sin(i), a, 1.3 + 0.3 * Math.cos(i * 2));
    root.add(s);
    berries.push(s);
  }

  let time = 0;
  root.userData.update = (dt) => {
    time += dt;
    flowTex.offset.y -= dt * 0.35;   // chocolate keeps running down the streams
    const p = surfGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2], d = Math.hypot(x, z) / R;
      p.setY(i, (1 - d * d) * R * 0.06 + Math.sin(x * 0.4 + time * 2.2) * Math.cos(z * 0.35 - time * 1.7) * R * 0.012);
    }
    p.needsUpdate = true;
    surfGeo.computeVertexNormals();
    for (const o of bubbles) {
      o.t += dt;
      if (o.t > o.life) { o.t = 0; o.life = 1 + Math.random(); placeBubble(o); }
      const k = o.t / o.life, s = o.size * Math.sin(Math.min(k * 1.1, 1) * Math.PI / 2) * (k > 0.92 ? 0 : 1);
      const d = Math.hypot(o.b.position.x, o.b.position.z) / R;
      o.b.position.y = surfY + (1 - d * d) * R * 0.06 - o.size * 0.3;
      o.b.scale.set(s, s * 0.8, s);
    }
    flames.forEach((f, i) => { f.scale.y = 0.8 + 0.3 * Math.sin(time * 13 + i * 2.1); });
    puddle.scale.setScalar(Math.min(room - 2, R * 1.7) * (1 + 0.015 * Math.sin(time * 1.3)));
  };
  return shadowed(root);
}

// The point inside the loop farthest from the road.
function loopCentre(track) {
  const road = Array.from({ length: 600 }, (_, i) => track.pointAt(i / 600).position);
  let best = { center: new THREE.Vector3(), room: 0 };
  for (let x = -300; x <= 300; x += 20) for (let z = -300; z <= 300; z += 20) {
    const room = Math.min(...road.map((p) => Math.hypot(p.x - x, p.z - z))) - ROAD_WIDTH / 2 - 6;
    if (room > best.room) best = { center: new THREE.Vector3(x, 0, z), room };
  }
  return best;
}

function circumcenter(a, b, c) {
  const ax = a.x, az = a.z, bx = b.x, bz = b.z, cx = c.x, cz = c.z;
  const d = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
  const ux = ((ax * ax + az * az) * (bz - cz) + (bx * bx + bz * bz) * (cz - az) + (cx * cx + cz * cz) * (az - bz)) / d;
  const uz = ((ax * ax + az * az) * (cx - bx) + (bx * bx + bz * bz) * (ax - cx) + (cx * cx + cz * cz) * (bx - ax)) / d;
  return new THREE.Vector3(ux, 0, uz);
}
// Find the roomiest bend: the inside of the curve with the most free space to the road.
function fondueSpot(track, ok) {
  const road = Array.from({ length: 600 }, (_, i) => track.pointAt(i / 600).position);
  let best = null;
  for (let i = 0; i < 200; i++) {
    const u = i / 200;
    if (!ok(u)) continue;
    const a = track.pointAt(u - 60 / track.length).position, b = track.pointAt(u).position, c = track.pointAt(u + 60 / track.length).position;
    const center = circumcenter(a, b, c);
    if (!isFinite(center.x)) continue;
    const room = Math.min(...road.map((p) => Math.hypot(p.x - center.x, p.z - center.z))) - ROAD_WIDTH / 2 - 3;
    if (room > 120) continue;                   // too gentle: the road would not wrap around it
    if (!best || room > best.room) best = { u, center, room };
  }
  return best;
}

// ---------- A mountain of chocolate croissants in the jump gap ----------
// One croissant, about 38 long at size 1; lies along local x, curved like a crescent.
function makeCroissant(size, pastry, crease, choc, segs = 9) {
  const c = new THREE.Group();
  const L = 19, bend = 7;
  const at = (k) => new THREE.Vector3(L * Math.sin(k) / Math.sin(1), 0, -bend * (Math.cos(k) - Math.cos(1)) / (1 - Math.cos(1)));
  const radius = (k) => 5.6 * (1 - 0.62 * k * k);
  for (let i = 0; i < segs; i++) {
    const k = -1 + (2 * i) / (segs - 1);
    const p = at(k), t = at(k + 0.01).sub(at(k - 0.01)).normalize(), r = radius(k);
    const seg = new THREE.Mesh(ballGeo, pastry);
    seg.scale.set(r * 0.62, r * 0.85, r);
    seg.position.set(p.x, r * 0.78, p.z);
    seg.rotation.y = Math.atan2(t.x, t.z) + Math.PI / 2;
    c.add(seg);
    if (i > 0) {
      const kk = k - 1 / (segs - 1), q = at(kk), rr = radius(kk);
      const ring = new THREE.Mesh(creaseGeo, crease);
      ring.scale.setScalar(rr * 0.82);
      ring.position.set(q.x, rr * 0.78, q.z);
      ring.rotation.y = Math.atan2(t.x, t.z);
      c.add(ring);
    }
  }
  const zig = [];
  for (let i = 0; i <= 18; i++) {
    const k = -0.85 + (1.7 * i) / 18, p = at(k), r = radius(k), side = i % 2 ? 1 : -1;
    const n = at(k + 0.01).sub(at(k - 0.01)).normalize();
    const across = new THREE.Vector3(n.z, 0, -n.x).multiplyScalar(side * r * 0.5);
    zig.push(new THREE.Vector3(p.x + across.x, r * 1.55, p.z + across.z));
  }
  c.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zig), 90, 0.4, 6), choc));
  for (const k of [-1.05, 1.05]) {
    const blob = new THREE.Mesh(ballGeo, choc);
    blob.scale.set(1.9, 1.4, 1.9);
    blob.position.copy(at(k)).setY(1.5);
    c.add(blob);
  }
  c.scale.setScalar(size);
  return c;
}
const ballGeo = new THREE.SphereGeometry(1, 20, 12);
const creaseGeo = new THREE.TorusGeometry(1, 0.085, 6, 20, Math.PI);

function buildCroissant(track, J, shade, index) {
  const mid = J.u + (J.gap * J.hit) / track.length;   // the croissant is the trampoline the first hop lands on
  const root = onTrack(track, mid);
  root.position.y = 0;
  const base = new THREE.Color(shade);
  const pastry = new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.3 });
  const crease = new THREE.MeshPhysicalMaterial({ color: base.clone().multiplyScalar(0.62), roughness: 0.5, clearcoat: 0.4 });
  const choc = chocolateMat();
  const c = makeCroissant(J.size, pastry, crease, choc, 11);
  c.rotation.y = index % 2 ? 0.6 : -0.55;      // lies at an angle across the road
  root.add(c);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(6 * J.size, 32), choc);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(5 * J.size, 0.12, 2 * J.size);
  root.add(pool);
  // Wafer front wall of the take-off ramp, with a glowing chevron strip
  const take = onTrack(track, J.u);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 1, 1, 0.8), std('#ffffff', { map: waffleTexture() }));
  const h = take.position.y;
  wall.scale.y = h + 0.6;
  wall.position.set(0, -h / 2 - 0.3, -0.4);
  take.add(wall);
  const glow = std('#fff59a', { emissive: '#ffd23e', emissiveIntensity: 1.4 });
  for (let i = -2; i <= 2; i++) {
    const chev = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.6), glow);
    chev.position.set(i * 3, 0.1, -1.2);
    chev.rotation.y = i % 2 ? 0.5 : -0.5;
    take.add(chev);
  }
  root.add(take);
  take.position.sub(root.position);
  take.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -root.rotation.y);
  take.rotation.y -= root.rotation.y;
  return shadowed(root);
}

function curviestU(track, ok) {
  let best = 0.5, bestTurn = -1;
  for (let i = 0; i < 400; i++) {
    const u = i / 400;
    if (!ok(u)) continue;
    const turn = track.pointAt(u - 25 / track.length).tangent.angleTo(track.pointAt(u + 25 / track.length).tangent);
    if (turn > bestTurn) { bestTurn = turn; best = u; }
  }
  return best;
}

function straightestU(track, half, ok) {
  let best = 0.1, bestDev = Infinity;
  for (let i = 0; i < 400; i++) {
    const u = i / 400;
    if (!ok(u)) continue;
    const c = track.pointAt(u), side = new THREE.Vector3(c.tangent.z, 0, -c.tangent.x);
    let dev = 0;
    for (let k = -half; k <= half; k += 10) {
      const p = track.pointAt(u + k / track.length).position.sub(c.position);
      dev = Math.max(dev, Math.abs(p.dot(side)));
    }
    if (dev < bestDev) { bestDev = dev; best = u; }
  }
  return best;
}

export function createLandmarks(scene, track) {
  const group = new THREE.Group();
  scene.add(group);
  const arch = buildArch(track);
  // The cake is wider than a bend, so put it on the straightest stretch (away from start and bridge).
  const cakeU = straightestU(track, 90, (u) => u > 0.05 && u < 0.95 && Math.abs(u - track.bridgeU) > 0.08 && track.jumps.every((J) => Math.min(Math.abs(u - J.u), 1 - Math.abs(u - J.u)) > 0.06));
  const cake = buildCake(track, cakeU);
  const castle = buildCastle(0, -1050, 0);
  // The wheel sits in a bend, away from the start, the bridge and the cake.
  const far = (u, v, d) => Math.min(Math.abs(u - v), 1 - Math.abs(u - v)) > d;
  const wheelU = curviestU(track, (u) => far(u, 0, 0.12) && far(u, track.bridgeU, 0.08) && far(u, cakeU, 0.12) && track.jumps.every((J) => far(u, J.u, 0.05)));
  const wheel = buildWheel(track, wheelU);
  const bridge = buildWaffleBridge(track);
  const shades = ['#d98a35', '#e8a24a', '#c27428', '#f0b75e'];
  const croissant = new THREE.Group();
  track.jumps.forEach((J, i) => croissant.add(buildCroissant(track, J, shades[i % shades.length], i)));
  const spot = loopCentre(track);
  const fondue = buildFondue(spot.center, spot.room);
  group.add(arch, cake, castle, wheel, bridge, fondue, croissant);
  const clock = { t: 0 };
  return {
    group,
    cakeU, wheelU,
    bridgeShift: () => bridge.userData.deck.position.x,
    spots: { fondue: fondue.position, arch: arch.position, cake: cake.position, castle: castle.position, wheel: wheel.position },
    update(dt) {
      clock.t += dt;
      wheel.userData.spin(dt);
      castle.userData.twinkle(clock.t);
      bridge.userData.slide(clock.t);
      fondue.userData.update(dt);
      for (const f of arch.userData.flags ?? []) f.rotation.y = Math.sin(clock.t * 3) * 0.15;
    },
  };
}
