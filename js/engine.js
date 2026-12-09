// Host-side rules engine. Pure state mutations; the host controller (main.js) calls these and
// broadcasts the resulting state. Rules follow the "Zombie Escape" rulebook.
import { MAPS, DEFAULT_MAP, key, parse, buildLinks, buildBeyond, buildGoalDist, cellChar as mapChar } from './map.js?v=20261209c';

// The active map. These are live ES module bindings: every module that imports them sees the switch.
export let MAP, LINKS, BEYOND, GOAL_DIST;
export function useMap(id) {
  const m = MAPS[id] || MAPS[DEFAULT_MAP];
  if (m === MAP) return false;
  MAP = m;
  LINKS = buildLinks(m);
  BEYOND = buildBeyond(m, LINKS);
  GOAL_DIST = buildGoalDist(m, LINKS);
  return true;
}
useMap(DEFAULT_MAP);
export const MAX_AMMO = 10;
export const ZOMBIE_SELECT_ROUND = 3;
export const COLORS = ['#e74c3c', '#3b82f6', '#22c55e', '#facc15', '#f97316', '#a855f7', '#ec4899', '#e7e5e4'];
export const MAX_PLAYERS = 8;

const cellChar = (k) => mapChar(MAP, k);
const d = (sides) => 1 + Math.floor(Math.random() * sides);

// ---------- State creation ----------
export function createRoomState(hostId, hostName) {
  const s = {
    phase: 'lobby',
    hostId,
    players: {},
    joinSeq: 0,
    settings: { turnSeconds: 0, mapId: DEFAULT_MAP },
    log: [],
    logSeq: 0,
    event: null,
    eventSeq: 0,
  };
  useMap(DEFAULT_MAP);
  addPlayer(s, hostId, hostName, { isHost: true });
  return s;
}

export function addPlayer(s, id, name, opts = {}) {
  if (Object.keys(s.players).length >= MAX_PLAYERS) return { err: 'Oda dolu (en fazla 8 oyuncu).' };
  const used = new Set(Object.values(s.players).map((p) => p.color));
  const color = COLORS.find((c) => !used.has(c));
  s.players[id] = {
    id, name: (name || 'Oyuncu').slice(0, 16), color,
    ready: !!opts.isBot || !!opts.isHost, isHost: !!opts.isHost, isBot: !!opts.isBot,
    connected: true, joinOrder: s.joinSeq++,
    role: 'human', pos: MAP.start, ammo: 0, infect: true,
  };
  return { ok: true };
}

export function removePlayer(s, id) { delete s.players[id]; }

export function log(s, text, kind = 'info') {
  s.log.push({ id: ++s.logSeq, text, kind });
  if (s.log.length > 120) s.log.shift();
}

// ---------- Lobby ----------
export function lobbyAction(s, pid, a) {
  const p = s.players[pid];
  if (!p || s.phase !== 'lobby') return { err: 'Lobi işlemi şu an yapılamaz.' };
  switch (a.type) {
    case 'color': {
      if (!COLORS.includes(a.color)) return { err: 'Geçersiz renk.' };
      const target = a.botId ? s.players[a.botId] : p;
      if (a.botId && (!p.isHost || !target || !target.isBot)) return { err: 'Yetki yok.' };
      if (Object.values(s.players).some((o) => o.id !== target.id && o.color === a.color)) return { err: 'Bu renk alınmış.' };
      target.color = a.color; return { ok: true };
    }
    case 'ready': p.ready = !!a.ready; return { ok: true };
    case 'timer':
      if (!p.isHost) return { err: 'Sadece oda sahibi.' };
      s.settings.turnSeconds = [0, 45, 90].includes(a.secs) ? a.secs : 0; return { ok: true };
    case 'map':
      if (!p.isHost) return { err: 'Sadece oda sahibi.' };
      if (!MAPS[a.mapId]) return { err: 'Geçersiz harita.' };
      s.settings.mapId = a.mapId;
      useMap(a.mapId);
      for (const o of Object.values(s.players)) o.pos = MAP.start;
      return { ok: true };
    case 'addBot': {
      if (!p.isHost) return { err: 'Sadece oda sahibi.' };
      const n = Object.values(s.players).filter((o) => o.isBot).length + 1;
      return addPlayer(s, 'bot-' + Date.now().toString(36) + n, 'Bot ' + n, { isBot: true });
    }
    case 'removeBot':
      if (!p.isHost) return { err: 'Sadece oda sahibi.' };
      if (s.players[a.botId] && s.players[a.botId].isBot) removePlayer(s, a.botId);
      return { ok: true };
    case 'start': return startGame(s, pid);
    default: return { err: 'Bilinmeyen işlem.' };
  }
}

