import * as THREE from 'three';
import { BiolabChoreographyFrame } from '../engines/biolabActivityDirector';
import { ProteinStructure } from '../engines/proteinEngine';
import { DisposableRegistry, dampValue } from '../graphics';

/**
 * Wave 21A Context-Authentic Non-Human Nanoscale Cryo-EM Interactive Actors:
 * ZERO cartoon human figures, ZERO human consoles, ZERO PointLights, ZERO per-frame allocations!
 *
 * 1. Primary Actor A — Articulated Cryo-EM Atomic-Force Scanning Probe Gantry:
 *    Precision sapphire-and-titanium twin-rail Z-stage bolted onto the specimen bezel rim,
 *    with a sliding piezo-actuator carriage, telescoping cantilever arm, gold-diamond AFM tip,
 *    and calibrated laser-interferometer beam tracking the EGFR Kinase cleft.
 * 2. Primary Actor B — Magnetic Optical-Tweezers Ring & Iridescent Cryo-Tomography Scan Plane:
 *    Overhead superconducting Cryo-EM objective lens assembly, Fresnel electron beam cone,
 *    custom GLSL iridescent tomography scan plane with calibrated Angstrom reticles, and a
 *    constricting 4-pole magnetic optical-tweezers gimbal ring around the Osimertinib pocket.
 * 3. Secondary Actor — Autonomous Molecular Chaperone Nanocarrier / Docking Escort Ring:
 *    Sleek dual-ring magnetic micro-carrier with 3 articulated molecular-tweezers pincer prongs
 *    guiding Osimertinib along the curved electrostatic funnel into the Thr790 Gatekeeper pocket,
 *    releasing cleanly into H-bond lock and visibly recoiling on Steric Clash / T790M resistance.
 * 4. Emerald H-Bond Bridge Locks & Steric Clash Repulsion Ring:
 *    6 curved emerald H-bond bridge conduits anchored to live EGFR pocket residues, 18 flowing
 *    energy pulse beads, dual pocket phase-lock rings, and reactive crimson clash warning waves.
 * 5. Validated EGFR Pocket Stability Crown Halo & 8 Orbiting Phase-Lock Prisms.
 */

const STAGE_Y = -11.4;
const BEZEL_TOP_Y = STAGE_Y + 0.42; // -10.98, flush with brushed-titanium specimen bezel rim
const GUIDANCE_BEAD_COUNT = 12;
const RETICLE_TICK_COUNT = 12;
const HBOND_ARC_COUNT = 6;
const HBOND_BEADS_PER_ARC = 3;
const VALIDATION_PRISM_COUNT = 8;
const TWEEZER_PRONG_COUNT = 3;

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
    float rim = pow(clamp(1.0 - ndotv, 0.0, 1.0), 1.5);
    float core = 0.24 + 0.76 * rim;
    float edgeFadeTop = smoothstep(1.0, 0.82, vUv.y);
    float edgeFadeBot = smoothstep(0.0, 0.15, vUv.y);
    float band = exp(-pow((vUv.y - uScanNormY) * 9.0, 2.0));
    float ripples = 0.5 + 0.5 * sin(vUv.y * 44.0 - uTime * 3.8);
    float alpha = (core * 0.18 + band * 0.30 + ripples * 0.035) * edgeFadeTop * edgeFadeBot * uIntensity;
    vec3 col = mix(uColorA, uColorB, clamp(band * 0.8 + rim * 0.38, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.46));
  }
`;

const TOMOGRAPHY_PLANE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TOMOGRAPHY_PLANE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uRecoil;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uIridescent;

  varying vec3 vLocalPos;

  void main() {
    float r = length(vLocalPos.xy);
    float normR = clamp((r - 1.4) / 7.9, 0.0, 1.0);
    float angle = atan(vLocalPos.y, vLocalPos.x);

    // Calibrated concentric Angstrom distance reticle rings (2A, 4A, 6A, 8A)
    float ringWave = abs(sin(r * 1.5707963));
    float angstromRings = smoothstep(0.955, 0.996, ringWave);

    // Subtle iridescent diffraction fringes sweeping radially
    float fringes = 0.5 + 0.5 * sin(r * 5.2 - uTime * 3.2 + sin(angle * 4.0) * 0.4);
    float sweep = pow(0.5 + 0.5 * cos(angle - uTime * 1.75), 6.0);

    // 4 crisp cardinal alignment crosshairs
    float axisX = smoothstep(0.11, 0.02, abs(vLocalPos.y)) * smoothstep(2.0, 3.0, r);
    float axisY = smoothstep(0.11, 0.02, abs(vLocalPos.x)) * smoothstep(2.0, 3.0, r);
    float crossHair = max(axisX, axisY) * 0.55;

    float innerFade = smoothstep(0.0, 0.14, normR);
    float outerFade = smoothstep(1.0, 0.84, normR);
    float envelope = innerFade * outerFade;

    float iridescenceMix = clamp(fringes * 0.5 + sweep * 0.45, 0.0, 1.0);
    vec3 baseCol = mix(uColorA, uColorB, normR);
    vec3 col = mix(baseCol, uIridescent, iridescenceMix * (0.48 - 0.25 * uRecoil));
    col = mix(col, vec3(0.95, 0.99, 1.0), angstromRings * 0.45 + crossHair * 0.35);

    float alpha = (
      0.065 +
      fringes * 0.055 +
      sweep * 0.095 +
      angstromRings * 0.22 +
      crossHair * 0.16
    ) * envelope * uIntensity;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.32));
  }
`;

export class LivingBiolabActors {
  public readonly root = new THREE.Group();

  private readonly registry = new DisposableRegistry();

  // Primary Actor A: Articulated Cryo-EM Atomic-Force Scanning Probe Gantry
  private readonly gantryRoot = new THREE.Group();
  private readonly afmCarriageGroup = new THREE.Group();
  private readonly afmArmSlideGroup = new THREE.Group();
  private readonly afmHeadPivot = new THREE.Group();
  private readonly afmBeamMesh: THREE.Mesh;
  private readonly gantryAccentMat: THREE.MeshStandardMaterial;
  private readonly afmTipMat: THREE.MeshStandardMaterial;
  private readonly afmBeamMat: THREE.MeshBasicMaterial;
  private readonly gantryCrownRing: THREE.Mesh;

  // Primary Actor B: Magnetic Optical-Tweezers Ring & Iridescent Tomography Scan Plane
  private readonly beamConeMat: THREE.ShaderMaterial;
  private readonly tomographyPlaneMat: THREE.ShaderMaterial;
  private readonly scanRingGroup = new THREE.Group();
  private readonly tweezersRingGroup = new THREE.Group();
  private readonly scanRingOuterMat: THREE.MeshBasicMaterial;
  private readonly tweezersFilamentMat: THREE.MeshBasicMaterial;
  private readonly tweezersPoleTipMat: THREE.MeshStandardMaterial;
  private readonly lensApertureMat: THREE.MeshStandardMaterial;

  // Secondary Actor: Autonomous Molecular Chaperone Nanocarrier / Docking Escort Ring
  private readonly guidanceCurve: THREE.CatmullRomCurve3;
  private readonly guidanceTubeMat: THREE.MeshBasicMaterial;
  private readonly guidanceBeadsInst: THREE.InstancedMesh;
  private readonly guidanceBeadMat: THREE.MeshBasicMaterial;
  private readonly injectorRingMesh: THREE.Mesh;
  private readonly injectorRingMat: THREE.MeshBasicMaterial;

