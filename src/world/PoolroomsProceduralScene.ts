import * as THREE from 'three';
import { POOLROOMS_LEVEL37_CONFIG } from '../settings/gameConfig';
import type { QualityPreset } from '../settings/qualityConfig';
import { gridToWorld, normalizeSeed, worldToGrid, type GridCoord } from './ProceduralGenerator';

export const enum PoolCellType {
  Wall = 0,
  Deck = 1,
  Water = 2,
  Pillar = 3,
}

export interface PoolButton {
  id: string;
  gx: number;
  gz: number;
  x: number;
  z: number;
  eventKind: 'blackout' | 'echo_surge' | 'gate_surge';
  group: THREE.Group;
  capMesh: THREE.Mesh;
  glowLight: THREE.PointLight;
  pressed: boolean;
}

export interface PoolSlide {
  id: string;
  entryPos: THREE.Vector3;
  landingPos: THREE.Vector3;
  landingYaw: number;
  group: THREE.Group;
}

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

export class PoolroomsProceduralScene {
  public readonly root = new THREE.Group();
  public readonly size = POOLROOMS_LEVEL37_CONFIG.gridSize;
  public readonly cellSize = POOLROOMS_LEVEL37_CONFIG.cellSizeMeters;
  public readonly wallHeight = POOLROOMS_LEVEL37_CONFIG.wallHeightMeters;
  public readonly grid: Uint8Array;
  public readonly startWorldPos = new THREE.Vector3();
  public readonly exitWorldPos = new THREE.Vector3();
  public readonly buttons: PoolButton[] = [];
  public readonly slides: PoolSlide[] = [];

  private readonly chunkSize = POOLROOMS_LEVEL37_CONFIG.chunkSizeCells;
  private readonly chunkCountPerAxis: number;
  private readonly chunks: THREE.Group[][] = [];
  private readonly ceilingLights: THREE.PointLight[] = [];
  private readonly lightAnchors: { x: number; z: number; isWater: boolean }[] = [];
  private readonly exitSlotMeshes: THREE.Mesh[] = [];
  private exitLight: THREE.PointLight | null = null;
  private exitPortalMesh: THREE.Mesh | null = null;
  private waterMat: THREE.MeshStandardMaterial | null = null;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly sharedTextures: THREE.Texture[] = [];

