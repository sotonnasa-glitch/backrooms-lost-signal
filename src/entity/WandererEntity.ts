import * as THREE from 'three';
import { ENTITY_CONFIG } from '../settings/entityConfig';
import {
  gridToWorld,
  isCellWalkable,
  worldToGrid,
  type GridCoord,
} from '../world/ProceduralGenerator';
import { findGridPath } from './Pathfinding';

export type WandererState = 'wander' | 'investigate' | 'chase' | 'search' | 'cooldown';

export interface WandererTickResult {
  state: WandererState;
  distanceToPlayer: number;
  proximityFactor: number;
  startedChase: boolean;
  stepTriggered: boolean;
  caughtPlayer: boolean;
}

export class WandererEntity {
  public readonly group: THREE.Group;
  public state: WandererState = 'wander';
  public position = new THREE.Vector3();

  private readonly grid: Uint8Array;
  private readonly size: number;
  private readonly cellSize: number;
  private readonly patrolWaypoints: GridCoord[];

  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private headMesh: THREE.Mesh;

  private path: GridCoord[] = [];
  private pathTimer = 0;
  private stateTimer = 0;
  private stepTimer = 0;
  private walkPhase = 0;
  private yaw = 0;
  private waypointIdx = 0;
  private targetGrid: GridCoord | null = null;
  private lastKnownPlayerGrid: GridCoord | null = null;

  private readonly _toPlayer = new THREE.Vector3();
  private readonly _stepTarget = new THREE.Vector3();

