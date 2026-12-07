// Map 2 data. Grid matches the board art (15x15 tiles, 188px tiles, 117.5px margin on a 3055px image).
// Legend: w=open ground, p=path, b=road, g=building/block (blocks line of sight),
//         D=defence tile, S=start tile, W=breakable wall
export const MAP2 = {
  id: 'map2',
  name: 'Harita 2 — Şehir',
  image: 'assets/map2.jpg',
  size: 3055,
  margin: 117.5,
  tile: 188,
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
  // A plain path tile; its art is reused to paint over a destroyed wall
  cleanTile: '1,4',
};

export const key = (r, c) => r + ',' + c;
export const parse = (k) => k.split(',').map(Number);

// Precompute path order (distance from start along the path). Map 2's path is a single line,
// so this index tells which tiles lie "beyond" a defence tile.
export function buildPathIndex(map) {
  const idx = {};
  const walk = (k) => {
    const [r, c] = parse(k);
    return r >= 0 && c >= 0 && r < map.n && c < map.n && 'pDSW'.includes(map.grid[r][c]);
  };
  const q = [map.start];
  idx[map.start] = 0;
  while (q.length) {
    const k = q.shift();
    const [r, c] = parse(k);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nk = key(r + dr, c + dc);
      if (idx[nk] === undefined && walk(nk)) { idx[nk] = idx[k] + 1; q.push(nk); }
    }
  }
  return idx;
}