  constructor(seedInput: string | number, renderer: THREE.WebGLRenderer, quality: QualityPreset) {
    const seed = normalizeSeed(seedInput) ^ 0x51a7b3;
    const rng = mulberry32(seed);
    this.chunkCountPerAxis = Math.ceil(this.size / this.chunkSize);
    this.grid = new Uint8Array(this.size * this.size);

    // 1. Carve interconnected pool halls & tiled corridors
    const visited = new Uint8Array(this.size * this.size);
    const stack: GridCoord[] = [{ gx: 1, gz: 1 }];
    this.grid[1 * this.size + 1] = PoolCellType.Deck;
    visited[1 * this.size + 1] = 1;

    const stepDirs = [
      { dx: 2, dz: 0 },
      { dx: -2, dz: 0 },
      { dx: 0, dz: 2 },
      { dx: 0, dz: -2 },
    ];
    while (stack.length > 0) {
      const cur = stack[stack.length - 1];
      const cands: { nx: number; nz: number; mx: number; mz: number }[] = [];
      for (const d of stepDirs) {
        const nx = cur.gx + d.dx;
        const nz = cur.gz + d.dz;
        if (nx > 0 && nz > 0 && nx < this.size - 1 && nz < this.size - 1 && !visited[nz * this.size + nx]) {
          cands.push({ nx, nz, mx: cur.gx + d.dx / 2, mz: cur.gz + d.dz / 2 });
        }
      }
      if (cands.length === 0) {
        stack.pop();
        continue;
      }
      const pick = cands[Math.floor(rng() * cands.length)];
      this.grid[pick.mz * this.size + pick.mx] = rng() < 0.45 ? PoolCellType.Water : PoolCellType.Deck;
      this.grid[pick.nz * this.size + pick.nx] = rng() < 0.45 ? PoolCellType.Water : PoolCellType.Deck;
      visited[pick.nz * this.size + pick.nx] = 1;
      stack.push({ gx: pick.nx, gz: pick.nz });
    }

    // Carve wide pool chambers with tiled columns
    for (let r = 0; r < 14; r++) {
      const rw = rng() < 0.45 ? 5 : 3;
      const rh = rng() < 0.45 ? 5 : 3;
      const rx = 1 + Math.floor(rng() * Math.floor((this.size - rw - 2) / 2)) * 2;
      const rz = 1 + Math.floor(rng() * Math.floor((this.size - rh - 2) / 2)) * 2;
      const fillWater = rng() < 0.65;
      for (let z = rz; z < rz + rh && z < this.size - 1; z++) {
        for (let x = rx; x < rx + rw && x < this.size - 1; x++) {
          const isEdge = x === rx || z === rz || x === rx + rw - 1 || z === rz + rh - 1;
          this.grid[z * this.size + x] =
            fillWater && !isEdge ? PoolCellType.Water : PoolCellType.Deck;
        }
      }
      if (rw === 5 && rh === 5 && rng() < 0.7) {
        this.grid[(rz + 2) * this.size + (rx + 2)] = PoolCellType.Pillar;
      }
    }

    // Add loops so navigation flows naturally
    for (let z = 2; z < this.size - 2; z++) {
      for (let x = 2; x < this.size - 2; x++) {
        const idx = z * this.size + x;
        if (this.grid[idx] !== PoolCellType.Wall) continue;
        const hOpen = this.isWalkable(x - 1, z) && this.isWalkable(x + 1, z);
        const vOpen = this.isWalkable(x, z - 1) && this.isWalkable(x, z + 1);
        if ((hOpen || vOpen) && rng() < 0.16) {
          this.grid[idx] = PoolCellType.Deck;
        }
      }
    }

    // Arrival pool chamber around (2, 2)
    for (let z = 1; z <= 3; z++) {
      for (let x = 1; x <= 3; x++) {
        this.grid[z * this.size + x] = x === 2 && z === 2 ? PoolCellType.Water : PoolCellType.Deck;
      }
    }
    const startW = gridToWorld(2, 2, this.size, this.cellSize);
    this.startWorldPos.set(startW.x, 0, startW.z);

    // BFS reachable cells
    const dist = new Int16Array(this.size * this.size).fill(-1);
    const q: number[] = [2 * this.size + 2];
    dist[2 * this.size + 2] = 0;
    let head = 0;
    while (head < q.length) {
      const idx = q[head++];
      const gx = idx % this.size;
      const gz = (idx / this.size) | 0;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (!this.isWalkable(nx, nz)) continue;
        const nIdx = nz * this.size + nx;
        if (dist[nIdx] !== -1) continue;
        dist[nIdx] = dist[idx] + 1;
        q.push(nIdx);
      }
    }

