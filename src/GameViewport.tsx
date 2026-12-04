import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { AudioManager } from './audio/AudioManager';
import { WandererEntity } from './entity/WandererEntity';
import { translate } from './localization/i18n';
import { ENTITY_CONFIG } from './settings/entityConfig';
import {
  LEVEL0_PROTOTYPE_CONFIG,
  LEVEL_DEFINITIONS,
  PLAYER_CONFIG,
  POOLROOMS_INTERIOR_CONFIG,
  POOLROOMS_LEVEL37_CONFIG,
  PROCEDURAL_LEVEL0_CONFIG,
  type LevelMode,
} from './settings/gameConfig';
import { QUALITY_PRESETS } from './settings/qualityConfig';
import type { GameSettings } from './settings/settingsStorage';
import GameHUD, { type HudSnapshot } from './ui/GameHUD';
import PauseMenu from './ui/PauseMenu';
import { Level0ProceduralScene } from './world/Level0ProceduralScene';
import { PoolroomsProceduralScene } from './world/PoolroomsProceduralScene';
import { generateLevel0, gridToWorld } from './world/ProceduralGenerator';

interface GameViewportProps {
  mode: LevelMode;
  seed: string;
  initialElapsed?: number;
  settings: GameSettings;
  forceLandscape: boolean;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
  onAdvanceToPoolrooms: (elapsedSeconds: number) => void;
  onMatchEnd: (result: { victory: boolean; durationSeconds: number; cellsInserted: number }) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export default function GameViewport({
  mode,
  seed,
  initialElapsed = 0,
  settings,
  forceLandscape,
  onOpenSettings,
  onExitToMenu,
  onAdvanceToPoolrooms,
  onMatchEnd,
}: GameViewportProps) {
  const isProceduralLevel0 = mode === 'procedural_level0';
  const isPoolrooms37 = mode === 'poolrooms_level37';
  const isPoolroomsPreview = mode === 'poolrooms_preview';
  const levelDef = LEVEL_DEFINITIONS[mode];

  const hostRef = useRef<HTMLDivElement>(null);
  const joystickRef = useRef<HTMLDivElement>(null);
  const joyVector = useRef(new THREE.Vector2());
  const sprintRef = useRef(false);
  const flashlightRef = useRef(!isPoolrooms37 && !isPoolroomsPreview);
  const interactRef = useRef(false);
  const pausedRef = useRef(false);
  const endedRef = useRef(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const forceLandscapeRef = useRef(forceLandscape);
  forceLandscapeRef.current = forceLandscape;

  const joystickPointerIdRef = useRef<number | null>(null);
  const joystickRectRef = useRef<DOMRect | null>(null);

  const flashlightToggleRef = useRef<() => void>(() => {});
  const audioStarterRef = useRef<() => void>(() => {});
  const audioManagerRef = useRef<AudioManager | null>(null);
  const onMatchEndRef = useRef(onMatchEnd);
  onMatchEndRef.current = onMatchEnd;
  const onAdvancePoolRef = useRef(onAdvanceToPoolrooms);
  onAdvancePoolRef.current = onAdvanceToPoolrooms;

  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  const [paused, setPaused] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [catchFade, setCatchFade] = useState(0);

  const [hud, setHud] = useState<HudSnapshot>({
    stamina: PLAYER_CONFIG.staminaMax,
    batteryPct: 100,
    flashlightOn: !isPoolrooms37 && !isPoolroomsPreview,
    cellsCollected: 0,
    cellsInserted: 0,
    exitUnlocked: false,
    poolButtonsPressed: 0,
    interactPromptKey: null,
    toastText: null,
    dangerProximity: 0,
    alarmActive: false,
    blackoutActive: false,
    slidingTextKey: null,
    fps: 0,
    playerX: 0,
    playerZ: 0,
    entityState: 'none',
    entityDist: 999,
  });

  useEffect(() => {
    audioManagerRef.current?.setVolumes(settings.masterVolume, settings.ambientVolume);
  }, [settings.masterVolume, settings.ambientVolume]);

  useEffect(() => {
    audioManagerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let glbModel: THREE.Object3D | null = null;
    let octreeWorld: Octree | null = null;
    let glbExitGroup: THREE.Group | null = null;
    let procScene: Level0ProceduralScene | null = null;
    let poolScene: PoolroomsProceduralScene | null = null;
    let wanderer: WandererEntity | null = null;

    const audio = new AudioManager();
    audio.setVolumes(settingsRef.current.masterVolume, settingsRef.current.ambientVolume);
    audioManagerRef.current = audio;
    audioStarterRef.current = () => audio.start();

    const isSoftwareGl = detectSoftwareWebGL();
    const initialQuality = QUALITY_PRESETS[settingsRef.current.quality];
    const poolTheme = isPoolrooms37 || isPoolroomsPreview;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(poolTheme ? '#162527' : '#14120b');
    scene.fog = new THREE.FogExp2(
      poolTheme ? '#203235' : '#262115',
      poolTheme ? 0.021 : initialQuality.fogDensity * 1.1
    );

    const camera = new THREE.PerspectiveCamera(settingsRef.current.fov, 1, 0.05, 160);
    camera.rotation.order = 'YXZ';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && initialQuality.antialias,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setErrorText(translate(settingsRef.current.language, 'status.webglError'));
      setLoading(false);
      return;
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setErrorText(translate(settingsRef.current.language, 'status.webglError'));
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const applyRendererScale = () => {
      const q = QUALITY_PRESETS[settingsRef.current.quality];
      const baseDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, q.maxPixelRatio);
      renderer.setPixelRatio(Math.max(0.55, baseDpr * q.resolutionScale));
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      if (camera.fov !== settingsRef.current.fov) {
        camera.fov = settingsRef.current.fov;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = poolTheme ? 1.12 : 0.96;
    renderer.shadowMap.enabled = !isSoftwareGl && initialQuality.flashlightShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    applyRendererScale();
    host.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(
      poolTheme ? 0xd9f1f0 : 0xd0c392,
      poolTheme ? 0x1b3336 : 0x1c180e,
      poolTheme ? 0.62 : 0.25
    );
    const ambLight = new THREE.AmbientLight(poolTheme ? 0xd8f5f3 : 0xffe5a8, poolTheme ? 0.28 : 0.07);
    scene.add(hemiLight, ambLight);

    const flashlight = new THREE.SpotLight(0xfff1cf, 95, 28, Math.PI / 7.2, 0.52, 1.4);
    flashlight.position.set(0, 0, 0);
    flashlight.target.position.set(0, 0, -1);
    camera.add(flashlight);
    camera.add(flashlight.target);
    flashlight.visible = flashlightRef.current;
    scene.add(camera);

    const playerPos = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const _stepVec = new THREE.Vector3();
    const _pushVec = new THREE.Vector3();
    const _eyeOffset = new THREE.Vector3(0, PLAYER_CONFIG.glbEyeOffset, 0);

    const glbSpawnCfg = isPoolroomsPreview
      ? POOLROOMS_INTERIOR_CONFIG.spawn
      : LEVEL0_PROTOTYPE_CONFIG.spawn;
    const glbSpawn = new THREE.Vector3(glbSpawnCfg.x, glbSpawnCfg.y, glbSpawnCfg.z);
    const glbExitPos = new THREE.Vector3(
      LEVEL0_PROTOTYPE_CONFIG.exitPosition.x,
      LEVEL0_PROTOTYPE_CONFIG.exitPosition.y,
      LEVEL0_PROTOTYPE_CONFIG.exitPosition.z
    );
    const glbExitCenter = new THREE.Vector3(glbExitPos.x, glbExitPos.y + 1, glbExitPos.z);

    let playerCollider: Capsule | null = null;
    let yaw: number = isPoolroomsPreview ? POOLROOMS_INTERIOR_CONFIG.initialYaw : 0.1;
    let pitch = 0;
    let onFloor = false;
    let stamina: number = PLAYER_CONFIG.staminaMax;
    let regenCooldown = 0;
    let batterySeconds: number = PLAYER_CONFIG.flashlightDefaultSeconds;
    let cellsCarried = 0;
    let cellsInserted = 0;
    let poolButtonsPressed = 0;
    let exitUnlocked = false;
    let matchElapsed = initialElapsed;
    let headBobPhase = 0;
    let footstepClock = 0;
    let hudSyncClock = 0;
    let fpsAccumulator = 0;
    let fpsFrames = 0;
    let currentFps = 0;
    let toastMessage: string | null = null;
    let toastTimer = 0;
    let catchFadeTimer = -1;
    let blackoutTimer = 0;
    let alarmTimer = 0;
    let level0SlideTimer = -1;
    let poolSlideTimer = -1;
    const poolSlideFrom = new THREE.Vector3();
    const poolSlideTo = new THREE.Vector3();
    let poolSlideTargetYaw = 0;
    let levelHash = '';

    const showToast = (key: string, params?: Record<string, string | number>) => {
      toastMessage = translate(settingsRef.current.language, key, params);
      toastTimer = 3.2;
    };

    const glbCeilingLights: THREE.PointLight[] = [];

    if (isProceduralLevel0) {
      const generated = generateLevel0(seed);
      levelHash = generated.hash;
      procScene = new Level0ProceduralScene(generated, renderer, initialQuality);
      scene.add(procScene.root);

      const startWorld = gridToWorld(
        generated.start.gx,
        generated.start.gz,
        generated.size,
        generated.cellSize
      );
      playerPos.set(startWorld.x, PLAYER_CONFIG.eyeHeight, startWorld.z);
      camera.position.copy(playerPos);

      wanderer = new WandererEntity(
        generated.grid,
        generated.size,
        generated.cellSize,
        generated.entitySpawn,
        generated.patrolWaypoints
      );
      scene.add(wanderer.group);

      if (!isSoftwareGl) renderer.compile(scene, camera);
      setLoading(false);
    } else if (isPoolrooms37) {
      poolScene = new PoolroomsProceduralScene(seed, renderer, initialQuality);
      scene.add(poolScene.root);
      playerPos.set(poolScene.startWorldPos.x, PLAYER_CONFIG.eyeHeight, poolScene.startWorldPos.z);
      camera.position.copy(playerPos);
      if (!isSoftwareGl) renderer.compile(scene, camera);
      setLoading(false);
    } else {
      if (isPoolroomsPreview) {
        for (const cfg of POOLROOMS_INTERIOR_CONFIG.ceilingLights) {
          const light = new THREE.PointLight(0xeefcfb, cfg.intensity, 14, 1.8);
          light.position.set(cfg.x, 3.3, cfg.z);
          scene.add(light);
          glbCeilingLights.push(light);
        }
        const poolGlow = new THREE.PointLight(
          POOLROOMS_INTERIOR_CONFIG.poolGlow.color,
          POOLROOMS_INTERIOR_CONFIG.poolGlow.intensity,
          12,
          1.7
        );
        poolGlow.position.set(
          POOLROOMS_INTERIOR_CONFIG.poolGlow.x,
          POOLROOMS_INTERIOR_CONFIG.poolGlow.y,
          POOLROOMS_INTERIOR_CONFIG.poolGlow.z
        );
        scene.add(poolGlow);
      } else {
        for (const cfg of LEVEL0_PROTOTYPE_CONFIG.ceilingLights) {
          const light = new THREE.PointLight(0xffe9a8, cfg.intensity, 10, 2);
          light.position.set(cfg.x, 2.65, cfg.z);
          scene.add(light);
          glbCeilingLights.push(light);
        }
      }

      const loader = new GLTFLoader();
      loader.load(
        levelDef.modelPath,
        (gltf) => {
          if (disposed) {
            gltf.scene.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (mesh.isMesh) mesh.geometry?.dispose();
            });
            return;
          }
          glbModel = gltf.scene;
          glbModel.updateMatrixWorld(true);
          scene.add(glbModel);

          octreeWorld = new Octree().fromGraphNode(glbModel);
          playerCollider = new Capsule(
            new THREE.Vector3(glbSpawn.x, PLAYER_CONFIG.colliderStartY, glbSpawn.z),
            new THREE.Vector3(glbSpawn.x, PLAYER_CONFIG.colliderEndY, glbSpawn.z),
            PLAYER_CONFIG.radius
          );
          camera.position.set(
            glbSpawn.x,
            PLAYER_CONFIG.colliderEndY + PLAYER_CONFIG.glbEyeOffset,
            glbSpawn.z
          );
          camera.rotation.set(pitch, yaw, 0, 'YXZ');

          if (!isPoolroomsPreview) {
            glbExitGroup = new THREE.Group();
            const frameMaterial = new THREE.MeshStandardMaterial({
              color: 0xb4d98a,
              emissive: 0x76c85b,
              emissiveIntensity: 2.2,
              metalness: 0.15,
              roughness: 0.28,
            });
            const postGeo = new THREE.BoxGeometry(0.16, 2.25, 0.18);
            const leftPost = new THREE.Mesh(postGeo, frameMaterial);
            leftPost.position.set(-0.58, 1.13, 0);
            const rightPost = new THREE.Mesh(postGeo, frameMaterial);
            rightPost.position.set(0.58, 1.13, 0);
            const header = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.18), frameMaterial);
            header.position.set(0, 2.22, 0);
            const portal = new THREE.Mesh(
              new THREE.PlaneGeometry(1.02, 2.02),
              new THREE.MeshBasicMaterial({
                color: 0xa9efb4,
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
              })
            );
            portal.position.set(0, 1.08, -0.015);
            const exitLight = new THREE.PointLight(0x8deba0, 5, 8, 2);
            exitLight.position.set(0, 1.5, 0.6);
            glbExitGroup.add(leftPost, rightPost, header, portal, exitLight);
            glbExitGroup.position.copy(glbExitPos);
            scene.add(glbExitGroup);
          }

          if (!isSoftwareGl) renderer.compile(scene, camera);
          setLoading(false);
        },
        undefined,
        (loadErr) => {
          if (disposed) return;
          console.error('GLB load failed:', loadErr);
          setErrorText(translate(settingsRef.current.language, 'status.assetError'));
          setLoading(false);
        }
      );
    }

    let lookPointerId: number | null = null;
    let lastLookX = 0;
    let lastLookY = 0;
    let mouseLook = false;
    const keys = new Set<string>();

    function toggleFlashlight() {
      if (batterySeconds <= 0) return;
      flashlightRef.current = !flashlightRef.current;
      flashlight.visible = flashlightRef.current;
      audio.playFlashlightClick();
    }
    flashlightToggleRef.current = toggleFlashlight;

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyE', 'Escape', 'F3'].includes(
          event.code
        )
      ) {
        event.preventDefault();
      }
      if (event.code === 'F3' && !event.repeat) {
        setShowDebug((v) => !v);
        return;
      }
      if (event.code === 'Escape' && !endedRef.current && catchFadeTimer < 0 && level0SlideTimer < 0) {
        const next = !pausedRef.current;
        pausedRef.current = next;
        setPaused(next);
        if (next && document.pointerLockElement) document.exitPointerLock();
        audio.start();
        return;
      }
      if (pausedRef.current || endedRef.current || catchFadeTimer >= 0 || level0SlideTimer >= 0) return;
      if (event.code === 'KeyF' && !event.repeat) toggleFlashlight();
      if (event.code === 'KeyE' && !event.repeat) interactRef.current = true;
      keys.add(event.code);
      if (event.code.startsWith('Shift')) sprintRef.current = true;
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
      if (event.code.startsWith('Shift')) sprintRef.current = false;
    };

    const onMouseMove = (event: MouseEvent) => {
      if (
        (document.pointerLockElement !== renderer.domElement && !mouseLook) ||
        pausedRef.current ||
        endedRef.current ||
        catchFadeTimer >= 0
      ) {
        return;
      }
      const sens = 0.0022 * settingsRef.current.mouseSensitivity;
      yaw -= event.movementX * sens;
      pitch -= event.movementY * sens;
      pitch = THREE.MathUtils.clamp(pitch, -1.38, 1.38);
    };

    const onMouseLookDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && !pausedRef.current && !endedRef.current) {
        mouseLook = true;
      }
    };

    const onMouseLookUp = () => {
      if (document.pointerLockElement !== renderer.domElement) mouseLook = false;
    };

    const onWindowBlur = () => {
      keys.clear();
      sprintRef.current = false;
      setSprinting(false);
      mouseLook = false;
      lookPointerId = null;
      joystickPointerIdRef.current = null;
      joyVector.current.set(0, 0);
      const knob = joystickRef.current?.querySelector<HTMLElement>('.joystick-knob');
      if (knob) knob.style.transform = 'translate(0, 0)';
    };

    const onCanvasClick = () => {
      if (endedRef.current) return;
      audio.start();
      if (
        !pausedRef.current &&
        document.pointerLockElement !== renderer.domElement &&
        matchMedia('(pointer:fine)').matches
      ) {
        try {
          void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {
            mouseLook = true;
          });
        } catch {
          // drag fallback works
        }
      }
    };

    const onTouchLookDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || pausedRef.current || endedRef.current) return;
      if (lookPointerId !== null) return;
      const target = event.target as HTMLElement;
      if (target.closest('.touch-action') || target.closest('.joystick-base')) return;
      const stageX = forceLandscapeRef.current ? event.clientY : event.clientX;
      const stageW = host.clientWidth;
      if (stageX < stageW * 0.34) return;
      lookPointerId = event.pointerId;
      try {
        host.setPointerCapture(event.pointerId);
      } catch {
        // ignore if unsupported
      }
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      audio.start();
    };

    const onTouchLookMove = (event: PointerEvent) => {
      if (event.pointerId !== lookPointerId || pausedRef.current || endedRef.current) return;
      const rawDx = event.clientX - lastLookX;
      const rawDy = event.clientY - lastLookY;
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      const dx = forceLandscapeRef.current ? rawDy : rawDx;
      const dy = forceLandscapeRef.current ? -rawDx : rawDy;
      const sens = 0.0055 * settingsRef.current.touchSensitivity;
      yaw -= dx * sens;
      pitch -= dy * (sens * 0.85);
      pitch = THREE.MathUtils.clamp(pitch, -1.38, 1.38);
      event.preventDefault();
    };

    const onTouchLookUp = (event: PointerEvent) => {
      if (event.pointerId === lookPointerId) lookPointerId = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('pointerdown', onMouseLookDown);
    window.addEventListener('pointerup', onMouseLookUp);
    window.addEventListener('blur', onWindowBlur);
    renderer.domElement.addEventListener('click', onCanvasClick);
    host.addEventListener('pointerdown', onTouchLookDown);
    host.addEventListener('pointermove', onTouchLookMove, { passive: false });
    host.addEventListener('pointerup', onTouchLookUp);
    host.addEventListener('pointercancel', onTouchLookUp);

    const observer = new ResizeObserver(applyRendererScale);
    observer.observe(host);

    let lastTime = 0;
    let lastQualityKey = settingsRef.current.quality;
    let lastFov = settingsRef.current.fov;

    const animate = (time: number) => {
      if (disposed) return;
      frame = requestAnimationFrame(animate);
      const delta = Math.min((time - (lastTime || time)) / 1000, PLAYER_CONFIG.maxDeltaSeconds);
      lastTime = time;

      if (lastQualityKey !== settingsRef.current.quality || lastFov !== settingsRef.current.fov) {
        lastQualityKey = settingsRef.current.quality;
        lastFov = settingsRef.current.fov;
        applyRendererScale();
        if (!poolTheme && scene.fog instanceof THREE.FogExp2) {
          scene.fog.density = QUALITY_PRESETS[lastQualityKey].fogDensity * 1.1;
        }
      }

      fpsAccumulator += delta;
      fpsFrames++;
      if (fpsAccumulator >= 0.5) {
        currentFps = Math.round(fpsFrames / fpsAccumulator);
        fpsAccumulator = 0;
        fpsFrames = 0;
      }

      if (toastTimer > 0) {
        toastTimer -= delta;
        if (toastTimer <= 0) toastMessage = null;
      }
      if (blackoutTimer > 0) blackoutTimer = Math.max(0, blackoutTimer - delta);
      if (alarmTimer > 0) alarmTimer = Math.max(0, alarmTimer - delta);

      // Blackout dims global ambient & fog dramatically
      if (isProceduralLevel0 || isPoolrooms37) {
        const isBlackout = blackoutTimer > 0;
        hemiLight.intensity = isBlackout ? 0.03 : poolTheme ? 0.62 : 0.25;
        ambLight.intensity = isBlackout ? 0.01 : poolTheme ? 0.28 : 0.07;
      }

      // Level 0 Exit Slide Ride -> transitions straight into Poolrooms Level 37!
      if (level0SlideTimer >= 0 && !endedRef.current && procScene) {
        level0SlideTimer += delta;
        const progress = Math.min(
          1,
          level0SlideTimer / PROCEDURAL_LEVEL0_CONFIG.slideRideDurationSeconds
        );
        camera.position.set(
          procScene.exitWorldPos.x + Math.sin(progress * Math.PI * 3) * 0.14,
          1.4 - progress * 4.5,
          procScene.exitWorldPos.z - progress * 5.2
        );
        camera.rotation.set(-0.48, Math.sin(progress * 6) * 0.12, Math.sin(progress * 8) * 0.08, 'YXZ');
        camera.fov = settingsRef.current.fov + 14 * Math.sin(progress * Math.PI);
        camera.updateProjectionMatrix();
        setCatchFade(Math.max(0, (progress - 0.68) / 0.32));
        setHud((prev) => ({ ...prev, slidingTextKey: 'hud.slidingToPoolrooms' }));

        if (progress >= 1) {
          endedRef.current = true;
          pausedRef.current = true;
          if (document.pointerLockElement) document.exitPointerLock();
          onAdvancePoolRef.current(matchElapsed);
        }
        renderer.render(scene, camera);
        return;
      }

      // In-Poolrooms Water Slide Ride!
      if (poolSlideTimer >= 0 && poolScene) {
        poolSlideTimer += delta;
        const progress = Math.min(1, poolSlideTimer / POOLROOMS_LEVEL37_CONFIG.slideDurationSeconds);
        playerPos.lerpVectors(poolSlideFrom, poolSlideTo, progress);
        const dropArc = Math.sin(progress * Math.PI) * 1.1;
        camera.position.set(playerPos.x, PLAYER_CONFIG.eyeHeight + 0.8 - dropArc, playerPos.z);
        camera.rotation.set(-0.32, poolSlideTargetYaw, Math.sin(progress * 7) * 0.1, 'YXZ');
        camera.fov = settingsRef.current.fov + 12 * Math.sin(progress * Math.PI);
        camera.updateProjectionMatrix();
        poolScene.update(playerPos, time, poolButtonsPressed, exitUnlocked, blackoutTimer > 0);
        if (progress >= 1) {
          poolSlideTimer = -1;
          playerPos.copy(poolSlideTo);
          playerPos.y = PLAYER_CONFIG.eyeHeight;
          yaw = poolSlideTargetYaw;
          pitch = 0;
          camera.fov = settingsRef.current.fov;
          camera.updateProjectionMatrix();
          audio.playWaterFootstep(true);
        }
        renderer.render(scene, camera);
        return;
      }

      if (catchFadeTimer >= 0 && !endedRef.current) {
        catchFadeTimer += delta;
        const fadeNorm = Math.min(1, catchFadeTimer / 1.15);
        setCatchFade(fadeNorm);
        if (catchFadeTimer >= 1.25) {
          endedRef.current = true;
          pausedRef.current = true;
          if (document.pointerLockElement) document.exitPointerLock();
          onMatchEndRef.current({
            victory: false,
            durationSeconds: matchElapsed,
            cellsInserted,
          });
        }
        renderer.render(scene, camera);
        return;
      }

      let nearestPromptKey: string | null = null;
      let dangerProximity = 0;
      let entityState: HudSnapshot['entityState'] = 'none';
      let entityDist = 999;

      if (!pausedRef.current && !endedRef.current) {
        matchElapsed += delta;

        const inputX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + joyVector.current.x;
        const inputZ = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0) + joyVector.current.y;
        direction.set(inputX, 0, inputZ);
        const hasMoveInput = direction.lengthSq() > 0.01;
        if (direction.lengthSq() > 1) direction.normalize();

        const wantsSprint = sprintRef.current && hasMoveInput && stamina > 1;
        if (isProceduralLevel0 || isPoolrooms37) {
          if (wantsSprint) {
            stamina = Math.max(0, stamina - PLAYER_CONFIG.staminaDrainPerSec * delta);
            regenCooldown = PLAYER_CONFIG.staminaRegenDelaySec;
          } else {
            if (regenCooldown > 0) regenCooldown = Math.max(0, regenCooldown - delta);
            else stamina = Math.min(PLAYER_CONFIG.staminaMax, stamina + PLAYER_CONFIG.staminaRegenPerSec * delta);
          }
        }

        // Exact Three.js right-handed Y-yaw basis
        forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));
        const activeSpeed = wantsSprint ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed;
        const desiredX = (right.x * direction.x + forward.x * -direction.z) * activeSpeed;
        const desiredZ = (right.z * direction.x + forward.z * -direction.z) * activeSpeed;

        if (isProceduralLevel0 && procScene) {
          velocity.x = THREE.MathUtils.damp(velocity.x, desiredX, PLAYER_CONFIG.groundAcceleration, delta);
          velocity.z = THREE.MathUtils.damp(velocity.z, desiredZ, PLAYER_CONFIG.groundAcceleration, delta);

          const moveX = velocity.x * delta;
          const moveZ = velocity.z * delta;
          const dist = Math.hypot(moveX, moveZ);
          const substeps = Math.max(1, Math.min(6, Math.ceil(dist / PLAYER_CONFIG.maxCollisionStepMeters)));
          for (let s = 0; s < substeps; s++) {
            playerPos.x += moveX / substeps;
            playerPos.z += moveZ / substeps;
            procScene.resolvePlayerCollision(playerPos, PLAYER_CONFIG.radius);
          }
          onFloor = true;
          procScene.updateDoors(delta);

          const horizSpeed = Math.hypot(velocity.x, velocity.z);
          let bobOffset = 0;
          if (settingsRef.current.headBob && horizSpeed > 0.35) {
            headBobPhase += delta * (wantsSprint ? 12.5 : 8.2);
            bobOffset = Math.sin(headBobPhase) * (wantsSprint ? 0.042 : 0.024);
          }
          camera.position.set(playerPos.x, PLAYER_CONFIG.eyeHeight + bobOffset, playerPos.z);
          camera.rotation.set(pitch, yaw, 0, 'YXZ');

          if (horizSpeed > 0.45) {
            footstepClock += delta;
            const interval = wantsSprint ? 0.32 : 0.48;
            if (footstepClock >= interval) {
              footstepClock = 0;
              audio.playFootstep(wantsSprint);
              wanderer?.reportNoise(
                playerPos.x,
                playerPos.z,
                wantsSprint ? ENTITY_CONFIG.hearing.sprintNoiseRadius : ENTITY_CONFIG.hearing.walkNoiseRadius
              );
            }
          } else {
            footstepClock = 0;
          }

          // 1. Pickups
          for (const item of procScene.pickups) {
            if (item.collected) continue;
            const d = Math.hypot(playerPos.x - item.placement.x, playerPos.z - item.placement.z);
            if (d <= PROCEDURAL_LEVEL0_CONFIG.pickupInteractRadius) {
              nearestPromptKey =
                item.placement.kind === 'power_cell'
                  ? 'hud.interactPowerCell'
                  : item.placement.kind === 'battery'
                    ? 'hud.interactBattery'
                    : 'hud.interactAlmondWater';

              if (interactRef.current) {
                item.collected = true;
                item.group.visible = false;
                audio.playPickup();
                wanderer?.reportNoise(playerPos.x, playerPos.z, ENTITY_CONFIG.hearing.pickupNoiseRadius);

                if (item.placement.kind === 'power_cell') {
                  cellsCarried++;
                  showToast('hud.pickedPowerCell');
                } else if (item.placement.kind === 'battery') {
                  batterySeconds = Math.min(
                    PLAYER_CONFIG.flashlightDefaultSeconds,
                    batterySeconds + PLAYER_CONFIG.flashlightPickupSeconds
                  );
                  showToast('hud.pickedBattery');
                } else {
                  stamina = Math.min(PLAYER_CONFIG.staminaMax, stamina + PLAYER_CONFIG.almondWaterStaminaRestore);
                  showToast('hud.pickedAlmondWater');
                }
                interactRef.current = false;
              }
              break;
            }
          }

          // 2. Interactive Doors
          if (!nearestPromptKey) {
            for (const door of procScene.doors) {
              const d = Math.hypot(playerPos.x - door.placement.x, playerPos.z - door.placement.z);
              if (d <= PROCEDURAL_LEVEL0_CONFIG.doorInteractRadius) {
                nearestPromptKey = door.locked
                  ? 'hud.interactDoorLocked'
                  : door.isOpen
                    ? 'hud.interactDoorClose'
                    : 'hud.interactDoorOpen';

                if (interactRef.current) {
                  const res = procScene.toggleDoor(door);
                  audio.playDoorSound(res === 'opened', res === 'locked');
                  if (res !== 'locked') {
                    wanderer?.reportNoise(playerPos.x, playerPos.z, ENTITY_CONFIG.hearing.interactNoiseRadius);
                  }
                  interactRef.current = false;
                }
                break;
              }
            }
          }

          // 3. Sudden-Event Wall Buttons
          if (!nearestPromptKey) {
            for (const btn of procScene.buttons) {
              if (btn.pressed) continue;
              const d = Math.hypot(playerPos.x - btn.placement.x, playerPos.z - btn.placement.z);
              if (d <= PROCEDURAL_LEVEL0_CONFIG.buttonInteractRadius) {
                nearestPromptKey = 'hud.interactButton';
                if (interactRef.current) {
                  procScene.pressButton(btn);
                  audio.playButtonClick();

                  if (btn.placement.eventKind === 'blackout') {
                    blackoutTimer = PROCEDURAL_LEVEL0_CONFIG.blackoutDurationSeconds;
                    audio.playBlackout();
                    showToast('hud.eventBlackout');
                  } else if (btn.placement.eventKind === 'red_alarm') {
                    alarmTimer = PROCEDURAL_LEVEL0_CONFIG.alarmDurationSeconds;
                    audio.playAlarmKlaxon();
                    wanderer?.triggerSurge(btn.placement.x, btn.placement.z);
                    showToast('hud.eventRedAlarm');
                  } else if (btn.placement.eventKind === 'unlock_doors') {
                    procScene.unlockAllDoors();
                    audio.playExitPowered();
                    showToast('hud.eventUnlockDoors');
                  } else {
                    audio.playChaseStinger();
                    wanderer?.triggerSurge(playerPos.x, playerPos.z);
                    showToast('hud.eventSurge');
                  }
                  interactRef.current = false;
                }
                break;
              }
            }
          }

          // 4. Exit Panel & Slide Gate to Poolrooms
          const distToExit = Math.hypot(
            playerPos.x - procScene.exitWorldPos.x,
            playerPos.z - procScene.exitWorldPos.z
          );
          if (!exitUnlocked && distToExit <= PROCEDURAL_LEVEL0_CONFIG.exitZoneRadius + 0.6 && cellsCarried > cellsInserted) {
            nearestPromptKey = 'hud.interactExitInsert';
            if (interactRef.current) {
              cellsInserted = cellsCarried;
              audio.playPickup();
              wanderer?.reportNoise(playerPos.x, playerPos.z, ENTITY_CONFIG.hearing.interactNoiseRadius);
              if (cellsInserted >= PROCEDURAL_LEVEL0_CONFIG.powerCellsRequired) {
                exitUnlocked = true;
                audio.playExitPowered();
                showToast('hud.exitUnlocked');
              }
              interactRef.current = false;
            }
          }

          if (exitUnlocked && distToExit <= PROCEDURAL_LEVEL0_CONFIG.exitZoneRadius) {
            nearestPromptKey = 'hud.interactEnterSlide';
            if (interactRef.current || distToExit <= 1.25) {
              level0SlideTimer = 0;
              audio.playSlideRide();
              interactRef.current = false;
            }
          }

          procScene.updateExitVisuals(cellsInserted, exitUnlocked, time);

          if (wanderer) {
            const tick = wanderer.update(
              delta,
              playerPos,
              flashlightRef.current,
              procScene.getClosedDoorCells()
            );
            dangerProximity = tick.proximityFactor;
            entityState = tick.state;
            entityDist = tick.distanceToPlayer;
            if (tick.startedChase) audio.playChaseStinger();
            if (tick.stepTriggered) audio.playEntityFootstep(tick.proximityFactor);
            if (tick.caughtPlayer) {
              catchFadeTimer = 0;
              audio.playChaseStinger();
            }
          }

          procScene.updateChunksAndLights(
            playerPos,
            time,
            dangerProximity,
            blackoutTimer > 0,
            alarmTimer > 0
          );
          audio.update(delta, dangerProximity);
        } else if (isPoolrooms37 && poolScene) {
          const inWater = poolScene.isInWater(playerPos.x, playerPos.z);
          const speedScale = inWater ? 0.78 : 1.0;

          velocity.x = THREE.MathUtils.damp(
            velocity.x,
            desiredX * speedScale,
            PLAYER_CONFIG.groundAcceleration,
            delta
          );
          velocity.z = THREE.MathUtils.damp(
            velocity.z,
            desiredZ * speedScale,
            PLAYER_CONFIG.groundAcceleration,
            delta
          );

          const moveX = velocity.x * delta;
          const moveZ = velocity.z * delta;
          const dist = Math.hypot(moveX, moveZ);
          const substeps = Math.max(1, Math.min(6, Math.ceil(dist / PLAYER_CONFIG.maxCollisionStepMeters)));
          for (let s = 0; s < substeps; s++) {
            playerPos.x += moveX / substeps;
            playerPos.z += moveZ / substeps;
            poolScene.resolvePlayerCollision(playerPos, PLAYER_CONFIG.radius);
          }

          const horizSpeed = Math.hypot(velocity.x, velocity.z);
          let bobOffset = 0;
          if (settingsRef.current.headBob && horizSpeed > 0.35) {
            headBobPhase += delta * (wantsSprint ? 11.5 : 7.8);
            bobOffset = Math.sin(headBobPhase) * (wantsSprint ? 0.038 : 0.022);
          }
          const wadeDip = inWater ? -0.14 : 0;
          camera.position.set(playerPos.x, PLAYER_CONFIG.eyeHeight + wadeDip + bobOffset, playerPos.z);
          camera.rotation.set(pitch, yaw, 0, 'YXZ');

          if (horizSpeed > 0.45) {
            footstepClock += delta;
            if (footstepClock >= (wantsSprint ? 0.33 : 0.49)) {
              footstepClock = 0;
              if (inWater) audio.playWaterFootstep(wantsSprint);
              else audio.playFootstep(wantsSprint);
            }
          } else {
            footstepClock = 0;
          }

          // Poolrooms pressure buttons
          for (const btn of poolScene.buttons) {
            if (btn.pressed) continue;
            const d = Math.hypot(playerPos.x - btn.x, playerPos.z - btn.z);
            if (d <= POOLROOMS_LEVEL37_CONFIG.interactRadius) {
              nearestPromptKey = 'hud.interactPoolButton';
              if (interactRef.current) {
                poolScene.pressButton(btn);
                poolButtonsPressed++;
                audio.playButtonClick();

                if (btn.eventKind === 'blackout') {
                  blackoutTimer = POOLROOMS_LEVEL37_CONFIG.blackoutDurationSeconds;
                  audio.playBlackout();
                  showToast('hud.eventBlackout');
                } else {
                  audio.playChaseStinger();
                  showToast('hud.eventPoolButton', { found: poolButtonsPressed });
                }

                if (poolButtonsPressed >= POOLROOMS_LEVEL37_CONFIG.buttonsRequired) {
                  exitUnlocked = true;
                  audio.playExitPowered();
                  showToast('hud.eventPoolExitOpen');
                }
                interactRef.current = false;
              }
              break;
            }
          }

          // Interactive Pool Slides
          if (!nearestPromptKey) {
            for (const slide of poolScene.slides) {
              const d = Math.hypot(playerPos.x - slide.entryPos.x, playerPos.z - slide.entryPos.z);
              if (d <= POOLROOMS_LEVEL37_CONFIG.interactRadius) {
                nearestPromptKey = 'hud.interactPoolSlide';
                if (interactRef.current) {
                  poolSlideTimer = 0;
                  poolSlideFrom.copy(slide.entryPos);
                  poolSlideTo.copy(slide.landingPos);
                  poolSlideTargetYaw = slide.landingYaw;
                  audio.playSlideRide();
                  interactRef.current = false;
                }
                break;
              }
            }
          }

          // Poolrooms Exit Gate
          const dExit = Math.hypot(
            playerPos.x - poolScene.exitWorldPos.x,
            playerPos.z - poolScene.exitWorldPos.z
          );
          if (exitUnlocked && dExit <= 2.6) {
            nearestPromptKey = 'hud.interactExitPrototype';
            if (interactRef.current || dExit <= 1.25) {
              endedRef.current = true;
              pausedRef.current = true;
              if (document.pointerLockElement) document.exitPointerLock();
              onMatchEndRef.current({
                victory: true,
                durationSeconds: matchElapsed,
                cellsInserted: poolButtonsPressed,
              });
            }
          }

          poolScene.update(playerPos, time, poolButtonsPressed, exitUnlocked, blackoutTimer > 0);
          audio.update(delta, 0);
        } else if (playerCollider && octreeWorld) {
          const acceleration = onFloor ? PLAYER_CONFIG.groundAcceleration : PLAYER_CONFIG.airAcceleration;
          velocity.x = THREE.MathUtils.damp(velocity.x, desiredX, acceleration, delta);
          velocity.z = THREE.MathUtils.damp(velocity.z, desiredZ, acceleration, delta);
          velocity.y -= PLAYER_CONFIG.gravity * delta;

          const moveX = velocity.x * delta;
          const moveY = velocity.y * delta;
          const moveZ = velocity.z * delta;
          const moveDist = Math.hypot(moveX, moveY, moveZ);
          const substeps = Math.max(1, Math.min(8, Math.ceil(moveDist / PLAYER_CONFIG.maxCollisionStepMeters)));

          onFloor = false;
          for (let s = 0; s < substeps; s++) {
            _stepVec.set(moveX / substeps, moveY / substeps, moveZ / substeps);
            playerCollider.translate(_stepVec);
            for (let i = 0; i < PLAYER_CONFIG.collisionSolverIterations; i++) {
              const collision = octreeWorld.capsuleIntersect(playerCollider);
              if (!collision) break;
              _pushVec.copy(collision.normal).multiplyScalar(collision.depth);
              playerCollider.translate(_pushVec);
              if (collision.normal.y > 0.5) {
                onFloor = true;
                velocity.y = Math.max(0, velocity.y);
              } else if (Math.abs(collision.normal.y) < 0.2) {
                const intoWall = velocity.dot(collision.normal);
                if (intoWall < 0) velocity.addScaledVector(collision.normal, -intoWall);
              }
            }
          }

          if (playerCollider.start.y < PLAYER_CONFIG.fallResetY) {
            playerCollider.start.set(glbSpawn.x, PLAYER_CONFIG.colliderStartY, glbSpawn.z);
            playerCollider.end.set(glbSpawn.x, PLAYER_CONFIG.colliderEndY, glbSpawn.z);
            velocity.set(0, 0, 0);
          }

          let bobOffset = 0;
          const horizSpeed = Math.hypot(velocity.x, velocity.z);
          if (settingsRef.current.headBob && horizSpeed > 0.4 && onFloor) {
            headBobPhase += delta * (wantsSprint ? 12 : 8);
            bobOffset = Math.sin(headBobPhase) * 0.025;
          }
          camera.position.copy(playerCollider.end).add(_eyeOffset);
          camera.position.y += bobOffset;
          camera.rotation.set(pitch, yaw, 0, 'YXZ');

          if (horizSpeed > 0.5 && onFloor) {
            footstepClock += delta;
            if (footstepClock >= (wantsSprint ? 0.31 : 0.47)) {
              footstepClock = 0;
              audio.playFootstep(wantsSprint);
            }
          } else {
            footstepClock = 0;
          }

          if (glbExitGroup && !isPoolroomsPreview) {
            const dExit = camera.position.distanceTo(glbExitCenter);
            if (dExit < LEVEL0_PROTOTYPE_CONFIG.exitInteractRadius) {
              nearestPromptKey = 'hud.interactExitPrototype';
              if (interactRef.current) {
                endedRef.current = true;
                pausedRef.current = true;
                if (document.pointerLockElement) document.exitPointerLock();
                onMatchEndRef.current({
                  victory: true,
                  durationSeconds: matchElapsed,
                  cellsInserted: 0,
                });
              }
            }
            glbExitGroup.rotation.y = Math.sin(time * 0.00045) * 0.035;
          }

          if (!isPoolroomsPreview) {
            for (let i = 0; i < glbCeilingLights.length; i++) {
              const pulse = Math.sin(time * 0.0017 + i * 2.7);
              const base = LEVEL0_PROTOTYPE_CONFIG.ceilingLights[i].intensity;
              glbCeilingLights[i].intensity = (i % 3 === 0 && pulse > 0.985 ? 1.5 : 1) * base;
            }
          }
          audio.update(delta, 0);
        }

        if (flashlightRef.current && batterySeconds > 0) {
          batterySeconds = Math.max(0, batterySeconds - delta);
          if (batterySeconds <= 0) {
            flashlightRef.current = false;
            flashlight.visible = false;
          } else {
            const lowBattery = batterySeconds < 35;
            const flicker =
              (lowBattery && Math.sin(time * 0.037) > 0.72) ||
              (dangerProximity > 0.6 && Math.sin(time * 0.05) > 0.82);
            flashlight.intensity = flicker ? 36 : 95;
          }
        }
        interactRef.current = false;

        hudSyncClock += delta;
        if (hudSyncClock >= 0.1) {
          hudSyncClock = 0;
          setHud({
            stamina,
            batteryPct: (batterySeconds / PLAYER_CONFIG.flashlightDefaultSeconds) * 100,
            flashlightOn: flashlightRef.current,
            cellsCollected: cellsCarried,
            cellsInserted,
            exitUnlocked,
            poolButtonsPressed,
            interactPromptKey: nearestPromptKey,
            toastText: toastMessage,
            dangerProximity,
            alarmActive: alarmTimer > 0,
            blackoutActive: blackoutTimer > 0,
            slidingTextKey: null,
            fps: currentFps,
            playerX: camera.position.x,
            playerZ: camera.position.z,
            entityState,
            entityDist,
            levelHash,
          });
        }
      }

      if (!pausedRef.current) renderer.render(scene, camera);
    };

    animate(0);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('pointerdown', onMouseLookDown);
      window.removeEventListener('pointerup', onMouseLookUp);
      window.removeEventListener('blur', onWindowBlur);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      host.removeEventListener('pointerdown', onTouchLookDown);
      host.removeEventListener('pointermove', onTouchLookMove);
      host.removeEventListener('pointerup', onTouchLookUp);
      host.removeEventListener('pointercancel', onTouchLookUp);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();

      procScene?.dispose();
      poolScene?.dispose();
      wanderer?.dispose();
      audio.dispose();

      const disposeMats = (mat: THREE.Material | THREE.Material[]) => {
        const list = Array.isArray(mat) ? mat : [mat];
        list.forEach((m) => {
          Object.values(m).forEach((v) => {
            if (v instanceof THREE.Texture) v.dispose();
          });
          m.dispose();
        });
      };
      if (glbModel) {
        glbModel.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            disposeMats(mesh.material);
          }
        });
      }
      if (glbExitGroup) {
        glbExitGroup.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            disposeMats(mesh.material);
          }
        });
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      joyVector.current.set(0, 0);
      sprintRef.current = false;
      pausedRef.current = false;
      endedRef.current = false;
      joystickPointerIdRef.current = null;
      audioManagerRef.current = null;
    };
  }, [mode, seed, initialElapsed, isProceduralLevel0, isPoolrooms37, isPoolroomsPreview, levelDef.modelPath]);

  const startJoystick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (joystickPointerIdRef.current !== null) return;
    event.preventDefault();
    audioStarterRef.current();
    joystickPointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    const rect = event.currentTarget.getBoundingClientRect();
    joystickRectRef.current = rect;
    updateJoystick(event.clientX, event.clientY, rect);
  };

  const moveJoystick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== joystickPointerIdRef.current) return;
    event.preventDefault();
    const rect = joystickRectRef.current || event.currentTarget.getBoundingClientRect();
    updateJoystick(event.clientX, event.clientY, rect);
  };

  const updateJoystick = (x: number, y: number, rect: DOMRect) => {
    const sx = x - (rect.left + rect.width / 2);
    const sy = y - (rect.top + rect.height / 2);
    const dx = forceLandscapeRef.current ? sy : sx;
    const dy = forceLandscapeRef.current ? -sx : sy;
    const max = (forceLandscapeRef.current ? rect.height : rect.width) * 0.34;
    const length = Math.hypot(dx, dy);
    const scale = length > max ? max / length : 1;
    joyVector.current.set((dx * scale) / max, (dy * scale) / max);
    const knob = joystickRef.current?.querySelector<HTMLElement>('.joystick-knob');
    if (knob) knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  };

  const stopJoystick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== joystickPointerIdRef.current) return;
    joystickPointerIdRef.current = null;
    joystickRectRef.current = null;
    joyVector.current.set(0, 0);
    const knob = joystickRef.current?.querySelector<HTMLElement>('.joystick-knob');
    if (knob) knob.style.transform = 'translate(0, 0)';
  };

  const togglePause = () => {
    const next = !paused;
    if (next && document.pointerLockElement) document.exitPointerLock();
    audioStarterRef.current();
    pausedRef.current = next;
    setPaused(next);
  };

  return (
    <div className="stage-viewport game-mode" dir="ltr" ref={hostRef}>
      {loading && !errorText && (
        <div className="loading-center" dir={settings.language === 'fa' ? 'rtl' : 'ltr'}>
          <span>{translate(settings.language, 'status.loading')}</span>
        </div>
      )}

      {QUALITY_PRESETS[settings.quality].enableVignette && (
        <div className="atmosphere-vignette" aria-hidden="true" />
      )}
      {QUALITY_PRESETS[settings.quality].enableFilmGrain && (
        <div className="atmosphere-grain" aria-hidden="true" />
      )}

      {catchFade > 0 && (
        <div className="catch-fade-overlay" style={{ opacity: catchFade }} aria-hidden="true" />
      )}

      {errorText && (
        <div className="error-overlay" dir={settings.language === 'fa' ? 'rtl' : 'ltr'}>
          <strong>{translate(settings.language, 'status.assetErrorTitle')}</strong>
          <p>{errorText}</p>
          <button type="button" className="primary-btn" onClick={onExitToMenu}>
            {translate(settings.language, 'pause.backToMenu')}
          </button>
        </div>
      )}

      {!loading && !errorText && (
        <GameHUD
          lang={settings.language}
          isProceduralLevel0={isProceduralLevel0}
          isPoolrooms37={isPoolrooms37}
          isPoolroomsPreview={isPoolroomsPreview}
          paused={paused}
          sprinting={sprinting}
          touchScale={settings.touchButtonScale}
          showDebug={showDebug}
          hud={hud}
          joystickRef={joystickRef}
          onStartJoystick={startJoystick}
          onMoveJoystick={moveJoystick}
          onStopJoystick={stopJoystick}
          onToggleFlashlight={() => {
            audioStarterRef.current();
            flashlightToggleRef.current();
          }}
          onSprintDown={(e) => {
            e.preventDefault();
            audioStarterRef.current();
            sprintRef.current = true;
            setSprinting(true);
          }}
          onSprintUp={() => {
            sprintRef.current = false;
            setSprinting(false);
          }}
          onInteract={() => {
            audioStarterRef.current();
            interactRef.current = true;
          }}
          onTogglePause={togglePause}
        />
      )}

      {paused && (
        <div dir={settings.language === 'fa' ? 'rtl' : 'ltr'}>
          <PauseMenu
            lang={settings.language}
            onResume={togglePause}
            onOpenSettings={onOpenSettings}
            onExitToMenu={onExitToMenu}
          />
        </div>
      )}
    </div>
  );
}
