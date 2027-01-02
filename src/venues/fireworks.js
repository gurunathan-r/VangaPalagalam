export function createFireworks(THREE, { max = 9000, random = Math.random, onBurst = (_x, _z) => {}, flightTime = t => t, flashRange = 90 } = {}) {
  const group = new THREE.Group();
  group.name = 'fireworks';

  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const g2 = dot.getContext('2d'), grad = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.35, '#fff'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 32, 32);

  // One fixed pool of particles, drawn in a single call
  const pos = new Float32Array(max * 3), color = new Float32Array(max * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.65, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  points.frustumCulled = false;
  group.add(points);

  const live = Array.from({ length: max }, () => ({ life: 0 }));
  let cursor = 0;
  function spawn(x, y, z, vx, vy, vz, c, life, { gravity = 6, drag = 1.3, trail = 0, twinkle = false } = {}) {
    const p = live[cursor]; cursor = (cursor + 1) % max;
    Object.assign(p, { x, y, z, vx, vy, vz, r: c.r, g: c.g, b: c.b, life, full: life, gravity, drag, trail, twinkle });
  }

  const flash = new THREE.PointLight(0xffffff, 0, flashRange, 1);
  group.add(flash);

  const rand = (a, b) => a + random() * (b - a);
  const hsl = (h, l = 0.6) => new THREE.Color().setHSL(((h % 1) + 1) % 1, 1, l);
  const gold = new THREE.Color(0xffc45e), white = new THREE.Color(0xffffff);

  // ---------- Shells ----------
  const shells = [];
  function launch(kind = ['peony', 'ring', 'willow', 'crackle', 'double'][Math.floor(random() * 5)], origin = null) {
    const x = origin?.x ?? rand(-18, 18), z = origin?.z ?? rand(-24, -12), top = rand(18, 29) + (origin?.height ?? 0), t = flightTime(rand(1.1, 1.6));
    shells.push({ x, y: 0.5, z, vx: rand(-1.5, 1.5), vy: (2 * (top - 0.5)) / t, a: (2 * (top - 0.5)) / (t * t), t, kind, hue: random() });
  }

  function burst(s) {
    const { x, y, z, kind, hue } = s;
    const main = kind === 'willow' ? gold : hsl(hue);
    const emit = (n, speed, c, life, opts, shape) => {
      for (let i = 0; i < n; i++) {
        let dx, dy, dz;
        if (shape === 'ring') {
          const a = (i / n) * Math.PI * 2;
          dx = Math.cos(a); dy = Math.sin(a) * 0.85; dz = Math.sin(a) * 0.5;
        } else {                                     // even spread over a sphere
          dy = 1 - (2 * (i + 0.5)) / n;
          const r = Math.sqrt(1 - dy * dy), a = i * 2.39996;
          dx = Math.cos(a) * r; dz = Math.sin(a) * r;
        }
        const v = speed * rand(0.88, 1.08);
        spawn(x, y, z, dx * v, dy * v, dz * v, c, life * rand(0.8, 1.15), opts);
      }
    };
    if (kind === 'ring') {
      emit(90, 13, main, 1.7, {}, 'ring');
      emit(50, 6, hsl(hue + 0.5), 1.5, {}, 'ring');
    } else if (kind === 'willow') {
      emit(130, 9, main, 3.2, { gravity: 3.5, drag: 0.9, trail: 14 });
    } else if (kind === 'crackle') {
      emit(180, 11, main, 1.5, { twinkle: true });
      emit(70, 7, white, 1.9, { twinkle: true });
    } else if (kind === 'double') {
      emit(170, 13, main, 1.8);
      emit(80, 6, hsl(hue + 0.4), 1.6);
    } else {
      emit(220, 12, main, 1.9, { trail: 6 });
    }
    flash.position.set(x, y, z + 4);
    flash.color.copy(main);
    flash.intensity = 220;
    onBurst(x, z);
  }

  let running = false, wait = 0;
  const queue = [];                                  // timed launches for the finale
  function finale() {
    for (let i = 0; i < 24; i++) queue.push(i < 14 ? i * 0.22 : 3.4 + (i - 14) * 0.05);
  }

  function update(dt) {
    if (running && (wait -= dt) <= 0) {
      launch();
      if (random() < 0.3) launch();
      wait = rand(0.5, 1.2);
    }
    for (let i = queue.length - 1; i >= 0; i--)
      if ((queue[i] -= dt) <= 0) { queue.splice(i, 1); launch(); }

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.t -= dt; s.vy -= s.a * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      spawn(s.x, s.y, s.z, rand(-0.4, 0.4), rand(-1, 0), rand(-0.4, 0.4), gold, 0.45);
      if (s.t <= 0) { shells.splice(i, 1); burst(s); }
    }

    for (let i = 0; i < max; i++) {
      const p = live[i];
      let k = 0;
      if (p.life > 0) {
        p.life -= dt;
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.trail && random() < p.trail * dt)
          spawn(p.x, p.y, p.z, 0, 0, 0, { r: p.r * 0.6, g: p.g * 0.6, b: p.b * 0.6 }, 0.5, { gravity: 1 });
        k = Math.max(0, Math.min(1, (p.life / p.full) * 1.8));
        if (p.twinkle && p.life < p.full * 0.6) k *= random() < 0.5 ? 0.1 : 1.6;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      }
      color[i * 3] = (p.r || 0) * k; color[i * 3 + 1] = (p.g || 0) * k; color[i * 3 + 2] = (p.b || 0) * k;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    flash.intensity *= Math.exp(-5 * dt);
  }

  return {
    group, update, launch, finale,
    burstAt(kind, x, y, z, hue = random()) {
      burst({kind, x, y, z, hue});
    },
    reset() {
      running = false; queue.length = shells.length = 0;
      cursor = 0; flash.intensity = 0;
      for (const particle of live) particle.life = 0;
      color.fill(0); geo.attributes.color.needsUpdate = true;
    },
    start() { running = true; wait = 0; },
    stop() { running = false; queue.length = 0; },
    isRunning: () => running,
  };
}
