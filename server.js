const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const GLO = require('./game.js');

const files = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/game.js': ['game.js', 'text/javascript'], '/terror.html': ['terror.html', 'text/html'] };
const tokens = new Set();
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/login') {
    let b = '';
    req.on('data', d => { b += d; if (b.length > 500) req.destroy(); });
    return req.on('end', () => {
      let m = {}; try { m = JSON.parse(b) || {}; } catch (e) {}
      const e = (process.env.EMAIL_DONO || '').trim().toLowerCase(), s = process.env.SENHA_DONO;
      const meu = !!e && String(m.email).toLowerCase() === e, dono = meu && !!s && m.senha === s;
      let token = ''; if (dono) { token = require('crypto').randomUUID(); tokens.add(token); }
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ dono, token, reservado: meu && !dono })); }, dono ? 0 : 800);
    });
  }
  const f = files[req.url.split('?')[0]];
  if (!f) { res.writeHead(404); return res.end('nao encontrado'); }
  fs.readFile(path.join(__dirname, f[0]), (err, data) => {
    if (err) { res.writeHead(500); return res.end('erro'); }
    res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(data);
  });
});

const rooms = new Map();
let nextId = 1;
const send = (ws, m) => { if (ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const all = (room, m) => { const s = JSON.stringify(m); room.clients.forEach(c => send(c, s)); };
const roster = room => [...room.clients].map(c => ({ id: c.info.id, name: c.info.name, team: c.info.team, power: c.info.power, race: c.info.race, photo: c.info.photo, wants: c.info.wants }));
const lobby = room => all(room, { type: 'lobby', players: roster(room), playing: !!room.game });

function clean(m, info) {
  info.name = String(m.name || 'Jogador').replace(/[<>]/g, '').slice(0, 14);
  info.team = m.team ? 1 : 0;
  info.power = GLO.POWERS[m.power] ? m.power : 'agua';
  info.race = GLO.RACES[m.race] ? m.race : 'humano';
  info.racas = Array.isArray(m.racas) ? m.racas.filter(k => Object.keys(GLO.RACES).includes(k)).slice(0, 30) : ['humano'];
  info.photo = typeof m.photo === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(m.photo) && m.photo.length < 30000 ? m.photo : null;
}

function start(room, o) {
  const list = roster(room);
  const seed = Math.random() * 1e9 | 0;
  room.game = GLO.createGame(seed, list, { dif: +o.dif, parte: +o.parte });
  room.clients.forEach(c => send(c, { type: 'start', parte: +o.parte, seed, you: c.info.id, players: list }));
  let tick = 0, last = Date.now();
  room.timer = setInterval(() => {
    const g = room.game, now = Date.now();
    let dt = Math.min(.15, (now - last) / 1000); last = now;
    while (dt > 0) { g.step(Math.min(dt, 1 / 30)); dt -= 1 / 30; }
    if (++tick % 2 === 0) { all(room, { type: 'state', s: g.snapshot(), fx: g.fx }); g.fx = []; }
    if (g.phase === 'end') { all(room, { type: 'state', s: g.snapshot(), fx: g.fx }); stop(room); }
  }, 1000 / 30);
}
function stop(room) { clearInterval(room.timer); room.game = null; lobby(room); }

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  ws.info = { id: 'p' + nextId++, wants: null };
  let room = null;
  ws.alive = true; ws.on('pong', () => ws.alive = true);
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.type === 'join' && !room) {
      const code = String(m.room || 'SALA1').toUpperCase().slice(0, 12);
      let r = rooms.get(code);
      if (!r) { r = { code, clients: new Set(), game: null }; rooms.set(code, r); }
      if (r.game) return send(ws, { type: 'error', text: 'A partida dessa sala já começou. Espere acabar ou use outro código.' });
      if (r.clients.size >= 10) return send(ws, { type: 'error', text: 'Sala cheia.' });
      clean(m, ws.info); ws.dono = tokens.has(m.token); room = r; r.clients.add(ws);
      send(ws, { type: 'joined', you: ws.info.id, room: code, dono: ws.dono }); lobby(r);
    } else if (!room) return;
    else if (m.type === 'team' && !room.game) { ws.info.team = m.team ? 1 : 0; lobby(room); }
    else if (m.type === 'swap' && !room.game) {
      const other = [...room.clients].find(c => c.info.id === m.id && c !== ws);
      if (!other) return;
      if (other.info.wants === ws.info.id) {
        [ws.info.power, other.info.power] = [other.info.power, ws.info.power];
        ws.info.wants = other.info.wants = null;
      } else ws.info.wants = other.info.id;
      lobby(room);
    } else if (m.type === 'gift' && !room.game) {
      const to = [...room.clients].find(c => c.info.id === m.id && c !== ws), raca = Object.keys(GLO.RACES).includes(m.item);
      if (!to || !(raca || m.item === 'tickets' || m.item === 'moedas')) return send(ws, { type: 'error', text: 'Não deu pra enviar o presente.' });
      if (raca && to.info.racas.includes(m.item)) return send(ws, { type: 'error', text: 'Essa pessoa já tem essa raça.' });
      if (raca) to.info.racas.push(m.item);
      send(to, { type: 'gift', item: m.item, from: ws.info.name });
      send(ws, { type: 'gifted', item: m.item, to: to.info.name, free: ws.dono });
    } else if (m.type === 'start' && !room.game) start(room, m);
    else if (room.game) {
      const p = room.game.players.find(p => p.id === ws.info.id);
      if (!p) return;
      if (m.type === 'input') {
        const num = v => Number.isFinite(v) ? v : 0;
        p.inp = { mx: num(m.mx), mz: num(m.mz), yaw: num(m.yaw), fire: !!m.fire, jump: !!m.jump, special: !!m.special, pick: !!m.pick, act: !!m.act };
      } else if (m.type === 'choose') room.game.choose(p.id, m.id);
      else if (m.type === 'vote') room.game.vote(p.id, m.id);
    }
  });
  ws.on('close', () => {
    if (!room) return;
    room.clients.delete(ws);
    if (room.game) {
      const p = room.game.players.find(p => p.id === ws.info.id);
      if (p) { p.bot = true; p.name += ' (bot)'; }
    }
    if (!room.clients.size) { clearInterval(room.timer); rooms.delete(room.code); } else if (!room.game) lobby(room);
  });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30000);
server.listen(process.env.PORT || 3000, () => console.log('GLOFASER no ar na porta ' + (process.env.PORT || 3000)));
