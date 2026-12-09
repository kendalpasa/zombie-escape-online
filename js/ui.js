// Rendering: board, two-sided pawns, dice, side panels, lobby, modals.
import * as E from './engine.js?v=20261209';
import { key, parse, MAPS } from './map.js?v=20261209';

export const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pct = (v) => (v / E.MAP.size) * 100;

export const HUMAN_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M7 37c0-12 6-17 13-17s13 5 13 17z" fill="var(--c)" stroke="#111" stroke-width="2"/>
  <circle cx="20" cy="12" r="7" fill="var(--c)" stroke="#111" stroke-width="2"/></svg>`;
export const ZOMBIE_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M6 37c0-11 6-16 14-16s14 5 14 16z" fill="var(--c)" stroke="#0b1207" stroke-width="2"/>
  <path d="M22 25l14-4M22 31l14-3" stroke="#0b1207" stroke-width="6" stroke-linecap="round"/>
  <path d="M22 25l14-4M22 31l14-3" stroke="var(--c)" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="18" cy="12" r="8" fill="var(--c)" stroke="#0b1207" stroke-width="2"/>
  <path d="M13 9l3 3m0-3l-3 3M20 9l3 3m0-3l-3 3" stroke="#0b1207" stroke-width="1.8"/>
  <path d="M13.5 16.5l2-1.5 2 1.5 2-1.5 2 1.5" fill="none" stroke="#0b1207" stroke-width="1.5"/></svg>`;
export const pawnInner = () => `<div class="pawn-inner"><div class="face front">${HUMAN_SVG}</div><div class="face back">${ZOMBIE_SVG}</div></div>`;

// ---------- Board ----------
const view = { cells: {}, pawns: {}, prev: {}, lastRollId: null, lastLogId: 0, lastEventId: 0 };

export function initBoard(handlers) {
  const cells = $('#cells');
  cells.innerHTML = '';
  view.cells = {};
  $('#board').style.backgroundImage = `url(${E.MAP.image})`;
  $('#board').dataset.map = E.MAP.id;
  for (let r = 0; r < E.MAP.n; r++) for (let c = 0; c < E.MAP.n; c++) {
    const k = key(r, c);
    if (!E.LINKS[k]) continue;
    const el = document.createElement('div');
    el.className = 'cell';
    el.dataset.k = k;
    Object.assign(el.style, {
      left: pct(E.MAP.margin + c * E.MAP.tile) + '%', top: pct(E.MAP.margin + r * E.MAP.tile) + '%',
      width: pct(E.MAP.tile) + '%', height: pct(E.MAP.tile) + '%',
    });
    cells.appendChild(el);
    view.cells[k] = el;
  }
  cells.onclick = (e) => { const el = e.target.closest('.cell'); if (el) handlers.onCell(el.dataset.k); };
  cells.onmouseover = (e) => { const el = e.target.closest('.cell'); previewPath(el ? el.dataset.k : null); };
  cells.onmouseleave = () => previewPath(null);
  $('#pawns').onclick = (e) => { const el = e.target.closest('.pawn.target'); if (el) handlers.onPawn(el.dataset.id); };
  view.pawns = {};
  $('#pawns').innerHTML = '';
  view.lastLogId = 0;
  $('#log').innerHTML = '';
}

function previewPath(k) {
  for (const el of Object.values(view.cells)) el.classList.remove('preview');
  if (!k || !view.reachFrom || view.reach?.dist[k] === undefined) return;
  for (const pk of E.pathTo(view.reach.prev, view.reachFrom, k)) view.cells[pk]?.classList.add('preview');
}

function slotLayout(n) {
  if (n === 1) return { size: 0.62, pos: [[0.5, 0.5]] };
  if (n === 2) return { size: 0.5, pos: [[0.28, 0.5], [0.72, 0.5]] };
  if (n <= 4) return { size: 0.46, pos: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]] };
  const pos = [];
  for (let i = 0; i < 9; i++) pos.push([0.18 + (i % 3) * 0.32, 0.18 + Math.floor(i / 3) * 0.32]);
  return { size: 0.33, pos };
}