  private readonly chaperoneCarrierGroup = new THREE.Group();
  private readonly chaperoneOuterRing: THREE.Mesh;
  private readonly chaperoneInnerRing: THREE.Mesh;
  private readonly chaperoneFieldMat: THREE.MeshBasicMaterial;
  private readonly chaperoneEmitterMat: THREE.MeshStandardMaterial;
  private readonly tweezersJawPivots: THREE.Group[] = [];
  private readonly ligandPayloadGroup = new THREE.Group();

  // Emerald H-Bond Bridge Locks & Steric Clash Warning Ring
  private readonly hbondGroup = new THREE.Group();
  private readonly hbondCurves: THREE.CatmullRomCurve3[] = [];
  private readonly hbondTubeMeshes: THREE.Mesh[] = [];
  private readonly hbondArcMat: THREE.MeshBasicMaterial;
  private readonly hbondBeadsInst: THREE.InstancedMesh;
  private readonly hbondBeadMat: THREE.MeshBasicMaterial;
  private readonly lockRingInner: THREE.Mesh;
  private readonly lockRingOuter: THREE.Mesh;
  private readonly lockRingMat: THREE.MeshBasicMaterial;
  private readonly recoilWarningRing: THREE.Mesh;
  private readonly recoilWarningMat: THREE.MeshBasicMaterial;

  // Validated EGFR Pocket Stability Crown Halo & 8 Orbiting Prisms
  private readonly validationGroup = new THREE.Group();
  private readonly validationCrownMat: THREE.MeshBasicMaterial;
  private readonly validationBaseMat: THREE.MeshBasicMaterial;
  private readonly validationPrismsInst: THREE.InstancedMesh;
  private readonly validationPrismMat: THREE.MeshBasicMaterial;

  // Pre-allocated animation scratch objects (ZERO per-frame heap allocations!)
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPosB = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly forwardZ = new THREE.Vector3(0, 0, 1);

  // Smoothed continuous actuator kinematics
  private smoothDockT = 0.07;
  private smoothScanY = 0.0;
  private smoothScanIntensity = 0.88;
  private smoothAfmReach = 0.68;
  private smoothAfmPitch = 0.0;
  private smoothAfmBeam = 0.85;
  private smoothTweezersScale = 0.98;
  private smoothChaperoneGrip = 0.88;
  private smoothRecoil = 0.0;
  private smoothGuidanceIntensity = 0.45;
  private smoothHbondIntensity = 0.06;
  private smoothValidationIntensity = 0.0;
  private isDarkMode = false;

