import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

type Props = { modelPath: string; playable?: boolean };
type AudioContextWindow = Window & { webkitAudioContext?: typeof AudioContext };

const WALK_SPEED = 3.15;
const SPRINT_SPEED = 5.2;
const PLAYER_RADIUS = 0.32;
const EYE_HEIGHT = 0.28;

export default function GameViewport({ modelPath, playable = true }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const joystickRef = useRef<HTMLDivElement>(null);
  const joyVector = useRef(new THREE.Vector2());
  const sprintRef = useRef(false);
  const flashlightRef = useRef(true);
  const interactRef = useRef(false);
  const pausedRef = useRef(false);
  const [status, setStatus] = useState('Loading supplied 3D environment…');
  const [error, setError] = useState('');
  const [battery, setBattery] = useState(100);
  const [flashlightOn, setFlashlightOn] = useState(true);
  const [paused, setPaused] = useState(false);
  const [won, setWon] = useState(false);
  const [nearExit, setNearExit] = useState(false);
  const [joystickActive, setJoystickActive] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const flashlightToggleRef = useRef<() => void>(() => {});
  const audioStarterRef = useRef<() => void>(() => {});

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let model: THREE.Object3D | null = null;
    let world: Octree | null = null;
    let exitGroup: THREE.Group | null = null;
    let audioContext: AudioContext | null = null;
    let ambientOscillators: OscillatorNode[] = [];
    let batteryClock = 0;
    let footstepClock = 0;
    let lastTime = 0;
    let onFloor = false;
    let lookPointerId: number | null = null;
    let lastLookX = 0;
    let lastLookY = 0;
    let mouseLook = false;
    const keys = new Set<string>();
    const velocity = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const spawn = new THREE.Vector3(-11.5, 0, -12.5);
    const exitPosition = new THREE.Vector3(12.0, 0, -12.4);
    let playerCollider: Capsule | null = null;
    let yaw = 0.1;
    let pitch = 0;
    let batteryValue = 100;
    let wasNearExit = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(playable ? '#242319' : '#151a15');
    scene.fog = new THREE.FogExp2(playable ? '#514b31' : '#151a15', playable ? 0.035 : 0.012);

    const camera = new THREE.PerspectiveCamera(76, 1, 0.05, 180);
    camera.rotation.order = 'YXZ';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: (window.devicePixelRatio || 1) < 2,
        alpha: false,
        powerPreference: 'high-performance'
      });
    } catch {
      setError('WebGL is unavailable in this browser. Try a recent Chrome version with hardware acceleration enabled.');
      setStatus('Unable to create 3D renderer');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe8dfb8, 0x332d20, playable ? 0.62 : 1.4));
    const ambient = new THREE.AmbientLight(0xffe8b0, playable ? 0.19 : 0.35);
    scene.add(ambient);

    const ceilingLights: THREE.PointLight[] = [];
    if (playable) {
      // Practical fluorescent spill: a small number of real lights keeps mobile GPU cost controlled.
      for (const [x, z, intensity] of [
        [-9, 8, 12], [-1, 8, 15], [8, 8, 13], [-8, -1, 12], [1, -1, 14], [9, -2, 12], [-7, -10, 10], [6, -10, 12]
      ]) {
        const light = new THREE.PointLight(0xffe9a8, intensity, 10, 2);
        light.position.set(x, 2.65, z);
        scene.add(light);
        ceilingLights.push(light);
      }
    } else {
      const key = new THREE.DirectionalLight(0xffefc2, 1.4);
      key.position.set(8, 14, 10);
      scene.add(key);
    }

    const flashlight = new THREE.SpotLight(0xffefc8, 95, 23, Math.PI / 7.3, 0.52, 1.45);
    flashlight.position.set(0, 0, 0);
    flashlight.target.position.set(0, 0, -1);
    camera.add(flashlight);
    camera.add(flashlight.target);
    flashlight.visible = playable;
    scene.add(camera);

    let orbitControls: OrbitControls | null = null;
    if (!playable) {
      orbitControls = new OrbitControls(camera, renderer.domElement);
      orbitControls.enableDamping = true;
      orbitControls.target.set(0, 1, 0);
    }

    const loader = new GLTFLoader();
    loader.load(
      modelPath,
      (gltf) => {
        if (disposed) {
          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) mesh.geometry?.dispose();
          });
          return;
        }
        model = gltf.scene;
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        scene.add(model);

        if (playable) {
          // Collision is generated from the real GLB mesh, including its actual wall and floor geometry.
          world = new Octree().fromGraphNode(model);
          playerCollider = new Capsule(
            new THREE.Vector3(spawn.x, 0.34, spawn.z),
            new THREE.Vector3(spawn.x, 1.34, spawn.z),
            PLAYER_RADIUS
          );
          camera.position.set(spawn.x, 1.62, spawn.z);

          // A visible, interactable exit marker is gameplay geometry, not a replacement for the supplied map.
          exitGroup = new THREE.Group();
          const frameMaterial = new THREE.MeshStandardMaterial({
            color: 0xb4d98a,
            emissive: 0x76c85b,
            emissiveIntensity: 2.4,
            metalness: 0.15,
            roughness: 0.28
          });
          const postGeometry = new THREE.BoxGeometry(0.16, 2.25, 0.18);
          const leftPost = new THREE.Mesh(postGeometry, frameMaterial);
          leftPost.position.set(-0.58, 1.13, 0);
          const rightPost = new THREE.Mesh(postGeometry, frameMaterial);
          rightPost.position.set(0.58, 1.13, 0);
          const header = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.18), frameMaterial);
          header.position.set(0, 2.22, 0);
          const portal = new THREE.Mesh(
            new THREE.PlaneGeometry(1.02, 2.02),
            new THREE.MeshBasicMaterial({ color: 0xa9efb4, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
          );
          portal.position.set(0, 1.08, -0.015);
          const exitLight = new THREE.PointLight(0x8deba0, 5, 8, 2);
          exitLight.position.set(0, 1.5, 0.6);
          exitGroup.add(leftPost, rightPost, header, portal, exitLight);
          exitGroup.position.copy(exitPosition);
          scene.add(exitGroup);
          setStatus(`Level 0 loaded · ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} m · collision mesh ready`);
        } else {
          const center = bounds.getCenter(new THREE.Vector3());
          const radius = Math.max(size.x, size.y, size.z, 1);
          orbitControls!.target.copy(center);
          camera.position.set(center.x + radius * 0.85, center.y + radius * 0.6, center.z + radius * 1.1);
          camera.near = Math.max(0.01, radius / 500);
          camera.far = Math.max(100, radius * 12);
          camera.updateProjectionMatrix();
          orbitControls!.update();
          setStatus(`Poolrooms model loaded · ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} model units · preview mode`);
        }
      },
      (event) => {
        if (!disposed && event.total > 0) setStatus(`Loading supplied GLB… ${Math.round((event.loaded / event.total) * 100)}%`);
      },
      (loadError) => {
        if (disposed) return;
        console.error('GLB load failed:', loadError);
        setError(`Could not load ${modelPath}. Check that the GLB exists under public/assets/models/.`);
        setStatus('Asset loading failed');
      }
    );

    const startAudio = () => {
      if (!playable || audioContext) return;
      const AudioContextClass = window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
      if (!AudioContextClass) return;
      audioContext = new AudioContextClass();
      void audioContext.resume();
      const master = audioContext.createGain();
      master.gain.value = 0.08;
      master.connect(audioContext.destination);
      for (const frequency of [48, 50.8]) {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.22;
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start();
        ambientOscillators.push(oscillator);
      }
    };

    const footstep = () => {
      if (!audioContext || audioContext.state !== 'running') return;
      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const filter = audioContext.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92 + Math.random() * 18, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioContext.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    };

    audioStarterRef.current = startAudio;

    const onKeyDown = (event: KeyboardEvent) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyE', 'Escape'].includes(event.code)) {
        event.preventDefault();
      }
      if (event.code === 'Escape' && playable) {
        const next = !pausedRef.current;
        pausedRef.current = next;
        setPaused(next);
        if (next && document.pointerLockElement) document.exitPointerLock();
        startAudio();
        return;
      }
      if (pausedRef.current) return;
      if (event.code === 'KeyF' && !event.repeat && playable) toggleFlashlight();
      if (event.code === 'KeyE' && !event.repeat && playable) interactRef.current = true;
      keys.add(event.code);
      if (event.code.startsWith('Shift')) sprintRef.current = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
      if (event.code.startsWith('Shift')) sprintRef.current = false;
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!playable || (document.pointerLockElement !== renderer.domElement && !mouseLook) || pausedRef.current) return;
      yaw -= event.movementX * 0.0022;
      pitch -= event.movementY * 0.002;
      pitch = THREE.MathUtils.clamp(pitch, -1.35, 1.35);
    };
    const onMouseLookDown = (event: PointerEvent) => {
      if (playable && event.pointerType === 'mouse' && !pausedRef.current) mouseLook = true;
    };
    const onMouseLookUp = () => { if (document.pointerLockElement !== renderer.domElement) mouseLook = false; };
    const onWindowBlur = () => { keys.clear(); sprintRef.current = false; setSprinting(false); mouseLook = false; };
    const onCanvasClick = () => {
      if (!playable) return;
      startAudio();
      if (!pausedRef.current && document.pointerLockElement !== renderer.domElement && matchMedia('(pointer:fine)').matches) {
        try { void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => { mouseLook = true; }); } catch { /* dragging remains available as a fallback */ }
      }
    };
    const onTouchLookDown = (event: PointerEvent) => {
      if (!playable || event.pointerType !== 'touch' || pausedRef.current) return;
      const target = event.target as HTMLElement;
      if (target.closest('.touch-action') || target.closest('.joystick-base')) return;
      const rect = host.getBoundingClientRect();
      if (event.clientX < rect.left + rect.width * 0.38) return;
      lookPointerId = event.pointerId;
      try { host.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      startAudio();
    };
    const onTouchLookMove = (event: PointerEvent) => {
      if (event.pointerId !== lookPointerId || pausedRef.current) return;
      const dx = event.clientX - lastLookX;
      const dy = event.clientY - lastLookY;
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      yaw -= dx * 0.006;
      pitch -= dy * 0.005;
      pitch = THREE.MathUtils.clamp(pitch, -1.35, 1.35);
      event.preventDefault();
    };
    const onTouchLookUp = (event: PointerEvent) => {
      if (event.pointerId === lookPointerId) lookPointerId = null;
    };

    function toggleFlashlight() {
      if (batteryValue <= 0) return;
      flashlightRef.current = !flashlightRef.current;
      flashlight.visible = flashlightRef.current;
      setFlashlightOn(flashlightRef.current);
    }
    flashlightToggleRef.current = toggleFlashlight;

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

    const resize = () => {
      if (disposed) return;
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const animate = (time: number) => {
      if (disposed) return;
      frame = requestAnimationFrame(animate);
      const delta = Math.min((time - (lastTime || time)) / 1000, 0.05);
      lastTime = time;

      if (playable && playerCollider && world && !pausedRef.current && !won) {
        const inputX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + joyVector.current.x;
        const inputZ = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0) + joyVector.current.y;
        direction.set(inputX, 0, inputZ);
        if (direction.lengthSq() > 1) direction.normalize();
        forward.set(Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, Math.sin(yaw));
        const speed = sprintRef.current ? SPRINT_SPEED : WALK_SPEED;
        const desiredX = (right.x * direction.x + forward.x * -direction.z) * speed;
        const desiredZ = (right.z * direction.x + forward.z * -direction.z) * speed;
        const acceleration = onFloor ? 18 : 5;
        velocity.x = THREE.MathUtils.damp(velocity.x, desiredX, acceleration, delta);
        velocity.z = THREE.MathUtils.damp(velocity.z, desiredZ, acceleration, delta);
        velocity.y -= 22 * delta;
        playerCollider.translate(new THREE.Vector3(velocity.x * delta, velocity.y * delta, velocity.z * delta));

        onFloor = false;
        for (let i = 0; i < 4; i++) {
          const collision = world.capsuleIntersect(playerCollider);
          if (!collision) break;
          playerCollider.translate(collision.normal.clone().multiplyScalar(collision.depth));
          if (collision.normal.y > 0.5) {
            onFloor = true;
            velocity.y = Math.max(0, velocity.y);
          } else if (Math.abs(collision.normal.y) < 0.2) {
            const intoWall = velocity.dot(collision.normal);
            if (intoWall < 0) velocity.addScaledVector(collision.normal, -intoWall);
          }
        }
        if (playerCollider.start.y < -5) {
          playerCollider.start.set(spawn.x, 0.34, spawn.z);
          playerCollider.end.set(spawn.x, 1.34, spawn.z);
          velocity.set(0, 0, 0);
        }
        camera.position.copy(playerCollider.end).add(new THREE.Vector3(0, EYE_HEIGHT, 0));
        camera.rotation.set(pitch, yaw, 0, 'YXZ');

        const walking = Math.hypot(velocity.x, velocity.z) > 0.5 && onFloor;
        if (walking) {
          footstepClock += delta;
          const interval = sprintRef.current ? 0.31 : 0.47;
          if (footstepClock >= interval) {
            footstepClock = 0;
            footstep();
          }
        } else footstepClock = 0;

        if (flashlightRef.current && batteryValue > 0) {
          batteryClock += delta;
          if (batteryClock >= 0.25) {
            batteryClock = 0;
            batteryValue = Math.max(0, batteryValue - 0.25);
            setBattery(batteryValue);
            if (batteryValue <= 0) {
              flashlightRef.current = false;
              flashlight.visible = false;
              setFlashlightOn(false);
            }
          }
        }

        if (exitGroup) {
          const distanceToExit = camera.position.distanceTo(exitPosition.clone().add(new THREE.Vector3(0, 1, 0)));
          const close = distanceToExit < 2.6;
          if (close !== wasNearExit) { wasNearExit = close; setNearExit(close); }
          if (close && interactRef.current) {
            setWon(true);
            pausedRef.current = true;
            if (document.pointerLockElement) document.exitPointerLock();
          }
          exitGroup.rotation.y = Math.sin(time * 0.00045) * 0.035;
          const portal = exitGroup.children[3] as THREE.Mesh;
          if (portal.material instanceof THREE.MeshBasicMaterial) {
            portal.material.opacity = 0.13 + (Math.sin(time * 0.002) + 1) * 0.08;
          }
        }
        interactRef.current = false;

        // A restrained fluorescent flicker gives the lobby a lived-in electrical feel.
        for (let i = 0; i < ceilingLights.length; i++) {
          const pulse = Math.sin(time * 0.0017 + i * 2.7);
          ceilingLights[i].intensity = (i % 3 === 0 && pulse > 0.985 ? 1.5 : 1) * [12, 15, 13, 12, 14, 12, 10, 12][i];
        }
      }

      if (!playable && orbitControls) orbitControls.update();
      if (!pausedRef.current || !playable) renderer.render(scene, camera);
    };
    animate(0);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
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
      orbitControls?.dispose();
      if (audioContext) {
        ambientOscillators.forEach((oscillator) => { try { oscillator.stop(); } catch { /* already stopped */ } });
        void audioContext.close();
      }
      const disposeMaterials = (material: THREE.Material | THREE.Material[]) => {
        const list = Array.isArray(material) ? material : [material];
        list.forEach((entry) => {
          Object.values(entry).forEach((value) => { if (value instanceof THREE.Texture) value.dispose(); });
          entry.dispose();
        });
      };
      if (model) {
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            disposeMaterials(mesh.material);
          }
        });
      }
      if (exitGroup) {
        exitGroup.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry.dispose();
            disposeMaterials(mesh.material);
          }
        });
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      joyVector.current.set(0, 0);
      sprintRef.current = false;
      flashlightToggleRef.current = () => {};
      audioStarterRef.current = () => {};
      pausedRef.current = false;
    };
    // refs and input state are intentionally read by the animation loop without recreating the WebGL scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelPath, playable]);

  const startJoystick = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    audioStarterRef.current();
    event.currentTarget.setPointerCapture(event.pointerId);
    setJoystickActive(true);
    const rect = event.currentTarget.getBoundingClientRect();
    updateJoystick(event.clientX, event.clientY, rect);
  };
  const moveJoystick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!joystickActive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    updateJoystick(event.clientX, event.clientY, rect);
  };
  const updateJoystick = (x: number, y: number, rect: DOMRect) => {
    const dx = x - (rect.left + rect.width / 2);
    const dy = y - (rect.top + rect.height / 2);
    const max = rect.width * 0.34;
    const length = Math.hypot(dx, dy);
    const scale = length > max ? max / length : 1;
    joyVector.current.set((dx * scale) / max, (dy * scale) / max);
    const knob = joystickRef.current?.querySelector<HTMLElement>('.joystick-knob');
    if (knob) knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  };
  const stopJoystick = () => {
    setJoystickActive(false);
    joyVector.current.set(0, 0);
    const knob = joystickRef.current?.querySelector<HTMLElement>('.joystick-knob');
    if (knob) knob.style.transform = 'translate(0, 0)';
  };

  const clickFlashlight = () => {
    audioStarterRef.current();
    if (battery <= 0) return;
    flashlightToggleRef.current();
  };

  const togglePause = () => {
    const next = !paused;
    if (next && document.pointerLockElement) document.exitPointerLock();
    audioStarterRef.current();
    pausedRef.current = next;
    setPaused(next);
  };

  return (
    <div className={`viewport-wrap ${playable ? 'game-mode' : 'preview-mode'}`} ref={hostRef}>
      <div className="viewport-status"><span className={error ? 'status-dot error' : 'status-dot'} />{error || status}</div>
      {error && <div className="error-overlay"><strong>ASSET ERROR</strong><p>{error}</p></div>}
      {playable && !error && <>
        <div className="game-hud">
          <div className="objective-chip"><span className="hud-label">OBJECTIVE</span><strong>Find the exit</strong></div>
          <div className="hud-right">
            <div className="battery-chip"><span className="hud-label">FLASHLIGHT</span><div className="battery-track"><i style={{ width: `${battery}%` }} /></div><strong>{Math.ceil(battery)}%</strong></div>
            <button className="pause-button touch-action" onClick={togglePause} aria-label={paused ? 'Resume game' : 'Pause game'}>{paused ? '▶' : 'Ⅱ'}</button>
          </div>
        </div>
        <div className="crosshair" aria-hidden="true"><i /><b /></div>
        <div className="joystick-base" ref={joystickRef} onPointerDown={startJoystick} onPointerMove={moveJoystick} onPointerUp={stopJoystick} onPointerCancel={stopJoystick}>
          <div className="joystick-ring"><div className="joystick-knob" /></div>
        </div>
        <div className="touch-actions">
          <button className={`touch-action flashlight-action ${flashlightOn ? 'selected' : ''}`} onClick={clickFlashlight} disabled={battery <= 0}><span>✦</span><small>LIGHT</small></button>
          <button className={`touch-action sprint-action ${sprinting ? 'selected' : ''}`} onPointerDown={(e) => { e.preventDefault(); audioStarterRef.current(); sprintRef.current = true; setSprinting(true); }} onPointerUp={() => { sprintRef.current = false; setSprinting(false); }} onPointerCancel={() => { sprintRef.current = false; setSprinting(false); }}><span>»</span><small>RUN</small></button>
          <button className="touch-action interact-action" onClick={() => { audioStarterRef.current(); interactRef.current = true; }}><span>◇</span><small>USE</small></button>
        </div>
        <div className="desktop-help">WASD MOVE <i /> MOUSE LOOK <i /> SHIFT RUN <i /> F LIGHT <i /> E USE <i /> ESC PAUSE</div>
      </>}
      {!playable && <div className="preview-note">POOLROOMS · ENVIRONMENT PREVIEW ONLY</div>}
      {playable && nearExit && !won && <div className="interaction-prompt">PRESS E / USE TO EXTRACT</div>}
      {paused && playable && !won && <div className="game-overlay"><div className="overlay-panel"><div className="section-kicker">SIGNAL INTERRUPTED</div><h2>PAUSED</h2><p>The lobby is still waiting.</p><button onClick={togglePause}>RESUME EXPLORATION</button></div></div>}
      {won && playable && <div className="game-overlay"><div className="overlay-panel"><div className="section-kicker">SIGNAL RESTORED</div><h2>YOU FOUND THE EXIT</h2><p>Level 0 prototype complete.</p><button onClick={() => window.location.reload()}>RESTART</button></div></div>}
    </div>
  );
}
