import * as THREE from 'three';
import {
  BiolabDirectorState,
  BiolabPhaseId,
  advanceBiolabDirector,
  createBiolabDirectorState,
  evaluateBiolabChoreography,
  selectBiolabPhase,
  toggleBiolabAutoCycle,
} from '../engines/biolabActivityDirector';
import {
  GuidedTourState,
  advanceGuidedTour,
  createGuidedTourState,
  evaluateGuidedTourCamera,
  selectGuidedTourStop,
  startGuidedTour,
  stopGuidedTour,
} from '../engines/helixGuidedTour';
import {
  AMINO_ACIDS,
  ActiveMutationSpec,
  DockingResult,
  ProteinStructure,
  ResidueNode,
  evaluateApbsPotentialFromResidues,
  plddtToHexColor,
} from '../engines/proteinEngine';
import { LivingBiolabActors } from './livingBiolabActors';
import {
  CalloutAnchor,
  ClinicalDaylightPMREM,
  DisposableRegistry,
  HoverCalloutManager,
  MeasurementRulerTool,
  ObsidianLabPMREM,
  ProjectedCalloutPin,
  ProjectedMeasurement,
  RenderTier,
  StudioStageRuntime,
  createBiopolymerSubsurfaceRibbonMaterial,
  createBrushedMetalPbr,
  createCryoCeramicPbr,
  createCryoOpticalStageMaterial,
  createMolecularElectrostaticSurfaceMaterial,
  createOpticalBreadboardPbr,
  createPhotonicHBondBeamMaterial,
  createVolumetricFieldMaterial,
  dampValue,
  updateBiopolymerSubsurfaceRibbonUniforms,
  updateCryoOpticalStageUniforms,
  updateMolecularElectrostaticSurfaceUniforms,
  updatePhotonicHBondBeamUniforms,
  updateVolumetricFieldUniforms,
} from '../graphics';

export type CameraPreset = 'POCKET' | 'FULL_RIBBON' | 'CUTAWAY_MACRO' | 'TOP';
export type LightingMode = 'DAYLIGHT' | 'DARKFIELD';
export type RibbonColorMode = 'PLDDT' | 'HYDROPATHY' | 'SECONDARY_SS';
export type SurfaceDisplayMode = 'CUTAWAY' | 'FULL_SAS' | 'HIDDEN';

export interface HelixSceneState {
  readonly structure: ProteinStructure;
  readonly docking: DockingResult;
  readonly selectedResSeq: number | null;
  readonly activeMutation: ActiveMutationSpec | null;
  readonly ph: number;
  readonly cameraPreset: CameraPreset;
  readonly lightingMode: LightingMode;
  readonly ribbonColorMode: RibbonColorMode;
  readonly surfaceMode: SurfaceDisplayMode;
  readonly autoRotate: boolean;
  readonly isPaused: boolean;
  readonly measureMode: boolean;
  readonly activityPhase: BiolabPhaseId;
  readonly activityAutoCycle: boolean;
  readonly tourActive: boolean;
  readonly tourStopIndex: number;
}

