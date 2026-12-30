'use strict';
// 3D view of the existing game state. game.js still runs all physics and collisions.
// If Three.js or WebGL is unavailable, window.R3D stays unset and the 2D view is used.
(() => {
  if (!window.THREE) return;
  const T = THREE, U = 30; // game pixels per 3D unit
  let saved = null;
  try { saved = localStorage.getItem('shadowEscapeQuality'); } catch (e) {}
  const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  const high = saved ? saved === 'high' : !weak;
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: high, powerPreference: 'high-performance' }); } catch (e) { return; }
  const el = renderer.domElement;
  el.style.pointerEvents = 'none'; // touches go to the game canvas underneath
  canvas.after(el);
  renderer.setPixelRatio(high ? Math.min(devicePixelRatio || 1, 1.5) : 1);
  renderer.shadowMap.enabled = high;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0b0724);
  scene.fog = new T.Fog(0x0b0724, 18, 46);
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 70);
  scene.add(new T.HemisphereLight(0x8899ff, 0x220a33, 0.8));
  const sun = new T.DirectionalLight(0xbbccff, 0.8);
  sun.position.set(5, 12, 4); sun.castShadow = high;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 14, bottom: -14 });
  scene.add(sun);
  [[0x1677ff, -5], [0xa43dff, 5]].forEach(([col, x]) => { const l = new T.PointLight(col, 1.2, 22); l.position.set(x, 4, -5); scene.add(l); });

  // Shared shapes and materials keep memory and draw cost low
  const box = new T.BoxGeometry(1, 1, 1), ball = new T.SphereGeometry(0.5, 12, 10), cone = new T.ConeGeometry(0.14, 0.34, 6);
  const tube = new T.CylinderGeometry(0.5, 0.4, 1, 10), disc = new T.CylinderGeometry(0.34, 0.34, 0.09, 16);
  const lit = (color, glow) => new T.MeshStandardMaterial({ color, emissive: glow || 0, roughness: 0.5, metalness: 0.3 });
  const M = {
    road: lit(0x10102a), blue: lit(0x1677ff, 0x0a3a99), cyan: lit(0x3ee8ff, 0x1aa0bb), pink: lit(0xff3d9a, 0x99114f),
    purple: lit(0xa43dff, 0x3a1070), dark: lit(0x22223c), skin: lit(0xeeeeff), orange: lit(0xff8a3d, 0x994400),
    gold: lit(0xffd24a, 0x886600), laser: new T.MeshBasicMaterial({ color: 0xff2e63, transparent: true, opacity: 0.45 })
  };
  function part(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = high;
    parent.add(m); return m;
  }
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  // ----- Track and city -----
  part(scene, box, M.road, 0, -0.1, -18, 9, 0.2, 60).receiveShadow = high;
  part(scene, box, M.cyan, -4.5, 0.05, -18, 0.12, 0.1, 60);
  part(scene, box, M.purple, 4.5, 0.05, -18, 0.12, 0.1, 60);
  const stripes = [];
  for (let i = 0; i < 16; i++) stripes.push(part(scene, box, M.blue, 0, 0.02, 0, 8.8, 0.02, 0.08));
  const win = document.createElement('canvas'); win.width = win.height = 64;
  const w = win.getContext('2d');
  w.fillStyle = '#000'; w.fillRect(0, 0, 64, 64);
  for (let y = 4; y < 64; y += 10) for (let x = 4; x < 64; x += 10)
    if ((x * 3 + y * 7) % 13 < 6) { w.fillStyle = (x + y) % 20 ? '#3ee8ff' : '#c36bff'; w.fillRect(x, y, 4, 6); }
  const tex = new T.CanvasTexture(win);
  const walls = new T.MeshStandardMaterial({ color: 0x1b1545, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7 });
  const towers = [];
  for (let i = 0; i < (high ? 36 : 22); i++) {
    const side = i % 2 ? 1 : -1, h = 5 + (i * 37 % 11), g = group(scene, side * (7.5 + i * 7 % 4));
    part(g, box, walls, 0, h / 2, 0, 3, h, 3);
    part(g, box, i % 3 ? M.purple : M.cyan, 0, h + 0.1, 0, 3.1, 0.15, 3.1);
    towers.push(g);
  }

  // ----- Characters -----
  function runnerModel(ghost, color) {
    const root = group(scene), body = group(root);
    const mat = m => { if (!ghost) return m; const q = m.clone(); q.transparent = true; q.opacity = 0.55; return q; };
    const suit = mat(color), dark = mat(M.dark), skin = mat(M.skin), glow = mat(M.cyan), visor = mat(M.pink);
    part(body, box, suit, 0, 1.35, 0, 0.62, 0.7, 0.38);
    part(body, box, glow, 0, 1.45, 0.2, 0.1, 0.45, 0.04);
    part(body, box, dark, 0, 0.98, 0, 0.5, 0.16, 0.34);
    part(body, ball, skin, 0, 1.98, 0, 0.46, 0.46, 0.46);
    part(body, box, visor, 0, 2.01, -0.2, 0.36, 0.1, 0.1);
    const scarf = part(body, box, visor, 0, 1.7, 0.5, 0.18, 0.07, 0.75);
    const limb = (x, y, len, thick, upper, lower) => {
      const hip = group(body, x, y);
      part(hip, tube, upper, 0, -len / 2, 0, thick, len, thick);
      const knee = group(hip, 0, -len);
      part(knee, tube, lower, 0, -len / 2, 0, thick * 0.85, len, thick * 0.85);
      part(knee, box, glow, 0, -len, -0.04, thick, 0.1, thick * 1.5);
      return { hip, knee };
    };
    return { root, body, scarf,
      legs: [limb(-0.17, 0.98, 0.47, 0.25, dark, suit), limb(0.17, 0.98, 0.47, 0.25, dark, suit)],
      arms: [limb(-0.43, 1.62, 0.36, 0.17, suit, skin), limb(0.43, 1.62, 0.36, 0.17, suit, skin)] };
  }
  function pose(m, x, h, sliding, air, phase) {
    m.root.position.set(x, h, 0);
    m.body.rotation.x = sliding ? 1.3 : air ? -0.1 : -0.18; // lean back to slide
    m.body.position.set(0, sliding ? 0.35 : air ? 0 : Math.abs(Math.sin(phase)) * 0.09, sliding ? -0.5 : 0);
    for (let i = 0; i < 2; i++) {
      const s = Math.sin(phase + i * Math.PI), leg = m.legs[i], arm = m.arms[i];
      leg.hip.rotation.x = sliding ? 0.2 : air ? (i ? 1 : 0.3) : s * 0.9;
      leg.knee.rotation.x = sliding ? -0.1 : air ? -1.3 : -Math.max(0, -s) * 1.3 - 0.15;
      arm.hip.rotation.x = sliding ? -0.5 : air ? 2 : -s * 0.9;
      arm.knee.rotation.x = sliding ? 0 : 0.9;
    }
    m.scarf.rotation.x = Math.sin(phase * 0.7) * 0.2;
  }
  const hero = runnerModel(false, M.purple);
  const ghosts = new Map();
  function label(text) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.font = 'bold 34px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 128, 44);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true }));
    s.scale.set(1.6, 0.4, 1); return s;
  }
  const SIDES = [-1, 1, -2, 2, -3, 3, -4], COLORS = [M.blue, M.pink, M.orange, M.gold, M.cyan, M.skin, M.dark];
  function drawGhosts(list) {
    ghosts.forEach(g => g.root.visible = false);
    list.forEach((q, i) => {
      let g = ghosts.get(q.id);
      if (!g) {
        g = runnerModel(true, COLORS[q.slot]);
        g.tag = label(q.name); g.root.add(g.tag); ghosts.set(q.id, g);
      }
      g.root.visible = q.alive;
      g.tag.position.y = 2.55 + (q.slot % 2) * 0.35;
      pose(g, SIDES[q.slot] * 0.85, q.h / U, q.slide, q.h > 0, t * 14 + i);
    });
  }

  // ----- Obstacles and coins -----
  function obstacleModel(type) {
    const g = group(scene);
    g.spin = [];
    if (type === 'crate') for (let x = -3.6; x <= 3.6; x += 1.44) {
      part(g, box, M.dark, x, 0.68, 0, 1.3, 1.36, 1.25);
      part(g, box, M.pink, x, 1.38, 0, 1.38, 0.12, 1.33);
      part(g, box, M.pink, x, 0.7, 0.66, 1, 0.14, 0.04);
    }
    if (type === 'gate') {
      for (const x of [-4.5, 4.5]) part(g, box, M.dark, x, 3.8, 0, 0.4, 7.6, 0.6);
      for (const y of [1.6, 7.3]) part(g, box, M.pink, 0, y, 0, 9, 0.2, 0.5);
      part(g, box, M.laser, 0, 4.45, 0, 8.8, 5.6, 0.12).castShadow = false;
      for (let y = 2.4; y < 7; y += 1.2) part(g, box, M.pink, 0, y, 0, 8.8, 0.06, 0.14);
    }
    if (type === 'mine') for (let x = -3.6; x <= 3.6; x += 1.44) {
      const s = group(g, x, 0.65);
      part(s, ball, M.pink, 0, 0, 0, 0.95, 0.95, 0.95);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, spike = part(s, cone, M.orange, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0);
        spike.rotation.z = a - Math.PI / 2;
      }
      g.spin.push(s);
    }
    return g;
  }
  const coinModel = () => { const g = group(scene); part(g, disc, M.gold, 0, 0, 0).rotation.x = Math.PI / 2; return g; };
  // Reuse models instead of creating new ones for every obstacle
  const live = new Map(), pool = {};
  function sync(items, typeOf, make, place) {
    for (const o of items) {
      let m = live.get(o);
      if (!m) { const type = typeOf(o); m = (pool[type] || (pool[type] = [])).pop() || make(type); m.kind = type; m.visible = true; live.set(o, m); }
      place(m, o); m.seen = true;
    }
  }

  const sparks = new Float32Array(300), geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(sparks, 3));
  const points = new T.Points(geo, new T.PointsMaterial({ color: 0xffd24a, size: 0.14 }));
  points.frustumCulled = false; scene.add(points);

  let vw = 0, vh = 0;
  function fit() {
    if (vw === innerWidth && vh === innerHeight) return;
    vw = innerWidth; vh = innerHeight;
    renderer.setSize(vw, vh);
    camera.aspect = vw / vh; camera.fov = vw < vh ? 75 : 58; camera.updateProjectionMatrix();
  }
  let camY = 4.6;
  const api = window.R3D = {
    ghosts: [],
    render() {
      fit();
      const roam = (state === 'menu' ? t * 300 : dist || 0) / U;
      stripes.forEach((s, i) => s.position.z = 8 - ((i * 3.5 - roam % 56 + 56) % 56));
      towers.forEach((g, i) => g.position.z = 8 - ((Math.floor(i / 2) * 4.5 - roam % 81 + 162) % (towers.length * 2.25)));
      const h = Math.max(0, (ground - p.y) / U);
      hero.root.visible = state !== 'over' && !(MP && MP.dead);
      pose(hero, 0, h, p.slide > 0, p.air, t * 14);
      drawGhosts(MP ? api.ghosts : []);
      live.forEach(m => m.seen = false);
      sync(obstacles, o => o.type, obstacleModel, (m, o) => {
        m.position.set(0, 0, -(o.x + o.w / 2 - p.x) / U);
        m.spin.forEach(s => s.rotation.z = -t * 8);
      });
      sync(pickups, () => 'coin', coinModel, (m, k) => {
        m.position.set(0, (ground - k.y) / U, -(k.x - p.x) / U); m.rotation.y = t * 5;
      });
      live.forEach((m, o) => { if (!m.seen) { m.visible = false; pool[m.kind].push(m); live.delete(o); } });
      sparks.fill(-99);
      particles.slice(-100).forEach((q, i) => sparks.set([(q.x - p.x) / U, (ground - q.y) / U, 0], i * 3));
      geo.attributes.position.needsUpdate = true;
      camY += (4.6 + h * 0.45 - camY) * 0.1;
      camera.position.set(0, camY, 7.2); camera.lookAt(0, 1.4 + h * 0.3, -5);
      renderer.render(scene, camera);
    }
  };
  // If Android drops the graphics context, return to the 2D view
  el.addEventListener('webglcontextlost', () => { el.remove(); window.R3D = null; });

  const btn = document.createElement('button');
  btn.textContent = 'Graphics: ' + (high ? 'High' : 'Low');
  btn.onclick = () => {
    try { localStorage.setItem('shadowEscapeQuality', high ? 'low' : 'high'); } catch (e) {}
    location.reload();
  };
  $('menu').insertBefore(btn, $('menu').querySelector('details'));
})();