  constructor(
    grid: Uint8Array,
    size: number,
    cellSize: number,
    spawnGrid: GridCoord,
    patrolWaypoints: GridCoord[]
  ) {
    this.grid = grid;
    this.size = size;
    this.cellSize = cellSize;
    this.patrolWaypoints = patrolWaypoints.length > 0 ? patrolWaypoints : [spawnGrid];

    const w = gridToWorld(spawnGrid.gx, spawnGrid.gz, size, cellSize);
    this.position.set(w.x, 0, w.z);

    // Tall dark humanoid silhouette (composite 7-part non-gore geometry)
    this.group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0b0b0a,
      roughness: 0.92,
      metalness: 0.08,
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: 0x12110f,
      roughness: 0.65,
      metalness: 0.14,
    });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0xb7a872,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 1.18, 10), bodyMat);
    torso.position.set(0, 1.48, 0);

    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.28), limbMat);
    shoulders.position.set(0, 1.98, 0);

    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), bodyMat);
    this.headMesh.scale.set(0.88, 1.25, 0.92);
    this.headMesh.position.set(0, 2.28, 0.02);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.02), eyeMat);
    eyeL.position.set(-0.06, 2.29, 0.155);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.02), eyeMat);
    eyeR.position.set(0.06, 2.29, 0.155);
    this.headMesh.add(eyeL, eyeR);
    // Offset eyes relative to headMesh local space
    eyeL.position.set(-0.06, 0.01, 0.15);
    eyeR.position.set(0.06, 0.01, 0.15);

    const armGeo = new THREE.CylinderGeometry(0.055, 0.042, 1.05, 8);
    armGeo.translate(0, -0.5, 0);
    this.leftArm = new THREE.Mesh(armGeo, limbMat);
    this.leftArm.position.set(-0.34, 1.96, 0);
    this.rightArm = new THREE.Mesh(armGeo, limbMat);
    this.rightArm.position.set(0.34, 1.96, 0);

    const legGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.96, 8);
    legGeo.translate(0, -0.48, 0);
    this.leftLeg = new THREE.Mesh(legGeo, bodyMat);
    this.leftLeg.position.set(-0.13, 0.96, 0);
    this.rightLeg = new THREE.Mesh(legGeo, bodyMat);
    this.rightLeg.position.set(0.13, 0.96, 0);

    this.group.add(torso, shoulders, this.headMesh, this.leftArm, this.rightArm, this.leftLeg, this.rightLeg);
    this.group.position.copy(this.position);
  }

  public reportNoise(worldX: number, worldZ: number, noiseRadius: number): void {
    if (this.state === 'chase' || this.state === 'cooldown') return;
    const dist = Math.hypot(worldX - this.position.x, worldZ - this.position.z);
    if (dist <= noiseRadius) {
      const heardGrid = worldToGrid(worldX, worldZ, this.size, this.cellSize);
      if (isCellWalkable(this.grid, this.size, heardGrid.gx, heardGrid.gz)) {
        this.state = 'investigate';
        this.targetGrid = heardGrid;
        this.pathTimer = 0; // replan promptly
      }
    }
  }

  public triggerSurge(worldX: number, worldZ: number): void {
    const heardGrid = worldToGrid(worldX, worldZ, this.size, this.cellSize);
    if (isCellWalkable(this.grid, this.size, heardGrid.gx, heardGrid.gz)) {
      if (this.state !== 'chase') {
        this.state = 'investigate';
      }
      this.targetGrid = heardGrid;
      this.pathTimer = 0;
    }
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    flashlightOn: boolean,
    closedDoorCells?: Set<number>
  ): WandererTickResult {
    const prevState = this.state;
    this._toPlayer.set(playerPos.x - this.position.x, 0, playerPos.z - this.position.z);
    const distToPlayer = this._toPlayer.length();
    const proximityFactor = Math.max(0, 1 - distToPlayer / ENTITY_CONFIG.warningAudioDistanceMeters);

    const playerGrid = worldToGrid(playerPos.x, playerPos.z, this.size, this.cellSize);
    const effectiveSightRange = flashlightOn
      ? ENTITY_CONFIG.sightRangeMeters
      : ENTITY_CONFIG.sightRangeMeters * 0.62;

    const canSeePlayer =
      this.state !== 'cooldown' &&
      distToPlayer <= effectiveSightRange &&
      this.hasLineOfSight(this.position.x, this.position.z, playerPos.x, playerPos.z, closedDoorCells);

    if (canSeePlayer) {
      this.state = 'chase';
      this.lastKnownPlayerGrid = playerGrid;
      this.targetGrid = playerGrid;
    } else if (this.state === 'chase') {
      // Lost visual contact -> switch to searching last known area
      this.state = 'search';
      this.stateTimer = ENTITY_CONFIG.searchDurationSeconds;
      this.targetGrid = this.lastKnownPlayerGrid ?? playerGrid;
    }

    if (this.state === 'cooldown') {
      this.stateTimer -= delta;
      if (this.stateTimer <= 0) {
        this.state = 'wander';
        this.targetGrid = this.pickNextPatrolWaypoint();
      }
    } else if (this.state === 'search') {
      this.stateTimer -= delta;
      if (this.stateTimer <= 0) {
        this.state = 'wander';
        this.targetGrid = this.pickNextPatrolWaypoint();
      }
    }

    if (this.state === 'wander' && (!this.targetGrid || this.path.length === 0)) {
      this.targetGrid = this.pickNextPatrolWaypoint();
    }

    // Replan A* path at sensible intervals
    this.pathTimer -= delta;
    if (this.pathTimer <= 0 && this.targetGrid) {
      this.pathTimer = ENTITY_CONFIG.pathReplanIntervalSeconds;
      const myGrid = worldToGrid(this.position.x, this.position.z, this.size, this.cellSize);
      this.path = findGridPath(this.grid, this.size, myGrid, this.targetGrid);
    }

    // Move along path
    const speed =
      this.state === 'chase'
        ? ENTITY_CONFIG.chaseSpeed
        : this.state === 'investigate'
          ? ENTITY_CONFIG.investigateSpeed
          : this.state === 'search'
            ? ENTITY_CONFIG.searchSpeed
            : ENTITY_CONFIG.wanderSpeed;

    let moving = false;
    if (this.state === 'chase' && canSeePlayer && distToPlayer > 0.25) {
      // Direct pursuit when clear LOS
      const step = Math.min(distToPlayer, speed * delta);
      const nx = this._toPlayer.x / distToPlayer;
      const nz = this._toPlayer.z / distToPlayer;
      this.position.x += nx * step;
      this.position.z += nz * step;
      this.yaw = Math.atan2(nx, nz);
      moving = true;
    } else if (this.path.length > 0) {
      const nextCell = this.path[0];
      const worldTarget = gridToWorld(nextCell.gx, nextCell.gz, this.size, this.cellSize);
      this._stepTarget.set(worldTarget.x - this.position.x, 0, worldTarget.z - this.position.z);
      const d = this._stepTarget.length();
      if (d < 0.28) {
        this.path.shift();
        if (this.path.length === 0) {
          if (this.state === 'investigate') {
            this.state = 'search';
            this.stateTimer = ENTITY_CONFIG.searchDurationSeconds * 0.7;
            this.targetGrid = this.pickNearbyWalkable(nextCell);
          } else if (this.state === 'wander' || this.state === 'search') {
            this.targetGrid =
              this.state === 'search'
                ? this.pickNearbyWalkable(nextCell)
                : this.pickNextPatrolWaypoint();
          }
        }
      } else {
        const step = Math.min(d, speed * delta);
        const nx = this._stepTarget.x / d;
        const nz = this._stepTarget.z / d;
        this.position.x += nx * step;
        this.position.z += nz * step;
        this.yaw = Math.atan2(nx, nz);
        moving = true;
      }
    }

    // Animate humanoid silhouette stride
    let stepTriggered = false;
    if (moving) {
      const cadence = this.state === 'chase' ? 11.5 : 6.2;
      this.walkPhase += delta * cadence;
      const swing = Math.sin(this.walkPhase) * 0.45;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.65;
      this.rightArm.rotation.x = swing * 0.65;
      this.headMesh.rotation.z = Math.sin(this.walkPhase * 0.5) * 0.08;

      this.stepTimer += delta;
      const stepInterval = this.state === 'chase' ? 0.28 : 0.54;
      if (this.stepTimer >= stepInterval) {
        this.stepTimer = 0;
        stepTriggered = true;
      }
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    const caughtPlayer =
      this.state !== 'cooldown' && distToPlayer <= ENTITY_CONFIG.catchDistanceMeters;
    if (caughtPlayer) {
      this.state = 'cooldown';
      this.stateTimer = ENTITY_CONFIG.cooldownDurationSeconds;
    }

    return {
      state: this.state,
      distanceToPlayer: distToPlayer,
      proximityFactor,
      startedChase: prevState !== 'chase' && this.state === 'chase',
      stepTriggered,
      caughtPlayer,
    };
  }

  private pickNextPatrolWaypoint(): GridCoord {
    this.waypointIdx = (this.waypointIdx + 1) % this.patrolWaypoints.length;
    return this.patrolWaypoints[this.waypointIdx];
  }

  private pickNearbyWalkable(origin: GridCoord): GridCoord {
    for (let radius = 2; radius >= 1; radius--) {
      const candidates = [
        { gx: origin.gx + radius, gz: origin.gz },
        { gx: origin.gx - radius, gz: origin.gz },
        { gx: origin.gx, gz: origin.gz + radius },
        { gx: origin.gx, gz: origin.gz - radius },
      ];
      for (const c of candidates) {
        if (isCellWalkable(this.grid, this.size, c.gx, c.gz)) return c;
      }
    }
    return origin;
  }

  private hasLineOfSight(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    closedDoorCells?: Set<number>
  ): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2) return true;
    const steps = Math.ceil(dist / 0.5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const g = worldToGrid(x0 + dx * t, z0 + dz * t, this.size, this.cellSize);
      if (!isCellWalkable(this.grid, this.size, g.gx, g.gz)) return false;
      if (closedDoorCells && closedDoorCells.has(g.gz * this.size + g.gx)) return false;
    }
    return true;
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
  }
}