export function renderBoard(s, ctx) {
  const me = s.players[ctx.myId];
  const myTurn = s.phase === 'playing' && E.activeId(s) === ctx.myId;
  // reset cells
  for (const [k, el] of Object.entries(view.cells)) {
    el.className = 'cell';
    el.innerHTML = '';
    el.style.backgroundImage = '';
    if (s.phase === 'playing' && E.blockedByDefence(s, k)) el.classList.add('locked');
  }
  // destroyed walls: paint a clean path tile from the same image over the brick wall
  for (const [k, w] of Object.entries(s.walls || {})) {
    if (!w.broken) continue;
    const el = view.cells[k];
    const [cr, cc] = parse(E.MAP.cleanTile);
    el.classList.add('broken-wall');
    el.style.backgroundImage = `url(${E.MAP.image})`;
    el.style.backgroundSize = `${(E.MAP.size / E.MAP.tile) * 100}%`;
    el.style.backgroundPosition = `${((E.MAP.margin + cc * E.MAP.tile) / (E.MAP.size - E.MAP.tile)) * 100}% ${((E.MAP.margin + cr * E.MAP.tile) / (E.MAP.size - E.MAP.tile)) * 100}%`;
  }
  // reachable tiles for my move
  view.reach = null; view.reachFrom = null;
  if (myTurn && s.turnPhase === 'act' && !s.moving && s.points > 0) {
    view.reach = E.reach(s, me.pos, s.points);
    view.reachFrom = me.pos;
    for (const [k, dd] of Object.entries(view.reach.dist)) {
      if (k === me.pos || !view.cells[k]) continue;
      view.cells[k].classList.add('reach');
      view.cells[k].innerHTML = `<span class="dist">${dd}</span>`;
    }
  }
  // shootable targets
  const targets = new Set();
  if (s.phase === 'playing' && me && me.role === 'human' && me.ammo > 0) {
    for (const [k, w] of Object.entries(s.walls)) if (!w.broken && E.lineOfSight(s, me.pos, k)) view.cells[k].classList.add('target');
    for (const zid of E.zombies(s)) {
      const z = s.players[zid];
      const push = E.pushTarget(s, me.pos, z.pos);
      const zMoving = E.activeId(s) === zid && s.turnPhase === 'act';
      if (push || (push === false && zMoving)) targets.add(zid);
    }
  }
  // chips
  const chips = [];
  const chipAt = (k, cls, text) => {
    const [r, c] = parse(k);
    chips.push(`<div class="chip ${cls}" style="left:${pct(E.MAP.margin + c * E.MAP.tile + E.MAP.tile / 2)}%;top:${pct(E.MAP.margin + r * E.MAP.tile + 6)}%">${text}</div>`);
  };
  if (s.phase !== 'lobby' && s.defences) {
    for (const [k, def] of Object.entries(s.defences)) {
      const label = def.final ? 'Tahliye' : 'Savunma';
      if (def.state === 'idle') chipAt(k, 'def', `${label}: ${def.rounds} tur`);
      else if (def.state === 'active') chipAt(k, 'def active', `${label}: ${def.left} tur kaldı`);
      else chipAt(k, 'def done', def.final ? 'Tamamlandı' : 'Yol açık ✓');
    }
    for (const [k, w] of Object.entries(s.walls)) if (!w.broken) chipAt(k, 'wall', `Duvar ${w.hits}/${w.need} mermi`);
    chipAt(E.MAP.start, 'start', 'Başlangıç');
  }
  $('#chips').innerHTML = chips.join('');
  // pawns
  const groups = {};
  const ids = s.order || Object.keys(s.players);
  for (const id of ids) (groups[s.players[id].pos] ||= []).push(id);
  const seen = new Set();
  for (const [k, list] of Object.entries(groups)) {
    const [r, c] = parse(k);
    const L = slotLayout(list.length);
    list.forEach((id, i) => {
      const p = s.players[id];
      seen.add(id);
      let el = view.pawns[id];
      if (!el) {
        el = document.createElement('div');
        el.className = 'pawn';
        el.dataset.id = id;
        el.innerHTML = pawnInner() + '<span class="ammo-badge"></span>';
        $('#pawns').appendChild(el);
        view.pawns[id] = el;
      }
      const [fx, fy] = L.pos[i % L.pos.length];
      const size = E.MAP.tile * L.size;
      el.style.setProperty('--c', p.color);
      el.style.width = pct(size) + '%';
      el.style.height = pct(size) + '%';
      el.style.left = pct(E.MAP.margin + c * E.MAP.tile + fx * E.MAP.tile - size / 2) + '%';
      el.style.top = pct(E.MAP.margin + r * E.MAP.tile + fy * E.MAP.tile - size / 2) + '%';
      el.classList.toggle('zombie', p.role === 'zombie');
      el.classList.toggle('active', s.phase === 'playing' && E.activeId(s) === id);
      el.classList.toggle('target', targets.has(id));
      el.title = `${p.name}${p.role === 'zombie' ? ' (zombi)' : ''}${targets.has(id) ? ' — ateş etmek için tıkla' : ''}`;
      const badge = el.querySelector('.ammo-badge');
      badge.textContent = p.role === 'human' && p.ammo ? p.ammo : '';
      badge.style.display = p.role === 'human' && p.ammo ? '' : 'none';
    });
  }
  for (const [id, el] of Object.entries(view.pawns)) if (!seen.has(id)) { el.remove(); delete view.pawns[id]; }
}

