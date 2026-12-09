// Simple autonomous bots for solo playtesting. Runs on the host only.
import {
  GOAL_DIST, MAX_AMMO, activeId, humans, zombies, reach, pathTo, lineOfSight, pushTarget,
} from './engine.js?v=20261209c';

const pathDistance = (s, a, b) => {
  const { dist } = reach(s, a, 999);
  return dist[b] === undefined ? Infinity : dist[b];
};

// Next action for the active bot, or null when it should end its turn.
export function botDecide(s, id) {
  const p = s.players[id];
  if (s.turnPhase === 'roll') return { type: 'roll' };
  if (s.turnPhase !== 'act') return null;
  return p.role === 'human' ? humanDecide(s, p) : zombieDecide(s, p);
}

function humanDecide(s, p) {
  const zs = zombies(s);
  // 1) Breakable wall in sight: shoot it (keep 2 bullets in reserve once zombies exist)
  const reserve = zs.length ? 2 : 0;
  for (const [wk, w] of Object.entries(s.walls)) {
    if (!w.broken && p.ammo > reserve && lineOfSight(s, p.pos, wk)) return { type: 'shoot', target: { kind: 'wall', key: wk } };
  }
  // 2) A zombie close behind and in sight: push it back (keep one bullet for its turn)
  const nearest = zs.reduce((m, zid) => Math.min(m, pathDistance(s, p.pos, s.players[zid].pos)), Infinity);
  for (const zid of zs) {
    const z = s.players[zid];
    if (p.ammo > 1 && pushTarget(s, p.pos, z.pos) && pathDistance(s, p.pos, z.pos) <= 6) return { type: 'shoot', target: { kind: 'zombie', id: zid } };
  }
  if (s.points <= 0) return null;
  // 3) Stock up when a zombie is within striking range (d10), otherwise keep a small reserve
  const wanted = nearest <= 12 ? 5 : zs.length ? 2 : 0;
  if (p.ammo < wanted) return { type: 'ammo' };
  // 4) Advance as close to the evacuation tile as possible
  const { dist } = reach(s, p.pos, s.points);
  let best = p.pos;
  for (const k of Object.keys(dist)) if (GOAL_DIST[k] < GOAL_DIST[best]) best = k;
  if (best !== p.pos) return { type: 'move', to: best };
  // 5) Blocked (defence hold or wall ahead): turn the remaining points into bullets
  if (p.ammo < MAX_AMMO) return { type: 'ammo' };
  return null;
}

function zombieDecide(s, p) {
  if (s.points <= 0) return null;
  // Chase the nearest human by path distance
  const { dist, prev } = reach(s, p.pos, 999);
  let target = null;
  for (const hid of humans(s)) {
    const hp = s.players[hid].pos;
    if (hp === p.pos) continue;
    if (dist[hp] !== undefined && (!target || dist[hp] < dist[target])) target = hp;
  }
  if (!target) return null;
  const path = pathTo(prev, p.pos, target);
  const to = path[Math.min(s.points, path.length) - 1];
  return to && to !== p.pos ? { type: 'move', to } : null;
}

// While a zombie is moving, bot humans may interrupt with a shot (rulebook allows shooting any time)
export function botReactions(s, movingZombieId) {
  const z = s.players[movingZombieId];
  const out = [];
  for (const hid of humans(s)) {
    const h = s.players[hid];
    if (!h.isBot || h.ammo <= 0 || hid === activeId(s)) continue;
    if (lineOfSight(s, h.pos, z.pos) && pathDistance(s, h.pos, z.pos) <= 4 && Math.random() < 0.85) {
      out.push({ pid: hid, action: { type: 'shoot', target: { kind: 'zombie', id: movingZombieId } } });
      break; // one reaction per step keeps it readable
    }
  }
  return out;
}
