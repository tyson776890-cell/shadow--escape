'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const MIN = Number(process.env.MIN_PLAYERS) || 5;
const MAX = 8;
const COUNTDOWN = 3000;
const rooms = new Map();

// Serve only the game files from the folder above
const FILES = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/game.js': 'game.js', '/multiplayer.js': 'multiplayer.js', '/render3d.js': 'render3d.js' };
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const web = http.createServer((req, res) => {
  const file = FILES[req.url.split('?')[0]];
  if (!file) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, '..', file), (err, data) => {
    if (err) { res.writeHead(500); return res.end('Missing file: ' + file); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] + '; charset=utf-8' });
    res.end(data);
  });
});
const io = new Server(web, { cors: { origin: '*' }, maxHttpBufferSize: 2000 });

const list = room => [...room.players.values()];
const update = room => io.to(room.code).emit('room', { code: room.code, host: room.host, phase: room.phase, min: MIN, players: list(room).map(({ id, name, wins }) => ({ id, name, wins })) });
function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  while (rooms.has(code));
  return code;
}
function check(room) {
  if (room.phase !== 'playing' || room.ending) return;
  if (list(room).filter(p => p.alive).length > 1) return;
  // Short wait so near-simultaneous crashes can all arrive
  room.ending = setTimeout(() => {
    const winner = list(room).find(p => p.alive) ||
      list(room).filter(p => p.played).sort((a, b) => b.time - a.time)[0];
    if (winner) winner.wins++;
    clearInterval(room.ticker);
    room.phase = 'lobby'; room.ending = null;
    io.to(room.code).emit('over', { id: winner?.id, name: winner?.name });
    update(room);
  }, 500);
}
function eliminate(room, player, time) {
  if (!player.alive) return;
  player.alive = false;
  player.time = time;
  check(room);
}
function startMatch(room) {
  room.phase = 'playing';
  const begin = Date.now() + COUNTDOWN;
  list(room).forEach(p => Object.assign(p, { alive: true, played: true, time: 0, h: 0, slide: false, seen: begin }));
  update(room);
  io.to(room.code).emit('go', { seed: Math.floor(Math.random() * 1e9), countdown: COUNTDOWN });
  room.ticker = setInterval(() => {
    const now = Date.now();
    // A phone that stops sending for 5 seconds is out
    list(room).forEach(p => { if (now - p.seen > 5000) eliminate(room, p, p.seen - begin); });
    io.to(room.code).volatile.emit('states', list(room).map(({ id, h, slide, alive }) => ({ id, h, slide, alive })));
  }, 66);
}

io.on('connection', socket => {
  let room = null;
  const me = () => room && room.players.get(socket.id);
  function leave() {
    if (!room) return;
    room.players.delete(socket.id);
    socket.leave(room.code);
    if (!room.players.size) {
      clearInterval(room.ticker); clearTimeout(room.ending); rooms.delete(room.code);
    } else {
      if (room.host === socket.id) room.host = room.players.keys().next().value;
      update(room); check(room);
    }
    room = null;
  }
  function enter(target, data, reply) {
    const name = String(data?.name || '').trim().slice(0, 14) || 'Runner';
    leave();
    room = target;
    room.players.set(socket.id, { id: socket.id, name, wins: 0, alive: false });
    socket.join(room.code);
    reply({ code: room.code });
    update(room);
  }
  socket.on('create', (data, reply) => {
    if (typeof reply !== 'function') return;
    const code = newCode();
    const made = { code, host: socket.id, phase: 'lobby', players: new Map() };
    rooms.set(code, made);
    enter(made, data, reply);
  });
  socket.on('join', (data, reply) => {
    if (typeof reply !== 'function') return;
    const target = rooms.get(String(data?.code || '').toUpperCase());
    if (!target) return reply({ error: 'Room not found.' });
    if (target === room) return reply({ code: room.code });
    if (target.phase !== 'lobby') return reply({ error: 'Match in progress. Try again soon.' });
    if (target.players.size >= MAX) return reply({ error: 'Room is full.' });
    enter(target, data, reply);
  });
  socket.on('startMatch', () => {
    if (room && room.host === socket.id && room.phase === 'lobby' && room.players.size >= MIN) startMatch(room);
  });
  socket.on('state', data => {
    const p = me();
    if (!p || room.phase !== 'playing') return;
    p.seen = Date.now();
    p.h = Math.max(0, Math.min(400, Number(data?.h) || 0));
    p.slide = !!data?.slide;
  });
  socket.on('died', data => { const p = me(); if (p && room.phase === 'playing') eliminate(room, p, Number(data?.time) || 0); });
  socket.on('leave', leave);
  socket.on('disconnect', leave);
});

web.listen(PORT, () => console.log('Shadow Escape running on port ' + PORT));
