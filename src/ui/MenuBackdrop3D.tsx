import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export default function MenuBackdrop3D() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let rafId = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'default',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0b06');
    scene.fog = new THREE.FogExp2('#16140b', 0.082);

    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 60);
    camera.rotation.order = 'YXZ';

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
    };

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    resize();
    host.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    const onContextRestored = () => {
      setFallbackMode(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const texLoader = new THREE.TextureLoader();
    const textures: THREE.Texture[] = [];
    const loadTex = (url: string, rx: number, ry: number) => {
      const tex = texLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      textures.push(tex);
      return tex;
    };

    const wallTex = loadTex('/assets/textures/yellow_wallpaper.png', 1.4, 1);
    const floorTex = loadTex('/assets/textures/brown_carpet.png', 2.4, 8);
    const ceilTex = loadTex('/assets/textures/drop_ceiling.png', 2.4, 8);

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0xd9cd8a,
      roughness: 0.9,
      metalness: 0.03,
    });
    const redWallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0xa43832,
      roughness: 0.88,
      metalness: 0.04,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xb7aa8b,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ceilMat = new THREE.MeshStandardMaterial({
      map: ceilTex,
      color: 0xd8d5c3,
      roughness: 0.9,
      metalness: 0.03,
    });
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1de,
      emissive: 0xffe4a0,
      emissiveIntensity: 0.95,
      roughness: 0.3,
    });
    const deadPanelMat = new THREE.MeshStandardMaterial({
      color: 0x454337,
      emissive: 0x1a170e,
      emissiveIntensity: 0.15,
      roughness: 0.5,
    });
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x221d15,
      roughness: 0.85,
    });
    const shadowMat = new THREE.MeshStandardMaterial({
      color: 0x060606,
      roughness: 0.92,
      metalness: 0.05,
    });
    mats.push(wallMat, redWallMat, floorMat, ceilMat, panelMat, deadPanelMat, baseMat, shadowMat);

    scene.add(new THREE.HemisphereLight(0xd9c98a, 0x18150d, 0.28));
    scene.add(new THREE.AmbientLight(0xffebb5, 0.08));

    const corridorH = 3.1;
    const corridorW = 4.2;
    const corridorLen = 36;

    // Main long Level 0 corridor
    const floorGeo = new THREE.PlaneGeometry(corridorW * 3, corridorLen);
    floorGeo.rotateX(-Math.PI / 2);
    const ceilGeo = new THREE.PlaneGeometry(corridorW * 3, corridorLen);
    ceilGeo.rotateX(Math.PI / 2);
    const sideWallGeo = new THREE.BoxGeometry(0.35, corridorH, corridorLen);
    const endWallGeo = new THREE.BoxGeometry(corridorW * 3, corridorH, 0.35);
    const pillarGeo = new THREE.BoxGeometry(0.95, corridorH, 0.95);
    const panelGeo = new THREE.BoxGeometry(1.15, 0.05, 0.55);
    const baseGeo = new THREE.BoxGeometry(0.4, 0.14, corridorLen);
    geos.push(floorGeo, ceilGeo, sideWallGeo, endWallGeo, pillarGeo, panelGeo, baseGeo);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0, -corridorLen * 0.4);
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.position.set(0, corridorH, -corridorLen * 0.4);
    scene.add(floor, ceil);

    // Left and right corridor walls broken by a cross-hallway at z = -15
    const seg1Geo = new THREE.BoxGeometry(0.35, corridorH, 16);
    const seg2Geo = new THREE.BoxGeometry(0.35, corridorH, 12);
    const crossBackGeo = new THREE.BoxGeometry(14, corridorH, 0.35);
    geos.push(seg1Geo, seg2Geo, crossBackGeo);

    const leftNear = new THREE.Mesh(seg1Geo, wallMat);
    leftNear.position.set(-corridorW / 2, corridorH / 2, -4);
    const rightNear = new THREE.Mesh(seg1Geo, wallMat);
    rightNear.position.set(corridorW / 2, corridorH / 2, -4);

    const leftFar = new THREE.Mesh(seg2Geo, wallMat);
    leftFar.position.set(-corridorW / 2, corridorH / 2, -23);
    const rightFar = new THREE.Mesh(seg2Geo, redWallMat);
    rightFar.position.set(corridorW / 2, corridorH / 2, -23);

    const farEnd = new THREE.Mesh(endWallGeo, wallMat);
    farEnd.position.set(0, corridorH / 2, -29);
    const nearBack = new THREE.Mesh(endWallGeo, wallMat);
    nearBack.position.set(0, corridorH / 2, 4);

    // Cross hallway walls (left & right wings at z = -14.5)
    const wingWallNearL = new THREE.Mesh(crossBackGeo, wallMat);
    wingWallNearL.position.set(-9, corridorH / 2, -12);
    const wingWallFarL = new THREE.Mesh(crossBackGeo, wallMat);
    wingWallFarL.position.set(-9, corridorH / 2, -17);
    const wingWallNearR = new THREE.Mesh(crossBackGeo, redWallMat);
    wingWallNearR.position.set(9, corridorH / 2, -12);
    const wingWallFarR = new THREE.Mesh(crossBackGeo, redWallMat);
    wingWallFarR.position.set(9, corridorH / 2, -17);

    scene.add(
      leftNear,
      rightNear,
      leftFar,
      rightFar,
      farEnd,
      nearBack,
      wingWallNearL,
      wingWallFarL,
      wingWallNearR,
      wingWallFarR
    );

    const leftBase = new THREE.Mesh(baseGeo, baseMat);
    leftBase.position.set(-corridorW / 2 + 0.04, 0.07, -14);
    const rightBase = new THREE.Mesh(baseGeo, baseMat);
    rightBase.position.set(corridorW / 2 - 0.04, 0.07, -14);
    scene.add(leftBase, rightBase);

    // Corner pillars for silhouette & depth
    for (const [px, pz] of [
      [-1.7, -11.8],
      [1.7, -17.2],
    ]) {
      const pillar = new THREE.Mesh(pillarGeo, wallMat);
      pillar.position.set(px, corridorH / 2, pz);
      scene.add(pillar);
    }

    // Ceiling fluorescent fixtures + point lights
    const flickerLight = new THREE.PointLight(0xffecc0, 14, 13, 1.8);
    flickerLight.position.set(0, corridorH - 0.3, -6.5);
    const midLight = new THREE.PointLight(0xffebc2, 11, 14, 1.8);
    midLight.position.set(0, corridorH - 0.3, -15);
    const redRoomGlow = new THREE.PointLight(0xd9362e, 9, 13, 1.7);
    redRoomGlow.position.set(5.5, corridorH - 0.4, -14.8);
    scene.add(flickerLight, midLight, redRoomGlow);

    const panels: THREE.Mesh[] = [];
    for (const pz of [-2, -6.5, -11, -15.5, -20.5, -25]) {
      const isDead = pz === -11 || pz === -25;
      const p = new THREE.Mesh(panelGeo, isDead ? deadPanelMat : panelMat);
      p.position.set(0, corridorH - 0.03, pz);
      scene.add(p);
      panels.push(p);
    }

    // Distant shadowy silhouette that crosses the far junction occasionally
    const figure = new THREE.Group();
    const torsoGeo = new THREE.CapsuleGeometry(0.18, 1.05, 4, 8);
    const headGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const limbGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.95, 6);
    geos.push(torsoGeo, headGeo, limbGeo);

    const torso = new THREE.Mesh(torsoGeo, shadowMat);
    torso.position.y = 1.55;
    const head = new THREE.Mesh(headGeo, shadowMat);
    head.position.y = 2.34;
    const legL = new THREE.Mesh(limbGeo, shadowMat);
    legL.position.set(-0.12, 0.48, 0);
    const legR = new THREE.Mesh(limbGeo, shadowMat);
    legR.position.set(0.12, 0.48, 0);
    figure.add(torso, head, legL, legR);
    figure.position.set(-8, 0, -14.8);
    figure.visible = false;
    scene.add(figure);

    // Subtle camcorder resting low/angled CCTV view
    const baseCamPos = new THREE.Vector3(-0.75, 1.48, 1.4);
    camera.position.copy(baseCamPos);

    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const startTime = performance.now();
    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const t = (now - startTime) * 0.001;

      // Subtle handheld/CCTV breathing & slight look sweep
      camera.position.x = baseCamPos.x + Math.sin(t * 0.42) * 0.05;
      camera.position.y = baseCamPos.y + Math.sin(t * 0.75) * 0.025;
      camera.rotation.set(
        -0.04 + Math.sin(t * 0.35) * 0.015,
        -0.08 + Math.sin(t * 0.22) * 0.045,
        Math.sin(t * 0.18) * 0.012,
        'YXZ'
      );

      // Realistic electrical voltage dip & flicker on foreground light
      const burst = Math.sin(t * 23) * Math.sin(t * 7.3);
      const outage = Math.sin(t * 0.61) > 0.88 && burst > 0.25;
      const dip = outage ? 0.16 : 0.86 + Math.sin(t * 14) * 0.06;
      flickerLight.intensity = 14 * dip;
      panels[1].material = outage ? deadPanelMat : panelMat;

      // Red hallway slow pulse
      redRoomGlow.intensity = 7.5 + Math.sin(t * 2.1) * 2.2;

      // Every 14 seconds, a tall silhouette drifts quietly across the far cross-hallway
      const cycle = t % 14;
      if (cycle > 8.2 && cycle < 11.4) {
        figure.visible = true;
        const progress = (cycle - 8.2) / 3.2;
        figure.position.x = THREE.MathUtils.lerp(-5.4, 5.4, progress);
        figure.position.y = Math.abs(Math.sin(t * 8.5)) * 0.04;
      } else {
        figure.visible = false;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((tx) => tx.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackMode) {
    return <div className="menu-3d-fallback" aria-hidden="true" />;
  }

  return <div className="menu-3d-canvas" ref={hostRef} aria-hidden="true" />;
}
