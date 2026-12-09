// App controller: screens, host game loop (authoritative), bots, networking glue.
import * as E from './engine.js?v=20261209b';
import { botDecide, botReactions } from './bot.js?v=20261209b';
import { hostRoom, joinRoom } from './net.js?v=20261209b';
import * as UI from './ui.js?v=20261209b';

const { $ } = UI;
const app = {
  mode: null,        // 'host' | 'client' | 'solo'
  myId: null,
  state: null,
  net: null,
  code: '',
  hostOffset: 0,
  botTimer: null,
  autoEndTimer: null,
  botActions: 0,
  turnToken: '',
};
const isHostSide = () => app.mode === 'host' || app.mode === 'solo';

// ---------- Persistence of nickname (per-viewer convenience only) ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } },
};

// ---------- Screens ----------
function show(screen) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === 'screen-' + screen));
}
function ctx() {
  return {
    myId: app.myId, mode: app.mode, code: app.code, hostOffset: app.hostOffset,
    roomLabel: app.mode === 'solo' ? 'Tek oyunculu' : `Oda: ${app.code}`,
  };
}
let boardReady = false;
function render() {
  const s = app.state;
  if (!s) return;
  if (E.useMap(s.settings?.mapId)) boardReady = false;
  if (s.phase === 'lobby') {
    boardReady = false;
    UI.resetView();
    show('lobby');
    UI.renderLobby(s, ctx());
    return;
  }
  show('game');
  if (!boardReady) { UI.initBoard({ onCell, onPawn }); boardReady = true; }
  UI.renderBoard(s, ctx());
  UI.renderSide(s, ctx());
  const ev = UI.takeEvent(s);
  if (ev) handleEvent(ev);
}

function handleEvent(ev) {
  if (ev.type === 'zombieSelect') {
    const rows = ev.rolls.map((round, i) => `<tr><td colspan="2" class="muted small">${i === 0 ? 'Zarlar' : 'Eşitlik için tekrar'}</td></tr>`
      + round.map((r) => `<tr><td class="${ev.chosen.includes(r.name) ? 'chosen' : ''}">${escapeHtml(r.name)}</td><td>${r.v}</td></tr>`).join('')).join('');
    UI.showModal(`<h2>🧟 Zombiler belirlendi!</h2><p>3. tur bitti. En düşük zarı atanlar zombi oldu ve Başlangıç karosuna döndü:</p>
      <table class="roll-table">${rows}</table><p class="chosen">Zombi: ${ev.chosen.map(escapeHtml).join(', ')}</p>`);
  } else if (ev.type === 'infect') {
    UI.toast(`🧟 ${ev.by}, ${ev.who} adlı oyuncuyu enfekte etti!`, 'info');
  } else if (ev.type === 'win') {
    const title = ev.winner === 'humans' ? '🚁 İnsanlar kazandı!' : '🧟 Zombiler kazandı!';
    const buttons = isHostSide()
      ? [{ label: 'Lobiye dön', primary: true, onClick: () => act({ type: 'backToLobby' }) }]
      : [{ label: 'Tamam', primary: true }];
    UI.showModal(`<h2>${title}</h2><p>${escapeHtml(ev.text)}</p>${isHostSide() ? '' : '<p class="muted">Oda sahibi yeni oyun için lobiye dönebilir.</p>'}`, buttons);
  }
}
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// ---------- Input → actions ----------
function onCell(k) {
  const s = app.state;
  const me = s.players[app.myId];
  if (s.phase !== 'playing' || !me) return;
  const cell = document.querySelector(`.cell[data-k="${k}"]`);
  if (cell?.classList.contains('target')) return act({ type: 'shoot', target: { kind: 'wall', key: k } });
  if (cell?.classList.contains('reach')) return act({ type: 'move', to: k });
}
function onPawn(id) { act({ type: 'shoot', target: { kind: 'zombie', id } }); }

// Send an action: host applies locally, client sends to host
function act(a) {
  if (isHostSide()) hostHandle(app.myId, a);
  else app.net?.send(a);
}

// ---------- Host: authoritative processing ----------
const LOBBY_ACTIONS = new Set(['color', 'ready', 'timer', 'map', 'addBot', 'removeBot', 'start']);

function hostHandle(pid, a) {
  const s = app.state;
  if (!a || typeof a !== 'object') return;
  let res;
  if (a.type === 'backToLobby') {
    if (!s.players[pid]?.isHost || s.phase !== 'ended') return;
    E.backToLobby(s);
    res = { ok: true };
  } else if (LOBBY_ACTIONS.has(a.type)) {
    res = E.lobbyAction(s, pid, a);
  } else {
    res = E.gameAction(s, pid, a);
    if (res.path) { runMove(pid, res.path); return; }
  }
  if (res.err) notify(pid, res.err);
  afterChange();
}

function notify(pid, msg) {
  if (pid === app.myId) UI.toast(msg);
  else if (app.mode === 'host' && !app.state.players[pid]?.isBot) app.net.send(pid, { t: 'error', msg });
}

