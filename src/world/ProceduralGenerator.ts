import { PROCEDURAL_LEVEL0_CONFIG } from '../settings/gameConfig';
import { ENTITY_CONFIG } from '../settings/entityConfig';

export const enum CellType {
  Wall = 0,
  Corridor = 1,
  Room = 2,
  Pillar = 3,
  RedRoom = 4,
}

export interface GridCoord {
  gx: number;
  gz: number;
}

export type PickupKind = 'power_cell' | 'battery' | 'almond_water';

export interface PickupPlacement {
  id: string;
  kind: PickupKind;
  gx: number;
  gz: number;
  x: number;
  z: number;
}

export interface DoorPlacement {
  id: string;
  gx: number;
  gz: number;
  x: number;
  z: number;
  axis: 'x' | 'z';
  locked: boolean;
  isRedWing: boolean;
}

export type ButtonEventKind = 'blackout' | 'red_alarm' | 'unlock_doors' | 'wanderer_surge';

export interface ButtonPlacement {
  id: string;
  gx: number;
  gz: number;
  wallDirX: number;
  wallDirZ: number;
  x: number;
  z: number;
  eventKind: ButtonEventKind;
}

export interface GeneratedLevel {
  seed: number;
  size: number;
  cellSize: number;
  grid: Uint8Array;
  start: GridCoord;
  exit: GridCoord;
  redRoomCenter: GridCoord;
  entitySpawn: GridCoord;
  pickups: PickupPlacement[];
  doors: DoorPlacement[];
  buttons: ButtonPlacement[];
  patrolWaypoints: GridCoord[];
  hash: string;
}

const GENERATOR_VERSION = 2;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(input: string | number): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return Math.abs(Math.floor(input)) || 104729;
  }
  const str = String(input).trim();
  if (/^\d+$/.test(str)) {
    return Math.abs(parseInt(str, 10)) || 104729;
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 104729;
}

export function isCellWalkable(grid: Uint8Array, size: number, gx: number, gz: number): boolean {
  if (gx < 0 || gz < 0 || gx >= size || gz >= size) return false;
  const val = grid[gz * size + gx];
  return val === CellType.Corridor || val === CellType.Room || val === CellType.RedRoom;
}

export function gridToWorld(
  gx: number,
  gz: number,
  size: number,
  cellSize: number
): { x: number; z: number } {
  const half = (size * cellSize) / 2;
  return {
    x: (gx + 0.5) * cellSize - half,
    z: (gz + 0.5) * cellSize - half,
  };
}

export function worldToGrid(x: number, z: number, size: number, cellSize: number): GridCoord {
  const half = (size * cellSize) / 2;
  return {
    gx: Math.max(0, Math.min(size - 1, Math.floor((x + half) / cellSize))),
    gz: Math.max(0, Math.min(size - 1, Math.floor((z + half) / cellSize))),
  };
}

function computeDistanceMap(
  grid: Uint8Array,
  size: number,
  origin: GridCoord,
  blockedSet?: Set<number>
): Int16Array {
  const dist = new Int16Array(size * size).fill(-1);
  const queue: number[] = [];
  const startIdx = origin.gz * size + origin.gx;
  if (!isCellWalkable(grid, size, origin.gx, origin.gz)) return dist;
  dist[startIdx] = 0;
  queue.push(startIdx);
  let head = 0;
  const dirs = [1, -1, size, -size];
  while (head < queue.length) {
    const idx = queue[head++];
    const gx = idx % size;
    const nextDist = dist[idx] + 1;
    for (const d of dirs) {
      const nIdx = idx + d;
      if (d === 1 && gx + 1 >= size) continue;
      if (d === -1 && gx - 1 < 0) continue;
      if (nIdx < 0 || nIdx >= size * size) continue;
      if (dist[nIdx] !== -1) continue;
      if (blockedSet && blockedSet.has(nIdx)) continue;
      const val = grid[nIdx];
      if (val !== CellType.Corridor && val !== CellType.Room && val !== CellType.RedRoom) continue;
      dist[nIdx] = nextDist;
      queue.push(nIdx);
    }
  }
  return dist;
}