export function startGame(s, pid) {
  const list = Object.values(s.players);
  if (!s.players[pid] || !s.players[pid].isHost) return { err: 'Oyunu sadece oda sahibi başlatabilir.' };
  if (list.length < 2) return { err: 'En az 2 oyuncu gerekli (bot ekleyebilirsin).' };
  if (list.some((p) => !p.ready)) return { err: 'Herkes hazır olmalı.' };
  useMap(s.settings.mapId);
  s.phase = 'playing';
  s.playerCount = list.length;
  s.order = list.sort((a, b) => a.joinOrder - b.joinOrder).map((p) => p.id);
  for (const p of list) Object.assign(p, { role: 'human', pos: MAP.start, ammo: 0, infect: true, dead: false });
  s.round = 1;
  s.turnIdx = 0;
  s.zombiesSelected = false;
  s.winner = null;
  s.defences = {};
  for (const [k, v] of Object.entries(MAP.defences)) s.defences[k] = { rounds: v.rounds, final: !!v.final, state: 'idle', left: v.rounds };
  s.walls = {};
  for (const [k, v] of Object.entries(MAP.walls)) s.walls[k] = { need: v.mult * s.playerCount, hits: 0, broken: false };
  s.log = [];
  log(s, `${MAP.name} · Oyun başladı! ${s.playerCount} oyuncu, herkes insan olarak Başlangıç karosunda.`, 'system');
  log(s, `İlk ${ZOMBIE_SELECT_ROUND} tur zombi yok. ${ZOMBIE_SELECT_ROUND}. turun sonunda zombiler zarla belirlenecek.`, 'system');
  beginTurn(s);
  return { ok: true };
}

export function backToLobby(s) {
  s.phase = 'lobby';
  for (const p of Object.values(s.players)) { p.ready = p.isBot || p.isHost; p.role = 'human'; p.pos = MAP.start; p.ammo = 0; p.dead = false; }
  s.winner = null; s.event = null;
  // drop players that disconnected during the match
  for (const p of Object.values(s.players)) if (!p.connected && !p.isBot) delete s.players[p.id];
}

// ---------- Queries ----------
export const activeId = (s) => s.order[s.turnIdx];
export const humans = (s) => s.order.filter((id) => s.players[id].role === 'human');
export const zombies = (s) => s.order.filter((id) => s.players[id].role === 'zombie');

export function isWalkable(s, k) {
  const ch = cellChar(k);
  if (!LINKS[k]) return false;
  if (ch === 'W' && !s.walls[k].broken) return false;
  return true;
}
// A tile beyond a defence tile that is not yet completed cannot be entered
export function blockedByDefence(s, k) {
  for (const [dk, def] of Object.entries(s.defences)) if (def.state !== 'done' && BEYOND[dk]?.[k]) return true;
  return false;
}
// Two tiles are connected on the board (adjacent and not separated by a cut)
export const linked = (a, b) => !!LINKS[a]?.includes(b);
export const canEnter = (s, k) => isWalkable(s, k) && !blockedByDefence(s, k);

// BFS over enterable tiles; returns {dist, prev}
export function reach(s, from, maxSteps) {
  const dist = { [from]: 0 }, prev = {};
  const q = [from];
  while (q.length) {
    const k = q.shift();
    if (dist[k] >= maxSteps) continue;
    for (const nk of LINKS[k] || []) {
      if (dist[nk] === undefined && canEnter(s, nk)) { dist[nk] = dist[k] + 1; prev[nk] = k; q.push(nk); }
    }
  }
  return { dist, prev };
}
export function pathTo(prev, from, to) {
  const out = [];
  for (let k = to; k && k !== from; k = prev[k]) out.unshift(k);
  return out;
}