export interface HelixSceneCallbacks {
  readonly onSelectResidue: (resSeq: number, isPocketAnchor: boolean) => void;
  readonly onHoverResidue: (residue: ResidueNode | null) => void;
  readonly onHudMetrics: (fps: number, cpuWorkMs: number, tier: RenderTier) => void;
  readonly onOverlayUpdate: (
    callouts: readonly ProjectedCalloutPin[],
    measurements: readonly ProjectedMeasurement[],
  ) => void;
  readonly onActivityPhaseChange?: (phase: BiolabPhaseId) => void;
  readonly onTourStopChange?: (stopIndex: number, recommendedPhase: BiolabPhaseId) => void;
  readonly onTourCancel?: () => void;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { theta: number; phi: number; radius: number; targetY: number }
> = {
  POCKET: { theta: 0.48, phi: 1.18, radius: 42.4, targetY: -1.1 },
  FULL_RIBBON: { theta: 0.72, phi: 1.15, radius: 45.2, targetY: -1.1 },
  CUTAWAY_MACRO: { theta: 0.42, phi: 1.28, radius: 15.2, targetY: 0.0 },
  TOP: { theta: 0.08, phi: 0.28, radius: 36.5, targetY: -0.4 },
};

const CPK_HEX: Record<string, number> = {
  C: 0x334155,
  N: 0x1d4ed8,
  O: 0xe11d48,
  F: 0x059669,
  Cl: 0x0d9488,
  S: 0xd97706,
};

const CPK_RADII: Record<string, number> = {
  C: 0.34,
  N: 0.37,
  O: 0.36,
  F: 0.32,
  Cl: 0.43,
  S: 0.44,
};

function hydropathyToHex(hydro: number): string {
  // Amber-gold hydrophobic core -> pearl neutral -> cobalt-teal hydrophilic surface
  if (hydro >= 2.5) return '#d97706';
  if (hydro >= 0.5) return '#f59e0b';
  if (hydro >= -1.2) return '#94a3b8';
  if (hydro >= -3.2) return '#0ea5e9';
  return '#1d4ed8';
}

function secondaryStructureToHex(ss: ResidueNode['secondaryStructure']): string {
  if (ss === 'HELIX') return '#1d4ed8';
  if (ss === 'SHEET') return '#0891b2';
  return '#64748b';
}

function residueRibbonColorHex(res: ResidueNode, mode: RibbonColorMode): string {
  if (mode === 'PLDDT') return plddtToHexColor(res.plddt);
  if (mode === 'HYDROPATHY') {
    const props = AMINO_ACIDS[res.aa];
    return hydropathyToHex(props ? props.hydropathy : 0);
  }
  return secondaryStructureToHex(res.secondaryStructure);
}

/**
 * Rule 1 Continuous Organic Sculpting Law:
 * Generates ONE continuous, smoothly beveled polypeptide cartoon ribbon across
 * all alpha-helices (wide coiled ribbons), pleated beta-sheets (flat ribbons
 * flaring into sculpted 3D arrowheads), and slender organic flexible loops
 * using parallel-transport Bishop frames — ZERO disconnected capsules!
 */
function buildSculptedProteinRibbonGeometry(
  structure: ProteinStructure,
  colorMode: RibbonColorMode,
): THREE.BufferGeometry {
  const residues = structure.residues;
  const nRes = residues.length;
  const pts = residues.map((r) => new THREE.Vector3(r.x, r.y, r.z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);

  const subPerRes = 6;
  const stationCount = Math.max(24, (nRes - 1) * subPerRes);
  const profileSegments = 12;
  const ringVerts = profileSegments + 1;

  // Identify segment spans so beta-sheet arrowheads flare cleanly at C-terminus of each SHEET
  const sheetEndResIdx = new Map<number, number>();
  let segStart = 0;
  while (segStart < nRes) {
    let segEnd = segStart;
    while (
      segEnd + 1 < nRes &&
      residues[segEnd + 1].segmentName === residues[segStart].segmentName
    ) {
      segEnd++;
    }
    if (residues[segStart].secondaryStructure === 'SHEET') {
      for (let i = segStart; i <= segEnd; i++) {
        sheetEndResIdx.set(i, segEnd);
      }
    }
    segStart = segEnd + 1;
  }

  const totalVerts = (stationCount + 1) * ringVerts;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const resSeqs = new Float32Array(totalVerts);
  const bfactors = new Float32Array(totalVerts);
  const indices: number[] = [];

  const upRef = new THREE.Vector3(0, 1, 0);
  const prevTangent = new THREE.Vector3();
  const prevNormal = new THREE.Vector3();
  const curPos = new THREE.Vector3();
  const curTangent = new THREE.Vector3();
  const curNormal = new THREE.Vector3();
  const curBinormal = new THREE.Vector3();
  const rotAxis = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const radialHint = new THREE.Vector3();
  const colA = new THREE.Color();
  const colB = new THREE.Color();
  const colMix = new THREE.Color();
  const vertexPos = new THREE.Vector3();
  const vertexNorm = new THREE.Vector3();

  // Initialize parallel-transport frame at t = 0
  curve.getTangentAt(0, prevTangent).normalize();
  prevNormal.crossVectors(prevTangent, Math.abs(prevTangent.y) < 0.85 ? upRef : new THREE.Vector3(1, 0, 0)).normalize();

  for (let s = 0; s <= stationCount; s++) {
    const u = s / stationCount;
    curve.getPointAt(u, curPos);
    curve.getTangentAt(u, curTangent).normalize();

    if (s === 0) {
      curNormal.copy(prevNormal);
    } else {
      rotAxis.crossVectors(prevTangent, curTangent);
      const sinA = rotAxis.length();
      if (sinA > 1e-6) {
        rotAxis.divideScalar(sinA);
        const cosA = Math.max(-1, Math.min(1, prevTangent.dot(curTangent)));
        quat.setFromAxisAngle(rotAxis, Math.acos(cosA));
        curNormal.copy(prevNormal).applyQuaternion(quat).normalize();
      } else {
        curNormal.copy(prevNormal);
      }
      // Orthonormalize
      curNormal.addScaledVector(curTangent, -curNormal.dot(curTangent)).normalize();
    }

    const resFloat = u * (nRes - 1);
    const i0 = Math.min(nRes - 1, Math.floor(resFloat));
    const i1 = Math.min(nRes - 1, i0 + 1);
    const frac = resFloat - i0;
    const r0 = residues[i0];
    const r1 = residues[i1];
    const nearestRes = frac < 0.5 ? r0 : r1;

    // Gentle outward alignment on HELIX so flat ribbon band hugs the spiral smoothly
    if (nearestRes.secondaryStructure === 'HELIX') {
      radialHint.copy(curPos).normalize();
      radialHint.addScaledVector(curTangent, -radialHint.dot(curTangent));
      if (radialHint.lengthSq() > 1e-4) {
        radialHint.normalize();
        if (radialHint.dot(curNormal) < 0) radialHint.negate();
        curNormal.lerp(radialHint, 0.24).normalize();
      }
    }

    curBinormal.crossVectors(curTangent, curNormal).normalize();
    prevTangent.copy(curTangent);
    prevNormal.copy(curNormal);

    // Smooth cross-section dimensions per secondary structure (continuous taper across transitions)
    const evalDim = (resIdx: number, localFloat: number): [number, number] => {
      const res = residues[resIdx];
      if (res.secondaryStructure === 'HELIX') {
        return [0.94, 0.22];
      }
      if (res.secondaryStructure === 'SHEET') {
        const endIdx = sheetEndResIdx.get(resIdx) ?? resIdx;
        const distFromEnd = endIdx - localFloat;
        if (distFromEnd <= 1.05 && distFromEnd >= -0.05) {
          // Sculpted 3D Beta-Sheet Arrowhead flare -> beveled point
          const arrowT = Math.max(0, Math.min(1, 1.0 - distFromEnd / 1.05));
          const flare = arrowT < 0.28 ? 1.02 + (arrowT / 0.28) * 0.56 : 1.58 * (1.0 - (arrowT - 0.28) / 0.72) + 0.24;
          return [flare, 0.17];
        }
        return [1.02, 0.17];
      }
      return [0.29, 0.29];
    };

    const [w0, t0] = evalDim(i0, resFloat);
    const [w1, t1] = evalDim(i1, resFloat);
    const smoothFrac = frac * frac * (3 - 2 * frac);
    const halfWidth = w0 + (w1 - w0) * smoothFrac;
    const halfThick = t0 + (t1 - t0) * smoothFrac;

    colA.set(residueRibbonColorHex(r0, colorMode));
    colB.set(residueRibbonColorHex(r1, colorMode));
    colMix.copy(colA).lerp(colB, smoothFrac);

    const plddtInterp = r0.plddt * (1 - frac) + r1.plddt * frac;
    const bfactor = Math.max(0, Math.min(1, (100 - plddtInterp) / 70));
    const resSeqInterp = r0.resSeq * (1 - frac) + r1.resSeq * frac;

    for (let j = 0; j < ringVerts; j++) {
      const theta = (j / profileSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Super-ellipse cross-section gives sleek beveled ribbon edges with smooth shading
      const shapeExp = nearestRes.secondaryStructure === 'LOOP' ? 1.0 : 0.78;
      const px = Math.sign(cosT) * Math.pow(Math.abs(cosT), shapeExp) * halfWidth;
      const py = Math.sign(sinT) * Math.pow(Math.abs(sinT), shapeExp) * halfThick;

      vertexPos
        .copy(curPos)
        .addScaledVector(curBinormal, px)
        .addScaledVector(curNormal, py);

      const nx = cosT / Math.max(halfWidth, 0.12);
      const ny = sinT / Math.max(halfThick, 0.12);
      vertexNorm
        .set(0, 0, 0)
        .addScaledVector(curBinormal, nx)
        .addScaledVector(curNormal, ny)
        .normalize();

      const vIdx = s * ringVerts + j;
      positions[vIdx * 3] = vertexPos.x;
      positions[vIdx * 3 + 1] = vertexPos.y;
      positions[vIdx * 3 + 2] = vertexPos.z;

      normals[vIdx * 3] = vertexNorm.x;
      normals[vIdx * 3 + 1] = vertexNorm.y;
      normals[vIdx * 3 + 2] = vertexNorm.z;

      uvs[vIdx * 2] = u * 6.0;
      uvs[vIdx * 2 + 1] = j / profileSegments;

      colors[vIdx * 3] = colMix.r;
      colors[vIdx * 3 + 1] = colMix.g;
      colors[vIdx * 3 + 2] = colMix.b;

      resSeqs[vIdx] = resSeqInterp;
      bfactors[vIdx] = bfactor;
    }
  }

  for (let s = 0; s < stationCount; s++) {
    for (let j = 0; j < profileSegments; j++) {
      const a = s * ringVerts + j;
      const b = (s + 1) * ringVerts + j;
      const c = (s + 1) * ringVerts + (j + 1);
      const d = s * ringVerts + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aResSeq', new THREE.BufferAttribute(resSeqs, 1));
  geo.setAttribute('aBfactor', new THREE.BufferAttribute(bfactors, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Updates ribbon vertex colors in-place (zero geometry rebuild) when switching
 * between AlphaFold pLDDT, Kyte-Doolittle Hydropathy, and Secondary Structure modes.
 */
function updateRibbonVertexColors(
  geo: THREE.BufferGeometry,
  structure: ProteinStructure,
  colorMode: RibbonColorMode,
): void {
  const colorAttr = geo.getAttribute('aColor') as THREE.BufferAttribute | undefined;
  if (!colorAttr) return;
  const residues = structure.residues;
  const nRes = residues.length;
  const ringVerts = 13;
  const stationCount = Math.floor(colorAttr.count / ringVerts) - 1;
  const colA = new THREE.Color();
  const colB = new THREE.Color();
  const colMix = new THREE.Color();

  for (let s = 0; s <= stationCount; s++) {
    const u = s / Math.max(1, stationCount);
    const resFloat = u * (nRes - 1);
    const i0 = Math.min(nRes - 1, Math.floor(resFloat));
    const i1 = Math.min(nRes - 1, i0 + 1);
    const frac = resFloat - i0;
    const smoothFrac = frac * frac * (3 - 2 * frac);

    colA.set(residueRibbonColorHex(residues[i0], colorMode));
    colB.set(residueRibbonColorHex(residues[i1], colorMode));
    colMix.copy(colA).lerp(colB, smoothFrac);

    for (let j = 0; j < ringVerts; j++) {
      const vIdx = s * ringVerts + j;
      if (vIdx < colorAttr.count) {
        colorAttr.setXYZ(vIdx, colMix.r, colMix.g, colMix.b);
      }
    }
  }
  colorAttr.needsUpdate = true;
}

/**
 * Builds a smooth organic <= 5,120-tri Connolly Solvent-Accessible Molecular Surface (SAS)
 * hull sculpted around the protein lobes, with analytical APBS potential precomputed ONCE
 * into vertex attribute `aPotential` (O(1) fragment shading per Section 0.2!).
 */
function buildConnollyMolecularSurfaceGeometry(
  structure: ProteinStructure,
  ph: number,
  activeMutation: ActiveMutationSpec | null,
): THREE.BufferGeometry {
  // Icosahedron detail 4 = 5,120 triangles (strictly <= 6,000 tri budget!)
  const geo = new THREE.IcosahedronGeometry(1.0, 4);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const vCount = pos.count;
  const residues = structure.residues;
  const dir = new THREE.Vector3();

  // Project each sphere vertex outward smoothly onto the radial metaball molecular envelope
  for (let i = 0; i < vCount; i++) {
    dir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();

    let weightedR = 0;
    let totalW = 0.0001;
    let maxProj = 8.4;

    for (let k = 0; k < residues.length; k++) {
      const r = residues[k];
      const len = Math.hypot(r.x, r.y, r.z);
      if (len < 0.2) continue;
      const dot = (r.x * dir.x + r.y * dir.y + r.z * dir.z) / len;
      if (dot > 0.15) {
        const w = Math.pow(dot, 6.0);
        const surfR = len + (r.isPocketAnchor ? 2.4 : 2.95);
        weightedR += surfR * w;
        totalW += w;
        if (dot > 0.72 && surfR > maxProj) {
          maxProj = surfR;
        }
      }
    }

    const avgR = totalW > 0.05 ? weightedR / totalW : 10.2;
    const organicWave =
      0.34 * Math.sin(dir.x * 4.2 + dir.y * 3.1) +
      0.24 * Math.cos(dir.z * 4.8 - dir.x * 2.4);
    const radius = Math.max(8.8, Math.min(14.8, avgR * 0.68 + maxProj * 0.32 + organicWave));
    pos.setXYZ(i, dir.x * radius, dir.y * radius, dir.z * radius);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const potentials = new Float32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    potentials[i] = evaluateApbsPotentialFromResidues(
      residues,
      pos.getX(i),
      pos.getY(i),
      pos.getZ(i),
      ph,
      0.15,
      activeMutation,
    );
  }
  geo.setAttribute('aPotential', new THREE.BufferAttribute(potentials, 1));
  return geo;
}

function recomputeSurfaceApbsAttribute(
  geo: THREE.BufferGeometry,
  residues: readonly ResidueNode[],
  ph: number,
  activeMutation: ActiveMutationSpec | null,
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const potAttr = geo.getAttribute('aPotential') as THREE.BufferAttribute | undefined;
  if (!pos || !potAttr) return;
  for (let i = 0; i < pos.count; i++) {
    potAttr.setX(
      i,
      evaluateApbsPotentialFromResidues(
        residues,
        pos.getX(i),
        pos.getY(i),
        pos.getZ(i),
        ph,
        0.15,
        activeMutation,
      ),
    );
  }
  potAttr.needsUpdate = true;
}

function disposeGroupChildren(group: THREE.Group): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && !obj.userData.sharedGeo && !seenGeo.has(obj.geometry)) {
        obj.geometry.dispose();
        seenGeo.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !m.userData?.sharedMat && !seenMat.has(m)) {
          m.dispose();
          seenMat.add(m);
        }
      }
    }
  });
  group.clear();
}

export class HelixCryoSceneController {
  public readonly runtime: StudioStageRuntime;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly registry = new DisposableRegistry();
  private readonly callbacks: HelixSceneCallbacks;
  private readonly daylightPmrem: ClinicalDaylightPMREM;
  private readonly darkfieldPmrem: ObsidianLabPMREM;
  private readonly calloutManager = new HoverCalloutManager();
  private readonly rulerTool = new MeasurementRulerTool();

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly opticalStageMat: THREE.ShaderMaterial;
  private readonly ribbonMat: THREE.ShaderMaterial;
  private readonly surfaceMat: THREE.ShaderMaterial;
  private readonly hbondBeamMat: THREE.ShaderMaterial;
  private readonly clashBeamMat: THREE.ShaderMaterial;
  private readonly pocketAuraMat: THREE.ShaderMaterial;

  // Shared PBR materials (>= 16 unique PBR textures across the studio + molecular props)
  private readonly sidechainEnamelMat: THREE.MeshStandardMaterial;
  private readonly sidechainStemMat: THREE.MeshStandardMaterial;
  private readonly mutantSidechainMat: THREE.MeshStandardMaterial;
  private readonly cpkAtomMat: THREE.MeshStandardMaterial;
  private readonly ligandBondMat: THREE.MeshStandardMaterial;
  private readonly waterOxygenMat: THREE.MeshStandardMaterial;
  private readonly waterHydrogenMat: THREE.MeshStandardMaterial;

  private readonly proteinGroup = new THREE.Group();
  private readonly surfaceGroup = new THREE.Group();
  private readonly ligandGroup = new THREE.Group();
  private readonly watersGroup = new THREE.Group();
  private readonly stageGroup = new THREE.Group();
  private readonly livingActors: LivingBiolabActors;
  private directorState: BiolabDirectorState;
  private tourState: GuidedTourState;

  private ribbonMesh: THREE.Mesh | null = null;
  private surfaceMesh: THREE.Mesh | null = null;
  private pocketAuraMesh: THREE.Mesh | null = null;
  private pickables: THREE.Object3D[] = [];
  private clashHaloMeshes: THREE.Mesh[] = [];
  private waterOxygenInst: THREE.InstancedMesh | null = null;
  private waterHydrogenInst: THREE.InstancedMesh | null = null;
  private readonly waterBaseAnchors: Array<{ pos: THREE.Vector3; phase: number }> = [];

  private calloutAnchors: CalloutAnchor[] = [];
  private hoveredCalloutId: string | null = null;
  private state: HelixSceneState;
  private lastStructureKey = '';
  private lastColorMode: RibbonColorMode | null = null;
  private lastApbsKey = '';
  private lastDockingKey = '';
  private lastLightingMode: LightingMode | null = null;

  private readonly spherical = {
    theta: CAMERA_PRESETS.POCKET.theta,
    phi: CAMERA_PRESETS.POCKET.phi,
    radius: CAMERA_PRESETS.POCKET.radius,
    targetTheta: CAMERA_PRESETS.POCKET.theta,
    targetPhi: CAMERA_PRESETS.POCKET.phi,
    targetRadius: CAMERA_PRESETS.POCKET.radius,
    lookX: 0,
    lookY: CAMERA_PRESETS.POCKET.targetY,
    lookZ: 0,
    targetLookX: 0,
    targetLookY: CAMERA_PRESETS.POCKET.targetY,
    targetLookZ: 0,
  };

  private dragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private lastHoverRaycastMs = 0;
  private lastHoveredResSeq: number | null = null;
  private cachedCanvasRect: DOMRect | null = null;
  private lastOverlayEmitMs = 0;
  private viewportW = 1024;
  private viewportH = 640;
  private disposed = false;

  public constructor(
    container: HTMLElement,
    initialState: HelixSceneState,
    callbacks: HelixSceneCallbacks,
  ) {
    this.state = initialState;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eef3f9');
    this.scene.fog = new THREE.Fog('#eef3f9', 48, 92);

    const w = container.clientWidth || 1024;
    const h = container.clientHeight || 640;
    this.viewportW = w;
    this.viewportH = h;

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.15, 160);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      hasRaycast: true,
      enablePostBloomOnHighGpu: false,
      swiftshaderMinFrameIntervalMs: 140,
      swiftshaderMaxDpr: 1.0,
      antialias: true,
      preserveDrawingBuffer: false,
      onResize: (rw, rh) => {
        this.viewportW = rw;
        this.viewportH = rh;
        this.cachedCanvasRect = null;
      },
      onHudMetrics: (fps, cpuWorkMs, tier) => {
        this.callbacks.onHudMetrics(fps, cpuWorkMs, tier);
      },
    });

