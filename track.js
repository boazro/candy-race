// Stage 1 of the candy world: road loop, fences, start line, chocolate river with a bridge hump,
// frosting ground, striped hills and a pink sky.
//   const track = createTrack(scene);
//   track.pointAt(u, lane)  -> { position, tangent }  (u: 0..1 along the loop, lane: -1..1 across)
// Units match cars.js: a car is about 4 long, forward is +Z, ground is y = 0.
import * as THREE from 'three';

export const ROAD_WIDTH = 16;

// A long winding loop: an oval (RX x RZ) with radial wiggles, star-shaped around the origin
// so the river coming in from the west crosses it exactly once.
const RX = 520, RZ = 400;
const CONTROL = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  const k = 1 + 0.2 * Math.sin(5 * a + 0.6) + 0.08 * Math.sin(11 * a);
  return [Math.cos(a) * RX * k, -Math.sin(a) * RZ * k];
});
export const WORLD_RADIUS = RX * 1.35;
const RIVER = [[-RX * 1.9, -40], [-RX * 1.5, -10], [-RX * 1.2, 8], [-RX, 0], [-RX * 0.8, -12], [-RX * 0.6, -6], [-RX * 0.45, 0]];
const POND = { x: -RX * 0.4, z: 0, r: 28 };
// Over the river the road stops; a sliding waffle bridge (landmarks.js) carries the cars across.
const BRIDGE = { height: 0, half: 34 };
export const JUMP = { rampLength: 40, sizes: [0.75, 0.45, 1, 0.6] };   // croissant size per jump

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });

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

// Speckled road: pink, white edge lines, dashed centre line, a few sprinkles.
function roadTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f7a7bf'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(200,90,130,0.12)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = '#c98a5a'; g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
    g.fillStyle = '#ffffff'; g.fillRect(14, 0, 6, h); g.fillRect(w - 20, 0, 6, h);
    g.fillRect(w / 2 - 3, 0, 6, h * 0.5);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillRect(w / 4 - 2, h * 0.6, 4, h * 0.25); g.fillRect(w * 3 / 4 - 2, h * 0.6, 4, h * 0.25);
  }, true);
}

function stripeTexture(colors, n = 8, diagonal = true) {
  return canvasTexture(128, 128, (g, w, h) => {
    const s = h / n;
    for (let i = -n; i < n * 2; i++) {
      g.fillStyle = colors[((i % colors.length) + colors.length) % colors.length];
      g.beginPath();
      const k = diagonal ? w : 0;
      g.moveTo(0, i * s); g.lineTo(w, i * s + k); g.lineTo(w, (i + 1) * s + k); g.lineTo(0, (i + 1) * s);
      g.fill();
    }
  }, true);
}

export function riverDistance(x, z) {
  let best = Infinity;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return Math.min(best, Math.hypot(x - POND.x, z - POND.z) - POND.r + 9);
}

