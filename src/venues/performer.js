// A hyperactive low-poly DJ who sprints round the concert stage, jumps and flips on the beat.
// const dj = createPerformer(THREE); concert.group.add(dj.group);
// each frame: dj.update(dt, concert.beats(), concert.isPlaying());

import {shortestAngle} from '../utils/math';

export function createPerformer(THREE, {
  area = { x: [-7.8, 7.8], z: [-0.3, 1.9] },     // clear of the drum riser, mics and monitors
  floorY = 1.4, bpm = 124,
} = {}) {
  const group = new THREE.Group();
  group.name = 'performer';
  group.position.set(0, floorY, 0.8);
  const rig = new THREE.Group(); group.add(rig);       // flips turn around this point, 1 m up
  const figure = new THREE.Group(); figure.position.y = -1; rig.add(figure);
  rig.position.y = 1;

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
  const skin = mat(0xc98d68), shirt = mat(0xffb020, { emissive: 0x4a2c00 }), jeans = mat(0x3f68a8),
    hair = mat(0x1a1210), shoe = mat(0xf2f2f8), shade = mat(0x0b0a10),
    pink = new THREE.MeshBasicMaterial({ color: 0xff3d81 });

  function add(geo, material, x, y, z, parent) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (rt, rb, h, m, x, y, z, p, seg = 7) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // A limb is a cylinder stretched between two points every frame
  const limb = (r0, r1, m) => cyl(r1, r0, 1, m, 0, 0, 0, figure);
  const span = V(), up = V(0, 1, 0);
  function place(mesh, a, b) {
    span.subVectors(b, a);
    mesh.position.copy(a).addScaledVector(span, 0.5);
    mesh.scale.y = span.length();
    mesh.quaternion.setFromUnitVectors(up, span.normalize());
  }

  const legs = [-1, 1].map(side => ({
    side, shoe: box(0.19, 0.11, 0.34, shoe, side * 0.17, 0.055, 0.05, figure),
    thigh: limb(0.115, 0.095, jeans), shin: limb(0.095, 0.075, jeans), hip: V(), knee: V(), foot: V(),
  }));
  const body = new THREE.Group(); figure.add(body);      // hips upward
  box(0.44, 0.18, 0.27, jeans, 0, 0, 0, body);
  cyl(0.31, 0.22, 0.62, shirt, 0, 0.39, 0, body, 8).scale.z = 0.65;
  const head = new THREE.Group(); head.position.y = 0.78; body.add(head);
  cyl(0.075, 0.085, 0.14, skin, 0, 0, 0, head);
  add(new THREE.IcosahedronGeometry(0.2, 1), skin, 0, 0.21, 0, head);
  add(new THREE.SphereGeometry(0.216, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 0.24, -0.015, head);
  for (const x of [-0.072, 0.072]) box(0.095, 0.05, 0.03, shade, x, 0.24, 0.185, head);
  add(new THREE.TorusGeometry(0.23, 0.027, 5, 14, Math.PI), shade, 0, 0.23, 0, head);
  for (const x of [-0.23, 0.23]) cyl(0.09, 0.09, 0.09, pink, x, 0.21, 0, head, 10).rotation.z = Math.PI / 2;
  const arms = [-1, 1].map(side => ({
    side, upper: limb(0.09, 0.07, shirt), fore: limb(0.07, 0.052, skin),
    fist: add(new THREE.IcosahedronGeometry(0.08, 0), skin, 0, 0, 0, figure),
    shoulder: V(), elbow: V(), hand: V(side * 0.45, 0.95, 0),
  }));
  group.scale.setScalar(1.15);                          // reads better from the crowd

  const follow = new THREE.PointLight(0xfff4e0, 9, 5, 1.5);   // follow light, so the DJ stands out
  follow.position.set(0, 2.6, 1.5);
  group.add(follow);

  // ---------- Wandering ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const MOVES = ['jump', 'headbang', 'spin', 'flip', 'windmill', 'airGuitar', 'pump'];
  const target = V();
  let running = false, move = 'jump', hold = 1.5, gait = 0, clock = 0, runMix = 0, moveTime = 0;

  function newTarget() {
    do target.set(rand(...area.x), floorY, rand(...area.z));
    while (target.distanceTo(group.position) < 5);       // long dashes across the stage
    running = true;
  }
  function turnTo(angle, dt) {
    const d = shortestAngle(angle - group.rotation.y);
    group.rotation.y += d * (1 - Math.exp(-dt * 14));
  }

  const goal = V();
  function update(dt, beats, playing = true) {
    const b = playing ? beats : (clock += dt) * (bpm / 60) * 0.7;
    const energy = playing ? 1 : 0.5;
    const phase = (b % 1) * Math.PI * 2;

    if (running) {
      const dx = target.x - group.position.x, dz = target.z - group.position.z, left = Math.hypot(dx, dz);
      const step = Math.min(left, dt * (playing ? 6 : 3));       // metres per second
      if (left < 0.05) {
        running = false;
        move = pick(MOVES.filter(m => m !== move));
        moveTime = 0;
        hold = rand(1.2, 2.6);
      } else {
        group.position.x += (dx / left) * step;
        group.position.z += (dz / left) * step;
        gait += (step / 1.1) * Math.PI;
        turnTo(Math.atan2(dx, dz), dt);
      }
    } else {
      hold -= dt; moveTime += dt;
      if (move === 'spin') group.rotation.y += dt * 14 * energy;
      else turnTo(0, dt);                             // face the crowd (+Z)
      const flipping = move === 'flip' && moveTime < 0.9;
      if (hold <= 0 && !flipping) newTarget();
    }
    runMix += ((running ? 1 : 0) - runMix) * (1 - Math.exp(-dt * 12));
    const dancing = running ? null : move;

    // height and somersaults
    const flipT = dancing === 'flip' ? Math.min(1, moveTime / 0.9) : 0;
    let lift = Math.abs(Math.sin(phase / 2)) * 0.12 * energy;
    if (dancing === 'jump') lift = Math.abs(Math.sin(phase / 2)) * 0.9 * energy;
    if (dancing === 'flip' && flipT < 1) lift = Math.sin(flipT * Math.PI) * 1.5;
    if (running) lift = Math.abs(Math.sin(gait)) * 0.22;
    rig.position.y = 1 + lift;
    rig.rotation.x = flipT < 1 ? -flipT * Math.PI * 2 : 0;
    const tuck = flipT > 0 && flipT < 1 ? Math.sin(flipT * Math.PI) : 0;

    const bounce = (0.5 + 0.5 * Math.cos(phase)) * 0.18 * energy;
    const sway = Math.sin(b * Math.PI) * 0.2 * energy * (1 - runMix);
    const bang = dancing === 'headbang' ? (0.5 + 0.5 * Math.cos(phase)) : 0;
    body.position.set(sway, 0.98 - bounce * (1 - runMix), 0);
    body.rotation.set(0.05 + bounce + runMix * 0.35 + bang * 0.75 - (dancing === 'airGuitar' ? 0.35 : 0),
      Math.sin(b * Math.PI) * 0.4 * energy, -sway);
    head.rotation.x = Math.cos(phase - 0.6) * 0.45 * energy + bang * 0.6;
    head.rotation.z = Math.sin(b * Math.PI) * 0.25 * energy;
    body.updateMatrix();

    for (const l of legs) {
      const swing = gait + (l.side > 0 ? Math.PI : 0);
      const wide = dancing === 'airGuitar' || dancing === 'headbang' ? 0.34 : 0.17;
      const kick = dancing === 'pump' && Math.floor(b) % 2 === (l.side > 0 ? 1 : 0) ? Math.sin(phase / 2) : 0;
      l.foot.set(l.side * wide,
        0.1 + Math.max(0, Math.cos(swing)) * 0.55 * runMix + tuck * 0.55 + kick * 0.6,
        Math.sin(swing) * 0.7 * runMix + tuck * 0.3 + kick * 0.6);
      l.hip.set(l.side * 0.12, -0.04, 0).applyMatrix4(body.matrix);
      l.knee.lerpVectors(l.foot, l.hip, 0.5);
      l.knee.z += 0.06 + bounce * 1.5 + tuck * 0.35;
      place(l.thigh, l.hip, l.knee);
      place(l.shin, l.knee, l.foot);
      l.shoe.position.set(l.foot.x, l.foot.y - 0.045, l.foot.z + 0.05);
    }

    for (const a of arms) {
      const right = a.side > 0;
      a.shoulder.set(a.side * 0.31, 0.62, 0).applyMatrix4(body.matrix);
      // flailing arms while sprinting
      goal.set(a.side * 0.75, 1.7 + Math.sin(gait + a.side * 1.6) * 0.55, Math.sin(gait) * -a.side * 0.55);
      if (dancing === 'jump') goal.set(a.side * 0.6, 2.3, 0.1);
      if (dancing === 'headbang') goal.set(a.side * 0.6, 1.0, 0.35);
      if (dancing === 'spin') goal.set(a.side * 1.05, 1.7, 0);
      if (dancing === 'flip') goal.set(a.side * 0.4, 1.3 + tuck * 0.2, 0.45);
      if (dancing === 'windmill') {
        const turn = b * Math.PI * 2 + (right ? Math.PI : 0);
        goal.set(a.side * 0.62, 1.6 + Math.cos(turn) * 0.75, Math.sin(turn) * 0.75);
      }
      if (dancing === 'airGuitar')
        right ? goal.set(0.12, 1.15 + Math.sin(phase * 4) * 0.14, 0.42) : goal.set(-0.75, 1.65, 0.3);
      if (dancing === 'pump') goal.set(a.side * 0.5, right === (Math.floor(b) % 2 === 0) ? 2.3 : 1.3, 0.25);
      a.hand.lerp(goal, 1 - Math.exp(-dt * 20));
      a.elbow.lerpVectors(a.shoulder, a.hand, 0.5);
      a.elbow.x += a.side * 0.16; a.elbow.y -= 0.1;
      place(a.upper, a.shoulder, a.elbow);
      place(a.fore, a.elbow, a.hand);
      a.fist.position.copy(a.hand);
    }
  }

  return { group, update };
}