// Line of sight: same row or column, no building blocks or intact walls in between.
// Returns the unit direction from a to b, or null.
export function lineOfSight(s, a, b) {
  const [r1, c1] = parse(a), [r2, c2] = parse(b);
  if (a === b || (r1 !== r2 && c1 !== c2)) return null;
  const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
  for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) {
    const k = key(r, c), ch = cellChar(k);
    if (ch === 'g') return null;
    if (ch === 'W' && !s.walls[k].broken) return null;
  }
  return [dr, dc];
}

export function pushTarget(s, shooterPos, zPos) {
  const dir = lineOfSight(s, shooterPos, zPos);
  if (!dir) return null;
  const [r, c] = parse(zPos);
  const nk = key(r + dir[0], c + dir[1]);
  return canEnter(s, nk) && linked(zPos, nk) ? nk : false; // false = cornered, cannot be pushed
}

// ---------- Turn flow ----------
function diceFor(s, p) {
  if (p.role === 'zombie') return { sides: 10, count: 1 };
  const lastHuman = s.zombiesSelected && humans(s).length === 1;
  return { sides: 6, count: lastHuman ? 2 : 1 };
}

function beginTurn(s) {
  // skip disconnected human players
  let guard = 0;
  while (!s.players[activeId(s)].connected && guard++ < s.order.length) {
    log(s, `${s.players[activeId(s)].name} bağlı değil, sırası atlandı.`, 'system');
    advanceIndex(s);
    if (s.phase !== 'playing') return;
  }
  s.turnPhase = 'roll';
  s.dice = null;
  s.points = 0;
  s.moving = false;
  s.turnStartedAt = Date.now();
  s.deadline = s.settings.turnSeconds ? Date.now() + s.settings.turnSeconds * 1000 : 0;
}

function advanceIndex(s) {
  s.turnIdx++;
  if (s.turnIdx >= s.order.length) { s.turnIdx = 0; endRound(s); }
}

export function endTurn(s, reason) {
  if (s.phase !== 'playing') return;
  if (reason) log(s, reason, 'system');
  advanceIndex(s);
  if (s.phase === 'playing') beginTurn(s);
}

function endRound(s) {
  const finished = s.round;
  s.round++;
  for (const [k, def] of Object.entries(s.defences)) {
    if (def.state !== 'active') continue;
    def.left--;
    if (def.left <= 0) {
      def.state = 'done';
      if (def.final) {
        if (MAP.finalRule === 'gate') return closeGate(s, k);
        if (humans(s).length > 0) return finish(s, 'humans', 'Tahliye savunması tamamlandı! Hayatta kalan insanlar kazandı.');
      } else log(s, `Savunma tamamlandı, yol açıldı (${k}).`, 'defence');
    } else log(s, `Savunma sürüyor: ${def.left} tur kaldı.`, 'defence');
  }
  if (finished === ZOMBIE_SELECT_ROUND && !s.zombiesSelected) selectZombies(s);
  log(s, `— ${s.round}. tur başladı —`, 'round');
}

function selectZombies(s) {
  const hs = humans(s);
  const n = s.playerCount;
  let k = n <= 4 ? 1 : n <= 7 ? 2 : 3;
  k = Math.min(k, hs.length - 1);
  const rollsShown = [];
  const chosen = [];
  let pool = hs.slice();
  while (chosen.length < k) {
    const rolls = pool.map((id) => ({ id, v: d(6) }));
    rollsShown.push(rolls.map((r) => ({ name: s.players[r.id].name, v: r.v })));
    rolls.sort((a, b) => a.v - b.v);
    const need = k - chosen.length;
    const cutoff = rolls[need - 1].v;
    const below = rolls.filter((r) => r.v < cutoff).map((r) => r.id);
    const tied = rolls.filter((r) => r.v === cutoff).map((r) => r.id);
    chosen.push(...below);
    if (below.length + tied.length <= need) chosen.push(...tied);
    else pool = tied; // re-roll only the tied players for the remaining slots
  }
  for (const id of chosen) {
    const p = s.players[id];
    p.role = 'zombie'; p.pos = MAP.start; p.ammo = 0;
  }
  s.order = [...s.order.filter((id) => !chosen.includes(id)), ...chosen];
  s.turnIdx = 0;
  s.zombiesSelected = true;
  const names = chosen.map((id) => s.players[id].name).join(', ');
  log(s, `Zombi seçimi: en düşük zarı atan ${names} zombi oldu ve Başlangıç karosuna döndü!`, 'infect');
  s.event = { id: ++s.eventSeq, type: 'zombieSelect', rolls: rollsShown, chosen: chosen.map((id) => s.players[id].name) };
}

