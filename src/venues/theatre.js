// Cinema interior for Three.js. 1 unit = 1 metre. Screen at -Z, projection booth at +Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

export const cinemaScreen={width:16,height:7,y:4.6,z:-14.78};
export function createTheatre() {
  RectAreaLightUniformsLib.init();
  const group = new THREE.Group();
  const W = 24, H = 11, FRONT = -15, BACK = 15;
  const ROWS = 10, PITCH = 1.7, RISE = 0.42, Z0 = -4;
  const rowZ = i => Z0 + i * PITCH, rowY = i => i * RISE;
  const TOP = rowY(ROWS - 1);
  const floorAt = (z,x=0) => {
    const row=Math.floor((z-Z0+PITCH/2)/PITCH);
    const halfStep=row>=0&&row<ROWS&&Math.abs(Math.abs(x)-4.95)<0.675&&z>rowZ(row)+PITCH/2-.55;
    return THREE.MathUtils.clamp(row*RISE,0,TOP)+(halfStep?RISE/2:0);
  };

  // ---------- Procedural textures ----------
  function texture(size, rx, ry, paint) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    paint(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const speckle = (g, s, n, hue, sat, lo, hi) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = `hsl(${hue} ${sat}% ${lo + Math.random() * (hi - lo)}%)`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  };
  const carpet = texture(256, 14, 14, (g, s) => {
    g.fillStyle = '#2a1018'; g.fillRect(0, 0, s, s); speckle(g, s, 9000, 345, 45, 8, 22);
    g.strokeStyle = '#8a6a30'; g.lineWidth = 2; g.globalAlpha = 0.45;
    for (const [x, y] of [[64, 64], [192, 192]]) { g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke(); }
  });
  const fabric = (hue, sat, l) => texture(128, 2, 2, (g, s) => {
    g.fillStyle = `hsl(${hue} ${sat}% ${l}%)`; g.fillRect(0, 0, s, s); speckle(g, s, 3500, hue, sat, l - 5, l + 6);
  });
  const wood = texture(256, 3, 1, (g, s) => {
    g.fillStyle = '#4a2c1c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `hsla(22, 45%, ${10 + Math.random() * 24}%, .6)`; g.lineWidth = Math.random() * 2.5;
      const x = Math.random() * s;
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, 80, x - 6, 170, x, s); g.stroke();
    }
  });

  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    carpet: std({ map: carpet, roughness: 1 }),
    wall: std({ map: fabric(350, 22, 14), roughness: 0.95 }),
    panel: std({ map: fabric(350, 42, 18), roughness: 0.9 }),
    wood: std({ map: wood, roughness: 0.45 }),
    ceiling: std({ color: 0x15121a, roughness: 0.9 }),
    leather: std({ map: fabric(352, 68, 24), roughness: 0.48 }),
    plastic: std({ color: 0x141418, roughness: 0.35, metalness: 0.2 }),
    brass: std({ color: 0xc9a45c, roughness: 0.3, metalness: 1 }),
    black: std({ color: 0x050506, roughness: 1 }),
  };
  function mesh(geo, m, x, y, z, parent = group) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.receiveShadow = true; parent.add(o);
    return o;
  }
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

  // ---------- Shell (faces inward) ----------
  const plane = (w, h, m, x, y, z, rx = 0, ry = 0) => {
    const p = mesh(new THREE.PlaneGeometry(w, h), m, x, y, z); p.rotation.set(rx, ry, 0); return p;
  };
  plane(W, BACK - FRONT, M.carpet, 0, 0, 0, -Math.PI / 2);
  plane(W, BACK - FRONT, M.ceiling, 0, H, 0, Math.PI / 2);
  plane(W, H, M.black, 0, H / 2, FRONT);
  plane(W, H, M.wall, 0, H / 2, BACK, 0, Math.PI);
  for (const s of [-1, 1]) {
    plane(BACK - FRONT, H, M.wall, s * W / 2, H / 2, 0, 0, -s * Math.PI / 2);
    for (let z = -11.5; z < 14; z += 3.6) {              // acoustic panels and pilasters
      const p = mesh(new RoundedBoxGeometry(0.16, 5.6, 2.5, 3, 0.07), M.panel, s * (W / 2 - 0.08), 5.6, z);
      p.castShadow = false;
      box(0.3, H, 0.35, M.wood, s * (W / 2 - 0.15), H / 2, z + 1.8);
    }
    box(0.12, 0.12, BACK - FRONT, M.brass, s * (W / 2 - 0.3), 8.9, 0);
  }
  for (let z = -10; z < 15; z += 5) box(W, 0.4, 0.5, M.wood, 0, H - 0.2, z);   // ceiling beams

  // ---------- Stadium steps ----------
  for (let i = 1; i < ROWS; i++) box(W - 0.02, rowY(i), PITCH, M.carpet, 0, rowY(i) / 2, rowZ(i));
  const backStart = rowZ(ROWS - 1) + PITCH / 2;
  box(W - 0.02, TOP, BACK - backStart, M.carpet, 0, TOP / 2, (BACK + backStart) / 2);
  const AISLES = [-4.95, 4.95];
  for (let i = 0; i < ROWS; i++)
    for (const x of AISLES) box(1.35, RISE / 2, 0.55, M.carpet, x, rowY(i) + RISE / 4, rowZ(i) + PITCH / 2 - 0.28);

  // ---------- Seats ----------
  const xs = [];
  for (let k = 0; k < 4; k++) xs.push(-8.65 + k * 0.85, 6.1 + k * 0.85);
  for (let k = 0; k < 10; k++) xs.push(-3.825 + k * 0.85);
  const spots = [];
  for (let r = 0; r < ROWS; r++) for (const x of xs) spots.push(new THREE.Vector3(x, rowY(r), rowZ(r)));
  const rb = (w, h, d, r = 0.07) => new RoundedBoxGeometry(w, h, d, 1, r);
  const dummy = new THREE.Object3D();
  function seatPart(geo, m, dx, dy, dz, rx = 0) {
    const inst = new THREE.InstancedMesh(geo, m, spots.length);
    spots.forEach((p, i) => {
      dummy.position.set(p.x + dx, p.y + dy, p.z + dz); dummy.rotation.set(rx, 0, 0); dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.castShadow = inst.receiveShadow = true;
    group.add(inst);
    return inst;
  }
  const seatMeshes = [
    seatPart(rb(0.64, 0.17, 0.6), M.leather, 0, 0.47, -0.04),
    seatPart(rb(0.66, 0.82, 0.19, 0.09), M.leather, 0, 0.93, 0.31, 0.13),
    seatPart(rb(0.44, 0.24, 0.2, 0.09), M.leather, 0, 1.38, 0.38, 0.13),
  ];
  for (const s of [-1, 1]) {
    seatPart(rb(0.14, 0.09, 0.66, 0.04), M.wood, s * 0.39, 0.69, 0.02);
    seatPart(rb(0.11, 0.62, 0.55, 0.03), M.plastic, s * 0.39, 0.34, 0.05);
    seatPart(new THREE.CylinderGeometry(0.047, 0.047, 0.025, 14), M.brass, s * 0.39, 0.738, -0.24);
  }
  seatPart(new THREE.CylinderGeometry(0.09, 0.12, 0.4, 12), M.plastic, 0, 0.2, 0.05);

  // ---------- Screen, proscenium and curtains ----------
  const {width:SW,height:SH,y:SY}=cinemaScreen;
  plane(SW,SH,M.black,0,SY,FRONT+.2);
  box(SW + 1.2, 0.7, 0.9, M.wood, 0, SY + SH / 2 + 0.45, FRONT + 0.5);
  for (const s of [-1, 1]) box(0.7, H, 0.9, M.wood, s * (SW / 2 + 2.6), H / 2, FRONT + 0.5);
  box(SW + 4.5, 0.9, 2.2, M.wood, 0, 0.45, FRONT + 1.1);
  box(SW + 4.5, 0.07, 0.07, M.brass, 0, 0.9, FRONT + 2.2);

  const velvet = std({ color: 0x8c0f1f, roughness: 0.75, side: THREE.DoubleSide });
  function drape(w, h, folds) {
    const geo = new THREE.PlaneGeometry(w, h, folds * 12, 8), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + 0.5;
      p.setZ(i, Math.sin(u * folds * Math.PI * 2) * 0.17 + Math.sin(u * folds * 4.7) * 0.05);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const curtains = [-1, 1].map(() => mesh(drape(SW / 2 + 0.4, SH + 0.6, 11), velvet, 0, SY - 0.1, FRONT + 0.65));
  mesh(drape(SW + 5, 1.5, 28), velvet, 0, SY + SH / 2 + 1.3, FRONT + 1.05);
  for (const s of [-1, 1]) mesh(drape(1.8, H - 1, 4), velvet, s * (SW / 2 + 1.35), H / 2, FRONT + 0.85);

  // ---------- Booth, exits, sconces, aisle lights ----------
  box(3.4, 1.5, 0.1, M.wood, 0, 8, BACK - 0.06);
  const glowMat = c => new THREE.MeshBasicMaterial({ color: c });
  const lens = glowMat(0xdfeaff);
  mesh(new THREE.CircleGeometry(0.22, 20), lens, 0, 8, BACK - 0.13).rotation.y = Math.PI;
  const exitTex = texture(128, 1, 1, (c, s) => {
    c.fillStyle = '#06351c'; c.fillRect(0, 0, s, s); c.fillStyle = '#6dffa8';
    c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', 64, 64);
  });
  for (const s of [-1, 1]) {
    plane(1.2, 2.4, M.plastic, s * (W / 2 - 0.02), 1.2, -8, 0, -s * Math.PI / 2);
    plane(0.8, 0.4, new THREE.MeshBasicMaterial({ map: exitTex }), s * (W / 2 - 0.2), 2.75, -8, 0, -s * Math.PI / 2);
  }
  const sconceMat = glowMat(0xffd9a0), sconces = [];
  for (const s of [-1, 1])
    for (const z of [-6.1, 1.1, 8.3]) {
      const y = floorAt(z) + 3.2;
      mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.55, 16), sconceMat, s * (W / 2 - 0.4), y, z);
      box(0.3, 0.08, 0.2, M.brass, s * (W / 2 - 0.2), y - 0.32, z);
      const l = new THREE.PointLight(0xffc27a, 9, 9, 1.8); l.position.set(s * (W / 2 - 0.8), y + 0.2, z);
      group.add(l); sconces.push(l);
    }
  const stepMat = glowMat(0xffb347);
  const stepGeo = new THREE.BoxGeometry(0.12, 0.035, 0.03);
  for (let i = 0; i < ROWS; i++)
    for (const x of AISLES) for (const s of [-1, 1])
      mesh(stepGeo, stepMat, x + s * 0.55, rowY(i) + 0.07, rowZ(i) - PITCH / 2 - 0.02);
  const downMat = glowMat(0xfff0d8);
  for (let z = -7.5; z < 15; z += 5) for (const x of [-7, 0, 7])
    mesh(new THREE.CircleGeometry(0.18, 18), downMat, x, H - 0.01, z).rotation.x = Math.PI / 2;

  // ---------- Lighting ----------
  const hemi = new THREE.HemisphereLight(0xffe9d0, 0x1a0c10, 0.5); group.add(hemi);
  const house = [-5, 7].map(z => {
    const l = new THREE.SpotLight(0xffe4c0, 260, 30, 1.15, 0.8, 1.6);
    l.position.set(0, H - 0.3, z); l.target.position.set(0, 0, z - 1);
    l.castShadow = false; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.0004; l.shadow.radius = 4;
    group.add(l, l.target); return l;
  });
  const screenLight = new THREE.RectAreaLight(0x88aaff, 0, SW, SH);
  screenLight.position.set(0, SY, FRONT + 1.3); screenLight.rotation.y = Math.PI; group.add(screenLight);

  // Projector beam with drifting dust
  const beamGeo = new THREE.BufferGeometry();
  const apex = [0, 8, BACK - 0.2], corners = [[-SW / 2, SY + SH / 2], [SW / 2, SY + SH / 2], [SW / 2, SY - SH / 2], [-SW / 2, SY - SH / 2]];
  const verts = [], along = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    verts.push(...apex, a[0], a[1], FRONT + 0.3, b[0], b[1], FRONT + 0.3); along.push(1, 0, 0);
  }
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  beamGeo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `attribute float along; varying float vA; varying vec3 vP;
      void main(){ vA = along; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float strength, time; varying float vA; varying vec3 vP;
      void main(){ float n = 0.7 + 0.3*sin(vP.x*2.3 + time*0.7)*sin(vP.y*3.1 - time*0.5 + vP.z*0.6);
        gl_FragColor = vec4(color, strength * (0.25 + vA*vA) * n); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Mesh(beamGeo, beamMat));

  let open=0,level=1,clock=0;
  const tint=new THREE.Color(0xa1b7e2),white=new THREE.Color(0xffffff);
  function update(dt,playing,pulse=0){
    clock+=dt;
    const target=playing ? .025 : 1;
    level+=(target-level)*(1-Math.exp(-dt*1.3));
    open+=(1-open)*(1-Math.exp(-dt*1.8));
    curtains.forEach((c,i)=>{
      const squash=1-open*.88,half=(SW/2+.4)/2;
      c.scale.set(squash,1,1+open);
      c.position.x=(i?1:-1)*(half*squash+open*(SW/2+.05));
    });
    hemi.intensity = 0.08 + level * 0.5;
    house.forEach(l => (l.intensity = level * 260 + pulse * 85));
    sconces.forEach(l => (l.intensity = 0.8 + level * 8 + pulse * 12));
    sconceMat.color.set(0xffd9a0).multiplyScalar(0.18 + level * 1.2 + pulse * 2);
    downMat.color.set(0xfff0d8).multiplyScalar(0.03 + level * 1.4 + pulse * 1.8);
    stepMat.color.set(0xffb347).multiplyScalar(2.2 - level);

    const flicker = 0.96 + Math.random() * 0.04;
    screenLight.color.lerp(tint, 1 - Math.exp(-dt * 4));
    screenLight.intensity = open * 2.4 * flicker;
    beamMat.uniforms.color.value.copy(screenLight.color).lerp(white, 0.4);
    beamMat.uniforms.strength.value = open * 0.024 * flicker;
    beamMat.uniforms.time.value = clock;
    return level;
  }

  const colliders = [];                                    // 2D rectangles: [x0, x1, z0, z1]
  for (let i = 0; i < ROWS; i++)
    for (const [a, b] of [[-9.1, -5.65], [-4.25, 4.25], [5.65, 9.1]]) colliders.push([a, b, rowZ(i) - 0.35, rowZ(i) + 0.45]);
  colliders.push([-12, 12, FRONT, FRONT + 2.6]);

  return {
    group, update, cameraRake:z=>THREE.MathUtils.clamp((z-Z0)/PITCH*RISE,0,TOP), raiseHouseLights(){level=1}, seats: spots, seatMeshes, floorAt, colliders,
    bounds: { x: [-11.3, 11.3], z: [FRONT + 2.6, BACK - 0.6] },
  };
}