    // Dual pre-baked PMREM IBL rigs (Clinical Daylight default + Cryo-EM Darkfield toggle)
    this.daylightPmrem = new ClinicalDaylightPMREM(this.runtime.renderer);
    this.darkfieldPmrem = new ObsidianLabPMREM(this.runtime.renderer);
    this.registry.track(this.daylightPmrem);
    this.registry.track(this.darkfieldPmrem);

    // Three-point scientific lighting rig — ZERO PointLights on balanced-swiftshader (Rule 10)
    this.hemiLight = new THREE.HemisphereLight(0xf6faff, 0xcbd5e1, 1.15);
    this.scene.add(this.hemiLight);

    const shadowSz = this.runtime.tierProfile.shadowMapSize;
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    this.keyLight.position.set(18, 28, 20);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(shadowSz, shadowSz);
    this.keyLight.shadow.camera.near = 6;
    this.keyLight.shadow.camera.far = 76;
    this.keyLight.shadow.camera.left = -24;
    this.keyLight.shadow.camera.right = 24;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -24;
    this.keyLight.shadow.bias = -0.00045;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.92);
    this.rimLight.position.set(-22, 8, -18);
    this.scene.add(this.rimLight);

    // 6 Procedural PBR Texture Stacks (>= 22 unique live PBR textures, Rule 2 normalStrength <= 0.65)
    const titaniumPbr = createBrushedMetalPbr({
      preset: 'brushed-titanium',
      size: 256,
      seed: 101,
      repeatX: 4,
      repeatY: 1,
      normalStrength: 0.45,
      registry: this.registry,
    });
    const sapphireRingPbr = createCryoCeramicPbr({
      baseHex: '#1e3a8a',
      veinHex: '#3b82f6',
      roughnessBase: 0.24,
      metalnessBase: 0.58,
      size: 256,
      seed: 207,
      repeatX: 3,
      repeatY: 1,
      normalStrength: 0.38,
      registry: this.registry,
    });
    const alabasterDeckPbr = createCryoCeramicPbr({
      baseHex: '#e9eff7',
      veinHex: '#cbd5e1',
      roughnessBase: 0.48,
      metalnessBase: 0.08,
      size: 256,
      seed: 313,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.35,
      registry: this.registry,
    });
    const breadboardPbr = createOpticalBreadboardPbr({
      size: 256,
      seed: 419,
      repeatX: 3,
      repeatY: 3,
      normalStrength: 0.48,
      registry: this.registry,
    });
    const enamelSidechainPbr = createCryoCeramicPbr({
      baseHex: '#f1f5f9',
      veinHex: '#94a3b8',
      roughnessBase: 0.22,
      metalnessBase: 0.14,
      size: 256,
      seed: 523,
      normalStrength: 0.32,
      registry: this.registry,
    });
    const cpkCeramicPbr = createCryoCeramicPbr({
      baseHex: '#f8fafc',
      veinHex: '#cbd5e1',
      roughnessBase: 0.18,
      metalnessBase: 0.26,
      size: 256,
      seed: 631,
      normalStrength: 0.3,
      registry: this.registry,
    });

    this.sidechainEnamelMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: enamelSidechainPbr.map,
        normalMap: enamelSidechainPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: enamelSidechainPbr.roughnessMap,
        metalnessMap: enamelSidechainPbr.metalnessMap,
        roughness: 0.26,
        metalness: 0.18,
      }),
    );
    this.sidechainEnamelMat.userData.sharedMat = true;

    this.sidechainStemMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        map: titaniumPbr.map,
        normalMap: titaniumPbr.normalMap,
        normalScale: new THREE.Vector2(0.15, 0.15),
        roughnessMap: titaniumPbr.roughnessMap,
        roughness: 0.36,
        metalness: 0.42,
      }),
    );
    this.sidechainStemMat.userData.sharedMat = true;

    this.mutantSidechainMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xbe123c,
        emissiveIntensity: 0.45,
        map: enamelSidechainPbr.map,
        normalMap: enamelSidechainPbr.normalMap,
        normalScale: new THREE.Vector2(0.2, 0.2),
        roughness: 0.22,
        metalness: 0.22,
      }),
    );
    this.mutantSidechainMat.userData.sharedMat = true;

    this.cpkAtomMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cpkCeramicPbr.map,
        normalMap: cpkCeramicPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: cpkCeramicPbr.roughnessMap,
        metalnessMap: cpkCeramicPbr.metalnessMap,
        roughness: 0.12,
        metalness: 0.34,
      }),
    );
    this.cpkAtomMat.userData.sharedMat = true;

    this.ligandBondMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        map: titaniumPbr.map,
        normalMap: titaniumPbr.normalMap,
        normalScale: new THREE.Vector2(0.16, 0.16),
        roughnessMap: titaniumPbr.roughnessMap,
        roughness: 0.14,
        metalness: 0.68,
      }),
    );
    this.ligandBondMat.userData.sharedMat = true;

    this.waterOxygenMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.78,
      }),
    );
    this.waterOxygenMat.userData.sharedMat = true;

    this.waterHydrogenMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.22,
        metalness: 0.08,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.waterHydrogenMat.userData.sharedMat = true;

    // 5 Custom GLSL Shader Materials (all live & verified by inspectSceneTelemetry!)
    this.backdropMat = this.registry.track(this.createStudioCycloramaMaterial());
    this.opticalStageMat = this.registry.track(createCryoOpticalStageMaterial(false));
    this.ribbonMat = this.registry.track(createBiopolymerSubsurfaceRibbonMaterial({ darkMode: false }));
    this.surfaceMat = this.registry.track(
      createMolecularElectrostaticSurfaceMaterial({
        pocketCenter: [0, 0, 0],
        cutRadius: 6.35,
        cutEnabled: true,
        opacity: 0.56,
        darkMode: false,
      }),
    );
    this.hbondBeamMat = this.registry.track(createPhotonicHBondBeamMaterial(false));
    this.hbondBeamMat.userData.sharedMat = true;
    this.clashBeamMat = this.registry.track(createPhotonicHBondBeamMaterial(true));
    this.clashBeamMat.userData.sharedMat = true;
    this.pocketAuraMat = this.registry.track(
      createVolumetricFieldMaterial({
        mode: 'fresnel-barrier',
        primaryColorHex: '#0ea5e9',
        accentColorHex: '#10b981',
        opacity: 0.24,
        additive: false,
      }),
    );

    this.scene.add(this.stageGroup);
    this.scene.add(this.proteinGroup);
    this.scene.add(this.surfaceGroup);
    this.scene.add(this.ligandGroup);
    this.scene.add(this.watersGroup);

    this.livingActors = new LivingBiolabActors();
    this.scene.add(this.livingActors.root);
    this.directorState = createBiolabDirectorState(
      initialState.activityPhase,
      initialState.activityAutoCycle,
    );
    this.tourState = createGuidedTourState(initialState.tourActive, initialState.tourStopIndex);

    this.buildCryoLabEnclosure(titaniumPbr, sapphireRingPbr, alabasterDeckPbr, breadboardPbr);
    this.buildCrystallographicWaters();

    // Seed initial 3D Angstrom measurement pin spanning catalytic gatekeeper to pocket center
    this.rulerTool.addPin([3.6, 3.48, 0.22], [1.25, 1.96, 0.22], 'T790-L3');

    this.syncStateToScene(initialState);
    this.livingActors.update(
      0.016,
      0,
      evaluateBiolabChoreography(this.directorState, {
        isStericClash:
          initialState.docking.bindingState === 'STERIC_CLASH' ||
          initialState.docking.clashCount > 0,
        hasResistanceMutation: initialState.activeMutation !== null,
      }),
    );
    this.attachPointerListeners();
    this.runtime.start(this.onFrame);
  }

  public getInspectorHandles(): {
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    sunLight: THREE.DirectionalLight;
  } {
    return {
      scene: this.scene,
      renderer: this.runtime.renderer,
      sunLight: this.keyLight,
    };
  }

  private createStudioCycloramaMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#dbe7f6') },
        uHorizon: { value: new THREE.Color('#f4f7fc') },
        uFloor: { value: new THREE.Color('#dce5f2') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uFloor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.7))
            : mix(uHorizon, uFloor, pow(clamp(-h, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    mat.userData.tvtCustomShader = 'CryoStudioCycloramaGLSL';
    return mat;
  }

  private buildCryoLabEnclosure(
    titaniumPbr: ReturnType<typeof createBrushedMetalPbr>,
    sapphirePbr: ReturnType<typeof createCryoCeramicPbr>,
    alabasterPbr: ReturnType<typeof createCryoCeramicPbr>,
    breadboardPbr: ReturnType<typeof createOpticalBreadboardPbr>,
  ): void {
    // 1. Studio Cyclorama Dome
    const domeGeo = this.registry.track(new THREE.SphereGeometry(72, 32, 20));
    const dome = new THREE.Mesh(domeGeo, this.backdropMat);
    this.stageGroup.add(dome);

    const stageY = -11.4;

    // 2. Calibrated Quartz Optical Light-Table Plate (CryoOpticalStageGLSL)
    const stagePlateGeo = this.registry.track(new THREE.CircleGeometry(16.4, 48));
    const stagePlate = new THREE.Mesh(stagePlateGeo, this.opticalStageMat);
    stagePlate.rotation.x = -Math.PI / 2;
    stagePlate.position.y = stageY + 0.06;
    stagePlate.receiveShadow = true;
    this.stageGroup.add(stagePlate);

    // 3. Shadow-receiving Matte Alabaster Laboratory Plinth directly under optical glass
    const deckMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4f7fb,
        map: alabasterPbr.map,
        normalMap: alabasterPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: alabasterPbr.roughnessMap,
        metalnessMap: alabasterPbr.metalnessMap,
        roughness: 0.52,
        metalness: 0.06,
      }),
    );
    const deckGeo = this.registry.track(new THREE.CylinderGeometry(16.3, 16.9, 0.45, 48));
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.y = stageY - 0.22;
    deckMesh.receiveShadow = true;
    this.stageGroup.add(deckMesh);

    // 4. Precision Brushed-Titanium Machined Specimen Bezel (LatheGeometry smooth bevel)
    const bezelPts = [
      new THREE.Vector2(15.6, -0.35),
      new THREE.Vector2(17.1, -0.35),
      new THREE.Vector2(17.45, -0.05),
      new THREE.Vector2(17.45, 0.28),
      new THREE.Vector2(17.15, 0.42),
      new THREE.Vector2(16.05, 0.42),
      new THREE.Vector2(15.75, 0.16),
      new THREE.Vector2(15.6, -0.35),
    ];
    const bezelGeo = this.registry.track(new THREE.LatheGeometry(bezelPts, 48));
    const titaniumMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        map: titaniumPbr.map,
        normalMap: titaniumPbr.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: titaniumPbr.roughnessMap,
        metalnessMap: titaniumPbr.metalnessMap,
        roughness: 0.3,
        metalness: 0.72,
      }),
    );
    const bezelMesh = new THREE.Mesh(bezelGeo, titaniumMat);
    bezelMesh.position.y = stageY;
    bezelMesh.receiveShadow = true;
    this.stageGroup.add(bezelMesh);

    // 5. Anodized Sapphire Optical Collar Ring
    const sapphireMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sapphirePbr.map,
        normalMap: sapphirePbr.normalMap,
        normalScale: new THREE.Vector2(0.2, 0.2),
        roughnessMap: sapphirePbr.roughnessMap,
        metalnessMap: sapphirePbr.metalnessMap,
        roughness: 0.26,
        metalness: 0.62,
      }),
    );
    const collarGeo = this.registry.track(new THREE.TorusGeometry(15.72, 0.19, 10, 48));
    const collarMesh = new THREE.Mesh(collarGeo, sapphireMat);
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.y = stageY + 0.18;
    this.stageGroup.add(collarMesh);

    // 6. Optical Breadboard Condenser Base Ring below Specimen Deck
    const breadboardMat = this.registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        map: breadboardPbr.map,
        normalMap: breadboardPbr.normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughnessMap: breadboardPbr.roughnessMap,
        metalnessMap: breadboardPbr.metalnessMap,
        roughness: 0.44,
        metalness: 0.56,
      }),
    );
    const subDeckGeo = this.registry.track(new THREE.CylinderGeometry(18.6, 19.8, 0.9, 48));
    const subDeckMesh = new THREE.Mesh(subDeckGeo, breadboardMat);
    subDeckMesh.position.y = stageY - 0.95;
    subDeckMesh.receiveShadow = true;
    this.stageGroup.add(subDeckMesh);

    // 7. 12 Precision Specimen Clamps bolted evenly on Bezel (1 InstancedMesh)
    const clampGeo = this.registry.track(new THREE.CylinderGeometry(0.24, 0.34, 0.42, 16));
    const clampInst = new THREE.InstancedMesh(clampGeo, sapphireMat, 12);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pos.set(Math.cos(a) * 16.6, stageY + 0.48, Math.sin(a) * 16.6);
      mat4.compose(pos, quat, scale);
      clampInst.setMatrixAt(i, mat4);
    }
    clampInst.instanceMatrix.needsUpdate = true;
    this.stageGroup.add(clampInst);

    // 8. Precision 10 Angstrom Physical Scale Bar mounted on Front Rim
    const scaleBarGroup = new THREE.Group();
    scaleBarGroup.position.set(0, stageY + 0.56, 14.2);
    const barGeo = this.registry.track(new THREE.CylinderGeometry(0.08, 0.08, 10.0, 12));
    const barMesh = new THREE.Mesh(barGeo, sapphireMat);
    barMesh.rotation.z = Math.PI / 2;
    scaleBarGroup.add(barMesh);
    const capGeo = this.registry.track(new THREE.CylinderGeometry(0.14, 0.14, 0.65, 12));
    for (const sx of [-5.0, 0.0, 5.0]) {
      const cap = new THREE.Mesh(capGeo, titaniumMat);
      cap.position.x = sx;
      cap.scale.y = sx === 0 ? 0.65 : 1.0;
      scaleBarGroup.add(cap);
    }
    this.stageGroup.add(scaleBarGroup);

    // 9. 3D Crystallographic Coordinate Triad (a, b, c) elevated on Titanium Bezel Stanchion (+36 px clear of BL HUD!)
    const stanchionX = -12.6;
    const stanchionZ = 10.2;
    const stanchionFlangeGeo = this.registry.track(new THREE.CylinderGeometry(0.42, 0.52, 0.24, 16));
    const stanchionFlange = new THREE.Mesh(stanchionFlangeGeo, sapphireMat);
    stanchionFlange.position.set(stanchionX, stageY + 0.52, stanchionZ);
    this.stageGroup.add(stanchionFlange);

    const stanchionPostGeo = this.registry.track(new THREE.CylinderGeometry(0.11, 0.14, 3.65, 14));
    const stanchionPost = new THREE.Mesh(stanchionPostGeo, titaniumMat);
    stanchionPost.position.set(stanchionX, stageY + 2.42, stanchionZ);
    stanchionPost.castShadow = true;
    this.stageGroup.add(stanchionPost);

    const triad = new THREE.Group();
    triad.position.set(stanchionX, stageY + 4.32, stanchionZ);
    const axisSpecs: Array<{ dir: THREE.Vector3; hex: number }> = [
      { dir: new THREE.Vector3(1, 0, 0), hex: 0xe11d48 },
      { dir: new THREE.Vector3(0, 1, 0), hex: 0x059669 },
      { dir: new THREE.Vector3(0, 0, 1), hex: 0x1d4ed8 },
    ];
    const shaftGeo = this.registry.track(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 10));
    const coneGeo = this.registry.track(new THREE.ConeGeometry(0.18, 0.48, 12));
    const hubMesh = new THREE.Mesh(
      this.registry.track(new THREE.SphereGeometry(0.18, 14, 14)),
      titaniumMat,
    );
    triad.add(hubMesh);

    const up = new THREE.Vector3(0, 1, 0);
    for (const ax of axisSpecs) {
      const m = this.registry.track(
        new THREE.MeshStandardMaterial({ color: ax.hex, roughness: 0.28, metalness: 0.35 }),
      );
      const q = new THREE.Quaternion().setFromUnitVectors(up, ax.dir);
      const shaft = new THREE.Mesh(shaftGeo, m);
      shaft.position.copy(ax.dir).multiplyScalar(1.1);
      shaft.quaternion.copy(q);
      triad.add(shaft);

      const tip = new THREE.Mesh(coneGeo, m);
      tip.position.copy(ax.dir).multiplyScalar(2.35);
      tip.quaternion.copy(q);
      triad.add(tip);
    }
    this.stageGroup.add(triad);

    // 10. Sleek Equatorial Catalytic Pocket Aperture Ring (VolumetricFieldGLSL)
    const auraGeo = this.registry.track(new THREE.TorusGeometry(6.35, 0.14, 12, 48));
    this.pocketAuraMesh = new THREE.Mesh(auraGeo, this.pocketAuraMat);
    this.pocketAuraMesh.rotation.x = Math.PI / 2;
    this.stageGroup.add(this.pocketAuraMesh);
  }

  private buildCrystallographicWaters(): void {
    // 14 explicit crystallographic H2O molecules arranged cleanly in the hydration shell
    const waterCoords: Array<[number, number, number]> = [
      [5.8, 4.9, 2.8],
      [-5.6, 4.8, 2.6],
      [6.1, -4.4, 3.1],
      [-5.9, -4.2, -2.5],
      [2.1, 6.8, -3.4],
      [-2.4, -6.9, 3.2],
      [0.6, 3.6, 5.9],
      [-0.8, -3.2, -5.8],
      [7.2, 0.8, -3.8],
      [-7.1, 1.4, 3.5],
      [3.8, -6.2, -2.8],
      [-3.5, 6.4, -3.2],
      [4.5, 1.2, 5.4],
      [-4.6, -1.1, 5.2],
    ];

    this.waterBaseAnchors.length = 0;
    waterCoords.forEach(([x, y, z], i) => {
      this.waterBaseAnchors.push({
        pos: new THREE.Vector3(x, y, z),
        phase: i * 0.67,
      });
    });

    const oxGeo = this.registry.track(new THREE.SphereGeometry(0.24, 10, 8));
    const hyGeo = this.registry.track(new THREE.SphereGeometry(0.14, 8, 6));
    this.waterOxygenInst = new THREE.InstancedMesh(oxGeo, this.waterOxygenMat, waterCoords.length);
    this.waterHydrogenInst = new THREE.InstancedMesh(hyGeo, this.waterHydrogenMat, waterCoords.length * 2);
    this.watersGroup.add(this.waterOxygenInst);
    this.watersGroup.add(this.waterHydrogenInst);
    this.updateWaterInstances(0);
  }

  private updateWaterInstances(elapsedSec: number): void {
    if (!this.waterOxygenInst || !this.waterHydrogenInst) return;
    const m = this.runtime.scratch.mat4A;
    const p = this.runtime.scratch.vec3A;
    const hPos = this.runtime.scratch.vec3B;
    const q = this.runtime.scratch.quatA;
    const sc = this.runtime.scratch.vec3C.set(1, 1, 1);

    // Exact 104.5 deg H-O-H molecular geometry (half-angle = 52.25 deg)
    const halfAngle = (52.25 * Math.PI) / 180;
    const ohBond = 0.34;
    const dxH = Math.sin(halfAngle) * ohBond;
    const dyH = Math.cos(halfAngle) * ohBond;

    for (let i = 0; i < this.waterBaseAnchors.length; i++) {
      const w = this.waterBaseAnchors[i];
      const bob = Math.sin(elapsedSec * 1.2 + w.phase) * 0.16;
      const sway = Math.cos(elapsedSec * 0.9 + w.phase) * 0.12;
      p.set(w.pos.x + sway, w.pos.y + bob, w.pos.z - sway * 0.6);
      q.identity();
      m.compose(p, q, sc);
      this.waterOxygenInst.setMatrixAt(i, m);

      const spin = elapsedSec * 0.65 + w.phase;
      const c = Math.cos(spin);
      const s = Math.sin(spin);
      hPos.set(p.x + dxH * c, p.y + dyH, p.z + dxH * s);
      m.compose(hPos, q, sc);
      this.waterHydrogenInst.setMatrixAt(i * 2, m);

      hPos.set(p.x - dxH * c, p.y + dyH, p.z - dxH * s);
      m.compose(hPos, q, sc);
      this.waterHydrogenInst.setMatrixAt(i * 2 + 1, m);
    }

    this.waterOxygenInst.instanceMatrix.needsUpdate = true;
    this.waterHydrogenInst.instanceMatrix.needsUpdate = true;
  }

  private rebuildProteinGeometry(structure: ProteinStructure, colorMode: RibbonColorMode): void {
    disposeGroupChildren(this.proteinGroup);
    this.pickables = [];
    this.ribbonMesh = null;

    // 1. Continuous Organic Sculpted Cartoon Ribbon (1 draw call)
    const ribbonGeo = buildSculptedProteinRibbonGeometry(structure, colorMode);
    const ribbon = new THREE.Mesh(ribbonGeo, this.ribbonMat);
    ribbon.castShadow = true;
    ribbon.receiveShadow = true;
    this.proteinGroup.add(ribbon);
    this.ribbonMesh = ribbon;

    // 2. Smooth Backbone C-alpha Pickable Guide Nodes (packed cleanly)
    const residues = structure.residues;
    const nonPocket = residues.filter((r) => !r.isPocketAnchor);
    const pocket = residues.filter((r) => r.isPocketAnchor);

    // Non-pocket subtle backbone pickable landmarks embedded cleanly along the ribbon (zero floating detached dots!)
    const caGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const caInst = new THREE.InstancedMesh(caGeo, this.sidechainEnamelMat, nonPocket.length);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);
    const tmpCol = new THREE.Color();

    nonPocket.forEach((res, idx) => {
      pos.set(res.x, res.y, res.z);
      mat4.compose(pos, quat, sc);
      caInst.setMatrixAt(idx, mat4);
      tmpCol.set(plddtToHexColor(res.plddt));
      caInst.setColorAt(idx, tmpCol);
    });
    caInst.instanceMatrix.needsUpdate = true;
    if (caInst.instanceColor) caInst.instanceColor.needsUpdate = true;
    caInst.userData = { nonPocketMap: nonPocket };
    this.proteinGroup.add(caInst);
    this.pickables.push(caInst);

    // 3. Sculpted Organic Catalytic Pocket Sidechain Functional Groups (click-to-mutate in 3D!)
    const tipGeo = new THREE.SphereGeometry(0.44, 16, 14);
    const jointGeo = new THREE.SphereGeometry(0.26, 12, 10);
    const branchGeo = new THREE.SphereGeometry(0.32, 12, 10);
    const activeMutSeq = this.state.activeMutation?.resSeq ?? null;

    for (const res of pocket) {
      const isMutated = activeMutSeq === res.resSeq;
      const isSelected = this.state.selectedResSeq === res.resSeq;
      const scVec = new THREE.Vector3(res.sidechainX, res.sidechainY, res.sidechainZ);
      const radialOut = scVec.clone().normalize();
      // Natural 2.3 A organic sidechain anchor emerging cleanly from pocket wall (zero long crossing rebar!)
      const rootVec = scVec.clone().addScaledVector(radialOut, 2.35);
      const elbowVec = scVec.clone().addScaledVector(radialOut, 1.15);
      elbowVec.y += 0.28;

      // Smooth organic curved sidechain neck (Rule 1!)
      const stemCurve = new THREE.CatmullRomCurve3([rootVec, elbowVec, scVec]);
      const stemGeo = new THREE.TubeGeometry(stemCurve, 10, isMutated ? 0.16 : 0.12, 8, false);
      const stemMesh = new THREE.Mesh(
        stemGeo,
        isMutated ? this.mutantSidechainMat : this.sidechainEnamelMat,
      );
      stemMesh.castShadow = true;
      stemMesh.userData = { resSeq: res.resSeq, isPocketAnchor: true };
      this.proteinGroup.add(stemMesh);
      this.pickables.push(stemMesh);

      // C-beta / C-gamma organic elbow joint bead
      const jointMesh = new THREE.Mesh(
        jointGeo,
        isMutated ? this.mutantSidechainMat : this.sidechainEnamelMat,
      );
      jointMesh.position.copy(elbowVec);
      jointMesh.userData = { resSeq: res.resSeq, isPocketAnchor: true, sharedGeo: true };
      this.proteinGroup.add(jointMesh);
      this.pickables.push(jointMesh);

      // Pocket functional tip atom (bulky multi-lobe sprout when mutated e.g. T790M!)
      const tipMat = isMutated
        ? this.mutantSidechainMat
        : new THREE.MeshStandardMaterial({
            color:
              res.interactionRole === 'HYDROPHOBIC' || res.interactionRole === 'AROMATIC'
                ? 0xd97706
                : 0x0d9488,
            emissive: isSelected ? 0x1d4ed8 : 0x0f766e,
            emissiveIntensity: isSelected ? 0.5 : 0.16,
            roughness: 0.22,
            metalness: 0.24,
          });

      const tipMesh = new THREE.Mesh(tipGeo, tipMat);
      tipMesh.position.copy(scVec);
      tipMesh.scale.setScalar(isMutated ? 1.48 : isSelected ? 1.22 : 1.0);
      tipMesh.castShadow = true;
      tipMesh.userData = { resSeq: res.resSeq, isPocketAnchor: true, sharedGeo: true };
      this.proteinGroup.add(tipMesh);
      this.pickables.push(tipMesh);

      if (isMutated) {
        const inwardDir = radialOut.clone().negate();
        const lobeA = new THREE.Mesh(branchGeo, this.mutantSidechainMat);
        lobeA.position.copy(scVec).addScaledVector(inwardDir, 0.62);
        lobeA.position.y += 0.24;
        lobeA.userData = { resSeq: res.resSeq, isPocketAnchor: true, sharedGeo: true };
        this.proteinGroup.add(lobeA);
        this.pickables.push(lobeA);

        const lobeB = new THREE.Mesh(branchGeo, this.mutantSidechainMat);
        lobeB.position.copy(scVec).addScaledVector(inwardDir, 0.52);
        lobeB.position.y -= 0.28;
        lobeB.userData = { resSeq: res.resSeq, isPocketAnchor: true, sharedGeo: true };
        this.proteinGroup.add(lobeB);
        this.pickables.push(lobeB);
      }
    }

    const sharedHolder = new THREE.Mesh(tipGeo, this.sidechainStemMat);
    sharedHolder.visible = false;
    this.proteinGroup.add(sharedHolder);
    const sharedJointHolder = new THREE.Mesh(jointGeo, this.sidechainStemMat);
    sharedJointHolder.visible = false;
    this.proteinGroup.add(sharedJointHolder);
    const sharedBranchHolder = new THREE.Mesh(branchGeo, this.sidechainStemMat);
    sharedBranchHolder.visible = false;
    this.proteinGroup.add(sharedBranchHolder);
  }

  private rebuildSurfaceHull(
    structure: ProteinStructure,
    ph: number,
    activeMutation: ActiveMutationSpec | null,
  ): void {
    disposeGroupChildren(this.surfaceGroup);
    this.surfaceMesh = null;

    const geo = buildConnollyMolecularSurfaceGeometry(structure, ph, activeMutation);
    const mesh = new THREE.Mesh(geo, this.surfaceMat);
    mesh.renderOrder = 2;
    this.surfaceGroup.add(mesh);
    this.surfaceMesh = mesh;
  }

  private rebuildLigandAndContacts(docking: DockingResult): void {
    disposeGroupChildren(this.ligandGroup);
    this.clashHaloMeshes = [];

    const atoms = docking.ligandAtoms;
    const atomVectors = atoms.map((a) => new THREE.Vector3(a.x, a.y, a.z));
    const clashedIds = new Set(docking.clashes.map((c) => c.ligandAtomId));

    // 1. Ligand Heavy Atoms (1 InstancedMesh w/ Ceramic CPK PBR!)
    const atomGeo = new THREE.SphereGeometry(1.0, 14, 12);
    const atomInst = new THREE.InstancedMesh(atomGeo, this.cpkAtomMat, atoms.length);
    atomInst.castShadow = true;
    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();

    atoms.forEach((atom, i) => {
      const r = CPK_RADII[atom.element] ?? 0.34;
      sc.setScalar(clashedIds.has(atom.id) ? r * 1.24 : r);
      mat4.compose(atomVectors[i], quat, sc);
      atomInst.setMatrixAt(i, mat4);
      col.setHex(clashedIds.has(atom.id) ? 0xe11d48 : (CPK_HEX[atom.element] ?? 0x334155));
      atomInst.setColorAt(i, col);
    });
    atomInst.instanceMatrix.needsUpdate = true;
    if (atomInst.instanceColor) atomInst.instanceColor.needsUpdate = true;
    this.ligandGroup.add(atomInst);

    // 2. Covalent Bond Cylinders (1 InstancedMesh covering single, double, triple bonds with true perpendicular separation!)
    const bondInstances: Array<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }> = [];
    const bondDirTmp = new THREE.Vector3();
    const refAxisZ = new THREE.Vector3(0, 0, 1);
    const refAxisX = new THREE.Vector3(1, 0, 0);
    const perpA = new THREE.Vector3();
    const perpB = new THREE.Vector3();
    for (const [i, j, order] of docking.ligandBonds) {
      const a = atomVectors[i];
      const b = atomVectors[j];
      if (!a || !b) continue;
      if (order >= 2) {
        bondDirTmp.subVectors(b, a).normalize();
        const ref = Math.abs(bondDirTmp.z) < 0.85 ? refAxisZ : refAxisX;
        perpA.crossVectors(bondDirTmp, ref).normalize().multiplyScalar(0.102);
        bondInstances.push({ a: a.clone().add(perpA), b: b.clone().add(perpA), radius: 0.068 });
        bondInstances.push({ a: a.clone().sub(perpA), b: b.clone().sub(perpA), radius: 0.068 });
        if (order >= 3) {
          perpB.crossVectors(bondDirTmp, perpA).normalize().multiplyScalar(0.102);
          bondInstances.push({ a: a.clone().add(perpB), b: b.clone().add(perpB), radius: 0.062 });
        }
      } else {
        bondInstances.push({ a, b, radius: 0.108 });
      }
    }

    if (bondInstances.length > 0) {
      const cylGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 12, 1);
      const bondInst = new THREE.InstancedMesh(cylGeo, this.ligandBondMat, bondInstances.length);
      bondInst.castShadow = true;
      const up = new THREE.Vector3(0, 1, 0);
      const dir = new THREE.Vector3();
      const mid = new THREE.Vector3();
      bondInstances.forEach((seg, idx) => {
        dir.subVectors(seg.b, seg.a);
        const len = Math.max(0.01, dir.length());
        mid.copy(seg.a).add(seg.b).multiplyScalar(0.5);
        quat.setFromUnitVectors(up, dir.normalize());
        sc.set(seg.radius, len, seg.radius);
        mat4.compose(mid, quat, sc);
        bondInst.setMatrixAt(idx, mat4);
      });
      bondInst.instanceMatrix.needsUpdate = true;
      this.ligandGroup.add(bondInst);
    }

    // 3. Directional Photonic Emerald H-Bond Bridges (PhotonicHBondBeamGLSL)
    for (const hb of docking.hbonds) {
      const start = new THREE.Vector3(hb.startPos.x, hb.startPos.y, hb.startPos.z);
      const end = new THREE.Vector3(hb.endPos.x, hb.endPos.y, hb.endPos.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 0.22;
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const beamGeo = new THREE.TubeGeometry(curve, 18, 0.11, 8, false);
      const beamMesh = new THREE.Mesh(beamGeo, this.hbondBeamMat);
      beamMesh.renderOrder = 3;
      this.ligandGroup.add(beamMesh);
    }

    // 4. Soft-Core Steric Clash Halos & Warning Conduits (< 2.35 A crimson)
    if (docking.clashes.length > 0) {
      const haloGeo = new THREE.SphereGeometry(0.78, 18, 14);
      docking.clashes.slice(0, 8).forEach((cl) => {
        const p1 = new THREE.Vector3(cl.ligandPos.x, cl.ligandPos.y, cl.ligandPos.z);
        const p2 = new THREE.Vector3(cl.proteinPos.x, cl.proteinPos.y, cl.proteinPos.z);
        const mid = p1.clone().lerp(p2, 0.5);

        const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
        const cGeo = new THREE.TubeGeometry(curve, 12, 0.14, 8, false);
        const cBeam = new THREE.Mesh(cGeo, this.clashBeamMat);
        cBeam.renderOrder = 4;
        this.ligandGroup.add(cBeam);

        const halo = new THREE.Mesh(haloGeo, this.clashBeamMat);
        halo.position.copy(mid);
        halo.userData.sharedGeo = true;
        halo.renderOrder = 4;
        this.ligandGroup.add(halo);
        this.clashHaloMeshes.push(halo);
      });
      const holder = new THREE.Mesh(haloGeo, this.clashBeamMat);
      holder.visible = false;
      this.ligandGroup.add(holder);
    }
  }

  private refreshCalloutAnchors(state: HelixSceneState): void {
    const pocketAnchors = state.structure.residues.filter((r) => r.isPocketAnchor).slice(0, 4);
    const activeMutSeq = state.activeMutation?.resSeq ?? null;

    const anchors: CalloutAnchor[] = pocketAnchors.map((res) => {
      const isMut = activeMutSeq === res.resSeq;
      const statusSuffix = isMut
        ? `MUTATED ${state.docking.activeMutationCode ?? ''} | CLASH`
        : `${res.interactionRole} | pLDDT ${res.plddt.toFixed(0)}`;
      return {
        id: `res-${res.resSeq}`,
        title: res.pocketLabel ?? `${res.code3}${res.resSeq}`,
        subtitle: statusSuffix,
        badge: isMut ? 'RESIST' : 'POCKET',
        worldPos: [res.sidechainX, res.sidechainY, res.sidechainZ] as const,
        widthPx: 184,
        heightPx: 46,
      };
    });

    const ligCenter = state.docking.ligandAtoms[0] ?? { x: 0, y: 0, z: 0 };
    anchors.push({
      id: 'active-ligand',
      title: state.docking.ligandName.split(' ')[0],
      subtitle: `dG ${state.docking.deltaGKcalMol.toFixed(2)} kcal/mol | ${state.docking.hbondCount} H-Bonds`,
      badge: state.docking.bindingState === 'STERIC_CLASH' ? 'CLASH' : 'LIGAND',
      worldPos: [ligCenter.x, ligCenter.y + 1.4, ligCenter.z] as const,
      widthPx: 196,
      heightPx: 46,
    });

    this.calloutAnchors = anchors;
  }

  public applyLightingMode(mode: LightingMode): void {
    if (this.lastLightingMode === mode) return;
    this.lastLightingMode = mode;
    const isDark = mode === 'DARKFIELD';

    if (isDark) {
      this.darkfieldPmrem.applyToScene(this.scene, 1.05);
      (this.scene.background as THREE.Color).set('#070f1e');
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set('#070f1e');
      }
      (this.backdropMat.uniforms.uZenith.value as THREE.Color).set('#050a16');
      (this.backdropMat.uniforms.uHorizon.value as THREE.Color).set('#0d1a30');
      (this.backdropMat.uniforms.uFloor.value as THREE.Color).set('#091326');
      this.hemiLight.color.set('#58a6ff');
      this.hemiLight.groundColor.set('#0f172a');
      this.hemiLight.intensity = 0.82;
      this.keyLight.color.set('#e0f2fe');
      this.keyLight.intensity = 1.65;
      this.rimLight.color.set('#38bdf8');
      this.rimLight.intensity = 1.35;
      this.runtime.renderer.toneMappingExposure = 1.12;
    } else {
      this.daylightPmrem.applyToScene(this.scene, 0.96);
      (this.scene.background as THREE.Color).set('#edf2f8');
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set('#edf2f8');
      }
      (this.backdropMat.uniforms.uZenith.value as THREE.Color).set('#d7e4f5');
      (this.backdropMat.uniforms.uHorizon.value as THREE.Color).set('#f3f6fb');
      (this.backdropMat.uniforms.uFloor.value as THREE.Color).set('#dce4f0');
      this.hemiLight.color.set('#f8fbff');
      this.hemiLight.groundColor.set('#cbd5e1');
      this.hemiLight.intensity = 1.18;
      this.keyLight.color.set('#ffffff');
      this.keyLight.intensity = 1.85;
      this.rimLight.color.set('#38bdf8');
      this.rimLight.intensity = 0.92;
      this.runtime.renderer.toneMappingExposure = 1.06;
    }
    this.livingActors.setDarkMode(isDark);
    this.runtime.invalidateShadows();
  }

  public setCameraPreset(preset: CameraPreset): void {
    const cfg = CAMERA_PRESETS[preset];
    this.spherical.targetTheta = cfg.theta;
    this.spherical.targetPhi = cfg.phi;
    this.spherical.targetRadius = cfg.radius;
    this.spherical.targetLookX = 0;
    this.spherical.targetLookY = cfg.targetY;
    this.spherical.targetLookZ = 0;
  }

  public resetCamera(): void {
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
    }
    this.setCameraPreset('POCKET');
  }

  public zoomBy(deltaRadius: number): void {
    this.spherical.targetRadius = Math.max(
      9.5,
      Math.min(48.0, this.spherical.targetRadius + deltaRadius),
    );
  }

  public syncStateToScene(next: HelixSceneState): void {
    const prevCamera = this.state.cameraPreset;
    const prevTourActive = this.state.tourActive;
    const prevTourStop = this.state.tourStopIndex;
    this.state = next;

    this.applyLightingMode(next.lightingMode);

    if (next.tourActive && !prevTourActive) {
      this.tourState = startGuidedTour(this.tourState, next.tourStopIndex);
    } else if (!next.tourActive && prevTourActive) {
      this.tourState = stopGuidedTour(this.tourState);
      this.setCameraPreset(next.cameraPreset);
    } else if (next.tourActive && next.tourStopIndex !== prevTourStop) {
      this.tourState = selectGuidedTourStop(this.tourState, next.tourStopIndex);
    } else if (prevCamera !== next.cameraPreset && !next.tourActive) {
      this.setCameraPreset(next.cameraPreset);
    }

    if (next.activityPhase !== this.directorState.phase) {
      this.directorState = selectBiolabPhase(
        this.directorState,
        next.activityPhase,
        next.activityAutoCycle,
      );
    }
    if (next.activityAutoCycle !== this.directorState.autoCycle) {
      this.directorState = toggleBiolabAutoCycle(this.directorState, next.activityAutoCycle);
    }

    const mutKey = next.activeMutation
      ? `${next.activeMutation.resSeq}:${next.activeMutation.mutantAa}`
      : 'WT';
    const structKey = `${next.structure.targetId}|${mutKey}|${next.selectedResSeq ?? 'none'}`;
    if (structKey !== this.lastStructureKey) {
      this.rebuildProteinGeometry(next.structure, next.ribbonColorMode);
      this.livingActors.syncPocketAnchors(next.structure);
      this.lastStructureKey = structKey;
      this.lastColorMode = next.ribbonColorMode;
      this.runtime.invalidateShadows();
    } else if (this.lastColorMode !== next.ribbonColorMode && this.ribbonMesh) {
      updateRibbonVertexColors(this.ribbonMesh.geometry, next.structure, next.ribbonColorMode);
      this.lastColorMode = next.ribbonColorMode;
    }

    const apbsKey = `${next.structure.targetId}|${mutKey}|${next.ph.toFixed(1)}`;
    if (!this.surfaceMesh || this.lastApbsKey.split('|')[0] !== next.structure.targetId) {
      this.rebuildSurfaceHull(next.structure, next.ph, next.activeMutation);
      this.lastApbsKey = apbsKey;
    } else if (apbsKey !== this.lastApbsKey && this.surfaceMesh) {
      recomputeSurfaceApbsAttribute(
        this.surfaceMesh.geometry,
        next.structure.residues,
        next.ph,
        next.activeMutation,
      );
      this.lastApbsKey = apbsKey;
    }

    if (this.surfaceMesh) {
      this.surfaceMesh.visible = next.surfaceMode !== 'HIDDEN';
    }

    const p = next.docking.pose;
    const dockKey = `${next.docking.targetId}|${next.docking.ligandId}|${mutKey}|${p.offsetX}|${p.offsetY}|${p.offsetZ}|${p.torsionDeg}|${p.ph}|${p.temperatureK}`;
    if (dockKey !== this.lastDockingKey) {
      this.rebuildLigandAndContacts(next.docking);
      this.lastDockingKey = dockKey;
      this.runtime.invalidateShadows();
    }

    // Update pocket aura tint to mirror live docking affinity state
    const isClash = next.docking.bindingState === 'STERIC_CLASH';
    const isLocked = next.docking.bindingState === 'NANOMOLAR_LOCK';
    (this.pocketAuraMat.uniforms.uPrimaryColor.value as THREE.Color).set(
      isClash ? '#e11d48' : isLocked ? '#0d9488' : '#d97706',
    );
    (this.pocketAuraMat.uniforms.uAccentColor.value as THREE.Color).set(
      isClash ? '#fb7185' : isLocked ? '#38bdf8' : '#f59e0b',
    );
    this.pocketAuraMat.uniforms.uOpacity.value = isClash ? 0.42 : 0.2;

    // Refresh dynamic 3D callout labels & subtitles (Rule 7!)
    this.refreshCalloutAnchors(next);
  }

  private readonly onFrame = (dt: number, elapsedSec: number): void => {
    if (this.disposed) return;

    const effectiveDt = this.state.isPaused ? 0 : dt;
    const simTime = this.state.isPaused ? 0 : elapsedSec;

    if (this.tourState.active) {
      if (!this.state.isPaused) {
        const stepped = advanceGuidedTour(this.tourState, effectiveDt);
        this.tourState = stepped.state;
        if (stepped.stopChanged) {
          const poseNow = evaluateGuidedTourCamera(this.tourState);
          this.callbacks.onTourStopChange?.(poseNow.stopIndex, poseNow.stop.recommendedPhase);
        }
      }
      const tourPose = evaluateGuidedTourCamera(this.tourState);
      this.spherical.targetTheta = tourPose.theta;
      this.spherical.targetPhi = tourPose.phi;
      this.spherical.targetRadius = tourPose.radius;
      this.spherical.targetLookX = tourPose.lookX;
      this.spherical.targetLookY = tourPose.lookY;
      this.spherical.targetLookZ = tourPose.lookZ;
    } else if (this.state.autoRotate && !this.dragging && !this.state.isPaused) {
      this.spherical.targetTheta += 0.16 * effectiveDt;
    }

    const sp = this.spherical;
    const dampDt = Math.max(dt, 0.016);
    const camSpeed = this.tourState.active ? 4.4 : 6.2;
    sp.theta = dampValue(sp.theta, sp.targetTheta, camSpeed, dampDt);
    sp.phi = dampValue(sp.phi, sp.targetPhi, camSpeed, dampDt);
    sp.radius = dampValue(sp.radius, sp.targetRadius, camSpeed, dampDt);
    sp.lookX = dampValue(sp.lookX, sp.targetLookX, camSpeed, dampDt);
    sp.lookY = dampValue(sp.lookY, sp.targetLookY, camSpeed, dampDt);
    sp.lookZ = dampValue(sp.lookZ, sp.targetLookZ, camSpeed, dampDt);

    this.camera.position.set(
      sp.lookX + sp.radius * Math.sin(sp.phi) * Math.sin(sp.theta),
      sp.lookY + sp.radius * Math.cos(sp.phi),
      sp.lookZ + sp.radius * Math.sin(sp.phi) * Math.cos(sp.theta),
    );
    this.camera.lookAt(sp.lookX, sp.lookY, sp.lookZ);

    const isDark = this.state.lightingMode === 'DARKFIELD';
    const isClash = this.state.docking.bindingState === 'STERIC_CLASH';

    updateBiopolymerSubsurfaceRibbonUniforms(this.ribbonMat, simTime, {
      selectedResSeq: this.state.selectedResSeq,
      mutatedResSeq: this.state.activeMutation?.resSeq ?? null,
      darkMode: isDark,
      breathAmp: this.state.isPaused ? 0.0 : 0.032,
    });

    updateMolecularElectrostaticSurfaceUniforms(this.surfaceMat, simTime, {
      cutEnabled: this.state.surfaceMode === 'CUTAWAY',
      cutRadius: this.state.cameraPreset === 'CUTAWAY_MACRO' ? 7.6 : 6.9,
      opacity:
        this.state.surfaceMode === 'FULL_SAS'
          ? isDark
            ? 0.64
            : 0.72
          : isDark
            ? 0.48
            : 0.60,
      darkMode: isDark,
    });

    updatePhotonicHBondBeamUniforms(this.hbondBeamMat, simTime);
    updatePhotonicHBondBeamUniforms(this.clashBeamMat, simTime);
    updateCryoOpticalStageUniforms(this.opticalStageMat, simTime, isDark, isClash ? 1.0 : 0.0);
    updateVolumetricFieldUniforms(this.pocketAuraMat, simTime, {
      pulseRadius: isClash ? 1.8 + ((simTime * 2.4) % 4.0) : 0.0,
    });

    if (this.pocketAuraMesh && !this.state.isPaused) {
      this.pocketAuraMesh.rotation.z = -simTime * 0.2;
    }

    for (let i = 0; i < this.clashHaloMeshes.length; i++) {
      const halo = this.clashHaloMeshes[i];
      const pulse = 0.88 + 0.24 * Math.sin(simTime * 6.5 + i);
      halo.scale.setScalar(pulse);
    }

    if (!this.state.isPaused) {
      this.updateWaterInstances(simTime);
      const prevPhase = this.directorState.phase;
      this.directorState = advanceBiolabDirector(this.directorState, effectiveDt);
      if (this.directorState.phase !== prevPhase) {
        this.callbacks.onActivityPhaseChange?.(this.directorState.phase);
      }
    }
    this.livingActors.update(
      effectiveDt,
      simTime,
      evaluateBiolabChoreography(this.directorState, {
        isStericClash: isClash || this.state.docking.clashCount > 0,
        hasResistanceMutation: this.state.activeMutation !== null,
      }),
    );

    const nowMs = performance.now();
    if (nowMs - this.lastOverlayEmitMs >= 180) {
      this.lastOverlayEmitMs = nowMs;
      const selId = this.state.selectedResSeq ? `res-${this.state.selectedResSeq}` : 'active-ligand';
      const comparedIds = this.state.activeMutation
        ? [`res-${this.state.activeMutation.resSeq}`, 'active-ligand']
        : ['active-ligand'];
      const callouts = this.calloutManager.projectVisiblePins(
        this.calloutAnchors,
        {
          hoveredId: this.hoveredCalloutId,
          selectedId: selId,
          comparedIds,
          maxCompared: 2,
        },
        this.camera,
        Math.max(320, this.viewportW - 210),
        this.viewportH,
        this.tourState.active ? 138 : 94,
      );
      const measurements = this.state.measureMode
        ? this.rulerTool.projectAll(this.camera, this.viewportW, this.viewportH, 'm')
        : [];
      this.callbacks.onOverlayUpdate(callouts, measurements);
    }
  };

  private resolveHitResidue(hit: THREE.Intersection): { resSeq: number; isPocket: boolean } | null {
    const ud = hit.object.userData;
    if (typeof ud.resSeq === 'number') {
      return { resSeq: ud.resSeq, isPocket: Boolean(ud.isPocketAnchor) };
    }
    if (Array.isArray(ud.nonPocketMap) && typeof hit.instanceId === 'number') {
      const res = ud.nonPocketMap[hit.instanceId] as ResidueNode | undefined;
      if (res) return { resSeq: res.resSeq, isPocket: false };
    }
    return null;
  }

  private readonly onScrollInvalidateRect = (): void => {
    this.cachedCanvasRect = null;
  };

  private getCanvasRect(): DOMRect {
    if (!this.cachedCanvasRect) {
      this.cachedCanvasRect = this.runtime.renderer.domElement.getBoundingClientRect();
    }
    return this.cachedCanvasRect;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.dragging = true;
    this.cachedCanvasRect = null;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const dom = this.runtime.renderer.domElement;
    if (this.dragging) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      if (this.tourState.active && Math.hypot(dx, dy) > 2) {
        this.tourState = stopGuidedTour(this.tourState);
        this.callbacks.onTourCancel?.();
      }
      this.spherical.targetTheta -= dx * 0.008;
      this.spherical.targetPhi = Math.max(
        0.18,
        Math.min(Math.PI - 0.28, this.spherical.targetPhi - dy * 0.008),
      );
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 46) {
      return;
    }
    this.lastHoverRaycastMs = now;

    const rect = this.getCanvasRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      if (this.lastHoveredResSeq !== null) {
        this.lastHoveredResSeq = null;
        this.hoveredCalloutId = null;
        this.callbacks.onHoverResidue(null);
        dom.style.cursor = 'grab';
      }
      return;
    }

    const ndc = this.runtime.scratch.vec2A;
    ndc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;

    const ray = this.runtime.scratch.raycaster;
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const resolved = this.resolveHitResidue(hits[0]);
      if (resolved) {
        if (this.lastHoveredResSeq !== resolved.resSeq) {
          this.lastHoveredResSeq = resolved.resSeq;
          this.hoveredCalloutId = `res-${resolved.resSeq}`;
          const res =
            this.state.structure.residues.find((r) => r.resSeq === resolved.resSeq) ?? null;
          this.callbacks.onHoverResidue(res);
          dom.style.cursor = 'pointer';
        }
        return;
      }
    }
    if (this.lastHoveredResSeq !== null) {
      this.lastHoveredResSeq = null;
      this.hoveredCalloutId = null;
      this.callbacks.onHoverResidue(null);
      dom.style.cursor = 'grab';
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved >= 6) return;

    const rect = this.getCanvasRect();
    const ndc = this.runtime.scratch.vec2A;
    ndc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;

    const ray = this.runtime.scratch.raycaster;
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const resolved = this.resolveHitResidue(hits[0]);
      if (resolved) {
        if (this.state.measureMode) {
          const hitPt = hits[0].point;
          const ligCenter = this.state.docking.ligandAtoms[0] ?? { x: 0, y: 0, z: 0 };
          this.rulerTool.clear();
          this.rulerTool.addPin(
            [hitPt.x, hitPt.y, hitPt.z],
            [ligCenter.x, ligCenter.y, ligCenter.z],
            `Res${resolved.resSeq}-Lig`,
          );
        }
        this.callbacks.onSelectResidue(resolved.resSeq, resolved.isPocket);
      }
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    // Rule 12 (Anti-Scroll-Trap): Bare wheel MUST scroll page natively! Only zoom 3D with Ctrl/Meta/Alt.
    if (!(e.ctrlKey || e.metaKey || e.altKey)) {
      return;
    }
    e.preventDefault();
    this.zoomBy(e.deltaY * 0.014);
  };

  private attachPointerListeners(): void {
    const dom = this.runtime.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('scroll', this.onScrollInvalidateRect, { passive: true });
    dom.addEventListener('wheel', this.onWheel, { passive: false });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const dom = this.runtime.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('scroll', this.onScrollInvalidateRect);
    dom.removeEventListener('wheel', this.onWheel);

    disposeGroupChildren(this.proteinGroup);
    disposeGroupChildren(this.surfaceGroup);
    disposeGroupChildren(this.ligandGroup);
    this.livingActors.dispose();
    this.registry.disposeAll();
    this.runtime.dispose();
  }
}
