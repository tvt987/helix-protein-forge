import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  DockingResult,
  ProteinStructure,
  ResidueNode,
  plddtToHexColor,
} from "../engines/proteinEngine";
import { Locale, TRANSLATIONS } from "../i18n/translations";
import {
  FpsTelemetryAccumulator,
  clampFrameDelta,
  expDampAlpha,
} from "../utils/studioMotion";

export type CameraPreset = "POCKET" | "FULL_RIBBON" | "SIDE_CLEFT" | "TOP";

interface ProteinViewport3DProps {
  structure: ProteinStructure;
  docking: DockingResult;
  selectedResSeq: number | null;
  onSelectResidue: (resSeq: number) => void;
  locale: Locale;
  isPaused?: boolean;
  onTogglePause?: () => void;
  cameraResetSeq?: number;
  onResetCamera?: () => void;
}

const CPK_COLORS: Record<string, number> = {
  C: 0x1e293b,
  N: 0x2563eb,
  O: 0xe11d48,
  F: 0x10b981,
  Cl: 0x0d9488,
  S: 0xd97706,
};

const CPK_RADII: Record<string, number> = {
  C: 0.34,
  N: 0.36,
  O: 0.35,
  F: 0.31,
  Cl: 0.42,
  S: 0.43,
};

const CAMERA_TARGETS: Record<CameraPreset, { theta: number; phi: number; radius: number }> = {
  POCKET: { theta: 0.45, phi: 1.32, radius: 14.2 },
  FULL_RIBBON: { theta: 0.62, phi: 1.24, radius: 32.5 },
  SIDE_CLEFT: { theta: 1.55, phi: 1.48, radius: 20.5 },
  TOP: { theta: 0.05, phi: 0.22, radius: 27.5 },
};

function disposeObjectTree(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const node = obj as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (node.geometry && !disposedGeos.has(node.geometry)) {
      node.geometry.dispose();
      disposedGeos.add(node.geometry);
    }
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        for (const val of Object.values(m)) {
          if (val && typeof val === "object" && "isTexture" in val) {
            const tex = val as THREE.Texture;
            if (!disposedTexs.has(tex)) {
              tex.dispose();
              disposedTexs.add(tex);
            }
          }
        }
        if (!disposedMats.has(m)) {
          m.dispose();
          disposedMats.add(m);
        }
      }
    }
  });
}

function buildCylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const geom = new THREE.CylinderGeometry(radius, radius, len, 10, 1);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export const ProteinViewport3D: React.FC<ProteinViewport3DProps> = ({
  structure,
  docking,
  selectedResSeq,
  onSelectResidue,
  locale,
  isPaused = false,
  onTogglePause,
  cameraResetSeq = 0,
  onResetCamera,
}) => {
  const t = TRANSLATIONS[locale];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const syncLoopRef = useRef<(() => void) | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("FULL_RIBBON");
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [hoveredResidue, setHoveredResidue] = useState<ResidueNode | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const proteinGroupRef = useRef<THREE.Group | null>(null);
  const ligandGroupRef = useRef<THREE.Group | null>(null);
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const pulseBeadsRef = useRef<
    { mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3; phase: number }[]
  >([]);
  const clashRingsRef = useRef<THREE.Mesh[]>([]);
  const pocketCageRef = useRef<THREE.Mesh | null>(null);

  const sphericalRef = useRef({
    theta: CAMERA_TARGETS.FULL_RIBBON.theta,
    phi: CAMERA_TARGETS.FULL_RIBBON.phi,
    radius: CAMERA_TARGETS.FULL_RIBBON.radius,
    targetTheta: CAMERA_TARGETS.FULL_RIBBON.theta,
    targetPhi: CAMERA_TARGETS.FULL_RIBBON.phi,
    targetRadius: CAMERA_TARGETS.FULL_RIBBON.radius,
  });
  const autoRotateRef = useRef<boolean>(autoRotate);
  autoRotateRef.current = autoRotate;

  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;

  const onSelectRef = useRef(onSelectResidue);
  onSelectRef.current = onSelectResidue;

  const structureRef = useRef(structure);
  structureRef.current = structure;

  useEffect(() => {
    syncLoopRef.current?.();
  }, [isPaused]);

  useEffect(() => {
    if (cameraResetSeq > 0) {
      setCameraPreset("FULL_RIBBON");
      const preset = CAMERA_TARGETS.FULL_RIBBON;
      sphericalRef.current.targetTheta = preset.theta;
      sphericalRef.current.targetPhi = preset.phi;
      sphericalRef.current.targetRadius = preset.radius;
      syncLoopRef.current?.();
    }
  }, [cameraResetSeq]);

  useEffect(() => {
    const preset = CAMERA_TARGETS[cameraPreset];
    sphericalRef.current.targetTheta = preset.theta;
    sphericalRef.current.targetPhi = preset.phi;
    sphericalRef.current.targetRadius = preset.radius;
  }, [cameraPreset]);

  // Initialize Three.js WebGL renderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      const fallback = document.createElement("div");
      fallback.className = "viewport-fallback";
      const title = document.createElement("div");
      title.className = "fallback-title";
      title.textContent = "WEBGL CONTEXT UNAVAILABLE // HEADLESS FALLBACK";
      const detail = document.createElement("div");
      detail.className = "fallback-detail";
      detail.textContent =
        "3D ribbon viewport requires WebGL. All thermodynamic docking, Ramachandran torsion, mutation ddG, and ADMET calculators remain 100% active.";
      fallback.append(title, detail);
      container.replaceChildren(fallback);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 460);
    renderer.setClearColor(0xf8fafc, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf8fafc, 36, 76);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 640) / (container.clientHeight || 460),
      0.1,
      140,
    );

    // Cambridge Structural Lab Daylight Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(18, 26, 22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-22, -10, -18);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x0d9488, 0.5, 40);
    fillLight.position.set(0, 0, 8);
    scene.add(fillLight);

    // Subtle polar stage reference ring at base
    const gridHelper = new THREE.PolarGridHelper(16, 12, 4, 64, 0xcbd5e1, 0xe2e8f0);
    gridHelper.position.y = -11.5;
    scene.add(gridHelper);

    const proteinGroup = new THREE.Group();
    const ligandGroup = new THREE.Group();
    scene.add(proteinGroup);
    scene.add(ligandGroup);
    proteinGroupRef.current = proteinGroup;
    ligandGroupRef.current = ligandGroup;

    // Pointer interaction: spherical orbit, wheel zoom, raycast click/hover
    let dragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPos = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (dragging) {
        const dx = e.clientX - lastPos.x;
        const dy = e.clientY - lastPos.y;
        lastPos = { x: e.clientX, y: e.clientY };
        sphericalRef.current.targetTheta -= dx * 0.008;
        sphericalRef.current.targetPhi = Math.max(
          0.18,
          Math.min(Math.PI - 0.18, sphericalRef.current.targetPhi - dy * 0.008),
        );
        return;
      }

      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0 && typeof hits[0].object.userData.resSeq === "number") {
        const seq = hits[0].object.userData.resSeq as number;
        const found = structureRef.current.residues.find((r) => r.resSeq === seq) ?? null;
        setHoveredResidue(found);
        renderer.domElement.style.cursor = "pointer";
      } else {
        setHoveredResidue(null);
        renderer.domElement.style.cursor = "grab";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved < 5) {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(pickablesRef.current, false);
        if (hits.length > 0 && typeof hits[0].object.userData.resSeq === "number") {
          onSelectRef.current(hits[0].object.userData.resSeq as number);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      sphericalRef.current.targetRadius = Math.max(
        8.5,
        Math.min(42.0, sphericalRef.current.targetRadius + e.deltaY * 0.015),
      );
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastFrameTime = 0;
    let simElapsed = 0;
    let isTabVisible = typeof document !== "undefined" ? !document.hidden : true;
    let isInViewport = true;
    const fpsTracker = new FpsTelemetryAccumulator(500);
    const reducedMotionMq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReduced = reducedMotionMq?.matches ?? false;

    const setFpsLabel = (text: string) => {
      if (fpsPillRef.current && fpsPillRef.current.textContent !== text) {
        fpsPillRef.current.textContent = text;
      }
    };

    const shouldRun = () => isTabVisible && isInViewport && !isPausedRef.current;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastFrameTime = 0;
      fpsTracker.reset(0);
      setFpsLabel(isPausedRef.current ? "PAUSED | 0.0 ms" : "IDLE | 0.0 ms");
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = lastFrameTime > 0 ? Math.min(clampFrameDelta(now, lastFrameTime, 0.05), 0.05) : 0;
      lastFrameTime = now;

      const sample = fpsTracker.recordFrame(now);
      if (sample) {
        setFpsLabel(prefersReduced ? `REDUCED | ${sample.frameMs.toFixed(1)} ms` : sample.label);
      }

      const simDt = prefersReduced ? 0 : dt;
      simElapsed += simDt;
      const elapsed = simElapsed;

      if (autoRotateRef.current && !dragging && !prefersReduced) {
        sphericalRef.current.targetTheta += 0.22 * simDt;
      }

      const sp = sphericalRef.current;
      const camAlpha = dt > 0 ? expDampAlpha(5.8, dt) : 0.09;
      sp.theta += (sp.targetTheta - sp.theta) * camAlpha;
      sp.phi += (sp.targetPhi - sp.phi) * camAlpha;
      sp.radius += (sp.targetRadius - sp.radius) * camAlpha;

      camera.position.set(
        sp.radius * Math.sin(sp.phi) * Math.sin(sp.theta),
        sp.radius * Math.cos(sp.phi),
        sp.radius * Math.sin(sp.phi) * Math.cos(sp.theta),
      );
      camera.lookAt(0, 0, 0);

      // Animate emerald H-bond energy beads gliding along dashed laser bridges
      for (const bead of pulseBeadsRef.current) {
        const t = (elapsed * 0.55 + bead.phase) % 1.0;
        bead.mesh.position.lerpVectors(bead.start, bead.end, t);
        const pulse = prefersReduced
          ? 1.0
          : 0.8 + 0.35 * Math.sin(elapsed * 6.0 + bead.phase * Math.PI * 2);
        bead.mesh.scale.setScalar(pulse);
      }

      // Animate steric clash pulsing crimson rings
      for (const ring of clashRingsRef.current) {
        const scale = prefersReduced ? 1.0 : 1.0 + 0.28 * Math.sin(elapsed * 9.0);
        ring.scale.setScalar(scale);
        ring.rotation.y = elapsed * 2.2;
      }

      if (pocketCageRef.current) {
        pocketCageRef.current.rotation.y = -elapsed * 0.14;
        pocketCageRef.current.rotation.x = Math.sin(elapsed * 0.18) * 0.08;
      }

      renderer.render(scene, camera);
    };

    const startLoop = () => {
      if (rafId !== 0 || !shouldRun()) return;
      lastFrameTime = 0;
      fpsTracker.reset(0);
      rafId = window.requestAnimationFrame(animate);
    };

    syncLoopRef.current = () => {
      if (shouldRun()) {
        startLoop();
      } else {
        stopLoop();
        const sp = sphericalRef.current;
        camera.position.set(
          sp.radius * Math.sin(sp.phi) * Math.sin(sp.theta),
          sp.radius * Math.cos(sp.phi),
          sp.radius * Math.sin(sp.phi) * Math.cos(sp.theta),
        );
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      }
    };

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) {
        startLoop();
      } else {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
    };
    reducedMotionMq?.addEventListener?.("change", onReducedMotionChange);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries.some(
                (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.05,
              );
              isInViewport = visible;
              if (visible) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 },
          )
        : null;
    intersectionObserver?.observe(container);

    // Render immediate first frame and start visibility/viewport-guarded rAF loop
    const spInit = sphericalRef.current;
    camera.position.set(
      spInit.radius * Math.sin(spInit.phi) * Math.sin(spInit.theta),
      spInit.radius * Math.cos(spInit.phi),
      spInit.radius * Math.sin(spInit.phi) * Math.cos(spInit.theta),
    );
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (shouldRun()) {
      startLoop();
    } else {
      stopLoop();
    }

    return () => {
      syncLoopRef.current = null;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionMq?.removeEventListener?.("change", onReducedMotionChange);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      disposeObjectTree(scene);
      renderer.dispose();
    };
  }, []);

  // Rebuild protein C-alpha ribbon & sidechain anchors when structure or selected residue changes
  useEffect(() => {
    const group = proteinGroupRef.current;
    if (!group) return;
    disposeObjectTree(group);
    group.clear();
    pickablesRef.current = [];

    const residues = structure.residues;
    if (residues.length < 2) return;

    const points = residues.map((r) => new THREE.Vector3(r.x, r.y, r.z));
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.45);
    const tubularSegments = residues.length * 7;
    const radialSegments = 14;
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.44, radialSegments, false);

    // Assign per-vertex AlphaFold pLDDT color along the ribbon
    const posAttr = tubeGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const ringVerts = radialSegments + 1;
    const tmpColor = new THREE.Color();

    for (let seg = 0; seg <= tubularSegments; seg++) {
      const frac = seg / tubularSegments;
      const resFloat = frac * (residues.length - 1);
      const idx0 = Math.floor(resFloat);
      const idx1 = Math.min(residues.length - 1, idx0 + 1);
      const blend = resFloat - idx0;
      const plddt = residues[idx0].plddt * (1 - blend) + residues[idx1].plddt * blend;
      tmpColor.set(plddtToHexColor(plddt));

      for (let rad = 0; rad < ringVerts; rad++) {
        const vIdx = seg * ringVerts + rad;
        if (vIdx < posAttr.count) {
          colors[vIdx * 3] = tmpColor.r;
          colors[vIdx * 3 + 1] = tmpColor.g;
          colors[vIdx * 3 + 2] = tmpColor.b;
        }
      }
    }
    tubeGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const ribbonMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });
    const ribbonMesh = new THREE.Mesh(tubeGeo, ribbonMat);
    group.add(ribbonMesh);

    // Residue C-alpha spheres & pocket sidechain sticks
    const caSphereGeo = new THREE.SphereGeometry(0.54, 14, 14);
    const scTipGeo = new THREE.SphereGeometry(0.42, 16, 16);
    const nonPocketScGeo = new THREE.SphereGeometry(0.24, 10, 10);

    for (const res of residues) {
      const isSelected = selectedResSeq === res.resSeq;
      const plddtCol = new THREE.Color(plddtToHexColor(res.plddt));

      const caMat = new THREE.MeshPhysicalMaterial({
        color: isSelected ? 0x0f172a : plddtCol,
        emissive: isSelected ? 0x1d4ed8 : 0x000000,
        emissiveIntensity: isSelected ? 0.55 : 0.0,
        roughness: 0.3,
        metalness: 0.1,
      });
      const caMesh = new THREE.Mesh(caSphereGeo, caMat);
      caMesh.position.set(res.x, res.y, res.z);
      if (isSelected) caMesh.scale.setScalar(1.38);
      caMesh.userData = { resSeq: res.resSeq };
      group.add(caMesh);
      pickablesRef.current.push(caMesh);

      const caVec = new THREE.Vector3(res.x, res.y, res.z);
      const scVec = new THREE.Vector3(res.sidechainX, res.sidechainY, res.sidechainZ);

      if (res.isPocketAnchor) {
        const stemMat = new THREE.MeshStandardMaterial({
          color: 0x64748b,
          roughness: 0.45,
          metalness: 0.2,
          transparent: true,
          opacity: 0.72,
        });
        group.add(buildCylinderBetween(caVec, scVec, 0.11, stemMat));

        const tipColor =
          res.interactionRole === "HYDROPHOBIC" || res.interactionRole === "AROMATIC"
            ? 0xf59e0b
            : 0x0d9488;
        const tipMat = new THREE.MeshPhysicalMaterial({
          color: isSelected ? 0x1d4ed8 : tipColor,
          emissive: tipColor,
          emissiveIntensity: isSelected ? 0.5 : 0.18,
          roughness: 0.22,
          metalness: 0.15,
        });
        const tipMesh = new THREE.Mesh(scTipGeo, tipMat);
        tipMesh.position.copy(scVec);
        tipMesh.userData = { resSeq: res.resSeq };
        group.add(tipMesh);
        pickablesRef.current.push(tipMesh);
      } else {
        const scMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.5,
          transparent: true,
          opacity: 0.48,
        });
        const scMesh = new THREE.Mesh(nonPocketScGeo, scMat);
        scMesh.position.copy(scVec);
        scMesh.userData = { resSeq: res.resSeq };
        group.add(scMesh);
      }
    }
  }, [structure, selectedResSeq]);

  // Rebuild ligand ball-and-stick, pocket halo, animated emerald H-bonds & crimson steric clashes
  useEffect(() => {
    const group = ligandGroupRef.current;
    if (!group) return;
    disposeObjectTree(group);
    group.clear();
    pulseBeadsRef.current = [];
    clashRingsRef.current = [];

    const isClash = docking.bindingState === "STERIC_CLASH";
    const isLocked = docking.bindingState === "NANOMOLAR_LOCK";

    // Translucent binding cavity geodesic halo
    const cageGeo = new THREE.IcosahedronGeometry(4.75, 1);
    const cageColor = isClash ? 0xe11d48 : isLocked ? 0x0d9488 : 0xf59e0b;
    const cageMat = new THREE.MeshBasicMaterial({
      color: cageColor,
      wireframe: true,
      transparent: true,
      opacity: isClash ? 0.26 : 0.13,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    group.add(cageMesh);
    pocketCageRef.current = cageMesh;

    // Clashing ligand atom IDs for instant crimson highlight
    const clashedAtomIds = new Set(docking.clashes.map((c) => c.ligandAtomId));

    // Ligand heavy atoms (CPK spheres)
    const atomVectors = docking.ligandAtoms.map((a) => new THREE.Vector3(a.x, a.y, a.z));
    docking.ligandAtoms.forEach((atom, idx) => {
      const atomClash = clashedAtomIds.has(atom.id);
      const radius = CPK_RADII[atom.element] ?? 0.34;
      const baseColor = atomClash ? 0xe11d48 : (CPK_COLORS[atom.element] ?? 0x1e293b);
      const mat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        emissive: atomClash ? 0xe11d48 : isLocked ? 0x0d9488 : 0x0284c7,
        emissiveIntensity: atomClash ? 0.72 : 0.2,
        roughness: 0.18,
        metalness: 0.18,
        clearcoat: 0.65,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 20), mat);
      sphere.position.copy(atomVectors[idx]);
      group.add(sphere);
    });

    // Ligand covalent bond cylinders
    const bondMat = new THREE.MeshStandardMaterial({
      color: isClash ? 0xfb7185 : 0x475569,
      roughness: 0.32,
      metalness: 0.35,
    });
    for (const [i, j, order] of docking.ligandBonds) {
      const a = atomVectors[i];
      const b = atomVectors[j];
      if (!a || !b) continue;
      if (order >= 2) {
        const offset = new THREE.Vector3(0, 0, 0.09);
        group.add(buildCylinderBetween(a.clone().add(offset), b.clone().add(offset), 0.065, bondMat));
        group.add(buildCylinderBetween(a.clone().sub(offset), b.clone().sub(offset), 0.065, bondMat));
      } else {
        group.add(buildCylinderBetween(a, b, 0.095, bondMat));
      }
    }

    // Animated Emerald Hydrogen-Bond dashed laser bridges
    const beadGeo = new THREE.SphereGeometry(0.14, 12, 12);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0x059669 });

    docking.hbonds.forEach((hb, idx) => {
      const start = new THREE.Vector3(hb.startPos.x, hb.startPos.y, hb.startPos.z);
      const end = new THREE.Vector3(hb.endPos.x, hb.endPos.y, hb.endPos.z);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([start, end]);
      const lineMat = new THREE.LineDashedMaterial({
        color: 0x059669,
        dashSize: 0.28,
        gapSize: 0.18,
        transparent: true,
        opacity: 0.92,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.computeLineDistances();
      group.add(line);

      for (let b = 0; b < 2; b++) {
        const bead = new THREE.Mesh(beadGeo, beadMat);
        bead.position.copy(start);
        group.add(bead);
        pulseBeadsRef.current.push({
          mesh: bead,
          start,
          end,
          phase: (idx * 0.19 + b * 0.5) % 1.0,
        });
      }
    });

    // Pulsing Crimson Steric Clash Alert Beams & Spheres
    if (docking.clashes.length > 0) {
      const clashLineMat = new THREE.LineBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.95 });
      const clashRingGeo = new THREE.TorusGeometry(0.62, 0.06, 10, 24);
      const clashRingMat = new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.85 });

      docking.clashes.slice(0, 8).forEach((cl) => {
        const p1 = new THREE.Vector3(cl.ligandPos.x, cl.ligandPos.y, cl.ligandPos.z);
        const p2 = new THREE.Vector3(cl.proteinPos.x, cl.proteinPos.y, cl.proteinPos.z);
        const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
        group.add(new THREE.Line(geo, clashLineMat));

        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const ring = new THREE.Mesh(clashRingGeo, clashRingMat);
        ring.position.copy(mid);
        group.add(ring);
        clashRingsRef.current.push(ring);
      });
    }
  }, [docking]);

  const statusTone =
    docking.bindingState === "NANOMOLAR_LOCK"
      ? "badge-teal"
      : docking.bindingState === "STERIC_CLASH"
        ? "badge-crimson"
        : "badge-amber";

  const camLabelMap: Record<CameraPreset, string> = {
    POCKET: t.camPocket,
    FULL_RIBBON: t.camFullRibbon,
    SIDE_CLEFT: t.camSideCleft,
    TOP: t.camTop,
  };

  return (
    <div className="viewport-shell">
      <div className="viewport-toolbar">
        <div className="toolbar-group">
          <span className="micro-label">{t.camLabel}</span>
          {(["POCKET", "FULL_RIBBON", "SIDE_CLEFT", "TOP"] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`cam-btn ${cameraPreset === preset ? "active" : ""}`}
              onClick={() => setCameraPreset(preset)}
            >
              {camLabelMap[preset]}
            </button>
          ))}
          <button
            type="button"
            className={`cam-btn ${autoRotate ? "active-secondary" : ""}`}
            onClick={() => setAutoRotate((prev) => !prev)}
          >
            {autoRotate ? t.orbitOn : t.orbitPaused}
          </button>
          {onTogglePause && (
            <button
              type="button"
              className={`cam-btn ${isPaused ? "active" : ""}`}
              onClick={onTogglePause}
              title="Space"
              aria-pressed={isPaused}
            >
              {isPaused ? (locale === "vi" ? "CHẠY" : "PLAY") : locale === "vi" ? "DỪNG" : "PAUSE"}
            </button>
          )}
          {onResetCamera && (
            <button
              type="button"
              className="cam-btn"
              onClick={onResetCamera}
              title="R"
            >
              {locale === "vi" ? "ĐẶT LẠI" : "RESET"}
            </button>
          )}
        </div>

        <div className="toolbar-group">
          <span
            className={`fps-telemetry-pill mono ${isPaused ? "paused" : ""}`}
            title={locale === "vi" ? "Tần số khung hình 3D trực tiếp" : "Live 3D Frame Telemetry"}
          >
            <span className="fps-dot" aria-hidden="true" />
            <span ref={fpsPillRef}>{isPaused ? "PAUSED | 0.0 ms" : "60 FPS | 16.7 ms"}</span>
          </span>
          <span className={`status-pill ${statusTone}`}>
            {docking.bindingState.replace(/_/g, " ")}
          </span>
          <span className="mono-chip">
            dG {docking.deltaGKcalMol.toFixed(2)} kcal/mol
          </span>
        </div>
      </div>

      <div className="viewport-canvas-wrap">
        <div ref={containerRef} className="viewport-canvas" />

        <div className="plddt-legend-overlay">
          <div className="legend-title">{t.plddtSpectrumTitle}</div>
          <div className="legend-row">
            <span className="legend-item">
              <span className="swatch" style={{ background: "#1D4ED8" }} />
              <span>{t.plddtVeryHigh}</span>
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ background: "#0EA5E9" }} />
              <span>{t.plddtConfident}</span>
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ background: "#F59E0B" }} />
              <span>{t.plddtLow}</span>
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ background: "#EA580C" }} />
              <span>{t.plddtDisordered}</span>
            </span>
          </div>
          <div className="legend-row legend-sub">
            <span className="legend-item">
              <span className="swatch-line" style={{ borderColor: "#059669" }} />
              <span>
                {t.hbondLaser} ({docking.hbondCount})
              </span>
            </span>
            <span className="legend-item">
              <span className="swatch-line" style={{ borderColor: "#E11D48" }} />
              <span>
                {t.stericClashLegend} ({docking.clashCount})
              </span>
            </span>
          </div>
        </div>

        {hoveredResidue && (
          <div className="residue-hover-hud">
            <div className="hud-primary">
              {hoveredResidue.code3} {hoveredResidue.resSeq} // {hoveredResidue.secondaryStructure}
            </div>
            <div className="hud-secondary">
              pLDDT {hoveredResidue.plddt.toFixed(1)} | phi {hoveredResidue.phi.toFixed(1)} deg | psi{" "}
              {hoveredResidue.psi.toFixed(1)} deg | {hoveredResidue.ramachandran}
            </div>
            {hoveredResidue.pocketLabel && (
              <div className="hud-anchor">
                {t.pocketAnchorPrefix}: {hoveredResidue.pocketLabel}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
