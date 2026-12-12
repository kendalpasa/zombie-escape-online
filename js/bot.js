// Autonomous bots for solo play and empty seats. Runs on the host only.
// Humans plan each turn like a careful player: weigh progress toward the evacuation tile against the
// risk of being caught (zombies roll a d10), keep a few bullets for reaction shots, break walls in the
// way, and shoot a moving zombie that is about to reach a human. Zombies chase the humans they can
// catch this turn, preferring paths that run over several humans.
import {
  GOAL_DIST, MAX_AMMO, activeId, humans, zombies, reach, pathTo, lineOfSight, pushTarget,
} from './engine.js?v=20261212a';

const FAR = 99;
const distMap = (s, from) => reach(s, from, FAR).dist;

// Chance that a zombie this many steps away reaches the tile with one d10 roll
const catchChance = (d) => (d <= 0 ? 1 : Math.max(0, (11 - d) / 10));

// Next action for the active bot, or null when it should end its turn.
export function botDecide(s, id) {
  const p = s.players[id];
  if (s.turnPhase === 'roll') return { type: 'roll' };
  if (s.turnPhase !== 'act') return null;
  return p.role === 'human' ? humanDecide(s, p) : zombieDecide(s, p);
}

// ---------- Humans ----------
function zombieDistances(s) {
  return zombies(s).map((zid) => ({ id: zid, pos: s.players[zid].pos, dist: distMap(s, s.players[zid].pos) }));
}

// Bullets still needed for unbroken walls that stand between this human and the goal
function wallNeed(s, p) {
  let need = 0;
  for (const [wk, w] of Object.entries(s.walls)) {
    if (w.broken) continue;
    if ((GOAL_DIST[wk] ?? FAR) < (GOAL_DIST[p.pos] ?? FAR)) need = Math.max(need, w.need - w.hits);
  }
  return need;
}

// How risky it is to stand on tile k holding b bullets. Each bullet kept can be fired at a moving
// zombie (push back 1 and cost it 1 step), so it is worth about 2 tiles of distance when in sight.
function riskAt(zs, k, bullets) {
  let risk = 0;
  for (const z of zs) {
    const d = z.dist[k];
    if (d === undefined) continue;
    risk += catchChance(d + 1.2 * Math.min(bullets, 4));
  }
  return risk;
}

function ammoWorth(s, p, bullets) {
  const zs = s.zombiesSelected;
  const soon = !zs && s.round >= 3; // zombies appear at the end of round 3
  const wall = wallNeed(s, p);
  let v = 0;
  for (let i = 1; i <= bullets; i++) {
    if (zs) v += i <= 3 ? 0.9 : i <= 6 ? 0.35 : 0.1;
    else if (soon) v += i <= 2 ? 0.6 : 0.05;
    if (i <= wall) v += 0.5;
  }
  return v;
}

// Choose how many points go to bullets and where to walk with the rest
function planTurn(s, p, zs) {
  const P = s.points;
  const maxBuy = Math.min(P, MAX_AMMO - p.ammo);
  const { dist } = reach(s, p.pos, P);
  const goal = (k) => GOAL_DIST[k] ?? FAR;
  let best = null;
  for (let buy = 0; buy <= maxBuy; buy++) {
    const steps = P - buy;
    // the most advanced tile reachable with the remaining steps (ties: the safer one)
    let dest = p.pos;
    let destScore = -Infinity;
    for (const [k, d] of Object.entries(dist)) {
      if (d > steps) continue;
      const sc = -goal(k) * 1.0 - 9 * riskAt(zs, k, p.ammo + buy);
      if (sc > destScore || (sc === destScore && d < dist[dest])) { destScore = sc; dest = k; }
    }
    const score = destScore + ammoWorth(s, p, p.ammo + buy);
    if (!best || score > best.score + 1e-9) best = { score, buy, dest };
  }
  return best;
}