export function createTrack(scene) {
  const world = new THREE.Group();
  scene.add(world);

  const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const N = 3600;
  const length = curve.getLength();
  const flat = curve.getSpacedPoints(N);

  // Bridge hump where the loop crosses the river.
  let cross = 0, crossD = Infinity;
  flat.forEach((p, i) => { const d = riverDistance(p.x, p.z); if (d < crossD) { crossD = d; cross = i; } });
  const step = length / N;
  const bridgeHeight = (i) => {
    let di = Math.abs(i - cross); di = Math.min(di, N - di);
    const s = (di * step) / BRIDGE.half;
    return s >= 1 ? 0 : BRIDGE.height * Math.cos(s * Math.PI / 2) ** 2;
  };
  // Croissant jumps: on straight stretches away from the start and the river, a ramp rises to the
  // take-off point, then the road stops (cars fly over a croissant on an arc) and starts again on the ground.
  // Each jump has its own croissant size, so its own gap and arc.
  const circ = (i, j) => { const d = Math.abs(i - j); return Math.min(d, N - d); };
  const straightness = (j) => {
    const c = flat[j], t = new THREE.Vector3().subVectors(flat[(j + 5) % N], flat[(j - 5 + N) % N]).normalize();
    let dev = 0;
    for (let k = -60; k <= 80; k += 10) {
      const q = flat[(j + Math.round(k / step) + N) % N];
      dev = Math.max(dev, Math.abs((q.x - c.x) * t.z - (q.z - c.z) * t.x));
    }
    return dev;
  };
  const candidates = [];
  for (let j = 0; j < N; j += 10) {
    if (circ(j, 0) * step < 300 || circ(j, cross) * step < 250) continue;
    candidates.push({ j, dev: straightness(j) });
  }
  candidates.sort((a, b) => a.dev - b.dev);
  const jumps = [];
  for (const c of candidates) {
    if (jumps.length >= JUMP.sizes.length) break;
    if (jumps.some((o) => circ(o.j, c.j) * step < 450)) continue;
    const size = JUMP.sizes[jumps.length];
    jumps.push({ j: c.j, size, rampN: Math.round(JUMP.rampLength / step), gapN: Math.round((45 + 55 * size) / step), ramp: 3 + 3 * size, hit: 0.35, top: 8.8 * size, hop1: 2 + 4 * size, hop2: 8 + 14 * size });
  }
  const jumpAt = (i) => {
    for (const J of jumps) {
      const after = (i - J.j + N) % N, before = (J.j - i + N) % N;
      if (before > 0 && before <= J.rampN) { const k = 1 - before / J.rampN; return { h: J.ramp * k * k, gap: false }; }
      if (after <= J.gapN) {
        // two hops: off the ramp down onto the croissant (at J.hit of the gap), then a big trampoline bounce to the far side
        const k = after / J.gapN, first = k < J.hit, q = first ? k / J.hit : (k - J.hit) / (1 - J.hit);
        const h = first ? J.ramp * (1 - q) + J.top * q + J.hop1 * 4 * q * (1 - q) : J.top * (1 - q) + J.hop2 * 4 * q * (1 - q);
        return { h, gap: after > 0 && after < J.gapN };
      }
    }
    return null;
  };
  const heightAt = (i) => jumpAt(i)?.h ?? bridgeHeight(i);
  const inGap = (i) => circ(i, cross) * step < BRIDGE.half || !!jumpAt(i)?.gap;
  const frames = flat.map((p, i) => {
    const pos = p.clone(); pos.y = heightAt(i) + 0.06;
    const next = flat[(i + 1) % N], prev = flat[(i - 1 + N) % N];
    const tangent = new THREE.Vector3().subVectors(next, prev).setY(0).normalize();
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x); // left of travel
    return { pos, tangent, side };
  });

  // Road ribbon
  {
    const half = ROAD_WIDTH / 2, pos = [], uv = [], idx = [];
    frames.forEach((f, i) => {
      const l = f.pos.clone().addScaledVector(f.side, half), r = f.pos.clone().addScaledVector(f.side, -half);
      pos.push(l.x, l.y, l.z, r.x, r.y, r.z);
      const v = (i * step) / ROAD_WIDTH;
      uv.push(0, v, 1, v);
      if (i < N && !inGap(i) && !inGap(i + 1)) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const road = new THREE.Mesh(g, mat('#ffffff', { map: roadTexture(), roughness: 0.6 }));
    road.receiveShadow = true;
    world.add(road);

    // Frosting kerb under the road edge (gives it thickness like the picture)
    const kpos = [], kidx = [];
    for (const s of [1, -1]) {
      const base = kpos.length / 3;
      frames.forEach((f) => {
        const a = f.pos.clone().addScaledVector(f.side, s * (half + 0.4));
        kpos.push(a.x, a.y, a.z, a.x, Math.min(a.y, 0) - 0.6, a.z);
      });
      for (let i = 0; i < N; i++) {
        if (inGap(i) || inGap(i + 1)) continue;
        const a = base + i * 2;
        kidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.Float32BufferAttribute(kpos, 3));
    kg.setIndex(kidx);
    kg.computeVertexNormals();
    world.add(new THREE.Mesh(kg, mat('#d9a06a', { side: THREE.DoubleSide })));
  }

  // Candy-cane fences: posts and a striped rail on both sides (left open over the start arch later).
  {
    const caneTex = stripeTexture(['#e8243c', '#ffffff'], 6);
    caneTex.repeat.set(Math.round(length / 12), 1);
    const railMat = mat('#ffffff', { map: caneTex, roughness: 0.3 });
    const postMat = mat('#c47a45', { roughness: 0.7 });
    const posts = [];
    for (const s of [1, -1]) {
      // One open rail per stretch of road between gaps (river, croissant jump)
      const runs = [];
      let run = null;
      for (let k = 0; k < N; k++) {
        const i = (cross + k) % N;
        if (inGap(i)) { run = null; continue; }
        if (!run) runs.push(run = []);
        run.push(i);
      }
      for (const r of runs) {
        const ids = r.filter((_, k) => k % 3 === 0 || k === r.length - 1);
        if (ids.length < 2) continue;
        const pts = ids.map((i) => frames[i]).map((f) => f.pos.clone().addScaledVector(f.side, s * (ROAD_WIDTH / 2 + 0.6)).setY(f.pos.y + 0.9));
        const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false), pts.length * 2, 0.28, 10, false), railMat);
        rail.castShadow = true;
        world.add(rail);
      }
      frames.forEach((f, i) => { if (i % 9 === 0 && !inGap(i)) posts.push(f.pos.clone().addScaledVector(f.side, s * (ROAD_WIDTH / 2 + 0.6))); });
    }
    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1, 8);
    const inst = new THREE.InstancedMesh(postGeo, postMat, posts.length);
    const m = new THREE.Matrix4();
    posts.forEach((p, i) => {
      const h = Math.max(p.y, 0) + 1.1;
      m.compose(new THREE.Vector3(p.x, h / 2 - 0.1, p.z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    world.add(inst);
  }

  // Checkered start line at u = 0
  {
    const f = frames[0];
    const tex = canvasTexture(256, 32, (g) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? '#222' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16);
      }
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH - 1.6, 2), mat('#fff', { map: tex }));
    line.rotation.x = -Math.PI / 2;
    line.position.copy(f.pos).setY(f.pos.y + 0.02);
    line.rotation.z = Math.atan2(f.tangent.x, f.tangent.z) + Math.PI / 2;
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, Math.atan2(f.side.x, f.side.z) - Math.PI / 2, 0, 'YXZ');
    line.receiveShadow = true;
    world.add(line);
  }

  // Chocolate river and pond, sunk slightly into the ground.
  {
    const choc = new THREE.MeshPhysicalMaterial({ color: '#6b3a1f', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 });
    const riverCurve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const pts = riverCurve.getSpacedPoints(200), pos = [], idx = [];
    pts.forEach((p, i) => {
      const t = riverCurve.getTangentAt(Math.min(i / 200, 1)), side = new THREE.Vector3(t.z, 0, -t.x);
      const w = 13 + Math.sin(i * 0.15) * 2;
      for (const s of [1, -1]) { const q = p.clone().addScaledVector(side, s * w); pos.push(q.x, -0.35, q.z); }
      if (i < 200) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const river = new THREE.Mesh(g, choc);
    river.receiveShadow = true;
    world.add(river);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 48), choc);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(POND.x, -0.35, POND.z);
    world.add(pond);
    world.userData.chocolate = choc;
  }

  // Frosting ground with a hole carved for the river (vertices pushed down near it).
  {
    const g = new THREE.PlaneGeometry(WORLD_RADIUS * 4, WORLD_RADIUS * 4, 420, 420);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, colors = [];
    const pink = new THREE.Color("#ffa9c8"), caramel = new THREE.Color("#e0a468"), cream = new THREE.Color("#ffd9e6");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const d = riverDistance(x, z);
      let y = 0;
      if (d < 16) y = -2.5 * (1 - THREE.MathUtils.smoothstep(d, 10, 16));
      const r = Math.hypot(x, z);
      if (r > WORLD_RADIUS) y += (r - WORLD_RADIUS) * 0.06;  // ground rises gently toward the hills
      p.setY(i, y);
      const n = Math.sin(x * 0.05) * Math.cos(z * 0.04);
      const c = d < 18 ? caramel.clone() : pink.clone().lerp(cream, 0.25 + n * 0.25);
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, mat('#ffffff', { vertexColors: true, roughness: 0.85 }));
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    world.add(ground);
  }

  // Striped pastel hills in a ring far away.
  {
    const palettes = [
      ['#ffb3cf', '#fff1e0', '#ffd0e2'], ['#bdeedd', '#fff6e6', '#ffc9dd'],
      ['#ffcfa8', '#fff4dc', '#f7a8c4'], ['#d9c4ff', '#fff2e8', '#ffc0d6'],
    ];
    const mats = palettes.map((c) => { const t = stripeTexture(c, 6, false); t.repeat.set(1, 1); return mat('#fff', { map: t, roughness: 0.6 }); });
    const geo = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + Math.sin(i * 7) * 0.05;
      const r = WORLD_RADIUS + 140 + (i % 3) * 70;
      const hill = new THREE.Mesh(geo, mats[i % mats.length]);
      const s = 45 + ((i * 37) % 35);
      hill.scale.set(s, s * (1.1 + (i % 4) * 0.25), s);
      hill.position.set(Math.cos(a) * r, 140 * 0.06 - 4, Math.sin(a) * r);
      world.add(hill);
    }
  }

  // Sky dome and puffy clouds.
  {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color('#f9b9cc') }, bottom: { value: new THREE.Color('#ffe3c4') } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top, bottom; varying float h; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(0.0, 0.45, h)), 1.); }',
    }));
    world.add(sky);
    const cloudMat = mat('#ffffff', { roughness: 1, emissive: '#ffe6ef', emissiveIntensity: 0.35 });
    const ballGeo = new THREE.SphereGeometry(1, 20, 14);
    for (let i = 0; i < 24; i++) {
      const cloud = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const b = new THREE.Mesh(ballGeo, cloudMat);
        const s = 9 + ((k * 13 + i * 7) % 8);
        b.scale.set(s * 1.3, s * 0.8, s);
        b.position.set((k - 2) * 11, k % 2 ? 4 : 0, ((k * 5) % 7) - 3);
        cloud.add(b);
      }
      const a = (i / 24) * Math.PI * 2;
      cloud.position.set(Math.cos(a) * WORLD_RADIUS * 1.8, 340 + (i % 4) * 25, Math.sin(a) * WORLD_RADIUS * 1.8);
      cloud.lookAt(0, cloud.position.y, 0);
      world.add(cloud);
    }
  }

  const tmp = new THREE.Vector3();
  function pointAt(u, lane = 0) {
    const x = (((u % 1) + 1) % 1) * N, i = Math.floor(x), k = x - i;
    const a = frames[i], b = frames[(i + 1) % N];
    const position = a.pos.clone().lerp(b.pos, k).addScaledVector(a.side, lane * (ROAD_WIDTH / 2 - 2));
    position.y -= 0.06;
    const tangent = tmp.copy(a.tangent).lerp(b.tangent, k).normalize().clone();
    const slope = (b.pos.y - a.pos.y) / step;
    return { position, tangent, slope };
  }

  return { group: world, curve, length, pointAt, bridge: frames[cross].pos.clone(), bridgeU: cross / N, bridgeHalf: BRIDGE.half, jumps: jumps.map((J) => ({ u: J.j / N, gap: J.gapN * step, size: J.size, hit: J.hit })) };
}