// Map 1: the evacuation gate closes. Only players on the final tile are inside.
function closeGate(s, k) {
  const inside = s.order.map((id) => s.players[id]).filter((p) => p.pos === k);
  const zIn = inside.filter((p) => p.role === 'zombie');
  const hIn = inside.filter((p) => p.role === 'human');
  const outside = humans(s).filter((id) => s.players[id].pos !== k).map((id) => s.players[id]);
  for (const p of outside) p.dead = true;
  if (outside.length) log(s, `Kapı kapandı, dışarıda kalanlar öldü: ${outside.map((p) => p.name).join(', ')}.`, 'infect');
  if (zIn.length) return finish(s, 'zombies', `Tahliye kapısı kapandı ama içeri zombi girmişti (${zIn.map((p) => p.name).join(', ')}). Zombiler kazandı!`);
  if (hIn.length) return finish(s, 'humans', `Tahliye kapısı kapandı! İçeride kurtulanlar: ${hIn.map((p) => p.name).join(', ')}. İnsanlar kazandı!`);
  return finish(s, 'zombies', 'Tahliye kapısı kapandı ama içeride hiç insan yoktu. Zombiler kazandı!');
}

function finish(s, winner, text) {
  s.phase = 'ended';
  s.winner = winner;
  s.moving = false;
  log(s, text, 'win');
  s.event = { id: ++s.eventSeq, type: 'win', winner, text };
}

function checkZombieWin(s) {
  if (s.phase === 'playing' && s.zombiesSelected && humans(s).length === 0) finish(s, 'zombies', 'Tüm insanlar enfekte oldu. Zombiler kazandı!');
}

// ---------- Game actions ----------
export function gameAction(s, pid, a) {
  if (s.phase !== 'playing') return { err: 'Oyun devam etmiyor.' };
  const p = s.players[pid];
  if (!p) return { err: 'Oyuncu yok.' };
  // Shooting is allowed at any time, even outside your own turn
  if (a.type === 'shoot') return shoot(s, p, a);
  if (activeId(s) !== pid) return { err: 'Sıra sende değil.' };
  switch (a.type) {
    case 'roll': {
      if (s.turnPhase !== 'roll') return { err: 'Zar zaten atıldı.' };
      const { sides, count } = diceFor(s, p);
      const values = Array.from({ length: count }, () => d(sides));
      s.dice = { sides, values, rollId: (s.dice?.rollId || 0) + Date.now() % 100000 };
      s.points = values.reduce((x, y) => x + y, 0);
      s.turnPhase = 'act';
      const extra = count > 1 ? ' (son insan: adrenalin, 2 zar!)' : '';
      log(s, `${p.name} d${sides} attı: ${values.join(' + ')} = ${s.points}${extra}`, 'roll');
      return { ok: true };
    }
    case 'move': {
      if (s.turnPhase !== 'act') return { err: 'Önce zar at.' };
      if (s.moving) return { err: 'Hareket sürüyor.' };
      const { dist, prev } = reach(s, p.pos, s.points);
      if (dist[a.to] === undefined || a.to === p.pos) return { err: 'Bu kareye gidilemez.' };
      return { ok: true, path: pathTo(prev, p.pos, a.to) };
    }
    case 'ammo': {
      if (p.role !== 'human') return { err: 'Zombiler mermi alamaz.' };
      if (s.turnPhase !== 'act' || s.points <= 0) return { err: 'Hakkın kalmadı.' };
      if (p.ammo >= MAX_AMMO) return { err: 'En fazla 10 mermi taşıyabilirsin.' };
      if (s.moving) return { err: 'Hareket sürüyor.' };
      p.ammo++; s.points--;
      log(s, `${p.name} kutudan 1 mermi aldı (${p.ammo}/10).`, 'ammo');
      return { ok: true };
    }
    case 'infectToggle':
      p.infect = !p.infect; return { ok: true };
    case 'end':
      if (s.moving) return { err: 'Hareket sürüyor.' };
      endTurn(s, null);
      return { ok: true };
    default: return { err: 'Bilinmeyen işlem.' };
  }
}