    const reachable: GridCoord[] = [];
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] >= 0) reachable.push({ gx: i % this.size, gz: (i / this.size) | 0 });
    }

    // Furthest exit gate
    let exitCell: GridCoord = { gx: this.size - 3, gz: this.size - 3 };
    let maxD = -1;
    for (const c of reachable) {
      const d = dist[c.gz * this.size + c.gx];
      if (d > maxD) {
        maxD = d;
        exitCell = c;
      }
    }
    this.grid[exitCell.gz * this.size + exitCell.gx] = PoolCellType.Deck;
    const exitW = gridToWorld(exitCell.gx, exitCell.gz, this.size, this.cellSize);
    this.exitWorldPos.set(exitW.x, 0, exitW.z);

    // Build Materials using the supplied ceramic tile texture
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const texLoader = new THREE.TextureLoader();
    const loadTile = (rx: number, ry: number) => {
      const tex = texLoader.load('/assets/textures/pool_ceramic_tiles.png');
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = maxAniso;
      this.sharedTextures.push(tex);
      return tex;
    };

    const wallTileTex = loadTile(1.8, 1.5);
    const floorTileTex = loadTile(2.2, 2.2);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTileTex,
      color: 0xdce6e4,
      roughness: 0.34,
      metalness: 0.08,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      map: floorTileTex,
      color: 0xcfdad8,
      roughness: 0.42,
      metalness: 0.05,
    });
    const ceilMat = new THREE.MeshStandardMaterial({
      map: floorTileTex,
      color: 0xb7c7c6,
      roughness: 0.55,
      metalness: 0.04,
    });
    const skylightMat = new THREE.MeshStandardMaterial({
      color: 0xe6fbfb,
      emissive: 0x9de6e4,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x3ec4c4,
      emissive: 0x0d3d42,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.72,
    });
    this.sharedMats.push(wallMat, deckMat, ceilMat, skylightMat, this.waterMat);

    const cs = this.cellSize;
    const wh = this.wallHeight;
    const floorGeo = new THREE.PlaneGeometry(cs, cs);
    floorGeo.rotateX(-Math.PI / 2);
    const waterGeo = new THREE.PlaneGeometry(cs, cs);
    waterGeo.rotateX(-Math.PI / 2);
    const ceilGeo = new THREE.PlaneGeometry(cs, cs);
    ceilGeo.rotateX(Math.PI / 2);
    const wallGeo = new THREE.BoxGeometry(cs, wh, cs);
    const pillarGeo = new THREE.BoxGeometry(cs * 0.36, wh, cs * 0.36);
    const skylightGeo = new THREE.BoxGeometry(1.5, 0.06, 1.5);
    this.sharedGeos.push(floorGeo, waterGeo, ceilGeo, wallGeo, pillarGeo, skylightGeo);

    const dummy = new THREE.Object3D();

    for (let cz = 0; cz < this.chunkCountPerAxis; cz++) {
      this.chunks[cz] = [];
      for (let cx = 0; cx < this.chunkCountPerAxis; cx++) {
        const chunkGroup = new THREE.Group();
        const xStart = cx * this.chunkSize;
        const zStart = cz * this.chunkSize;
        const xEnd = Math.min(this.size, xStart + this.chunkSize);
        const zEnd = Math.min(this.size, zStart + this.chunkSize);

        const decks: { x: number; z: number }[] = [];
        const waters: { x: number; z: number }[] = [];
        const walls: { x: number; z: number }[] = [];
        const pillars: { x: number; z: number }[] = [];
        const skylights: { x: number; z: number }[] = [];

        for (let gz = zStart; gz < zEnd; gz++) {
          for (let gx = xStart; gx < xEnd; gx++) {
            const c = this.grid[gz * this.size + gx];
            const w = gridToWorld(gx, gz, this.size, cs);
            if (c === PoolCellType.Wall) {
              walls.push(w);
            } else {
              decks.push(w);
              if (c === PoolCellType.Water) waters.push(w);
              if (c === PoolCellType.Pillar) pillars.push(w);
              else if ((gx + gz) % 3 === 0) {
                skylights.push(w);
                if (gx % 3 === 1 || gz % 3 === 1) {
                  this.lightAnchors.push({ x: w.x, z: w.z, isWater: c === PoolCellType.Water });
                }
              }
            }
          }
        }

        if (decks.length > 0) {
          const dInst = new THREE.InstancedMesh(floorGeo, deckMat, decks.length);
          const cInst = new THREE.InstancedMesh(ceilGeo, ceilMat, decks.length);
          decks.forEach((p, idx) => {
            dummy.position.set(p.x, 0, p.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            dInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(p.x, wh, p.z);
            dummy.updateMatrix();
            cInst.setMatrixAt(idx, dummy.matrix);
          });
          dInst.instanceMatrix.needsUpdate = true;
          cInst.instanceMatrix.needsUpdate = true;
          dInst.computeBoundingSphere();
          cInst.computeBoundingSphere();
          chunkGroup.add(dInst, cInst);
        }

        if (waters.length > 0 && this.waterMat) {
          const wInst = new THREE.InstancedMesh(waterGeo, this.waterMat, waters.length);
          waters.forEach((p, idx) => {
            dummy.position.set(p.x, 0.24, p.z);
            dummy.updateMatrix();
            wInst.setMatrixAt(idx, dummy.matrix);
          });
          wInst.instanceMatrix.needsUpdate = true;
          wInst.computeBoundingSphere();
          chunkGroup.add(wInst);
        }

        if (walls.length > 0) {
          const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, walls.length);
          walls.forEach((p, idx) => {
            dummy.position.set(p.x, wh / 2, p.z);
            dummy.updateMatrix();
            wallInst.setMatrixAt(idx, dummy.matrix);
          });
          wallInst.instanceMatrix.needsUpdate = true;
          wallInst.computeBoundingSphere();
          chunkGroup.add(wallInst);
        }

        if (pillars.length > 0) {
          const pInst = new THREE.InstancedMesh(pillarGeo, wallMat, pillars.length);
          pillars.forEach((p, idx) => {
            dummy.position.set(p.x, wh / 2, p.z);
            dummy.updateMatrix();
            pInst.setMatrixAt(idx, dummy.matrix);
          });
          pInst.instanceMatrix.needsUpdate = true;
          pInst.computeBoundingSphere();
          chunkGroup.add(pInst);
        }

        if (skylights.length > 0) {
          const sInst = new THREE.InstancedMesh(skylightGeo, skylightMat, skylights.length);
          skylights.forEach((p, idx) => {
            dummy.position.set(p.x, wh - 0.03, p.z);
            dummy.updateMatrix();
            sInst.setMatrixAt(idx, dummy.matrix);
          });
          sInst.instanceMatrix.needsUpdate = true;
          sInst.computeBoundingSphere();
          chunkGroup.add(sInst);
        }

        this.chunks[cz][cx] = chunkGroup;
        this.root.add(chunkGroup);
      }
    }

    // Pooled ceiling lights
    for (let i = 0; i < quality.maxActiveLights; i++) {
      const light = new THREE.PointLight(0xdcf7f5, 16, 17, 1.7);
      light.position.set(0, wh - 0.35, 0);
      this.root.add(light);
      this.ceilingLights.push(light);
    }

    // Shuffle reachable for buttons & interactive water slides
    const shuffled = [...reachable];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    // 3 Poolrooms Pressure Buttons
    const btnEvents: ('blackout' | 'echo_surge' | 'gate_surge')[] = [
      'blackout',
      'echo_surge',
      'gate_surge',
    ];
    for (const c of shuffled) {
      if (this.buttons.length >= POOLROOMS_LEVEL37_CONFIG.buttonsRequired) break;
      if (Math.hypot(c.gx - 2, c.gz - 2) < 4) continue;
      if (Math.hypot(c.gx - exitCell.gx, c.gz - exitCell.gz) < 4) continue;
      if (this.buttons.some((b) => Math.hypot(b.gx - c.gx, b.gz - c.gz) < 6)) continue;

      let mount: { dx: number; dz: number } | null = null;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const wx = c.gx + dx;
        const wz = c.gz + dz;
        if (wx >= 0 && wz >= 0 && wx < this.size && wz < this.size && this.grid[wz * this.size + wx] === PoolCellType.Wall) {
          mount = { dx, dz };
          break;
        }
      }
      if (!mount) continue;
      const w = gridToWorld(c.gx, c.gz, this.size, cs);
      const bx = w.x + mount.dx * (cs * 0.45);
      const bz = w.z + mount.dz * (cs * 0.45);
      const btn = this.createPoolButton(
        `pool-btn-${this.buttons.length}`,
        c.gx,
        c.gz,
        bx,
        bz,
        mount.dx,
        mount.dz,
        btnEvents[this.buttons.length]
      );
      this.root.add(btn.group);
      this.buttons.push(btn);
    }

    // 2 Interactive Pool Slides teleporting/sliding players across the complex!
    const slideSpots = shuffled.filter(
      (c) =>
        Math.hypot(c.gx - 2, c.gz - 2) > 5 &&
        Math.hypot(c.gx - exitCell.gx, c.gz - exitCell.gz) > 4 &&
        this.buttons.every((b) => Math.hypot(b.gx - c.gx, b.gz - c.gz) > 3)
    );
    for (let s = 0; s < 2 && slideSpots.length >= 4; s++) {
      const entryCell = slideSpots[s];
      const landCell = slideSpots[slideSpots.length - 1 - s];
      const ew = gridToWorld(entryCell.gx, entryCell.gz, this.size, cs);
      const lw = gridToWorld(landCell.gx, landCell.gz, this.size, cs);
      const slide = this.createPoolSlide(
        `slide-${s}`,
        new THREE.Vector3(ew.x, 0, ew.z),
        new THREE.Vector3(lw.x, 0, lw.z)
      );
      this.root.add(slide.group);
      this.slides.push(slide);
    }

    this.buildExitGate(exitW.x, exitW.z);
  }

  public isWalkable(gx: number, gz: number): boolean {
    if (gx < 0 || gz < 0 || gx >= this.size || gz >= this.size) return false;
    const v = this.grid[gz * this.size + gx];
    return v === PoolCellType.Deck || v === PoolCellType.Water;
  }

  public isInWater(x: number, z: number): boolean {
    const g = worldToGrid(x, z, this.size, this.cellSize);
    return this.grid[g.gz * this.size + g.gx] === PoolCellType.Water;
  }

  private createPoolButton(
    id: string,
    gx: number,
    gz: number,
    x: number,
    z: number,
    wallDirX: number,
    wallDirZ: number,
    eventKind: 'blackout' | 'echo_surge' | 'gate_surge'
  ): PoolButton {
    const group = new THREE.Group();
    group.position.set(x, 1.38, z);
    group.rotation.y = Math.atan2(-wallDirX, -wallDirZ);

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x223335,
      metalness: 0.65,
      roughness: 0.3,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x3bd8d0,
      emissive: 0x1fb3ab,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    this.sharedMats.push(plateMat, capMat);

    const plateGeo = new THREE.BoxGeometry(0.36, 0.44, 0.08);
    const capGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16);
    capGeo.rotateX(Math.PI / 2);
    this.sharedGeos.push(plateGeo, capGeo);

    const plate = new THREE.Mesh(plateGeo, plateMat);
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.position.z = 0.06;

    const glowLight = new THREE.PointLight(0x4be3da, 2.8, 5, 1.8);
    glowLight.position.set(0, 0, 0.4);
    group.add(plate, capMesh, glowLight);

    return { id, gx, gz, x, z, eventKind, group, capMesh, glowLight, pressed: false };
  }

  private createPoolSlide(
    id: string,
    entryPos: THREE.Vector3,
    landingPos: THREE.Vector3
  ): PoolSlide {
    const group = new THREE.Group();
    group.position.copy(entryPos);

    const slideMat = new THREE.MeshStandardMaterial({
      color: 0x2f87ba,
      emissive: 0x0d3654,
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xd9e6e8,
      roughness: 0.35,
      metalness: 0.4,
    });
    this.sharedMats.push(slideMat, railMat);

    const bedGeo = new THREE.BoxGeometry(1.15, 0.14, 2.8);
    const railGeo = new THREE.BoxGeometry(0.12, 0.46, 2.8);
    const archGeo = new THREE.TorusGeometry(0.76, 0.08, 8, 18, Math.PI);
    this.sharedGeos.push(bedGeo, railGeo, archGeo);

    const bed = new THREE.Mesh(bedGeo, slideMat);
    bed.rotation.x = 0.52;
    bed.position.set(0, 0.55, 0);
    const rL = new THREE.Mesh(railGeo, railMat);
    rL.rotation.x = 0.52;
    rL.position.set(-0.58, 0.72, 0);
    const rR = new THREE.Mesh(railGeo, railMat);
    rR.rotation.x = 0.52;
    rR.position.set(0.58, 0.72, 0);
    const arch = new THREE.Mesh(archGeo, slideMat);
    arch.position.set(0, 1.25, -1.05);

    const beacon = new THREE.PointLight(0x4bc8f0, 4.2, 6.5, 1.8);
    beacon.position.set(0, 1.6, 0);

    group.add(bed, rL, rR, arch, beacon);

    return {
      id,
      entryPos,
      landingPos,
      landingYaw: Math.atan2(landingPos.x - entryPos.x, landingPos.z - entryPos.z),
      group,
    };
  }

  private buildExitGate(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3a4a4c,
      metalness: 0.65,
      roughness: 0.32,
    });
    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x6ce8dc,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sharedMats.push(frameMat, portalMat);

    const postGeo = new THREE.BoxGeometry(0.22, 2.6, 0.24);
    const headGeo = new THREE.BoxGeometry(1.85, 0.25, 0.28);
    const portalGeo = new THREE.PlaneGeometry(1.4, 2.35);
    const slotGeo = new THREE.BoxGeometry(0.18, 0.18, 0.06);
    this.sharedGeos.push(postGeo, headGeo, portalGeo, slotGeo);

    const pL = new THREE.Mesh(postGeo, frameMat);
    pL.position.set(-0.82, 1.3, 0);
    const pR = new THREE.Mesh(postGeo, frameMat);
    pR.position.set(0.82, 1.3, 0);
    const top = new THREE.Mesh(headGeo, frameMat);
    top.position.set(0, 2.6, 0);
    this.exitPortalMesh = new THREE.Mesh(portalGeo, portalMat);
    this.exitPortalMesh.position.set(0, 1.2, 0);

    for (let i = 0; i < 3; i++) {
      const sMat = new THREE.MeshStandardMaterial({
        color: 0x452220,
        emissive: 0xa63a30,
        emissiveIntensity: 0.9,
      });
      this.sharedMats.push(sMat);
      const slot = new THREE.Mesh(slotGeo, sMat);
      slot.position.set(-0.28 + i * 0.28, 2.6, 0.16);
      this.exitSlotMeshes.push(slot);
      group.add(slot);
    }

    this.exitLight = new THREE.PointLight(0xe0785a, 4.5, 9, 1.8);
    this.exitLight.position.set(0, 2.1, 0.55);
    group.add(pL, pR, top, this.exitPortalMesh, this.exitLight);
    this.root.add(group);
  }

  public pressButton(btn: PoolButton): void {
    if (btn.pressed) return;
    btn.pressed = true;
    btn.capMesh.position.z = 0.035;
    const mat = btn.capMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(0x88f5a2);
    mat.emissive.setHex(0x48db6e);
    btn.glowLight.color.setHex(0x6ff590);
    btn.glowLight.intensity = 1.4;
  }

  public update(
    playerPos: THREE.Vector3,
    timeMs: number,
    pressedCount: number,
    unlocked: boolean,
    blackoutActive: boolean
  ): void {
    const pGrid = worldToGrid(playerPos.x, playerPos.z, this.size, this.cellSize);
    const pCx = Math.floor(pGrid.gx / this.chunkSize);
    const pCz = Math.floor(pGrid.gz / this.chunkSize);
    for (let cz = 0; cz < this.chunkCountPerAxis; cz++) {
      for (let cx = 0; cx < this.chunkCountPerAxis; cx++) {
        this.chunks[cz][cx].visible = Math.abs(cx - pCx) <= 2 && Math.abs(cz - pCz) <= 2;
      }
    }

    if (this.waterMat) {
      this.waterMat.emissiveIntensity = blackoutActive
        ? 0.95 + Math.sin(timeMs * 0.004) * 0.25
        : 0.58 + Math.sin(timeMs * 0.002) * 0.08;
    }

    for (let i = 0; i < this.exitSlotMeshes.length; i++) {
      const m = this.exitSlotMeshes[i].material as THREE.MeshStandardMaterial;
      if (i < pressedCount) {
        m.color.setHex(0x7df5a2);
        m.emissive.setHex(0x47de74);
        m.emissiveIntensity = 1.8;
      }
    }
    if (this.exitLight) {
      this.exitLight.color.setHex(unlocked ? 0x62f2d2 : 0xe0785a);
      this.exitLight.intensity = unlocked ? 10 : 4;
    }
    if (this.exitPortalMesh) {
      const pm = this.exitPortalMesh.material as THREE.MeshBasicMaterial;
      pm.opacity = unlocked ? 0.28 + Math.sin(timeMs * 0.005) * 0.08 : 0.08;
    }

    // Nearest lights
    const chosen: { idx: number; d2: number }[] = [];
    for (let i = 0; i < this.lightAnchors.length; i++) {
      const a = this.lightAnchors[i];
      const d2 = (a.x - playerPos.x) ** 2 + (a.z - playerPos.z) ** 2;
      if (d2 > 38 * 38) continue;
      if (chosen.length < this.ceilingLights.length) {
        chosen.push({ idx: i, d2 });
        chosen.sort((u, v) => u.d2 - v.d2);
      } else if (d2 < chosen[chosen.length - 1].d2) {
        chosen[chosen.length - 1] = { idx: i, d2 };
        chosen.sort((u, v) => u.d2 - v.d2);
      }
    }

    for (let i = 0; i < this.ceilingLights.length; i++) {
      const l = this.ceilingLights[i];
      if (i < chosen.length) {
        const a = this.lightAnchors[chosen[i].idx];
        l.position.set(a.x, this.wallHeight - 0.35, a.z);
        if (blackoutActive) {
          l.color.setHex(0x2ca9b0);
          l.intensity = i === 0 ? 1.8 : 0.1;
        } else {
          l.color.setHex(a.isWater ? 0x9ceae7 : 0xe4f5f4);
          l.intensity = 14.5;
        }
      } else {
        l.intensity = 0;
      }
    }
  }

  public resolvePlayerCollision(pos: THREE.Vector3, radius: number): void {
    const cs = this.cellSize;
    const half = (this.size * cs) / 2;
    const g = worldToGrid(pos.x, pos.z, this.size, cs);

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = g.gx + dx;
        const nz = g.gz + dz;
        if (this.isWalkable(nx, nz)) continue;

        const isPillar =
          nx >= 0 &&
          nz >= 0 &&
          nx < this.size &&
          nz < this.size &&
          this.grid[nz * this.size + nx] === PoolCellType.Pillar;
        const cx = (nx + 0.5) * cs - half;
        const cz = (nz + 0.5) * cs - half;
        const halfExtent = isPillar ? cs * 0.18 : cs * 0.5;
        const minX = cx - halfExtent;
        const maxX = cx + halfExtent;
        const minZ = cz - halfExtent;
        const maxZ = cz + halfExtent;

        const closestX = Math.max(minX, Math.min(pos.x, maxX));
        const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
        const distX = pos.x - closestX;
        const distZ = pos.z - closestZ;
        const distSq = distX * distX + distZ * distZ;
        if (distSq < radius * radius) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (distX / dist) * push;
            pos.z += (distZ / dist) * push;
          } else {
            const pL = Math.abs(pos.x - minX);
            const pR = Math.abs(maxX - pos.x);
            const pT = Math.abs(pos.z - minZ);
            const pB = Math.abs(maxZ - pos.z);
            const m = Math.min(pL, pR, pT, pB);
            if (m === pL) pos.x = minX - radius;
            else if (m === pR) pos.x = maxX + radius;
            else if (m === pT) pos.z = minZ - radius;
            else pos.z = maxZ + radius;
          }
        }
      }
    }

    const bound = half - cs - radius;
    pos.x = Math.max(-bound, Math.min(bound, pos.x));
    pos.z = Math.max(-bound, Math.min(bound, pos.z));
  }

  public dispose(): void {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedTextures.forEach((t) => t.dispose());
  }
}