function humanDecide(s, p) {
  const zs = zombieDistances(s);
  const threatened = (k) => zs.some((z) => (z.dist[k] ?? FAR) <= 10);

  // 1) Break a wall in sight, keeping a couple of bullets for zombies when they are close
  const keep = zs.length && threatened(p.pos) ? 2 : 0;
  for (const [wk, w] of Object.entries(s.walls)) {
    if (!w.broken && p.ammo > keep && lineOfSight(s, p.pos, wk)) return { type: 'shoot', target: { kind: 'wall', key: wk } };
  }

  // 2) Push back a zombie that is close to a human, keeping the last bullet for a reaction shot
  if (p.ammo >= 2) {
    for (const z of zs) {
      const danger = humans(s).some((hid) => (z.dist[s.players[hid].pos] ?? FAR) <= 6);
      if (danger && pushTarget(s, p.pos, z.pos)) return { type: 'shoot', target: { kind: 'zombie', id: z.id } };
    }
  }

  if (s.points <= 0) return null;

  // 3) Plan the turn: walk forward, convert the rest into bullets when that is safer
  const plan = planTurn(s, p, zs);
  if (plan.buy > 0 && p.ammo < MAX_AMMO) return { type: 'ammo' };
  if (plan.dest !== p.pos) return { type: 'move', to: plan.dest };
  // 4) Nothing better to do with leftover points (blocked by a defence or a wall): take bullets
  if (p.ammo < MAX_AMMO) return { type: 'ammo' };
  return null;
}

// ---------- Zombies ----------
function zombieDecide(s, p) {
  if (s.points <= 0) return null;
  const { dist, prev } = reach(s, p.pos, FAR);
  const humanTiles = new Map();
  for (const hid of humans(s)) {
    const k = s.players[hid].pos;
    if (k !== p.pos && dist[k] !== undefined) humanTiles.set(k, (humanTiles.get(k) || 0) + 1);
  }
  if (!humanTiles.size) {
    // Nobody reachable: advance along the path toward the evacuation tile to cut the humans off
    let best = p.pos;
    for (const [k, d] of Object.entries(dist)) if (d <= s.points && (GOAL_DIST[k] ?? FAR) < (GOAL_DIST[best] ?? FAR)) best = k;
    return best !== p.pos ? { type: 'move', to: best } : null;
  }
  // Catch this turn if possible: the path that runs over the most humans, then the shortest one
  let pick = null;
  for (const [k] of humanTiles) {
    if (dist[k] > s.points) continue;
    const path = pathTo(prev, p.pos, k);
    const caught = path.reduce((n, t) => n + (humanTiles.get(t) || 0), 0);
    if (!pick || caught > pick.caught || (caught === pick.caught && dist[k] < dist[pick.k])) pick = { k, caught };
  }
  if (pick) return { type: 'move', to: pick.k };
  // Otherwise close in on the nearest human as far as the roll allows
  let target = null;
  for (const [k] of humanTiles) if (!target || dist[k] < dist[target]) target = k;
  const path = pathTo(prev, p.pos, target);
  const to = path[Math.min(s.points, path.length) - 1];
  return to && to !== p.pos ? { type: 'move', to } : null;
}

// While a zombie moves, bot humans with a clear shot fire whenever it could still reach a human
// with the steps it has left (each hit pushes it back and costs it a step).
export function botReactions(s, movingZombieId) {
  const z = s.players[movingZombieId];
  if (!z || z.role !== 'zombie' || s.points <= 0) return [];
  const dz = reach(s, z.pos, s.points).dist;
  const inDanger = humans(s).some((hid) => dz[s.players[hid].pos] !== undefined && s.players[hid].pos !== z.pos);
  if (!inDanger) return [];
  for (const hid of humans(s)) {
    const h = s.players[hid];
    if (!h.isBot || h.ammo <= 0 || hid === activeId(s)) continue;
    if (lineOfSight(s, h.pos, z.pos)) return [{ pid: hid, action: { type: 'shoot', target: { kind: 'zombie', id: movingZombieId } } }];
  }
  return [];
}
