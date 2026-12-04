export type LevelMode =
  | 'procedural_level0'
  | 'poolrooms_level37'
  | 'glb_level0'
  | 'poolrooms_preview';

export interface LevelDefinition {
  id: LevelMode;
  filename: string;
  modelPath: string;
  preview: string;
  playable: boolean;
}

export const LEVEL_DEFINITIONS: Record<LevelMode, LevelDefinition> = {
  procedural_level0: {
    id: 'procedural_level0',
    filename: 'Procedural Level 0 (48x48) -> Poolrooms',
    modelPath: '',
    preview: '/assets/previews/Level0_topdown.png',
    playable: true,
  },
  poolrooms_level37: {
    id: 'poolrooms_level37',
    filename: 'Poolrooms Level 37 (Expanded)',
    modelPath: '',
    preview: '/assets/previews/Poolrooms_topdown.png',
    playable: true,
  },
  glb_level0: {
    id: 'glb_level0',
    filename: 'Backrooms_Level0_Environment.glb',
    modelPath: '/assets/models/Backrooms_Level0_Environment.glb',
    preview: '/assets/previews/Level0_topdown.png',
    playable: true,
  },
  poolrooms_preview: {
    id: 'poolrooms_preview',
    filename: 'Poolrooms_Environment.glb',
    modelPath: '/assets/models/Poolrooms_Environment.glb',
    preview: '/assets/previews/Poolrooms_topdown.png',
    playable: true,
  },
};

export const POOLROOMS_INTERIOR_CONFIG = {
  spawn: { x: 0, y: 0, z: -4.5 },
  initialYaw: Math.PI,
  ceilingLights: [
    { x: -4.2, z: -3.2, intensity: 16 },
    { x: 4.2, z: -3.2, intensity: 16 },
    { x: -4.2, z: 2.8, intensity: 16 },
    { x: 4.2, z: 2.8, intensity: 16 },
  ],
  poolGlow: { x: 0, y: 0.45, z: 1.85, color: 0x6ce5dd, intensity: 7 },
} as const;

export const PLAYER_CONFIG = {
  walkSpeed: 3.1,
  sprintSpeed: 5.2,
  radius: 0.34,
  colliderStartY: 0.34,
  colliderEndY: 1.34,
  eyeHeight: 1.65,
  glbEyeOffset: 0.28,
  staminaMax: 100,
  staminaDrainPerSec: 18,
  staminaRegenPerSec: 13,
  staminaRegenDelaySec: 1.4,
  almondWaterStaminaRestore: 60,
  flashlightDefaultSeconds: 260,
  flashlightPickupSeconds: 120,
  gravity: 22,
  maxDeltaSeconds: 0.05,
  maxCollisionStepMeters: 0.1,
  collisionSolverIterations: 4,
  fallResetY: -5,
  groundAcceleration: 18,
  airAcceleration: 5,
} as const;

export const PROCEDURAL_LEVEL0_CONFIG = {
  gridSize: 48,
  cellSizeMeters: 4.0,
  wallHeightMeters: 3.15,
  chunkSizeCells: 8,
  powerCellsRequired: 3,
  minStartExitDistanceMeters: 105,
  minPowerCellSpacingMeters: 38,
  batteryPickupCount: 8,
  almondWaterPickupCount: 7,
  doorCount: 10,
  buttonCount: 5,
  pickupInteractRadius: 2.35,
  doorInteractRadius: 2.5,
  buttonInteractRadius: 2.4,
  blackoutDurationSeconds: 11,
  alarmDurationSeconds: 9.5,
  exitHoldSeconds: 3.0,
  exitZoneRadius: 2.6,
  slideRideDurationSeconds: 3.4,
} as const;

export const POOLROOMS_LEVEL37_CONFIG = {
  gridSize: 32,
  cellSizeMeters: 4.5,
  wallHeightMeters: 4.2,
  chunkSizeCells: 8,
  buttonsRequired: 3,
  interactRadius: 2.5,
  slideDurationSeconds: 2.8,
  blackoutDurationSeconds: 9.0,
} as const;

export const LEVEL0_PROTOTYPE_CONFIG = {
  spawn: { x: -11.5, y: 0, z: -12.5 },
  exitPosition: { x: 12.0, y: 0, z: -12.4 },
  exitInteractRadius: 2.6,
  ceilingLights: [
    { x: -9, z: 8, intensity: 12 },
    { x: -1, z: 8, intensity: 15 },
    { x: 8, z: 8, intensity: 13 },
    { x: -8, z: -1, intensity: 12 },
    { x: 1, z: -1, intensity: 14 },
    { x: 9, z: -2, intensity: 12 },
    { x: -7, z: -10, intensity: 10 },
    { x: 6, z: -10, intensity: 12 },
  ],
} as const;