// Apply one movement step (host calls this repeatedly with a delay for animation)
export function step(s, pid, to) {
  const p = s.players[pid];
  if (s.phase !== 'playing' || activeId(s) !== pid || s.points <= 0) return { stop: true };
  if (!canEnter(s, to)) return { stop: true };
  const [r1, c1] = parse(p.pos), [r2, c2] = parse(to);
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return { stop: true };
  p.pos = to;
  s.points--;
  if (p.role === 'zombie' && p.infect) {
    for (const hid of humans(s)) if (s.players[hid].pos === to) infect(s, hid, p);
    checkZombieWin(s);
    if (s.phase !== 'playing') return { stop: true };
  }
  if (p.role === 'human' && s.defences[to] && s.defences[to].state === 'idle') {
    const def = s.defences[to];
    def.state = 'active';
    def.left = def.rounds;
    log(s, def.final && MAP.finalRule === 'gate'
      ? `${p.name} tahliye kapısına ulaştı! ${def.rounds} tur sonra kapı kapanacak; o anda bu karoda olmayan insanlar ölür.`
      : def.final
      ? `${p.name} tahliye noktasına ulaştı! Son savunma başladı: ${def.rounds} tur hayatta kalın.`
      : `${p.name} savunma karosuna bastı! ${def.rounds} tur savunun; süre dolunca yol açılır.`, 'defence');
    return { stop: true };
  }
  return { ok: true };
}

export function infect(s, hid, byZombie) {
  const h = s.players[hid];
  h.role = 'zombie';
  h.ammo = 0;
  h.infect = true;
  const i = s.order.indexOf(hid);
  s.order.splice(i, 1);
  if (i < s.turnIdx) s.turnIdx--;
  s.order.push(hid);
  log(s, `${byZombie.name}, ${h.name} adlı insanı enfekte etti! ${h.name} artık zombi.`, 'infect');
  s.event = { id: ++s.eventSeq, type: 'infect', who: h.name, by: byZombie.name };
}

function shoot(s, p, a) {
  if (p.role !== 'human') return { err: 'Sadece insanlar ateş edebilir.' };
  if (p.ammo <= 0) return { err: 'Mermin yok.' };
  if (a.target?.kind === 'wall') {
    const w = s.walls[a.target.key];
    if (!w || w.broken) return { err: 'Hedef duvar yok.' };
    if (!lineOfSight(s, p.pos, a.target.key)) return { err: 'Duvarı görmüyorsun (tam dik görüş gerekli).' };
    p.ammo--; w.hits++;
    if (w.hits >= w.need) { w.broken = true; log(s, `${p.name} duvarı yıktı! Yol açıldı.`, 'wall'); }
    else log(s, `${p.name} duvara ateş etti (${w.hits}/${w.need}).`, 'wall');
    return { ok: true };
  }
  const z = s.players[a.target?.id];
  if (!z || z.role !== 'zombie') return { err: 'Hedef zombi değil.' };
  const push = pushTarget(s, p.pos, z.pos);
  if (push === null) return { err: 'Zombiyi görmüyorsun (yatay/dikey hizada olmalı, duvarlar engeller).' };
  const zombieMoving = activeId(s) === z.id && s.turnPhase === 'act';
  if (push === false && !zombieMoving) return { err: 'Zombi köşeye sıkışmış, geri itilemez.' };
  p.ammo--;
  if (push) z.pos = push;
  if (zombieMoving) { s.points = Math.max(0, s.points - 1); s.interrupt = (s.interrupt || 0) + 1; }
  log(s, `${p.name} ${z.name} adlı zombiye ateş etti${push ? ', 1 karo geri itti' : ''}${zombieMoving ? ' (zombinin hareketi -1)' : ''}.`, 'shoot');
  return { ok: true };
}

// Turn timer check (host calls periodically)
export function checkTimer(s) {
  if (s.phase === 'playing' && s.deadline && !s.moving && Date.now() > s.deadline) {
    endTurn(s, `${s.players[activeId(s)].name} için süre doldu.`);
    return true;
  }
  return false;
}
