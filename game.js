'use strict';
// ===== Settings you can change =====
const CFG = { startSpeed: 300, maxSpeed: 620, accel: 6, gravity: 2000, jump: 730, slideTime: 0.65, coinPoints: 25 };
const $ = id => document.getElementById(id);
const canvas = $('game'), c = canvas.getContext('2d');
let W = 0, H = 0, S = 1, ground = 0;
let state = 'menu', speed, dist, coins, score, t = 0, last = 0, nextSpawn;
let obstacles = [], pickups = [], particles = [];
const p = { x: 80, y: 0, vy: 0, slide: 0, air: false, queued: false };
let best = 0;
let MP = null; // set by multiplayer.js only during a multiplayer match
try { best = Number(localStorage.getItem('shadowEscapeBest')) || 0; } catch (e) {}
$('best').textContent = best;

// ===== Sound (synthesized here, so no files or licences needed) =====
let ac = null, muted = false, noteTime = 0, step = 0;
function initAudio() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  if (!ac) ac = new A();
  if (ac.state === 'suspended') ac.resume();
}
function tone(freq, dur, type, vol, end, when) {
  if (!ac || muted) return;
  const at = when || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (end) o.frequency.exponentialRampToValueAtTime(end, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + dur);
}
const bass = [55, 55, 65.4, 55, 73.4, 55, 65.4, 49];
const lead = [220, 0, 330, 0, 262, 392, 0, 330];
function music() {
  if (!ac || muted || state !== 'play') return;
  if (noteTime < ac.currentTime) noteTime = ac.currentTime;
  while (noteTime < ac.currentTime + 0.2) {
    const i = step++ % 8;
    tone(bass[i], 0.18, 'sawtooth', 0.06, 0, noteTime);
    if (lead[i]) tone(lead[i], 0.12, 'triangle', 0.04, 0, noteTime);
    noteTime += 0.2;
  }
}

// ===== Screen size =====
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2), w = window.innerWidth, h = window.innerHeight;
  canvas.width = w * d; canvas.height = h * d;
  S = Math.min(h / 450, w / 560); W = w / S; H = h / S;
  const old = ground; ground = H - Math.max(90, H * 0.22);
  const dy = ground - old;
  p.y += dy; obstacles.forEach(o => o.y += dy); pickups.forEach(o => o.y += dy);
  c.setTransform(d * S, 0, 0, d * S, 0, 0);
}

// ===== Game flow =====
function show(name) {
  ['menu', 'paused', 'over'].forEach(id => $(id).hidden = id !== name);
  $('hud').hidden = name === 'menu' || name === 'over';
}
function start() {
  initAudio();
  state = 'play'; speed = CFG.startSpeed; dist = coins = score = 0; nextSpawn = 250;
  obstacles = []; pickups = []; particles = [];
  Object.assign(p, { y: ground, vy: 0, slide: 0, air: false, queued: false });
  show(''); hud();
}
function toMenu() { state = 'menu'; obstacles = []; pickups = []; particles = []; p.y = ground; p.slide = 0; p.air = false; show('menu'); }
function pause() { if (state === 'play' && !MP) { state = 'paused'; show('paused'); } }
function resume() { initAudio(); state = 'play'; show(''); }
function hud() { $('score').textContent = score; $('coins').textContent = coins; }
function gameOver() {
  if (MP) return MP.died();
  state = 'over';
  tone(330, 0.8, 'sawtooth', 0.2, 40);
  if (navigator.vibrate) navigator.vibrate(120);
  const record = score > best;
  if (record) { best = score; try { localStorage.setItem('shadowEscapeBest', best); } catch (e) {} }
  $('record').textContent = record ? 'New high score!' : 'High score: ' + best;
  $('final').textContent = score; $('got').textContent = coins; $('best').textContent = best;
  burst(p.x, p.y - 35, '#ff3d9a', 40);
  show('over');
}