function broadcast() {
  if (app.mode === 'host') app.net.broadcast({ t: 'state', s: app.state, hostNow: Date.now() });
}

function afterChange() {
  broadcast();
  render();
  scheduleHostWork();
}

// Step-by-step movement so pawns animate and humans can interrupt a zombie with shots
function runMove(pid, path) {
  const s = app.state;
  s.moving = true;
  s.interrupt = 0;
  const mover = s.players[pid];
  const delay = mover.role === 'zombie' ? 360 : 240;
  let i = 0;
  const tick = () => {
    if (s.phase !== 'playing') { s.moving = false; afterChange(); return; }
    if (s.interrupt > 0 || i >= path.length) { // a shot pushed the zombie: stop and let it re-plan
      s.moving = false;
      s.interrupt = 0;
      afterChange();
      return;
    }
    const r = E.step(s, pid, path[i++]);
    if (mover.role === 'zombie' && s.phase === 'playing') {
      for (const re of botReactions(s, pid)) E.gameAction(s, re.pid, re.action);
    }
    broadcast();
    render();
    if (r.stop) { s.moving = false; s.interrupt = 0; afterChange(); return; }
    setTimeout(tick, delay);
  };
  broadcast();
  render();
  setTimeout(tick, 120);
}

function tokenOf(s) { return `${s.round}|${s.turnIdx}|${s.turnStartedAt}`; }

function scheduleHostWork() {
  const s = app.state;
  if (!isHostSide() || !s || s.phase !== 'playing' || s.moving) return;
  const token = tokenOf(s);
  if (token !== app.turnToken) { app.turnToken = token; app.botActions = 0; }
  const active = s.players[E.activeId(s)];
  // Bots play their turns automatically
  if (active.isBot) {
    clearTimeout(app.botTimer);
    app.botTimer = setTimeout(() => {
      if (tokenOf(s) !== token || s.moving || s.phase !== 'playing') return;
      const a = app.botActions++ > 40 ? null : botDecide(s, active.id);
      if (!a) { E.endTurn(s, null); afterChange(); return; }
      const before = JSON.stringify([s.points, active.pos, active.ammo, s.turnPhase]);
      hostHandle(active.id, a);
      // safety: if the action changed nothing, end the turn instead of stalling
      if (!s.moving && tokenOf(s) === token && JSON.stringify([s.points, active.pos, active.ammo, s.turnPhase]) === before && a.type !== 'shoot') {
        E.endTurn(s, null); afterChange();
      }
    }, s.turnPhase === 'roll' ? 650 : 550);
    return;
  }
  // Humans (real players): auto end the turn once all points are spent
  if (s.turnPhase === 'act' && s.points <= 0) {
    clearTimeout(app.autoEndTimer);
    app.autoEndTimer = setTimeout(() => {
      if (tokenOf(s) === token && !s.moving && s.points <= 0 && s.phase === 'playing') { E.endTurn(s, null); afterChange(); }
    }, 1100);
  }
}

// Turn timer + timer bar refresh
setInterval(() => {
  const s = app.state;
  if (!s || s.phase !== 'playing') return;
  if (isHostSide() && E.checkTimer(s)) afterChange();
  else if (s.deadline) UI.renderSide(s, ctx());
}, 500);

// ---------- Room setup ----------
function myName() {
  const n = $('#in-name').value.trim() || 'Oyuncu';
  store.set('ze-name', n);
  return n;
}

async function createRoom() {
  const status = $('#menu-status');
  status.textContent = 'Oda açılıyor…';
  try {
    const net = await hostRoom({
      onJoin: (id, msg) => {
        const s = app.state;
        if (s.phase === 'lobby') {
          const res = E.addPlayer(s, id, String(msg.name || 'Oyuncu'));
          if (res.err) { app.net.kick(id, res.err); return; }
          E.log(s, `${s.players[id].name} odaya katıldı.`, 'system');
        } else {
          // rejoin a match in progress by nickname
          const old = Object.values(s.players).find((p) => !p.connected && !p.isBot && p.name === msg.name);
          if (!old) { app.net.kick(id, 'Oyun başladı; yeni oyuncu katılamaz.'); return; }
          rebindPlayer(s, old.id, id);
          E.log(s, `${old.name} oyuna geri döndü.`, 'system');
        }
        app.net.send(id, { t: 'welcome', id, code: app.code });
        afterChange();
      },
      onAction: (id, a) => { if (app.state.players[id]) hostHandle(id, a); },
      onLeave: (id) => {
        const s = app.state;
        const p = s.players[id];
        if (!p) return;
        if (s.phase === 'lobby') E.removePlayer(s, id);
        else {
          p.connected = false;
          E.log(s, `${p.name} bağlantısı koptu.`, 'system');
          if (s.phase === 'playing' && E.activeId(s) === id && !s.moving) E.endTurn(s, null);
        }
        afterChange();
      },
      onError: (err) => UI.toast('Ağ hatası: ' + err.type),
    });
    app.mode = 'host';
    app.net = net;
    app.code = net.code;
    app.myId = net.myId;
    app.state = E.createRoomState(net.myId, myName());
    status.textContent = '';
    history.replaceState(null, '', `?room=${net.code}`);
    afterChange();
  } catch (e) {
    status.textContent = 'Oda açılamadı: ' + (e.message || e.type || e);
  }
}

