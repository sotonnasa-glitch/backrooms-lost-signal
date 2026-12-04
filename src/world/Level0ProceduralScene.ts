import * as THREE from 'three';
import { PROCEDURAL_LEVEL0_CONFIG } from '../settings/gameConfig';
import type { QualityPreset } from '../settings/qualityConfig';
import {
  CellType,
  gridToWorld,
  isCellWalkable,
  worldToGrid,
  type ButtonPlacement,
  type DoorPlacement,
  type GeneratedLevel,
  type PickupKind,
  type PickupPlacement,
} from './ProceduralGenerator';

export interface ActivePickup {
  placement: PickupPlacement;
  group: THREE.Group;
  collected: boolean;
}

export interface ActiveDoor {
  placement: DoorPlacement;
  group: THREE.Group;
  hinge: THREE.Group;
  ledMesh: THREE.Mesh;
  isOpen: boolean;
  locked: boolean;
  openProgress: number;
}

export interface ActiveButton {
  placement: ButtonPlacement;
  group: THREE.Group;
  capMesh: THREE.Mesh;
  glowLight: THREE.PointLight;
  pressed: boolean;
}

interface LightAnchor {
  x: number;
  z: number;
  isRed: boolean;
}

export class Level0ProceduralScene {
  public readonly root = new THREE.Group();
  public readonly pickups: ActivePickup[] = [];
  public readonly doors: ActiveDoor[] = [];
  public readonly buttons: ActiveButton[] = [];
  public readonly exitGroup = new THREE.Group();
  public readonly exitWorldPos = new THREE.Vector3();

  private readonly level: GeneratedLevel;
  private readonly chunkSize = PROCEDURAL_LEVEL0_CONFIG.chunkSizeCells;
  private readonly chunkCountPerAxis: number;
  private readonly chunks: THREE.Group[][] = [];
  private readonly ceilingLights: THREE.PointLight[] = [];
  private readonly lightAnchorCells: LightAnchor[] = [];
  private readonly exitSlotMeshes: THREE.Mesh[] = [];
  private readonly closedDoorCellSet = new Set<number>();
  private exitStatusLight: THREE.PointLight | null = null;
  private exitPortalMesh: THREE.Mesh | null = null;
  private slideChuteGroup: THREE.Group | null = null;
  private slideChuteDoorPanel: THREE.Mesh | null = null;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly sharedTextures: THREE.Texture[] = [];