// ===== Controls =====
function jump() {
  if (state !== 'play' || p.air) return;
  p.vy = -CFG.jump; p.air = true; p.slide = 0;
  tone(260, 0.18, 'square', 0.09, 620);
}
function slide() {
  if (state !== 'play') return;
  if (p.air) { p.vy = Math.max(p.vy, 900); p.queued = true; }
  else p.slide = CFG.slideTime;
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyM') return toggleMute();
  if (e.code === 'KeyP' || e.code === 'Escape') return state === 'paused' ? resume() : pause();
  if (state !== 'play') return;
  if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); if (!e.repeat) jump(); }
  if (['ArrowDown', 'KeyS'].includes(e.code)) { e.preventDefault(); slide(); }
});
let touch = null;
canvas.addEventListener('pointerdown', e => { initAudio(); touch = { x: e.clientX, y: e.clientY, done: false }; });
canvas.addEventListener('pointermove', e => {
  if (!touch || touch.done) return;
  const dy = e.clientY - touch.y;
  if (Math.abs(dy) > 25 && Math.abs(dy) > Math.abs(e.clientX - touch.x)) { touch.done = true; dy < 0 ? jump() : slide(); }
});
canvas.addEventListener('pointerup', () => { if (touch && !touch.done) jump(); touch = null; });
canvas.addEventListener('pointercancel', () => touch = null);
function toggleMute() { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; initAudio(); }
const click = (id, fn) => $(id).addEventListener('click', e => { e.currentTarget.blur(); fn(); });
click('play', start); click('restart', start); click('resume', resume); click('pause', pause);
click('home', toMenu); click('quit', toMenu); click('mute', toggleMute);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('resize', resize);

// ===== World =====
function spawn(rnd = Math.random, x = W + 40, v = speed) {
  const r = rnd();
  const type = r < 0.4 ? 'crate' : r < 0.7 ? 'gate' : 'mine';
  if (type === 'crate') obstacles.push({ type, x, y: ground - 42, w: 40, h: 42, v: 0 });
  if (type === 'gate') obstacles.push({ type, x, y: ground - 220, w: 34, h: 175, v: 0 });
  if (type === 'mine') obstacles.push({ type, x, y: ground - 38, w: 38, h: 38, v: 60 });
  // coins sit in the safe gap after the obstacle
  const gap = v * (1.05 + rnd() * 0.6);
  if (rnd() < 0.75) {
    const high = rnd() < 0.4;
    for (let i = 0; i < 5; i++)
      pickups.push({ x: x + gap * 0.4 + i * 34, y: ground - 30 - (high ? Math.sin(i / 4 * Math.PI) * 60 + 30 : 0) });
  }
  nextSpawn = gap;
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++)
    particles.push({ x, y, color, vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.7) * 320, life: 0.6 });
}
function update(dt) {
  if (MP) MP.advance(); // shared, clock-based course
  else {
    speed = Math.min(CFG.maxSpeed, speed + CFG.accel * dt);
    dist += speed * dt; nextSpawn -= speed * dt;
    if (nextSpawn <= 0) spawn();
  }
  p.slide = Math.max(0, p.slide - dt);
  if (p.air) {
    p.vy += CFG.gravity * dt; p.y += p.vy * dt;
    if (p.y >= ground) { p.y = ground; p.vy = 0; p.air = false; if (p.queued) p.slide = CFG.slideTime; p.queued = false; }
  }
  const h = p.slide > 0 ? 34 : 70, left = p.x - 13, right = p.x + 13, top = p.y - h;
  if (!MP) for (const o of obstacles) o.x -= (speed + o.v) * dt;
  for (const k of pickups) {
    if (!MP) k.x -= speed * dt;
    if (!(MP && MP.dead) && k.x > left - 12 && k.x < right + 12 && k.y > top - 12 && k.y < p.y + 12) {
      k.got = true; coins++; burst(k.x, k.y, '#ffd24a', 12); tone(880, 0.15, 'square', 0.07, 1760);
    }
  }
  obstacles = obstacles.filter(o => o.x > -80);
  pickups = pickups.filter(k => !k.got && k.x > -20);
  if (MP && MP.dead) return; // spectating
  score = Math.floor(dist / 20) + coins * CFG.coinPoints; hud();
  if (obstacles.some(o => right > o.x + 4 && left < o.x + o.w - 4 && p.y > o.y + 4 && top < o.y + o.h)) gameOver();
}

