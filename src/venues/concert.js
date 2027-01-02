import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function createConcert(THREE) {
  const group = new THREE.Group();
  group.name = 'concert';
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
  const M = {
    deck: mat(0x2a2433), skirt: mat(0x141119), metal: mat(0x9aa0ad, { metalness: 0.6, roughness: 0.4 }),
    black: mat(0x2b2b36), cone: mat(0x6a6a7a), trim: mat(0xff3d81, { emissive: 0x661030 }),
    barrier: mat(0x555b66, { metalness: 0.5 }), drum: mat(0xb3202f), skin: mat(0xe8e4da),
    brass: mat(0xd9a93c, { metalness: 0.8, roughness: 0.3 }),
  };

  function add(geo, material, x, y, z, parent = group) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (rt, rb, h, m, x, y, z, p, seg = 10) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);

  const staticBars = []; // merged at the end to keep draw calls low
  // Thin bar between two points (used for truss and stands)
  const up = new THREE.Vector3(0, 1, 0);
  function bar(a, b, r, m = M.metal, p = group) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A);
    const mesh = cyl(r, r, d.length(), m, 0, 0, 0, p, 5);
    mesh.position.copy(A).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(up, d.normalize());
    if (p === group) staticBars.push(mesh);
    return mesh;
  }

  // Square box truss from point a to b
  function truss(a, b, s = 0.45) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A), len = dir.length();
    dir.normalize();
    const u = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    const v = new THREE.Vector3().crossVectors(dir, u);
    const corner = (i, t) => A.clone().addScaledVector(dir, t)
      .addScaledVector(u, (i === 0 || i === 3 ? -s : s) / 2)
      .addScaledVector(v, (i < 2 ? -s : s) / 2).toArray();
    const n = Math.max(1, Math.round(len / 0.8));
    for (let i = 0; i < 4; i++) {
      bar(corner(i, 0), corner(i, len), 0.04);
      for (let k = 0; k < n; k++)
        bar(corner(i, (k * len) / n), corner((i + 1) % 4, ((k + 1) * len) / n), 0.018);
    }
  }

  // ---------- Stage ----------
  const H = 1.4; // deck height
  box(18, 0.2, 10, M.deck, 0, H - 0.1, 0);
  box(17.6, H - 0.2, 9.6, M.skirt, 0, (H - 0.2) / 2, 0);
  box(18, 0.1, 0.08, M.trim, 0, H - 0.12, 5.02);
  for (const side of [-1, 1])                       // stairs at both ends
    for (let i = 0; i < 6; i++) {
      const h = H - (i + 1) * (H / 7);
      box(0.4, h, 2, M.deck, side * (9.2 + i * 0.4), h / 2, 2);
    }
  box(5, 0.5, 3, M.skirt, 0, H + 0.25, -2.6);       // drum riser

  // Roof truss rig
  for (const x of [-9, 9]) for (const z of [-4.6, 4.6]) {
    truss([x, 0, z], [x, 9, z]);
    box(1.1, 0.12, 1.1, M.black, x, 0.06, z);
  }
  for (const z of [-4.6, 4.6]) truss([-9, 9, z], [9, 9, z]);
  for (const x of [-9, 9]) truss([x, 9, -4.6], [x, 9, 4.6]);
  truss([-9, 9, 0], [9, 9, 0]);

  // ---------- LED screen ----------
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 224;
  const ctx = canvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  let countdown;
  box(12.4, 5.5, 0.2, M.black, 0, H + 3.7, -4.7);
  add(new THREE.PlaneGeometry(12, 5.2), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, H + 3.7, -4.58);

  // ---------- Band gear ----------
  const drums = new THREE.Group();
  drums.position.set(0, H + 0.5, -2.6);
  group.add(drums);
  const kick = cyl(0.6, 0.6, 0.6, M.drum, 0, 0.6, 0.2, drums, 16); kick.rotation.x = Math.PI / 2;
  const kickSkin = cyl(0.54, 0.54, 0.02, M.skin, 0, 0.6, 0.52, drums, 16); kickSkin.rotation.x = Math.PI / 2;
  for (const [x, y, z, r] of [[-0.55, 1.25, 0, 0.27], [0.55, 1.25, 0, 0.27], [-1.15, 0.8, -0.2, 0.33], [1.15, 0.8, -0.2, 0.4]]) {
    cyl(r, r, 0.3, M.drum, x, y, z, drums);
    cyl(r, r, 0.02, M.skin, x, y + 0.16, z, drums);
    bar([x, 0, z], [x, y, z], 0.03, M.metal, drums);
  }
  for (const [x, y] of [[-1.7, 1.7], [1.7, 1.8]]) {
    bar([x, 0, 0], [x, y, 0], 0.025, M.metal, drums);
    cyl(0.04, 0.45, 0.05, M.brass, x, y, 0, drums, 14);
  }
  for (const x of [-4, 0, 4]) {                     // mic stands
    cyl(0.25, 0.28, 0.05, M.black, x, H + 0.03, 2.6);
    bar([x, H, 2.6], [x, H + 1.5, 2.6], 0.025);
    add(new THREE.IcosahedronGeometry(0.09, 0), M.black, x, H + 1.56, 2.6);
  }

  // ---------- Speakers ----------
  const cones = [], speakerPoints = [];
  function driver(r, x, y, z, parent) {
    const ring = add(new THREE.TorusGeometry(r, r * 0.14, 5, 14), M.black, x, y, z, parent);
    const c = add(new THREE.ConeGeometry(r * 0.92, r * 0.35, 14, 1, true), M.cone, x, y, z + 0.01, parent);
    c.rotation.x = -Math.PI / 2;
    const cap = add(new THREE.IcosahedronGeometry(r * 0.28, 1), M.metal, x, y, z - 0.02, parent);
    cones.push({ c, cap, z });
    return ring;
  }
  function cabinet(w, h, d, x, y, z, drivers, parent = group) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    box(w, h, d, M.black, 0, 0, 0, g);
    box(w - 0.1, h - 0.1, 0.02, M.skirt, 0, 0, d / 2, g);
    for (const [dx, dy, r] of drivers) driver(r, dx, dy, d / 2 + 0.08, g);
    return g;
  }
  for (const s of [-1, 1]) {
    const x = s * 11.2;
    for (let i = 0; i < 2; i++)                     // subs
      cabinet(2, 1.2, 1.4, x, 0.6 + i * 1.22, 4.4, [[-0.48, 0, 0.4], [0.48, 0, 0.4]]);
    cabinet(1.6, 1.5, 1, x, 3.2, 4.4, [[0, -0.22, 0.45], [0, 0.48, 0.16]]);
    for (let i = 0; i < 6; i++) {                   // flown line array, curved
      const g = cabinet(1.4, 0.48, 0.8, s * 9.9, 8.2 - i * 0.52, 5.1 + i * i * 0.012,
        [[-0.4, 0, 0.16], [0, 0, 0.16], [0.4, 0, 0.16]]);
      g.rotation.x = i * 0.045;
    }
    bar([s * 9.9, 8.4, 5.1], [s * 9, 9, 4.6], 0.03);
    speakerPoints.push(new THREE.Vector3(x, 3, 4.8));
  }
  for (const x of [-5.5, -2, 2, 5.5]) {             // floor wedges
    const g = cabinet(1, 0.45, 0.65, x, H + 0.3, 4.1, [[-0.22, 0, 0.16], [0.22, 0, 0.16]]);
    g.rotation.set(-0.55, Math.PI, 0, 'YXZ');
  }

  // ---------- Lights ----------
  const lights = new THREE.Group(); group.add(lights);

  const beamMat = () => new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0.3 } },
    vertexShader: `varying float vT; void main(){ vT = uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying float vT;
      void main(){ gl_FragColor = vec4(color, strength * pow(vT, 1.6)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });

  // Moving heads: a real SpotLight plus a visible beam
  const heads = [];
  const headSpots = [[-7.5, 4.6], [-4.5, 4.6], [-1.5, 4.6], [1.5, 4.6], [4.5, 4.6], [7.5, 4.6], [-6, 0], [6, 0]];
  headSpots.forEach(([x, z], i) => {
    const y = 8.55;
    box(0.4, 0.2, 0.4, M.black, x, y + 0.15, z, lights);
    const pivot = new THREE.Group(); pivot.position.set(x, y - 0.15, z); lights.add(pivot);
    const can = cyl(0.2, 0.28, 0.55, M.black, 0, -0.1, 0, pivot);
    const lensMat = new THREE.MeshBasicMaterial();
    add(new THREE.CircleGeometry(0.23, 12), lensMat, 0, -0.29, 0, can).rotation.x = Math.PI / 2;
    const len = 13;
    const geo = new THREE.ConeGeometry(1.3, len, 20, 1, true);
    geo.translate(0, -len / 2 - 0.35, 0);
    const beam = add(geo, beamMat(), 0, 0, 0, pivot);
    const spot = new THREE.SpotLight(0xffffff, 250, 24, 0.22, 0.5, 1.4);
    if(i===1||i===4)pivot.add(spot, spot.target);
    spot.target.position.set(0, -1, 0);
    heads.push({ pivot, beam, spot, lensMat, i });
  });

  // PAR cans on the back and side truss
  const pars = [];
  function par(x, y, z, rx) {
    const m = new THREE.MeshBasicMaterial();
    const can = cyl(0.2, 0.24, 0.4, M.black, x, y, z, lights);
    can.rotation.x = rx;
    add(new THREE.CircleGeometry(0.17, 10), m, 0, -0.21, 0, can).rotation.x = Math.PI / 2;
    pars.push(m);
  }
  for (let x = -8; x <= 8; x += 1.6) par(x, 8.55, -4.3, -0.6);
  for (let x = -8; x <= 8; x += 1.6) par(x, H + 0.15, -4.1, Math.PI - 0.4);

  const washes = [-6, 0, 6].map(x => {
    const l = new THREE.PointLight(0xffffff, 40, 16, 1.6);
    l.position.set(x, 4, -2.5); if(x===0)lights.add(l); return l;
  });
  const front = new THREE.PointLight(0xfff1dd, 45, 20, 1.5);
  front.position.set(0, 6, 7); lights.add(front);

  const strobeMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
  for (const x of [-7, -3, 3, 7]) box(0.6, 0.25, 0.15, strobeMat, x, 8.6, 4.95, lights);
  const strobeLight = new THREE.PointLight(0xffffff, 0, 30, 1.2);
  strobeLight.position.set(0, 7, 6); lights.add(strobeLight);

  const lasers = [];
  for (let i = 0; i < 10; i++) {
    const geo = new THREE.CylinderGeometry(0.015, 0.015, 30, 4);
    geo.translate(0, 15, 0);
    const l = add(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
      i < 5 ? -3 : 3, H + 0.3, -3.9, lights);
    lasers.push(l);
  }

  // ---------- Crowd barrier ----------
  for (let x = -9; x < 9; x += 1.5) {
    for (const y of [0.15, 1.1]) bar([x, y, 7], [x + 1.5, y, 7], 0.05, M.barrier);
    for (let k = 0; k < 5; k++) bar([x + k * 0.3 + 0.15, 0.15, 7], [x + k * 0.3 + 0.15, 1.1, 7], 0.025, M.barrier);
    bar([x, 0, 7], [x, 1.1, 7], 0.05, M.barrier);
  }

  // Merge the fixed truss, barrier and stand bars into one mesh per material
  const byMat = new Map();
  for (const m of staticBars) {
    m.updateMatrix();
    const g = m.geometry.toNonIndexed().applyMatrix4(m.matrix);
    const e = byMat.get(m.material) || byMat.set(m.material, { pos: [], nor: [] }).get(m.material);
    for (const v of g.attributes.position.array) e.pos.push(v);
    for (const v of g.attributes.normal.array) e.nor.push(v);
    group.remove(m); m.geometry.dispose(); g.dispose();
  }
  for (const [material, { pos, nor }] of byMat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    add(g, material, 0, 0, 0);
  }

  // Batch fixed cabinets and backline hardware. Moving optics and drivers retain their transforms.
  const moving = new Set([...heads.map(head => head.pivot), ...lasers, ...cones.flatMap(({c, cap}) => [c, cap])]);
  const fixed = new Map();
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.attributes.uv) return;
    for (let parent = mesh; parent; parent = parent.parent) if (moving.has(parent)) return;
    const list = fixed.get(mesh.material) || [];
    list.push(mesh);
    fixed.set(mesh.material, list);
  });
  for (const [material, meshes] of fixed) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return geometry.applyMatrix4(mesh.matrixWorld);
    });
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!merged) continue;
    group.add(new THREE.Mesh(merged, material));
    for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  }

  // ---------- Show control ----------
  const state = { mode: 'party', lights: true, lasers: true };
  const col = new THREE.Color();
  let time = 0, frame = 0;

  function drawScreen(hue, pulse, spectrum) {
    ctx.fillStyle = '#08060f'; ctx.fillRect(0, 0, 512, 224);
    for (let i = 0; i < 32; i++) {
      const bin = Math.round(2 * Math.pow(180, i / 31));
      const h = 4 + (spectrum ? spectrum[bin] / 255 : pulse) * 104;
      ctx.fillStyle = `hsl(${(hue * 360 + i * 5) % 360} 90% 55%)`;
      ctx.fillRect(i * 16 + 2, 224 - h, 12, h);
    }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 23px system-ui';
    ctx.fillText(countdown?.heading ?? 'VIOLET LIVE', 256, 28, 485);
    ctx.font = 'bold 56px monospace';
    ctx.fillText(countdown?.time ?? '', 256, 83, 485);
    screenTex.needsUpdate = true;
  }

  let beats = 0, previous = 0, lastHit = -1, beatLength = 60/124;
  function update(seconds, pulse, spectrum, strobe = false, audioCue = null) {
    time = seconds;
    if (Math.abs(time-lastHit)>1 || time<lastHit) lastHit=time-1;
    if (audioCue ? audioCue.beat : pulse>0.22 && pulse>previous+0.025 && time-lastHit>0.21) {
      const interval=time-lastHit;
      if(interval<.85)beatLength=.7*beatLength+.3*interval;
      beats++; lastHit=time;
    }
    previous=pulse;
    const chill = state.mode === 'chill';
    const speed = chill ? 0.3 : 1;
    const sweep = audioCue ? beats * .65 : time;
    const hue = chill ? 0.6 + Math.sin(time * 0.1) * 0.12 : (Math.floor(beats / 4) * 0.17) % 1;
    const on = state.lights ? 1 : 0;

    for (const h of heads) {
      const p = sweep * speed + h.i * 0.8;
      h.pivot.rotation.x = THREE.MathUtils.lerp(h.pivot.rotation.x,Math.sin(p * 1.3) * 0.45 - 0.15,audioCue ? .19 : 1);
      h.pivot.rotation.z = THREE.MathUtils.lerp(h.pivot.rotation.z,Math.sin(p * 0.9) * 0.5,audioCue ? .19 : 1);
      col.setHSL((hue + (h.i % 2) * 0.33) % 1, 1, 0.55);
      h.spot.color.copy(col);
      h.spot.intensity = on * (audioCue ? 55 + pulse * (chill ? 150 : 470) : chill ? 120 : 160 + pulse * 220);
      h.beam.visible = state.lights;
      h.beam.material.uniforms.color.value.copy(col);
      h.beam.material.uniforms.strength.value = audioCue ? .07 + pulse * .34 : chill ? 0.16 : 0.2 + pulse * 0.18;
      h.lensMat.color.copy(col).multiplyScalar(on || 0.08);
    }
    pars.forEach((m, i) => {
      const chase = chill || (Math.floor(beats * 2) + i) % 3 === 0 ? 1 : 0.2;
      m.color.setHSL((hue + i * 0.03) % 1, 1, 0.6).multiplyScalar(on ? chase*(audioCue ? .25+pulse : 1) : 0.05);
    });
    washes.forEach((l, i) => {
      l.color.setHSL((hue + i * 0.12) % 1, 0.9, 0.55);
      l.intensity = on * (audioCue ? 8 + pulse * 95 : chill ? 30 : 20 + pulse * 40);
    });
    front.intensity = on * 45;

    const flash = state.lights && strobe;
    strobeMat.color.setScalar(flash ? 1 : 0.02);
    strobeLight.intensity = flash ? 200 : 0;

    lasers.forEach((l, i) => {
      l.visible = state.lights && state.lasers && !chill && (!audioCue || audioCue.laser);
      const k = i % 5 - 2;
      l.rotation.z = k * 0.28 + Math.sin(sweep * 1.5) * 0.3 * (i < 5 ? 1 : -1);
      l.rotation.x = 0.85 + Math.sin(sweep * 0.7) * 0.25;
      l.material.color.setHSL((hue + 0.5) % 1, 1, 0.55);
    });

    const thump = pulse * 0.085;
    for (const { c, cap, z } of cones) {
      c.position.z = z + 0.01 + thump;
      cap.position.z = z - 0.02 + thump;
    }
    if (frame++ % 3 === 0 && group.visible && group.parent?.visible !== false) drawScreen(hue, pulse, spectrum);
  }

  // Axis-aligned boxes for player collision, in the concert's local space
  const aabb = (x0, x1, z0, z1) => new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 3, z1));
  const colliders = [aabb(-11.6, 11.6, -5, 5.1), aabb(-9, 9, 6.9, 7.1), aabb(-12.3, -10.1, 3.6, 5.2), aabb(10.1, 12.3, 3.6, 5.2)];

  return {
    group, update, speakerPoints, colliders, state,
    stageHeight: H,
    beatPhase: () => beats+Math.min(.99,Math.max(0,time-lastHit)/beatLength),
    setCountdown: value => { countdown = value; },
  };
}