function rebindPlayer(s, oldId, newId) {
  const p = s.players[oldId];
  delete s.players[oldId];
  p.id = newId;
  p.connected = true;
  s.players[newId] = p;
  s.order = s.order.map((x) => (x === oldId ? newId : x));
}

function startSolo() {
  app.mode = 'solo';
  app.net = null;
  app.code = 'SOLO';
  app.myId = 'me';
  app.state = E.createRoomState('me', myName());
  for (let i = 0; i < 3; i++) E.lobbyAction(app.state, 'me', { type: 'addBot' });
  afterChange();
}

async function join() {
  const code = $('#in-code').value.trim().toUpperCase();
  const status = $('#menu-status');
  if (code.length !== 5) { status.textContent = 'Geçerli bir 5 haneli oda kodu gir.'; return; }
  status.textContent = 'Bağlanılıyor…';
  try {
    const net = await joinRoom(code, myName(), {
      onMessage: (msg) => {
        if (msg.t === 'state') { app.hostOffset = msg.hostNow - Date.now(); app.state = msg.s; render(); }
        else if (msg.t === 'welcome') { app.myId = msg.id; }
        else if (msg.t === 'error') UI.toast(msg.msg);
        else if (msg.t === 'kick') { UI.toast(msg.msg); leave(); }
      },
      onClose: () => { if (app.mode === 'client') { UI.showModal('<h2>Bağlantı kesildi</h2><p>Oda sahibiyle bağlantı koptu.</p>', [{ label: 'Ana menü', primary: true, onClick: leave }]); } },
    });
    app.mode = 'client';
    app.net = net;
    app.code = code;
    app.myId = net.myId;
    status.textContent = '';
    history.replaceState(null, '', `?room=${code}`);
  } catch (e) {
    status.textContent = e.message || String(e);
  }
}

function leave() {
  try { app.net?.close(); } catch (_) { /* ignore */ }
  clearTimeout(app.botTimer);
  clearTimeout(app.autoEndTimer);
  Object.assign(app, { mode: null, net: null, state: null, myId: null, code: '' });
  boardReady = false;
  UI.resetView();
  history.replaceState(null, '', location.pathname);
  show('menu');
}

// ---------- Wire up DOM ----------
$('#in-name').value = store.get('ze-name') || '';
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) $('#in-code').value = urlRoom.toUpperCase();
$('#btn-create').onclick = createRoom;
$('#btn-solo').onclick = startSolo;
$('#btn-join').onclick = join;
$('#in-code').onkeydown = (e) => { if (e.key === 'Enter') join(); };
$('#btn-copy-link').onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${app.code}`;
  try { await navigator.clipboard.writeText(link); UI.toast('Davet linki kopyalandı!', 'info'); }
  catch (_) { UI.showModal(`<h2>Davet linki</h2><p><code>${escapeHtml(link)}</code></p>`); }
};
$('#btn-leave-lobby').onclick = leave;
$('#btn-leave-game').onclick = () => UI.showModal('<h2>Oyundan çık?</h2><p>Oda sahibiysen oda kapanır.</p>', [
  { label: 'Vazgeç' }, { label: 'Çık', primary: true, onClick: leave }]);
$('#color-picker').onclick = (e) => { const b = e.target.closest('[data-color]'); if (b && !b.disabled) act({ type: 'color', color: b.dataset.color }); };
$('#lobby-list').onclick = (e) => { const b = e.target.closest('[data-remove-bot]'); if (b) act({ type: 'removeBot', botId: b.dataset.removeBot }); };
$('#btn-add-bot').onclick = () => act({ type: 'addBot' });
$('#map-picker').onclick = (e) => { const b = e.target.closest('[data-map]'); if (b && !b.disabled) act({ type: 'map', mapId: b.dataset.map }); };
$('#sel-timer').onchange = (e) => act({ type: 'timer', secs: Number(e.target.value) });
$('#btn-ready').onclick = () => act({ type: 'ready', ready: !app.state.players[app.myId].ready });
$('#btn-start').onclick = () => act({ type: 'start' });
$('#btn-roll').onclick = () => act({ type: 'roll' });
$('#btn-ammo').onclick = () => act({ type: 'ammo' });
$('#btn-end').onclick = () => act({ type: 'end' });
$('#chk-infect').onchange = () => act({ type: 'infectToggle' });
$('#preview-pawn').onclick = () => $('#preview-pawn').classList.toggle('zombie');
document.querySelectorAll('[data-open-rules]').forEach((b) => b.onclick = () => UI.showModal(UI.rulesHTML()));
document.addEventListener('keydown', (e) => {
  if (!app.state || app.state.phase !== 'playing' || e.target.matches('input, select')) return;
  if (e.code === 'Space') { e.preventDefault(); if (!$('#btn-roll').disabled) act({ type: 'roll' }); }
  if (e.key === 'Enter' && !$('#btn-end').disabled) act({ type: 'end' });
});
