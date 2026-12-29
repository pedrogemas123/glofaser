/* GLOFASER - simulação (roda no navegador e no servidor) */
(function (root) {
'use strict';
const HALF = 300, MAXCARRY = 3, GOAL = 20, LIMIT = 1200;
const TEAMS = ['Azul', 'Vermelho'];
const POWERS = {
  agua:  { nome: 'Água', beats: 'fogo', cd: 6 },
  fogo:  { nome: 'Fogo', beats: 'metal', cd: 6 },
  metal: { nome: 'Metal', beats: 'super', cd: 8 },
  super: { nome: 'Super força', beats: 'raio', cd: 6 },
  raio:  { nome: 'Raio', beats: 'agua', cd: 6 }
};
const RACES = {
  humano:  { nome: 'Humano', hp: 100, spd: 1, dmg: 1, cost: 0, coin: 'tickets' },
  anao:    { nome: 'Anão', hp: 120, spd: .93, dmg: 1, cost: 8, coin: 'tickets' },
  elfo:    { nome: 'Elfo', hp: 100, spd: 1.14, dmg: 1.08, cost: 20, coin: 'tickets' },
  gigante: { nome: 'Gigante', hp: 160, spd: .9, dmg: 1.05, cost: 30, coin: 'moedas' },
  demonio: { nome: 'Demônio', hp: 120, spd: 1.08, dmg: 1.2, cost: 60, coin: 'moedas' },
  angel:   { nome: 'Angel', hp: 140, spd: 1.15, dmg: 1.2, cost: 100, coin: 'moedas' }
};

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- mapa ---------- */
function genMap(seed) {
  const R = rng(seed), walls = [], buildings = [], lakes = [], trees = [], rocks = [], caves = [];
  const bases = [{ x: -250, z: 150 }, { x: 250, z: -150 }];
  const river = { z: 0, w: 14 }, bridges = [{ x: -110, w: 12 }, { x: 110, w: 12 }];
  const wall = (x, z, w, d, h, kind, extra) => { const o = Object.assign({ x, z, w, d, h, kind }, extra); walls.push(o); return o; };
  const taken = [{ x: 0, z: 120, r: 45 }];
  bases.forEach(b => taken.push({ x: b.x, z: b.z, r: 30 }));
  const free = (x, z, r) => Math.abs(z) > r + 9 && taken.every(t => Math.hypot(t.x - x, t.z - z) > t.r + r);
  // cavernas com labirinto
  [[-190, -170], [190, 170]].forEach(([cx, cz], ci) => {
    const N = 7, S = 7, x0 = cx - N * S / 2, z0 = cz - N * S / 2;
    const east = new Set(), south = new Set(), seen = new Set([0]), st = [0];
    while (st.length) {
      const c = st[st.length - 1], i = c % N, j = c / N | 0;
      const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(b * N + a));
      if (!nb.length) { st.pop(); continue; }
      const [a, b] = nb[R() * nb.length | 0], n = b * N + a;
      if (a !== i) east.add(j * N + Math.min(i, a)); else south.add(Math.min(j, b) * N + i);
      seen.add(n); st.push(n);
    }
    const mid = N >> 1;
    for (let i = 0; i < N; i++) {
      if (i !== mid) { wall(x0 + i * S + S / 2, z0, S + 1, 1, 6, 'cave'); wall(x0 + i * S + S / 2, z0 + N * S, S + 1, 1, 6, 'cave');
        wall(x0, z0 + i * S + S / 2, 1, S + 1, 6, 'cave'); wall(x0 + N * S, z0 + i * S + S / 2, 1, S + 1, 6, 'cave'); }
      for (let j = 0; j < N; j++) {
        if (i < N - 1 && !east.has(j * N + i)) wall(x0 + (i + 1) * S, z0 + j * S + S / 2, 1, S + 1, 6, 'cave');
        if (j < N - 1 && !south.has(j * N + i)) wall(x0 + i * S + S / 2, z0 + (j + 1) * S, S + 1, 1, 6, 'cave');
      }
    }
    caves.push({ x: cx, z: cz, r: N * S / 2, id: ci }); taken.push({ x: cx, z: cz, r: N * S * .75 });
  });
  // prédios
  for (let tries = 0; buildings.length < 34 && tries < 3000; tries++) {
    const x = (R() - .5) * 500, z = (R() - .5) * 500;
    if (!free(x, z, 17)) continue;
    const w = 16 + R() * 6 | 0, d = 14 + R() * 4 | 0, h = 8, id = buildings.length;
    const b = { id, x, z, w, d, h, tall: 14 + R() * 26 | 0, locked: id % 2 === 0, stair: id % 3 === 0, tint: R() };
    buildings.push(b); taken.push({ x, z, r: 17 });
    const t = .8, door = 3.6, side = (w - door) / 2;
    wall(x, z - d / 2, w, t, h, 'house'); wall(x - w / 2, z, t, d, h, 'house'); wall(x + w / 2, z, t, d, h, 'house');
    wall(x - (door + side) / 2, z + d / 2, side, t, h, 'house'); wall(x + (door + side) / 2, z + d / 2, side, t, h, 'house');
    if (b.locked) b.door = wall(x, z + d / 2, door, t, h, 'door', { bid: id });
  }
  for (let t = 0; lakes.length < 9 && t < 900; t++) { const x = (R() - .5) * 520, z = (R() - .5) * 520, r = 5 + R() * 6; if (free(x, z, r)) { lakes.push({ x, z, r }); taken.push({ x, z, r }); } }
  for (let t = 0; trees.length < 500 && t < 4000; t++) { const x = (R() - .5) * 580, z = (R() - .5) * 580; if (free(x, z, 1)) trees.push({ x, z, s: .7 + R() * .9 }); }
  for (let t = 0; rocks.length < 350 && t < 3000; t++) { const x = (R() - .5) * 580, z = (R() - .5) * 580; if (free(x, z, 1)) rocks.push({ x, z, s: .3 + R() * 1.2 }); }
  // grade de colisão
  const C = 12, grid = new Map(), key = (i, j) => i * 1000 + j;
  for (const o of walls) for (let i = Math.floor((o.x - o.w / 2 - 2) / C); i <= Math.floor((o.x + o.w / 2 + 2) / C); i++)
    for (let j = Math.floor((o.z - o.d / 2 - 2) / C); j <= Math.floor((o.z + o.d / 2 + 2) / C); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); }
  const near = (x, z) => grid.get(key(Math.floor(x / C), Math.floor(z / C))) || [];
  return { seed, walls, buildings, lakes, trees, rocks, caves, bases, river, bridges, near };
}
function blocked(map, x, z, y, r) {
  if (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3) return true;
  for (const o of map.near(x, z)) if (!o.open && y < o.h - .6 && Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r) return true;
  return false;
}
function groundAt(map, x, z, y) {
  for (const b of map.buildings) {
    if (Math.abs(x - b.x) > b.w / 2 + 4 || Math.abs(z - b.z) > b.d / 2 + 1) continue;
    if (Math.abs(x - b.x) <= b.w / 2 + .5 && Math.abs(z - b.z) <= b.d / 2 + .5) { if (y >= b.h - 1.3) return b.h; }
    else if (b.stair && x > b.x + b.w / 2) { const h = b.h * clamp((b.z + b.d / 2 - z) / (b.d - 2), 0, 1); if (h <= y + 1.3) return h; }
  }
  return 0;
}
function inWater(map, x, z) {
  if (Math.abs(z - map.river.z) < map.river.w / 2 && !map.bridges.some(b => Math.abs(x - b.x) < b.w / 2)) return true;
  return map.lakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r);
}
/* caminho A* em grade de 2 unidades */
function findPath(map, a, b) {
  const S = 2, N = HALF * 2 / S, cell = v => clamp((v + HALF) / S | 0, 0, N - 1), pos = c => c * S - HALF + S / 2;
  const sx = cell(a.x), sz = cell(a.z), tx = cell(b.x), tz = cell(b.z), start = sz * N + sx, goal = tz * N + tx;
  const came = new Map([[start, start]]), cost = new Map([[start, 0]]), heap = [[0, start]];
  const push = v => { heap.push(v); let i = heap.length - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
  const pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (v[0] <= heap[c][0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; };
  let found = false, best = start, bh = 1e9;
  for (let it = 0; heap.length && it < 6000; it++) {
    const c = pop()[1], x = c % N, z = c / N | 0, h = Math.hypot(x - tx, z - tz);
    if (h < bh) { bh = h; best = c; }
    if (c === goal) { found = true; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const n = nz * N + nx, g = cost.get(c) + 1;
      if (cost.has(n) && cost.get(n) <= g) continue;
      if (n !== goal && blocked(map, pos(nx), pos(nz), 0, .7)) continue;
      cost.set(n, g); came.set(n, c); push([g + Math.hypot(nx - tx, nz - tz) * 1.2, n]);
    }
  }
  let c = found ? goal : best; const out = [];
  while (c !== start && out.length < 600) { out.push({ x: pos(c % N), z: pos(c / N | 0) }); c = came.get(c); }
  return out.reverse();
}

/* ---------- partida ---------- */
function createGame(seed, roster, opts) {
  const map = genMap(seed), R = rng(seed ^ 0x5f3759df);
  const G = { map, seed, t: 0, phase: 'play', phaseT: 0, players: [], robots: [], presents: [], items: [], fx: [], tele: [], score: [0, 0], winner: -1, chosen: null, sacrifice: null, boss: null, votes: {}, nextId: 1, mapDirty: [] };
  const uid = () => G.nextId++;
  const o = opts || {}, dif = Math.min(2, Math.max(.5, +o.dif || 1)) * (+o.parte === 2 ? 1.35 : 1);
  const ev = (type, o) => G.fx.push(Object.assign({ type }, o));
  const spot = (rad) => { for (let i = 0; i < 200; i++) { const x = (R() - .5) * (rad || 500), z = (R() - .5) * (rad || 500); if (!blocked(map, x, z, 0, 1.5) && !inWater(map, x, z) && map.bases.every(b => Math.hypot(b.x - x, b.z - z) > 45)) return { x, z }; } return { x: 0, z: 60 }; };
  function spawnAt(p) {
    const b = map.bases[p.team]; p.x = b.x + (R() - .5) * 10; p.z = b.z + (R() - .5) * 10; p.y = p.vy = p.vx = p.vz = 0; p.down = false; p.hp = p.maxhp; p.path = null;
  }
  function addPlayer(d) {
    const race = RACES[d.race] ? d.race : 'humano';
    const p = { id: d.id, name: d.name, team: d.team ? 1 : 0, power: POWERS[d.power] ? d.power : 'agua', race, bot: !!d.bot, maxhp: RACES[race].hp, yaw: 0, pitch: 0, carry: 0, weapon: 'pistola', ammo: 0, glasses: 0, helmet: false, bandage: 1, keys: 0, cd: 0, fireT: 0, shield: 0, kills: 0, delivered: 0, inside: 0, m: [0, 0, 0], mdone: [false, false, false], won: 0, sac: false, inp: { mx: 0, mz: 0, yaw: 0 }, prev: {}, revive: 0, tickets: 0 };
    spawnAt(p); G.players.push(p); return p;
  }
  roster.forEach(addPlayer);
  const names = ['Nix', 'Kael', 'Luna', 'Brasa', 'Ferro', 'Vento', 'Tito', 'Mara'], keys = Object.keys(POWERS);
  for (let team = 0; team < 2; team++) while (G.players.filter(p => p.team === team).length < ((opts && opts.size) || 3)) {
    const n = G.players.length;
    addPlayer({ id: 'bot' + n, name: 'Bot ' + names[n % 8], team, power: keys[n % 5], bot: true });
  }
  function addPresent(pos, guarded) {
    const pr = { id: uid(), x: pos.x, z: pos.z, y: pos.y || 0, fake: R() < .1 && guarded !== false, awake: false, clear: guarded === false };
    G.presents.push(pr); return pr;
  }
  map.caves.forEach(c => addPresent({ x: c.x + 7, z: c.z + 7 }));
  map.buildings.filter(b => b.stair).slice(0, 4).forEach(b => addPresent({ x: b.x - 3, z: b.z, y: b.h }));
  while (G.presents.length < 34) addPresent(spot());
  const itemKinds = ['bandagem', 'bandagem', 'bandagem', 'chave', 'chave', 'minigun', 'oculos', 'capacete'];
  function addItem(kind, pos) { G.items.push({ id: uid(), kind, x: pos.x, z: pos.z, y: pos.y || 0 }); }
  for (let i = 0; i < 80; i++) addItem(itemKinds[i % 8], spot());
  map.bases.forEach(b => { for (let i = 0; i < 3; i++) addItem('bandagem', { x: b.x - 6 + i * 6, z: b.z + 12 }); addItem('chave', { x: b.x, z: b.z - 12 }); });
  map.buildings.filter(b => b.stair).forEach((b, i) => addItem(['minigun', 'oculos', 'capacete'][i % 3], { x: b.x + 4, z: b.z, y: b.h }));

  function mission(p, i, goal, n) { p.m[i] += n || 1; if (!p.mdone[i] && p.m[i] >= goal) { p.mdone[i] = true; p.tickets++; ev('mission', { pid: p.id }); } }
  function downPlayer(p, why) {
    if (p.down || G.phase === 'end') return;
    p.down = true; p.hp = 0; ev('down', { pid: p.id, x: p.x, y: p.y, z: p.z, why });
    for (let i = 0; i < p.carry; i++) addPresent({ x: p.x + (R() - .5) * 3, z: p.z + (R() - .5) * 3, y: p.y }, false);
    p.carry = 0;
  }
  function hurt(p, dmg, why) {
    if (p.down || G.phase === 'pick' || G.phase === 'end' || (G.phase !== 'play' && p.team !== G.winner)) return;
    if (p.shield > 0) dmg *= .25;
    if (p.helmet) dmg *= .7;
    if (!p.bot) dmg *= dif; p.hp -= dmg; ev('hurt', { pid: p.id, x: p.x, y: p.y, z: p.z });
    if (p.hp <= 0) downPlayer(p, why);
  }
  function hitRobot(r, dmg, p) {
    if (r.dead || r.mode === 'burrow') return;
    r.hp -= dmg; ev('spark', { x: r.x, y: r.y + 1.2, z: r.z });
    if (r.hp <= 0) { r.dead = true; p.kills++; mission(p, 0, 15); ev('boom', { x: r.x, y: r.y + 1, z: r.z }); }
  }
  function hitBoss(dmg) {
    const b = G.boss; if (!b || G.phase !== 'boss') return;
    b.hp = Math.max(1, b.hp - dmg * .45);
    if (b.hp <= 1) { G.phase = 'vote'; G.phaseT = 15; G.votes = {}; G.tele = []; G.robots = []; ev('scare', {}); }
  }
  function hitFoe(p, e, dmg) {
    const adv = POWERS[p.power].beats === e.power ? 1.5 : 1;
    const before = e.down; hurt(e, dmg * adv, 'tiro'); if (!before && e.down) p.kills++;
  }
  function clearShot(a, b) {
    const n = Math.ceil(d2(a, b) / 1.5), y = Math.max(a.y, b.y || 0) + 1.4;
    for (let i = 1; i < n; i++) if (blocked(map, a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, y, 0)) return false;
    return true;
  }
  function targets(p) {
    const list = G.robots.filter(r => !r.dead && r.mode !== 'burrow').map(r => ({ e: r, k: 'r' }));
    if (G.phase === 'play') G.players.forEach(o => { if (o.team !== p.team && !o.down) list.push({ e: o, k: 'p' }); });
    if (G.boss && G.phase === 'boss') list.push({ e: G.boss, k: 'b' });
    return list;
  }
  function fire(p) {
    const mini = p.weapon === 'minigun', laser = p.glasses > 0;
    p.fireT = mini ? .08 : .28;
    const dmg = (laser ? 26 : mini ? 9 : 14) * RACES[p.race].dmg;
    let best = null, bd = 55;
    for (const t of targets(p)) {
      const dx = t.e.x - p.x, dz = t.e.z - p.z, d = Math.hypot(dx, dz);
      if (d >= bd) continue;
      let a = Math.atan2(dx, dz) - p.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > (t.k === 'b' ? .3 : .1 + .9 / (d + 2)) || !clearShot(p, t.e)) continue;
      best = t; bd = d;
    }
    let ex = p.x + Math.sin(p.yaw) * 45, ez = p.z + Math.cos(p.yaw) * 45, ey = p.y + 1.4;
    if (best) { ex = best.e.x; ez = best.e.z; ey = best.k === 'b' ? 12 : (best.e.y || 0) + 1.2; }
    else for (let i = 1; i < 30; i++) { const x = p.x + Math.sin(p.yaw) * i * 1.5, z = p.z + Math.cos(p.yaw) * i * 1.5; if (blocked(map, x, z, ey, 0)) { ex = x; ez = z; break; } }
    ev('shot', { x: p.x, y: p.y + 1.4, z: p.z, ex, ey, ez, kind: laser ? 'laser' : mini ? 'mini' : p.power, pid: p.id });
    if (best) { if (best.k === 'r') hitRobot(best.e, dmg, p); else if (best.k === 'p') hitFoe(p, best.e, dmg * .7); else hitBoss(dmg); }
    if (mini && --p.ammo <= 0) p.weapon = 'pistola';
    if (laser) p.glasses--;
  }
  function area(p, x, z, rad, dmg, push) {
    for (const t of targets(p)) {
      const d = Math.hypot(t.e.x - x, t.e.z - z); if (d > rad + (t.k === 'b' ? 6 : 0)) continue;
      if (t.k === 'r') hitRobot(t.e, dmg, p); else if (t.k === 'p') hitFoe(p, t.e, dmg * .5); else hitBoss(dmg);
      if (push && t.k !== 'b') { const nx = t.e.x + (t.e.x - x) / (d || 1) * push, nz = t.e.z + (t.e.z - z) / (d || 1) * push; if (!blocked(map, nx, nz, 0, .6)) { t.e.x = nx; t.e.z = nz; } }
    }
  }
  function special(p) {
    p.cd = POWERS[p.power].cd;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    ev('special', { x: p.x, y: p.y, z: p.z, power: p.power, yaw: p.yaw });
    if (p.power === 'agua') area(p, p.x + fx * 4, p.z + fz * 4, 8, 28, 5);
    else if (p.power === 'fogo') for (let i = 1; i <= 4; i++) area(p, p.x + fx * i * 3, p.z + fz * i * 3, 3, 24);
    else if (p.power === 'metal') { p.shield = p.helmet ? 5 : 3; area(p, p.x, p.z, 4, 20, 2); }
    else if (p.power === 'super') { p.vy = 11; p.slam = true; }
    else { for (let i = 1; i <= 8; i++) { const x = p.x + fx * 1.5, z = p.z + fz * 1.5; if (blocked(map, x, z, p.y, .7)) break; p.x = x; p.z = z; } area(p, p.x, p.z, 6, 34); }
  }
  function pickUp(p) {
    let best = null, bd = 4, isP = false;
    for (const pr of G.presents) { const d = d2(p, pr); if (d < bd && Math.abs(pr.y - p.y) < 2.5) { bd = d; best = pr; isP = true; } }
    for (const it of G.items) { const d = d2(p, it); if (d < bd && Math.abs(it.y - p.y) < 2.5 && !(it.kind === 'capacete' && (p.power !== 'metal' || p.helmet))) { bd = d; best = it; isP = false; } }
    if (!best) return;
    if (isP) {
      if (p.carry >= MAXCARRY) return ev('msg', { pid: p.id, text: 'Você já carrega 3 presentes. Leve à base.' });
      if (!best.clear && G.robots.some(r => !r.dead && r.pr === best.id)) return ev('msg', { pid: p.id, text: 'Destrua os robôs que guardam este presente.' });
      G.presents.splice(G.presents.indexOf(best), 1);
      if (best.fake) { ev('scare', { pid: p.id }); downPlayer(p, 'falso'); }
      else {
        p.carry++; ev('pick', { pid: p.id, x: p.x, y: p.y, z: p.z });
        if (R() < .1) { ev('spikes', { pid: p.id, x: p.x, y: p.y, z: p.z }); ev('scare', { pid: p.id }); downPlayer(p, 'espinhos'); }
      }
      if (G.presents.length < 26) addPresent(spot());
    } else {
      G.items.splice(G.items.indexOf(best), 1);
      if (best.kind === 'bandagem') p.bandage++;
      else if (best.kind === 'chave') p.keys++;
      else if (best.kind === 'minigun') { p.weapon = 'minigun'; p.ammo = 300; }
      else if (best.kind === 'oculos') p.glasses = 40;
      else p.helmet = true;
      ev('pick', { pid: p.id, x: p.x, y: p.y, z: p.z, item: best.kind });
      addItem(best.kind, spot());
    }
  }
  function interact(p) {
    for (const b of map.buildings) {
      if (b.door && !b.door.open && Math.abs(p.x - b.x) < 3 && Math.abs(p.z - (b.z + b.d / 2)) < 3.5) {
        if (p.keys < 1) return ev('msg', { pid: p.id, text: 'Trancado. Procure uma chave.' });
        p.keys--; b.door.open = true; G.mapDirty.push(b.id); return ev('door', { x: b.x, y: 1, z: b.z + b.d / 2 });
      }
      if (p.y < 2 && Math.hypot(p.x - b.x, p.z - b.z) < 4 && !b.used) {
        b.used = true; mission(p, 2, 1); ev('scare', { pid: p.id });
        const pr = addPresent({ x: b.x, z: b.z - 3 }, false); pr.clear = false;
        const hp = 130; G.robots.push({ id: uid(), x: b.x, y: 0, z: b.z - 4, hp, maxhp: hp, pr: pr.id, mode: 'walk', t: 2, big: true });
        return;
      }
    }
  }
  function moveEnt(e, dx, dz, r) {
    if (!blocked(map, e.x + dx, e.z, e.y, r)) e.x += dx; else e.vx = 0;
    if (!blocked(map, e.x, e.z + dz, e.y, r)) e.z += dz; else e.vz = 0;
  }
  function botThink(p, dt) {
    const inp = p.inp; inp.fire = inp.special = inp.pick = inp.act = inp.jump = false; inp.mx = inp.mz = 0;
    if (p.down) return;
    const dist = o => d2(p, o) + Math.abs((o.y || 0) - p.y) * 30;
    const nearest = l => l.reduce((a, b) => !a || dist(b) < dist(a) ? b : a, null);
    let goal = null, stop = 2.5;
    const hurtAlly = p.bandage > 0 && nearest(G.players.filter(o => o.team === p.team && o.down));
    if (G.phase === 'boss') { if (p.team === G.winner) { goal = hurtAlly && d2(p, hurtAlly) < 60 ? hurtAlly : G.boss; stop = goal === G.boss ? 22 : 2; } }
    else if (G.phase === 'final') { if (p.id === G.sacrifice) { goal = G.boss; stop = 8; if (d2(p, G.boss) < 12) inp.act = true; } }
    else if (G.phase === 'play') {
      if (hurtAlly && d2(p, hurtAlly) < 150) { goal = hurtAlly; stop = 2; }
      else if (p.carry >= 2 || (p.carry && G.score[p.team] + p.carry >= GOAL)) { goal = map.bases[p.team]; stop = 3; }
      else {
        const open = G.presents.filter(pr => pr.y < 1 && !G.players.some(o => o !== p && o.bot && o.team === p.team && o.want === pr.id && G.players.indexOf(o) < G.players.indexOf(p)));
        goal = nearest(open); p.want = goal && goal.id;
        const it = nearest(G.items.filter(i => i.y < 1 && (i.kind === 'minigun' || (i.kind === 'bandagem' && !p.bandage))));
        if (it && d2(p, it) < 25) goal = it;
      }
    }
    if (hurtAlly && d2(p, hurtAlly) < 2.5) inp.act = true;
    const foes = targets(p).filter(t => d2(p, t.e) < 30 && clearShot(p, t.e));
    const foe = nearest(foes.map(t => t.e));
    if (goal) {
      const d = d2(p, goal);
      if (d > stop) {
        p.repath = (p.repath || 0) - dt;
        if (!p.path || p.repath <= 0) { p.path = findPath(map, p, goal); p.repath = 2 + R(); }
        while (p.path.length && d2(p, p.path[0]) < 1.4) p.path.shift();
        const w = p.path[0] || goal, l = d2(p, w) || 1;
        inp.mx = (w.x - p.x) / l; inp.mz = (w.z - p.z) / l; inp.yaw = Math.atan2(inp.mx, inp.mz);
        p.stuck = Math.hypot(p.vx, p.vz) < 1 ? (p.stuck || 0) + dt : 0;
        if (p.stuck > 2.5) { if (p.path[0]) { p.x = p.path[0].x; p.z = p.path[0].z; } p.path = null; p.stuck = 0; }
      } else if (G.phase === 'play') inp.pick = !p.prev.pick;
    }
    if (foe) { inp.yaw = Math.atan2(foe.x - p.x, foe.z - p.z) + (R() - .5) * .12; inp.fire = true; if (d2(p, foe) < 9 && p.cd <= 0 && R() < .1) inp.special = true; }
    if (G.tele.some(t => d2(p, t) < t.r && t.t < .35)) inp.jump = !p.prev.jump;
  }
  function stepPlayer(p, dt) {
    if (p.bot) botThink(p, dt);
    const i = p.inp, edge = k => i[k] && !p.prev[k], race = RACES[p.race];
    p.yaw = i.yaw || 0;
    p.cd = Math.max(0, p.cd - dt); p.fireT -= dt; p.shield = Math.max(0, p.shield - dt);
    const playing = !p.down && (G.phase === 'play' || (G.phase !== 'pick' && G.phase !== 'vote' && G.phase !== 'end' && p.team === G.winner));
    if (playing) {
      let mx = +i.mx || 0, mz = +i.mz || 0; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
      const sp = 9.5 * race.spd * (p.y < .3 && inWater(map, p.x, p.z) ? .5 : 1) * (p.bot ? .92 : 1);
      const k = 1 - Math.exp(-dt * (p.y > p.ground + .1 ? 3 : 11)); // inércia
      p.vx += (mx * sp - p.vx) * k; p.vz += (mz * sp - p.vz) * k;
      if (edge('jump') && p.y <= (p.ground || 0) + .05) { p.vy = 8.5; ev('jump', { x: p.x, y: p.y, z: p.z }); }
      if (i.fire && p.fireT <= 0 && G.phase !== 'final') fire(p);
      if (edge('special') && p.cd <= 0) special(p);
      if (edge('pick')) pickUp(p);
      if (edge('act')) interact(p);
      let reviving = false;
      if ((i.act || i.pick) && p.bandage > 0) {
        const o = G.players.find(o => o.team === p.team && o.down && d2(p, o) < 3 && Math.abs(o.y - p.y) < 2.5);
        if (o) { reviving = true; p.revive += dt; if (p.revive >= 3) { o.down = false; o.hp = o.maxhp * .6; p.bandage--; p.revive = 0; mission(p, 1, 1); ev('revive', { x: o.x, y: o.y, z: o.z, pid: o.id }); } }
      }
      if (!reviving) p.revive = 0;
    } else { p.vx *= .8; p.vz *= .8; p.revive = 0; }
    moveEnt(p, p.vx * dt, p.vz * dt, .6);
    p.ground = groundAt(map, p.x, p.z, p.y);
    const wasAir = p.y > p.ground + .3, fall = p.vy;
    p.vy -= 24 * dt; p.y += p.vy * dt;
    if (p.y <= p.ground) {
      p.y = p.ground; p.vy = 0;
      if (wasAir && fall < -5) ev('land', { x: p.x, y: p.y, z: p.z, pid: p.id, v: -fall });
      if (p.slam) { p.slam = false; area(p, p.x, p.z, 8, 36, 3); ev('boom', { x: p.x, y: p.y, z: p.z }); }
    }
    const b = map.bases[p.team];
    if (!p.down && d2(p, b) < 8) {
      p.hp = Math.min(p.maxhp, p.hp + 25 * dt);
      if (p.carry && G.phase === 'play') { G.score[p.team] += p.carry; p.delivered += p.carry; p.carry = 0; ev('deliver', { x: b.x, y: 1, z: b.z, pid: p.id }); }
    }
    p.prev = { jump: i.jump, special: i.special, pick: i.pick, act: i.act };
  }
  function stepRobot(r, dt) {
    let t = null, bd = r.big ? 30 : 45;
    for (const p of G.players) if (!p.down && (G.phase === 'play' || p.team === G.winner)) { const d = d2(r, p); if (d < bd) { bd = d; t = p; } }
    r.t -= dt;
    if (!t) { r.mode = 'walk'; r.y = 0; return; }
    const sp = (r.mode === 'fly' ? 6 : r.mode === 'burrow' ? 9 : 5) * dt, dx = (t.x - r.x) / (bd || 1), dz = (t.z - r.z) / (bd || 1);
    r.yaw = Math.atan2(dx, dz);
    if (r.mode === 'burrow') {
      if (!r.tel) { r.x += dx * sp; r.z += dz * sp; if (bd < 2 || r.t <= 0) { r.tel = { x: t.x, z: t.z, r: 2.6, t: 1.1, dmg: 24, kind: 'cava', src: r.id }; G.tele.push(r.tel); } }
    } else {
      if (bd > 2) moveEnt(r, dx * sp, dz * sp, .5);
      else if (r.hit === undefined || G.t - r.hit > 1) { r.hit = G.t; if (Math.abs(r.y - t.y) < 2.2) hurt(t, r.big ? 16 : 7, 'robo'); }
      r.y += ((r.mode === 'fly' ? (bd < 6 ? 1 : 4) : 0) - r.y) * Math.min(1, dt * 3);
      if (bd < 22 && R() < dt * .25 && clearShot(r, t)) { ev('shot', { x: r.x, y: r.y + 1.4, z: r.z, ex: t.x, ey: t.y + 1, ez: t.z, kind: 'robo' }); if (R() < .45) hurt(t, 6, 'robo'); }
      if (r.t <= 0) { const roll = R(); r.mode = roll < .25 && !r.big ? 'fly' : roll < .45 && !r.big ? 'burrow' : 'walk'; r.t = 3 + R() * 3; if (r.mode === 'burrow') ev('dig', { x: r.x, y: 0, z: r.z }); }
    }
  }
  function wakeGuards() {
    for (const pr of G.presents) {
      if (pr.awake || pr.clear || pr.fake || pr.y > 1) continue;
      const p = G.players.find(p => !p.down && d2(p, pr) < 20);
      if (!p || G.robots.length > 70) continue;
      pr.awake = true;
      const n = Math.min(30, Math.round(1 + G.score[p.team] * 29 / (GOAL - 1)));
      for (let i = 0; i < Math.min(n, 80 - G.robots.length); i++) {
        let x = pr.x, z = pr.z;
        for (let k = 0; k < 12; k++) { const a = R() * 7, d = 2 + R() * 5; if (!blocked(map, pr.x + Math.cos(a) * d, pr.z + Math.sin(a) * d, 0, .6)) { x = pr.x + Math.cos(a) * d; z = pr.z + Math.sin(a) * d; break; } }
        G.robots.push({ id: uid(), x, y: 0, z, hp: 20 * dif, maxhp: 20 * dif, pr: pr.id, mode: 'walk', t: 1 + R() * 4 });
      }
    }
  }
  function endRace(team) {
    G.winner = team; G.phase = 'pick'; G.phaseT = 20; G.tele = []; G.robots = [];
    G.players.forEach(p => { if (p.team === team) { p.won = 1; if (!p.bot) p.tickets += 3; } });
  }
  function choose(id) {
    const c = G.players.find(p => p.id === id && p.team !== G.winner);
    if (!c || G.phase !== 'pick') return;
    c.team = G.winner; G.chosen = c.id; G.phase = 'boss'; G.phaseT = 0;
    G.boss = { x: 0, y: 0, z: 120, hp: 4000 * dif, maxhp: 4000 * dif, yaw: 0, atk: 3, tp: 12 };
    G.players.filter(p => p.team === G.winner).forEach((p, i) => { p.down = false; p.hp = p.maxhp; p.x = -12 + i * 6; p.z = 88; p.y = 0; p.path = null; p.bandage += 1; });
    ev('boss', {}); ev('scare', {});
  }
  function stepBoss(dt) {
    const b = G.boss; b.atk -= dt; b.tp -= dt;
    const alive = G.players.filter(p => p.team === G.winner && !p.down);
    if (!alive.length) { G.players.filter(p => p.team === G.winner).forEach((p, i) => { p.down = false; p.hp = p.maxhp; p.x = -12 + i * 6; p.z = 85; }); return; }
    const t = alive[R() * alive.length | 0];
    b.yaw = Math.atan2(t.x - b.x, t.z - b.z);
    if (b.atk <= 0) { b.atk = 2.2; for (let i = 0; i < 3; i++) G.tele.push({ x: t.x + (i ? (R() - .5) * 16 : 0), z: t.z + (i ? (R() - .5) * 16 : 0), r: 4, t: 1.4, dmg: 28, kind: 'meteoro' }); }
    if (b.tp <= 0) { b.tp = 11; b.x = (R() - .5) * 40; b.z = 120 + (R() - .5) * 40; ev('special', { x: b.x, y: 2, z: b.z, power: 'raio', yaw: 0 }); if (R() < .5) ev('scare', {}); }
  }
  G.step = function (dt) {
    G.t += dt;
    if (G.phase === 'end') return;
    for (const p of G.players) stepPlayer(p, dt);
    for (const r of G.robots) stepRobot(r, dt);
    for (const t of G.tele) {
      t.t -= dt;
      if (t.t <= 0) {
        for (const p of G.players) if (d2(p, t) < t.r && p.y < 1) hurt(p, t.dmg, t.kind);
        ev('boom', { x: t.x, y: 0, z: t.z, big: t.kind === 'meteoro' });
        if (t.src) { const r = G.robots.find(r => r.id === t.src); if (r) { r.x = t.x; r.z = t.z; r.mode = 'walk'; r.tel = null; r.t = 4; } }
      }
    }
    G.tele = G.tele.filter(t => t.t > 0);
    G.robots = G.robots.filter(r => !r.dead);
    if (G.phase === 'play') {
      wakeGuards();
      for (let k = 0; k < 2; k++) {
        const team = G.players.filter(p => p.team === k);
        if (team.every(p => p.down)) team.forEach(spawnAt);
      }
      if (G.score[0] >= GOAL || G.score[1] >= GOAL) endRace(G.score[0] >= GOAL ? 0 : 1);
      else if (G.t >= LIMIT) {
        const k = [0, 1].map(t => G.players.filter(p => p.team === t).reduce((a, p) => a + p.kills, 0));
        endRace(G.score[0] !== G.score[1] ? +(G.score[1] > G.score[0]) : +(k[1] > k[0]));
      }
    } else if (G.phase === 'pick') {
      G.phaseT -= dt;
      const losers = G.players.filter(p => p.team !== G.winner).sort((a, b) => b.kills - a.kills);
      const humans = G.players.some(p => p.team === G.winner && !p.bot);
      if (G.phaseT <= (humans ? 0 : 16)) choose(losers[0].id);
    } else if (G.phase === 'boss') stepBoss(dt);
    else if (G.phase === 'vote') {
      G.phaseT -= dt;
      const voters = G.players.filter(p => p.team === G.winner), humans = voters.filter(p => !p.bot);
      if (G.phaseT <= 0 || (humans.length && humans.every(p => G.votes[p.id])) || (!humans.length && G.phaseT < 12)) {
        const count = {};
        for (const v of voters) { const c = G.votes[v.id] || voters[R() * voters.length | 0].id; count[c] = (count[c] || 0) + 1; }
        G.sacrifice = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
        const s = G.players.find(p => p.id === G.sacrifice); s.down = false; s.hp = s.maxhp; s.shield = 99;
        G.phase = 'final'; G.phaseT = 30;
      }
    } else if (G.phase === 'final') {
      G.phaseT -= dt;
      const s = G.players.find(p => p.id === G.sacrifice);
      if ((s.inp.act && d2(s, G.boss) < 13) || G.phaseT <= 0) {
        G.boss.hp = 0; G.phase = 'end'; s.down = true; s.sac = true; if (!s.bot) s.tickets += 5;
        ev('final', { x: G.boss.x, y: 8, z: G.boss.z, pid: s.id });
      }
    }
  };
  G.vote = (voter, target) => {
    const ok = id => G.players.some(p => p.id === id && p.team === G.winner);
    if (G.phase === 'vote' && ok(voter) && ok(target)) G.votes[voter] = target;
  };
  G.choose = (who, id) => { const p = G.players.find(p => p.id === who); if (p && p.team === G.winner) choose(id); };
  G.openDoor = id => { const b = map.buildings[id]; if (b && b.door) b.door.open = true; };
  G.snapshot = () => {
    const n = v => Math.round(v * 100) / 100;
    return {
      t: n(G.t), phase: G.phase, phaseT: n(G.phaseT), score: G.score, winner: G.winner, chosen: G.chosen, sacrifice: G.sacrifice,
      boss: G.boss && { x: n(G.boss.x), z: n(G.boss.z), hp: n(G.boss.hp), maxhp: G.boss.maxhp, yaw: n(G.boss.yaw) },
      players: G.players.map(p => ({ id: p.id, name: p.name, team: p.team, power: p.power, race: p.race, bot: p.bot, x: n(p.x), y: n(p.y), z: n(p.z), vx: n(p.vx), vz: n(p.vz), yaw: n(p.yaw), hp: n(p.hp), maxhp: p.maxhp, down: p.down, carry: p.carry, weapon: p.weapon, ammo: p.ammo, glasses: p.glasses, helmet: p.helmet, bandage: p.bandage, keys: p.keys, cd: n(p.cd), shield: n(p.shield), revive: n(p.revive), kills: p.kills, delivered: p.delivered, m: p.m, tickets: p.tickets })),
      robots: G.robots.map(r => ({ id: r.id, x: n(r.x), y: n(r.y), z: n(r.z), yaw: n(r.yaw || 0), mode: r.mode, big: r.big })),
      presents: G.presents.map(p => ({ id: p.id, x: n(p.x), y: n(p.y), z: n(p.z) })),
      items: G.items, tele: G.tele.map(t => ({ x: n(t.x), z: n(t.z), r: t.r, t: n(t.t) })),
      doors: map.buildings.filter(b => b.door && b.door.open).map(b => b.id), used: map.buildings.filter(b => b.used).map(b => b.id)
    };
  };
  return G;
}
const api = { createGame, genMap, blocked, inWater, findPath, POWERS, RACES, TEAMS, HALF, GOAL, LIMIT };
if (typeof module !== 'undefined') module.exports = api; else root.GLO = api;
})(this);