// ---------- Side panels ----------
function dieHTML(sides, v) {
  if (sides === 6) {
    const map = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    const on = new Set(map[v] || []);
    return `<div class="die pips">${Array.from({ length: 9 }, (_, i) => (on.has(i) ? '<i></i>' : '<span></span>')).join('')}</div>`;
  }
  return `<div class="die d10">${v}</div>`;
}

function animateDice(dice) {
  const box = $('#dice');
  let t = 0;
  const iv = setInterval(() => {
    box.innerHTML = dice.values.map(() => dieHTML(dice.sides, 1 + Math.floor(Math.random() * dice.sides))).join('');
    box.querySelectorAll('.die').forEach((d) => d.classList.add('rolling'));
    if ((t += 70) >= 650) { clearInterval(iv); box.innerHTML = dice.values.map((v) => dieHTML(dice.sides, v)).join(''); }
  }, 70);
}

export function renderSide(s, ctx) {
  const me = s.players[ctx.myId];
  const act = s.players[E.activeId(s)];
  const myTurn = act && act.id === ctx.myId && s.phase === 'playing';
  $('#round-pill').textContent = `Tur ${s.round}${!s.zombiesSelected ? ` · zombiler ${E.ZOMBIE_SELECT_ROUND}. tur sonunda` : ''}`;
  $('#turn-banner').innerHTML = s.phase === 'playing'
    ? `<span class="dot" style="background:${act.color}"></span>${myTurn ? 'Senin sıran!' : `Sıra: ${esc(act.name)}`} <span class="muted small">(${act.role === 'zombie' ? 'zombi' : 'insan'})</span>`
    : 'Oyun bitti';
  $('#room-tag').textContent = ctx.roomLabel;

  // players
  $('#player-list').innerHTML = s.order.map((id) => {
    const p = s.players[id];
    const role = p.role === 'zombie' ? '<span class="role-z">Zombi</span>' : '<span class="role-h">İnsan</span>';
    return `<li class="pcard ${id === act?.id && s.phase === 'playing' ? 'active' : ''} ${p.connected ? '' : 'off'}" style="--c:${p.color}">
      <div class="mini pawn ${p.role === 'zombie' ? 'zombie' : ''}" style="--c:${p.color}">${pawnInner()}</div>
      <div><div class="pname">${esc(p.name)}${id === ctx.myId ? ' <span class="muted">(sen)</span>' : ''}${p.isBot ? ' 🤖' : ''}</div>
      <div class="sub">${p.dead ? '<span class="role-z">Öldü</span>' : role}${p.connected ? '' : ' · bağlantı yok'}</div></div>
      <div class="stats">${p.role === 'human' ? `🔫 ${p.ammo}/10` : '🎲 d10'}</div></li>`;
  }).join('');

  // dice
  if (s.dice && s.dice.rollId !== view.lastRollId) { view.lastRollId = s.dice.rollId; animateDice(s.dice); }
  if (!s.dice && view.lastRollId !== null) { view.lastRollId = null; $('#dice').innerHTML = ''; }
  if (!s.dice) $('#dice').innerHTML = `<span class="muted small">${act && act.role === 'zombie' ? 'Zombi d10 atar' : 'İnsan d6 atar'}</span>`;

  const rollBtn = $('#btn-roll');
  rollBtn.disabled = !(myTurn && s.turnPhase === 'roll');
  rollBtn.classList.toggle('pulse', !rollBtn.disabled);
  const isHuman = me && me.role === 'human';
  $('#btn-ammo').disabled = !(myTurn && isHuman && s.turnPhase === 'act' && s.points > 0 && me.ammo < E.MAX_AMMO && !s.moving);
  $('#btn-ammo').style.display = isHuman ? '' : 'none';
  $('#btn-end').disabled = !(myTurn && !s.moving);
  $('#infect-toggle').classList.toggle('hidden', !(me && me.role === 'zombie'));
  $('#chk-infect').checked = !!(me && me.infect);

  const steps = ['Zar at', 'Hareket / Mermi', 'Turu bitir'];
  const cur = s.turnPhase === 'roll' ? 0 : s.points > 0 ? 1 : 2;
  $('#phase-line').innerHTML = `${myTurn ? 'Senin turun' : `${esc(act?.name || '')} oynuyor`}<div class="phase-steps">${steps.map((t, i) => `<span class="${i === cur ? 'on' : ''}">${t}</span>`).join('')}</div>`;
  $('#points').innerHTML = s.turnPhase === 'act' ? `Kalan hak: <b>${s.points}</b>${s.moving ? ' <span class="muted small">hareket ediyor…</span>' : ''}` : '';
  let hint = '';
  if (myTurn && s.turnPhase === 'roll') hint = 'Zar atarak turuna başla.';
  else if (myTurn && s.turnPhase === 'act') hint = isHuman
    ? 'Yeşil karelere tıklayarak ilerle (her kare 1 hak) veya hakkını mermiye çevir. Hedefteki zombi/duvara tıklayıp ateş edebilirsin.'
    : 'İnsanları kovala! Yeşil karelere tıklayarak ilerle.';
  else if (isHuman && me.ammo > 0) hint = 'Sıra sende olmasa da kırmızı halkalı zombilere ateş edebilirsin.';
  $('#action-hint').textContent = hint;

  // timer
  const timer = $('#timer');
  if (s.deadline && s.phase === 'playing') {
    timer.classList.remove('off');
    const left = Math.max(0, s.deadline - (Date.now() + ctx.hostOffset));
    $('#timer-fill').style.width = `${(left / (s.settings.turnSeconds * 1000)) * 100}%`;
  } else timer.classList.add('off');

  // log (append only)
  const logEl = $('#log');
  for (const entry of s.log) {
    if (entry.id <= view.lastLogId) continue;
    const li = document.createElement('li');
    li.className = entry.kind;
    li.textContent = entry.text;
    logEl.appendChild(li);
    view.lastLogId = entry.id;
  }
  if (s.log.length && s.log[s.log.length - 1].id < view.lastLogId) { view.lastLogId = 0; logEl.innerHTML = ''; }
  logEl.scrollTop = logEl.scrollHeight;
}

