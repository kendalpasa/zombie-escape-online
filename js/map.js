// Map data. Each board image is an exact n x n grid of square tiles (margin 0).
// Legend: w=open ground, p=path, b=road, g=building/block (blocks line of sight),
//         D=defence tile, S=start tile, W=breakable wall, G=gate tile (plain walkable path)
export const PATH_CHARS = 'pDSWG';

export const MAP1 = {
  id: 'map1',
  name: 'Harita 1 — Nehir Kalesi',
  image: 'assets/map1.jpg?v=20261209b',
  size: 2160,
  // Measured from the art: tiles are 60.29px apart and the grid starts slightly above/left of the image edge
  tile: 60.29,
  ox: -1.25,
  oy: -4.2,
  n: 36,
  grid: [
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwppppppppppppDppppppwwwwwwwwww',
    'wwwwwwwWwwwwwwwwwwwwpwwwwpwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwpwwwwpwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwppppppppppppGDww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwDwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwpppppppppwwwwwwwwwwwwwwwwwwww',
    'wwpppppppppppDppwwwwwwwwwwwwwwwwSwww',
    'wwpwwwwwwwwwwwwwwwwwwwwwwwwwwwwwpwww',
    'wwpwwwwwwwwwwwwwwwwwwwwwwwwwwwwwpwww',
    'wwpwwwppppppwwwwwwwwwwwDpppppppppwww',
    'wwpwwwpwwwwDwwwwwpppwwwpwwwwwwwwwwww',
    'wwpppppwwwwpppppppwpppppwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',
  ],
  start: '26,32',
  // Path tiles that touch on the grid but are not connected on the board (two lanes side by side)
  cuts: [7, 8, 9, 10, 11, 12, 13, 14].map((c) => ['25,' + c, '26,' + c]),
  defences: {
    '29,23': { rounds: 3 },
    '30,11': { rounds: 2 },
    '26,13': { rounds: 3 },
    '14,7': { rounds: 4 },
    '4,19': { rounds: 4 },
    '7,33': { rounds: 3, final: true },
  },
  walls: {
    '5,7': { mult: 3 },
  },
  // Evacuation gate: when the final defence ends the door closes; only players on the final tile are inside
  finalRule: 'gate',
  gate: '7,32',
  cleanTile: '6,7',
  notes: [
    'Kale kapısı (kırılabilir duvar) oyuncu sayısı × 3 mermiyle yıkılır.',
    'Tahliye kapısı: bir insan son D karosuna basınca 3 tur savunma başlar. Kapı kapanınca dışarıda kalanlar ölür; içeri zombi girdiyse zombiler, girmediyse içerideki insanlar kazanır.',
  ],
};

export const MAP2 = {
  id: 'map2',
  name: 'Harita 2 — Şehir',
  image: 'assets/map2.jpg?v=20261209b',
  size: 1800,
  tile: 120,
  ox: 0,
  oy: 0,
  n: 15,
  grid: [
    'wwwwwwbwbwwwwww',
    'wwDpppppppwSppw',
    'wgpgwwbbbpgggpw',
    'wgpgwwbwbpgggpw',
    'wgpgwwbwbpgggpw',
    'wppgwwbwbpgggpw',
    'wpwwwwbbbppwwpw',
    'wpwwwwbbbwpwwpw',
    'wpppWwbwbWpwwpw',
    'wgggpwbwbpgggpw',
    'wgggpwbwbpgggpw',
    'wgggpwbbbpgggpw',
    'wgggpwbwbpgggDw',
    'wDpppwbwbpppppw',
    'wwwwwwbwbwwwwww',
  ],
  start: '1,11',
  cuts: [],
  // Defence tiles: rounds to hold. The final one ends the game.
  defences: {
    '12,13': { rounds: 2 },
    '1,2': { rounds: 3 },
    '13,1': { rounds: 3, final: true },
  },
  // Breakable walls: bullets needed = player count x mult
  walls: {
    '8,9': { mult: 3 },
    '8,4': { mult: 2 },
  },
  finalRule: 'survive',
  // A plain path tile; its art is reused to paint over a destroyed wall
  cleanTile: '1,4',
  notes: [
    'Kırılabilir duvarlar: sol oyuncu sayısı × 2, sağ oyuncu sayısı × 3 mermi.',
    'Tahliye noktası: bir insan bastığında 3 tur savunma başlar; süre dolduğunda en az bir insan hayattaysa insanlar kazanır.',
  ],
};

export const MAPS = { map1: MAP1, map2: MAP2 };
export const DEFAULT_MAP = 'map1';

export const key = (r, c) => r + ',' + c;
export const parse = (k) => k.split(',').map(Number);
export const cellChar = (map, k) => { const [r, c] = parse(k); return (map.grid[r] || '')[c] || 'x'; };
export const isPathTile = (map, k) => PATH_CHARS.includes(cellChar(map, k));

// Static adjacency of path tiles (grid neighbours minus the map's cuts)
export function buildLinks(map) {
  const cut = new Set(map.cuts.flatMap(([a, b]) => [a + '|' + b, b + '|' + a]));
  const links = {};
  for (let r = 0; r < map.n; r++) for (let c = 0; c < map.n; c++) {
    const k = key(r, c);
    if (!isPathTile(map, k)) continue;
    links[k] = [];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nk = key(r + dr, c + dc);
      if (isPathTile(map, nk) && !cut.has(k + '|' + nk)) links[k].push(nk);
    }
  }
  return links;
}

const bfs = (links, from, skip) => {
  const dist = { [from]: 0 };
  const q = [from];
  while (q.length) {
    const k = q.shift();
    for (const nk of links[k]) if (dist[nk] === undefined && nk !== skip) { dist[nk] = dist[k] + 1; q.push(nk); }
  }
  return dist;
};

// For every defence tile: the set of tiles that can only be reached from the start through it.
// Those tiles stay locked until that defence is completed.
export function buildBeyond(map, links) {
  const out = {};
  for (const dk of Object.keys(map.defences)) {
    const near = bfs(links, map.start, dk);
    out[dk] = {};
    for (const k of Object.keys(links)) if (k !== dk && near[k] === undefined) out[dk][k] = true;
  }
  return out;
}

// Distance of every path tile to the final evacuation tile (bots use it to head the right way)
export function buildGoalDist(map, links) {
  const fin = Object.keys(map.defences).find((k) => map.defences[k].final);
  return bfs(links, fin);
}