  constructor(level: GeneratedLevel, renderer: THREE.WebGLRenderer, quality: QualityPreset) {
    this.level = level;
    this.chunkCountPerAxis = Math.ceil(level.size / this.chunkSize);

    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const texLoader = new THREE.TextureLoader();

    const loadTiledTexture = (url: string, repeatX: number, repeatY: number) => {
      const tex = texLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = maxAniso;
      this.sharedTextures.push(tex);
      return tex;
    };

    const wallpaperTex = loadTiledTexture('/assets/textures/yellow_wallpaper.png', 1.5, 1.0);
    const carpetTex = loadTiledTexture('/assets/textures/brown_carpet.png', 2.0, 2.0);
    const ceilingTex = loadTiledTexture('/assets/textures/drop_ceiling.png', 2.0, 2.0);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallpaperTex,
      color: 0xe3d896,
      roughness: 0.9,
      metalness: 0.02,
    });
    const redWallMat = new THREE.MeshStandardMaterial({
      map: wallpaperTex,
      color: 0x9b312b,
      roughness: 0.88,
      metalness: 0.03,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      map: wallpaperTex,
      color: 0xd2c786,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: carpetTex,
      color: 0xc2b799,
      roughness: 0.96,
      metalness: 0.0,
    });
    const redFloorMat = new THREE.MeshStandardMaterial({
      map: carpetTex,
      color: 0x6f2d28,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: ceilingTex,
      color: 0xe3dfd0,
      roughness: 0.88,
      metalness: 0.04,
    });
    const redCeilingMat = new THREE.MeshStandardMaterial({
      map: ceilingTex,
      color: 0x7c3633,
      roughness: 0.9,
      metalness: 0.04,
    });
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3e6,
      emissive: 0xffe9b5,
      emissiveIntensity: 0.92,
      roughness: 0.35,
      metalness: 0.05,
    });
    const redPanelMat = new THREE.MeshStandardMaterial({
      color: 0xf2b5ae,
      emissive: 0xd93026,
      emissiveIntensity: 1.1,
      roughness: 0.35,
      metalness: 0.05,
    });
    const baseboardMat = new THREE.MeshStandardMaterial({
      color: 0x262018,
      roughness: 0.82,
      metalness: 0.05,
    });

    this.sharedMats.push(
      wallMat,
      redWallMat,
      pillarMat,
      floorMat,
      redFloorMat,
      ceilingMat,
      redCeilingMat,
      panelMat,
      redPanelMat,
      baseboardMat
    );

    const cs = level.cellSize;
    const wh = PROCEDURAL_LEVEL0_CONFIG.wallHeightMeters;

    const floorGeo = new THREE.PlaneGeometry(cs, cs);
    floorGeo.rotateX(-Math.PI / 2);
    const ceilingGeo = new THREE.PlaneGeometry(cs, cs);
    ceilingGeo.rotateX(Math.PI / 2);
    const wallGeo = new THREE.BoxGeometry(cs, wh, cs);
    const pillarGeo = new THREE.BoxGeometry(cs * 0.34, wh, cs * 0.34);
    const baseboardGeo = new THREE.BoxGeometry(cs + 0.02, 0.14, cs + 0.02);
    const panelGeo = new THREE.BoxGeometry(1.15, 0.04, 0.58);

    this.sharedGeos.push(floorGeo, ceilingGeo, wallGeo, pillarGeo, baseboardGeo, panelGeo);

    const isAdjacentToRedRoom = (gx: number, gz: number): boolean => {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nz >= 0 && nx < level.size && nz < level.size) {
          if (level.grid[nz * level.size + nx] === CellType.RedRoom) return true;
        }
      }
      return false;
    };

    const dummy = new THREE.Object3D();

    // Build 8x8 chunks using InstancedMesh
    for (let cz = 0; cz < this.chunkCountPerAxis; cz++) {
      this.chunks[cz] = [];
      for (let cx = 0; cx < this.chunkCountPerAxis; cx++) {
        const chunkGroup = new THREE.Group();
        const xStart = cx * this.chunkSize;
        const zStart = cz * this.chunkSize;
        const xEnd = Math.min(level.size, xStart + this.chunkSize);
        const zEnd = Math.min(level.size, zStart + this.chunkSize);

        const floorPositions: { x: number; z: number }[] = [];
        const redFloorPositions: { x: number; z: number }[] = [];
        const wallPositions: { x: number; z: number }[] = [];
        const redWallPositions: { x: number; z: number }[] = [];
        const pillarPositions: { x: number; z: number }[] = [];
        const panelPositions: { x: number; z: number }[] = [];
        const redPanelPositions: { x: number; z: number }[] = [];

        for (let gz = zStart; gz < zEnd; gz++) {
          for (let gx = xStart; gx < xEnd; gx++) {
            const cell = level.grid[gz * level.size + gx];
            const w = gridToWorld(gx, gz, level.size, cs);
            if (cell === CellType.Wall) {
              if (isAdjacentToRedRoom(gx, gz)) {
                redWallPositions.push(w);
              } else {
                wallPositions.push(w);
              }
            } else if (cell === CellType.RedRoom) {
              redFloorPositions.push(w);
              if ((gx + gz) % 2 === 0) {
                redPanelPositions.push(w);
                this.lightAnchorCells.push({ x: w.x, z: w.z, isRed: true });
              }
            } else {
              floorPositions.push(w);
              if (cell === CellType.Pillar) {
                pillarPositions.push(w);
              } else if ((gx + gz) % 2 === 0 && (gx % 2 === 1 || gz % 2 === 1)) {
                panelPositions.push(w);
                if (gx % 4 === 1 && gz % 4 === 1) {
                  this.lightAnchorCells.push({ x: w.x, z: w.z, isRed: false });
                }
              }
            }
          }
        }

        const addFloorCeil = (
          list: { x: number; z: number }[],
          fMat: THREE.Material,
          cMat: THREE.Material
        ) => {
          if (list.length === 0) return;
          const floorInst = new THREE.InstancedMesh(floorGeo, fMat, list.length);
          const ceilInst = new THREE.InstancedMesh(ceilingGeo, cMat, list.length);
          list.forEach((p, idx) => {
            dummy.position.set(p.x, 0, p.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            floorInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(p.x, wh, p.z);
            dummy.updateMatrix();
            ceilInst.setMatrixAt(idx, dummy.matrix);
          });
          floorInst.instanceMatrix.needsUpdate = true;
          ceilInst.instanceMatrix.needsUpdate = true;
          floorInst.computeBoundingSphere();
          ceilInst.computeBoundingSphere();
          chunkGroup.add(floorInst, ceilInst);
        };

        addFloorCeil(floorPositions, floorMat, ceilingMat);
        addFloorCeil(redFloorPositions, redFloorMat, redCeilingMat);

        const addWalls = (list: { x: number; z: number }[], wMat: THREE.Material) => {
          if (list.length === 0) return;
          const wallInst = new THREE.InstancedMesh(wallGeo, wMat, list.length);
          const baseInst = new THREE.InstancedMesh(baseboardGeo, baseboardMat, list.length);
          list.forEach((p, idx) => {
            dummy.position.set(p.x, wh / 2, p.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            wallInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(p.x, 0.07, p.z);
            dummy.updateMatrix();
            baseInst.setMatrixAt(idx, dummy.matrix);
          });
          wallInst.instanceMatrix.needsUpdate = true;
          baseInst.instanceMatrix.needsUpdate = true;
          wallInst.computeBoundingSphere();
          baseInst.computeBoundingSphere();
          chunkGroup.add(wallInst, baseInst);
        };

        addWalls(wallPositions, wallMat);
        addWalls(redWallPositions, redWallMat);

        if (pillarPositions.length > 0) {
          const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length);
          pillarPositions.forEach((p, idx) => {
            dummy.position.set(p.x, wh / 2, p.z);
            dummy.updateMatrix();
            pillarInst.setMatrixAt(idx, dummy.matrix);
          });
          pillarInst.instanceMatrix.needsUpdate = true;
          pillarInst.computeBoundingSphere();
          chunkGroup.add(pillarInst);
        }

        const addPanels = (list: { x: number; z: number }[], pMat: THREE.Material) => {
          if (list.length === 0) return;
          const panelInst = new THREE.InstancedMesh(panelGeo, pMat, list.length);
          list.forEach((p, idx) => {
            dummy.position.set(p.x, wh - 0.025, p.z);
            dummy.updateMatrix();
            panelInst.setMatrixAt(idx, dummy.matrix);
          });
          panelInst.instanceMatrix.needsUpdate = true;
          panelInst.computeBoundingSphere();
          chunkGroup.add(panelInst);
        };

        addPanels(panelPositions, panelMat);
        addPanels(redPanelPositions, redPanelMat);

        this.chunks[cz][cx] = chunkGroup;
        this.root.add(chunkGroup);
      }
    }

    // Pooled dynamic ceiling lights
    for (let i = 0; i < quality.maxActiveLights; i++) {
      const light = new THREE.PointLight(0xffeec2, 12.5, 14, 1.85);
      light.position.set(0, wh - 0.25, 0);
      this.root.add(light);
      this.ceilingLights.push(light);
    }

    // Pickups
    for (const p of level.pickups) {
      const group = this.createPickupMesh(p.kind);
      group.position.set(p.x, 0, p.z);
      this.root.add(group);
      this.pickups.push({ placement: p, group, collected: false });
    }

    // Interactive Doors
    for (const d of level.doors) {
      const activeDoor = this.createDoorMesh(d, cs, wh);
      this.root.add(activeDoor.group);
      this.doors.push(activeDoor);
      this.closedDoorCellSet.add(d.gz * level.size + d.gx);
    }

    // Sudden-event Wall Buttons
    for (const b of level.buttons) {
      const activeBtn = this.createButtonMesh(b);
      this.root.add(activeBtn.group);
      this.buttons.push(activeBtn);
    }

    // Exit Panel + Slide Chute into Poolrooms
    const exitW = gridToWorld(level.exit.gx, level.exit.gz, level.size, cs);
    this.exitWorldPos.set(exitW.x, 0, exitW.z);
    this.buildExitZone(exitW.x, exitW.z);
    this.root.add(this.exitGroup);
  }

  private createDoorMesh(d: DoorPlacement, cs: number, wh: number): ActiveDoor {
    const group = new THREE.Group();
    group.position.set(d.x, 0, d.z);
    if (d.axis === 'z') {
      group.rotation.y = Math.PI / 2;
    }

    const frameMat = new THREE.MeshStandardMaterial({
      color: d.isRedWing ? 0x3b1a18 : 0x362c20,
      roughness: 0.72,
      metalness: 0.22,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: d.locked ? 0x3c4347 : d.isRedWing ? 0x5c221d : 0x5d4a33,
      roughness: d.locked ? 0.45 : 0.78,
      metalness: d.locked ? 0.58 : 0.1,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xd9c27e,
      metalness: 0.85,
      roughness: 0.25,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: d.locked ? 0xe05246 : 0x79d889,
      emissive: d.locked ? 0xc22a20 : 0x45b85c,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    this.sharedMats.push(frameMat, doorMat, handleMat, ledMat);

    // Side filler walls spanning the 4m cell width around a 1.5m doorway
    const sideWidth = (cs - 1.5) / 2;
    const sideWallGeo = new THREE.BoxGeometry(sideWidth, wh, 0.28);
    const transomGeo = new THREE.BoxGeometry(1.5, wh - 2.35, 0.28);
    const jambGeo = new THREE.BoxGeometry(0.12, 2.35, 0.32);
    const leafGeo = new THREE.BoxGeometry(1.36, 2.3, 0.1);
    const handleGeo = new THREE.BoxGeometry(0.16, 0.05, 0.18);
    const ledGeo = new THREE.BoxGeometry(0.12, 0.08, 0.34);
    this.sharedGeos.push(sideWallGeo, transomGeo, jambGeo, leafGeo, handleGeo, ledGeo);

    const leftWall = new THREE.Mesh(sideWallGeo, frameMat);
    leftWall.position.set(-0.75 - sideWidth / 2, wh / 2, 0);
    const rightWall = new THREE.Mesh(sideWallGeo, frameMat);
    rightWall.position.set(0.75 + sideWidth / 2, wh / 2, 0);
    const transom = new THREE.Mesh(transomGeo, frameMat);
    transom.position.set(0, 2.35 + (wh - 2.35) / 2, 0);

    const leftJamb = new THREE.Mesh(jambGeo, frameMat);
    leftJamb.position.set(-0.74, 2.35 / 2, 0);
    const rightJamb = new THREE.Mesh(jambGeo, frameMat);
    rightJamb.position.set(0.74, 2.35 / 2, 0);

    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.position.set(0, 2.46, 0);

    const hinge = new THREE.Group();
    hinge.position.set(-0.68, 0, 0);
    const leaf = new THREE.Mesh(leafGeo, doorMat);
    leaf.position.set(0.68, 1.15, 0);
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(1.2, 1.05, 0);
    hinge.add(leaf, handle);

    group.add(leftWall, rightWall, transom, leftJamb, rightJamb, ledMesh, hinge);

    return {
      placement: d,
      group,
      hinge,
      ledMesh,
      isOpen: false,
      locked: d.locked,
      openProgress: 0,
    };
  }

  private createButtonMesh(b: ButtonPlacement): ActiveButton {
    const group = new THREE.Group();
    group.position.set(b.x, 1.38, b.z);
    // Face away from the wall toward the walkable cell
    const faceAngle = Math.atan2(-b.wallDirX, -b.wallDirZ);
    group.rotation.y = faceAngle;

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x262928,
      metalness: 0.65,
      roughness: 0.38,
    });
    const capColor = b.eventKind === 'unlock_doors' ? 0xe5b84b : 0xde3b32;
    const capMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: capColor,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    });
    this.sharedMats.push(plateMat, capMat);

    const plateGeo = new THREE.BoxGeometry(0.32, 0.42, 0.08);
    const bezelGeo = new THREE.CylinderGeometry(0.095, 0.1, 0.04, 16);
    bezelGeo.rotateX(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.055, 16);
    capGeo.rotateX(Math.PI / 2);
    this.sharedGeos.push(plateGeo, bezelGeo, capGeo);

    const plate = new THREE.Mesh(plateGeo, plateMat);
    const bezel = new THREE.Mesh(bezelGeo, plateMat);
    bezel.position.z = 0.045;
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.position.z = 0.068;

    const glowLight = new THREE.PointLight(capColor, 2.2, 4.2, 2);
    glowLight.position.set(0, 0, 0.35);

    group.add(plate, bezel, capMesh, glowLight);

    return {
      placement: b,
      group,
      capMesh,
      glowLight,
      pressed: false,
    };
  }

  private createPickupMesh(kind: PickupKind): THREE.Group {
    const group = new THREE.Group();

    if (kind === 'power_cell') {
      const shellMat = new THREE.MeshStandardMaterial({
        color: 0x3b443e,
        metalness: 0.72,
        roughness: 0.28,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x99ec9d,
        emissive: 0x55d871,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12);
      const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.34, 12);
      const ringGeo = new THREE.TorusGeometry(0.145, 0.018, 8, 18);
      this.sharedGeos.push(capGeo, coreGeo, ringGeo);
      this.sharedMats.push(shellMat, coreMat);

      const bottomCap = new THREE.Mesh(capGeo, shellMat);
      bottomCap.position.y = 0.06;
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.25;
      const topCap = new THREE.Mesh(capGeo, shellMat);
      topCap.position.y = 0.44;
      const ring = new THREE.Mesh(ringGeo, shellMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.25;

      const glow = new THREE.PointLight(0x7be88b, 2.8, 4.5, 2);
      glow.position.y = 0.35;
      group.add(bottomCap, core, topCap, ring, glow);
    } else if (kind === 'battery') {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x202226,
        metalness: 0.45,
        roughness: 0.4,
      });
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xe7c14e,
        emissive: 0x6f5310,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      });
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xd0a254,
        metalness: 0.85,
        roughness: 0.2,
      });
      const bodyGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10);
      const bandGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.055, 10);
      const tipGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8);
      this.sharedGeos.push(bodyGeo, bandGeo, tipGeo);
      this.sharedMats.push(bodyMat, stripeMat, tipMat);

      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.11;
      const band = new THREE.Mesh(bandGeo, stripeMat);
      band.position.y = 0.14;
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 0.215;
      group.add(body, band, tip);
    } else {
      const bottleMat = new THREE.MeshStandardMaterial({
        color: 0x9ac6ca,
        roughness: 0.22,
        metalness: 0.08,
        transparent: true,
        opacity: 0.86,
      });
      const labelMat = new THREE.MeshStandardMaterial({
        color: 0xe6dec2,
        roughness: 0.8,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x2c4246,
        roughness: 0.55,
      });
      const bottleGeo = new THREE.CylinderGeometry(0.065, 0.07, 0.24, 10);
      const labelGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.09, 10);
      const capGeo = new THREE.CylinderGeometry(0.032, 0.035, 0.04, 10);
      this.sharedGeos.push(bottleGeo, labelGeo, capGeo);
      this.sharedMats.push(bottleMat, labelMat, capMat);

      const bottle = new THREE.Mesh(bottleGeo, bottleMat);
      bottle.position.y = 0.13;
      const label = new THREE.Mesh(labelGeo, labelMat);
      label.position.y = 0.125;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.27;
      group.add(bottle, label, cap);
    }

    return group;
  }

  private buildExitZone(x: number, z: number): void {
    this.exitGroup.position.set(x, 0, z);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b4442,
      metalness: 0.68,
      roughness: 0.34,
    });
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x73d8dc,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slideMat = new THREE.MeshStandardMaterial({
      color: 0x4ca9b8,
      emissive: 0x164a55,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    const doorBlockMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f2e,
      metalness: 0.72,
      roughness: 0.42,
    });
    this.sharedMats.push(frameMat, zoneMat, slideMat, doorBlockMat);

    const postGeo = new THREE.BoxGeometry(0.2, 2.45, 0.24);
    const headerGeo = new THREE.BoxGeometry(1.75, 0.24, 0.28);
    const panelGeo = new THREE.BoxGeometry(0.84, 0.46, 0.12);
    const zoneGeo = new THREE.RingGeometry(1.15, PROCEDURAL_LEVEL0_CONFIG.exitZoneRadius, 28);
    zoneGeo.rotateX(-Math.PI / 2);
    const portalGeo = new THREE.PlaneGeometry(1.3, 2.2);
    const chuteBedGeo = new THREE.BoxGeometry(1.12, 0.14, 3.6);
    const chuteRailGeo = new THREE.BoxGeometry(0.12, 0.45, 3.6);
    const doorBlockGeo = new THREE.BoxGeometry(1.32, 2.22, 0.1);
    this.sharedGeos.push(
      postGeo,
      headerGeo,
      panelGeo,
      zoneGeo,
      portalGeo,
      chuteBedGeo,
      chuteRailGeo,
      doorBlockGeo
    );

    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-0.76, 1.22, 0);
    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(0.76, 1.22, 0);
    const header = new THREE.Mesh(headerGeo, frameMat);
    header.position.set(0, 2.45, 0);
    const panel = new THREE.Mesh(panelGeo, frameMat);
    panel.position.set(0, 1.32, 0.2);

    const zoneRing = new THREE.Mesh(zoneGeo, zoneMat);
    zoneRing.position.set(0, 0.02, 0);

    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x62d9e0,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sharedMats.push(portalMat);
    this.exitPortalMesh = new THREE.Mesh(portalGeo, portalMat);
    this.exitPortalMesh.position.set(0, 1.15, -0.05);

    this.slideChuteDoorPanel = new THREE.Mesh(doorBlockGeo, doorBlockMat);
    this.slideChuteDoorPanel.position.set(0, 1.12, 0);

    // Physical slanted chute extending behind the doorway
    this.slideChuteGroup = new THREE.Group();
    const chuteBed = new THREE.Mesh(chuteBedGeo, slideMat);
    chuteBed.rotation.x = 0.56;
    chuteBed.position.set(0, -0.75, -1.65);
    const railL = new THREE.Mesh(chuteRailGeo, frameMat);
    railL.rotation.x = 0.56;
    railL.position.set(-0.56, -0.58, -1.65);
    const railR = new THREE.Mesh(chuteRailGeo, frameMat);
    railR.rotation.x = 0.56;
    railR.position.set(0.56, -0.58, -1.65);
    this.slideChuteGroup.add(chuteBed, railL, railR);
    this.slideChuteGroup.visible = false;

    const slotGeo = new THREE.BoxGeometry(0.15, 0.22, 0.06);
    this.sharedGeos.push(slotGeo);
    for (let i = 0; i < 3; i++) {
      const slotMat = new THREE.MeshStandardMaterial({
        color: 0x3b1e1b,
        emissive: 0xa64030,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      });
      this.sharedMats.push(slotMat);
      const slot = new THREE.Mesh(slotGeo, slotMat);
      slot.position.set(-0.24 + i * 0.24, 1.32, 0.25);
      this.exitSlotMeshes.push(slot);
      this.exitGroup.add(slot);
    }

    this.exitStatusLight = new THREE.PointLight(0xe0785a, 4.5, 9, 2);
    this.exitStatusLight.position.set(0, 1.95, 0.5);

    this.exitGroup.add(
      leftPost,
      rightPost,
      header,
      panel,
      zoneRing,
      this.exitPortalMesh,
      this.slideChuteDoorPanel,
      this.slideChuteGroup,
      this.exitStatusLight
    );
  }

  public toggleDoor(door: ActiveDoor): 'opened' | 'closed' | 'locked' {
    if (door.locked) return 'locked';
    door.isOpen = !door.isOpen;
    const cellIdx = door.placement.gz * this.level.size + door.placement.gx;
    if (door.isOpen) {
      this.closedDoorCellSet.delete(cellIdx);
    } else {
      this.closedDoorCellSet.add(cellIdx);
    }
    return door.isOpen ? 'opened' : 'closed';
  }

  public unlockAllDoors(): number {
    let unlockedCount = 0;
    for (const door of this.doors) {
      if (door.locked) {
        door.locked = false;
        unlockedCount++;
        const mat = door.ledMesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0x79d889);
        mat.emissive.setHex(0x45b85c);
      }
    }
    return unlockedCount;
  }

  public pressButton(btn: ActiveButton): void {
    if (btn.pressed) return;
    btn.pressed = true;
    btn.capMesh.position.z = 0.048;
    const mat = btn.capMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(0x5ac472);
    mat.emissive.setHex(0x36a350);
    mat.emissiveIntensity = 0.85;
    btn.glowLight.color.setHex(0x5ac472);
    btn.glowLight.intensity = 1.1;
  }

  public getClosedDoorCells(): Set<number> {
    return this.closedDoorCellSet;
  }

  public updateDoors(delta: number): void {
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      d.openProgress = THREE.MathUtils.damp(d.openProgress, target, 10, delta);
      d.hinge.rotation.y = -d.openProgress * (Math.PI * 0.52);
    }
  }

  public updateExitVisuals(insertedCells: number, unlocked: boolean, timeMs: number): void {
    for (let i = 0; i < this.exitSlotMeshes.length; i++) {
      const mat = this.exitSlotMeshes[i].material as THREE.MeshStandardMaterial;
      if (i < insertedCells) {
        mat.color.setHex(0x88f29e);
        mat.emissive.setHex(0x52dc6e);
        mat.emissiveIntensity = 1.8;
      } else {
        mat.color.setHex(0x3b1e1b);
        mat.emissive.setHex(0xa64030);
        mat.emissiveIntensity = 0.85;
      }
    }
    if (this.slideChuteDoorPanel) {
      this.slideChuteDoorPanel.visible = !unlocked;
    }
    if (this.slideChuteGroup) {
      this.slideChuteGroup.visible = unlocked;
    }
    if (this.exitStatusLight) {
      this.exitStatusLight.color.setHex(unlocked ? 0x5be3ee : 0xe0785a);
      this.exitStatusLight.intensity = unlocked ? 9.5 : 3.8;
    }
    if (this.exitPortalMesh) {
      const mat = this.exitPortalMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = unlocked
        ? 0.24 + (Math.sin(timeMs * 0.005) + 1) * 0.1
        : 0.05;
    }
  }

  public updateChunksAndLights(
    playerPos: THREE.Vector3,
    timeMs: number,
    entityProximity: number,
    blackoutActive = false,
    alarmActive = false
  ): void {
    const playerGrid = worldToGrid(playerPos.x, playerPos.z, this.level.size, this.level.cellSize);
    const pChunkX = Math.floor(playerGrid.gx / this.chunkSize);
    const pChunkZ = Math.floor(playerGrid.gz / this.chunkSize);

    for (let cz = 0; cz < this.chunkCountPerAxis; cz++) {
      for (let cx = 0; cx < this.chunkCountPerAxis; cx++) {
        const visible = Math.abs(cx - pChunkX) <= 2 && Math.abs(cz - pChunkZ) <= 2;
        this.chunks[cz][cx].visible = visible;
      }
    }

    const bob = Math.sin(timeMs * 0.0028) * 0.05;
    for (const p of this.pickups) {
      if (!p.collected) {
        p.group.rotation.y = timeMs * 0.0014;
        p.group.position.y = bob;
      }
    }

    if (this.ceilingLights.length > 0 && this.lightAnchorCells.length > 0) {
      const chosen: { idx: number; d2: number }[] = [];
      for (let i = 0; i < this.lightAnchorCells.length; i++) {
        const a = this.lightAnchorCells[i];
        const dx = a.x - playerPos.x;
        const dz = a.z - playerPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 36 * 36) continue;
        if (chosen.length < this.ceilingLights.length) {
          chosen.push({ idx: i, d2 });
          chosen.sort((u, v) => u.d2 - v.d2);
        } else if (d2 < chosen[chosen.length - 1].d2) {
          chosen[chosen.length - 1] = { idx: i, d2 };
          chosen.sort((u, v) => u.d2 - v.d2);
        }
      }

      const flickerBoost = entityProximity > 0.35 ? entityProximity : 0;
      const alarmPulse = alarmActive ? (Math.sin(timeMs * 0.014) > 0 ? 1.1 : 0.2) : 1.0;

      for (let i = 0; i < this.ceilingLights.length; i++) {
        const light = this.ceilingLights[i];
        if (i < chosen.length) {
          const anchor = this.lightAnchorCells[chosen[i].idx];
          light.position.set(
            anchor.x,
            PROCEDURAL_LEVEL0_CONFIG.wallHeightMeters - 0.25,
            anchor.z
          );

          if (blackoutActive) {
            light.color.setHex(0xd9352b);
            light.intensity = i === 0 && Math.sin(timeMs * 0.016) > 0.75 ? 2.2 : 0.05;
          } else if (alarmActive || anchor.isRed) {
            light.color.setHex(0xe33a30);
            light.intensity = 10.5 * alarmPulse;
          } else {
            light.color.setHex(0xffeec2);
            const wave = Math.sin(timeMs * 0.009 + anchor.x * 1.7 + anchor.z * 2.3);
            const harshFlicker =
              flickerBoost > 0 && Math.sin(timeMs * 0.025 + i * 3.1) > 0.55 - flickerBoost * 0.35
                ? 0.22
                : 1.0;
            const subtleHum = i % 3 === 0 && wave > 0.96 ? 0.55 : 1.0;
            light.intensity = 12.2 * harshFlicker * subtleHum;
          }
        } else {
          light.intensity = 0;
        }
      }
    }
  }

  public resolvePlayerCollision(pos: THREE.Vector3, radius: number): void {
    const cs = this.level.cellSize;
    const half = (this.level.size * cs) / 2;
    const g = worldToGrid(pos.x, pos.z, this.level.size, cs);

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = g.gx + dx;
        const nz = g.gz + dz;
        const cellIdx = nz * this.level.size + nx;
        const closedDoor = this.closedDoorCellSet.has(cellIdx);
        if (isCellWalkable(this.level.grid, this.level.size, nx, nz) && !closedDoor) continue;

        let minX: number;
        let maxX: number;
        let minZ: number;
        let maxZ: number;
        const isPillar =
          nx >= 0 &&
          nz >= 0 &&
          nx < this.level.size &&
          nz < this.level.size &&
          this.level.grid[cellIdx] === CellType.Pillar;

        const cx = (nx + 0.5) * cs - half;
        const cz = (nz + 0.5) * cs - half;
        if (closedDoor) {
          const doorObj = this.doors.find((d) => d.placement.gx === nx && d.placement.gz === nz);
          if (doorObj && doorObj.placement.axis === 'z') {
            minX = cx - 0.22;
            maxX = cx + 0.22;
            minZ = cz - cs * 0.5;
            maxZ = cz + cs * 0.5;
          } else {
            minX = cx - cs * 0.5;
            maxX = cx + cs * 0.5;
            minZ = cz - 0.22;
            maxZ = cz + 0.22;
          }
        } else if (isPillar) {
          const halfP = cs * 0.17;
          minX = cx - halfP;
          maxX = cx + halfP;
          minZ = cz - halfP;
          maxZ = cz + halfP;
        } else {
          const halfC = cs * 0.5;
          minX = cx - halfC;
          maxX = cx + halfC;
          minZ = cz - halfC;
          maxZ = cz + halfC;
        }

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
            const penLeft = Math.abs(pos.x - minX);
            const penRight = Math.abs(maxX - pos.x);
            const penTop = Math.abs(pos.z - minZ);
            const penBottom = Math.abs(maxZ - pos.z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);
            if (minPen === penLeft) pos.x = minX - radius;
            else if (minPen === penRight) pos.x = maxX + radius;
            else if (minPen === penTop) pos.z = minZ - radius;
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
