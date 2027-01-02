// Cafe interior for Three.js. 1 unit = 1 metre. Counter at -Z, door at +Z, windows on the -X wall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function createCafe(menuItems) {
  const group = new THREE.Group();
  const W = 16, D = 16, H = 4.4;

  // ---------- Procedural textures ----------
  function texture(w, h, rx, ry, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const planks = (rx, ry, base) => texture(512, 512, rx, ry, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const off = rnd(0, h);
      for (const y0 of [off - h, off]) {
        g.fillStyle = `hsl(${base} ${rnd(38, 48)}% ${rnd(24, 34)}%)`; g.fillRect(i * 64, y0, 64, h);
        g.fillStyle = '#1c100899'; g.fillRect(i * 64, y0, 64, 2);
      }
      g.fillStyle = '#1c100899'; g.fillRect(i * 64, 0, 2, h);
    }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(30,14,4,${rnd(0.05, 0.25)})`; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(8, 50)); }
  });
  const brick = texture(512, 512, 5, 1.4, (g, w, h) => {
    g.fillStyle = '#c9b9a6'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 16; r++) for (let c = -1; c < 8; c++) {
      g.fillStyle = `hsl(${rnd(10, 20)} ${rnd(40, 55)}% ${rnd(28, 42)}%)`;
      g.fillRect(c * 68 + (r % 2) * 34 + 3, r * 32 + 3, 62, 26);
    }
  });
  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    floor: std({ map: planks(3, 3, 26), roughness: 0.55 }),
    wood: std({ map: planks(1, 1, 24), roughness: 0.45 }),
    brick: std({ map: brick, roughness: 0.95 }),
    plaster: std({ color: 0xd9cbb4, roughness: 0.95 }),
    green: std({ color: 0x2f4a3c, roughness: 0.8 }),
    metal: std({ color: 0x1d1d20, roughness: 0.35, metalness: 0.8 }),
    steel: std({ color: 0xd8dade, roughness: 0.2, metalness: 1 }),
    brass: std({ color: 0xc9a45c, roughness: 0.3, metalness: 1 }),
    marble: std({ color: 0xece8e1, roughness: 0.2 }),
    leather: std({ color: 0x8a4a26, roughness: 0.5 }),
    ceramic: std({ color: 0xf4efe6, roughness: 0.2 }),
    leaf: std({ color: 0x3f7d3a, roughness: 0.7, flatShading: true }),
    pot: std({ color: 0xb8653f, roughness: 0.8 }),
    bread: std({ color: 0xc8863a, roughness: 0.7 }),
    glass: std({ color: 0xbfe0ea, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18, depthWrite: false }),
  };

  function mesh(geo, m, x, y, z, parent = group) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = !m.transparent; parent.add(o);
    return o;
  }
  const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const soft = (w, h, d, m, x, y, z, p, r = 0.04) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z, p);
  const cyl = (rt, rb, h, m, x, y, z, p, s = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, s), m, x, y, z, p);
  const colliders = [];                                    // [x0, x1, z0, z1]
  const solid = (x, z, w, d) => colliders.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);

  // ---------- Room ----------
  function wall(w, h, m, x, y, z, ry, rx = 0) {
    const p = mesh(new THREE.PlaneGeometry(w, h), m, x, y, z); p.rotation.set(rx, ry, 0); p.castShadow = false; return p;
  }
  wall(W, D, M.floor, 0, 0, 0, 0, -Math.PI / 2);
  wall(W, D, M.plaster, 0, H, 0, 0, Math.PI / 2);
  wall(W, H, M.green, 0, H / 2, -D / 2, 0);
  wall(W, H, M.plaster, 0, H / 2, D / 2, Math.PI);
  wall(D, H, M.plaster, -W / 2, H / 2, 0, Math.PI / 2);
  wall(D, H, M.brick, W / 2, H / 2, 0, -Math.PI / 2);
  for (let x = -6; x <= 6; x += 3) box(0.2, 0.22, D, M.wood, x, H - 0.11, 0);

  // ---------- Windows with a street outside ----------
  const view = document.createElement('canvas'); view.width = 1024; view.height = 256;
  const g = view.getContext('2d');
  const viewTex = new THREE.CanvasTexture(view); viewTex.colorSpace = THREE.SRGBColorSpace;
  const viewMat = new THREE.MeshBasicMaterial({ map: viewTex });
  const houses = Array.from({ length: 14 }, (_, i) => ({ x: i * 76, h: rnd(90, 180), hue: rnd(5, 45) }));
  const drops = Array.from({ length: 420 }, () => ({ x: rnd(0, 1024), y: rnd(0, 256), v: rnd(220, 380) }));
  [-4.4, 0, 4.4].forEach((z, i) => {
    const geo = new THREE.PlaneGeometry(3.4, 2.5), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + (2 - i)) / 3);   // one street across three panes
    const pane = mesh(geo, viewMat, -W / 2 + 0.03, 2.15, z); pane.rotation.y = Math.PI / 2; pane.castShadow = false;
    for (const y of [0.86, 2.55, 3.44]) box(0.12, 0.09, 3.5, M.metal, -W / 2 + 0.08, y, z).castShadow = false;
    for (const dz of [-1.7, 0, 1.7]) box(0.12, 2.65, 0.08, M.metal, -W / 2 + 0.08, 2.15, z + dz).castShadow = false;
  });

  // ---------- Counter ----------
  box(8, 1.05, 0.9, M.wood, 1, 0.525, -5.6);
  for (let x = -2.8; x <= 4.8; x += 0.32) box(0.07, 0.95, 0.04, M.wood, x, 0.5, -5.13);
  soft(8.3, 0.08, 1.1, M.marble, 1, 1.09, -5.6, undefined, 0.02);
  solid(1, -5.6, 8.3, 1.2); solid(1, -7.2, 8.3, 1.6);
  // espresso machine
  soft(1.3, 0.55, 0.6, M.steel, -1.6, 1.41, -5.7, undefined, 0.1);
  box(1.1, 0.06, 0.5, M.metal, -1.6, 1.72, -5.7);
  for (const x of [-1.9, -1.3]) {
    cyl(0.09, 0.09, 0.12, M.metal, x, 1.45, -5.36);
    box(0.05, 0.05, 0.24, M.metal, x, 1.4, -5.22);
    cyl(0.055, 0.045, 0.09, M.ceramic, x, 1.18, -5.33);
  }
  // pastry case
  box(2.2, 0.05, 0.7, M.wood, 2.6, 1.17, -5.6);
  box(2.2, 0.03, 0.66, M.steel, 2.6, 1.46, -5.6);
  box(2.24, 0.62, 0.74, M.glass, 2.6, 1.46, -5.6);
  for (let i = 0; i < 8; i++) for (const y of [1.25, 1.53]) {
    const p = mesh(new THREE.TorusGeometry(0.07, 0.045, 10, 16), M.bread, 1.75 + i * 0.245, y - (i % 2) * 0.01, -5.55);
    p.rotation.x = Math.PI / 2;
  }
  box(0.45, 0.28, 0.35, M.metal, 0.4, 1.27, -5.65);        // till
  // menu boards and shelves
  const menu = texture(512, 384, 1, 1, (c, w, h) => {
    c.fillStyle = '#17191a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f3ead8'; c.textAlign = 'center';
    c.font = 'bold 46px Georgia, serif'; c.fillText('JUNIPER CAFÉ', 256, 64);
    c.font = '28px Georgia, serif';
    menuItems.forEach((t, i) => c.fillText(t, 256, 130 + i * 44));
  });
  box(2.7, 2.05, 0.06, M.wood, 1, 2.75, -7.95);
  mesh(new THREE.PlaneGeometry(2.55, 1.9), new THREE.MeshBasicMaterial({ map: menu, color: 0xdddddd }), 1, 2.75, -7.9);
  for (const x0 of [-4.6, 4.3]) for (const y of [1.7, 2.35, 3]) {
    box(2.6, 0.06, 0.3, M.wood, x0 + 0.6, y, -7.84);
    for (let i = 0; i < 9; i++) cyl(0.085, 0.085, 0.14 + ((i * 7 + Math.round(y * 3)) % 4) * 0.05, [M.ceramic, M.pot, M.steel][(i + Math.round(y)) % 3], x0 - 0.5 + i * 0.27, y + 0.14, -7.84);
  }

  // ---------- Seating ----------
  const seats = [], steamAt = [new THREE.Vector3(-1.6, 1.8, -5.7)];
  function seat(x, height, z, yaw, label) { seats.push({x,height,z,yaw:yaw+Math.PI,label}); }
  function chair(x, z, yaw) {                              // yaw: direction the sitter looks
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; group.add(c);
    soft(0.48, 0.07, 0.46, M.leather, 0, 0.48, 0, c, 0.03);
    for (const dx of [-0.2, 0.2]) {
      cyl(0.022, 0.018, 0.46, M.metal, dx, 0.23, -0.18, c, 8);
      cyl(0.022, 0.018, 0.98, M.metal, dx, 0.49, 0.2, c, 8);
    }
    soft(0.46, 0.2, 0.05, M.wood, 0, 0.88, 0.2, c, 0.02);
    solid(x,z,.5,.5);
    seat(x,.515,z,yaw,'chair');
  }
  for (const [x, z] of [[-4.2, -1.8], [-0.6, -1.2], [-4.2, 2.8], [-0.6, 3.4]]) {
    cyl(0.55, 0.55, 0.05, M.wood, x, 0.76, z, undefined, 40);
    cyl(0.04, 0.04, 0.74, M.metal, x, 0.38, z);
    cyl(0.28, 0.32, 0.04, M.metal, x, 0.02, z);
    chair(x - 0.82, z, -Math.PI / 2); chair(x + 0.82, z, Math.PI / 2);
    solid(x, z, 1.15, 1.15);
  }
  // window bar
  box(0.45, 0.07, 6, M.wood, -7.45, 1.02, 0);
  for (let z = -2.4; z <= 2.4; z += 1.2) {
    const s = new THREE.Group(); s.position.set(-6.85, 0, z); group.add(s);
    cyl(0.22, 0.22, 0.09, M.leather, 0, 0.7, 0, s);
    cyl(0.035, 0.035, 0.66, M.metal, 0, 0.34, 0, s);
    cyl(0.24, 0.26, 0.03, M.brass, 0, 0.015, 0, s);
    solid(-6.85,z,.5,.5);
    seat(-6.85,.745,z,Math.PI/2,'window stool');
  }
  solid(-7.5, 0, 0.6, 6);
  // sofa lounge against the brick wall
  box(3.6, 0.012, 5, std({ color: 0x7a2f2a, roughness: 1 }), 5.3, 0.008, 1);
  soft(0.95, 0.4, 3.2, M.leather, 7.35, 0.28, 1, undefined, 0.12);
  soft(0.3, 0.75, 3.2, M.leather, 7.78, 0.75, 1, undefined, 0.13);
  for (const dz of [-1.75, 1.75]) soft(1.05, 0.7, 0.3, M.leather, 7.38, 0.42, 1 + dz, undefined, 0.12);
  for (const z of [0.2, 1.8]) {
    const s = new THREE.Group(); s.position.set(7.25, 0, z); group.add(s);
    soft(0.8, 0.14, 1.5, M.leather, 0, 0.52, 0, s, 0.06);
    seat(7.15,.59,z,Math.PI/2,'sofa');
  }
  solid(7.4, 1, 1.2, 3.8);
  for (const z of [-0.2, 2.2]) {
    const a = new THREE.Group(); a.position.set(4.2, 0, z); group.add(a);
    soft(0.85, 0.36, 0.85, M.green, 0, 0.3, 0, a, 0.12);
    soft(0.22, 0.6, 0.85, M.green, -0.38, 0.7, 0, a, 0.1);
    for (const dz of [-0.4, 0.4]) soft(0.8, 0.3, 0.16, M.green, 0.02, 0.58, dz, a, 0.07);
    seat(4.25,.48,z,-Math.PI/2,'armchair');
    solid(4.2, z, 0.85, 0.9);
  }
  soft(0.8, 0.07, 1.4, M.wood, 5.7, 0.46, 1);
  for (const dx of [-0.3, 0.3]) for (const dz of [-0.6, 0.6]) cyl(0.025, 0.025, 0.44, M.metal, 5.7 + dx, 0.22, 1 + dz);
  solid(5.7, 1, 0.85, 1.45);

  // ---------- Bookshelf, plants, art, door ----------
  box(0.35, 2.6, 2.4, M.wood, 7.8, 1.3, -3.6);
  const bookMats = [0x9c3b30, 0x2e5a78, 0xd2a441, 0x3d6b4a, 0xe8ddc7].map(c => std({ color: c, roughness: 0.8 }));
  for (let shelf = 0; shelf < 4; shelf++) {
    box(0.4, 0.05, 2.4, M.wood, 7.66, 0.35 + shelf * 0.6, -3.6);
    for (let z = -4.7, i = shelf; z < -2.5; i++) {
      const t = 0.07 + (i % 3) * 0.02, h = 0.32 + ((i * 5) % 4) * 0.04;
      box(0.26, h, t, bookMats[i % 5], 7.55, 0.38 + shelf * 0.6 + h / 2, z); z += t + 0.012;
    }
  }
  solid(7.7, -3.6, 0.6, 2.5);
  const leafGeo = new THREE.IcosahedronGeometry(0.16, 0);
  function plant(x, z, s = 1, y = 0) {
    cyl(0.26 * s, 0.19 * s, 0.45 * s, M.pot, x, y + 0.23 * s, z);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, h = i / 34;
      const l = mesh(leafGeo, M.leaf, x + Math.cos(a) * 0.3 * s * (1 - h * 0.5), y + (0.55 + h * 0.85) * s, z + Math.sin(a) * 0.3 * s * (1 - h * 0.5));
      l.scale.set(s, 0.35 * s, s * 0.65); l.rotation.set(rnd(-0.5, 0.5), a, rnd(-0.5, 0.5));
    }
    if (!y) solid(x, z, 0.6 * s, 0.6 * s);
  }
  plant(-7.2, -6.8, 1.3); plant(7.2, 6.8, 1.3); plant(-7.2, 6.8, 1.1); plant(7.3, 4.2);
  plant(-7.45, -2.9, 0.35, 1.05); plant(-7.45, 2.9, 0.35, 1.05);
  [[-2.2, 0x1f6f78], [0.2, 0xd2783c], [2.6, 0x8a3b52]].forEach(([z, color]) => {
    const art = texture(256, 320, 1, 1, (c, w, h) => {
      c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h);
      c.fillStyle = `#${color.toString(16).padStart(6, '0')}`; c.beginPath(); c.arc(128, 130, 70, 0, 7); c.fill();
      c.fillStyle = '#2b2420'; c.fillRect(40, 220, 176, 14); c.fillRect(70, 252, 116, 8);
    });
    box(0.05, 1.2, 0.98, M.metal, 7.96, 2.5, z + 1);
    const p = mesh(new THREE.PlaneGeometry(0.9, 1.1), std({ map: art }), 7.92, 2.5, z + 1); p.rotation.y = -Math.PI / 2;
  });
  box(1.7, 2.8, 0.1, M.wood, -3, 1.4, 7.96);
  box(1.2, 1.7, 0.04, M.glass, -3, 1.75, 7.89);
  cyl(0.03, 0.03, 0.4, M.brass, -2.35, 1.2, 7.86);

  // ---------- Pendant lamps ----------
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const lamps = [], pendants = [];
  for (const [x, z, y] of [[-4.2, -1.8, 2.5], [-0.6, -1.2, 2.5], [-4.2, 2.8, 2.5], [-0.6, 3.4, 2.5], [5.7, 1, 2.6], [-1.4, -5.5, 2.7], [3.4, -5.5, 2.7]]) {
    const cord = cyl(0.008, 0.008, H - y - 0.2, M.metal, x, (H + y + 0.2) / 2, z);
    cord.castShadow = false;
    const shade = mesh(new THREE.ConeGeometry(0.26, 0.24, 24, 1, true), std({ color: 0x1d1d20, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }), x, y + 0.1, z);
    shade.castShadow = false;
    const globe = mesh(new THREE.SphereGeometry(0.075, 16, 10), bulb, x, y, z);
    globe.castShadow = false;
    const parts=[cord,shade,globe];
    for(const part of parts)part.userData.pendant=true;
    pendants.push({parts,center:new THREE.Vector3(x,y+.09,z)});
    const l = new THREE.PointLight(0xffbd73, 6, 7, 1.7); l.position.set(x, y - 0.12, z); group.add(l); lamps.push(l);
  }

  // ---------- Daylight ----------
  const hemi = new THREE.HemisphereLight(0xfff2dd, 0x3a2618, 0.8); group.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
  sun.position.set(-12, 9, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  group.add(sun);
  const ceilingLight = new THREE.PointLight(0xffd7a8, 14, 14, 1.5); ceilingLight.position.set(1, 3.6, 1); group.add(ceilingLight);

  // ---------- Steam ----------
  const puffTex = texture(64, 64, 1, 1, c => {
    const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r; c.fillRect(0, 0, 64, 64);
  });
  const puffs = steamAt.flatMap(at => [0, 1, 2].map(i => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.raycast = () => {}; group.add(s); return { s, at, offset: i / 3 + Math.random() * 0.2 };
  }));

  // ---------- Time of day ----------
  const MODES = {
    day: { sky: ['#8fc4ef', '#e8f4ff'], dark: 1, hemi: 0.9, sun: 2.4, sunColor: 0xffe2b8, lamp: 3, env: 0.35 },
    evening: { sky: ['#2c2657', '#f08a55'], dark: 0.5, hemi: 0.25, sun: 0.7, sunColor: 0xff8a4a, lamp: 8, env: 0.14 },
    rain: { sky: ['#3d4756', '#8792a0'], dark: 0.6, hemi: 0.35, sun: 0.3, sunColor: 0x9fb4d0, lamp: 7, env: 0.16 },
  };
  let mode, clock = 0, frame = 0;
  function drawStreet(dt) {
    const m = MODES[mode];
    const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, m.sky[0]); gr.addColorStop(1, m.sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
    houses.forEach((h, i) => {
      g.fillStyle = `hsl(${h.hue} 35% ${48 * m.dark}%)`; g.fillRect(h.x, 214 - h.h, 70, h.h);
      for (let y = 224 - h.h; y < 180; y += 30) for (let x = 10; x < 60; x += 26) {
        g.fillStyle = mode !== 'day' && (i + x + y) % 3 ? '#ffd27a' : `rgba(40,60,90,.75)`;
        g.fillRect(h.x + x, y, 14, 18);
      }
    });
    g.fillStyle = `hsl(220 8% ${34 * m.dark}%)`; g.fillRect(0, 214, 1024, 42);
    const car = (clock * 90) % 1400 - 180;
    g.fillStyle = '#b8323c'; g.fillRect(car, 214, 110, 22); g.fillRect(car + 26, 198, 56, 18);
    g.fillStyle = '#111'; for (const x of [24, 86]) { g.beginPath(); g.arc(car + x, 237, 10, 0, 7); g.fill(); }
    if (mode === 'rain') {
      g.strokeStyle = 'rgba(220,235,255,.6)'; g.lineWidth = 1.5; g.beginPath();
      for (const d of drops) { d.y = (d.y + d.v * dt) % 256; g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y + 14); }
      g.stroke();
    }
    viewTex.needsUpdate = true;
  }
  function setMode(name) {
    if(mode===name)return;
    mode = name;
    const m = MODES[name];
    hemi.intensity = m.hemi; sun.intensity = m.sun; sun.color.set(m.sunColor);
    lamps.forEach(l => (l.intensity = m.lamp));
    ceilingLight.intensity = m.lamp * 2;
    bulb.color.set(0xffd9a0).multiplyScalar(0.5 + m.lamp * 0.2);

    return m.env;
  }

  function update(dt) {
    clock += dt;

    for (const p of puffs) {
      const k = (clock * 0.35 + p.offset) % 1;
      p.s.position.set(p.at.x + Math.sin(k * 6 + p.offset * 9) * 0.03, p.at.y + k * 0.34, p.at.z);
      p.s.scale.setScalar(0.05 + k * 0.13);
      p.s.material.opacity = Math.sin(k * Math.PI) * 0.22;
    }
    if (frame++ % 3 === 0 && group.visible && group.parent?.visible !== false) drawStreet(dt * 3);
  }

  const sight = new THREE.Line3(), nearest = new THREE.Vector3();
  function orbit(camera, player, yaw, pitch, seated, lift) {
    // Tables and chair backs are below the camera. Only the room walls limit its orbit.
    const dx=Math.sin(yaw), dz=Math.cos(yaw);
    const radius=seated?3.15:4;
    let distance=radius*Math.cos(pitch);
    for(const [origin,dir,extent] of [[player.x,dx,W/2],[player.z,dz,D/2]]){
      if(Math.abs(dir)>.0001)distance=Math.min(distance,(extent-.32-Math.sign(dir)*origin)/Math.abs(dir));
    }
    distance=Math.max(0,distance);
    const focusY=(seated?1.05:1.25)+lift*.35;
    // Fold the boom upward near walls instead of zooming through the player's head.
    const clearance=Math.max(0,1-distance/2.7);
    const height=Math.max(1.62,focusY+.34+radius*Math.sin(pitch),focusY+.42+3*clearance*clearance);
    camera.position.set(player.x+dx*distance,Math.min(H-.32,height),player.z+dz*distance);
    sight.start.copy(camera.position);
    sight.end.set(player.x,focusY,player.z);
    camera.lookAt(sight.end);
    for(const {parts,center} of pendants){
      sight.closestPointToPoint(center,true,nearest);
      const visible=nearest.distanceToSquared(center)>.48**2;
      for(const part of parts)part.visible=visible;
    }
  }

  const batches=new Map();
  group.updateMatrixWorld(true);
  group.traverse(obj=>{
    if(!obj.isMesh||obj.material.transparent||obj.userData.pendant)return;
    const key=obj.material.uuid+':'+obj.castShadow;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(obj);
  });
  for(const pieces of batches.values()){
    if(pieces.length<3)continue;
    const parts=pieces.map(obj=>{
      const geo=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
      return geo.applyMatrix4(obj.matrixWorld);
    });
    const merged=mergeGeometries(parts);
    for(const part of parts)part.dispose();
    if(!merged)continue;
    const fixed=new THREE.Mesh(merged,pieces[0].material);
    fixed.castShadow=pieces[0].castShadow;fixed.receiveShadow=true;
    for(const obj of pieces){obj.removeFromParent();obj.geometry.dispose()}
    group.add(fixed);
  }
  setMode('day');
  return {
    group, update, setMode, seats, colliders, orbit,
    bounds: { x: [-W / 2 + 0.35, W / 2 - 0.35], z: [-D / 2 + 0.35, D / 2 - 0.35] },
  };
}