// ===== Drawing =====
function rect(x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
function circle(x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function city(scroll, width, min, range, color, lights) {
  const off = scroll % width, first = Math.floor(scroll / width);
  for (let i = 0; i * width - off < W; i++) {
    const n = first + i, x = i * width - off, h = min + (n * 73 % range);
    rect(x, ground - h, width - 6, h, color);
    rect(x, ground - h, width - 6, 2, lights);
    for (let y = ground - h + 14; y < ground - 12; y += 22)
      for (let k = 10; k < width - 18; k += 18)
        if ((n * 7 + k + Math.floor(y - ground)) % 5 === 0) rect(x + k, y, 5, 8, lights);
  }
}
function runner() {
  const x = p.x, y = p.y, swing = p.air ? 0.6 : Math.sin(t * 16);
  c.lineCap = 'round';
  const line = (pts, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(x + q[0], y + q[1]) : c.moveTo(x + q[0], y + q[1])); c.stroke(); };
  if (p.slide > 0) {
    line([[-16, -20], [4, -12], [26, -6]], '#3ee8ff', 11);
    circle(x - 20, y - 24, 10, '#eef'); rect(x - 20, y - 27, 11, 4, '#ff3d9a');
    return;
  }
  line([[0, -30], [swing * 16, -15], [swing * 22 - 6, -3]], '#1677ff', 8);
  line([[0, -30], [-swing * 16, -15], [-swing * 22 - 6, -3]], '#3ee8ff', 8);
  line([[0, -30], [5, -52]], '#a43dff', 15);
  line([[4, -48], [-swing * 14, -36], [-swing * 14 + 10, -30]], '#3ee8ff', 6);
  line([[0, -52], [-18, -50 + swing * 4], [-32, -44 - swing * 5]], '#ff3d9a', 4);
  circle(x + 8, y - 64, 10, '#eef'); rect(x + 9, y - 67, 11, 4, '#ff3d9a');
}
function draw() {
  if (window.R3D) { if (MP) MP.draw(); return R3D.render(); }
  const g = c.createLinearGradient(0, 0, 0, ground);
  g.addColorStop(0, '#05051a'); g.addColorStop(1, '#3a1464');
  rect(0, 0, W, H, g);
  for (let i = 0; i < 50; i++) rect((i * 137 - t * 6 % W + W) % W, i * 61 % (ground * 0.6), 2, 2, '#aaccff88');
  circle(W * 0.75, ground * 0.3, 38, '#b76cff55'); circle(W * 0.75, ground * 0.3, 28, '#d9b3ff');
  const roam = state === 'menu' ? t * 80 : dist || 0;
  city(roam * 0.15, 70, 100, 170, '#1b1248', '#6c5cff66');
  city(roam * 0.4, 100, 50, 110, '#0e0b2b', '#3ee8ff77');
  rect(0, ground, W, H - ground, '#090918'); rect(0, ground, W, 3, '#3ee8ff');
  for (let x = -(roam % 80); x < W; x += 80) rect(x, ground + 22, 40, 4, '#a43dff');
  for (const o of obstacles) {
    if (o.type === 'crate') { rect(o.x, o.y, o.w, o.h, '#ff3d9a'); rect(o.x + 5, o.y + 5, o.w - 10, o.h - 10, '#2b0b2e'); rect(o.x + 9, o.y + 19, o.w - 18, 4, '#ff3d9a'); }
    if (o.type === 'gate') { rect(o.x, o.y, o.w, 16, '#778'); rect(o.x, o.y + o.h - 16, o.w, 16, '#778'); rect(o.x + 7, o.y + 16, o.w - 14, o.h - 32, '#ff2e6399'); rect(o.x + 15, o.y + 16, 4, o.h - 32, '#fff'); }
    if (o.type === 'mine') { const x = o.x + 19, y = o.y + 19; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - t * 8; circle(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 4, '#ff8a3d'); } circle(x, y, 14, '#ff3d55'); circle(x, y, 5, '#fff'); }
  }
  for (const k of pickups) { const w = Math.abs(Math.cos(t * 5 + k.x / 60)) * 9 + 2; circle(k.x, k.y, 11, '#ffd24a33'); c.fillStyle = '#ffd24a'; c.beginPath(); c.ellipse(k.x, k.y, w, 10, 0, 0, 7); c.fill(); }
  if (state !== 'over' && !(MP && MP.dead)) runner();
  if (MP) MP.draw();
  for (const q of particles) { c.globalAlpha = Math.max(0, q.life / 0.6); circle(q.x, q.y, 3, q.color); }
  c.globalAlpha = 1;
}
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.033) || 0;
  last = now;
  if (state !== 'paused') {
    t += dt;
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt; q.life -= dt; }
    particles = particles.filter(q => q.life > 0);
  }
  if (state === 'play') { update(dt); music(); }
  draw();
  requestAnimationFrame(loop);
}
resize(); p.y = ground; requestAnimationFrame(loop);
