'use strict';
// Leave '' when the Node server also serves the game. If the page is hosted elsewhere
// (e.g. GitHub Pages), put your server address here, e.g. 'https://your-app.onrender.com'
const SERVER_URL = 'https://shadow-escape-2.onrender.com';
(() => {
  let socket, room, match = null, timer, lastSend = 0;
  const msg = text => document.querySelectorAll('.msg').forEach(e => e.textContent = text);
  function screen(id) {
    document.querySelectorAll('.screen').forEach(e => e.hidden = e.id !== id);
    if (id) $('hud').hidden = true;
  }
  function stopMatch() {
    clearInterval(timer); match = null; MP = null;
    $('banner').hidden = true; $('pause').textContent = 'Pause';
  }
  function exit(text) {
    stopMatch(); room = null; toMenu();
    if (text) { screen('mpjoin'); msg(text); }
  }
  function connect(done) {
    if (socket) return socket.connected ? done() : msg('Still connecting. Try again shortly.');
    msg('Connecting... a sleeping free server can take a minute.');
    const script = document.createElement('script');
    script.src = SERVER_URL + '/socket.io/socket.io.js';
    script.onerror = () => { script.remove(); msg('No multiplayer server found. Single player still works.'); };
    script.onload = () => {
      socket = io(SERVER_URL || undefined);
      socket.once('connect', () => { msg(''); done(); });
      socket.on('connect_error', () => msg('Cannot reach the server. Retrying...'));
      socket.on('disconnect', () => { if (room) exit('Connection lost. Please join again.'); });
      socket.on('room', onRoom);
      socket.on('go', onGo);
      socket.on('states', list => { if (match) list.forEach(s => match.others[s.id] = s); });
      socket.on('over', r => {
        if (!match) return;
        stopMatch(); state = 'menu';
        $('winner').textContent = r.id === socket.id ? 'You survived. You win!' : (r.name || 'Nobody') + ' wins!';
        screen('mpover');
      });
    };
    document.head.appendChild(script);
  }
  function enter(event) {
    initAudio();
    const name = $('name').value.trim(), code = $('code').value.trim().toUpperCase();
    if (!name) return msg('Enter your name first.');
    if (event === 'join' && code.length !== 5) return msg('Enter the 5-character room code.');
    connect(() => socket.emit(event, { name, code }, res => {
      if (res.error) return msg(res.error);
      msg(''); screen('mproom');
    }));
  }
  function onRoom(r) {
    room = r;
    console.log("ROOM DEBUG:", {
  players: r.players.length,
  min: r.min,
  phase: r.phase,
  host: r.host,
  myId: socket.id
});
    $('roomcode').textContent = r.code;
    $('players').replaceChildren(...r.players.map(q => {
      const li = document.createElement('li');
      li.textContent = q.name + (q.id === r.host ? ' (host)' : '') + (q.wins ? ' - wins: ' + q.wins : '');
      return li;
    }));
    const isHost = r.host === socket.id;
    $('startmatch').hidden = !isHost;
    $('startmatch').disabled = r.players.length < r.min || r.phase !== 'lobby';
    if (r.phase === 'lobby') msg(r.players.length < r.min ? `Waiting for players: ${r.players.length}/${r.min}` : isHost ? 'Ready to start.' : 'Waiting for the host.');
  }
  // Small seeded random generator: same seed means the same course on every phone
  function seeded(a) {
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let x = Math.imul(a ^ a >>> 15, 1 | a);
      x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
      return ((x ^ x >>> 14) >>> 0) / 4294967296;
    };
  }
  function onGo({ seed, countdown }) {
    stopMatch(); toMenu(); screen(''); $('hud').hidden = true;
    const rnd = seeded(seed), at = performance.now() + countdown;
    match = { others: {} };
    const banner = $('banner'); banner.hidden = false;
    const tick = () => {
      const left = at - performance.now();
      if (left > 0) return banner.textContent = 'Starting in ' + Math.ceil(left / 1000);
      clearInterval(timer);
      start(); $('pause').textContent = 'Leave';
      let nextD = 700;
      const s0 = CFG.startSpeed, a = CFG.accel, max = CFG.maxSpeed, tm = (max - s0) / a;
      MP = {
        dead: false,
        advance() {
          const e = (performance.now() - at) / 1000, k = Math.min(e, tm);
          speed = Math.min(max, s0 + a * e);
          dist = s0 * k + a * k * k / 2 + max * Math.max(0, e - tm);
          while (nextD - dist < 2200) {
            const x = p.x + nextD - dist, o = obstacles.length, c0 = pickups.length;
            spawn(rnd, x, Math.min(max, Math.sqrt(s0 * s0 + 2 * a * nextD)));
            [...obstacles.slice(o), ...pickups.slice(c0)].forEach(q => q.d = nextD + q.x - x);
            nextD += nextSpawn;
          }
          [...obstacles, ...pickups].forEach(q => q.x = p.x + q.d - dist);
          send();
        },
        died() {
          if (this.dead) return;
          this.dead = true;
          tone(330, 0.8, 'sawtooth', 0.2, 40); burst(p.x, p.y - 35, '#ff3d9a', 40);
          socket.emit('died', { time: performance.now() - at });
        },
        draw() {
          if (window.R3D) {
            const others = room.players.filter(q => q.id !== socket.id);
            R3D.ghosts = others.map((q, slot) => ({ h: 0, slide: false, alive: false, ...match.others[q.id], id: q.id, name: q.name, slot }));
            return this.status();
          }
          const mine = { ...p };
          room.players.filter(q => q.id !== socket.id).forEach((q, i) => {
            const s = match.others[q.id];
            if (!s || !s.alive) return;
            Object.assign(p, { x: mine.x - (i % 4) * 7, y: ground - s.h, slide: s.slide ? 1 : 0, air: s.h > 0 });
            c.globalAlpha = 0.35; runner(); c.globalAlpha = 1;
            c.fillStyle = '#fff'; c.font = '13px system-ui'; c.textAlign = 'center';
            c.fillText(q.name, p.x, ground - s.h - 82 - i * 14);
          });
          Object.assign(p, mine);
          this.status();
        },
        status() {
          const alive = Object.values(match.others).filter(s => s.alive).length;
          banner.textContent = (this.dead ? 'You are out. Spectating. ' : '') + (alive ? 'Alive: ' + alive : '');
        }
      };
    };
    tick(); timer = setInterval(tick, 100);
  }
  function send() {
    const now = performance.now();
    if (now - lastSend < 66) return; // about 15 updates a second
    lastSend = now;
    socket.volatile.emit('state', { h: Math.round(ground - p.y), slide: p.slide > 0 });
  }
  const leave = () => { socket.emit('leave'); exit(); };
  click('multi', () => { screen('mpjoin'); msg(''); });
  click('mpback', () => { msg(''); screen('menu'); });
  click('create', () => enter('create'));
  click('join', () => enter('join'));
  click('leave', leave);
  click('pause', () => { if (match) leave(); });
  click('startmatch', () => socket.emit('startMatch'));
  click('tolobby', () => screen('mproom'));
  // Switching apps during a match counts as being caught
  document.addEventListener('visibilitychange', () => { if (document.hidden && MP) MP.died(); });
})();