function hashLevel(
  seed: number,
  grid: Uint8Array,
  start: GridCoord,
  exit: GridCoord,
  entitySpawn: GridCoord,
  pickups: PickupPlacement[],
  doors: DoorPlacement[],
  buttons: ButtonPlacement[]
): string {
  let h = 2166136261 ^ GENERATOR_VERSION ^ seed;
  for (let i = 0; i < grid.length; i++) {
    h ^= grid[i];
    h = Math.imul(h, 16777619);
  }
  const coords = [start.gx, start.gz, exit.gx, exit.gz, entitySpawn.gx, entitySpawn.gz];
  for (const p of pickups) coords.push(p.gx, p.gz);
  for (const d of doors) coords.push(d.gx, d.gz);
  for (const b of buttons) coords.push(b.gx, b.gz);
  for (const c of coords) {
    h ^= c;
    h = Math.imul(h, 16777619);
  }
  return `v${GENERATOR_VERSION}-${seed}-${(h >>> 0).toString(16)}`;
}

export function generateLevel0(seedInput: string | number): GeneratedLevel {
  const seed = normalizeSeed(seedInput);
  const size = PROCEDURAL_LEVEL0_CONFIG.gridSize;
  const cellSize = PROCEDURAL_LEVEL0_CONFIG.cellSizeMeters;
  const rng = mulberry32(seed);
  const grid = new Uint8Array(size * size);

  // 1. Randomized maze corridors on odd coordinates
  const visited = new Uint8Array(size * size);
  const stack: GridCoord[] = [{ gx: 1, gz: 1 }];
  grid[1 * size + 1] = CellType.Corridor;
  visited[1 * size + 1] = 1;

  const stepDirs = [
    { dx: 2, dz: 0 },
    { dx: -2, dz: 0 },
    { dx: 0, dz: 2 },
    { dx: 0, dz: -2 },
  ];

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const candidates: { nx: number; nz: number; mx: number; mz: number }[] = [];
    for (const d of stepDirs) {
      const nx = cur.gx + d.dx;
      const nz = cur.gz + d.dz;
      if (nx > 0 && nz > 0 && nx < size - 1 && nz < size - 1 && !visited[nz * size + nx]) {
        candidates.push({ nx, nz, mx: cur.gx + d.dx / 2, mz: cur.gz + d.dz / 2 });
      }
    }
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const pick = candidates[Math.floor(rng() * candidates.length)];
    grid[pick.mz * size + pick.mx] = CellType.Corridor;
    grid[pick.nz * size + pick.nx] = CellType.Corridor;
    visited[pick.nz * size + pick.nx] = 1;
    stack.push({ gx: pick.nx, gz: pick.nz });
  }

  // 2. Carve varied rooms, wide backrooms halls & pillars
  const roomCount = 20;
  for (let r = 0; r < roomCount; r++) {
    const rw = rng() < 0.35 ? 5 : 3;
    const rh = rng() < 0.35 ? 5 : 3;
    const rx = 1 + Math.floor(rng() * Math.floor((size - rw - 2) / 2)) * 2;
    const rz = 1 + Math.floor(rng() * Math.floor((size - rh - 2) / 2)) * 2;
    for (let z = rz; z < rz + rh && z < size - 1; z++) {
      for (let x = rx; x < rx + rw && x < size - 1; x++) {
        grid[z * size + x] = CellType.Room;
      }
    }
    if (rw === 5 && rh === 5 && rng() < 0.72) {
      grid[(rz + 2) * size + (rx + 2)] = CellType.Pillar;
    }
  }

  // 2b. Carve the eerie Red Rooms wing (5x5 crimson anomaly sector)
  const redOriginX = Math.max(7, Math.min(size - 10, Math.floor(size * (0.38 + rng() * 0.25))));
  const redOriginZ = Math.max(7, Math.min(size - 10, Math.floor(size * (0.35 + rng() * 0.28))));
  for (let z = redOriginZ; z < redOriginZ + 5; z++) {
    for (let x = redOriginX; x < redOriginX + 5; x++) {
      grid[z * size + x] = CellType.RedRoom;
    }
  }
  // Punch red corridor connectors so Red Room naturally joins neighboring halls
  for (let i = -2; i <= 6; i++) {
    const cx = redOriginX + 2;
    const cz = redOriginZ + 2;
    if (redOriginX + i > 1 && redOriginX + i < size - 2) {
      if (grid[cz * size + (redOriginX + i)] === CellType.Wall) {
        grid[cz * size + (redOriginX + i)] = CellType.RedRoom;
      }
    }
    if (redOriginZ + i > 1 && redOriginZ + i < size - 2) {
      if (grid[(redOriginZ + i) * size + cx] === CellType.Wall) {
        grid[(redOriginZ + i) * size + cx] = CellType.RedRoom;
      }
    }
  }
  // Pillars inside Red Room center edges
  grid[(redOriginZ + 1) * size + (redOriginX + 1)] = CellType.Pillar;
  grid[(redOriginZ + 3) * size + (redOriginX + 3)] = CellType.Pillar;
  const redRoomCenter: GridCoord = { gx: redOriginX + 2, gz: redOriginZ + 2 };

  // 3. Carve loops (break ~15% of thin walls)
  for (let z = 2; z < size - 2; z++) {
    for (let x = 2; x < size - 2; x++) {
      const idx = z * size + x;
      if (grid[idx] !== CellType.Wall) continue;
      const horizOpen =
        isCellWalkable(grid, size, x - 1, z) &&
        isCellWalkable(grid, size, x + 1, z) &&
        !isCellWalkable(grid, size, x, z - 1) &&
        !isCellWalkable(grid, size, x, z + 1);
      const vertOpen =
        isCellWalkable(grid, size, x, z - 1) &&
        isCellWalkable(grid, size, x, z + 1) &&
        !isCellWalkable(grid, size, x - 1, z) &&
        !isCellWalkable(grid, size, x + 1, z);
      if ((horizOpen || vertOpen) && rng() < 0.15) {
        grid[idx] = CellType.Corridor;
      }
    }
  }

  // Starting 3x3 foyer
  for (let z = 1; z <= 3; z++) {
    for (let x = 1; x <= 3; x++) {
      grid[z * size + x] = CellType.Room;
    }
  }
  const start: GridCoord = { gx: 2, gz: 2 };

  // 4. Connectivity BFS
  const distFromStart = computeDistanceMap(grid, size, start);
  const reachable: GridCoord[] = [];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (distFromStart[z * size + x] >= 0) {
        reachable.push({ gx: x, gz: z });
      }
    }
  }

  if (reachable.length < 200) {
    for (let i = 1; i < size - 1; i++) {
      grid[2 * size + i] = CellType.Corridor;
      grid[i * size + (size - 3)] = CellType.Corridor;
    }
  }

  // 5. Place Exit + Slide Room far from start (carve a clean 3x3 extraction chamber at exit)
  let exit: GridCoord = { gx: size - 4, gz: size - 4 };
  let bestExitScore = -1;
  for (const c of reachable) {
    if (c.gx < 4 || c.gz < 4 || c.gx > size - 5 || c.gz > size - 5) continue;
    const worldDist = Math.hypot((c.gx - start.gx) * cellSize, (c.gz - start.gz) * cellSize);
    const steps = distFromStart[c.gz * size + c.gx];
    const score = worldDist + steps * 0.55;
    if (worldDist >= PROCEDURAL_LEVEL0_CONFIG.minStartExitDistanceMeters && score > bestExitScore) {
      bestExitScore = score;
      exit = c;
    }
  }
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const ex = exit.gx + dx;
      const ez = exit.gz + dz;
      if (ex > 0 && ez > 0 && ex < size - 1 && ez < size - 1) {
        if (grid[ez * size + ex] === CellType.Wall || grid[ez * size + ex] === CellType.Pillar) {
          grid[ez * size + ex] = CellType.Room;
        }
      }
    }
  }

  const pickups: PickupPlacement[] = [];
  const usedKeys = new Set<string>([`${start.gx},${start.gz}`, `${exit.gx},${exit.gz}`]);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      usedKeys.add(`${exit.gx + dx},${exit.gz + dz}`);
    }
  }

  const cellDistMeters = (a: GridCoord, b: GridCoord) =>
    Math.hypot((a.gx - b.gx) * cellSize, (a.gz - b.gz) * cellSize);

  const shuffled = [...reachable];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  // 6. Place 3 Power Cells (ensure at least 1 is inside or near RedRoom!)
  const powerCellTargets: GridCoord[] = [];
  const minCellSpacing = PROCEDURAL_LEVEL0_CONFIG.minPowerCellSpacingMeters;

  const redCandidate = shuffled.find(
    (c) =>
      grid[c.gz * size + c.gx] === CellType.RedRoom &&
      !usedKeys.has(`${c.gx},${c.gz}`) &&
      cellDistMeters(c, start) > 20
  );
  if (redCandidate) {
    usedKeys.add(`${redCandidate.gx},${redCandidate.gz}`);
    powerCellTargets.push(redCandidate);
    const w = gridToWorld(redCandidate.gx, redCandidate.gz, size, cellSize);
    pickups.push({
      id: 'cell-0',
      kind: 'power_cell',
      gx: redCandidate.gx,
      gz: redCandidate.gz,
      x: w.x,
      z: w.z,
    });
  }

  for (let idx = powerCellTargets.length; idx < PROCEDURAL_LEVEL0_CONFIG.powerCellsRequired; idx++) {
    let chosen: GridCoord | null = null;
    for (const candidate of shuffled) {
      const key = `${candidate.gx},${candidate.gz}`;
      if (usedKeys.has(key)) continue;
      if (cellDistMeters(candidate, start) < 28) continue;
      if (cellDistMeters(candidate, exit) < 20) continue;
      if (powerCellTargets.some((other) => cellDistMeters(candidate, other) < minCellSpacing)) continue;
      chosen = candidate;
      break;
    }
    if (!chosen) {
      chosen =
        shuffled.find((c) => !usedKeys.has(`${c.gx},${c.gz}`) && cellDistMeters(c, start) > 16) ??
        exit;
    }
    usedKeys.add(`${chosen.gx},${chosen.gz}`);
    powerCellTargets.push(chosen);
    const w = gridToWorld(chosen.gx, chosen.gz, size, cellSize);
    pickups.push({
      id: `cell-${idx}`,
      kind: 'power_cell',
      gx: chosen.gx,
      gz: chosen.gz,
      x: w.x,
      z: w.z,
    });
  }

  // 7. Place Battery & Almond Water pickups
  const addConsumables = (kind: 'battery' | 'almond_water', count: number, minFromStart: number) => {
    let placed = 0;
    for (const candidate of shuffled) {
      if (placed >= count) break;
      const key = `${candidate.gx},${candidate.gz}`;
      if (usedKeys.has(key)) continue;
      if (cellDistMeters(candidate, start) < minFromStart) continue;
      usedKeys.add(key);
      const w = gridToWorld(candidate.gx, candidate.gz, size, cellSize);
      pickups.push({
        id: `${kind}-${placed}`,
        kind,
        gx: candidate.gx,
        gz: candidate.gz,
        x: w.x,
        z: w.z,
      });
      placed++;
    }
  };
  addConsumables('battery', PROCEDURAL_LEVEL0_CONFIG.batteryPickupCount, 12);
  addConsumables('almond_water', PROCEDURAL_LEVEL0_CONFIG.almondWaterPickupCount, 16);

  // 8. Place Interactive Doors in corridor choke points
  const doors: DoorPlacement[] = [];
  for (const c of shuffled) {
    if (doors.length >= PROCEDURAL_LEVEL0_CONFIG.doorCount) break;
    const key = `${c.gx},${c.gz}`;
    if (usedKeys.has(key)) continue;
    if (cellDistMeters(c, start) < 10 || cellDistMeters(c, exit) < 12) continue;
    if (doors.some((d) => cellDistMeters(c, d) < 14)) continue;

    const wN = !isCellWalkable(grid, size, c.gx, c.gz - 1);
    const wS = !isCellWalkable(grid, size, c.gx, c.gz + 1);
    const wW = !isCellWalkable(grid, size, c.gx - 1, c.gz);
    const wE = !isCellWalkable(grid, size, c.gx + 1, c.gz);

    let axis: 'x' | 'z' | null = null;
    if (wW && wE && !wN && !wS) axis = 'x';
    else if (wN && wS && !wW && !wE) axis = 'z';
    if (!axis) continue;

    usedKeys.add(key);
    const w = gridToWorld(c.gx, c.gz, size, cellSize);
    doors.push({
      id: `door-${doors.length}`,
      gx: c.gx,
      gz: c.gz,
      x: w.x,
      z: w.z,
      axis,
      locked: false,
      isRedWing: grid[c.gz * size + c.gx] === CellType.RedRoom,
    });
  }

  // Mark up to 2 doors as locked ONLY if all power cells + exit remain reachable without passing through them
  const lockedCandidateSet = new Set<number>();
  let lockedAssigned = 0;
  for (const door of doors) {
    if (lockedAssigned >= 2) break;
    const idx = door.gz * size + door.gx;
    lockedCandidateSet.add(idx);
    const testDist = computeDistanceMap(grid, size, start, lockedCandidateSet);
    const allEssentialReachable =
      testDist[exit.gz * size + exit.gx] >= 0 &&
      powerCellTargets.every((pc) => testDist[pc.gz * size + pc.gx] >= 0);
    if (allEssentialReachable) {
      door.locked = true;
      lockedAssigned++;
    } else {
      lockedCandidateSet.delete(idx);
    }
  }

  // 9. Place Sudden-Event Wall Buttons adjacent to walls
  const buttons: ButtonPlacement[] = [];
  const eventCycle: ButtonEventKind[] = [
    'blackout',
    'red_alarm',
    'unlock_doors',
    'wanderer_surge',
    'blackout',
  ];
  const buttonCandidates = [...shuffled].sort(
    (a, b) => cellDistMeters(a, start) - cellDistMeters(b, start)
  );
  // Guarantee 1st button appears relatively early (~16-32m from start), remaining spread out
  for (const c of buttonCandidates) {
    if (buttons.length >= PROCEDURAL_LEVEL0_CONFIG.buttonCount) break;
    const key = `${c.gx},${c.gz}`;
    if (usedKeys.has(key)) continue;
    const minDistStart = buttons.length === 0 ? 14 : 26;
    if (cellDistMeters(c, start) < minDistStart) continue;
    if (buttons.some((b) => cellDistMeters(c, b) < 22)) continue;

    // Find an adjacent wall face to mount the button box onto
    const dirs = [
      { dx: 1, dz: 0 },
      { dx: -1, dz: 0 },
      { dx: 0, dz: 1 },
      { dx: 0, dz: -1 },
    ];
    let mountDir: { dx: number; dz: number } | null = null;
    for (const d of dirs) {
      const wx = c.gx + d.dx;
      const wz = c.gz + d.dz;
      if (wx >= 0 && wz >= 0 && wx < size && wz < size && grid[wz * size + wx] === CellType.Wall) {
        mountDir = d;
        break;
      }
    }
    if (!mountDir) continue;

    usedKeys.add(key);
    const w = gridToWorld(c.gx, c.gz, size, cellSize);
    buttons.push({
      id: `btn-${buttons.length}`,
      gx: c.gx,
      gz: c.gz,
      wallDirX: mountDir.dx,
      wallDirZ: mountDir.dz,
      x: w.x + mountDir.dx * (cellSize * 0.45),
      z: w.z + mountDir.dz * (cellSize * 0.45),
      eventKind: eventCycle[buttons.length % eventCycle.length],
    });
  }

  // 10. Entity spawn >= 40m from player start
  let entitySpawn: GridCoord = exit;
  for (const candidate of shuffled) {
    if (
      cellDistMeters(candidate, start) >= ENTITY_CONFIG.minSpawnDistanceFromPlayerMeters &&
      cellDistMeters(candidate, exit) >= 12
    ) {
      entitySpawn = candidate;
      break;
    }
  }

  // 11. Patrol waypoints across reachable cells
  const patrolWaypoints: GridCoord[] = [];
  for (const candidate of shuffled) {
    if (patrolWaypoints.length >= 20) break;
    if (patrolWaypoints.every((w) => cellDistMeters(candidate, w) >= 20)) {
      patrolWaypoints.push(candidate);
    }
  }

  const hash = hashLevel(seed, grid, start, exit, entitySpawn, pickups, doors, buttons);

  return {
    seed,
    size,
    cellSize,
    grid,
    start,
    exit,
    redRoomCenter,
    entitySpawn,
    pickups,
    doors,
    buttons,
    patrolWaypoints,
    hash,
  };
}
