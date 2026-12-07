// PeerJS (WebRTC) networking. The host's browser is authoritative: clients send actions,
// the host validates them and broadcasts the full game state.
const PREFIX = 'zesc2-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

function newPeer(id) {
  if (!window.Peer) throw new Error('PeerJS yüklenemedi. İnternet bağlantını kontrol et.');
  return id ? new window.Peer(id, { debug: 1 }) : new window.Peer({ debug: 1 });
}

// Host: opens a room and relays messages. handlers: { onJoin(id, msg), onAction(id, a), onLeave(id) }
export function hostRoom(handlers, attempt = 0) {
  return new Promise((resolve, reject) => {
    const code = makeCode();
    let peer;
    try { peer = newPeer(PREFIX + code); } catch (e) { reject(e); return; }
    const conns = new Map();
    peer.on('open', () => resolve({
      code,
      myId: peer.id,
      send(id, msg) { const c = conns.get(id); if (c && c.open) c.send(msg); },
      broadcast(msg) { for (const c of conns.values()) if (c.open) c.send(msg); },
      kick(id, msg) { const c = conns.get(id); if (c) { c.send({ t: 'kick', msg }); setTimeout(() => c.close(), 300); } },
      close() { peer.destroy(); },
    }));
    peer.on('connection', (conn) => {
      conn.on('open', () => conns.set(conn.peer, conn));
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'hello') handlers.onJoin(conn.peer, msg);
        else if (msg.t === 'act') handlers.onAction(conn.peer, msg.a);
      });
      conn.on('close', () => { conns.delete(conn.peer); handlers.onLeave(conn.peer); });
      conn.on('error', () => { conns.delete(conn.peer); handlers.onLeave(conn.peer); });
    });
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && attempt < 4) { peer.destroy(); hostRoom(handlers, attempt + 1).then(resolve, reject); }
      else if (err.type !== 'peer-unavailable') { handlers.onError?.(err); reject(err); }
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (_) { /* ignore */ } });
  });
}

// Client: joins a room. handlers: { onMessage(msg), onClose() }
export function joinRoom(code, name, handlers) {
  return new Promise((resolve, reject) => {
    let peer;
    try { peer = newPeer(); } catch (e) { reject(e); return; }
    let settled = false;
    const fail = (msg) => { if (!settled) { settled = true; peer.destroy(); reject(new Error(msg)); } };
    const timeout = setTimeout(() => fail('Odaya bağlanılamadı (zaman aşımı). Kodu kontrol et.'), 15000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code.toUpperCase(), { reliable: true });
      conn.on('open', () => {
        clearTimeout(timeout);
        settled = true;
        conn.send({ t: 'hello', name });
        resolve({
          myId: peer.id,
          send(a) { if (conn.open) conn.send({ t: 'act', a }); },
          close() { peer.destroy(); },
        });
      });
      conn.on('data', (msg) => handlers.onMessage(msg));
      conn.on('close', () => handlers.onClose());
    });
    peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') fail('Bu kodla açık bir oda bulunamadı.');
      else fail('Bağlantı hatası: ' + err.type);
    });
  });
}
