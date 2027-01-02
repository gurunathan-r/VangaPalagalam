export function createClub(THREE, { name = 'Club Violet' } = {}) {
  const group = new THREE.Group();
  group.name = 'club';
  const W = 32, D = 40, H = 9;
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
  const M = {
    floor: mat(0x1c1a26, { roughness: 0.55 }), wall: mat(0x241c38), black: mat(0x2b2b36),
    cone: mat(0x6a6a7a), metal: mat(0x9aa0ad, { metalness: 0.6, roughness: 0.4 }),
    wood: mat(0x5a3428), top: mat(0x14141a, { metalness: 0.5, roughness: 0.25 }),
    sofa: mat(0x7a2150), door: mat(0x0b0a10),
  };
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const pink = glow(0xff3d81), cyan = glow(0x2de2e6);

  function add(geo, material, x, y, z, parent = group) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (rt, rb, h, m, x, y, z, p, seg = 10) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);

  // Solid things players bump into (local space)
  const colliders = [], seats = [];
  const solid = (x, z, w, d, h = 3) => colliders.push(new THREE.Box3(
    new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h, z + d / 2)));

  // ---------- Room: walls face inward only, so an outside camera sees through them ----------
  add(new THREE.PlaneGeometry(W, D), M.floor, 0, 0, 0).rotation.x = -Math.PI / 2;
  for (const [w, x, z, ry] of [[W, 0, -D / 2, 0], [W, 0, D / 2, Math.PI], [D, -W / 2, 0, Math.PI / 2], [D, W / 2, 0, -Math.PI / 2]]) {
    const wall = add(new THREE.PlaneGeometry(w, H), M.wall, x, H / 2, z);
    wall.rotation.y = ry;
    for (const [y, m] of [[0.15, pink], [H - 1.2, cyan]])
      add(new THREE.PlaneGeometry(w, 0.1), m, 0, y - H / 2, 0.03, wall);
  }
  add(new THREE.PlaneGeometry(W, D), M.wall, 0, H, 0).rotation.x = Math.PI / 2;   // ceiling
  solid(0, -D / 2, W, 0.6, H); solid(0, D / 2, W, 0.6, H);
  solid(-W / 2, 0, 0.6, D, H); solid(W / 2, 0, 0.6, D, H);
  const door = add(new THREE.PlaneGeometry(3.2, 3.4), M.door, 0, 1.7, D / 2 - 0.05);
  door.rotation.y = Math.PI;

  // ---------- Dance floor ----------
  const N = 10, TILE = 1.4, FZ = -2;              // 14 x 14 m, centred at z = -2
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE - 0.06, 0.06, TILE - 0.06), glow(0xffffff), N * N);
  const o = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < N * N; i++) {
    o.position.set(((i % N) - (N - 1) / 2) * TILE, 0.03, FZ + (Math.floor(i / N) - (N - 1) / 2) * TILE);
    o.updateMatrix();
    tiles.setMatrixAt(i, o.matrix);
    tiles.setColorAt(i, col.set(0x222222));
  }
  group.add(tiles);

  // ---------- Speakers ----------
  const cones = [];
  function cabinet(x, y, z, ry, w, h, drivers) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry; group.add(g);
    box(w, h, 0.9, M.black, 0, 0, 0, g);
    for (const [dx, dy, r] of drivers) {
      add(new THREE.TorusGeometry(r, r * 0.14, 5, 14), M.metal, dx, dy, 0.48, g);
      const c = add(new THREE.ConeGeometry(r * 0.92, r * 0.35, 14, 1, true), M.cone, dx, dy, 0.49, g);
      c.rotation.x = -Math.PI / 2;
      cones.push(c);
    }
  }
  for (const [x, z, ry] of [[-9, -12, 0.5], [9, -12, -0.5], [-9, 8, 2.6], [9, 8, -2.6]]) {
    cabinet(x, 0.7, z, ry, 1.6, 1.4, [[0, 0, 0.58]]);
    cabinet(x, 2.2, z, ry, 1.3, 1.6, [[0, -0.3, 0.42], [0, 0.45, 0.2]]);
    solid(x, z, 1.7, 1.7);
  }

  // ---------- DJ booth and screen ----------
  box(12, 0.8, 4.5, M.black, 0, 0.4, -17.4);
  box(12, 0.08, 0.08, pink, 0, 0.78, -15.12);
  box(5, 1.1, 1.2, M.top, 0, 1.35, -16.2);
  box(4.6, 0.12, 0.05, cyan, 0, 1.35, -15.58);
  solid(0, -17.4, 12, 4.5);
  const boothLight = new THREE.PointLight(0x9fdcff, 14, 8, 1.5);
  boothLight.position.set(0, 3.6, -15.2); group.add(boothLight);
  const platters = [-1.4, 1.4].map(x => {
    box(1.3, 0.12, 0.9, M.black, x, 1.96, -16.2);
    const p = cyl(0.38, 0.38, 0.06, M.metal, x, 2.05, -16.2, group, 16);
    box(0.05, 0.02, 0.34, M.door, 0, 0.04, 0.17, p);
    return p;
  });
  box(0.9, 0.16, 0.8, M.metal, 0, 1.98, -16.2);

  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  let screenText = name;
  add(new THREE.PlaneGeometry(12, 4.5), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, 4.2, -D / 2 + 0.1);

  // ---------- Bar (left wall) ----------
  box(1.2, 1.15, 12, M.wood, -12.4, 0.575, 3);
  box(1.5, 0.1, 12.3, M.top, -12.35, 1.2, 3);
  box(0.06, 0.08, 12, cyan, -11.78, 1.05, 3);
  solid(-12.4, 3, 1.6, 12.3);
  const bottleGeo = new THREE.CylinderGeometry(0.07, 0.11, 0.45, 6);
  const bottleMats = [0x3ddc84, 0xffb020, 0x2de2e6, 0xff5d73].map(c => mat(c, { emissive: c, emissiveIntensity: 0.45 }));
  for (const y of [1.5, 2.3, 3.1]) {
    box(0.5, 0.08, 11, M.wood, -15.7, y, 3);
    for (let i = 0; i < 26; i++) add(bottleGeo, bottleMats[(i + Math.round(y)) % 4], -15.65, y + 0.27, -2.2 + i * 0.42);
  }
  for (let z = -1.8; z <= 8; z += 1.6) {
    solid(-10.9, z, 0.7, 0.7);
    seats.push({x:-10.9, z, height:0.86, yaw:-Math.PI/2, label:'bar stool', collider:colliders.length-1});
    cyl(0.35, 0.35, 0.12, M.sofa, -10.9, 0.8, z);
    cyl(0.05, 0.05, 0.75, M.metal, -10.9, 0.38, z);
    cyl(0.28, 0.3, 0.05, M.metal, -10.9, 0.03, z);
  }

  // ---------- Lounge (right wall) ----------
  for (const z of [-4, 3, 10]) {
    box(1.2, 0.5, 4.4, M.sofa, 14.6, 0.35, z);
    box(0.4, 1.3, 4.4, M.sofa, 15.4, 0.75, z);
    for (const s of [-1, 1]) {
      box(2.6, 0.5, 1, M.sofa, 13.2, 0.35, z + s * 2.6);
      box(2.6, 1.3, 0.3, M.sofa, 13.2, 0.75, z + s * 3.1);
    }
    cyl(0.8, 0.8, 0.08, M.top, 12.6, 0.65, z);
    cyl(0.08, 0.3, 0.65, M.metal, 12.6, 0.32, z);
    cyl(0.1, 0.1, 0.25, pink, 12.6, 0.82, z);
    solid(14.9, z, 1.8, 4.4);
    for(const dz of [-1.4,0,1.4])seats.push({x:14.5,z:z+dz,height:0.6,yaw:-Math.PI/2,label:'sofa',collider:colliders.length-1});
    for(const side of [-1,1]){
      solid(13.2,z+side*2.65,2.6,1.2);
      for(const x of [12.5,13.8])seats.push({x,z:z+side*2.6,height:0.6,yaw:side>0?Math.PI:0,label:'sofa',collider:colliders.length-1});
    }
    solid(12.6,z,1.6,1.6);
  }
  // High tables near the entrance
  for (const x of [-7, 7]) {
    cyl(0.55, 0.55, 0.07, M.top, x, 1.15, 14);
    cyl(0.07, 0.35, 1.12, M.metal, x, 0.57, 14);
    solid(x, 14, 0.9, 0.9, 1.2);
  }

  // ---------- DJ ----------
  const dj = new THREE.Group();
  dj.position.set(0, 0.8, -17.15);                 // on the platform, behind the decks
  group.add(dj);
  const skin = mat(0xc98d68), shirt = mat(0xffb020, { emissive: 0x3a2400 }), jeans = mat(0x2f4a7a),
    hair = mat(0x1a1210), shoe = mat(0xe8e8f0);
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // A limb is a cylinder stretched between two points every frame
  const limb = (r0, r1, m) => cyl(r1, r0, 1, m, 0, 0, 0, dj, 6);
  const span = new THREE.Vector3(), upAxis = V(0, 1, 0);
  function place(mesh, a, b) {
    span.subVectors(b, a);
    mesh.position.copy(a).addScaledVector(span, 0.5);
    mesh.scale.y = span.length();
    mesh.quaternion.setFromUnitVectors(upAxis, span.normalize());
  }
  const legs = [-1, 1].map(side => {
    box(0.18, 0.1, 0.32, shoe, side * 0.17, 0.05, 0.05, dj);
    return { side, thigh: limb(0.11, 0.09, jeans), shin: limb(0.09, 0.07, jeans), hip: V(), knee: V(), foot: V(side * 0.17, 0.1, 0) };
  });
  const body = new THREE.Group(); dj.add(body);    // hips upward
  box(0.42, 0.18, 0.26, jeans, 0, 0, 0, body);
  cyl(0.3, 0.21, 0.6, shirt, 0, 0.38, 0, body, 8).scale.z = 0.65;
  const head = new THREE.Group(); head.position.y = 0.76; body.add(head);
  cyl(0.07, 0.08, 0.14, skin, 0, 0, 0, head);
  add(new THREE.IcosahedronGeometry(0.19, 1), skin, 0, 0.2, 0, head);
  add(new THREE.SphereGeometry(0.205, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 0.23, -0.015, head);
  for (const x of [-0.07, 0.07]) box(0.09, 0.05, 0.03, M.door, x, 0.23, 0.175, head);   // shades
  add(new THREE.TorusGeometry(0.22, 0.025, 5, 14, Math.PI), M.metal, 0, 0.22, 0, head); // headphones
  for (const x of [-0.22, 0.22]) cyl(0.085, 0.085, 0.08, pink, x, 0.2, 0, head).rotation.z = Math.PI / 2;
  const arms = [-1, 1].map(side => ({
    side, upper: limb(0.085, 0.065, shirt), fore: limb(0.065, 0.05, skin),
    fist: add(new THREE.IcosahedronGeometry(0.075, 0), skin, 0, 0, 0, dj),
    shoulder: V(), elbow: V(), hand: V(side * 0.6, 1.3, 0.55),
  }));
  const goal = V();

  // Moves change every 8 beats: mix, fist pump, hands up, headphone cue
  function animateDJ(dt, beats, playing) {
    const phase = (beats % 1) * Math.PI * 2;
    const energy = playing ? 1 : 0.25;
    const move = playing ? Math.floor(beats / 8) % 4 : 0;
    const bounce = (0.5 + 0.5 * Math.cos(phase)) * 0.09 * energy;   // lowest point between beats
    body.position.set(Math.sin(beats * Math.PI / 2) * 0.1 * energy, 0.98 - bounce, 0);
    body.rotation.set(0.08 + bounce * 0.8, Math.sin(beats * Math.PI / 4) * 0.22 * energy, -body.position.x * 0.5);
    head.rotation.x = Math.cos(phase - 0.6) * 0.22 * energy;
    head.rotation.z = move === 3 && playing ? 0.22 : 0;
    body.updateMatrix(); head.updateMatrix();

    for (const l of legs) {
      l.hip.set(l.side * 0.12, -0.04, 0).applyMatrix4(body.matrix);
      l.knee.lerpVectors(l.foot, l.hip, 0.5);
      l.knee.z += 0.04 + bounce * 1.6;
      place(l.thigh, l.hip, l.knee);
      place(l.shin, l.knee, l.foot);
    }
    for (const a of arms) {
      const right = a.side > 0;
      a.shoulder.set(a.side * 0.3, 0.6, 0).applyMatrix4(body.matrix);
      goal.set(a.side * 0.55 + Math.sin(phase + a.side) * 0.07 * energy, 1.32, 0.66);   // on the deck
      if (move === 1 && right) goal.set(0.55, 2.0 + Math.cos(phase) * 0.22, 0.25);
      if (move === 2) goal.set(a.side * (0.6 + Math.sin(beats * Math.PI) * 0.12), 2.1 + Math.cos(phase) * 0.14, 0.15);
      if (move === 3 && !right) goal.set(-0.27, body.position.y + 0.97, 0.06);          // hold headphone
      a.hand.lerp(goal, 1 - Math.exp(-dt * 14));
      a.elbow.lerpVectors(a.shoulder, a.hand, 0.5);
      a.elbow.x += a.side * 0.16; a.elbow.y -= 0.12;
      place(a.upper, a.shoulder, a.elbow);
      place(a.fore, a.elbow, a.hand);
      a.fist.position.copy(a.hand);
    }
  }

  // ---------- Light rig ----------
  const lights = new THREE.Group(); group.add(lights);
  for (const z of [FZ - 7, FZ + 7]) box(15, 0.18, 0.18, M.metal, 0, H - 0.6, z);
  for (const x of [-7.5, 7.5]) box(0.18, 0.18, 14, M.metal, x, H - 0.6, FZ);

  const beamMat = () => new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0.2 } },
    vertexShader: `varying float vT; void main(){ vT = uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying float vT;
      void main(){ gl_FragColor = vec4(color, strength * pow(vT, 1.6)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const heads = [[-7.5, -9], [7.5, -9], [-7.5, -2], [7.5, -2], [-7.5, 5], [7.5, 5]].map(([x, z], i) => {
    const pivot = new THREE.Group(); pivot.position.set(x, H - 0.9, z); lights.add(pivot);
    cyl(0.18, 0.26, 0.5, M.black, 0, -0.05, 0, pivot);
    const lens = glow(0xffffff);
    add(new THREE.CircleGeometry(0.22, 12), lens, 0, -0.31, 0, pivot).rotation.x = Math.PI / 2;
    const geo = new THREE.ConeGeometry(1.1, 9, 20, 1, true);
    geo.translate(0, -4.8, 0);
    const beam = add(geo, beamMat(), 0, 0, 0, pivot);
    const spot = new THREE.SpotLight(0xffffff, 200, 20, 0.25, 0.5, 1.4);
    spot.target.position.set(0, -1, 0);
    pivot.add(spot, spot.target);
    return { pivot, beam, spot, lens, i };
  });

  // Disco ball and the dots it throws round the room
  const ballPos = new THREE.Vector3(0, H - 1.2, FZ);
  const ballGeo = new THREE.IcosahedronGeometry(0.7, 2);   // one shade per facet = mirror tiles
  const shades = [];
  for (let i = 0; i < ballGeo.attributes.position.count / 3; i++) {
    const v = 0.15 + ((i * 37) % 17) / 20;
    for (let k = 0; k < 3; k++) shades.push(v * 0.8, v * 0.85, v);
  }
  ballGeo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  const ball = add(ballGeo, new THREE.MeshBasicMaterial({ vertexColors: true }), ballPos.x, ballPos.y, ballPos.z, lights);
  cyl(0.02, 0.02, 0.5, M.metal, 0, H - 0.25, FZ);
  const DOTS = 220;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.09, 6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), DOTS);
  dots.frustumCulled = false;
  const dirs = Array.from({ length: DOTS }, (_, i) => {
    const y = 0.75 - (i / DOTS) * 1.65, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  lights.add(dots);
  const planes = [[0, W / 2 - 0.06], [1, H, 0.06], [2, D / 2 - 0.12]];
  const dir = new THREE.Vector3(), nrm = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  function moveDots(angle) {
    dirs.forEach((d, i) => {
      dir.copy(d).applyAxisAngle(nrm.set(0, 1, 0), angle);
      let best = Infinity, axis = 0;
      for (let a = 0; a < 3; a++) {
        const v = dir.getComponent(a);
        if (!v) continue;
        const limit = a === 1 ? (v > 0 ? H : 0.08) : Math.sign(v) * planes[a][1];
        const t = (limit - ballPos.getComponent(a)) / v;
        if (t < best) { best = t; axis = a; }
      }
      o.position.copy(ballPos).addScaledVector(dir, best);
      nrm.set(0, 0, 0).setComponent(axis, -Math.sign(dir.getComponent(axis)));
      o.quaternion.setFromUnitVectors(zAxis, nrm);
      o.updateMatrix();
      dots.setMatrixAt(i, o.matrix);
    });
    dots.instanceMatrix.needsUpdate = true;
  }

  const washes = [[-8, -8], [8, -8], [-11, 4], [11, 4], [0, 13]].map(([x, z]) => {
    const l = new THREE.PointLight(0xffffff, 45, 18, 1.5);
    l.position.set(x, 4.5, z); lights.add(l); return l;
  });
  const barLight = new THREE.PointLight(0xffc890, 14, 9, 1.5);
  barLight.position.set(-13.5, 3.8, 3); group.add(barLight);

  const lasers = [];
  for (let i = 0; i < 12; i++) {
    const geo = new THREE.CylinderGeometry(0.012, 0.012, 17, 4);
    geo.translate(0, 8.5, 0);
    lasers.push(add(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
      i < 6 ? -4 : 4, 3.2, -18.5, lights));
  }
  const strobeMat = glow(0x111111);
  for (const x of [-5, 0, 5]) box(0.7, 0.2, 0.2, strobeMat, x, H - 0.75, FZ - 7, lights);
  const strobeLight = new THREE.PointLight(0xffffff, 0, 35, 1.2);
  strobeLight.position.set(0, 6, FZ); lights.add(strobeLight);

  // ---------- Show control ----------
  const state = { mode: 'party', lights: true, lasers: true };
  let time = 0, frame = 0;

  function drawScreen(hue, pulse) {
    ctx.fillStyle = '#08060f'; ctx.fillRect(0, 0, 512, 192);
    for (let i = 0; i < 32; i++) {
      const h = 15 + Math.abs(Math.sin(time * 3 + i * 0.7)) * 55 + pulse * 30;
      ctx.fillStyle = `hsl(${(hue * 360 + i * 5) % 360} 90% 55%)`;
      ctx.fillRect(i * 16 + 2, 192 - h, 12, h);
    }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold ${54 + pulse * 6}px system-ui, sans-serif`;
    ctx.fillText(screenText, 256, 55, 490);
    screenTex.needsUpdate = true;
  }

  function update(dt, playhead, pulse, playing, strobe = false) {
    time = playhead;
    const beats = time * 2, n = Math.floor(beats);
    const chill = state.mode === 'chill';
    const speed = chill ? 0.3 : 1;
    const hue = chill ? 0.6 + Math.sin(time * 0.1) * 0.12 : (Math.floor(beats / 4) * 0.17) % 1;
    const on = state.lights ? 1 : 0;

    // dance floor: ripple in chill mode, checker then rings in party mode
    for (let i = 0; i < N * N; i++) {
      const x = i % N, z = Math.floor(i / N), r = Math.hypot(x - 4.5, z - 4.5);
      let h = hue + r * 0.04, l = 0.25 + Math.sin(time - r * 0.8) * 0.1;
      if (!chill) {
        const checker = Math.floor(beats / 8) % 2 === 0;
        const lit = checker ? (x + z + n) % 2 === 0 : Math.floor(r - beats * 2) % 3 === 0;
        h = hue + ((x + z) % 3) * 0.12;
        l = lit ? 0.38 + pulse * 0.2 : 0.07;
      }
      tiles.setColorAt(i, col.setHSL(((h % 1) + 1) % 1, 0.95, on && state.floor !== false ? l : 0.03));
    }
    tiles.instanceColor.needsUpdate = true;

    for (const h of heads) {
      const p = time * speed + h.i * 1.1;
      h.pivot.rotation.x = Math.sin(p * 1.3) * 0.5;
      h.pivot.rotation.z = (h.pivot.position.x < 0 ? 0.45 : -0.45) + Math.sin(p * 0.9) * 0.4;
      col.setHSL((hue + (h.i % 2) * 0.33) % 1, 1, 0.55);
      h.spot.color.copy(col);
      h.spot.intensity = on * (chill ? 90 : 120 + pulse * 180);
      h.beam.visible = state.lights;
      h.beam.material.uniforms.color.value.copy(col);
      h.beam.material.uniforms.strength.value = chill ? 0.1 : 0.14 + pulse * 0.14;
      h.lens.color.copy(col).multiplyScalar(on || 0.08);
    }

    const angle = time * (chill ? 0.12 : 0.35);
    ball.rotation.y = angle;
    dots.visible = state.lights && state.disco !== false;
    moveDots(angle);
    dots.material.color.setHSL(hue, 0.35, 0.75);

    washes.forEach((l, i) => {
      l.color.setHSL((hue + i * 0.14) % 1, 0.9, 0.55);
      l.intensity = on * (chill ? 35 : 25 + pulse * 45);
    });

    lasers.forEach((l, i) => {
      l.visible = state.lights && state.lasers && !chill;
      const k = (i % 6) - 2.5;
      l.rotation.z = k * 0.3 + Math.sin(time * 1.4) * 0.3 * (i < 6 ? 1 : -1);
      l.rotation.x = 1.45 + Math.sin(time * 0.8) * 0.17;
      l.material.color.setHSL((hue + 0.5) % 1, 1, 0.55);
    });

    const flash = state.lights && strobe;
    strobeMat.color.setScalar(flash ? 1 : 0.02);
    strobeLight.intensity = flash ? 220 : 0;

    animateDJ(dt, beats, playing);

    const thump = playing ? pulse * 0.07 : 0;
    for (const c of cones) c.position.z = 0.49 + thump;
    if (playing) platters.forEach(p => (p.rotation.y -= dt * 3.5));
    if (frame++ % 3 === 0 && group.visible && group.parent?.visible !== false) drawScreen(hue, pulse);
  }

  return {
    group, update, colliders, seats, state,
    size: { width: W, depth: D, height: H },
    danceFloor: { x: 0, z: FZ, size: N * TILE },
    setScreenText: t => { screenText = String(t); },
  };
}
