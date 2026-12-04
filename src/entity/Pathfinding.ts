import { isCellWalkable, type GridCoord } from '../world/ProceduralGenerator';

export function findGridPath(
  grid: Uint8Array,
  size: number,
  start: GridCoord,
  goal: GridCoord
): GridCoord[] {
  if (start.gx === goal.gx && start.gz === goal.gz) return [goal];
  if (!isCellWalkable(grid, size, goal.gx, goal.gz)) return [];

  const total = size * size;
  const gScore = new Int32Array(total).fill(0x3fffffff);
  const fScore = new Int32Array(total).fill(0x3fffffff);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = start.gz * size + start.gx;
  const goalIdx = goal.gz * size + goal.gx;

  const heuristic = (gx: number, gz: number) => Math.abs(gx - goal.gx) + Math.abs(gz - goal.gz);

  gScore[startIdx] = 0;
  fScore[startIdx] = heuristic(start.gx, start.gz);

  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  while (open.length > 0) {
    // Small 40x40 grid: linear scan for lowest fScore avoids GC churn and is microseconds fast
    let bestPos = 0;
    let bestIdx = open[0];
    let bestF = fScore[bestIdx];
    for (let i = 1; i < open.length; i++) {
      const idx = open[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        bestIdx = idx;
        bestPos = i;
      }
    }

    if (bestIdx === goalIdx) {
      const path: GridCoord[] = [];
      let cur = goalIdx;
      while (cur !== -1 && cur !== startIdx) {
        path.push({ gx: cur % size, gz: (cur / size) | 0 });
        cur = cameFrom[cur];
      }
      path.reverse();
      return path;
    }

    open[bestPos] = open[open.length - 1];
    open.pop();
    inOpen[bestIdx] = 0;
    closed[bestIdx] = 1;

    const cx = bestIdx % size;
    const cz = (bestIdx / size) | 0;
    const curG = gScore[bestIdx] + 1;

    const neighbors = [
      { nx: cx + 1, nz: cz },
      { nx: cx - 1, nz: cz },
      { nx: cx, nz: cz + 1 },
      { nx: cx, nz: cz - 1 },
    ];

    for (const { nx, nz } of neighbors) {
      if (!isCellWalkable(grid, size, nx, nz)) continue;
      const nIdx = nz * size + nx;
      if (closed[nIdx]) continue;
      if (curG < gScore[nIdx]) {
        cameFrom[nIdx] = bestIdx;
        gScore[nIdx] = curG;
        fScore[nIdx] = curG + heuristic(nx, nz);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  return [];
}
