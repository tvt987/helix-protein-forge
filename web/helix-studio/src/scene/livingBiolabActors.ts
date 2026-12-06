import * as THREE from 'three';
import { BiolabChoreographyFrame } from '../engines/biolabActivityDirector';
import { ProteinStructure } from '../engines/proteinEngine';
import { DisposableRegistry, dampValue } from '../graphics';

/**
 * Wave 18 Living Cryo-EM Biolab Actors:
 * 1. Sculpted 3D Lead Structural Biologist (open bright smiling face with 3D eyes/catchlights,
 *    arched eyebrows, sleek safety specs, back-tilted hair NEVER covering face, white lab coat
 *    over teal scrubs, molecular stylus) on an integrated observation bay.
 * 2. Illuminated Glass Cryo-EM Electron-Density Console with pre-rendered Fourier contour map
 *    and reactive phase-coded edge glow (ZERO PointLights).
 * 3. Translucent Cyan Cryo-EM Electron Beam Cone & vertical scanning density ring.
 * 4. Animated Emerald/Gold Small-Molecule Ligand Docking Probe gliding along a curved
 *    electrostatic guidance trajectory into the active binding pocket.
 * 5. Sparkling Golden-Emerald Hydrogen-Bond Lock arcs/beads & Lead Validated Stability Crown Halo.
 */

const STAGE_Y = -11.4;
const BAY_TOP_Y = STAGE_Y + 0.42; // -10.98, aligned with brushed-titanium specimen bezel top
const GUIDANCE_BEAD_COUNT = 12;
const HBOND_ARC_COUNT = 6;
const HBOND_BEADS_PER_ARC = 3;
const VALIDATION_DIAMOND_COUNT = 8;

const DEFAULT_POCKET_ANCHORS: ReadonlyArray<readonly [number, number, number]> = [
  [3.6, 3.48, 0.22],
  [-3.64, 3.3, 0.04],
  [4.04, -4.26, 0.28],
  [0.0, 5.65, -0.18],
  [-3.78, -3.54, -0.2],
  [0.26, 0.16, 5.26],
];