// Returns a new event (once) so the controller can show it
export function takeEvent(s) {
  if (s.event && s.event.id !== view.lastEventId) { view.lastEventId = s.event.id; return s.event; }
  return null;
}
export function resetView() { view.lastEventId = 0; view.lastRollId = null; view.lastLogId = 0; }

// ---------- Lobby ----------
export function renderLobby(s, ctx) {
  const me = s.players[ctx.myId];
  const list = Object.values(s.players).sort((a, b) => a.joinOrder - b.joinOrder);
  $('#lobby-mode').textContent = ctx.mode === 'solo' ? 'Tek oyunculu mod' : 'Oda kodu';
  $('#lobby-code').textContent = ctx.mode === 'solo' ? 'SOLO' : ctx.code;
  $('#btn-copy-link').classList.toggle('hidden', ctx.mode === 'solo');
  $('#lobby-count').textContent = `(${list.length}/8)`;
  $('#lobby-list').innerHTML = list.map((p) => `<li class="player-row">
      <span class="dot" style="background:${p.color}"></span>
      <span class="name">${esc(p.name)}${p.id === ctx.myId ? ' <span class="muted">(sen)</span>' : ''}</span>
      ${p.isHost ? '<span class="tag">Oda sahibi</span>' : ''}${p.isBot ? '<span class="tag">Bot</span>' : ''}
      <span class="tag ${p.ready ? 'ready' : 'wait'}">${p.ready ? 'Hazır' : 'Bekliyor'}</span>
      ${me.isHost && p.isBot ? `<button class="icon-btn" data-remove-bot="${p.id}" title="Botu çıkar">✕</button>` : ''}
    </li>`).join('');
  const used = new Map(list.map((p) => [p.color, p.id]));
  $('#color-picker').innerHTML = E.COLORS.map((c) => {
    const owner = used.get(c);
    return `<button class="swatch ${owner === ctx.myId ? 'mine' : ''}" style="background:${c}" data-color="${c}" ${owner && owner !== ctx.myId ? 'disabled' : ''} title="${owner && owner !== ctx.myId ? 'Alınmış' : 'Seç'}"></button>`;
  }).join('');
  const prev = $('#preview-pawn');
  if (!prev.firstChild) prev.innerHTML = pawnInner();
  prev.style.setProperty('--c', me.color);
  $('#host-tools').classList.toggle('hidden', !me.isHost);
  $('#sel-timer').value = String(s.settings.turnSeconds);
  const mapId = s.settings.mapId || 'map1';
  $('#map-picker').innerHTML = Object.values(MAPS).map((m) => `<button class="map-option ${m.id === mapId ? 'on' : ''}" data-map="${m.id}" ${me.isHost ? '' : 'disabled'}>
      <img src="${m.image}" alt="">
      <span>${esc(m.name)}</span></button>`).join('');
  $('#map-hint').textContent = me.isHost ? 'Haritayı sen seçersin.' : 'Haritayı oda sahibi seçer.';
  $('#lobby-map-img').src = E.MAP.image;
  $('#btn-ready').classList.toggle('hidden', me.isHost);
  $('#btn-ready').textContent = me.ready ? 'Hazır değilim' : 'Hazırım';
  $('#btn-start').classList.toggle('hidden', !me.isHost);
  const allReady = list.every((p) => p.ready);
  $('#btn-start').disabled = !(list.length >= 2 && allReady);
  $('#lobby-hint').textContent = me.isHost
    ? (list.length < 2 ? 'Başlamak için en az 2 oyuncu gerekli. Bot ekleyebilirsin.' : allReady ? 'Herkes hazır!' : 'Oyuncuların hazır olması bekleniyor.')
    : 'Oda sahibinin oyunu başlatması bekleniyor.';
}

