'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import * as THREE from 'three';

function hasWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    return false;
  }
}

export function ResidenceScene() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { resolvedTheme } = useTheme();
  const [webglReady, setWebglReady] = useState<boolean>(true);
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!hasWebGLSupport()) {
      setWebglReady(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'low-power',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? '#111829' : '#FBFDD8');

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    camera.position.set(8.6, 6.4, 9.6);
    camera.lookAt(0, 1.35, 0);

    // Three-point architectural studio lighting
    const hemi = new THREE.HemisphereLight(
      isDark ? '#A3C6F7' : '#FBFDD8',
      isDark ? '#131B2E' : '#324E90',
      isDark ? 0.95 : 1.15,
    );
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFFCE6', isDark ? 1.5 : 1.85);
    key.position.set(7, 12, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight('#53A2C7', 0.65);
    rim.position.set(-8, 5, -6);
    scene.add(rim);

    // Palette materials anchored directly to user RGB values
    const creamMat = new THREE.MeshStandardMaterial({
      color: isDark ? '#E8EBD1' : '#FBFDD8',
      roughness: 0.78,
      metalness: 0.02,
    });
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: '#324E90',
      roughness: 0.62,
      metalness: 0.08,
    });
    const ceruleanMat = new THREE.MeshStandardMaterial({
      color: '#53A2C7',
      roughness: 0.25,
      metalness: 0.18,
    });
    const chartreuseMat = new THREE.MeshStandardMaterial({
      color: '#CFD661',
      roughness: 0.7,
      metalness: 0.04,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: isDark ? '#1B243B' : '#EAEFD8',
      roughness: 0.92,
      metalness: 0.0,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#53A2C7',
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: isDark ? '#53A2C7' : '#324E90',
      transparent: true,
      opacity: isDark ? 0.38 : 0.2,
    });

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [
      creamMat,
      cobaltMat,
      ceruleanMat,
      chartreuseMat,
      plinthMat,
      glassMat,
      edgeMat,
    ];

    const world = new THREE.Group();
    scene.add(world);

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      withEdges = false,
    ) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      world.add(mesh);
      if (withEdges) {
        const edges = new THREE.EdgesGeometry(geo);
        geometries.push(edges);
        const line = new THREE.LineSegments(edges, edgeMat);
        mesh.add(line);
      }
      return mesh;
    };

    // Architectural drafting plinth + subtle site grid
    addBox(7.2, 0.28, 6.2, 0, -0.28, 0, plinthMat, true);
    const grid = new THREE.GridHelper(7.2, 12, '#324E90', '#53A2C7');
    grid.position.y = 0.005;
    (grid.material as THREE.Material).opacity = isDark ? 0.22 : 0.16;
    (grid.material as THREE.Material).transparent = true;
    world.add(grid);

    // Lakeside canal ribbon across front edge
    const canalGeo = new THREE.PlaneGeometry(7.0, 1.35);
    geometries.push(canalGeo);
    const canal = new THREE.Mesh(canalGeo, ceruleanMat);
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(0, 0.02, 2.3);
    canal.receiveShadow = true;
    world.add(canal);

    // Primary stepped Dhaka residence massing (cobalt core + sunlit plaster volumes)
    addBox(2.5, 3.1, 2.1, -1.05, 0, -0.55, cobaltMat, true);
    addBox(1.8, 1.05, 1.45, -1.05, 3.1, -0.55, creamMat, true);
    addBox(1.4, 0.1, 1.1, -1.05, 4.15, -0.55, chartreuseMat);

    // Adjacent sunlit apartment tower wing
    addBox(1.9, 2.35, 2.0, 1.35, 0, -0.45, creamMat, true);
    addBox(1.95, 0.12, 2.05, 1.35, 2.35, -0.45, chartreuseMat);
    addBox(1.35, 1.1, 1.35, 1.35, 2.47, -0.45, cobaltMat, true);
    addBox(1.42, 0.09, 1.42, 1.35, 3.57, -0.45, chartreuseMat);

    // Podium terrace linking both blocks above the lakeside walkway
    addBox(4.8, 0.52, 1.5, 0.15, 0, 0.8, creamMat, true);
    addBox(4.6, 0.07, 1.3, 0.15, 0.52, 0.8, chartreuseMat);

    // Cantilevered cerulean balcony slabs & recessed glazing bands
    for (let floor = 0; floor < 3; floor += 1) {
      const y = 0.65 + floor * 0.82;
      addBox(1.35, 0.12, 0.52, -1.05, y, 0.65, creamMat, true);
      addBox(1.25, 0.42, 0.06, -1.05, y + 0.12, 0.51, glassMat);
    }
    for (let floor = 0; floor < 2; floor += 1) {
      const y = 0.72 + floor * 0.84;
      addBox(1.55, 0.11, 0.45, 1.35, y, 0.62, cobaltMat, true);
      addBox(1.42, 0.44, 0.06, 1.35, y + 0.11, 0.55, glassMat);
    }

    // Minimalist courtyard tree canopies (chartreuse foliage blocks on slim cobalt trunks)
    const treeSpecs: Array<[number, number, number]> = [
      [-2.75, 0.9, 0.65],
      [2.8, 0.75, 0.55],
      [-2.6, -1.9, 0.78],
      [2.75, -1.75, 0.62],
    ];
    for (const [tx, tz, size] of treeSpecs) {
      addBox(0.11, 0.55, 0.11, tx, 0, tz, cobaltMat);
      addBox(size, size * 0.62, size, tx, 0.52, tz, chartreuseMat, true);
    }

    // Mount canvas cleanly
    renderer.domElement.className = 'block h-full w-full';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Interaction state (gentle pointer parallax + drag yaw)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pointerX = 0;
    let pointerY = 0;
    let dragYaw = 0;
    let dragging = false;
    let lastClientX = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastClientX = e.clientX;
      container.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }
      if (dragging) {
        dragYaw += (e.clientX - lastClientX) * 0.008;
        lastClientX = e.clientX;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      container.releasePointerCapture?.(e.pointerId);
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const nextW = Math.max(container.clientWidth, 1);
      const nextH = Math.max(container.clientHeight, 1);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let isVisible = true;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }
      const elapsed = (now - startTime) * 0.001;
      const idleYaw = reducedMotion ? 0 : Math.sin(elapsed * 0.35) * 0.14;
      const targetY = idleYaw + dragYaw + pointerX * 0.18;
      const targetX = pointerY * 0.06;

      world.rotation.y += (targetY - world.rotation.y) * 0.06;
      world.rotation.x += (targetX - world.rotation.x) * 0.06;

      // Subtle canal reflection shift
      canal.position.y = 0.02 + (reducedMotion ? 0 : Math.sin(elapsed * 1.1) * 0.012);

      renderer.render(scene, camera);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const resumeLoop = () => {
      if (!reducedMotion && isVisible && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) resumeLoop();
      },
      { threshold: 0.05 },
    );
    visibilityObserver.observe(container);

    const onVisibilityChange = () => {
      if (!document.hidden) resumeLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    renderFrame(startTime);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      visibilityObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isDark]);

  if (!webglReady) {
    return (
      <img
        src="/images/properties/hero-residence.jpg"
        alt="Dhaka apartment facade with planted balconies and sunlit courtyard"
        className="aspect-[4/3] w-full object-cover"
      />
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full bg-[var(--brand-cream)] dark:bg-[#111829]">
      <div
        ref={containerRef}
        role="img"
        aria-label="Interactive 3D architectural model of terraced Dhaka lakeside residences"
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
      <span className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] backdrop-blur-sm">
        Drag to rotate · Dhaka massing
      </span>
    </div>
  );
}