  public constructor() {
    this.root.name = 'LivingCryoInstrumentsRoot';

    // Shared precision sapphire-and-titanium nanoscale instrument materials (ZERO PointLights!)
    this.gantryAccentMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.92,
        roughness: 0.22,
        metalness: 0.35,
      }),
    );

    this.afmTipMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.42,
      }),
    );

    this.afmBeamMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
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

    this.tomographyPlaneMat = this.registry.track(
      new THREE.ShaderMaterial({
        vertexShader: TOMOGRAPHY_PLANE_VERTEX_SHADER,
        fragmentShader: TOMOGRAPHY_PLANE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.88 },
          uRecoil: { value: 0.0 },
          uColorA: { value: new THREE.Color('#0284c7') },
          uColorB: { value: new THREE.Color('#14b8a6') },
          uIridescent: { value: new THREE.Color('#818cf8') },
        },
      }),
    );
    this.tomographyPlaneMat.userData.tvtCustomShader = 'CryoTomographyScanPlaneGLSL';

    this.scanRingOuterMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    );

    this.tweezersFilamentMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      }),
    );

    this.tweezersPoleTipMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.88,
        roughness: 0.2,
        metalness: 0.62,
      }),
    );

    this.lensApertureMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.35,
      }),
    );

    // Curved electrostatic guidance funnel from upper-right-front magnetic launcher into Thr790 cleft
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
        opacity: 0.36,
        depthWrite: false,
      }),
    );

    this.guidanceBeadMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
    );

    this.injectorRingMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    );

    this.chaperoneFieldMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );

    this.chaperoneEmitterMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x10b981,
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.68,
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

    this.recoilWarningMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xe11d48,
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

    this.validationPrismMat = this.registry.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );

    // Shared precision instrument metals & anodized sapphire ceramics
    const titaniumMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdce5f0,
        roughness: 0.26,
        metalness: 0.78,
      }),
    );
    const sapphireMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.24,
        metalness: 0.62,
      }),
    );
    const darkTitaniumMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.36,
        metalness: 0.64,
      }),
    );
    const cryoGoldMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.22,
        metalness: 0.82,
      }),
    );

    // Build all 5 modular non-human nanoscale Cryo-EM subsystems
    const { afmBeamMesh, gantryCrownRing } = this.buildCryoAfmScanningGantry(
      titaniumMat,
      sapphireMat,
      darkTitaniumMat,
      cryoGoldMat,
    );
    this.afmBeamMesh = afmBeamMesh;
    this.gantryCrownRing = gantryCrownRing;

    this.buildMagneticOpticalTweezersAndTomography(
      titaniumMat,
      sapphireMat,
      cryoGoldMat,
    );

    const { guidanceBeadsInst, injectorRingMesh, chaperoneOuterRing, chaperoneInnerRing } =
      this.buildMolecularChaperoneNanocarrier(
        titaniumMat,
        sapphireMat,
        darkTitaniumMat,
        cryoGoldMat,
      );
    this.guidanceBeadsInst = guidanceBeadsInst;
    this.injectorRingMesh = injectorRingMesh;
    this.chaperoneOuterRing = chaperoneOuterRing;
    this.chaperoneInnerRing = chaperoneInnerRing;

    const { hbondBeadsInst, lockRingInner, lockRingOuter, recoilWarningRing } =
      this.buildHBondLockAndRecoilSystem(DEFAULT_POCKET_ANCHORS);
    this.hbondBeadsInst = hbondBeadsInst;
    this.lockRingInner = lockRingInner;
    this.lockRingOuter = lockRingOuter;
    this.recoilWarningRing = recoilWarningRing;

    this.validationPrismsInst = this.buildValidationStabilityCrown();
  }

  /**
   * Primary Non-Human Actor A:
   * Precision Sapphire-and-Titanium Cryo-EM Atomic-Force Scanning Probe Gantry
   * bolted directly onto the right rim of the specimen bezel (100% clear of APBS hull).
   */
  private buildCryoAfmScanningGantry(
    titaniumMat: THREE.MeshStandardMaterial,
    sapphireMat: THREE.MeshStandardMaterial,
    darkTitaniumMat: THREE.MeshStandardMaterial,
    cryoGoldMat: THREE.MeshStandardMaterial,
  ): {
    afmBeamMesh: THREE.Mesh;
    gantryCrownRing: THREE.Mesh;
  } {
    // Anchored at radius ~16.19 right atop the brushed-titanium specimen bezel rim;
    // local -X aims straight toward the EGFR Kinase active cleft at (0, 0, 0).
    this.gantryRoot.position.set(16.05, BEZEL_TOP_Y, -2.15);
    this.gantryRoot.rotation.y = Math.atan2(2.15, 16.05);
    this.root.add(this.gantryRoot);

    // 1. Machined Octagonal/12-sided Base Mounting Turret + Sub-Deck Anchors
    const baseFlangeGeo = this.registry.track(new THREE.CylinderGeometry(1.92, 2.24, 0.36, 12));
    const baseFlange = new THREE.Mesh(baseFlangeGeo, titaniumMat);
    baseFlange.position.y = 0.18;
    baseFlange.receiveShadow = true;
    baseFlange.castShadow = true;
    this.gantryRoot.add(baseFlange);

    const subDeckPostGeo = this.registry.track(new THREE.CylinderGeometry(0.24, 0.3, 1.35, 10));
    for (const [sx, sz] of [
      [-1.05, 0.65],
      [1.05, 0.65],
      [0.0, -1.15],
    ]) {
      const post = new THREE.Mesh(subDeckPostGeo, darkTitaniumMat);
      post.position.set(sx, -0.68, sz);
      this.gantryRoot.add(post);
    }

    const baseGlowRingGeo = this.registry.track(new THREE.TorusGeometry(2.08, 0.08, 10, 36));
    const baseGlowRing = new THREE.Mesh(baseGlowRingGeo, this.gantryAccentMat);
    baseGlowRing.rotation.x = Math.PI / 2;
    baseGlowRing.position.y = 0.34;
    this.gantryRoot.add(baseGlowRing);

    // 6 Precision Sapphire Mounting Bolts around the Turret Flange
    const boltGeo = this.registry.track(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 8));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const bolt = new THREE.Mesh(boltGeo, sapphireMat);
      bolt.position.set(Math.cos(ang) * 1.62, 0.42, Math.sin(ang) * 1.62);
      this.gantryRoot.add(bolt);
    }

    // 2. Micro-Cryostat Cooling Neck & Gold Heat-Sink Fins (authentic cryo-EM hardware)
    const neckGeo = this.registry.track(new THREE.CylinderGeometry(0.86, 1.12, 1.65, 16));
    const neckMesh = new THREE.Mesh(neckGeo, sapphireMat);
    neckMesh.position.y = 1.18;
    neckMesh.castShadow = true;
    this.gantryRoot.add(neckMesh);

    const finGeo = this.registry.track(new THREE.TorusGeometry(1.12, 0.075, 8, 28));
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? cryoGoldMat : titaniumMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.y = 0.72 + i * 0.34;
      this.gantryRoot.add(fin);
    }

    // 3. Precision Twin-Rail Vertical Z-Stage Column (world y: -9.0 .. +7.4)
    const towerHeight = 16.4;
    const towerCenterY = 2.0 + towerHeight * 0.5;

    const spineGeo = this.registry.track(new THREE.BoxGeometry(0.54, towerHeight, 0.48));
    const spine = new THREE.Mesh(spineGeo, sapphireMat);
    spine.position.set(0.32, towerCenterY, 0);
    spine.castShadow = true;
    this.gantryRoot.add(spine);

    const railGeo = this.registry.track(new THREE.CylinderGeometry(0.115, 0.115, towerHeight, 12));
    for (const rz of [-0.56, 0.56]) {
      const rail = new THREE.Mesh(railGeo, titaniumMat);
      rail.position.set(-0.18, towerCenterY, rz);
      rail.castShadow = true;
      this.gantryRoot.add(rail);
    }

    // Emissive optical linear encoder strip facing inward toward protein
    const encoderGeo = this.registry.track(new THREE.BoxGeometry(0.1, towerHeight - 0.8, 0.14));
    const encoder = new THREE.Mesh(encoderGeo, this.gantryAccentMat);
    encoder.position.set(-0.02, towerCenterY, 0);
    this.gantryRoot.add(encoder);

    // Top Cryo-Interferometer Harmonic Damper Crown
    const capBaseGeo = this.registry.track(new THREE.CylinderGeometry(0.76, 0.94, 0.52, 12));
    const capBase = new THREE.Mesh(capBaseGeo, darkTitaniumMat);
    capBase.position.set(0.08, 2.0 + towerHeight + 0.22, 0);
    capBase.castShadow = true;
    this.gantryRoot.add(capBase);

    const crownRingGeo = this.registry.track(new THREE.TorusGeometry(0.88, 0.08, 10, 28));
    const gantryCrownRing = new THREE.Mesh(crownRingGeo, this.gantryAccentMat);
    gantryCrownRing.rotation.x = Math.PI / 2;
    gantryCrownRing.position.set(0.08, 2.0 + towerHeight + 0.56, 0);
    this.gantryRoot.add(gantryCrownRing);

    const capDomeGeo = this.registry.track(new THREE.CylinderGeometry(0.36, 0.58, 0.42, 12));
    const capDome = new THREE.Mesh(capDomeGeo, titaniumMat);
    capDome.position.set(0.08, 2.0 + towerHeight + 0.68, 0);
    this.gantryRoot.add(capDome);

    // 4. Sliding 3-Axis AFM Piezo Carriage riding vertically along twin guide rails
    this.afmCarriageGroup.position.set(0, 10.98, 0); // default world y = 0
    this.gantryRoot.add(this.afmCarriageGroup);

    const carriageGeo = this.registry.track(new THREE.BoxGeometry(1.26, 1.48, 1.56));
    const carriageBody = new THREE.Mesh(carriageGeo, darkTitaniumMat);
    carriageBody.position.set(0.06, 0, 0);
    carriageBody.castShadow = true;
    this.afmCarriageGroup.add(carriageBody);

    const bearingGeo = this.registry.track(new THREE.CylinderGeometry(0.22, 0.22, 1.72, 12));
    for (const bz of [-0.56, 0.56]) {
      const bearing = new THREE.Mesh(bearingGeo, titaniumMat);
      bearing.position.set(-0.18, 0, bz);
      this.afmCarriageGroup.add(bearing);
    }

    const carriageBandGeo = this.registry.track(new THREE.BoxGeometry(1.34, 0.16, 1.64));
    const carriageBand = new THREE.Mesh(carriageBandGeo, this.gantryAccentMat);
    this.afmCarriageGroup.add(carriageBand);

    // 5. Telescoping Sapphire-and-Titanium AFM Cantilever Arm extending along -X toward EGFR cleft
    this.afmArmSlideGroup.position.set(-1.8, 0, 0);
    this.afmCarriageGroup.add(this.afmArmSlideGroup);

    const boomGeo = this.registry.track(new THREE.CylinderGeometry(0.11, 0.14, 3.8, 12));
    for (const by of [-0.26, 0.26]) {
      const boom = new THREE.Mesh(boomGeo, titaniumMat);
      boom.rotation.z = Math.PI / 2;
      boom.position.set(0.75, by, 0);
      boom.castShadow = true;
      this.afmArmSlideGroup.add(boom);
    }

    // Rear precision titanium counterweight damper capping the reciprocating twin booms
    const rearCapGeo = this.registry.track(new THREE.BoxGeometry(0.32, 0.82, 0.44));
    const rearCap = new THREE.Mesh(rearCapGeo, darkTitaniumMat);
    rearCap.position.set(2.68, 0, 0);
    this.afmArmSlideGroup.add(rearCap);

    const collarGeo = this.registry.track(new THREE.CylinderGeometry(0.36, 0.42, 0.72, 12));
    const sleeve = new THREE.Mesh(collarGeo, sapphireMat);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.set(0.45, 0, 0);
    this.afmArmSlideGroup.add(sleeve);

    const piezoRingGeo = this.registry.track(new THREE.TorusGeometry(0.44, 0.065, 8, 24));
    const piezoRing = new THREE.Mesh(piezoRingGeo, cryoGoldMat);
    piezoRing.rotation.y = Math.PI / 2;
    piezoRing.position.set(-0.35, 0, 0);
    this.afmArmSlideGroup.add(piezoRing);

    // 6. Articulated Piezo-Scanner Gimbal Head + Gold/Sapphire Diamond AFM Tip
    this.afmHeadPivot.position.set(-1.15, 0, 0);
    this.afmArmSlideGroup.add(this.afmHeadPivot);

    const headHexGeo = this.registry.track(new THREE.CylinderGeometry(0.34, 0.48, 0.88, 6));
    const headHex = new THREE.Mesh(headHexGeo, sapphireMat);
    headHex.rotation.z = Math.PI / 2;
    headHex.position.set(-0.42, 0, 0);
    headHex.castShadow = true;
    this.afmHeadPivot.add(headHex);

    const nozzleCollarGeo = this.registry.track(new THREE.CylinderGeometry(0.24, 0.34, 0.36, 12));
    const nozzleCollar = new THREE.Mesh(nozzleCollarGeo, titaniumMat);
    nozzleCollar.rotation.z = Math.PI / 2;
    nozzleCollar.position.set(-0.98, 0, 0);
    this.afmHeadPivot.add(nozzleCollar);

    // Twin delicate gold cantilever micro-tines framing the sapphire AFM probe needle
    const tineGeo = this.registry.track(new THREE.BoxGeometry(0.78, 0.07, 0.08));
    for (const tz of [-0.18, 0.18]) {
      const tine = new THREE.Mesh(tineGeo, cryoGoldMat);
      tine.position.set(-1.32, 0, tz * 0.72);
      tine.rotation.y = tz > 0 ? 0.2 : -0.2;
      this.afmHeadPivot.add(tine);
    }

    const tipConeGeo = this.registry.track(new THREE.ConeGeometry(0.14, 0.62, 8));
    const tipCone = new THREE.Mesh(tipConeGeo, this.afmTipMat);
    tipCone.rotation.z = Math.PI / 2;
    tipCone.position.set(-1.55, 0, 0);
    this.afmHeadPivot.add(tipCone);

    // Calibrated AFM Laser-Interferometer / Cryo-Tomography Alignment Beam projecting toward pocket
    const beamGeo = this.registry.track(new THREE.CylinderGeometry(0.028, 0.14, 7.2, 10, 1, true));
    const afmBeamMesh = new THREE.Mesh(beamGeo, this.afmBeamMat);
    afmBeamMesh.rotation.z = Math.PI / 2;
    afmBeamMesh.position.set(-5.38, 0, 0);
    afmBeamMesh.renderOrder = 4;
    this.afmHeadPivot.add(afmBeamMesh);

    return { afmBeamMesh, gantryCrownRing };
  }

  /**
   * Primary Non-Human Actor B:
   * Overhead Superconducting Cryo-EM Objective Lens Assembly, Fresnel Electron Beam Cone,
   * Sweeping Iridescent Cryo-Tomography Scan Plane & 4-Pole Magnetic Optical-Tweezers Ring.
   */
  private buildMagneticOpticalTweezersAndTomography(
    titaniumMat: THREE.MeshStandardMaterial,
    sapphireMat: THREE.MeshStandardMaterial,
    cryoGoldMat: THREE.MeshStandardMaterial,
  ): void {
    // 1. Overhead Superconducting Cryo-EM Objective Lens Ring (y = 9.15)
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0, 9.15, 0);
    this.root.add(lensGroup);

    const outerRingGeo = this.registry.track(new THREE.TorusGeometry(3.32, 0.24, 12, 44));
    const outerRing = new THREE.Mesh(outerRingGeo, titaniumMat);
    outerRing.rotation.x = Math.PI / 2;
    lensGroup.add(outerRing);

    const poleShoeGeo = this.registry.track(new THREE.BoxGeometry(0.48, 0.38, 0.62));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const shoe = new THREE.Mesh(poleShoeGeo, sapphireMat);
      shoe.position.set(Math.cos(ang) * 3.32, 0.04, Math.sin(ang) * 3.32);
      shoe.rotation.y = -ang;
      lensGroup.add(shoe);
    }

    const coilGeo = this.registry.track(new THREE.TorusGeometry(2.66, 0.14, 10, 36));
    const coil = new THREE.Mesh(coilGeo, cryoGoldMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = -0.14;
    lensGroup.add(coil);

    const apertureGeo = this.registry.track(new THREE.TorusGeometry(2.26, 0.095, 10, 36));
    const aperture = new THREE.Mesh(apertureGeo, this.lensApertureMat);
    aperture.rotation.x = Math.PI / 2;
    aperture.position.y = -0.24;
    lensGroup.add(aperture);

    // 2. Soft Translucent Vertical Cryo-EM Electron Beam Cone (CryoElectronBeamConeGLSL)
    const coneGeo = this.registry.track(new THREE.CylinderGeometry(2.28, 8.3, 20.0, 40, 1, true));
    const coneMesh = new THREE.Mesh(coneGeo, this.beamConeMat);
    coneMesh.position.set(0, -1.0, 0);
    coneMesh.renderOrder = 3;
    this.root.add(coneMesh);

    // 3. Sweeping Iridescent Cryo-Tomography Scan Plane & Calibrated Angstrom Reticles
    const tomoPlaneGeo = this.registry.track(new THREE.RingGeometry(1.4, 9.25, 48, 1));
    const tomoPlane = new THREE.Mesh(tomoPlaneGeo, this.tomographyPlaneMat);
    tomoPlane.rotation.x = -Math.PI / 2;
    tomoPlane.renderOrder = 3;
    this.scanRingGroup.add(tomoPlane);

    const scanOuterGeo = this.registry.track(new THREE.TorusGeometry(9.35, 0.085, 10, 48));
    const scanOuter = new THREE.Mesh(scanOuterGeo, this.scanRingOuterMat);
    scanOuter.rotation.x = Math.PI / 2;
    this.scanRingGroup.add(scanOuter);

    // 12 Calibrated Radial Angstrom Tick Markers around Outer Reticle (1 InstancedMesh!)
    const tickGeo = this.registry.track(new THREE.BoxGeometry(0.55, 0.08, 0.11));
    const ticksInst = new THREE.InstancedMesh(tickGeo, titaniumMat, RETICLE_TICK_COUNT);
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < RETICLE_TICK_COUNT; i++) {
      const ang = (i / RETICLE_TICK_COUNT) * Math.PI * 2;
      pos.set(Math.cos(ang) * 9.38, 0, Math.sin(ang) * 9.38);
      quat.setFromAxisAngle(this.upVec, -ang);
      sc.set(i % 3 === 0 ? 1.45 : 0.85, 1, 1);
      m4.compose(pos, quat, sc);
      ticksInst.setMatrixAt(i, m4);
    }
    ticksInst.instanceMatrix.needsUpdate = true;
    this.scanRingGroup.add(ticksInst);

    // 4. Constricting 4-Pole Magnetic Optical-Tweezers Ring nesting inside Scan Plane
    const twChassisGeo = this.registry.track(new THREE.TorusGeometry(6.35, 0.095, 10, 44));
    const twChassis = new THREE.Mesh(twChassisGeo, sapphireMat);
    twChassis.rotation.x = Math.PI / 2;
    this.tweezersRingGroup.add(twChassis);

    const twFilamentGeo = this.registry.track(new THREE.TorusGeometry(6.14, 0.05, 8, 44));
    const twFilament = new THREE.Mesh(twFilamentGeo, this.tweezersFilamentMat);
    twFilament.rotation.x = Math.PI / 2;
    this.tweezersRingGroup.add(twFilament);

    const twPoleBodyGeo = this.registry.track(new THREE.BoxGeometry(0.68, 0.28, 0.34));
    const twPoleTipGeo = this.registry.track(new THREE.ConeGeometry(0.12, 0.42, 8));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const poleGrp = new THREE.Group();
      poleGrp.position.set(Math.cos(ang) * 6.32, 0, Math.sin(ang) * 6.32);
      poleGrp.rotation.y = -ang;

      const body = new THREE.Mesh(twPoleBodyGeo, titaniumMat);
      poleGrp.add(body);

      const tip = new THREE.Mesh(twPoleTipGeo, this.tweezersPoleTipMat);
      tip.rotation.z = Math.PI / 2;
      tip.position.x = -0.52;
      poleGrp.add(tip);

      this.tweezersRingGroup.add(poleGrp);
    }

    this.scanRingGroup.add(this.tweezersRingGroup);
    this.root.add(this.scanRingGroup);
  }

  /**
   * Secondary Non-Human Actor:
   * Autonomous Molecular Chaperone Nanocarrier / Docking Escort Ring with 3 articulated
   * molecular-tweezers pincer prongs guiding Osimertinib smoothly into the Thr790 pocket
   * and recoiling cleanly on Steric Clash / T790M gatekeeper resistance.
   */
  private buildMolecularChaperoneNanocarrier(
    titaniumMat: THREE.MeshStandardMaterial,
    sapphireMat: THREE.MeshStandardMaterial,
    darkTitaniumMat: THREE.MeshStandardMaterial,
    cryoGoldMat: THREE.MeshStandardMaterial,
  ): {
    guidanceBeadsInst: THREE.InstancedMesh;
    injectorRingMesh: THREE.Mesh;
    chaperoneOuterRing: THREE.Mesh;
    chaperoneInnerRing: THREE.Mesh;
  } {
    // 1. Curved Electrostatic Guidance Funnel Tube
    const tubeGeo = this.registry.track(
      new THREE.TubeGeometry(this.guidanceCurve, 36, 0.088, 8, false),
    );
    const tubeMesh = new THREE.Mesh(tubeGeo, this.guidanceTubeMat);
    tubeMesh.renderOrder = 3;
    this.root.add(tubeMesh);

    // 2. Magnetic Launch Aperture Assembly at Guidance Funnel Entry
    const launchPos = this.guidanceCurve.getPoint(0);
    const launchTan = this.guidanceCurve.getTangent(0);
    const launchGroup = new THREE.Group();
    launchGroup.position.copy(launchPos);
    launchGroup.quaternion.setFromUnitVectors(this.forwardZ, launchTan);
    this.root.add(launchGroup);

    const launchCollarGeo = this.registry.track(new THREE.TorusGeometry(1.52, 0.11, 10, 32));
    const launchCollar = new THREE.Mesh(launchCollarGeo, titaniumMat);
    launchGroup.add(launchCollar);

    const launchStatorGeo = this.registry.track(new THREE.TorusGeometry(1.32, 0.075, 10, 32));
    const injectorRingMesh = new THREE.Mesh(launchStatorGeo, this.injectorRingMat);
    launchGroup.add(injectorRingMesh);

    const finGeo = this.registry.track(new THREE.BoxGeometry(0.14, 0.44, 0.28));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, sapphireMat);
      fin.position.set(Math.cos(a) * 1.66, Math.sin(a) * 1.66, 0);
      fin.rotation.z = a + Math.PI / 2;
      launchGroup.add(fin);
    }

    // 3. 12 Animated Electrostatic Waypoint Beads along Guidance Funnel (1 InstancedMesh)
    const beadGeo = this.registry.track(new THREE.SphereGeometry(0.18, 10, 8));
    const guidanceBeadsInst = new THREE.InstancedMesh(
      beadGeo,
      this.guidanceBeadMat,
      GUIDANCE_BEAD_COUNT,
    );
    guidanceBeadsInst.renderOrder = 4;
    this.root.add(guidanceBeadsInst);

    // 4. Autonomous Molecular Chaperone Nanocarrier / Docking Escort Ring Chassis
    const outerEscortGeo = this.registry.track(new THREE.TorusGeometry(1.94, 0.088, 10, 36));
    const chaperoneOuterRing = new THREE.Mesh(outerEscortGeo, titaniumMat);
    this.chaperoneCarrierGroup.add(chaperoneOuterRing);

    // 3 Gold-Sapphire Magnetic Thruster Pods mounted onto Outer Gimbal Ring
    const podGeo = this.registry.track(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 10));
    for (let i = 0; i < TWEEZER_PRONG_COUNT; i++) {
      const a = (i / TWEEZER_PRONG_COUNT) * Math.PI * 2;
      const pod = new THREE.Mesh(podGeo, cryoGoldMat);
      pod.position.set(Math.cos(a) * 1.94, Math.sin(a) * 1.94, 0);
      pod.rotation.z = a;
      chaperoneOuterRing.add(pod);
    }

    const innerEscortGeo = this.registry.track(new THREE.TorusGeometry(1.56, 0.072, 10, 32));
    const chaperoneInnerRing = new THREE.Mesh(innerEscortGeo, sapphireMat);
    this.chaperoneCarrierGroup.add(chaperoneInnerRing);

    const fieldFilamentGeo = this.registry.track(new THREE.TorusGeometry(1.4, 0.038, 8, 32));
    const fieldFilament = new THREE.Mesh(fieldFilamentGeo, this.chaperoneFieldMat);
    chaperoneInnerRing.add(fieldFilament);

    // 5. 3 Articulated Molecular-Tweezers Pincer Prongs (clasp ligand -> release -> recoil flare!)
    const hingeGeo = this.registry.track(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10));
    const upperProngGeo = this.registry.track(new THREE.BoxGeometry(0.46, 0.11, 0.14));
    const lowerProngGeo = this.registry.track(new THREE.BoxGeometry(0.48, 0.09, 0.11));
    const emitterTipGeo = this.registry.track(new THREE.OctahedronGeometry(0.135, 0));

    this.tweezersJawPivots.length = 0;
    for (let i = 0; i < TWEEZER_PRONG_COUNT; i++) {
      const ang = (i / TWEEZER_PRONG_COUNT) * Math.PI * 2;
      const mount = new THREE.Group();
      mount.rotation.z = ang;
      this.chaperoneCarrierGroup.add(mount);

      const pivot = new THREE.Group();
      pivot.position.set(1.54, 0, 0.06);
      mount.add(pivot);

      const hinge = new THREE.Mesh(hingeGeo, darkTitaniumMat);
      hinge.rotation.x = Math.PI / 2;
      pivot.add(hinge);

      const upperProng = new THREE.Mesh(upperProngGeo, titaniumMat);
      upperProng.position.set(-0.18, 0, 0.14);
      upperProng.rotation.y = 0.62;
      pivot.add(upperProng);

      const lowerProng = new THREE.Mesh(lowerProngGeo, sapphireMat);
      lowerProng.position.set(-0.58, 0, 0.36);
      lowerProng.rotation.y = 0.38;
      pivot.add(lowerProng);

      const emitterTip = new THREE.Mesh(emitterTipGeo, this.chaperoneEmitterMat);
      emitterTip.position.set(-0.82, 0, 0.46);
      pivot.add(emitterTip);

      this.tweezersJawPivots.push(pivot);
    }

    // 6. Sculpted Osimertinib Pharmacophore Core escorted inside Molecular-Tweezers Ring
    const emeraldMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.52,
        roughness: 0.16,
        metalness: 0.28,
      }),
    );
    const goldMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.48,
        roughness: 0.18,
        metalness: 0.65,
      }),
    );
    const cobaltMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.44,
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
      { pos: [0.58, 0.0, 0.0], r: 0.27, mat: emeraldMat },
      { pos: [0.29, 0.5, 0.06], r: 0.25, mat: goldMat },
      { pos: [-0.29, 0.5, -0.05], r: 0.27, mat: emeraldMat },
      { pos: [-0.58, 0.0, 0.04], r: 0.29, mat: goldMat },
      { pos: [-0.29, -0.5, 0.06], r: 0.25, mat: emeraldMat },
      { pos: [0.29, -0.5, -0.06], r: 0.25, mat: goldMat },
      { pos: [1.14, 0.24, 0.2], r: 0.3, mat: cobaltMat },
      { pos: [-1.12, -0.26, -0.18], r: 0.3, mat: emeraldMat },
      { pos: [0.02, 1.0, 0.22], r: 0.24, mat: goldMat },
      { pos: [-0.04, -0.98, -0.18], r: 0.24, mat: cobaltMat },
    ];

    const sphereGeo = this.registry.track(new THREE.SphereGeometry(1, 14, 12));
    for (const a of atomCoords) {
      const m = new THREE.Mesh(sphereGeo, a.mat);
      m.position.set(a.pos[0], a.pos[1], a.pos[2]);
      m.scale.setScalar(a.r);
      m.castShadow = true;
      this.ligandPayloadGroup.add(m);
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
    const bondGeo = this.registry.track(new THREE.CylinderGeometry(0.082, 0.082, 1.0, 10));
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
      this.ligandPayloadGroup.add(bm);
    }

    this.chaperoneCarrierGroup.add(this.ligandPayloadGroup);
    this.chaperoneCarrierGroup.position.copy(launchPos);
    this.root.add(this.chaperoneCarrierGroup);

    return { guidanceBeadsInst, injectorRingMesh, chaperoneOuterRing, chaperoneInnerRing };
  }

  private buildHBondLockAndRecoilSystem(
    anchors: ReadonlyArray<readonly [number, number, number]>,
  ): {
    hbondBeadsInst: THREE.InstancedMesh;
    lockRingInner: THREE.Mesh;
    lockRingOuter: THREE.Mesh;
    recoilWarningRing: THREE.Mesh;
  } {
    this.root.add(this.hbondGroup);
    this.rebuildHBondArcs(anchors);

    const sparkGeo = this.registry.track(new THREE.SphereGeometry(0.21, 10, 8));
    const hbondBeadsInst = new THREE.InstancedMesh(
      sparkGeo,
      this.hbondBeadMat,
      HBOND_ARC_COUNT * HBOND_BEADS_PER_ARC,
    );
    hbondBeadsInst.renderOrder = 5;
    this.hbondGroup.add(hbondBeadsInst);

    const lockInnerGeo = this.registry.track(new THREE.TorusGeometry(4.45, 0.09, 10, 44));
    const lockRingInner = new THREE.Mesh(lockInnerGeo, this.lockRingMat);
    lockRingInner.position.set(0.25, 0.22, 0.35);
    lockRingInner.renderOrder = 4;
    this.hbondGroup.add(lockRingInner);

    const lockOuterGeo = this.registry.track(new THREE.TorusGeometry(5.3, 0.072, 10, 48));
    const lockRingOuter = new THREE.Mesh(lockOuterGeo, this.hbondArcMat);
    lockRingOuter.position.set(0.25, 0.22, 0.35);
    lockRingOuter.rotation.x = Math.PI / 2;
    lockRingOuter.renderOrder = 4;
    this.hbondGroup.add(lockRingOuter);

    // Steric Clash / T790M Gatekeeper Repulsion Warning Ring
    const recoilGeo = this.registry.track(new THREE.TorusGeometry(4.1, 0.14, 10, 40));
    const recoilWarningRing = new THREE.Mesh(recoilGeo, this.recoilWarningMat);
    recoilWarningRing.position.set(0.25, 0.22, 0.35);
    recoilWarningRing.renderOrder = 5;
    recoilWarningRing.visible = false;
    this.root.add(recoilWarningRing);

    return { hbondBeadsInst, lockRingInner, lockRingOuter, recoilWarningRing };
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

      const arcGeo = new THREE.TubeGeometry(curve, 18, 0.11, 8, false);
      const arcMesh = new THREE.Mesh(arcGeo, this.hbondArcMat);
      arcMesh.renderOrder = 4;
      this.hbondGroup.add(arcMesh);
      this.hbondTubeMeshes.push(arcMesh);
    }
  }

  private buildValidationStabilityCrown(): THREE.InstancedMesh {
    this.root.add(this.validationGroup);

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

    const deckHaloGeo = this.registry.track(new THREE.TorusGeometry(12.2, 0.16, 10, 64));
    const deckHalo = new THREE.Mesh(deckHaloGeo, this.validationBaseMat);
    deckHalo.rotation.x = Math.PI / 2;
    deckHalo.position.set(0, STAGE_Y + 0.34, 0);
    deckHalo.renderOrder = 4;
    this.validationGroup.add(deckHalo);

    // 8 Orbiting Golden-Emerald Phase-Lock Crystal Prisms
    const prismGeo = this.registry.track(new THREE.OctahedronGeometry(0.4, 0));
    const prismsInst = new THREE.InstancedMesh(
      prismGeo,
      this.validationPrismMat,
      VALIDATION_PRISM_COUNT,
    );
    prismsInst.renderOrder = 5;
    this.validationGroup.add(prismsInst);

    return prismsInst;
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

    // Smooth continuous actuator responses (zero jarring snaps on phase switch or clash!)
    this.smoothDockT = dampValue(this.smoothDockT, frame.ligandDockT, 6.4, dampDt);
    this.smoothScanY = dampValue(this.smoothScanY, frame.scanRingY, 5.8, dampDt);
    this.smoothScanIntensity = dampValue(
      this.smoothScanIntensity,
      frame.scanConeIntensity,
      5.5,
      dampDt,
    );
    this.smoothAfmReach = dampValue(this.smoothAfmReach, frame.afmArmReach, 6.0, dampDt);
    this.smoothAfmPitch = dampValue(this.smoothAfmPitch, frame.afmCantileverPitch, 6.2, dampDt);
    this.smoothAfmBeam = dampValue(this.smoothAfmBeam, frame.afmBeamIntensity, 6.0, dampDt);
    this.smoothTweezersScale = dampValue(
      this.smoothTweezersScale,
      frame.tweezersApertureScale,
      5.5,
      dampDt,
    );
    this.smoothChaperoneGrip = dampValue(
      this.smoothChaperoneGrip,
      frame.chaperoneGrip,
      6.8,
      dampDt,
    );
    this.smoothRecoil = dampValue(this.smoothRecoil, frame.recoilIntensity, 7.2, dampDt);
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

    const darkBoost = this.isDarkMode ? 1.24 : 1.0;

    // ------------------------------------------------------------------
    // 1. ARTICULATED CRYO-EM ATOMIC-FORCE SCANNING PROBE GANTRY
    // ------------------------------------------------------------------
    const targetLocalY = Math.max(3.2, Math.min(16.2, this.smoothScanY - BEZEL_TOP_Y));
    this.afmCarriageGroup.position.y = targetLocalY;

    // Telescoping radial extension along local -X (safely clear of EGFR helices!)
    this.afmArmSlideGroup.position.x = -0.95 - this.smoothAfmReach * 2.15;
    this.afmHeadPivot.rotation.z = this.smoothAfmPitch;
    this.gantryCrownRing.rotation.z = elapsedSec * 0.75;

    // Phase- and clash-reactive gantry LED / fiber-optic telemetry color
    this.tmpColor.set(frame.instrumentAccentHex);
    this.gantryAccentMat.color.lerp(this.tmpColor, 0.18);
    this.gantryAccentMat.emissive.lerp(this.tmpColor, 0.18);
    this.afmTipMat.color.lerp(this.tmpColor, 0.2);
    this.afmTipMat.emissive.lerp(this.tmpColor, 0.2);
    this.afmBeamMat.color.lerp(this.tmpColor, 0.2);
    this.tweezersPoleTipMat.emissive.lerp(this.tmpColor, 0.18);

    this.afmBeamMat.opacity = Math.min(0.46, this.smoothAfmBeam * 0.4 * darkBoost);
    this.afmBeamMesh.visible = this.afmBeamMat.opacity > 0.03;
    this.afmTipMat.emissiveIntensity = (0.95 + this.smoothAfmBeam * 0.65) * darkBoost;

    // ------------------------------------------------------------------
    // 2. MAGNETIC OPTICAL-TWEEZERS RING & IRIDESCENT TOMOGRAPHY PLANE
    // ------------------------------------------------------------------
    const conePrimaryTarget =
      this.smoothRecoil > 0.35
        ? '#be123c'
        : frame.phase === 'CRYO_SCAN'
          ? '#0284c7'
          : frame.phase === 'LIGAND_DOCK'
            ? '#0d9488'
            : frame.phase === 'HBOND_LOCK'
              ? '#d97706'
              : '#059669';
    const coneAccentTarget =
      this.smoothRecoil > 0.35
        ? '#fb7185'
        : frame.phase === 'CRYO_SCAN'
          ? '#38bdf8'
          : frame.phase === 'LIGAND_DOCK'
            ? '#34d399'
            : frame.phase === 'HBOND_LOCK'
              ? '#fbbf24'
              : '#34d399';
    const iridTarget =
      this.smoothRecoil > 0.35
        ? '#f43f5e'
        : frame.phase === 'CRYO_SCAN'
          ? '#818cf8'
          : frame.phase === 'LIGAND_DOCK'
            ? '#2dd4bf'
            : frame.phase === 'HBOND_LOCK'
              ? '#fbbf24'
              : '#34d399';

    this.tmpColor.set(conePrimaryTarget);
    (this.beamConeMat.uniforms.uColorA.value as THREE.Color).lerp(this.tmpColor, 0.16);
    (this.tomographyPlaneMat.uniforms.uColorA.value as THREE.Color).lerp(this.tmpColor, 0.16);
    this.lensApertureMat.color.lerp(this.tmpColor, 0.16);
    this.lensApertureMat.emissive.lerp(this.tmpColor, 0.16);

    this.tmpColor.set(coneAccentTarget);
    (this.beamConeMat.uniforms.uColorB.value as THREE.Color).lerp(this.tmpColor, 0.16);
    (this.tomographyPlaneMat.uniforms.uColorB.value as THREE.Color).lerp(this.tmpColor, 0.16);

    this.tmpColor.set(iridTarget);
    (this.tomographyPlaneMat.uniforms.uIridescent.value as THREE.Color).lerp(this.tmpColor, 0.16);

    this.beamConeMat.uniforms.uTime.value = elapsedSec;
    this.beamConeMat.uniforms.uIntensity.value = Math.min(
      1.12,
      this.smoothScanIntensity * darkBoost,
    );
    const normScanY = Math.max(0.05, Math.min(0.95, (this.smoothScanY + 11.0) / 20.0));
    this.beamConeMat.uniforms.uScanNormY.value = normScanY;

    this.tomographyPlaneMat.uniforms.uTime.value = elapsedSec;
    this.tomographyPlaneMat.uniforms.uIntensity.value = Math.min(
      1.18,
      (0.45 + this.smoothScanIntensity * 0.65) * darkBoost,
    );
    this.tomographyPlaneMat.uniforms.uRecoil.value = this.smoothRecoil;

    this.scanRingGroup.position.y = this.smoothScanY;
    this.scanRingGroup.rotation.y = elapsedSec * 0.34;
    this.scanRingOuterMat.color.copy(this.beamConeMat.uniforms.uColorB.value as THREE.Color);
    this.scanRingOuterMat.opacity = Math.min(
      0.8,
      (0.32 + this.smoothScanIntensity * 0.48) * darkBoost,
    );

    // Constricting Magnetic Optical-Tweezers Ring counter-rotates & tracks pocket binding
    this.tweezersRingGroup.rotation.y = -elapsedSec * 0.82;
    this.tweezersRingGroup.scale.set(this.smoothTweezersScale, 1.0, this.smoothTweezersScale);
    this.tweezersFilamentMat.color.copy(this.beamConeMat.uniforms.uColorB.value as THREE.Color);
    this.tweezersFilamentMat.opacity = Math.min(
      0.86,
      (0.38 + this.smoothHbondIntensity * 0.38 + this.smoothRecoil * 0.35) * darkBoost,
    );
    this.lensApertureMat.emissiveIntensity = (0.65 + this.smoothScanIntensity * 0.72) * darkBoost;

    // ------------------------------------------------------------------
    // 3. AUTONOMOUS MOLECULAR CHAPERONE NANOCARRIER / DOCKING ESCORT RING
    // ------------------------------------------------------------------
    const clampedT = Math.max(0.0, Math.min(1.0, this.smoothDockT));
    this.guidanceCurve.getPointAt(clampedT, this.tmpPos);
    this.guidanceCurve.getTangentAt(clampedT, this.tmpTan);

    // Subtle magnetic levitation + steric clash kickback vibration when recoiling
    const levitationY = Math.sin(elapsedSec * 2.6) * 0.12 * (1 - clampedT * 0.65);
    const recoilJitter =
      this.smoothRecoil > 0.05 ? Math.sin(elapsedSec * 14.0) * 0.14 * this.smoothRecoil : 0.0;
    this.chaperoneCarrierGroup.position.set(
      this.tmpPos.x + recoilJitter,
      this.tmpPos.y + levitationY,
      this.tmpPos.z,
    );

    // Orient Escort Ring smoothly tangent along guidance trajectory into Thr790 cleft
    this.tmpQuat.setFromUnitVectors(this.forwardZ, this.tmpTan);
    this.chaperoneCarrierGroup.quaternion.slerp(this.tmpQuat, 0.25);

    // Expand ring gently into concentric stabilization halo once docked at pocket
    const escortScale = 1.08 + clampedT * 0.16 + this.smoothRecoil * 0.14;
    this.chaperoneCarrierGroup.scale.setScalar(escortScale);

    // Counter-rotating gimbal rings
    const spinRate = 1.15 + this.smoothRecoil * 1.4;
    this.chaperoneOuterRing.rotation.z = elapsedSec * spinRate;
    this.chaperoneInnerRing.rotation.z = -elapsedSec * (spinRate * 1.35);

    // Articulated 3-prong molecular-tweezers pincer clasp / release / clash flare
    // grip = 1.0 -> jaws clasp inward (-0.22 rad); grip = 0.0 -> jaws open wide (+0.52 rad); recoil flares wider (+0.76 rad)
    const jawAngle = 0.52 - this.smoothChaperoneGrip * 0.74 + this.smoothRecoil * 0.24;
    for (let i = 0; i < this.tweezersJawPivots.length; i++) {
      this.tweezersJawPivots[i].rotation.y = jawAngle;
    }

    // Escorted Osimertinib pharmacophore core spins smoothly while carried; nests into docked CPK at t=1
    this.ligandPayloadGroup.rotation.y = elapsedSec * (1.1 - clampedT * 0.65);
    this.ligandPayloadGroup.rotation.x = Math.sin(elapsedSec * 1.4) * 0.24 * (1 - clampedT * 0.55);
    const payloadScale = Math.max(0.55, 1.05 - clampedT * 0.35 + this.smoothRecoil * 0.18);
    this.ligandPayloadGroup.scale.setScalar(payloadScale);

    // Reactive field & emitter colors shift cleanly to crimson on Clash / T790M recoil
    this.tmpColor.set(this.smoothRecoil > 0.35 ? '#fb7185' : '#10b981');
    this.chaperoneFieldMat.color.lerp(this.tmpColor, 0.2);
    this.guidanceTubeMat.color.lerp(this.tmpColor, 0.2);
    this.chaperoneEmitterMat.emissive.lerp(this.tmpColor, 0.2);
    this.chaperoneFieldMat.opacity = Math.min(
      0.9,
      (0.45 + this.smoothGuidanceIntensity * 0.4 + this.smoothRecoil * 0.35) * darkBoost,
    );

    this.tmpColor.set(this.smoothRecoil > 0.35 ? '#f43f5e' : '#fbbf24');
    this.guidanceBeadMat.color.lerp(this.tmpColor, 0.2);
    this.injectorRingMat.color.copy(this.beamConeMat.uniforms.uColorB.value as THREE.Color);

    this.guidanceTubeMat.opacity = Math.min(
      0.66,
      this.smoothGuidanceIntensity * 0.54 * darkBoost,
    );
    this.injectorRingMat.opacity = Math.min(
      0.78,
      (0.32 + this.smoothGuidanceIntensity * 0.45) * darkBoost,
    );
    this.injectorRingMesh.rotation.z = elapsedSec * (this.smoothRecoil > 0.35 ? -1.4 : 0.9);

    // Stream 12 pulsing electrostatic waypoint beads (reversing outward on Clash/T790M recoil!)
    const beadAlpha = Math.min(0.95, this.smoothGuidanceIntensity * 0.92);
    this.guidanceBeadMat.opacity = beadAlpha;
    this.guidanceBeadsInst.visible = beadAlpha > 0.04;
    if (this.guidanceBeadsInst.visible) {
      const flowDir = this.smoothRecoil > 0.35 ? -0.52 : frame.phase === 'LIGAND_DOCK' ? 0.44 : 0.2;
      for (let i = 0; i < GUIDANCE_BEAD_COUNT; i++) {
        const rawU = i / GUIDANCE_BEAD_COUNT + elapsedSec * flowDir;
        const u = ((rawU % 1.0) + 1.0) % 1.0;
        this.guidanceCurve.getPointAt(u, this.tmpPosB);
        const pulse =
          0.72 + 0.45 * Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(elapsedSec * 5 + i));
        this.tmpScale.setScalar(pulse);
        this.tmpQuat.identity();
        this.tmpMat4.compose(this.tmpPosB, this.tmpQuat, this.tmpScale);
        this.guidanceBeadsInst.setMatrixAt(i, this.tmpMat4);
      }
      this.guidanceBeadsInst.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    // 4. EMERALD H-BOND BRIDGE LOCKS & STERIC CLASH REPULSION RING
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

    // Reactive Crimson Repulsion Ring pulsing at Thr790 pocket on Clash / T790M Resistance
    const recoilVisible = this.smoothRecoil > 0.05;
    this.recoilWarningRing.visible = recoilVisible;
    if (recoilVisible) {
      const wave = (elapsedSec * 1.4) % 1.0;
      this.recoilWarningRing.scale.setScalar(0.85 + wave * 0.65);
      this.recoilWarningRing.rotation.x = Math.PI * 0.42 + Math.sin(elapsedSec * 2.8) * 0.2;
      this.recoilWarningRing.rotation.y = elapsedSec * 1.6;
      this.recoilWarningMat.opacity = Math.min(0.85, (1.0 - wave) * this.smoothRecoil * 0.82);
    }

    // ------------------------------------------------------------------
    // 5. VALIDATED EGFR POCKET EMERALD STABILITY CROWN & 8 PRISMS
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
      this.validationPrismMat.opacity = Math.min(0.95, this.smoothValidationIntensity * 0.92);

      for (let i = 0; i < VALIDATION_PRISM_COUNT; i++) {
        const ang = (i / VALIDATION_PRISM_COUNT) * Math.PI * 2 + elapsedSec * 0.55;
        const r = 7.9 + 0.25 * Math.sin(elapsedSec * 2.8 + i);
        const y = 8.6 + Math.sin(elapsedSec * 2.4 + i * 0.9) * 0.42;
        this.tmpPosB.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        this.tmpDir.set(0, 1, 0);
        this.tmpQuat.setFromAxisAngle(this.tmpDir, ang + elapsedSec * 1.4);
        const ds = 0.85 + 0.25 * Math.sin(elapsedSec * 3.5 + i);
        this.tmpScale.set(ds, ds * 1.35, ds);
        this.tmpMat4.compose(this.tmpPosB, this.tmpQuat, this.tmpScale);
        this.validationPrismsInst.setMatrixAt(i, this.tmpMat4);
      }
      this.validationPrismsInst.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const m of this.hbondTubeMeshes) {
      m.geometry.dispose();
    }
    this.hbondTubeMeshes.length = 0;
    this.tweezersJawPivots.length = 0;
    this.registry.disposeAll();
    this.root.clear();
  }
}