const CONE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CONE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uScanNormY;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  void main() {
    float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
    float rim = pow(clamp(1.0 - ndotv, 0.0, 1.0), 1.45);
    float core = 0.28 + 0.72 * rim;
    float edgeFadeTop = smoothstep(1.0, 0.82, vUv.y);
    float edgeFadeBot = smoothstep(0.0, 0.14, vUv.y);
    float band = exp(-pow((vUv.y - uScanNormY) * 8.5, 2.0));
    float ripples = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 3.8);
    float alpha = (core * 0.22 + band * 0.34 + ripples * 0.04) * edgeFadeTop * edgeFadeBot * uIntensity;
    vec3 col = mix(uColorA, uColorB, clamp(band * 0.8 + rim * 0.35, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
  }
`;

function createCryoConsoleScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep Cryo-EM clinical glass background
    const bg = ctx.createLinearGradient(0, 0, 512, 320);
    bg.addColorStop(0, '#061529');
    bg.addColorStop(1, '#0c2340');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 320);

    // Subtle calibration grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 24; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 24; y < 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Header bar
    ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
    ctx.fillRect(14, 12, 484, 30);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('CRYO-EM ELECTRON DENSITY // 2.1 A MAP', 24, 32);
    ctx.fillStyle = '#34d399';
    ctx.fillText('LOCK ACTIVE', 384, 32);

    // Left Fourier Electron-Density Contour Plot
    const cx = 148;
    const cy = 176;
    const radii = [92, 74, 56, 38, 22];
    const strokes = ['#0284c7', '#0ea5e9', '#38bdf8', '#10b981', '#fbbf24'];
    for (let i = 0; i < radii.length; i++) {
      ctx.beginPath();
      const r = radii[i];
      for (let a = 0; a <= 48; a++) {
        const theta = (a / 48) * Math.PI * 2;
        const wobble = 1 + 0.11 * Math.sin(theta * 3 + i) + 0.07 * Math.cos(theta * 5 - i);
        const px = cx + Math.cos(theta) * r * wobble;
        const py = cy + Math.sin(theta) * r * wobble * 0.88;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = strokes[i];
      ctx.lineWidth = i >= 3 ? 2.6 : 1.8;
      ctx.stroke();
    }

    // Center ligand pocket crosshair
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy + 14);
    ctx.stroke();

    // Right panel: Binding free-energy curve & pLDDT confidence bars
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillRect(274, 56, 220, 114);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.strokeRect(274, 56, 220, 114);

    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('BINDING AFFINITY dG', 286, 76);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('-11.42 kcal/mol', 286, 100);

    // Smooth docking energy funnel sparkline
    ctx.beginPath();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.6;
    const pts = [152, 146, 134, 128, 118, 124, 114, 110, 108];
    for (let i = 0; i < pts.length; i++) {
      const px = 288 + i * 24;
      const py = pts[i];
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Lower-right pLDDT confidence bar spectrum
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillRect(274, 184, 220, 116);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.strokeRect(274, 184, 220, 116);
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('H-BOND & pLDDT LOCK', 286, 204);

    const barHeights = [66, 74, 58, 78, 70, 62, 76, 80, 72];
    for (let i = 0; i < barHeights.length; i++) {
      const bh = barHeights[i];
      ctx.fillStyle = bh > 72 ? '#10b981' : bh > 62 ? '#38bdf8' : '#f59e0b';
      ctx.fillRect(288 + i * 21, 290 - bh, 13, bh);
    }

    // Outer illuminated frame accent
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 504, 312);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export class LivingBiolabActors {
  public readonly root = new THREE.Group();

  private readonly registry = new DisposableRegistry();

  // Animated scientist rig pivots
  private readonly scientistRoot = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftBrowPivot = new THREE.Group();
  private readonly rightBrowPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group(); // protein side, holds stylus
  private readonly rightForearmPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group(); // console side
  private readonly leftForearmPivot = new THREE.Group();

  // Stylus sightline beam & emissive tip
  private readonly stylusTipMat: THREE.MeshStandardMaterial;
  private readonly stylusBeamMesh: THREE.Mesh;
  private readonly stylusBeamMat: THREE.MeshBasicMaterial;

  // Cryo-EM workstation & bay reactive accents
  private readonly bayAccentMat: THREE.MeshStandardMaterial;
  private readonly consoleEdgeMat: THREE.MeshStandardMaterial;
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly holoVisorMat: THREE.MeshBasicMaterial;
  private readonly consoleCrownRing: THREE.Mesh;
  private readonly consoleCrownMat: THREE.MeshBasicMaterial;

  // Cryo-EM electron beam cone & scanning density ring
  private readonly beamConeMat: THREE.ShaderMaterial;
  private readonly scanRingGroup = new THREE.Group();
  private readonly scanRingOuterMat: THREE.MeshBasicMaterial;
  private readonly scanRingInnerMat: THREE.MeshBasicMaterial;
  private readonly lensApertureMat: THREE.MeshStandardMaterial;

  // Sculpted Small-Molecule Ligand Docking Probe & Curved Guidance Arc
  private readonly guidanceCurve: THREE.CatmullRomCurve3;
  private readonly guidanceTubeMat: THREE.MeshBasicMaterial;
  private readonly guidanceBeadsInst: THREE.InstancedMesh;
  private readonly guidanceBeadMat: THREE.MeshBasicMaterial;
  private readonly ligandProbeGroup = new THREE.Group();
  private readonly ligandReticleRing: THREE.Mesh;
  private readonly ligandReticleMat: THREE.MeshBasicMaterial;
  private readonly injectorRingMesh: THREE.Mesh;
  private readonly injectorRingMat: THREE.MeshBasicMaterial;

  // Golden-Emerald H-Bond Lock Arcs, Sparkling Pulse Beads & Binding Lock Rings
  private readonly hbondGroup = new THREE.Group();
  private readonly hbondCurves: THREE.CatmullRomCurve3[] = [];
  private readonly hbondTubeMeshes: THREE.Mesh[] = [];
  private readonly hbondArcMat: THREE.MeshBasicMaterial;
  private readonly hbondBeadsInst: THREE.InstancedMesh;
  private readonly hbondBeadMat: THREE.MeshBasicMaterial;
  private readonly lockRingInner: THREE.Mesh;
  private readonly lockRingOuter: THREE.Mesh;
  private readonly lockRingMat: THREE.MeshBasicMaterial;

  // Lead Validated Emerald Stability Halo
  private readonly validationGroup = new THREE.Group();
  private readonly validationCrownMat: THREE.MeshBasicMaterial;
  private readonly validationBaseMat: THREE.MeshBasicMaterial;
  private readonly validationDiamondsInst: THREE.InstancedMesh;
  private readonly validationDiamondMat: THREE.MeshBasicMaterial;

  // Pre-allocated animation scratch objects (ZERO per-frame heap allocations!)
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPosB = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  // Smoothed continuous animation states
  private smoothDockT = 0.06;
  private smoothScanIntensity = 0.85;
  private smoothGuidanceIntensity = 0.4;
  private smoothHbondIntensity = 0.06;
  private smoothValidationIntensity = 0.0;
  private smoothHeadPitch = 0.03;
  private smoothHeadYaw = -0.14;
  private smoothStylusRaise = 0.68;
  private isDarkMode = false;

  public constructor() {
    this.root.name = 'LivingBiolabActorsRoot';

    // Shared reactive accent materials (ZERO PointLights!)
    this.bayAccentMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.35,
      }),
    );

    this.consoleEdgeMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.3,
      }),
    );

    const screenTex = this.registry.track(createCryoConsoleScreenTexture());
    this.consoleScreenMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.72,
        roughness: 0.16,
        metalness: 0.08,
      }),
    );

    this.holoVisorMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        map: screenTex,
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.consoleCrownMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.stylusTipMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.35,
        roughness: 0.18,
        metalness: 0.2,
      }),
    );

    this.stylusBeamMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );

    this.beamConeMat = this.registry.track(
      new THREE.ShaderMaterial({
        vertexShader: CONE_VERTEX_SHADER,
        fragmentShader: CONE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.85 },
          uScanNormY: { value: 0.5 },
          uColorA: { value: new THREE.Color('#0284c7') },
          uColorB: { value: new THREE.Color('#38bdf8') },
        },
      }),
    );
    this.beamConeMat.userData.tvtCustomShader = 'CryoElectronBeamConeGLSL';

    this.scanRingOuterMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );

    this.scanRingInnerMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    );

    this.lensApertureMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.3,
      }),
    );

    // Curved electrostatic guidance trajectory from upper-front-right injector into active pocket
    this.guidanceCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(9.4, 5.2, 4.6),
        new THREE.Vector3(6.8, 4.5, 5.5),
        new THREE.Vector3(3.5, 2.4, 3.9),
        new THREE.Vector3(0.25, 0.22, 0.35),
      ],
      false,
      'catmullrom',
      0.5,
    );

    this.guidanceTubeMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );

    this.guidanceBeadMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );

    this.ligandReticleMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );

    this.injectorRingMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );

    this.hbondArcMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.hbondBeadMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.lockRingMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.validationCrownMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.validationBaseMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    this.validationDiamondMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    // Build all 5 modular visual subsystems
    const { stylusBeamMesh, consoleCrownRing } = this.buildWorkstationAndBiologist();
    this.stylusBeamMesh = stylusBeamMesh;
    this.consoleCrownRing = consoleCrownRing;

    this.buildCryoElectronBeam();

    const { guidanceBeadsInst, ligandReticleRing, injectorRingMesh } =
      this.buildLigandDockingProbe();
    this.guidanceBeadsInst = guidanceBeadsInst;
    this.ligandReticleRing = ligandReticleRing;
    this.injectorRingMesh = injectorRingMesh;

    const { hbondBeadsInst, lockRingInner, lockRingOuter } =
      this.buildHBondLockSystem(DEFAULT_POCKET_ANCHORS);
    this.hbondBeadsInst = hbondBeadsInst;
    this.lockRingInner = lockRingInner;
    this.lockRingOuter = lockRingOuter;

    this.validationDiamondsInst = this.buildValidationStabilityHalo();
  }

  private buildWorkstationAndBiologist(): {
    stylusBeamMesh: THREE.Mesh;
    consoleCrownRing: THREE.Mesh;
  } {
    // Grounded integrated Cryo-EM Observation Bay seamlessly anchored on right deck rim (100% clear of APBS shell!)
    const bayGroup = new THREE.Group();
    bayGroup.position.set(15.8, BAY_TOP_Y, -1.8);
    bayGroup.rotation.y = -0.34;
    this.root.add(bayGroup);

    const titaniumMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        roughness: 0.34,
        metalness: 0.68,
      }),
    );
    const darkAnodizedMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.42,
        metalness: 0.52,
      }),
    );
    const matPadMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.72,
        metalness: 0.08,
      }),
    );

    // Observation deck floor pad + grounded struts down into sub-deck
    const deckGeo = this.registry.track(new THREE.CylinderGeometry(3.85, 4.15, 0.34, 32));
    const deckMesh = new THREE.Mesh(deckGeo, titaniumMat);
    deckMesh.position.set(0.65, -0.17, 0.35);
    deckMesh.receiveShadow = true;
    bayGroup.add(deckMesh);

    const padGeo = this.registry.track(new THREE.CylinderGeometry(3.52, 3.55, 0.08, 32));
    const padMesh = new THREE.Mesh(padGeo, matPadMat);
    padMesh.position.set(0.65, 0.02, 0.35);
    padMesh.receiveShadow = true;
    bayGroup.add(padMesh);

    const bayRimGeo = this.registry.track(new THREE.TorusGeometry(3.82, 0.085, 10, 40));
    const bayRim = new THREE.Mesh(bayRimGeo, this.bayAccentMat);
    bayRim.rotation.x = Math.PI / 2;
    bayRim.position.set(0.65, 0.04, 0.35);
    bayGroup.add(bayRim);

    const strutGeo = this.registry.track(new THREE.CylinderGeometry(0.24, 0.32, 1.5, 14));
    for (const [sx, sz] of [
      [-1.0, 0.2],
      [2.1, 0.4],
      [0.6, 2.2],
    ]) {
      const strut = new THREE.Mesh(strutGeo, darkAnodizedMat);
      strut.position.set(sx, -0.95, sz);
      bayGroup.add(strut);
    }

    // ------------------------------------------------------------------
    // 1. SCULPTED 3D LEAD STRUCTURAL BIOLOGIST (Total height ~ 9.4 units)
    // ------------------------------------------------------------------
    this.scientistRoot.position.set(-0.35, 0.06, -0.35);
    bayGroup.add(this.scientistRoot);

    const skinMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4c7a6,
        roughness: 0.54,
        metalness: 0.02,
      }),
    );
    const cheekBlushMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xeba18d,
        roughness: 0.65,
        metalness: 0.0,
        transparent: true,
        opacity: 0.45,
      }),
    );
    const labCoatMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.58,
        metalness: 0.04,
      }),
    );
    const coatLapelMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.54,
        metalness: 0.06,
      }),
    );
    const tealScrubMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0d9488,
        roughness: 0.66,
        metalness: 0.04,
      }),
    );
    const trouserMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.76,
        metalness: 0.05,
      }),
    );
    const shoeMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.48,
        metalness: 0.08,
      }),
    );
    const shoeSoleMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.55,
        metalness: 0.1,
      }),
    );
    const hairMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x2a1f1c,
        roughness: 0.62,
        metalness: 0.08,
      }),
    );
    const browMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x261b18,
        roughness: 0.65,
        metalness: 0.04,
      }),
    );
    const scleraMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.18,
        roughness: 0.18,
        metalness: 0.0,
      }),
    );
    const irisMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        roughness: 0.14,
        metalness: 0.12,
      }),
    );
    const pupilMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x090d16,
      }),
    );
    const catchlightMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      }),
    );
    const smileMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xc86d60,
        roughness: 0.48,
        metalness: 0.02,
      }),
    );
    const specFrameMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.24,
        metalness: 0.72,
      }),
    );
    const specLensMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    const badgeMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.15,
      }),
    );

    // Legs & Clinical Footwear (planted firmly at y = 0)
    const legGeo = this.registry.track(new THREE.CapsuleGeometry(0.32, 3.05, 8, 14));
    const shoeGeo = this.registry.track(new THREE.CapsuleGeometry(0.24, 0.46, 6, 12));
    const soleGeo = this.registry.track(new THREE.BoxGeometry(0.48, 0.14, 0.96));

    for (const side of [-1, 1]) {
      const lx = side * 0.46;
      const leg = new THREE.Mesh(legGeo, trouserMat);
      leg.position.set(lx, 2.02, 0);
      leg.castShadow = true;
      this.scientistRoot.add(leg);

      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(lx, 0.26, 0.18);
      shoe.castShadow = true;
      this.scientistRoot.add(shoe);

      const sole = new THREE.Mesh(soleGeo, shoeSoleMat);
      sole.position.set(lx, 0.08, 0.16);
      this.scientistRoot.add(sole);
    }

    // Upper-body breathing torso pivot at waist height (y = 3.75)
    this.torsoPivot.position.set(0, 3.75, 0);
    this.scientistRoot.add(this.torsoPivot);

    // Inner Teal Scrub Top (cleanly visible through open front V of white lab coat!)
    const scrubTorsoGeo = this.registry.track(new THREE.CylinderGeometry(0.84, 0.72, 2.55, 20));
    const scrubTorso = new THREE.Mesh(scrubTorsoGeo, tealScrubMat);
    scrubTorso.position.set(0, 1.48, 0.08);
    scrubTorso.scale.set(1.06, 1.0, 0.76);
    scrubTorso.castShadow = true;
    this.torsoPivot.add(scrubTorso);

    // Crisp White Tailored Lab Coat — Continuous Seamless Upper + Skirt Shell (open front V showing teal scrub!)
    const coatUpperGeo = this.registry.track(
      new THREE.CylinderGeometry(0.95, 0.9, 2.75, 22, 1, false, 0.44, Math.PI * 2 - 0.88),
    );
    const coatUpper = new THREE.Mesh(coatUpperGeo, labCoatMat);
    coatUpper.position.set(0, 1.36, 0.0);
    coatUpper.scale.set(1.1, 1.0, 0.85);
    coatUpper.castShadow = true;
    this.torsoPivot.add(coatUpper);

    // Lower flared lab coat skirt overlapping waist cleanly (ZERO waist seam!)
    const coatSkirtGeo = this.registry.track(
      new THREE.CylinderGeometry(0.9, 1.18, 2.35, 22, 1, false, 0.36, Math.PI * 2 - 0.72),
    );
    const coatSkirt = new THREE.Mesh(coatSkirtGeo, labCoatMat);
    coatSkirt.position.set(0, -0.78, -0.02);
    coatSkirt.scale.set(1.09, 1.0, 0.87);
    coatSkirt.castShadow = true;
    this.torsoPivot.add(coatSkirt);

    // Sculpted Shoulder Cap & Lab Coat Collar Lapels
    const shoulderGeo = this.registry.track(new THREE.CapsuleGeometry(0.46, 1.48, 8, 16));
    const shoulderMesh = new THREE.Mesh(shoulderGeo, labCoatMat);
    shoulderMesh.rotation.z = Math.PI / 2;
    shoulderMesh.position.set(0, 2.56, -0.02);
    shoulderMesh.scale.set(1.0, 1.0, 0.82);
    shoulderMesh.castShadow = true;
    this.torsoPivot.add(shoulderMesh);

    const lapelGeo = this.registry.track(new THREE.BoxGeometry(0.28, 1.15, 0.14));
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, coatLapelMat);
      lapel.position.set(side * 0.48, 2.14, 0.64);
      lapel.rotation.z = -side * 0.24;
      lapel.rotation.y = side * 0.25;
      this.torsoPivot.add(lapel);
    }

    // Cobalt Structural Biology Research ID Badge on Left Chest Pocket
    const badgeGeo = this.registry.track(new THREE.BoxGeometry(0.36, 0.46, 0.06));
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0.58, 1.88, 0.72);
    badge.rotation.y = 0.22;
    this.torsoPivot.add(badge);

    // Neck
    const neckGeo = this.registry.track(new THREE.CylinderGeometry(0.28, 0.34, 0.68, 16));
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 3.04, 0.02);
    this.torsoPivot.add(neck);

    // ------------------------------------------------------------------
    // EXPRESSIVE 3D HEAD & FACE (100% Open Bright Face, Back-Tilted Hair!)
    // ------------------------------------------------------------------
    this.headPivot.position.set(0, 3.92, 0.04);
    this.torsoPivot.add(this.headPivot);

    // Sculpted natural oval head
    const headGeo = this.registry.track(new THREE.SphereGeometry(0.88, 24, 18));
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(0.88, 1.02, 0.9);
    headMesh.castShadow = true;
    this.headPivot.add(headMesh);

    // Subtle Ears on +/-X
    const earGeo = this.registry.track(new THREE.SphereGeometry(0.16, 10, 8));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.55, 1.15, 0.8);
      ear.position.set(side * 0.76, -0.02, -0.02);
      this.headPivot.add(ear);
    }

    // Sculpted Nose on +Z
    const noseGeo = this.registry.track(new THREE.SphereGeometry(0.088, 10, 8));
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.scale.set(0.85, 1.25, 1.18);
    nose.position.set(0, -0.05, 0.8);
    this.headPivot.add(nose);

    // Soft Warm Cheek Blush Pads
    const blushGeo = this.registry.track(new THREE.SphereGeometry(0.13, 10, 8));
    for (const side of [-1, 1]) {
      const blush = new THREE.Mesh(blushGeo, cheekBlushMat);
      blush.scale.set(1.25, 0.75, 0.35);
      blush.position.set(side * 0.42, -0.14, 0.67);
      this.headPivot.add(blush);
    }

    // 3D Eyes: White Sclera + Deep Iris + Dark Pupil + Bright White Catchlight!
    const scleraGeo = this.registry.track(new THREE.SphereGeometry(0.145, 14, 12));
    const irisGeo = this.registry.track(new THREE.SphereGeometry(0.088, 12, 10));
    const pupilGeo = this.registry.track(new THREE.SphereGeometry(0.05, 10, 8));
    const catchlightGeo = this.registry.track(new THREE.SphereGeometry(0.028, 8, 8));

    for (const side of [-1, 1]) {
      const ex = side * 0.27;
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.1, 0.9, 0.56);
      sclera.position.set(ex, 0.1, 0.71);
      this.headPivot.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.0, 0.55);
      iris.position.set(ex, 0.1, 0.768);
      this.headPivot.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.55);
      pupil.position.set(ex, 0.1, 0.798);
      this.headPivot.add(pupil);

      const glint = new THREE.Mesh(catchlightGeo, catchlightMat);
      glint.position.set(ex + 0.032, 0.132, 0.822);
      this.headPivot.add(glint);
    }

    // Arched Expressive Eyebrows (animated vertically for micro-expressions!)
    const browGeo = this.registry.track(
      new THREE.TorusGeometry(0.155, 0.026, 8, 14, Math.PI * 0.62),
    );
    const leftBrow = new THREE.Mesh(browGeo, browMat);
    leftBrow.rotation.z = Math.PI * 0.19;
    this.leftBrowPivot.position.set(0.27, 0.21, 0.74);
    this.leftBrowPivot.add(leftBrow);
    this.headPivot.add(this.leftBrowPivot);

    const rightBrow = new THREE.Mesh(browGeo, browMat);
    rightBrow.rotation.z = Math.PI * 0.19;
    this.rightBrowPivot.position.set(-0.27, 0.21, 0.74);
    this.rightBrowPivot.add(rightBrow);
    this.headPivot.add(this.rightBrowPivot);

    // Warm Confident Smiling Mouth (U-arc oriented upward at corners!)
    const smileGeo = this.registry.track(
      new THREE.TorusGeometry(0.19, 0.028, 8, 16, Math.PI * 0.72),
    );
    const smile = new THREE.Mesh(smileGeo, smileMat);
    smile.rotation.z = Math.PI * 1.14;
    smile.position.set(0, -0.21, 0.74);
    this.headPivot.add(smile);

    // Sleek Lab Safety Specs (thin cyan-titanium frame + clear glass lens, NEVER hiding eyes!)
    const lensRimGeo = this.registry.track(new THREE.TorusGeometry(0.195, 0.022, 8, 22));
    const lensGlassGeo = this.registry.track(new THREE.CircleGeometry(0.185, 20));
    const templeGeo = this.registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.84, 8));

    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(lensRimGeo, specFrameMat);
      rim.position.set(side * 0.28, 0.1, 0.845);
      this.headPivot.add(rim);

      const glass = new THREE.Mesh(lensGlassGeo, specLensMat);
      glass.position.set(side * 0.28, 0.1, 0.842);
      this.headPivot.add(glass);

      const temple = new THREE.Mesh(templeGeo, specFrameMat);
      temple.rotation.x = Math.PI / 2;
      temple.position.set(side * 0.56, 0.12, 0.44);
      temple.rotation.z = -side * 0.18;
      this.headPivot.add(temple);
    }

    const bridgeGeo = this.registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8));
    const bridge = new THREE.Mesh(bridgeGeo, specFrameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.12, 0.85);
    this.headPivot.add(bridge);

    // BACK-TILTED SCULPTED HAIR (thetaLength = 0.46*PI <= 0.5*PI, tilted back -0.62 rad -> ZERO face overlap!)
    const hairCrownGeo = this.registry.track(
      new THREE.SphereGeometry(0.92, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.46),
    );
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
    hairCrown.scale.set(0.92, 1.0, 0.94);
    hairCrown.rotation.x = -0.62;
    hairCrown.position.set(0, 0.16, -0.14);
    hairCrown.castShadow = true;
    this.headPivot.add(hairCrown);

    // Back occipital hair volume & neat laboratory bun strictly behind z <= -0.35
    const backHairGeo = this.registry.track(new THREE.SphereGeometry(0.72, 16, 14));
    const backHair = new THREE.Mesh(backHairGeo, hairMat);
    backHair.scale.set(1.02, 0.96, 0.72);
    backHair.position.set(0, 0.06, -0.44);
    this.headPivot.add(backHair);

    const hairBunGeo = this.registry.track(new THREE.SphereGeometry(0.32, 14, 12));
    const hairBun = new THREE.Mesh(hairBunGeo, hairMat);
    hairBun.position.set(0, 0.14, -0.94);
    this.headPivot.add(hairBun);

    // ------------------------------------------------------------------
    // ARTICULATED ARMS + MOLECULAR STYLUS (Right Arm = -X protein side)
    // ------------------------------------------------------------------
    const upperArmGeo = this.registry.track(new THREE.CapsuleGeometry(0.24, 1.08, 8, 12));
    const forearmGeo = this.registry.track(new THREE.CapsuleGeometry(0.2, 1.02, 8, 12));
    const cuffGeo = this.registry.track(new THREE.CylinderGeometry(0.21, 0.21, 0.18, 12));
    const handGeo = this.registry.track(new THREE.SphereGeometry(0.2, 12, 10));

    // Right Arm (-X, closest to protein: raises & points Molecular Stylus toward active site!)
    this.rightArmPivot.position.set(-1.12, 2.52, 0.02);
    this.torsoPivot.add(this.rightArmPivot);

    const rUpperArm = new THREE.Mesh(upperArmGeo, labCoatMat);
    rUpperArm.position.set(0, -0.68, 0);
    rUpperArm.castShadow = true;
    this.rightArmPivot.add(rUpperArm);

    this.rightForearmPivot.position.set(0, -1.32, 0);
    this.rightArmPivot.add(this.rightForearmPivot);

    const rForearm = new THREE.Mesh(forearmGeo, labCoatMat);
    rForearm.position.set(0, -0.58, 0);
    rForearm.castShadow = true;
    this.rightForearmPivot.add(rForearm);

    const rCuff = new THREE.Mesh(cuffGeo, tealScrubMat);
    rCuff.position.set(0, -1.12, 0);
    this.rightForearmPivot.add(rCuff);

    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.scale.set(0.95, 1.1, 0.85);
    rHand.position.set(0, -1.3, 0.04);
    this.rightForearmPivot.add(rHand);

    // Sleek Titanium & Cobalt Molecular Stylus held in Right Hand
    const stylusGroup = new THREE.Group();
    stylusGroup.position.set(-0.08, -1.34, 0.12);
    stylusGroup.rotation.z = -1.18;
    stylusGroup.rotation.x = 0.22;
    this.rightForearmPivot.add(stylusGroup);

    const stylusShaftGeo = this.registry.track(new THREE.CylinderGeometry(0.055, 0.075, 1.85, 12));
    const stylusShaft = new THREE.Mesh(stylusShaftGeo, darkAnodizedMat);
    stylusShaft.position.y = 0.62;
    stylusGroup.add(stylusShaft);

    const stylusGripGeo = this.registry.track(new THREE.CylinderGeometry(0.082, 0.082, 0.45, 12));
    const stylusGrip = new THREE.Mesh(stylusGripGeo, specFrameMat);
    stylusGrip.position.y = 0.18;
    stylusGroup.add(stylusGrip);

    const stylusTipGeo = this.registry.track(new THREE.ConeGeometry(0.068, 0.28, 12));
    const stylusTip = new THREE.Mesh(stylusTipGeo, this.stylusTipMat);
    stylusTip.position.y = 1.66;
    stylusGroup.add(stylusTip);

    // Translucent cyan targeting sight beam projecting out of molecular stylus tip
    const beamGeo = this.registry.track(new THREE.CylinderGeometry(0.025, 0.085, 6.2, 10, 1, true));
    const stylusBeamMesh = new THREE.Mesh(beamGeo, this.stylusBeamMat);
    stylusBeamMesh.position.y = 4.86;
    stylusGroup.add(stylusBeamMesh);

    // Left Arm (+X, console side: operates illuminated glass Cryo-EM console)
    this.leftArmPivot.position.set(1.12, 2.52, 0.02);
    this.torsoPivot.add(this.leftArmPivot);

    const lUpperArm = new THREE.Mesh(upperArmGeo, labCoatMat);
    lUpperArm.position.set(0, -0.68, 0);
    lUpperArm.castShadow = true;
    this.leftArmPivot.add(lUpperArm);

    this.leftForearmPivot.position.set(0, -1.32, 0);
    this.leftArmPivot.add(this.leftForearmPivot);

    const lForearm = new THREE.Mesh(forearmGeo, labCoatMat);
    lForearm.position.set(0, -0.58, 0);
    lForearm.castShadow = true;
    this.leftForearmPivot.add(lForearm);

    const lCuff = new THREE.Mesh(cuffGeo, tealScrubMat);
    lCuff.position.set(0, -1.12, 0);
    this.leftForearmPivot.add(lCuff);

    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.scale.set(0.95, 1.1, 0.85);
    lHand.position.set(0, -1.3, 0.04);
    this.leftForearmPivot.add(lHand);

    // ------------------------------------------------------------------
    // 2. ILLUMINATED GLASS CRYO-EM ELECTRON-DENSITY CONSOLE
    // ------------------------------------------------------------------
    const consoleGroup = new THREE.Group();
    // Placed right beside biologist's left hand at waist height so face & torso stay 100% clear!
    consoleGroup.position.set(1.82, 0.06, 1.15);
    consoleGroup.rotation.y = -0.32;
    bayGroup.add(consoleGroup);

    // Sleek angled machined pedestal
    const pedestalBaseGeo = this.registry.track(new THREE.CylinderGeometry(0.86, 1.08, 0.28, 24));
    const pedestalBase = new THREE.Mesh(pedestalBaseGeo, darkAnodizedMat);
    pedestalBase.position.y = 0.14;
    pedestalBase.receiveShadow = true;
    consoleGroup.add(pedestalBase);

    const pedestalColGeo = this.registry.track(new THREE.BoxGeometry(0.58, 3.65, 0.44));
    const pedestalCol = new THREE.Mesh(pedestalColGeo, titaniumMat);
    pedestalCol.position.set(0, 1.98, -0.18);
    pedestalCol.rotation.x = 0.12;
    pedestalCol.castShadow = true;
    consoleGroup.add(pedestalCol);

    // Emissive vertical telemetry accent bar on pedestal spine
    const spineStripGeo = this.registry.track(new THREE.BoxGeometry(0.12, 2.8, 0.08));
    const spineStrip = new THREE.Mesh(spineStripGeo, this.consoleEdgeMat);
    spineStrip.position.set(0, 2.0, 0.06);
    spineStrip.rotation.x = 0.12;
    consoleGroup.add(spineStrip);

    // Angled Illuminated Glass Cryo-EM Console Table (facing viewer + biologist)
    const deskPivot = new THREE.Group();
    deskPivot.position.set(0, 3.85, 0.25);
    deskPivot.rotation.x = -0.58;
    consoleGroup.add(deskPivot);

    const chassisGeo = this.registry.track(new THREE.BoxGeometry(3.26, 2.12, 0.16));
    const chassis = new THREE.Mesh(chassisGeo, darkAnodizedMat);
    chassis.castShadow = true;
    deskPivot.add(chassis);

    const edgeGlowGeo = this.registry.track(new THREE.BoxGeometry(3.38, 2.24, 0.08));
    const edgeGlow = new THREE.Mesh(edgeGlowGeo, this.consoleEdgeMat);
    edgeGlow.position.z = -0.02;
    deskPivot.add(edgeGlow);

    const screenGeo = this.registry.track(new THREE.PlaneGeometry(3.04, 1.9));
    const screenMesh = new THREE.Mesh(screenGeo, this.consoleScreenMat);
    screenMesh.position.z = 0.095;
    deskPivot.add(screenMesh);

    // Floating holographic upper density visor projecting cleanly above console desk
    const holoVisorGeo = this.registry.track(new THREE.PlaneGeometry(2.55, 1.48));
    const holoVisor = new THREE.Mesh(holoVisorGeo, this.holoVisorMat);
    holoVisor.position.set(0.18, 5.42, -0.55);
    holoVisor.rotation.x = -0.14;
    holoVisor.rotation.y = -0.12;
    consoleGroup.add(holoVisor);

    // Emerald Validation Confirmation Halo Ring circling the Cryo-EM Console
    const crownGeo = this.registry.track(new THREE.TorusGeometry(2.15, 0.075, 10, 42));
    const consoleCrownRing = new THREE.Mesh(crownGeo, this.consoleCrownMat);
    consoleCrownRing.rotation.x = Math.PI / 2;
    consoleCrownRing.position.set(0, 4.35, 0.1);
    consoleGroup.add(consoleCrownRing);

    return { stylusBeamMesh, consoleCrownRing };
  }

  private buildCryoElectronBeam(): void {
    // Overhead precision Cryo-EM Electromagnetic Objective Lens Ring (cleanly crowning protein below top HUD)
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0, 9.15, 0);
    this.root.add(lensGroup);

    const lensTitaniumMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        roughness: 0.28,
        metalness: 0.74,
      }),
    );
    const lensSapphireMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        roughness: 0.26,
        metalness: 0.62,
      }),
    );

    const outerRingGeo = this.registry.track(new THREE.TorusGeometry(3.2, 0.24, 12, 40));
    const outerRing = new THREE.Mesh(outerRingGeo, lensTitaniumMat);
    outerRing.rotation.x = Math.PI / 2;
    lensGroup.add(outerRing);

    const collarGeo = this.registry.track(new THREE.TorusGeometry(2.65, 0.15, 10, 36));
    const collar = new THREE.Mesh(collarGeo, lensSapphireMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.14;
    lensGroup.add(collar);

    const apertureGeo = this.registry.track(new THREE.TorusGeometry(2.3, 0.09, 10, 36));
    const aperture = new THREE.Mesh(apertureGeo, this.lensApertureMat);
    aperture.rotation.x = Math.PI / 2;
    aperture.position.y = -0.24;
    lensGroup.add(aperture);

    // Soft translucent vertical Cyan Cryo-EM Electron Beam Cone
    const coneGeo = this.registry.track(new THREE.CylinderGeometry(2.3, 8.4, 20.0, 40, 1, true));
    const coneMesh = new THREE.Mesh(coneGeo, this.beamConeMat);
    coneMesh.position.set(0, -1.0, 0);
    coneMesh.renderOrder = 3;
    this.root.add(coneMesh);

    // Sweeping horizontal electron-density scanning ring
    const scanOuterGeo = this.registry.track(new THREE.TorusGeometry(9.2, 0.09, 10, 48));
    const scanOuter = new THREE.Mesh(scanOuterGeo, this.scanRingOuterMat);
    scanOuter.rotation.x = Math.PI / 2;
    this.scanRingGroup.add(scanOuter);

    const scanInnerGeo = this.registry.track(new THREE.TorusGeometry(6.8, 0.06, 8, 40));
    const scanInner = new THREE.Mesh(scanInnerGeo, this.scanRingInnerMat);
    scanInner.rotation.x = Math.PI / 2;
    this.scanRingGroup.add(scanInner);

    this.root.add(this.scanRingGroup);
  }

  private buildLigandDockingProbe(): {
    guidanceBeadsInst: THREE.InstancedMesh;
    ligandReticleRing: THREE.Mesh;
    injectorRingMesh: THREE.Mesh;
  } {
    // Translucent curved electrostatic guidance trajectory tube
    const tubeGeo = this.registry.track(new THREE.TubeGeometry(this.guidanceCurve, 36, 0.095, 8, false));
    const tubeMesh = new THREE.Mesh(tubeGeo, this.guidanceTubeMat);
    tubeMesh.renderOrder = 3;
    this.root.add(tubeMesh);

    // Injection emitter halo ring at the trajectory launch point
    const launchPos = this.guidanceCurve.getPoint(0);
    const launchTan = this.guidanceCurve.getTangent(0);
    const injGeo = this.registry.track(new THREE.TorusGeometry(1.35, 0.085, 10, 32));
    const injectorRingMesh = new THREE.Mesh(injGeo, this.injectorRingMat);
    injectorRingMesh.position.copy(launchPos);
    injectorRingMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), launchTan);
    this.root.add(injectorRingMesh);

    // 12 Animated Golden-Emerald Electrostatic Waypoint Beads along guidance trajectory (1 InstancedMesh!)
    const beadGeo = this.registry.track(new THREE.SphereGeometry(0.19, 10, 8));
    const guidanceBeadsInst = new THREE.InstancedMesh(
      beadGeo,
      this.guidanceBeadMat,
      GUIDANCE_BEAD_COUNT,
    );
    guidanceBeadsInst.renderOrder = 4;
    this.root.add(guidanceBeadsInst);

    // Sculpted Emerald & Gold Small-Molecule Drug-Candidate Probe
    const emeraldMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        roughness: 0.16,
        metalness: 0.28,
      }),
    );
    const goldMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.52,
        roughness: 0.18,
        metalness: 0.65,
      }),
    );
    const cobaltMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.35,
      }),
    );
    const bondMetalMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.24,
        metalness: 0.78,
      }),
    );

    const atomCoords: Array<{ pos: [number, number, number]; r: number; mat: THREE.Material }> = [
      // Central emerald-gold 6-member pharmacophore ring
      { pos: [0.68, 0.0, 0.0], r: 0.32, mat: emeraldMat },
      { pos: [0.34, 0.59, 0.08], r: 0.3, mat: goldMat },
      { pos: [-0.34, 0.59, -0.06], r: 0.32, mat: emeraldMat },
      { pos: [-0.68, 0.0, 0.04], r: 0.34, mat: goldMat },
      { pos: [-0.34, -0.59, 0.08], r: 0.3, mat: emeraldMat },
      { pos: [0.34, -0.59, -0.08], r: 0.3, mat: goldMat },
      // Pendant H-bond warhead & halogen substituents
      { pos: [1.34, 0.28, 0.24], r: 0.36, mat: cobaltMat },
      { pos: [-1.32, -0.32, -0.22], r: 0.36, mat: emeraldMat },
      { pos: [0.02, 1.18, 0.26], r: 0.28, mat: goldMat },
      { pos: [-0.04, -1.16, -0.22], r: 0.28, mat: cobaltMat },
    ];

    const sphereGeo = this.registry.track(new THREE.SphereGeometry(1, 14, 12));
    for (const a of atomCoords) {
      const m = new THREE.Mesh(sphereGeo, a.mat);
      m.position.set(a.pos[0], a.pos[1], a.pos[2]);
      m.scale.setScalar(a.r);
      m.castShadow = true;
      this.ligandProbeGroup.add(m);
    }

    const bonds: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [0, 6],
      [3, 7],
      [1, 8],
      [4, 9],
    ];
    const bondGeo = this.registry.track(new THREE.CylinderGeometry(0.095, 0.095, 1.0, 10));
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (const [ia, ib] of bonds) {
      vA.set(...atomCoords[ia].pos);
      vB.set(...atomCoords[ib].pos);
      dir.subVectors(vB, vA);
      const len = dir.length();
      mid.addVectors(vA, vB).multiplyScalar(0.5);
      const bm = new THREE.Mesh(bondGeo, bondMetalMat);
      bm.position.copy(mid);
      bm.scale.set(1, len, 1);
      bm.quaternion.setFromUnitVectors(this.upVec, dir.normalize());
      this.ligandProbeGroup.add(bm);
    }

    // Translucent docking guidance reticle halo wrapping the sculpted ligand probe
    const reticleGeo = this.registry.track(new THREE.TorusGeometry(1.75, 0.07, 10, 32));
    const ligandReticleRing = new THREE.Mesh(reticleGeo, this.ligandReticleMat);
    this.ligandProbeGroup.add(ligandReticleRing);

    this.ligandProbeGroup.position.copy(launchPos);
    this.root.add(this.ligandProbeGroup);

    return { guidanceBeadsInst, ligandReticleRing, injectorRingMesh };
  }

  private buildHBondLockSystem(
    anchors: ReadonlyArray<readonly [number, number, number]>,
  ): {
    hbondBeadsInst: THREE.InstancedMesh;
    lockRingInner: THREE.Mesh;
    lockRingOuter: THREE.Mesh;
  } {
    this.root.add(this.hbondGroup);
    this.rebuildHBondArcs(anchors);

    const sparkGeo = this.registry.track(new THREE.SphereGeometry(0.22, 10, 8));
    const hbondBeadsInst = new THREE.InstancedMesh(
      sparkGeo,
      this.hbondBeadMat,
      HBOND_ARC_COUNT * HBOND_BEADS_PER_ARC,
    );
    hbondBeadsInst.renderOrder = 5;
    this.hbondGroup.add(hbondBeadsInst);

    const lockInnerGeo = this.registry.track(new THREE.TorusGeometry(4.5, 0.095, 10, 44));
    const lockRingInner = new THREE.Mesh(lockInnerGeo, this.lockRingMat);
    lockRingInner.position.set(0.25, 0.22, 0.35);
    lockRingInner.renderOrder = 4;
    this.hbondGroup.add(lockRingInner);

    const lockOuterGeo = this.registry.track(new THREE.TorusGeometry(5.35, 0.075, 10, 48));
    const lockRingOuter = new THREE.Mesh(lockOuterGeo, this.hbondArcMat);
    lockRingOuter.position.set(0.25, 0.22, 0.35);
    lockRingOuter.rotation.x = Math.PI / 2;
    lockRingOuter.renderOrder = 4;
    this.hbondGroup.add(lockRingOuter);

    return { hbondBeadsInst, lockRingInner, lockRingOuter };
  }

  private rebuildHBondArcs(anchors: ReadonlyArray<readonly [number, number, number]>): void {
    for (const oldMesh of this.hbondTubeMeshes) {
      this.hbondGroup.remove(oldMesh);
      oldMesh.geometry.dispose();
    }
    this.hbondTubeMeshes.length = 0;
    this.hbondCurves.length = 0;

    const pocketCenter = new THREE.Vector3(0.25, 0.22, 0.35);
    const count = Math.min(HBOND_ARC_COUNT, anchors.length);
    for (let i = 0; i < count; i++) {
      const target = new THREE.Vector3(anchors[i][0], anchors[i][1], anchors[i][2]);
      const mid = pocketCenter.clone().lerp(target, 0.5);
      mid.y += 0.65;
      mid.z += (i % 2 === 0 ? 1 : -1) * 0.45;
      const curve = new THREE.CatmullRomCurve3([pocketCenter.clone(), mid, target]);
      this.hbondCurves.push(curve);

      const arcGeo = new THREE.TubeGeometry(curve, 18, 0.115, 8, false);
      const arcMesh = new THREE.Mesh(arcGeo, this.hbondArcMat);
      arcMesh.renderOrder = 4;
      this.hbondGroup.add(arcMesh);
      this.hbondTubeMeshes.push(arcMesh);
    }
  }

  private buildValidationStabilityHalo(): THREE.InstancedMesh {
    this.root.add(this.validationGroup);

    // Emerald stability crown halo above folded protein
    const crownOuterGeo = this.registry.track(new THREE.TorusGeometry(7.9, 0.14, 12, 56));
    const crownOuter = new THREE.Mesh(crownOuterGeo, this.validationCrownMat);
    crownOuter.rotation.x = Math.PI / 2;
    crownOuter.position.set(0, 8.6, 0);
    crownOuter.renderOrder = 4;
    this.validationGroup.add(crownOuter);

    const crownInnerGeo = this.registry.track(new THREE.TorusGeometry(6.7, 0.08, 10, 48));
    const crownInner = new THREE.Mesh(crownInnerGeo, this.validationBaseMat);
    crownInner.rotation.x = Math.PI / 2;
    crownInner.position.set(0, 8.95, 0);
    crownInner.renderOrder = 4;
    this.validationGroup.add(crownInner);

    // Matching emerald confirmation ring grounding the optical stage deck
    const deckHaloGeo = this.registry.track(new THREE.TorusGeometry(12.2, 0.16, 10, 64));
    const deckHalo = new THREE.Mesh(deckHaloGeo, this.validationBaseMat);
    deckHalo.rotation.x = Math.PI / 2;
    deckHalo.position.set(0, STAGE_Y + 0.34, 0);
    deckHalo.renderOrder = 4;
    this.validationGroup.add(deckHalo);

    // 8 floating golden-emerald confirmation diamond beacons orbiting the validation crown
    const diamondGeo = this.registry.track(new THREE.OctahedronGeometry(0.42, 0));
    const diamondsInst = new THREE.InstancedMesh(
      diamondGeo,
      this.validationDiamondMat,
      VALIDATION_DIAMOND_COUNT,
    );
    diamondsInst.renderOrder = 5;
    this.validationGroup.add(diamondsInst);

    return diamondsInst;
  }

  public syncPocketAnchors(structure: ProteinStructure): void {
    const pocket = structure.residues.filter((r) => r.isPocketAnchor).slice(0, HBOND_ARC_COUNT);
    if (pocket.length < 3) return;
    const coords = pocket.map(
      (r) => [r.sidechainX, r.sidechainY, r.sidechainZ] as readonly [number, number, number],
    );
    this.rebuildHBondArcs(coords);
  }

  public setDarkMode(isDark: boolean): void {
    this.isDarkMode = isDark;
  }

  public update(dt: number, elapsedSec: number, frame: BiolabChoreographyFrame): void {
    const dampDt = Math.max(dt, 0.016);

    // Smooth continuous actor responses (zero jarring jumps on phase click!)
    this.smoothDockT = dampValue(this.smoothDockT, frame.ligandDockT, 6.8, dampDt);
    this.smoothScanIntensity = dampValue(
      this.smoothScanIntensity,
      frame.scanConeIntensity,
      5.5,
      dampDt,
    );
    this.smoothGuidanceIntensity = dampValue(
      this.smoothGuidanceIntensity,
      frame.guidanceArcIntensity,
      5.5,
      dampDt,
    );
    this.smoothHbondIntensity = dampValue(
      this.smoothHbondIntensity,
      frame.hbondLockIntensity,
      6.4,
      dampDt,
    );
    this.smoothValidationIntensity = dampValue(
      this.smoothValidationIntensity,
      frame.validationHaloIntensity,
      5.8,
      dampDt,
    );
    this.smoothHeadPitch = dampValue(this.smoothHeadPitch, frame.scientistHeadPitch, 6.0, dampDt);
    this.smoothHeadYaw = dampValue(this.smoothHeadYaw, frame.scientistHeadYaw, 5.5, dampDt);
    this.smoothStylusRaise = dampValue(
      this.smoothStylusRaise,
      frame.stylusRaiseRad,
      5.8,
      dampDt,
    );

    const darkBoost = this.isDarkMode ? 1.24 : 1.0;

    // ------------------------------------------------------------------
    // 1. LEAD STRUCTURAL BIOLOGIST NATURAL BREATHING & GESTURES
    // ------------------------------------------------------------------
    const breath = Math.sin(elapsedSec * 2.15);
    this.torsoPivot.position.y = 3.75 + breath * 0.045;
    this.torsoPivot.rotation.z = Math.sin(elapsedSec * 0.9) * 0.022;

    this.headPivot.rotation.x = this.smoothHeadPitch;
    this.headPivot.rotation.y = this.smoothHeadYaw;
    this.headPivot.rotation.z = Math.sin(elapsedSec * 1.15) * 0.03;

    // Expressive eyebrow lift during H-Bond Lock & Lead Validated
    const browLift =
      0.21 + (this.smoothHbondIntensity * 0.02 + this.smoothValidationIntensity * 0.028);
    this.leftBrowPivot.position.y = browLift;
    this.rightBrowPivot.position.y = browLift;

    // Right arm (-X protein side) pointing molecular stylus gracefully at protein ribbon/pocket
    this.rightArmPivot.rotation.z = -this.smoothStylusRaise;
    this.rightArmPivot.rotation.x = -0.32 + Math.sin(elapsedSec * 1.65) * 0.07;
    this.rightForearmPivot.rotation.x = -0.58 + Math.sin(elapsedSec * 2.1) * 0.08;
    this.rightForearmPivot.rotation.z = -0.24;

    // Left arm (+X console side) gently sweeping & tapping over illuminated Cryo-EM glass desk
    const tapWave = Math.sin(frame.consoleGesturePhase * Math.PI * 2);
    this.leftArmPivot.rotation.z = 0.42 + tapWave * 0.06;
    this.leftArmPivot.rotation.x = -0.56 + Math.cos(elapsedSec * 1.5) * 0.08;
    this.leftForearmPivot.rotation.x = -0.58 + tapWave * 0.14;
    this.leftForearmPivot.rotation.z = 0.18;

    // Stylus sightline beam & reactive phase accent color
    this.tmpColor.set(frame.consoleAccentHex);
    this.bayAccentMat.color.lerp(this.tmpColor, 0.14);
    this.bayAccentMat.emissive.lerp(this.tmpColor, 0.14);
    this.consoleEdgeMat.color.lerp(this.tmpColor, 0.14);
    this.consoleEdgeMat.emissive.lerp(this.tmpColor, 0.14);
    this.stylusTipMat.color.lerp(this.tmpColor, 0.18);
    this.stylusTipMat.emissive.lerp(this.tmpColor, 0.18);
    this.stylusBeamMat.color.lerp(this.tmpColor, 0.18);

    this.stylusBeamMat.opacity = Math.min(0.44, frame.stylusBeamIntensity * 0.38 * darkBoost);
    this.stylusBeamMesh.visible = this.stylusBeamMat.opacity > 0.03;
    this.consoleScreenMat.emissiveIntensity = (0.68 + this.smoothValidationIntensity * 0.25) * darkBoost;
    this.holoVisorMat.opacity = 0.62 + 0.14 * Math.sin(elapsedSec * 2.4) + this.smoothValidationIntensity * 0.16;

    // Console confirmation crown ring
    this.consoleCrownMat.opacity = Math.min(0.82, this.smoothValidationIntensity * 0.78);
    this.consoleCrownRing.visible = this.consoleCrownMat.opacity > 0.02;
    this.consoleCrownRing.rotation.z = elapsedSec * 0.6;
    const consoleCrownScale = 0.96 + 0.06 * Math.sin(elapsedSec * 3.0);
    this.consoleCrownRing.scale.setScalar(consoleCrownScale);

    // ------------------------------------------------------------------
    // 2. CRYO-EM ELECTRON BEAM CONE & SCANNING RING (Phase-reactive spectrum!)
    // ------------------------------------------------------------------
    this.beamConeMat.uniforms.uTime.value = elapsedSec;
    this.beamConeMat.uniforms.uIntensity.value = Math.min(1.15, this.smoothScanIntensity * darkBoost);
    const normScanY = Math.max(0.05, Math.min(0.95, (frame.scanRingY + 11.0) / 20.0));
    this.beamConeMat.uniforms.uScanNormY.value = normScanY;

    const conePrimaryTarget =
      frame.phase === 'CRYO_SCAN'
        ? '#0284c7'
        : frame.phase === 'LIGAND_DOCK'
          ? '#0d9488'
          : frame.phase === 'HBOND_LOCK'
            ? '#d97706'
            : '#059669';
    const coneAccentTarget =
      frame.phase === 'CRYO_SCAN'
        ? '#38bdf8'
        : frame.phase === 'LIGAND_DOCK'
          ? '#34d399'
          : frame.phase === 'HBOND_LOCK'
            ? '#fbbf24'
            : '#34d399';
    this.tmpColor.set(conePrimaryTarget);
    (this.beamConeMat.uniforms.uColorA.value as THREE.Color).lerp(this.tmpColor, 0.16);
    this.lensApertureMat.color.lerp(this.tmpColor, 0.16);
    this.lensApertureMat.emissive.lerp(this.tmpColor, 0.16);
    this.tmpColor.set(coneAccentTarget);
    (this.beamConeMat.uniforms.uColorB.value as THREE.Color).lerp(this.tmpColor, 0.16);

    this.scanRingGroup.position.y = frame.scanRingY;
    this.scanRingGroup.rotation.y = elapsedSec * 0.45;
    const scanRingRadiusScale =
      frame.phase === 'LIGAND_DOCK'
        ? 0.72 + 0.06 * Math.sin(elapsedSec * 3.2)
        : 0.94 + 0.08 * Math.sin(elapsedSec * 2.0);
    this.scanRingGroup.scale.set(scanRingRadiusScale, 1, scanRingRadiusScale);
    this.scanRingOuterMat.color.copy(this.beamConeMat.uniforms.uColorB.value as THREE.Color);
    this.scanRingOuterMat.opacity = Math.min(0.78, this.smoothScanIntensity * 0.68 * darkBoost);
    this.scanRingInnerMat.opacity = Math.min(0.62, this.smoothScanIntensity * 0.48 * darkBoost);
    this.lensApertureMat.emissiveIntensity = (0.65 + this.smoothScanIntensity * 0.75) * darkBoost;

    // ------------------------------------------------------------------
    // 3. SCULPTED LIGAND DOCKING PROBE & CURVED GUIDANCE ARC
    // ------------------------------------------------------------------
    this.guidanceCurve.getPointAt(Math.max(0.0, Math.min(1.0, this.smoothDockT)), this.tmpPos);
    this.ligandProbeGroup.position.copy(this.tmpPos);
    this.ligandProbeGroup.position.y += Math.sin(elapsedSec * 2.8) * 0.14 * (1 - this.smoothDockT * 0.7);
    this.ligandProbeGroup.rotation.y = elapsedSec * (1.25 - this.smoothDockT * 0.65);
    this.ligandProbeGroup.rotation.x = Math.sin(elapsedSec * 1.3) * 0.28 * (1 - this.smoothDockT * 0.6);

    // Slightly enlarged while gliding in open space for crystal-clear visibility, snug when docked
    const probeScale = 1.24 - this.smoothDockT * 0.24;
    this.ligandProbeGroup.scale.setScalar(probeScale);

    this.ligandReticleRing.rotation.x = elapsedSec * 1.4;
    this.ligandReticleRing.rotation.y = -elapsedSec * 1.1;
    this.ligandReticleMat.opacity = Math.min(
      0.86,
      (0.32 + this.smoothGuidanceIntensity * 0.52) * darkBoost,
    );

    this.guidanceTubeMat.opacity = Math.min(0.68, this.smoothGuidanceIntensity * 0.56 * darkBoost);
    this.injectorRingMat.opacity = Math.min(0.76, (0.28 + this.smoothGuidanceIntensity * 0.48) * darkBoost);
    this.injectorRingMesh.rotation.z = elapsedSec * 0.85;

    // Stream 12 pulsing electrostatic guidance beads down the curved trajectory
    const beadAlpha = Math.min(0.95, this.smoothGuidanceIntensity * 0.92);
    this.guidanceBeadMat.opacity = beadAlpha;
    this.guidanceBeadsInst.visible = beadAlpha > 0.04;
    if (this.guidanceBeadsInst.visible) {
      const flowSpeed = frame.phase === 'LIGAND_DOCK' ? 0.42 : 0.18;
      for (let i = 0; i < GUIDANCE_BEAD_COUNT; i++) {
        const u = (i / GUIDANCE_BEAD_COUNT + elapsedSec * flowSpeed) % 1.0;
        this.guidanceCurve.getPointAt(u, this.tmpPosB);
        const pulse = 0.72 + 0.45 * Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(elapsedSec * 5 + i));
        this.tmpScale.setScalar(pulse);
        this.tmpQuat.identity();
        this.tmpMat4.compose(this.tmpPosB, this.tmpQuat, this.tmpScale);
        this.guidanceBeadsInst.setMatrixAt(i, this.tmpMat4);
      }
      this.guidanceBeadsInst.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 4. GOLDEN-EMERALD H-BOND LOCK ARCS, SPARKLING PULSES & LOCK RINGS
    // ------------------------------------------------------------------
    const hbondVisible = this.smoothHbondIntensity > 0.03;
    this.hbondGroup.visible = hbondVisible;
    if (hbondVisible) {
      this.hbondArcMat.opacity = Math.min(0.86, this.smoothHbondIntensity * 0.78 * darkBoost);
      this.hbondBeadMat.opacity = Math.min(0.96, this.smoothHbondIntensity * 0.94);
      this.lockRingMat.opacity = Math.min(0.84, this.smoothHbondIntensity * 0.76 * darkBoost);

      this.lockRingInner.rotation.z = elapsedSec * 0.95;
      this.lockRingInner.rotation.x = Math.PI * 0.36 + Math.sin(elapsedSec * 1.4) * 0.14;
      this.lockRingOuter.rotation.z = -elapsedSec * 0.72;
      const lockPulse = 0.95 + 0.08 * Math.sin(elapsedSec * 4.2);
      this.lockRingInner.scale.setScalar(lockPulse);
      this.lockRingOuter.scale.setScalar(1.0 / lockPulse);

      let instIdx = 0;
      for (let c = 0; c < this.hbondCurves.length; c++) {
        const curve = this.hbondCurves[c];
        for (let b = 0; b < HBOND_BEADS_PER_ARC; b++) {
          const u = (b / HBOND_BEADS_PER_ARC + elapsedSec * 0.62 + c * 0.17) % 1.0;
          curve.getPointAt(u, this.tmpPosB);
          const s = 0.75 + 0.48 * Math.sin(u * Math.PI);
          this.tmpScale.setScalar(s);
          this.tmpQuat.identity();
          this.tmpMat4.compose(this.tmpPosB, this.tmpQuat, this.tmpScale);
          this.hbondBeadsInst.setMatrixAt(instIdx, this.tmpMat4);
          instIdx += 1;
        }
      }
      this.hbondBeadsInst.count = instIdx;
      this.hbondBeadsInst.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 5. LEAD VALIDATED EMERALD STABILITY HALO
    // ------------------------------------------------------------------
    const valVisible = this.smoothValidationIntensity > 0.03;
    this.validationGroup.visible = valVisible;
    if (valVisible) {
      this.validationCrownMat.opacity = Math.min(
        0.88,
        this.smoothValidationIntensity * 0.84 * darkBoost,
      );
      this.validationBaseMat.opacity = Math.min(
        0.72,
        this.smoothValidationIntensity * 0.65 * darkBoost,
      );
      this.validationDiamondMat.opacity = Math.min(0.95, this.smoothValidationIntensity * 0.92);

      for (let i = 0; i < VALIDATION_DIAMOND_COUNT; i++) {
        const ang = (i / VALIDATION_DIAMOND_COUNT) * Math.PI * 2 + elapsedSec * 0.55;
        const r = 7.9 + 0.25 * Math.sin(elapsedSec * 2.8 + i);
        const y = 8.6 + Math.sin(elapsedSec * 2.4 + i * 0.9) * 0.42;
        this.tmpPosB.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        this.tmpDir.set(0, 1, 0);
        this.tmpQuat.setFromAxisAngle(this.tmpDir, ang + elapsedSec * 1.4);
        const ds = 0.85 + 0.25 * Math.sin(elapsedSec * 3.5 + i);
        this.tmpScale.set(ds, ds * 1.35, ds);
        this.tmpMat4.compose(this.tmpPosB, this.tmpQuat, this.tmpScale);
        this.validationDiamondsInst.setMatrixAt(i, this.tmpMat4);
      }
      this.validationDiamondsInst.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const m of this.hbondTubeMeshes) {
      m.geometry.dispose();
    }
    this.hbondTubeMeshes.length = 0;
    this.registry.disposeAll();
    this.root.clear();
  }
}