// ---------- Modal & toast ----------
export function showModal(html, buttons = [{ label: 'Tamam', primary: true }]) {
  const card = $('#modal-card');
  card.innerHTML = html + `<div class="actions">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>`;
  $('#modal').classList.remove('hidden');
  card.querySelectorAll('[data-i]').forEach((btn) => btn.onclick = () => {
    $('#modal').classList.add('hidden');
    buttons[+btn.dataset.i].onClick?.();
  });
}
export function toast(text, kind = 'err') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

export const rulesHTML = () => RULES_HTML.replace('</div>', `<h3>${esc(E.MAP.name)}</h3><ul>${E.MAP.notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`);
const RULES_HTML = `<div class="rules"><h2>Kurallar (özet)</h2>
<h3>Amaç</h3><p>İnsanlar yol boyunca ilerleyip tahliye noktasına ulaşmaya, zombiler ise insanları yakalayıp enfekte etmeye çalışır. Son savunma süresi dolduğunda en az bir insan hayattaysa insanlar, herkes enfekte olursa zombiler kazanır.</p>
<h3>Tur akışı</h3><p>Herkes Başlangıç karosundan insan olarak başlar. İlk 3 tur zombi yoktur. 3. turun sonunda herkes zar atar; en düşük zarı atan(lar) zombi olur (3–4 kişide 1, 5–7 kişide 2, 8 kişide 3) ve Başlangıç karosuna döner.</p>
<h3>Hareket ve mermi</h3><p>İnsanlar d6, zombiler d10 atar. İnsan zarını hareket ve mermi almak arasında paylaştırabilir (en fazla 10 mermi). Arta kalan haklar sonraki tura geçmez.</p>
<h3>Ateş etme</h3><p>Her mermi zombiyi 1 karo geri iter. Zombiyle tam yatay/dikey hizada olmalısın; binalar ve sağlam duvarlar görüşü engeller. Sıra sende olmasa da ateş edebilirsin. Zombinin hareketi sırasında ateş edersen hareketi 1 azalır.</p>
<h3>Enfeksiyon</h3><p>Zombi bir insanın karosuna girdiğinde veya üzerinden geçtiğinde onu enfekte eder (istersen kapatabilirsin). Enfekte olan oyuncunun piyonu ters döner ve zombi olarak sıranın sonuna eklenir.</p>
<h3>Karolar</h3><ul><li><b>Savunma:</b> Bir insan bastığında başlar; yazan tur sayısı dolana kadar bu karodan ileri geçilemez.</li>
<li><b>Kırılabilir duvar:</b> Yıkmak için toplam oyuncu sayısı × yazan katsayı kadar mermi gerekir.</li>
<li><b>Son insan:</b> Hayatta tek insan kalırsa 2 zar atar.</li></ul></div>`;
