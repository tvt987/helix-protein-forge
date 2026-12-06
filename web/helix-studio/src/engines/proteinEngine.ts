/**
 * Deterministic TypeScript Structural Biology, Protein Folding pLDDT,
 * Ramachandran Steric Evaluator, Vina-Inspired Molecular Docking,
 * Point-Mutation ddG Scanner, Lipinski/ADMET Scorer & PDB/mmCIF Exporter.
 *
 * Maintains 1:1 algorithmic parity with services/biophysics-engine-python/app/protein_physics.py.
 */

export const R_KCAL_MOL_K = 0.00198720425864083;
export const T_STD_K = 298.15;
export const HBOND_OPT_DIST = 2.8;
export const HBOND_MAX_DIST = 3.5;
export const HBOND_MIN_DIST = 2.2;
export const HBOND_OPT_ENERGY = -2.2;
export const CLASH_DIST_THRESHOLD = 2.35;
export const SEVERE_CLASH_THRESHOLD = 2.0;
export const MD_UNBINDING_RMSD_A = 3.5;
export const MD_PHYSIO_TEMP_K = 300.0;
export const MD_DENAT_TEMP_K = 340.0;
export const AGGREGATION_KD_THRESHOLD = 1.6;
export const CANONICAL_AA_ORDER = "ARNDCQEGHILKMFPSTWYV";

export type SecondaryStructure = "HELIX" | "SHEET" | "LOOP";
export type RamachandranClass = "FAVORED" | "ALLOWED" | "OUTLIER";
export type InteractionRole = "DONOR" | "ACCEPTOR" | "DUAL_HBOND" | "HYDROPHOBIC" | "AROMATIC";
export type BindingState = "NANOMOLAR_LOCK" | "SUBMICROMOLAR" | "WEAK_BINDER" | "STERIC_CLASH";
export type MdStabilityClass = "THERMALLY_STABLE" | "METASTABLE_DRIFT" | "LIGAND_UNBOUND";
export type PkpdDosingStatus =
  | "THERAPEUTIC_WINDOW_LOCK"
  | "PARTIAL_COVERAGE"
  | "SUBTHERAPEUTIC"
  | "TOXICITY_BREACH";
export type SolubilityRiskGrade = "LOW_RISK_OPTIMAL" | "MODERATE_RISK" | "HIGH_AGGREGATION_RISK";
export type MutationClass =
  | "STABILIZING"
  | "NEUTRAL"
  | "MODERATELY_DESTABILIZING"
  | "HIGHLY_DESTABILIZING";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AminoAcidProps {
  code1: string;
  code3: string;
  name: string;
  hydropathy: number;
  volume: number;
  charge: number;
  hbondCapable: boolean;
  helixPropensity: number;
  betaPropensity: number;
  aromatic: boolean;
  role: InteractionRole;
  pka: number | null;
}

export interface ClinicalMutationPreset {
  code: string;
  resSeq: number;
  mutantAa: string;
  note: string;
}

interface SegmentSpec {
  name: string;
  ss: SecondaryStructure;
  sequence: string;
  startResSeq: number;
  origin?: [number, number, number];
  axis?: [number, number, number];
  plddtBase: number;
  loopApex?: [number, number, number];
}

interface PocketAnchorSpec {
  resSeq: number;
  label: string;
  tip: [number, number, number];
  role: InteractionRole;
  burial: number;
}

export interface TargetSpec {
  id: string;
  name: string;
  pdbId: string;
  uniprotId: string;
  therapeuticArea: string;
  defaultLigandId: string;
  description: string;
  segments: SegmentSpec[];
  pocketAnchors: PocketAnchorSpec[];
  clinicalMutations: ClinicalMutationPreset[];
}

export interface LigandAtomSpec {
  id: string;
  element: "C" | "N" | "O" | "F" | "S" | "Cl";
  x: number;
  y: number;
  z: number;
  role: InteractionRole;
}

export interface LigandSpec {
  id: string;
  name: string;
  chemblId: string;
  preferredTargetId: string;
  formula: string;
  mechanism: string;
  molecularWeight: number;
  logP: number;
  hBondDonors: number;
  hBondAcceptors: number;
  tpsa: number;
  rotatableBonds: number;
  aromaticRings: number;
  structuralAlerts: number;
  atoms: LigandAtomSpec[];
  bonds: [number, number, number][];
}

export interface ResidueNode {
  index: number;
  resSeq: number;
  aa: string;
  code3: string;
  name: string;
  segmentName: string;
  secondaryStructure: SecondaryStructure;
  x: number;
  y: number;
  z: number;
  sidechainX: number;
  sidechainY: number;
  sidechainZ: number;
  phi: number;
  psi: number;
  plddt: number;
  ramachandran: RamachandranClass;
  ramachandranZone: string;
  ramachandranEnergy: number;
  isPocketAnchor: boolean;
  pocketLabel: string | null;
  interactionRole: InteractionRole;
  burial: number;
}

export interface ProteinStructure {
  targetId: string;
  name: string;
  pdbId: string;
  uniprotId: string;
  therapeuticArea: string;
  defaultLigandId: string;
  description: string;
  pocketCenter: Vec3;
  residueCount: number;
  meanPlddt: number;
  ramachandranSummary: {
    favoredCount: number;
    allowedCount: number;
    outlierCount: number;
    favoredPct: number;
    allowedPct: number;
    outlierPct: number;
  };
  clinicalMutations: ClinicalMutationPreset[];
  residues: ResidueNode[];
}

export interface HydrogenBond {
  ligandAtomId: string;
  residueSeq: number;
  residueLabel: string;
  distance: number;
  energyKcalMol: number;
  donorAcceptorAngleDeg?: number;
  startPos: Vec3;
  endPos: Vec3;
}

export interface StericClash {
  ligandAtomId: string;
  residueSeq: number;
  residueLabel: string;
  distance: number;
  penaltyKcalMol: number;
  ligandPos: Vec3;
  proteinPos: Vec3;
}

export interface ActiveMutationSpec {
  resSeq: number;
  mutantAa: string;
}

export interface StructuralMetricsResult {
  targetId: string;
  residueCount: number;
  meanPlddt: number;
  tmScore: number;
  d0ScaleA: number;
  helixMeanCaDistA: number;
  sheetMeanCaDistA: number;
  totalSasaA2: number;
  hydrophobicSasaA2: number;
  polarSasaA2: number;
  buriedHydrophobicCoreA2: number;
  hydrophobicCoreBurialPct: number;
  ramachandranFavoredPct: number;
  activeMutationCode: string | null;
}

export interface DockingParams {
  targetId: string;
  ligandId: string;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  torsionDeg?: number;
  temperatureK?: number;
  ph?: number;
  mutationResSeq?: number | null;
  mutantAa?: string | null;
}

export interface DockingResult {
  targetId: string;
  ligandId: string;
  ligandName: string;
  activeMutationCode?: string | null;
  pose: {
    offsetX: number;
    offsetY: number;
    offsetZ: number;
    torsionDeg: number;
    temperatureK: number;
    ph: number;
  };
  deltaGKcalMol: number;
  kdNm: number;
  pKd: number;
  ligandEfficiency: number;
  bindingState: BindingState;
  minAtomDistance: number;
  energyBreakdown: {
    vdwKcalMol: number;
    hbondKcalMol: number;
    hydrophobicKcalMol: number;
    electrostaticKcalMol: number;
    clashPenaltyKcalMol: number;
    torsionalPenaltyKcalMol: number;
    chemotypePenaltyKcalMol: number;
    resistancePenaltyKcalMol?: number;
  };
  hbondCount: number;
  clashCount: number;
  hbonds: HydrogenBond[];
  clashes: StericClash[];
  ligandAtoms: LigandAtomSpec[];
  ligandBonds: [number, number, number][];
}

export interface MutationScanResult {
  targetId: string;
  mutationCode: string;
  resSeq: number;
  wildTypeAa: string;
  wildTypeName: string;
  mutantAa: string;
  mutantName: string;
  secondaryStructure: SecondaryStructure;
  isPocketAnchor: boolean;
  deltaDeltaGFold: number;
  deltaDeltaGBind: number;
  foldChangeKd: number;
  classification: MutationClass;
  components: {
    hydrophobicCore: number;
    stericVolume: number;
    secondaryPropensity: number;
    electrostaticStrain: number;
  };
}

export interface AdmetRuleCheck {
  id: string;
  label: string;
  value: number;
  threshold: number;
  unit: string;
  passed: boolean;
  group: "LIPINSKI" | "VEBER";
}

export interface AdmetInput {
  compoundName?: string;
  molecularWeight: number;
  logP: number;
  hBondDonors: number;
  hBondAcceptors: number;
  tpsa: number;
  rotatableBonds?: number;
  aromaticRings?: number;
  structuralAlerts?: number;
}

export interface AdmetResult {
  compoundName: string;
  lipinskiViolations: number;
  lipinskiPass: boolean;
  zeroViolations: boolean;
  veberPass: boolean;
  qedScore: number;
  logBB: number;
  bbbPermeability: "CNS_PENETRANT" | "MODERATE_BBB" | "PERIPHERAL_RESTRICTED";
  giAbsorption: "HIGH_GI_ABSORPTION" | "MODERATE_GI_ABSORPTION" | "LOW_GI_ABSORPTION";
  bioavailabilityScore: number;
  descriptors: {
    molecularWeight: number;
    logP: number;
    hBondDonors: number;
    hBondAcceptors: number;
    tpsa: number;
    rotatableBonds: number;
    aromaticRings: number;
    structuralAlerts: number;
  };
  rules: AdmetRuleCheck[];
}

export interface MdTrajectoryParams {
  targetId?: string;
  ligandId?: string;
  temperatureK?: number;
  durationNs?: number;
  steps?: number;
  solventIonicStrengthM?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  torsionDeg?: number;
  ph?: number;
}

export interface MdTrajectoryFrame {
  timeNs: number;
  backboneRmsdA: number;
  ligandRmsdA: number;
  mmgbsaKcalMol: number;
  hbondOccupancyPct: number;
}

export interface MdTrajectoryResult {
  targetId: string;
  ligandId: string;
  ligandName: string;
  temperatureK: number;
  durationNs: number;
  solventIonicStrengthM: number;
  meltingMidpointK: number;
  unbindingThresholdA: number;
  initialDeltaGKcalMol: number;
  meanBackboneRmsdA: number;
  maxBackboneRmsdA: number;
  meanLigandRmsdA: number;
  maxLigandRmsdA: number;
  finalLigandRmsdA: number;
  meanMmgbsaKcalMol: number;
  finalMmgbsaKcalMol: number;
  meanHbondOccupancyPct: number;
  ligandUnbound: boolean;
  unbindingTimeNs: number | null;
  residenceStabilityScore: number;
  stabilityClass: MdStabilityClass;
  frames: MdTrajectoryFrame[];
}

export interface PkpdSimulateParams {
  targetId?: string;
  ligandId?: string;
  doseMg?: number;
  bioavailabilityF?: number;
  halfLifeH?: number;
  vdLiters?: number;
  dosingIntervalH?: number;
  kaPerH?: number;
  durationH?: number;
  ic50Nm?: number | null;
  toxicCmaxNm?: number;
  steps?: number;
}

export interface PkpdCurvePoint {
  timeH: number;
  concentrationNm: number;
  targetOccupancyPct: number;
  inWindow: boolean;
  aboveToxic: boolean;
}

export interface PkpdSimulateResult {
  targetId: string;
  ligandId: string;
  ligandName: string;
  molecularWeight: number;
  parameters: {
    doseMg: number;
    bioavailabilityF: number;
    halfLifeH: number;
    vdLiters: number;
    dosingIntervalH: number;
    kaPerH: number;
    durationH: number;
    ic50Nm: number;
    toxicCmaxNm: number;
  };
  dockingKdNm: number;
  kePerH: number;
  clearanceLPerH: number;
  doseTimesH: number[];
  cMaxNm: number;
  tMaxH: number;
  cTroughEndNm: number;
  auc0ToEndNmH: number;
  timeAboveIc50H: number;
  timeAboveIc50Pct: number;
  timeInWindowH: number;
  timeInWindowPct: number;
  timeAboveToxicH: number;
  meanTargetOccupancyPct: number;
  therapeuticIndexRatio: number;
  toxicBreach: boolean;
  dosingStatus: PkpdDosingStatus;
  curve: PkpdCurvePoint[];
}

export interface InverseFoldParams {
  targetId?: string;
  samplingTemperature?: number;
  optimizeSurfaceSolubility?: boolean;
  preservePocketAnchors?: boolean;
  designSeed?: number;
}

export interface AggregationPatch {
  startIndex: number;
  endIndex: number;
  startResSeq: number;
  endResSeq: number;
  length: number;
  peakHydropathy: number;
  sequenceSlice: string;
}

export interface InverseFoldResidueTelemetry {
  index: number;
  resSeq: number;
  wildTypeAa: string;
  designedAa: string;
  mutated: boolean;
  isPocketAnchor: boolean;
  secondaryStructure: SecondaryStructure;
  shannonEntropyBits: number;
  chosenProbability: number;
  wtHydropathy7: number;
  designedHydropathy7: number;
  inAggregationPatch: boolean;
}

export interface InverseFoldResult {
  targetId: string;
  pdbId: string;
  targetName: string;
  samplingTemperature: number;
  optimizeSurfaceSolubility: boolean;
  preservePocketAnchors: boolean;
  designSeed: number;
  residueCount: number;
  wildTypeSequence: string;
  designedSequence: string;
  sequenceRecoveryPct: number;
  mutationCount: number;
  meanShannonEntropyBits: number;
  perplexity: number;
  aggregationThreshold: number;
  wtGravyScore: number;
  designedGravyScore: number;
  wtIsoelectricPointPi: number;
  isoelectricPointPi: number;
  wtNetChargePh74: number;
  netChargePh74: number;
  wtMaxHydropathy7: number;
  maxHydropathy7: number;
  wtAggregationResidueCount: number;
  aggregationResidueCount: number;
  wtAggregationPatches: AggregationPatch[];
  aggregationPatches: AggregationPatch[];
  developabilityScore: number;
  solubilityRiskGrade: SolubilityRiskGrade;
  fastaText: string;
  residues: InverseFoldResidueTelemetry[];
}

export const AMINO_ACIDS: Record<string, AminoAcidProps> = {
  A: { code1: "A", code3: "ALA", name: "Alanine", hydropathy: 1.8, volume: 88.6, charge: 0.0, hbondCapable: false, helixPropensity: 0.0, betaPropensity: 0.47, aromatic: false, role: "HYDROPHOBIC", pka: null },
  R: { code1: "R", code3: "ARG", name: "Arginine", hydropathy: -4.5, volume: 173.4, charge: 1.0, hbondCapable: true, helixPropensity: 0.21, betaPropensity: 0.45, aromatic: false, role: "DONOR", pka: 12.48 },
  N: { code1: "N", code3: "ASN", name: "Asparagine", hydropathy: -3.5, volume: 114.1, charge: 0.0, hbondCapable: true, helixPropensity: 0.65, betaPropensity: 0.54, aromatic: false, role: "DUAL_HBOND", pka: null },
  D: { code1: "D", code3: "ASP", name: "Aspartate", hydropathy: -3.5, volume: 111.1, charge: -1.0, hbondCapable: true, helixPropensity: 0.69, betaPropensity: 0.94, aromatic: false, role: "ACCEPTOR", pka: 3.9 },
  C: { code1: "C", code3: "CYS", name: "Cysteine", hydropathy: 2.5, volume: 108.5, charge: 0.0, hbondCapable: true, helixPropensity: 0.68, betaPropensity: 0.25, aromatic: false, role: "DUAL_HBOND", pka: 8.3 },
  Q: { code1: "Q", code3: "GLN", name: "Glutamine", hydropathy: -3.5, volume: 143.8, charge: 0.0, hbondCapable: true, helixPropensity: 0.39, betaPropensity: 0.38, aromatic: false, role: "DUAL_HBOND", pka: null },
  E: { code1: "E", code3: "GLU", name: "Glutamate", hydropathy: -3.5, volume: 138.4, charge: -1.0, hbondCapable: true, helixPropensity: 0.4, betaPropensity: 0.72, aromatic: false, role: "ACCEPTOR", pka: 4.25 },
  G: { code1: "G", code3: "GLY", name: "Glycine", hydropathy: -0.4, volume: 60.1, charge: 0.0, hbondCapable: false, helixPropensity: 1.0, betaPropensity: 1.2, aromatic: false, role: "HYDROPHOBIC", pka: null },
  H: { code1: "H", code3: "HIS", name: "Histidine", hydropathy: -3.2, volume: 153.2, charge: 0.1, hbondCapable: true, helixPropensity: 0.61, betaPropensity: 0.56, aromatic: true, role: "DUAL_HBOND", pka: 6.04 },
  I: { code1: "I", code3: "ILE", name: "Isoleucine", hydropathy: 4.5, volume: 166.7, charge: 0.0, hbondCapable: false, helixPropensity: 0.41, betaPropensity: 0.0, aromatic: false, role: "HYDROPHOBIC", pka: null },
  L: { code1: "L", code3: "LEU", name: "Leucine", hydropathy: 3.8, volume: 166.7, charge: 0.0, hbondCapable: false, helixPropensity: 0.21, betaPropensity: 0.32, aromatic: false, role: "HYDROPHOBIC", pka: null },
  K: { code1: "K", code3: "LYS", name: "Lysine", hydropathy: -3.9, volume: 168.6, charge: 1.0, hbondCapable: true, helixPropensity: 0.26, betaPropensity: 0.58, aromatic: false, role: "DONOR", pka: 10.53 },
  M: { code1: "M", code3: "MET", name: "Methionine", hydropathy: 1.9, volume: 162.9, charge: 0.0, hbondCapable: true, helixPropensity: 0.24, betaPropensity: 0.36, aromatic: false, role: "DUAL_HBOND", pka: null },
  F: { code1: "F", code3: "PHE", name: "Phenylalanine", hydropathy: 2.8, volume: 189.9, charge: 0.0, hbondCapable: false, helixPropensity: 0.54, betaPropensity: 0.14, aromatic: true, role: "AROMATIC", pka: null },
  P: { code1: "P", code3: "PRO", name: "Proline", hydropathy: -1.6, volume: 112.7, charge: 0.0, hbondCapable: false, helixPropensity: 3.16, betaPropensity: 2.4, aromatic: false, role: "HYDROPHOBIC", pka: null },
  S: { code1: "S", code3: "SER", name: "Serine", hydropathy: -0.8, volume: 89.0, charge: 0.0, hbondCapable: true, helixPropensity: 0.5, betaPropensity: 0.3, aromatic: false, role: "DUAL_HBOND", pka: null },
  T: { code1: "T", code3: "THR", name: "Threonine", hydropathy: -0.7, volume: 116.1, charge: 0.0, hbondCapable: true, helixPropensity: 0.66, betaPropensity: 0.17, aromatic: false, role: "DUAL_HBOND", pka: null },
  W: { code1: "W", code3: "TRP", name: "Tryptophan", hydropathy: -0.9, volume: 227.8, charge: 0.0, hbondCapable: true, helixPropensity: 0.49, betaPropensity: 0.24, aromatic: true, role: "AROMATIC", pka: null },
  Y: { code1: "Y", code3: "TYR", name: "Tyrosine", hydropathy: -1.3, volume: 193.6, charge: 0.0, hbondCapable: true, helixPropensity: 0.53, betaPropensity: 0.11, aromatic: true, role: "DUAL_HBOND", pka: 10.07 },
  V: { code1: "V", code3: "VAL", name: "Valine", hydropathy: 4.2, volume: 140.0, charge: 0.0, hbondCapable: false, helixPropensity: 0.61, betaPropensity: 0.06, aromatic: false, role: "HYDROPHOBIC", pka: null },
};

export const AMINO_ACID_LIST = Object.keys(AMINO_ACIDS);

function r(val: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

type Tuple3 = [number, number, number];

function vAdd(a: Tuple3, b: Tuple3): Tuple3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vScale(a: Tuple3, s: number): Tuple3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function vCross(a: Tuple3, b: Tuple3): Tuple3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vNorm(a: Tuple3): number {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
}

function vUnit(a: Tuple3): Tuple3 {
  const n = vNorm(a);
  if (n < 1e-9) return [0, 0, 1];
  return [a[0] / n, a[1] / n, a[2] / n];
}

function vDist(a: Tuple3, b: Tuple3): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

function localFrame(axis: Tuple3): [Tuple3, Tuple3, Tuple3] {
  const w = vUnit(axis);
  const ref: Tuple3 = Math.abs(w[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
  const u = vUnit(vCross(ref, w));
  const v = vUnit(vCross(w, u));
  return [u, v, w];
}

export function normalizeAngle(deg: number): number {
  const mod = ((((deg + 180) % 360) + 360) % 360) - 180;
  if (mod === -180 && deg > 0) return 180;
  return mod;
}

function ellipseVal(
  phi: number,
  psi: number,
  cPhi: number,
  cPsi: number,
  rPhi: number,
  rPsi: number,
): number {
  return ((phi - cPhi) / rPhi) ** 2 + ((psi - cPsi) / rPsi) ** 2;
}

export function classifyRamachandran(
  phi: number,
  psi: number,
  aa = "A",
): { classification: RamachandranClass; zone: string; energyKcalMol: number } {
  const p = normalizeAngle(phi);
  const q = normalizeAngle(psi);

  const favoredBasins: [string, number, number, number, number][] = [
    ["ALPHA_R", -63.0, -43.0, 28.0, 26.0],
    ["BETA", -120.0, 130.0, 42.0, 34.0],
    ["PPII", -68.0, 142.0, 22.0, 24.0],
    ["ALPHA_L", 58.0, 42.0, 18.0, 22.0],
  ];

  let bestZone = "OUTLIER";
  let minD2 = 999.0;
  for (const [name, cPhi, cPsi, rPhi, rPsi] of favoredBasins) {
    const d2 = ellipseVal(p, q, cPhi, cPsi, rPhi, rPsi);
    if (d2 < minD2) {
      minD2 = d2;
      bestZone = name;
    }
  }

  if (minD2 <= 1.0) {
    return {
      classification: "FAVORED",
      zone: bestZone,
      energyKcalMol: r(-1.8 + 1.2 * minD2, 3),
    };
  }

  let allowed = minD2 <= 1.58 ** 2;
  if (p >= -108.0 && p <= -42.0 && q >= -16.0 && q <= 42.0) {
    allowed = true;
    bestZone = "BRIDGE";
  }
  if (aa === "G") {
    if (
      ellipseVal(p, q, 85.0, -145.0, 42.0, 38.0) <= 1.0 ||
      ellipseVal(p, q, 65.0, 38.0, 36.0, 38.0) <= 1.0
    ) {
      allowed = true;
      bestZone = "GLY_SYMMETRIC";
    }
  }

  if (allowed) {
    return {
      classification: "ALLOWED",
      zone: bestZone,
      energyKcalMol: r(0.2 + 0.65 * Math.min(minD2, 3.0), 3),
    };
  }

  return {
    classification: "OUTLIER",
    zone: "FORBIDDEN",
    energyKcalMol: r(Math.min(6.5, 2.2 + 0.55 * minD2), 3),
  };
}

export const TARGETS_SPEC: Record<string, TargetSpec> = {
  "egfr-kinase": {
    id: "egfr-kinase",
    name: "EGFR Kinase Domain",
    pdbId: "4ZAU",
    uniprotId: "P00533",
    therapeuticArea: "Oncology (NSCLC Tyrosine Kinase)",
    defaultLigandId: "osimertinib",
    description:
      "Epidermal growth factor receptor catalytic kinase domain surrounding the ATP-competitive hinge (Met793), gatekeeper (Thr790), covalent rim (Cys795), and activation loop (Leu858).",
    segments: [
      {
        name: "Beta-1 N-Lobe",
        ss: "SHEET",
        sequence: "IPVAIK",
        startResSeq: 740,
        origin: [-9.0, 9.2, -7.6],
        axis: [0.88, -0.14, 0.45],
        plddtBase: 91.5,
      },
      {
        name: "P-Loop",
        ss: "LOOP",
        sequence: "ELREA",
        startResSeq: 746,
        plddtBase: 63.0,
        loopApex: [2.5, 10.6, -2.2],
      },
      {
        name: "Alpha-C Helix",
        ss: "HELIX",
        sequence: "ATSPKANKEIL",
        startResSeq: 755,
        origin: [8.8, 7.6, -3.5],
        axis: [0.1, -0.95, 0.3],
        plddtBase: 95.2,
      },
      {
        name: "Hinge & Gatekeeper",
        ss: "LOOP",
        sequence: "TQLMPC",
        startResSeq: 790,
        plddtBase: 74.5,
        loopApex: [6.4, -8.8, 5.4],
      },
      {
        name: "Catalytic Beta-2",
        ss: "SHEET",
        sequence: "VHRDLA",
        startResSeq: 835,
        origin: [-1.8, -8.8, 4.8],
        axis: [-0.86, 0.24, -0.45],
        plddtBase: 88.8,
      },
      {
        name: "Activation Loop (DFG)",
        ss: "LOOP",
        sequence: "DFGLAKL",
        startResSeq: 855,
        plddtBase: 54.0,
        loopApex: [-11.2, 1.2, 3.2],
      },
      {
        name: "C-Lobe Alpha-E Helix",
        ss: "HELIX",
        sequence: "GAEEKEY",
        startResSeq: 862,
        origin: [-8.4, 3.0, -6.8],
        axis: [0.58, -0.28, -0.76],
        plddtBase: 93.4,
      },
    ],
    pocketAnchors: [
      { resSeq: 790, label: "Thr790 Gatekeeper", tip: [3.6, 3.48, 0.22], role: "DUAL_HBOND", burial: 0.92 },
      { resSeq: 793, label: "Met793 Hinge", tip: [-3.64, 3.3, 0.04], role: "DUAL_HBOND", burial: 0.88 },
      { resSeq: 795, label: "Cys795 Covalent Rim", tip: [4.04, -4.26, 0.28], role: "DUAL_HBOND", burial: 0.76 },
      { resSeq: 745, label: "Lys745 Catalytic", tip: [0.0, 5.65, -0.18], role: "DONOR", burial: 0.86 },
      { resSeq: 855, label: "Asp855 DFG Motif", tip: [-3.78, -3.54, -0.2], role: "ACCEPTOR", burial: 0.9 },
      { resSeq: 758, label: "Pro758 Hydrophobic Back", tip: [0.2, 0.18, -5.28], role: "HYDROPHOBIC", burial: 0.94 },
      { resSeq: 858, label: "Leu858 Activation Core", tip: [0.05, -6.35, 0.06], role: "HYDROPHOBIC", burial: 0.91 },
      { resSeq: 742, label: "Val742 Roof Clamp", tip: [0.26, 0.16, 5.26], role: "HYDROPHOBIC", burial: 0.85 },
    ],
    clinicalMutations: [
      { code: "T790M", resSeq: 790, mutantAa: "M", note: "Classic 1st-gen TKI gatekeeper resistance mutation" },
      { code: "L858R", resSeq: 858, mutantAa: "R", note: "Activating exon 21 NSCLC driver mutation" },
      { code: "C795S", resSeq: 795, mutantAa: "S", note: "Abolishes covalent Michael acceptor anchor (C797S analog)" },
      { code: "K745A", resSeq: 745, mutantAa: "A", note: "Catalytic Lys-Glu salt bridge loss-of-function" },
    ],
  },
  "sars-mpro": {
    id: "sars-mpro",
    name: "SARS-CoV-2 Mpro Protease",
    pdbId: "7RFW",
    uniprotId: "P0DTD1",
    therapeuticArea: "Antiviral (3CLpro Main Protease)",
    defaultLigandId: "nirmatrelvir",
    description:
      "Coronavirus 3C-like cysteine protease active site featuring the His41-Cys145 catalytic dyad, S1 specificity pocket (Glu166, His163), and oxyanion hole.",
    segments: [
      {
        name: "Domain I Beta-1",
        ss: "SHEET",
        sequence: "PRHVICT",
        startResSeq: 39,
        origin: [-9.2, 9.4, -7.8],
        axis: [0.88, -0.14, 0.45],
        plddtBase: 90.2,
      },
      {
        name: "Catalytic His41 Loop",
        ss: "LOOP",
        sequence: "SEDMLN",
        startResSeq: 46,
        plddtBase: 66.5,
        loopApex: [2.8, 10.2, -1.8],
      },
      {
        name: "Alpha-1 Core Helix",
        ss: "HELIX",
        sequence: "PNYEDLLIRK",
        startResSeq: 52,
        origin: [8.8, 7.2, -3.2],
        axis: [0.08, -0.95, 0.3],
        plddtBase: 94.8,
      },
      {
        name: "Substrate Beta-2",
        ss: "SHEET",
        sequence: "NGSCGSV",
        startResSeq: 142,
        origin: [6.4, -8.2, 3.6],
        axis: [-0.9, 0.14, 0.41],
        plddtBase: 87.6,
      },
      {
        name: "S1 Specificity Loop",
        ss: "LOOP",
        sequence: "YMHHMEL",
        startResSeq: 161,
        plddtBase: 58.5,
        loopApex: [-10.6, -2.6, 5.2],
      },
      {
        name: "Domain II Alpha-2 Helix",
        ss: "HELIX",
        sequence: "PTGVHAGTD",
        startResSeq: 168,
        origin: [-8.4, 2.2, -6.2],
        axis: [0.62, 0.28, -0.73],
        plddtBase: 92.6,
      },
    ],
    pocketAnchors: [
      { resSeq: 41, label: "His41 Catalytic Base", tip: [-3.64, 3.3, 0.06], role: "DUAL_HBOND", burial: 0.9 },
      { resSeq: 145, label: "Cys145 Nucleophile", tip: [4.06, -4.24, 0.26], role: "DUAL_HBOND", burial: 0.94 },
      { resSeq: 166, label: "Glu166 S1 Subpocket", tip: [-3.76, -3.56, -0.2], role: "ACCEPTOR", burial: 0.87 },
      { resSeq: 163, label: "His163 S1 Lactam Donor", tip: [3.62, 3.46, 0.24], role: "DUAL_HBOND", burial: 0.91 },
      { resSeq: 144, label: "Ser144 Oxyanion Hole", tip: [-0.02, 5.65, -0.2], role: "DUAL_HBOND", burial: 0.84 },
      { resSeq: 49, label: "Met49 S2 Hydrophobic", tip: [0.2, 0.16, -5.28], role: "HYDROPHOBIC", burial: 0.88 },
      { resSeq: 165, label: "Met165 S4 Wall", tip: [0.05, -6.34, 0.08], role: "HYDROPHOBIC", burial: 0.89 },
      { resSeq: 54, label: "Tyr54 Lid", tip: [0.3, 0.18, 5.24], role: "AROMATIC", burial: 0.82 },
    ],
    clinicalMutations: [
      { code: "E166V", resSeq: 166, mutantAa: "V", note: "Primary clinical Paxlovid/nirmatrelvir resistance mutation" },
      { code: "H41A", resSeq: 41, mutantAa: "A", note: "Inactivates catalytic dyad proton shuttle" },
      { code: "C145S", resSeq: 145, mutantAa: "S", note: "Disrupts covalent thioimidate warhead adduct" },
      { code: "S144A", resSeq: 144, mutantAa: "A", note: "Destabilizes oxyanion transition-state hole" },
    ],
  },
  "glp1r-agonist": {
    id: "glp1r-agonist",
    name: "GLP-1R Peptide Agonist Complex",
    pdbId: "6X18",
    uniprotId: "P43220",
    therapeuticArea: "Metabolic / Endocrine (Class B GPCR)",
    defaultLigandId: "orforglipron",
    description:
      "Glucagon-like peptide-1 receptor transmembrane orthosteric cavity (TM1/TM2/TM7 helices) coupled to small-molecule and incretin agonist recognition.",
    segments: [
      {
        name: "TM1 Orthosteric Helix",
        ss: "HELIX",
        sequence: "WLYTVGYYLSLTT",
        startResSeq: 145,
        origin: [-8.8, 9.2, -3.2],
        axis: [0.14, -0.95, 0.28],
        plddtBase: 94.1,
      },
      {
        name: "ECL1 Extracellular Loop",
        ss: "LOOP",
        sequence: "GSRWPE",
        startResSeq: 185,
        plddtBase: 51.5,
        loopApex: [0.6, -9.8, 6.4],
      },
      {
        name: "TM2 Polar Network Helix",
        ss: "HELIX",
        sequence: "KLKCRNLFFLNY",
        startResSeq: 191,
        origin: [8.8, -8.4, 2.4],
        axis: [-0.08, 0.94, -0.33],
        plddtBase: 95.6,
      },
      {
        name: "Orthosteric Hinge Loop",
        ss: "LOOP",
        sequence: "YQGEV",
        startResSeq: 360,
        plddtBase: 62.0,
        loopApex: [2.8, 10.4, -6.2],
      },
      {
        name: "TM7 Activation Helix",
        ss: "HELIX",
        sequence: "EFLLFCLN",
        startResSeq: 365,
        origin: [-3.6, 7.6, -7.8],
        axis: [-0.34, -0.88, 0.33],
        plddtBase: 93.2,
      },
    ],
    pocketAnchors: [
      { resSeq: 191, label: "Lys191 Orthosteric Anchor", tip: [3.62, 3.48, 0.22], role: "DONOR", burial: 0.89 },
      { resSeq: 195, label: "Arg195 Polar Network", tip: [-3.64, 3.3, 0.06], role: "DONOR", burial: 0.92 },
      { resSeq: 365, label: "Glu365 TM7 Clamp", tip: [-3.78, -3.54, -0.2], role: "ACCEPTOR", burial: 0.91 },
      { resSeq: 152, label: "Tyr152 TM1 H-Bond", tip: [4.06, -4.24, 0.28], role: "DUAL_HBOND", burial: 0.86 },
      { resSeq: 196, label: "Asn196 Activation Switch", tip: [-0.04, 5.65, -0.2], role: "DUAL_HBOND", burial: 0.87 },
      { resSeq: 145, label: "Trp145 Aromatic Lid", tip: [0.2, 0.18, -5.32], role: "AROMATIC", burial: 0.93 },
      { resSeq: 368, label: "Leu368 Hydrophobic Floor", tip: [0.04, -6.38, 0.06], role: "HYDROPHOBIC", burial: 0.9 },
      { resSeq: 199, label: "Phe199 Aromatic Pocket", tip: [0.28, 0.16, 5.3], role: "AROMATIC", burial: 0.88 },
    ],
    clinicalMutations: [
      { code: "R195A", resSeq: 195, mutantAa: "A", note: "Abolishes key GLP-1R orthosteric salt bridge" },
      { code: "Y152F", resSeq: 152, mutantAa: "F", note: "Removes TM1 phenolic H-bond donor" },
      { code: "W145A", resSeq: 145, mutantAa: "A", note: "Collapses small-molecule agonist aromatic lid" },
      { code: "E365D", resSeq: 365, mutantAa: "D", note: "Shortens TM7 polar carboxylate tether" },
    ],
  },
  "kras-g12c": {
    id: "kras-g12c",
    name: "KRAS G12C Oncoprotein",
    pdbId: "6OIM",
    uniprotId: "P01116",
    therapeuticArea: "Oncology (Switch-II Allosteric GTPase)",
    defaultLigandId: "sotorasib",
    description:
      "Oncogenic KRAS G12C GDP-bound GTPase displaying the induced Switch-II allosteric pocket flanked by Cys12, His95, Tyr96, and Gln61.",
    segments: [
      {
        name: "Core Beta-1 Strand",
        ss: "SHEET",
        sequence: "LVVVGA",
        startResSeq: 6,
        origin: [-9.2, 9.2, -7.6],
        axis: [0.88, -0.14, 0.45],
        plddtBase: 92.4,
      },
      {
        name: "P-Loop (G12C)",
        ss: "LOOP",
        sequence: "CGVGK",
        startResSeq: 12,
        plddtBase: 72.0,
        loopApex: [2.6, 10.2, -2.0],
      },
      {
        name: "Alpha-1 Helix",
        ss: "HELIX",
        sequence: "SALTIQLIQ",
        startResSeq: 17,
        origin: [8.6, 7.4, -3.4],
        axis: [0.1, -0.95, 0.3],
        plddtBase: 95.0,
      },
      {
        name: "Switch-I Loop",
        ss: "LOOP",
        sequence: "DEYDP",
        startResSeq: 30,
        plddtBase: 47.5,
        loopApex: [6.2, -8.8, 5.0],
      },
      {
        name: "Core Beta-2 Strand",
        ss: "SHEET",
        sequence: "ILDTAG",
        startResSeq: 55,
        origin: [-2.0, -8.8, 4.4],
        axis: [-0.88, 0.24, -0.41],
        plddtBase: 89.4,
      },
      {
        name: "Switch-II Loop (Q61)",
        ss: "LOOP",
        sequence: "QEEYS",
        startResSeq: 61,
        plddtBase: 53.0,
        loopApex: [-10.8, 1.0, 3.6],
      },
      {
        name: "Alpha-2 Switch-II Helix",
        ss: "HELIX",
        sequence: "AMRDQYMHYR",
        startResSeq: 88,
        origin: [-8.4, 3.2, -6.4],
        axis: [0.54, -0.32, -0.78],
        plddtBase: 93.8,
      },
    ],
    pocketAnchors: [
      { resSeq: 12, label: "Cys12 Covalent Warhead", tip: [4.04, -4.24, 0.28], role: "DUAL_HBOND", burial: 0.9 },
      { resSeq: 95, label: "His95 Switch-II Groove", tip: [-3.64, 3.32, 0.04], role: "DUAL_HBOND", burial: 0.88 },
      { resSeq: 96, label: "Tyr96 H-Bond Anchor", tip: [3.6, 3.48, 0.24], role: "DUAL_HBOND", burial: 0.92 },
      { resSeq: 16, label: "Lys16 P-Loop Donor", tip: [-0.04, 5.66, -0.22], role: "DONOR", burial: 0.87 },
      { resSeq: 62, label: "Glu62 Switch-II Clamp", tip: [-3.76, -3.54, -0.2], role: "ACCEPTOR", burial: 0.86 },
      { resSeq: 61, label: "Gln61 Catalytic Pocket", tip: [0.06, -6.36, 0.08], role: "HYDROPHOBIC", burial: 0.85 },
      { resSeq: 94, label: "Met94 Cryptic Floor", tip: [0.2, 0.22, -5.26], role: "HYDROPHOBIC", burial: 0.93 },
      { resSeq: 9, label: "Val9 Beta-1 Roof", tip: [0.28, 0.18, 5.26], role: "HYDROPHOBIC", burial: 0.91 },
    ],
    clinicalMutations: [
      { code: "C12G", resSeq: 12, mutantAa: "G", note: "Wild-type reversion eliminating covalent Cys12 handle" },
      { code: "C12D", resSeq: 12, mutantAa: "D", note: "Converts G12C into non-covalent G12D resistance variant" },
      { code: "Y96D", resSeq: 96, mutantAa: "D", note: "Clinical sotorasib/adagrasib Switch-II resistance mutation" },
      { code: "Q61H", resSeq: 61, mutantAa: "H", note: "Impairs intrinsic GTP hydrolysis in Switch-II" },
    ],
  },
};

export const LIGANDS_SPEC: Record<string, LigandSpec> = {
  osimertinib: {
    id: "osimertinib",
    name: "Osimertinib (AZD9291)",
    chemblId: "CHEMBL3353410",
    preferredTargetId: "egfr-kinase",
    formula: "C28H33N7O2",
    mechanism: "3rd-gen irreversible EGFR T790M/L858R kinase inhibitor",
    molecularWeight: 499.61,
    logP: 3.74,
    hBondDonors: 2,
    hBondAcceptors: 7,
    tpsa: 87.55,
    rotatableBonds: 10,
    aromaticRings: 4,
    structuralAlerts: 0,
    atoms: [
      { id: "L1", element: "C", x: 0.0, y: 0.0, z: 0.0, role: "AROMATIC" },
      { id: "L2", element: "C", x: 1.22, y: 0.68, z: 0.12, role: "AROMATIC" },
      { id: "L3", element: "N", x: 1.25, y: 1.96, z: 0.22, role: "ACCEPTOR" },
      { id: "L4", element: "C", x: -0.02, y: 2.1, z: 0.05, role: "AROMATIC" },
      { id: "L5", element: "N", x: -1.24, y: 1.86, z: 0.04, role: "DONOR" },
      { id: "L6", element: "C", x: -1.22, y: 0.56, z: -0.08, role: "AROMATIC" },
      { id: "L7", element: "O", x: 0.0, y: 2.85, z: -0.18, role: "ACCEPTOR" },
      { id: "L8", element: "N", x: 1.48, y: -0.58, z: 0.2, role: "HYDROPHOBIC" },
      { id: "L9", element: "C", x: 2.12, y: -1.62, z: 0.25, role: "AROMATIC" },
      { id: "L10", element: "O", x: 1.74, y: -2.66, z: 0.28, role: "ACCEPTOR" },
      { id: "L11", element: "C", x: -1.3, y: -0.82, z: -0.15, role: "AROMATIC" },
      { id: "L12", element: "N", x: -1.46, y: -1.96, z: -0.2, role: "DONOR" },
      { id: "L13", element: "C", x: 0.12, y: -1.36, z: -0.12, role: "HYDROPHOBIC" },
      { id: "L14", element: "C", x: 0.2, y: 0.18, z: -1.48, role: "HYDROPHOBIC" },
      { id: "L15", element: "C", x: 0.26, y: 0.16, z: 1.46, role: "HYDROPHOBIC" },
      { id: "L16", element: "C", x: 0.05, y: -2.6, z: 0.06, role: "HYDROPHOBIC" },
    ],
    bonds: [
      [0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
      [3, 6, 1], [1, 7, 1], [7, 8, 1], [8, 9, 2], [5, 10, 1], [10, 11, 1],
      [0, 12, 1], [12, 15, 1], [0, 13, 1], [0, 14, 1],
    ],
  },
  nirmatrelvir: {
    id: "nirmatrelvir",
    name: "Nirmatrelvir (PF-07321332)",
    chemblId: "CHEMBL4802135",
    preferredTargetId: "sars-mpro",
    formula: "C23H32F3N5O4",
    mechanism: "Peptidomimetic nitrile covalent SARS-CoV-2 Mpro inhibitor",
    molecularWeight: 499.53,
    logP: 1.82,
    hBondDonors: 3,
    hBondAcceptors: 6,
    tpsa: 131.4,
    rotatableBonds: 7,
    aromaticRings: 0,
    structuralAlerts: 0,
    atoms: [
      { id: "N1", element: "C", x: 0.0, y: 0.0, z: 0.0, role: "HYDROPHOBIC" },
      { id: "N2", element: "C", x: 1.25, y: 0.65, z: 0.15, role: "HYDROPHOBIC" },
      { id: "N3", element: "O", x: 1.28, y: 1.94, z: 0.24, role: "ACCEPTOR" },
      { id: "N4", element: "C", x: -0.04, y: 2.08, z: 0.06, role: "HYDROPHOBIC" },
      { id: "N5", element: "N", x: -1.26, y: 1.84, z: 0.06, role: "DONOR" },
      { id: "N6", element: "C", x: -1.2, y: 0.5, z: -0.04, role: "HYDROPHOBIC" },
      { id: "N7", element: "N", x: -0.02, y: 2.85, z: -0.2, role: "DONOR" },
      { id: "N8", element: "C", x: 1.46, y: -0.62, z: 0.18, role: "HYDROPHOBIC" },
      { id: "N9", element: "C", x: 2.02, y: -1.72, z: 0.22, role: "HYDROPHOBIC" },
      { id: "N10", element: "N", x: 1.78, y: -2.68, z: 0.26, role: "ACCEPTOR" },
      { id: "N11", element: "C", x: -1.28, y: -0.86, z: -0.14, role: "HYDROPHOBIC" },
      { id: "N12", element: "N", x: -1.44, y: -1.98, z: -0.2, role: "DONOR" },
      { id: "N13", element: "F", x: 0.2, y: 0.16, z: -1.48, role: "HYDROPHOBIC" },
      { id: "N14", element: "F", x: 0.3, y: 0.18, z: 1.44, role: "HYDROPHOBIC" },
      { id: "N15", element: "C", x: 0.08, y: -1.42, z: 0.02, role: "HYDROPHOBIC" },
      { id: "N16", element: "F", x: 0.05, y: -2.56, z: 0.08, role: "HYDROPHOBIC" },
    ],
    bonds: [
      [0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1],
      [3, 6, 1], [1, 7, 1], [7, 8, 1], [8, 9, 3], [5, 10, 1], [10, 11, 1],
      [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
    ],
  },
  sotorasib: {
    id: "sotorasib",
    name: "Sotorasib (AMG-510)",
    chemblId: "CHEMBL4594350",
    preferredTargetId: "kras-g12c",
    formula: "C30H30F2N6O3",
    mechanism: "Covalent KRAS G12C Switch-II allosteric pocket inhibitor",
    molecularWeight: 560.59,
    logP: 4.12,
    hBondDonors: 1,
    hBondAcceptors: 7,
    tpsa: 102.31,
    rotatableBonds: 5,
    aromaticRings: 4,
    structuralAlerts: 0,
    atoms: [
      { id: "S1", element: "C", x: 0.0, y: 0.0, z: 0.0, role: "AROMATIC" },
      { id: "S2", element: "C", x: 1.24, y: 0.7, z: 0.14, role: "AROMATIC" },
      { id: "S3", element: "O", x: 1.26, y: 1.98, z: 0.24, role: "ACCEPTOR" },
      { id: "S4", element: "C", x: -0.02, y: 2.12, z: 0.04, role: "AROMATIC" },
      { id: "S5", element: "N", x: -1.24, y: 1.88, z: 0.04, role: "ACCEPTOR" },
      { id: "S6", element: "C", x: -1.22, y: 0.56, z: -0.08, role: "AROMATIC" },
      { id: "S7", element: "O", x: -0.04, y: 2.86, z: -0.22, role: "ACCEPTOR" },
      { id: "S8", element: "C", x: 1.48, y: -0.6, z: 0.22, role: "AROMATIC" },
      { id: "S9", element: "C", x: 2.08, y: -1.66, z: 0.26, role: "HYDROPHOBIC" },
      { id: "S10", element: "O", x: 1.74, y: -2.66, z: 0.28, role: "ACCEPTOR" },
      { id: "S11", element: "C", x: -1.26, y: -0.84, z: -0.14, role: "AROMATIC" },
      { id: "S12", element: "N", x: -1.46, y: -1.96, z: -0.2, role: "DONOR" },
      { id: "S13", element: "F", x: 0.2, y: 0.22, z: -1.46, role: "HYDROPHOBIC" },
      { id: "S14", element: "F", x: 0.28, y: 0.18, z: 1.46, role: "HYDROPHOBIC" },
      { id: "S15", element: "C", x: 0.12, y: -1.38, z: -0.04, role: "AROMATIC" },
      { id: "S16", element: "C", x: 0.06, y: -2.62, z: 0.08, role: "HYDROPHOBIC" },
    ],
    bonds: [
      [0, 1, 2], [1, 2, 1], [1, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
      [3, 6, 2], [1, 7, 1], [7, 8, 1], [8, 9, 2], [5, 10, 1], [10, 11, 1],
      [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
    ],
  },
  orforglipron: {
    id: "orforglipron",
    name: "Orforglipron (LY3502970)",
    chemblId: "CHEMBL4650284",
    preferredTargetId: "glp1r-agonist",
    formula: "C48H48F2N10O5",
    mechanism: "Non-peptide oral bRo5 GLP-1R orthosteric small-molecule agonist",
    molecularWeight: 882.97,
    logP: 5.48,
    hBondDonors: 2,
    hBondAcceptors: 11,
    tpsa: 149.2,
    rotatableBonds: 11,
    aromaticRings: 5,
    structuralAlerts: 0,
    atoms: [
      { id: "O1", element: "C", x: 0.0, y: 0.0, z: 0.0, role: "AROMATIC" },
      { id: "O2", element: "C", x: 1.24, y: 0.68, z: 0.12, role: "AROMATIC" },
      { id: "O3", element: "O", x: 1.28, y: 1.98, z: 0.22, role: "ACCEPTOR" },
      { id: "O4", element: "C", x: -0.02, y: 2.12, z: 0.04, role: "AROMATIC" },
      { id: "O5", element: "O", x: -1.24, y: 1.86, z: 0.06, role: "ACCEPTOR" },
      { id: "O6", element: "C", x: -1.22, y: 0.56, z: -0.06, role: "AROMATIC" },
      { id: "O7", element: "O", x: -0.04, y: 2.86, z: -0.2, role: "ACCEPTOR" },
      { id: "O8", element: "C", x: 1.48, y: -0.58, z: 0.18, role: "AROMATIC" },
      { id: "O9", element: "C", x: 2.12, y: -1.62, z: 0.24, role: "AROMATIC" },
      { id: "O10", element: "N", x: 1.76, y: -2.68, z: 0.28, role: "ACCEPTOR" },
      { id: "O11", element: "C", x: -1.28, y: -0.82, z: -0.14, role: "AROMATIC" },
      { id: "O12", element: "N", x: -1.46, y: -1.96, z: -0.2, role: "DONOR" },
      { id: "O13", element: "C", x: 0.2, y: 0.18, z: -1.52, role: "AROMATIC" },
      { id: "O14", element: "C", x: 0.28, y: 0.16, z: 1.5, role: "AROMATIC" },
      { id: "O15", element: "F", x: 0.12, y: -1.38, z: -0.04, role: "HYDROPHOBIC" },
      { id: "O16", element: "C", x: 0.04, y: -2.64, z: 0.06, role: "HYDROPHOBIC" },
    ],
    bonds: [
      [0, 1, 2], [1, 2, 1], [1, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
      [3, 6, 2], [1, 7, 1], [7, 8, 2], [8, 9, 1], [5, 10, 1], [10, 11, 1],
      [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
    ],
  },
  gefitinib: {
    id: "gefitinib",
    name: "Gefitinib (ZD1839)",
    chemblId: "CHEMBL939",
    preferredTargetId: "egfr-kinase",
    formula: "C22H24ClFN4O3",
    mechanism: "1st-gen reversible ATP-competitive EGFR kinase inhibitor (Ro5 clean reference)",
    molecularWeight: 446.9,
    logP: 4.15,
    hBondDonors: 1,
    hBondAcceptors: 7,
    tpsa: 68.74,
    rotatableBonds: 8,
    aromaticRings: 3,
    structuralAlerts: 0,
    atoms: [
      { id: "G1", element: "C", x: 0.0, y: 0.0, z: 0.0, role: "AROMATIC" },
      { id: "G2", element: "C", x: 1.2, y: 0.66, z: 0.1, role: "AROMATIC" },
      { id: "G3", element: "N", x: 1.24, y: 1.96, z: 0.2, role: "ACCEPTOR" },
      { id: "G4", element: "C", x: -0.02, y: 2.08, z: 0.06, role: "AROMATIC" },
      { id: "G5", element: "N", x: -1.24, y: 1.84, z: 0.04, role: "DONOR" },
      { id: "G6", element: "C", x: -1.2, y: 0.54, z: -0.08, role: "AROMATIC" },
      { id: "G7", element: "O", x: 0.0, y: 2.86, z: -0.18, role: "ACCEPTOR" },
      { id: "G8", element: "C", x: 1.44, y: -0.6, z: 0.18, role: "AROMATIC" },
      { id: "G9", element: "Cl", x: 2.02, y: -1.68, z: 0.24, role: "HYDROPHOBIC" },
      { id: "G10", element: "C", x: -1.28, y: -0.84, z: -0.14, role: "AROMATIC" },
      { id: "G11", element: "F", x: -1.52, y: -1.94, z: -0.22, role: "HYDROPHOBIC" },
      { id: "G12", element: "C", x: 0.18, y: 0.2, z: -1.46, role: "HYDROPHOBIC" },
      { id: "G13", element: "C", x: 0.26, y: 0.16, z: 1.44, role: "HYDROPHOBIC" },
      { id: "G14", element: "C", x: 0.08, y: -2.52, z: 0.06, role: "HYDROPHOBIC" },
    ],
    bonds: [
      [0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
      [3, 6, 1], [1, 7, 1], [7, 8, 1], [5, 9, 1], [9, 10, 1],
      [0, 11, 1], [0, 12, 1], [0, 13, 1],
    ],
  },
};

export function listTargets(): TargetSpec[] {
  return Object.values(TARGETS_SPEC);
}

export function listLigands(): LigandSpec[] {
  return Object.values(LIGANDS_SPEC);
}

export function plddtToHexColor(plddt: number): string {
  if (plddt >= 90) return "#1D4ED8"; // AlphaFold Very High Cobalt
  if (plddt >= 70) return "#0EA5E9"; // Confident Cyan
  if (plddt >= 50) return "#F59E0B"; // Low Amber
  return "#EA580C"; // Disordered Orange-Red
}

export function generateProteinStructure(targetId: string): ProteinStructure {
  const spec = TARGETS_SPEC[targetId];
  if (!spec) {
    throw new Error(`Unknown target_id: ${targetId}`);
  }

  const anchorByRes = new Map<number, PocketAnchorSpec>();
  for (const anchor of spec.pocketAnchors) {
    anchorByRes.set(anchor.resSeq, anchor);
  }

  const structuredCoords = new Map<number, Tuple3[]>();
  spec.segments.forEach((seg, segIdx) => {
    const n = seg.sequence.length;
    if (seg.ss === "HELIX" && seg.origin && seg.axis) {
      const [u, v, w] = localFrame(seg.axis);
      const pts: Tuple3[] = [];
      for (let k = 0; k < n; k++) {
        const angle = (k * 100.0 * Math.PI) / 180.0;
        const rad = 2.3;
        const rise = k * 1.5;
        const p = vAdd(
          vAdd(seg.origin, vScale(w, rise)),
          vAdd(vScale(u, rad * Math.cos(angle)), vScale(v, rad * Math.sin(angle))),
        );
        pts.push(p);
      }
      structuredCoords.set(segIdx, pts);
    } else if (seg.ss === "SHEET" && seg.origin && seg.axis) {
      const [u, v, w] = localFrame(seg.axis);
      const pts: Tuple3[] = [];
      for (let k = 0; k < n; k++) {
        const pleat = k % 2 === 0 ? 0.9 : -0.9;
        const twist = 0.22 * Math.sin(k * 0.65);
        const p = vAdd(
          vAdd(seg.origin, vScale(w, k * 3.3)),
          vAdd(vScale(v, pleat), vScale(u, twist)),
        );
        pts.push(p);
      }
      structuredCoords.set(segIdx, pts);
    }
  });

  const residues: ResidueNode[] = [];
  let globalIdx = 0;

  spec.segments.forEach((seg, segIdx) => {
    const n = seg.sequence.length;
    let coords: Tuple3[];
    if (seg.ss === "HELIX" || seg.ss === "SHEET") {
      coords = structuredCoords.get(segIdx) ?? [];
    } else {
      const prevArr = structuredCoords.get(segIdx - 1);
      const nextArr = structuredCoords.get(segIdx + 1);
      const prevPt: Tuple3 = prevArr ? prevArr[prevArr.length - 1] : [-7, 7, 0];
      const nextPt: Tuple3 = nextArr ? nextArr[0] : [7, -7, 0];
      const apex: Tuple3 = seg.loopApex ?? [0, 8, 0];
      coords = [];
      for (let k = 0; k < n; k++) {
        const t = (k + 1) / (n + 1);
        const oneM = 1 - t;
        coords.push([
          oneM * oneM * prevPt[0] + 2 * oneM * t * apex[0] + t * t * nextPt[0],
          oneM * oneM * prevPt[1] + 2 * oneM * t * apex[1] + t * t * nextPt[1],
          oneM * oneM * prevPt[2] + 2 * oneM * t * apex[2] + t * t * nextPt[2],
        ]);
      }
    }

    for (let k = 0; k < n; k++) {
      const aa = seg.sequence[k];
      const resSeq = seg.startResSeq + k;
      const props = AMINO_ACIDS[aa];
      const ca = coords[k];

      let phi: number;
      let psi: number;
      let plddt: number;

      if (seg.ss === "HELIX") {
        phi = -57.0 + 4.5 * Math.sin((globalIdx + 1) * 1.3);
        psi = -47.0 + 4.2 * Math.cos((globalIdx + 1) * 1.1);
        plddt = Math.min(
          98.5,
          Math.max(
            76.0,
            seg.plddtBase -
              (1.4 * Math.abs(k - (n - 1) / 2.0)) / Math.max(1.0, n / 2.0) +
              1.2 * Math.sin(globalIdx * 0.9),
          ),
        );
      } else if (seg.ss === "SHEET") {
        phi = -139.0 + 7.0 * Math.sin((globalIdx + 2) * 1.15);
        psi = 135.0 + 6.5 * Math.cos((globalIdx + 1) * 0.95);
        plddt = Math.min(
          96.0,
          Math.max(
            72.0,
            seg.plddtBase -
              (2.0 * Math.abs(k - (n - 1) / 2.0)) / Math.max(1.0, n / 2.0) +
              1.4 * Math.cos(globalIdx * 0.8),
          ),
        );
      } else {
        const midDist = Math.abs(k - (n - 1) / 2.0) / Math.max(1.0, n / 2.0);
        if (k === Math.floor(n / 2) && segIdx >= 3) {
          phi = 112.0 + 8.0 * Math.sin(globalIdx);
          psi = -62.0 + 6.0 * Math.cos(globalIdx);
          plddt = Math.max(38.0, seg.plddtBase - 11.0 + 2.0 * Math.sin(globalIdx));
        } else if (k % 3 === 0) {
          phi = 60.0 + 11.0 * Math.sin(globalIdx * 1.7);
          psi = 40.0 + 12.0 * Math.cos(globalIdx * 1.3);
          plddt = Math.max(44.0, seg.plddtBase - 5.0 * (1.0 - midDist) + 3.0 * Math.sin(globalIdx));
        } else if (k % 3 === 1) {
          phi = -72.0 + 9.0 * Math.sin(globalIdx * 1.4);
          psi = 144.0 + 10.0 * Math.cos(globalIdx * 1.2);
          plddt = Math.max(48.0, seg.plddtBase + 4.5 * midDist + 2.5 * Math.cos(globalIdx));
        } else {
          phi = -82.0 + 12.0 * Math.sin(globalIdx * 1.1);
          psi = 14.0 + 14.0 * Math.cos(globalIdx * 1.5);
          plddt = Math.max(46.0, seg.plddtBase + 2.0 * midDist);
        }
      }

      phi = r(normalizeAngle(phi), 2);
      psi = r(normalizeAngle(psi), 2);
      plddt = r(Math.min(99.0, Math.max(32.0, plddt)), 2);

      const rama = classifyRamachandran(phi, psi, aa);
      const anchor = anchorByRes.get(resSeq);
      let scPos: Tuple3;
      let isPocket: boolean;
      let pocketLabel: string | null;
      let role: InteractionRole;
      let burial: number;

      if (anchor) {
        scPos = anchor.tip;
        isPocket = true;
        pocketLabel = anchor.label;
        role = anchor.role;
        burial = anchor.burial;
      } else {
        const outward = vUnit(ca);
        const scLen = 1.45 + (props.volume / 227.8) * 1.35;
        scPos = vAdd(ca, vScale(outward, scLen));
        isPocket = false;
        pocketLabel = null;
        role = props.role;
        burial = r((seg.ss === "HELIX" || seg.ss === "SHEET") && props.hydropathy > 0 ? 0.75 : 0.38, 2);
      }

      residues.push({
        index: globalIdx,
        resSeq,
        aa,
        code3: props.code3,
        name: props.name,
        segmentName: seg.name,
        secondaryStructure: seg.ss,
        x: r(ca[0], 3),
        y: r(ca[1], 3),
        z: r(ca[2], 3),
        sidechainX: r(scPos[0], 3),
        sidechainY: r(scPos[1], 3),
        sidechainZ: r(scPos[2], 3),
        phi,
        psi,
        plddt,
        ramachandran: rama.classification,
        ramachandranZone: rama.zone,
        ramachandranEnergy: rama.energyKcalMol,
        isPocketAnchor: isPocket,
        pocketLabel,
        interactionRole: role,
        burial,
      });
      globalIdx++;
    }
  });

  const total = residues.length;
  const favoredCount = residues.filter((res) => res.ramachandran === "FAVORED").length;
  const allowedCount = residues.filter((res) => res.ramachandran === "ALLOWED").length;
  const outlierCount = residues.filter((res) => res.ramachandran === "OUTLIER").length;
  const meanPlddt = r(residues.reduce((acc, res) => acc + res.plddt, 0) / total, 2);

  return {
    targetId: spec.id,
    name: spec.name,
    pdbId: spec.pdbId,
    uniprotId: spec.uniprotId,
    therapeuticArea: spec.therapeuticArea,
    defaultLigandId: spec.defaultLigandId,
    description: spec.description,
    pocketCenter: { x: 0, y: 0, z: 0 },
    residueCount: total,
    meanPlddt,
    ramachandranSummary: {
      favoredCount,
      allowedCount,
      outlierCount,
      favoredPct: r((100 * favoredCount) / total, 1),
      allowedPct: r((100 * allowedCount) / total, 1),
      outlierPct: r((100 * outlierCount) / total, 1),
    },
    clinicalMutations: spec.clinicalMutations,
    residues,
  };
}

function areHbondComplementary(ligRole: InteractionRole, protRole: InteractionRole): boolean {
  const polar = (role: InteractionRole) =>
    role === "DONOR" || role === "ACCEPTOR" || role === "DUAL_HBOND";
  if (!polar(ligRole) || !polar(protRole)) return false;
  if (ligRole === "DUAL_HBOND" || protRole === "DUAL_HBOND") return true;
  return ligRole !== protRole;
}

function phIonizationFactor(aa: string, ph: number): number {
  const props = AMINO_ACIDS[aa];
  if (props.pka === null) {
    return Math.max(0.84, 1.0 - 0.03 * Math.abs(ph - 7.4));
  }
  if (aa === "H") {
    return Math.max(0.72, 1.0 - 0.08 * Math.abs(ph - 7.1));
  }
  if (aa === "D" || aa === "E") {
    const frac = 1.0 / (1.0 + 10 ** (props.pka - ph));
    return 0.65 + 0.35 * frac;
  }
  if (aa === "K" || aa === "R") {
    const frac = 1.0 / (1.0 + 10 ** (ph - props.pka));
    return 0.65 + 0.35 * frac;
  }
  if (aa === "C" || aa === "Y") {
    const frac = 1.0 / (1.0 + 10 ** (ph - props.pka));
    return 0.72 + 0.28 * frac;
  }
  return 1.0;
}

function transformLigandAtoms(
  ligand: LigandSpec,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  torsionDeg: number,
): LigandAtomSpec[] {
  const radY = (torsionDeg * Math.PI) / 180.0;
  const radX = (torsionDeg * 0.25 * Math.PI) / 180.0;
  const cosY = Math.cos(radY);
  const sinY = Math.sin(radY);
  const cosX = Math.cos(radX);
  const sinX = Math.sin(radX);

  return ligand.atoms.map((atom) => {
    const x1 = atom.x * cosY + atom.z * sinY;
    const y1 = atom.y;
    const z1 = -atom.x * sinY + atom.z * cosY;
    const x2 = x1;
    const y2 = y1 * cosX - z1 * sinX;
    const z2 = y1 * sinX + z1 * cosX;
    return {
      ...atom,
      x: r(x2 + offsetX, 3),
      y: r(y2 + offsetY, 3),
      z: r(z2 + offsetZ, 3),
    };
  });
}

// Residue-specific 3D polar donor/acceptor heteroatom rotamer offsets [deltaInward, deltaU, deltaV] (Angstroms)
const STEREO_HBOND_OFFSETS: Record<string, Tuple3> = {
  M: [0.12, 0.05, -0.04],
  K: [-0.06, 0.14, 0.08],
  T: [-0.16, -0.15, 0.11],
  D: [-0.22, 0.12, -0.09],
  E: [-0.13, -0.12, 0.08],
  C: [-0.31, -0.11, 0.08],
  S: [-0.48, 0.09, -0.06],
  H: [0.06, 0.12, -0.07],
  Y: [-0.09, -0.11, 0.09],
  R: [0.08, -0.1, 0.07],
  N: [-0.14, 0.1, 0.06],
  Q: [-0.15, -0.1, 0.06],
  W: [-0.08, 0.11, -0.05],
};

// Residue-specific Vina H-bond optimal donor-acceptor distance d0 (A) and intrinsic well depth E0 (kcal/mol)
const STEREO_HBOND_PARAMS: Record<string, [number, number]> = {
  M: [2.71, -2.72],
  K: [2.85, -2.58],
  T: [2.95, -2.36],
  D: [2.99, -2.24],
  E: [2.93, -2.38],
  C: [3.11, -1.96],
  S: [2.91, -2.28],
  H: [2.86, -2.48],
  Y: [2.89, -2.42],
  R: [2.84, -2.54],
  N: [2.92, -2.32],
  Q: [2.93, -2.3],
  W: [2.94, -2.26],
};

interface PocketAllosteryContext {
  mutResSeq: number;
  mutOrigin: Tuple3;
  radialAmp: number;
  shearAmp: number;
}

function vDot(a: Tuple3, b: Tuple3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function resolvePocketDonorAcceptorPos(
  res: ResidueNode,
  allostery: PocketAllosteryContext | null,
): Tuple3 {
  const tip: Tuple3 = [res.sidechainX, res.sidechainY, res.sidechainZ];
  const ca: Tuple3 = [res.x, res.y, res.z];
  const stem: Tuple3 = [tip[0] - ca[0], tip[1] - ca[1], tip[2] - ca[2]];
  const [uAxis, vAxis] = localFrame(stem);
  const inward = vUnit([-tip[0], -tip[1], -tip[2]]);
  const [dIn, dU, dV] = STEREO_HBOND_OFFSETS[res.aa] ?? [-0.1, 0.06, 0.04];

  let px = tip[0] + inward[0] * dIn + uAxis[0] * dU + vAxis[0] * dV;
  let py = tip[1] + inward[1] * dIn + uAxis[1] * dU + vAxis[1] * dV;
  let pz = tip[2] + inward[2] * dIn + uAxis[2] * dU + vAxis[2] * dV;

  if (allostery && res.resSeq !== allostery.mutResSeq) {
    const rel: Tuple3 = [
      px - allostery.mutOrigin[0],
      py - allostery.mutOrigin[1],
      pz - allostery.mutOrigin[2],
    ];
    const distMut = Math.max(2.0, vNorm(rel));
    const dirMut = vUnit(rel);
    const decay = Math.exp(-distMut / 13.5);
    px += (dirMut[0] * allostery.radialAmp + uAxis[0] * allostery.shearAmp) * decay;
    py += (dirMut[1] * allostery.radialAmp + uAxis[1] * allostery.shearAmp) * decay;
    pz += (dirMut[2] * allostery.radialAmp + uAxis[2] * allostery.shearAmp) * decay;
  }

  return [r(px, 3), r(py, 3), r(pz, 3)];
}

function evaluateVinaAngularHBond(
  latom: LigandAtomSpec,
  ligSubstituentDir: Tuple3,
  res: ResidueNode,
  daPos: Tuple3,
  ph: number,
): { distance: number; energyKcalMol: number; angleDeg: number } {
  const lpos: Tuple3 = [latom.x, latom.y, latom.z];
  const dEuclid = vDist(lpos, daPos);
  const bridgeVec: Tuple3 = [daPos[0] - lpos[0], daPos[1] - lpos[1], daPos[2] - lpos[2]];
  const uBridge = vUnit(bridgeVec);
  const uProt = vUnit([
    -daPos[0] + 0.14 * (daPos[0] - res.x),
    -daPos[1] + 0.14 * (daPos[1] - res.y),
    -daPos[2] + 0.14 * (daPos[2] - res.z),
  ]);

  const cProt = Math.max(0.0, Math.min(1.0, -vDot(uProt, uBridge)));
  const cLig = Math.max(0.0, Math.min(1.0, vDot(ligSubstituentDir, uBridge)));
  const angleDeg = 90.0 + 90.0 * (0.55 * cProt + 0.45 * cLig);
  const angularFactor = (0.62 + 0.38 * cProt * cProt) * (0.68 + 0.32 * cLig * cLig);

  const [d0, e0Base] = STEREO_HBOND_PARAMS[res.aa] ?? [2.88, -2.35];
  const elemBias = latom.element === "O" ? -0.05 : latom.element === "S" ? 0.08 : 0.0;
  const e0 = e0Base + elemBias;
  const distFactor = Math.exp(-(((dEuclid - d0) / 0.58) ** 2));
  const phFactor = phIonizationFactor(res.aa, ph);
  const energy = e0 * distFactor * angularFactor * phFactor;

  return {
    distance: r(dEuclid, 3),
    energyKcalMol: r(energy, 3),
    angleDeg: r(angleDeg, 1),
  };
}

export function deltaGToKdNm(
  deltaGKcal: number,
  temperatureK = T_STD_K,
): { kdNm: number; pKd: number } {
  const rt = R_KCAL_MOL_K * temperatureK;
  const clamped = Math.max(-42.0, Math.min(18.0, deltaGKcal / rt));
  const kdM = Math.exp(clamped);
  const kdNm = kdM * 1e9;
  const pKd = -(deltaGKcal / (rt * Math.LN10));
  return { kdNm: r(kdNm, 4), pKd: r(pKd, 3) };
}

export function evaluateDocking(params: DockingParams): DockingResult {
  const {
    targetId,
    ligandId,
    offsetX = 0.0,
    offsetY = 0.0,
    offsetZ = 0.0,
    torsionDeg = 0.0,
    temperatureK = T_STD_K,
    ph = 7.4,
    mutationResSeq = null,
    mutantAa = null,
  } = params;

  const ligand = LIGANDS_SPEC[ligandId];
  if (!ligand) {
    throw new Error(`Unknown ligand_id: ${ligandId}`);
  }

  const structure = generateProteinStructure(targetId);
  let resistancePenalty = 0.0;
  let activeMutationCode: string | null = null;
  let allosteryCtx: PocketAllosteryContext | null = null;
  if (mutationResSeq !== null && mutationResSeq !== undefined && mutantAa) {
    const mutCode = mutantAa.trim().toUpperCase();
    if (AMINO_ACIDS[mutCode]) {
      const mutScan = scanPointMutation(targetId, mutationResSeq, mutCode);
      if (mutScan.wildTypeAa !== mutScan.mutantAa) {
        activeMutationCode = mutScan.mutationCode;
        resistancePenalty = mutScan.deltaDeltaGBind;
        const mutProps = AMINO_ACIDS[mutCode];
        const wtProps = AMINO_ACIDS[mutScan.wildTypeAa];
        const volDiff = mutProps.volume - wtProps.volume;
        const chargeDiff = mutProps.charge - wtProps.charge;
        const hydroDiff = mutProps.hydropathy - wtProps.hydropathy;
        for (const res of structure.residues) {
          if (res.resSeq === mutationResSeq) {
            const mutOrigin: Tuple3 = [res.sidechainX, res.sidechainY, res.sidechainZ];
            res.aa = mutProps.code1;
            res.code3 = mutProps.code3;
            res.name = mutProps.name;
            res.interactionRole = mutProps.role;
            if (res.isPocketAnchor) {
              res.pocketLabel = `${mutProps.code3}${res.resSeq} (${activeMutationCode})`;
              if (volDiff > 25.0) {
                const inwardShift = Math.min(1.65, 0.028 * volDiff);
                const distOrigin = Math.max(
                  Math.hypot(res.sidechainX, res.sidechainY, res.sidechainZ),
                  1e-6,
                );
                const scale = Math.max(0.35, (distOrigin - inwardShift) / distOrigin);
                res.sidechainX = r(res.sidechainX * scale, 3);
                res.sidechainY = r(res.sidechainY * scale, 3);
                res.sidechainZ = r(res.sidechainZ * scale, 3);
              }
            }
            allosteryCtx = {
              mutResSeq: mutationResSeq,
              mutOrigin,
              radialAmp: (volDiff / 120.0) * 0.44 + chargeDiff * 0.28 + (hydroDiff / 18.0) * 0.16,
              shearAmp: (volDiff / 180.0) * 0.18 - chargeDiff * 0.14 + (hydroDiff / 24.0) * 0.22,
            };
            break;
          }
        }
      }
    }
  }

  const atoms = transformLigandAtoms(ligand, offsetX, offsetY, offsetZ, torsionDeg);
  const pocketResidues = structure.residues.filter((res) => res.isPocketAnchor);

  const ligSubDirs = new Map<string, Tuple3>();
  atoms.forEach((at, idx) => {
    let subDir: Tuple3 = vUnit([at.x, at.y, at.z]);
    for (const [bA, bB] of ligand.bonds) {
      if (bA === idx || bB === idx) {
        const nbr = atoms[bA === idx ? bB : bA];
        if (nbr) {
          subDir = vUnit([at.x - nbr.x, at.y - nbr.y, at.z - nbr.z]);
          break;
        }
      }
    }
    ligSubDirs.set(at.id, subDir);
  });

  const pocketBySeq = new Map<number, ResidueNode>();
  const daPosBySeq = new Map<number, Tuple3>();
  for (const pres of pocketResidues) {
    pocketBySeq.set(pres.resSeq, pres);
    daPosBySeq.set(pres.resSeq, resolvePocketDonorAcceptorPos(pres, allosteryCtx));
  }
  const atomById = new Map<string, LigandAtomSpec>();
  for (const at of atoms) {
    atomById.set(at.id, at);
  }

  let vdwEnergy = 0;
  let hydrophobicEnergy = 0;
  let clashPenalty = 0;
  let electrostaticEnergy = 0;
  const hbonds: HydrogenBond[] = [];
  const clashes: StericClash[] = [];
  const candidateHbonds: HydrogenBond[] = [];
  let minAtomDist = 99.0;

  for (const latom of atoms) {
    const lpos: Tuple3 = [latom.x, latom.y, latom.z];
    const lrole = latom.role;

    for (const res of structure.residues) {
      const caPos: Tuple3 = [res.x, res.y, res.z];
      const dCa = vDist(lpos, caPos);
      if (dCa < minAtomDist) minAtomDist = dCa;
      if (dCa < CLASH_DIST_THRESHOLD) {
        const overlap = CLASH_DIST_THRESHOLD - dCa;
        const pen =
          5.2 * overlap ** 2 +
          (dCa < SEVERE_CLASH_THRESHOLD ? 9.0 * (SEVERE_CLASH_THRESHOLD - dCa) ** 2 : 0);
        clashPenalty += pen;
        clashes.push({
          ligandAtomId: latom.id,
          residueSeq: res.resSeq,
          residueLabel: `${res.code3}${res.resSeq} (CA)`,
          distance: r(dCa, 3),
          penaltyKcalMol: r(pen, 3),
          ligandPos: { x: latom.x, y: latom.y, z: latom.z },
          proteinPos: { x: res.x, y: res.y, z: res.z },
        });
      }
    }

    for (const res of pocketResidues) {
      const spos: Tuple3 = [res.sidechainX, res.sidechainY, res.sidechainZ];
      const d = vDist(lpos, spos);
      if (d < minAtomDist) minAtomDist = d;

      if (d < CLASH_DIST_THRESHOLD) {
        const overlap = CLASH_DIST_THRESHOLD - d;
        const pen =
          5.8 * overlap ** 2 +
          (d < SEVERE_CLASH_THRESHOLD ? 11.0 * (SEVERE_CLASH_THRESHOLD - d) ** 2 : 0);
        clashPenalty += pen;
        clashes.push({
          ligandAtomId: latom.id,
          residueSeq: res.resSeq,
          residueLabel: res.pocketLabel ?? `${res.code3}${res.resSeq}`,
          distance: r(d, 3),
          penaltyKcalMol: r(pen, 3),
          ligandPos: { x: latom.x, y: latom.y, z: latom.z },
          proteinPos: { x: res.sidechainX, y: res.sidechainY, z: res.sidechainZ },
        });
      }

      if (d >= 2.25 && d <= 6.2) {
        vdwEnergy += -0.075 * Math.exp(-(((d - 3.65) / 0.9) ** 2));
        vdwEnergy += -0.018 * Math.exp(-(((d - 4.8) / 1.15) ** 2));
      }

      const props = AMINO_ACIDS[res.aa];
      if (
        (lrole === "HYDROPHOBIC" || lrole === "AROMATIC") &&
        (res.interactionRole === "HYDROPHOBIC" || res.interactionRole === "AROMATIC") &&
        d >= 2.8 &&
        d <= 5.1
      ) {
        const hydroWt = Math.max(0.35, (props.hydropathy + 2.0) / 6.5);
        const tent = Math.max(0.0, 1.0 - Math.abs(d - 3.85) / 1.25);
        hydrophobicEnergy += -0.26 * hydroWt * tent;
      }

      if (
        d >= HBOND_MIN_DIST &&
        d <= HBOND_MAX_DIST &&
        areHbondComplementary(lrole, res.interactionRole)
      ) {
        const distFactor = Math.exp(-(((d - HBOND_OPT_DIST) / 0.48) ** 2));
        const phFactor = phIonizationFactor(res.aa, ph);
        const hbE = HBOND_OPT_ENERGY * distFactor * phFactor;
        if (hbE <= -0.35) {
          candidateHbonds.push({
            ligandAtomId: latom.id,
            residueSeq: res.resSeq,
            residueLabel: res.pocketLabel ?? `${res.code3}${res.resSeq}`,
            distance: r(d, 3),
            energyKcalMol: r(hbE, 3),
            startPos: { x: latom.x, y: latom.y, z: latom.z },
            endPos: { x: res.sidechainX, y: res.sidechainY, z: res.sidechainZ },
          });
        }
      }

      if (d >= 2.5 && d <= 5.0 && props.charge !== 0 && (lrole === "DONOR" || lrole === "ACCEPTOR")) {
        const phF = phIonizationFactor(res.aa, ph);
        if ((props.charge > 0 && lrole === "ACCEPTOR") || (props.charge < 0 && lrole === "DONOR")) {
          electrostaticEnergy += -0.2 * phF * Math.exp(-(((d - 3.2) / 1.0) ** 2));
        }
      }
    }
  }

  candidateHbonds.sort((a, b) => a.energyKcalMol - b.energyKcalMol);
  const usedLig = new Set<string>();
  const usedRes = new Set<number>();
  let hbondEnergy = 0;

  for (const hb of candidateHbonds) {
    if (usedLig.has(hb.ligandAtomId) || usedRes.has(hb.residueSeq)) continue;
    usedLig.add(hb.ligandAtomId);
    usedRes.add(hb.residueSeq);
    hbondEnergy += hb.energyKcalMol;

    const latom = atomById.get(hb.ligandAtomId);
    const pres = pocketBySeq.get(hb.residueSeq);
    const daPos = daPosBySeq.get(hb.residueSeq);
    if (latom && pres && daPos) {
      const subDir = ligSubDirs.get(latom.id) ?? ([0, 0, 1] as Tuple3);
      const vina = evaluateVinaAngularHBond(latom, subDir, pres, daPos, ph);
      hbonds.push({
        ligandAtomId: hb.ligandAtomId,
        residueSeq: hb.residueSeq,
        residueLabel: hb.residueLabel,
        distance: vina.distance,
        energyKcalMol: vina.energyKcalMol,
        donorAcceptorAngleDeg: vina.angleDeg,
        startPos: hb.startPos,
        endPos: { x: daPos[0], y: daPos[1], z: daPos[2] },
      });
    } else {
      hbonds.push(hb);
    }
  }
  hbonds.sort((a, b) => a.energyKcalMol - b.energyKcalMol);

  const torsionalPenalty = 0.22 * ligand.rotatableBonds * (temperatureK / T_STD_K);
  const chemotypePenalty = ligand.preferredTargetId === targetId ? 0.0 : 1.25;

  const deltaG = r(
    vdwEnergy +
      hbondEnergy +
      hydrophobicEnergy +
      electrostaticEnergy +
      clashPenalty +
      torsionalPenalty +
      chemotypePenalty +
      resistancePenalty,
    3,
  );

  const { kdNm, pKd } = deltaGToKdNm(deltaG, temperatureK);
  const le = r(-deltaG / atoms.length, 3);

  let bindingState: BindingState;
  if (clashes.length > 0 || deltaG >= 0) {
    bindingState = "STERIC_CLASH";
  } else if (kdNm <= 100.0) {
    bindingState = "NANOMOLAR_LOCK";
  } else if (kdNm <= 1000.0) {
    bindingState = "SUBMICROMOLAR";
  } else {
    bindingState = "WEAK_BINDER";
  }

  return {
    targetId,
    ligandId,
    ligandName: ligand.name,
    activeMutationCode,
    pose: {
      offsetX: r(offsetX, 3),
      offsetY: r(offsetY, 3),
      offsetZ: r(offsetZ, 3),
      torsionDeg: r(torsionDeg, 2),
      temperatureK: r(temperatureK, 2),
      ph: r(ph, 2),
    },
    deltaGKcalMol: deltaG,
    kdNm,
    pKd,
    ligandEfficiency: le,
    bindingState,
    minAtomDistance: r(minAtomDist, 3),
    energyBreakdown: {
      vdwKcalMol: r(vdwEnergy, 3),
      hbondKcalMol: r(hbondEnergy, 3),
      hydrophobicKcalMol: r(hydrophobicEnergy, 3),
      electrostaticKcalMol: r(electrostaticEnergy, 3),
      clashPenaltyKcalMol: r(clashPenalty, 3),
      torsionalPenaltyKcalMol: r(torsionalPenalty, 3),
      chemotypePenaltyKcalMol: r(chemotypePenalty, 3),
      resistancePenaltyKcalMol: r(resistancePenalty, 3),
    },
    hbondCount: hbonds.length,
    clashCount: clashes.length,
    hbonds,
    clashes: clashes.slice(0, 24),
    ligandAtoms: atoms,
    ligandBonds: ligand.bonds,
  };
}

export function scanPointMutation(
  targetId: string,
  resSeq: number,
  mutantAa: string,
): MutationScanResult {
  const mutCode = mutantAa.trim().toUpperCase();
  const mut = AMINO_ACIDS[mutCode];
  if (!mut) {
    throw new Error(`Unknown amino acid: ${mutantAa}`);
  }

  const structure = generateProteinStructure(targetId);
  const targetRes = structure.residues.find((res) => res.resSeq === resSeq);
  if (!targetRes) {
    throw new Error(`Residue ${resSeq} not found in target ${targetId}`);
  }

  const wt = AMINO_ACIDS[targetRes.aa];
  const burial = targetRes.burial;
  const ss = targetRes.secondaryStructure;

  if (wt.code1 === mut.code1) {
    return {
      targetId,
      mutationCode: `${wt.code1}${resSeq}${mut.code1}`,
      resSeq,
      wildTypeAa: wt.code1,
      wildTypeName: wt.name,
      mutantAa: mut.code1,
      mutantName: mut.name,
      secondaryStructure: ss,
      isPocketAnchor: targetRes.isPocketAnchor,
      deltaDeltaGFold: 0,
      deltaDeltaGBind: 0,
      foldChangeKd: 1,
      classification: "NEUTRAL",
      components: {
        hydrophobicCore: 0,
        stericVolume: 0,
        secondaryPropensity: 0,
        electrostaticStrain: 0,
      },
    };
  }

  const hydroTerm = 0.36 * burial * (wt.hydropathy - mut.hydropathy);
  const volDiff = mut.volume - wt.volume;
  const volumeTerm = volDiff > 0 ? burial * 0.022 * volDiff : burial * 0.014 * Math.abs(volDiff);

  let ssTerm: number;
  if (ss === "HELIX") {
    ssTerm = mut.helixPropensity - wt.helixPropensity;
  } else if (ss === "SHEET") {
    ssTerm = mut.betaPropensity - wt.betaPropensity;
  } else {
    ssTerm = 0.25 * (mut.helixPropensity - wt.helixPropensity);
  }

  const chargeTerm = 0.92 * Math.abs(mut.charge - wt.charge) * burial;
  const ddgFold = r(hydroTerm + volumeTerm + ssTerm + chargeTerm, 3);

  let ddgBind = 0;
  if (targetRes.isPocketAnchor) {
    if (wt.hbondCapable && !mut.hbondCapable) ddgBind += 1.85;
    if (volDiff > 25.0) ddgBind += 0.032 * volDiff;
    if (Math.abs(mut.charge - wt.charge) >= 0.9) ddgBind += 1.25;
    if (wt.code1 === "C" && mut.code1 !== "C") ddgBind += 1.4;
    ddgBind = r(ddgBind, 3);
  }

  const rt = R_KCAL_MOL_K * T_STD_K;
  const foldChangeKd = r(Math.exp(Math.min(12.0, ddgBind / rt)), 2);

  let classification: MutationClass;
  if (ddgFold < -0.5) classification = "STABILIZING";
  else if (ddgFold <= 0.5) classification = "NEUTRAL";
  else if (ddgFold <= 2.0) classification = "MODERATELY_DESTABILIZING";
  else classification = "HIGHLY_DESTABILIZING";

  return {
    targetId,
    mutationCode: `${wt.code1}${resSeq}${mut.code1}`,
    resSeq,
    wildTypeAa: wt.code1,
    wildTypeName: wt.name,
    mutantAa: mut.code1,
    mutantName: mut.name,
    secondaryStructure: ss,
    isPocketAnchor: targetRes.isPocketAnchor,
    deltaDeltaGFold: ddgFold,
    deltaDeltaGBind: ddgBind,
    foldChangeKd,
    classification,
    components: {
      hydrophobicCore: r(hydroTerm, 3),
      stericVolume: r(volumeTerm, 3),
      secondaryPropensity: r(ssTerm, 3),
      electrostaticStrain: r(chargeTerm, 3),
    },
  };
}

export function scanDeepMutational(targetId: string, resSeq: number): MutationScanResult[] {
  return AMINO_ACID_LIST.map((aa) => scanPointMutation(targetId, resSeq, aa));
}

function adsDesirability(x: number, opt: number, sigmaLo: number, sigmaHi: number): number {
  const sigma = x < opt ? sigmaLo : sigmaHi;
  const val = Math.exp(-0.5 * ((x - opt) / sigma) ** 2);
  return Math.max(0.01, Math.min(1.0, val));
}

export function evaluateAdmetLipinski(input: AdmetInput): AdmetResult {
  const {
    compoundName = "Custom Compound",
    molecularWeight,
    logP,
    hBondDonors,
    hBondAcceptors,
    tpsa,
    rotatableBonds = 5,
    aromaticRings = 2,
    structuralAlerts = 0,
  } = input;

  const rules: AdmetRuleCheck[] = [
    {
      id: "MW",
      label: "Molecular Weight <= 500 Da",
      value: r(molecularWeight, 2),
      threshold: 500,
      unit: "Da",
      passed: molecularWeight <= 500,
      group: "LIPINSKI",
    },
    {
      id: "LOGP",
      label: "Wildman-Crippen LogP <= 5.0",
      value: r(logP, 2),
      threshold: 5,
      unit: "logP",
      passed: logP <= 5,
      group: "LIPINSKI",
    },
    {
      id: "HBD",
      label: "H-Bond Donors <= 5",
      value: hBondDonors,
      threshold: 5,
      unit: "count",
      passed: hBondDonors <= 5,
      group: "LIPINSKI",
    },
    {
      id: "HBA",
      label: "H-Bond Acceptors <= 10",
      value: hBondAcceptors,
      threshold: 10,
      unit: "count",
      passed: hBondAcceptors <= 10,
      group: "LIPINSKI",
    },
    {
      id: "TPSA",
      label: "Topological Polar Surface Area <= 140 A^2",
      value: r(tpsa, 2),
      threshold: 140,
      unit: "A^2",
      passed: tpsa <= 140,
      group: "VEBER",
    },
  ];

  const lipinskiViolations = rules.filter((rule) => rule.group === "LIPINSKI" && !rule.passed).length;
  const lipinskiPass = lipinskiViolations <= 1;
  const veberPass = tpsa <= 140 && rotatableBonds <= 10;

  const dMw = adsDesirability(molecularWeight, 340, 140, 155);
  const dLogP = adsDesirability(logP, 2.6, 2.2, 1.9);
  const dHba = adsDesirability(hBondAcceptors, 4, 3.2, 4.2);
  const dHbd = adsDesirability(hBondDonors, 1, 1.5, 2.2);
  const dTpsa = adsDesirability(tpsa, 65, 48, 58);
  const dRotB = adsDesirability(rotatableBonds, 4, 3.5, 4.5);
  const dArom = adsDesirability(aromaticRings, 2, 1.8, 1.9);
  const dAlerts = Math.max(0.05, Math.exp(-0.75 * Math.max(0, structuralAlerts)));

  const weights = [0.66, 0.46, 0.05, 0.61, 0.06, 0.65, 0.48, 0.95];
  const desirabilities = [dMw, dLogP, dHba, dHbd, dTpsa, dRotB, dArom, dAlerts];
  const wSum = weights.reduce((a, b) => a + b, 0);
  const wLogSum = weights.reduce((acc, w, idx) => acc + w * Math.log(desirabilities[idx]), 0);
  const qedScore = r(Math.exp(wLogSum / wSum), 3);

  const logBB = r(0.152 * logP - 0.0148 * tpsa + 0.139, 3);
  let bbbPermeability: AdmetResult["bbbPermeability"];
  if (tpsa <= 90 && molecularWeight <= 460 && logP >= 0.5 && logP <= 5 && hBondDonors <= 3) {
    bbbPermeability = "CNS_PENETRANT";
  } else if (logBB >= -0.6 && tpsa <= 115) {
    bbbPermeability = "MODERATE_BBB";
  } else {
    bbbPermeability = "PERIPHERAL_RESTRICTED";
  }

  let giAbsorption: AdmetResult["giAbsorption"];
  if (tpsa <= 131.6 && logP <= 5.88 && lipinskiViolations <= 1) {
    giAbsorption = "HIGH_GI_ABSORPTION";
  } else if (lipinskiViolations <= 2) {
    giAbsorption = "MODERATE_GI_ABSORPTION";
  } else {
    giAbsorption = "LOW_GI_ABSORPTION";
  }

  return {
    compoundName,
    lipinskiViolations,
    lipinskiPass,
    zeroViolations: lipinskiViolations === 0,
    veberPass,
    qedScore,
    logBB,
    bbbPermeability,
    giAbsorption,
    bioavailabilityScore: lipinskiPass ? 0.55 : 0.17,
    descriptors: {
      molecularWeight: r(molecularWeight, 2),
      logP: r(logP, 2),
      hBondDonors,
      hBondAcceptors,
      tpsa: r(tpsa, 2),
      rotatableBonds,
      aromaticRings,
      structuralAlerts,
    },
    rules,
  };
}

function padLeft(str: string, len: number): string {
  return str.length >= len ? str : " ".repeat(len - str.length) + str;
}

function padRight(str: string, len: number): string {
  return str.length >= len ? str : str + " ".repeat(len - str.length);
}

export function exportPdb(params: DockingParams): string {
  const structure = generateProteinStructure(params.targetId);
  const docking = evaluateDocking(params);

  const lines: string[] = [
    `HEADER    STRUCTURAL BIOLOGY                      04-DEC-26   ${padRight(structure.pdbId, 4)}`,
    `TITLE     HELIX PROTEIN FORGE: ${structure.name.toUpperCase().slice(0, 50)}`,
    `REMARK 250 MEAN PLDDT CONFIDENCE (B-FACTOR COL 61-66): ${structure.meanPlddt.toFixed(2)}`,
    `REMARK 300 DOCKED LIGAND: ${docking.ligandName} | DG=${docking.deltaGKcalMol.toFixed(3)} KCAL/MOL | KD=${docking.kdNm.toFixed(3)} NM`,
  ];

  let serial = 1;
  for (const res of structure.residues) {
    lines.push(
      `ATOM  ${padLeft(String(serial), 5)}  CA  ${padRight(res.code3, 3)} A${padLeft(String(res.resSeq), 4)}    ` +
        `${padLeft(res.x.toFixed(3), 8)}${padLeft(res.y.toFixed(3), 8)}${padLeft(res.z.toFixed(3), 8)}  1.00${padLeft(res.plddt.toFixed(2), 6)}           C  `,
    );
    serial++;
    if (res.aa !== "G") {
      lines.push(
        `ATOM  ${padLeft(String(serial), 5)}  CB  ${padRight(res.code3, 3)} A${padLeft(String(res.resSeq), 4)}    ` +
          `${padLeft(res.sidechainX.toFixed(3), 8)}${padLeft(res.sidechainY.toFixed(3), 8)}${padLeft(res.sidechainZ.toFixed(3), 8)}  1.00${padLeft(res.plddt.toFixed(2), 6)}           C  `,
      );
      serial++;
    }
  }

  const lastRes = structure.residues[structure.residues.length - 1];
  lines.push(
    `TER   ${padLeft(String(serial), 5)}      ${padRight(lastRes.code3, 3)} A${padLeft(String(lastRes.resSeq), 4)}`,
  );
  serial++;

  const ligStartSerial = serial;
  docking.ligandAtoms.forEach((atom, idx) => {
    const el = atom.element.toUpperCase();
    const atomName = `${el}${idx + 1}`.slice(0, 4);
    lines.push(
      `HETATM${padLeft(String(serial), 5)} ${padRight(atomName, 4)} LIG B 901    ` +
        `${padLeft(atom.x.toFixed(3), 8)}${padLeft(atom.y.toFixed(3), 8)}${padLeft(atom.z.toFixed(3), 8)}  1.00 95.00          ${padLeft(el, 2)}  `,
    );
    serial++;
  });

  for (const [i, j] of docking.ligandBonds) {
    lines.push(
      `CONECT${padLeft(String(ligStartSerial + i), 5)}${padLeft(String(ligStartSerial + j), 5)}`,
    );
  }
  lines.push("END");
  return `${lines.join("\n")}\n`;
}

export function exportMmCif(params: DockingParams): string {
  const structure = generateProteinStructure(params.targetId);
  const docking = evaluateDocking(params);
  const lines: string[] = [
    `data_${structure.pdbId}_HELIX_FORGE`,
    "#",
    `_entry.id ${structure.pdbId}`,
    `_struct.title '${structure.name} docked with ${docking.ligandName}'`,
    `_helix_forge.mean_plddt ${structure.meanPlddt.toFixed(2)}`,
    `_helix_forge.delta_g_kcal_mol ${docking.deltaGKcalMol.toFixed(3)}`,
    `_helix_forge.kd_nm ${docking.kdNm.toFixed(4)}`,
    "#",
    "loop_",
    "_atom_site.group_PDB",
    "_atom_site.id",
    "_atom_site.type_symbol",
    "_atom_site.label_atom_id",
    "_atom_site.label_comp_id",
    "_atom_site.label_asym_id",
    "_atom_site.label_seq_id",
    "_atom_site.Cartn_x",
    "_atom_site.Cartn_y",
    "_atom_site.Cartn_z",
    "_atom_site.occupancy",
    "_atom_site.B_iso_or_equiv",
  ];
  let serial = 1;
  for (const res of structure.residues) {
    lines.push(
      `ATOM ${serial} C CA ${res.code3} A ${res.resSeq} ${res.x.toFixed(3)} ${res.y.toFixed(3)} ${res.z.toFixed(3)} 1.00 ${res.plddt.toFixed(2)}`,
    );
    serial++;
  }
  docking.ligandAtoms.forEach((atom, idx) => {
    const el = atom.element.toUpperCase();
    lines.push(
      `HETATM ${serial} ${el} ${el}${idx + 1} LIG B 901 ${atom.x.toFixed(3)} ${atom.y.toFixed(3)} ${atom.z.toFixed(3)} 1.00 95.00`,
    );
    serial++;
  });
  lines.push("#");
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// v2.0 Molecular Dynamics (100 ns RMSD & MM-GBSA) & 1-Compartment Oral PK/PD
// ---------------------------------------------------------------------------

function deterministicPhaseSeed(targetId: string, ligandId: string): number {
  const key = `${targetId}:${ligandId}`;
  let total = 0;
  for (let i = 0; i < key.length; i++) {
    total += key.charCodeAt(i);
  }
  return (total % 97) * 0.137;
}

export function simulateMdTrajectory(params: MdTrajectoryParams = {}): MdTrajectoryResult {
  const {
    targetId = "egfr-kinase",
    ligandId = "osimertinib",
    temperatureK = MD_PHYSIO_TEMP_K,
    durationNs = 100.0,
    steps = 51,
    solventIonicStrengthM = 0.15,
    offsetX = 0.0,
    offsetY = 0.0,
    offsetZ = 0.0,
    torsionDeg = 0.0,
    ph = 7.4,
  } = params;

  if (!TARGETS_SPEC[targetId]) {
    throw new Error(`Unknown target_id: ${targetId}`);
  }
  if (!LIGANDS_SPEC[ligandId]) {
    throw new Error(`Unknown ligand_id: ${ligandId}`);
  }
  if (steps < 5) {
    throw new Error("steps must be >= 5");
  }
  if (durationNs <= 0.0) {
    throw new Error("duration_ns must be > 0");
  }

  const structure = generateProteinStructure(targetId);
  const ligand = LIGANDS_SPEC[ligandId];
  const docking = evaluateDocking({
    targetId,
    ligandId,
    offsetX,
    offsetY,
    offsetZ,
    torsionDeg,
    temperatureK,
    ph,
  });

  const baseDg = docking.deltaGKcalMol;
  const meanPlddt = structure.meanPlddt;
  const hbondCount = docking.hbondCount;
  const clashCount = docking.clashCount;

  const ktFactor = temperatureK / MD_PHYSIO_TEMP_K;
  const rigidity = Math.max(0.25, (100.0 - meanPlddt) / 20.0);
  const lockStrength = Math.max(0.0, -baseDg);
  const phaseSeed = deterministicPhaseSeed(targetId, ligandId);

  const tmEff = 320.0 + 0.65 * Math.min(14.0, lockStrength);
  const denatFrac = 1.0 / (1.0 + Math.exp(-(temperatureK - tmEff) / 4.2));
  const tMid = Math.max(18.0, 52.0 - 0.85 * Math.max(0.0, temperatureK - 320.0));
  const sigZero = 1.0 / (1.0 + Math.exp(tMid / 8.5));

  const unfoldRate = temperatureK > 315.0 ? ((temperatureK - 315.0) / 25.0) ** 1.65 : 0.0;
  const ligEqBase =
    0.82 + Math.max(0.0, (12.5 - lockStrength) * 0.22) + 0.055 * ligand.rotatableBonds;
  const weakDriftRate = Math.max(0.0, 8.5 - lockStrength) * 0.42;
  const tempExcess = Math.max(0.0, (temperatureK - MD_PHYSIO_TEMP_K) / 40.0);
  const ionicShift = 0.14 * Math.abs(solventIonicStrengthM - 0.15);

  const frames: MdTrajectoryFrame[] = [];
  let unbindingTimeNs: number | null = null;

  for (let idx = 0; idx < steps; idx++) {
    const tNs = (durationNs * idx) / (steps - 1);
    let bbRmsd: number;
    let ligRmsd: number;
    let contactRetention: number;
    let mmgbsa: number;

    if (idx === 0) {
      bbRmsd = 0.0;
      ligRmsd = 0.0;
      contactRetention = clashCount === 0 ? 1.0 : 0.25;
      mmgbsa = baseDg;
    } else {
      const eqBb = 1.0 - Math.exp(-tNs / 14.0);
      const bbBase = (1.1 + 0.34 * rigidity) * eqBb;
      const bbDrift = 1.85 * unfoldRate * (tNs / 100.0) ** 1.35;
      const fluctBb =
        0.085 *
        ktFactor *
        (0.65 * Math.sin(0.37 * tNs + phaseSeed) + 0.35 * Math.cos(0.91 * tNs + 1.4 * phaseSeed)) *
        (1.0 - Math.exp(-tNs / 4.0));
      bbRmsd = Math.max(0.05, bbBase + bbDrift + fluctBb);

      const eqLig = 1.0 - Math.exp(-tNs / 10.0);
      const clashEject =
        clashCount > 0 ? (2.85 + 0.45 * Math.min(clashCount, 8)) * (1.0 - Math.exp(-tNs / 12.0)) : 0.0;
      const weakDrift = weakDriftRate * (tNs / 100.0);
      const sigT = 1.0 / (1.0 + Math.exp(-(tNs - tMid) / 8.5));
      const unbindProgress = Math.max(0.0, (sigT - sigZero) / Math.max(1e-6, 1.0 - sigZero));
      const thermalUnbind =
        5.4 * denatFrac * unbindProgress + 0.85 * tempExcess * (1.0 - Math.exp(-tNs / 18.0));
      const ionicTerm = ionicShift * (1.0 - Math.exp(-tNs / 20.0));
      const fluctLig =
        0.105 *
        ktFactor *
        (1.0 + 1.35 * denatFrac) *
        (0.6 * Math.sin(0.51 * tNs + 0.7 * phaseSeed) + 0.4 * Math.cos(1.13 * tNs + 2.1 * phaseSeed)) *
        (1.0 - Math.exp(-tNs / 3.0));
      ligRmsd = Math.max(
        0.05,
        ligEqBase * eqLig + clashEject + weakDrift + thermalUnbind + ionicTerm + fluctLig,
      );

      contactRetention = Math.exp(-Math.max(0.0, ligRmsd - 1.65) / 2.2);
      if (baseDg < 0.0) {
        mmgbsa =
          baseDg * contactRetention +
          0.32 * Math.max(0.0, ligRmsd - 2.0) +
          0.26 * Math.sin(0.43 * tNs + phaseSeed) * ktFactor;
      } else {
        mmgbsa = baseDg * Math.exp(-tNs / 22.0) + 0.4 * Math.sin(0.43 * tNs + phaseSeed);
      }
    }

    const occPct = Math.max(
      0.0,
      Math.min(100.0, (hbondCount / 5.0) * 100.0 * contactRetention * (1.0 - 0.12 * denatFrac)),
    );
    const bbR = r(bbRmsd, 3);
    const ligR = r(ligRmsd, 3);
    const mmgbsaR = r(mmgbsa, 3);
    const occR = r(occPct, 1);

    if (ligR > MD_UNBINDING_RMSD_A && unbindingTimeNs === null) {
      unbindingTimeNs = r(tNs, 2);
    }

    frames.push({
      timeNs: r(tNs, 2),
      backboneRmsdA: bbR,
      ligandRmsdA: ligR,
      mmgbsaKcalMol: mmgbsaR,
      hbondOccupancyPct: occR,
    });
  }

  const postEq = frames.length > 1 ? frames.slice(1) : frames;
  const meanBackboneRmsdA = r(
    postEq.reduce((acc, f) => acc + f.backboneRmsdA, 0) / postEq.length,
    3,
  );
  const maxBackboneRmsdA = r(Math.max(...frames.map((f) => f.backboneRmsdA)), 3);
  const meanLigandRmsdA = r(
    postEq.reduce((acc, f) => acc + f.ligandRmsdA, 0) / postEq.length,
    3,
  );
  const maxLigandRmsdA = r(Math.max(...frames.map((f) => f.ligandRmsdA)), 3);
  const finalLigandRmsdA = frames[frames.length - 1].ligandRmsdA;
  const meanMmgbsaKcalMol = r(
    postEq.reduce((acc, f) => acc + f.mmgbsaKcalMol, 0) / postEq.length,
    3,
  );
  const finalMmgbsaKcalMol = frames[frames.length - 1].mmgbsaKcalMol;
  const meanHbondOccupancyPct = r(
    postEq.reduce((acc, f) => acc + f.hbondOccupancyPct, 0) / postEq.length,
    1,
  );

  const ligandUnbound = maxLigandRmsdA > MD_UNBINDING_RMSD_A;
  const stabilityClass: MdStabilityClass = ligandUnbound
    ? "LIGAND_UNBOUND"
    : maxLigandRmsdA > 2.4
      ? "METASTABLE_DRIFT"
      : "THERMALLY_STABLE";

  const residenceStabilityScore = r(
    Math.max(
      0.0,
      Math.min(
        100.0,
        100.0 *
          Math.exp(-Math.max(0.0, maxLigandRmsdA - 1.35) / 2.6) *
          (0.55 + (0.45 * meanHbondOccupancyPct) / 100.0),
      ),
    ),
    1,
  );

  return {
    targetId,
    ligandId,
    ligandName: ligand.name,
    temperatureK: r(temperatureK, 2),
    durationNs: r(durationNs, 2),
    solventIonicStrengthM: r(solventIonicStrengthM, 3),
    meltingMidpointK: r(tmEff, 2),
    unbindingThresholdA: MD_UNBINDING_RMSD_A,
    initialDeltaGKcalMol: r(baseDg, 3),
    meanBackboneRmsdA,
    maxBackboneRmsdA,
    meanLigandRmsdA,
    maxLigandRmsdA,
    finalLigandRmsdA,
    meanMmgbsaKcalMol,
    finalMmgbsaKcalMol,
    meanHbondOccupancyPct,
    ligandUnbound,
    unbindingTimeNs,
    residenceStabilityScore,
    stabilityClass,
    frames,
  };
}

function singleOralDoseConcentrationNm(
  tauH: number,
  doseNmol: number,
  bioavailabilityF: number,
  vdLiters: number,
  kaPerH: number,
  kePerH: number,
): number {
  if (tauH <= 0.0) return 0.0;
  const scale = (bioavailabilityF * doseNmol) / vdLiters;
  if (Math.abs(kaPerH - kePerH) < 1e-4) {
    return Math.max(0.0, scale * kePerH * tauH * Math.exp(-kePerH * tauH));
  }
  return Math.max(
    0.0,
    scale * (kaPerH / (kaPerH - kePerH)) * (Math.exp(-kePerH * tauH) - Math.exp(-kaPerH * tauH)),
  );
}

export function simulatePkpdDosing(params: PkpdSimulateParams = {}): PkpdSimulateResult {
  const {
    targetId = "egfr-kinase",
    ligandId = "osimertinib",
    doseMg = 80.0,
    bioavailabilityF = 0.7,
    halfLifeH = 16.0,
    vdLiters = 250.0,
    dosingIntervalH = 24.0,
    kaPerH = 1.2,
    durationH = 72.0,
    ic50Nm = null,
    toxicCmaxNm = 1000.0,
    steps = 145,
  } = params;

  if (!TARGETS_SPEC[targetId]) {
    throw new Error(`Unknown target_id: ${targetId}`);
  }
  if (!LIGANDS_SPEC[ligandId]) {
    throw new Error(`Unknown ligand_id: ${ligandId}`);
  }
  if (doseMg <= 0.0) throw new Error("dose_mg must be > 0");
  if (!(bioavailabilityF > 0.0 && bioavailabilityF <= 1.0)) {
    throw new Error("bioavailability_f must be in (0, 1]");
  }
  if (halfLifeH <= 0.0) throw new Error("half_life_h must be > 0");
  if (vdLiters <= 0.0) throw new Error("vd_liters must be > 0");
  if (dosingIntervalH <= 0.0) throw new Error("dosing_interval_h must be > 0");
  if (kaPerH <= 0.0) throw new Error("ka_per_h must be > 0");
  if (toxicCmaxNm <= 0.0) throw new Error("toxic_cmax_nm must be > 0");
  if (steps < 10) throw new Error("steps must be >= 10");

  const ligand = LIGANDS_SPEC[ligandId];
  const docking = evaluateDocking({ targetId, ligandId });
  const dockingKdNm = docking.kdNm;

  const effectiveIc50Nm =
    ic50Nm !== null && ic50Nm !== undefined
      ? Number(ic50Nm)
      : r(Math.max(15.0, Math.min(5000.0, dockingKdNm * 25.0)), 2);
  if (effectiveIc50Nm <= 0.0) throw new Error("ic50_nm must be > 0");

  const mw = ligand.molecularWeight;
  const doseNmol = (doseMg / mw) * 1e6;
  const kePerH = Math.LN2 / halfLifeH;
  const clearanceLPerH = kePerH * vdLiters;

  const doseTimesH: number[] = [];
  let tAdmin = 0.0;
  while (tAdmin < durationH - 1e-9) {
    doseTimesH.push(r(tAdmin, 2));
    tAdmin += dosingIntervalH;
  }

  const dtH = durationH / (steps - 1);
  const curve: PkpdCurvePoint[] = [];
  let cMaxNm = 0.0;
  let tMaxH = 0.0;
  let aucNmH = 0.0;
  let aboveIc50Steps = 0;
  let inWindowSteps = 0;
  let aboveToxicSteps = 0;
  let occSum = 0.0;
  let prevC = 0.0;

  for (let idx = 0; idx < steps; idx++) {
    const tH = idx * dtH;
    let cNm = 0.0;
    for (const td of doseTimesH) {
      if (tH >= td) {
        cNm += singleOralDoseConcentrationNm(
          tH - td,
          doseNmol,
          bioavailabilityF,
          vdLiters,
          kaPerH,
          kePerH,
        );
      }
    }

    if (idx > 0) {
      aucNmH += 0.5 * (prevC + cNm) * dtH;
    }
    prevC = cNm;

    if (cNm > cMaxNm) {
      cMaxNm = cNm;
      tMaxH = tH;
    }

    const occupancyPct = cNm > 0.0 ? (100.0 * cNm) / (effectiveIc50Nm + cNm) : 0.0;
    const aboveIc50 = cNm >= effectiveIc50Nm;
    const aboveToxic = cNm > toxicCmaxNm;
    const inWindow = aboveIc50 && !aboveToxic;

    if (idx > 0) {
      if (aboveIc50) aboveIc50Steps++;
      if (inWindow) inWindowSteps++;
      if (aboveToxic) aboveToxicSteps++;
      occSum += occupancyPct;
    }

    curve.push({
      timeH: r(tH, 2),
      concentrationNm: r(cNm, 2),
      targetOccupancyPct: r(occupancyPct, 1),
      inWindow,
      aboveToxic,
    });
  }

  const evalSteps = Math.max(1, steps - 1);
  const timeAboveIc50H = r(aboveIc50Steps * dtH, 2);
  const timeAboveIc50Pct = r((100.0 * aboveIc50Steps) / evalSteps, 1);
  const timeInWindowH = r(inWindowSteps * dtH, 2);
  const timeInWindowPct = r((100.0 * inWindowSteps) / evalSteps, 1);
  const timeAboveToxicH = r(aboveToxicSteps * dtH, 2);
  const meanTargetOccupancyPct = r(occSum / evalSteps, 1);
  const cTroughEndNm = curve[curve.length - 1].concentrationNm;
  const toxicBreach = cMaxNm > toxicCmaxNm;
  const therapeuticIndexRatio = r(toxicCmaxNm / effectiveIc50Nm, 2);

  const dosingStatus: PkpdDosingStatus = toxicBreach
    ? "TOXICITY_BREACH"
    : timeInWindowPct >= 75.0
      ? "THERAPEUTIC_WINDOW_LOCK"
      : timeAboveIc50Pct >= 35.0
        ? "PARTIAL_COVERAGE"
        : "SUBTHERAPEUTIC";

  return {
    targetId,
    ligandId,
    ligandName: ligand.name,
    molecularWeight: mw,
    parameters: {
      doseMg: r(doseMg, 2),
      bioavailabilityF: r(bioavailabilityF, 3),
      halfLifeH: r(halfLifeH, 2),
      vdLiters: r(vdLiters, 2),
      dosingIntervalH: r(dosingIntervalH, 2),
      kaPerH: r(kaPerH, 3),
      durationH: r(durationH, 2),
      ic50Nm: r(effectiveIc50Nm, 2),
      toxicCmaxNm: r(toxicCmaxNm, 2),
    },
    dockingKdNm: r(dockingKdNm, 4),
    kePerH: r(kePerH, 4),
    clearanceLPerH: r(clearanceLPerH, 3),
    doseTimesH,
    cMaxNm: r(cMaxNm, 2),
    tMaxH: r(tMaxH, 2),
    cTroughEndNm,
    auc0ToEndNmH: r(aucNmH, 1),
    timeAboveIc50H,
    timeAboveIc50Pct,
    timeInWindowH,
    timeInWindowPct,
    timeAboveToxicH,
    meanTargetOccupancyPct,
    therapeuticIndexRatio,
    toxicBreach,
    dosingStatus,
    curve,
  };
}

// ---------------------------------------------------------------------------
// v3.0 Inverse-Folding (ProteinMPNN-Style) & Biologic Developability Engine
// ---------------------------------------------------------------------------

export function computeNetCharge(sequence: string, ph = 7.4): number {
  const seq = sequence.trim().toUpperCase();
  if (!seq) return 0.0;
  let pos = 1.0 / (1.0 + 10.0 ** (ph - 8.6));
  let neg = 1.0 / (1.0 + 10.0 ** (3.6 - ph));
  for (let i = 0; i < seq.length; i++) {
    const aa = seq[i];
    if (aa === "K") pos += 1.0 / (1.0 + 10.0 ** (ph - 10.8));
    else if (aa === "R") pos += 1.0 / (1.0 + 10.0 ** (ph - 12.5));
    else if (aa === "H") pos += 1.0 / (1.0 + 10.0 ** (ph - 6.0));
    else if (aa === "D") neg += 1.0 / (1.0 + 10.0 ** (3.9 - ph));
    else if (aa === "E") neg += 1.0 / (1.0 + 10.0 ** (4.1 - ph));
    else if (aa === "C") neg += 1.0 / (1.0 + 10.0 ** (8.5 - ph));
    else if (aa === "Y") neg += 1.0 / (1.0 + 10.0 ** (10.1 - ph));
  }
  return r(pos - neg, 4);
}

export function computeIsoelectricPoint(sequence: string): number {
  const seq = sequence.trim().toUpperCase();
  if (!seq) return 7.0;
  let lo = 0.0;
  let hi = 14.0;
  for (let step = 0; step < 40; step++) {
    const mid = 0.5 * (lo + hi);
    if (computeNetCharge(seq, mid) > 0.0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return r(0.5 * (lo + hi), 3);
}

function kyteDoolittleWindow7(sequence: string): number[] {
  const n = sequence.length;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - 3);
    const end = Math.min(n, i + 4);
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += AMINO_ACIDS[sequence[j]].hydropathy;
    }
    out.push(r(sum / (end - start), 3));
  }
  return out;
}

function detectAggregationPatches(
  residues: ResidueNode[],
  sequence: string,
  kd7: number[],
  threshold = AGGREGATION_KD_THRESHOLD,
): AggregationPatch[] {
  const patches: AggregationPatch[] = [];
  const n = sequence.length;
  let i = 0;
  while (i < n) {
    if (kd7[i] >= threshold) {
      const start = i;
      let peak = kd7[i];
      while (i < n && kd7[i] >= threshold) {
        if (kd7[i] > peak) peak = kd7[i];
        i++;
      }
      const end = i - 1;
      patches.push({
        startIndex: start,
        endIndex: end,
        startResSeq: residues[start].resSeq,
        endResSeq: residues[end].resSeq,
        length: end - start + 1,
        peakHydropathy: r(peak, 3),
        sequenceSlice: sequence.slice(start, end + 1),
      });
    } else {
      i++;
    }
  }
  return patches;
}

function siteDeterministicQuantile(designSeed: number, idx: number, resSeq: number): number {
  const raw = (designSeed * 7919 + (idx + 1) * 104729 + resSeq * 65537) % 1000003;
  return raw / 1000003.0;
}

export function evaluateInverseFolding(params: InverseFoldParams = {}): InverseFoldResult {
  const {
    targetId = "egfr-kinase",
    samplingTemperature = 0.25,
    optimizeSurfaceSolubility = false,
    preservePocketAnchors = true,
    designSeed = 42,
  } = params;

  if (!TARGETS_SPEC[targetId]) {
    throw new Error(`Unknown target_id: ${targetId}`);
  }
  if (!(samplingTemperature >= 0.1 && samplingTemperature <= 1.0)) {
    throw new Error("sampling_temperature must be in [0.10, 1.00]");
  }

  const structure = generateProteinStructure(targetId);
  const residues = structure.residues;
  const wtSequence = residues.map((res) => res.aa).join("");
  const wtKd7 = kyteDoolittleWindow7(wtSequence);
  const wtPatches = detectAggregationPatches(residues, wtSequence, wtKd7);

  const designedChars: string[] = [];
  const perResidue: InverseFoldResidueTelemetry[] = [];
  let entropySum = 0.0;
  let recoveredCount = 0;
  let mutatedCount = 0;

  const loopTurnBonusSet = new Set(["G", "S", "N", "D", "P"]);
  const solubleGatekeeperSet = new Set(["E", "K", "D", "Q"]);

  for (let idx = 0; idx < residues.length; idx++) {
    const res = residues[idx];
    const wtAa = res.aa;
    const wtProps = AMINO_ACIDS[wtAa];
    const burial = res.burial;
    const ss = res.secondaryStructure;
    const isPocket = res.isPocketAnchor;
    const inWtAggPatch = wtKd7[idx] >= AGGREGATION_KD_THRESHOLD;

    const surfacePatchRedesign =
      optimizeSurfaceSolubility &&
      !isPocket &&
      ((inWtAggPatch && wtProps.hydropathy >= 1.5 && (idx % 2 === 0 || wtKd7[idx] >= 1.85)) ||
        (burial < 0.65 && wtProps.hydropathy >= 2.0));

    const logits: { aa: string; logit: number; aaIdx: number }[] = [];
    for (let aaIdx = 0; aaIdx < CANONICAL_AA_ORDER.length; aaIdx++) {
      const aa = CANONICAL_AA_ORDER[aaIdx];
      const cand = AMINO_ACIDS[aa];
      let nativeBonus = 0.0;
      if (surfacePatchRedesign) {
        nativeBonus = aa === wtAa ? 0.15 : 0.0;
      } else {
        nativeBonus = aa === wtAa ? 1.35 : 0.0;
        if (isPocket && preservePocketAnchors && aa === wtAa) {
          nativeBonus += 2.4;
        }
      }

      let ssScore: number;
      if (ss === "HELIX") {
        ssScore = -0.95 * cand.helixPropensity;
      } else if (ss === "SHEET") {
        ssScore = -0.95 * cand.betaPropensity;
      } else {
        ssScore = -0.2 * cand.helixPropensity + (loopTurnBonusSet.has(aa) ? 0.35 : 0.0);
      }

      let hydroScore: number;
      let solBonus: number;
      let volScore: number;
      if (surfacePatchRedesign) {
        hydroScore = -0.55 * Math.abs(cand.hydropathy - -3.4);
        solBonus = solubleGatekeeperSet.has(aa) ? 1.65 : cand.hydropathy > 1.0 ? -1.8 : 0.0;
        volScore = -0.004 * Math.abs(cand.volume - wtProps.volume);
      } else {
        const targetHydro = wtProps.hydropathy * 0.7 + (burial >= 0.72 ? 1.2 : -0.6);
        hydroScore = -0.24 * Math.abs(cand.hydropathy - targetHydro);
        solBonus = 0.0;
        volScore = -0.011 * burial * Math.abs(cand.volume - wtProps.volume);
      }

      logits.push({
        aa,
        logit: nativeBonus + ssScore + hydroScore + volScore + solBonus,
        aaIdx,
      });
    }

    const maxLogit = Math.max(...logits.map((item) => item.logit));
    const expWeights = logits.map((item) => ({
      aa: item.aa,
      w: Math.exp((item.logit - maxLogit) / samplingTemperature),
      aaIdx: item.aaIdx,
    }));
    const zSum = expWeights.reduce((acc, item) => acc + item.w, 0);
    const probs = expWeights.map((item) => ({
      aa: item.aa,
      p: item.w / zSum,
      aaIdx: item.aaIdx,
    }));

    const hBits = -probs.reduce((acc, item) => acc + item.p * Math.log2(Math.max(item.p, 1e-12)), 0);
    entropySum += hBits;

    const probsSorted = [...probs].sort((a, b) => (b.p !== a.p ? b.p - a.p : a.aaIdx - b.aaIdx));
    let chosenAa = probsSorted[0].aa;
    let chosenProb = probsSorted[0].p;

    if (isPocket && preservePocketAnchors) {
      chosenAa = wtAa;
      chosenProb = probs.find((item) => item.aa === wtAa)?.p ?? probsSorted[0].p;
    } else {
      const q = siteDeterministicQuantile(designSeed, idx, res.resSeq);
      let cum = 0.0;
      for (const item of probsSorted) {
        cum += item.p;
        if (q <= cum) {
          chosenAa = item.aa;
          chosenProb = item.p;
          break;
        }
      }
    }

    const isRecovered = chosenAa === wtAa;
    if (isRecovered) recoveredCount++;
    else mutatedCount++;
    designedChars.push(chosenAa);

    perResidue.push({
      index: idx,
      resSeq: res.resSeq,
      wildTypeAa: wtAa,
      designedAa: chosenAa,
      mutated: !isRecovered,
      isPocketAnchor: isPocket,
      secondaryStructure: ss,
      shannonEntropyBits: r(hBits, 3),
      chosenProbability: r(chosenProb, 4),
      wtHydropathy7: wtKd7[idx],
      designedHydropathy7: 0.0,
      inAggregationPatch: false,
    });
  }

  const designedSequence = designedChars.join("");
  const designedKd7 = kyteDoolittleWindow7(designedSequence);
  const designedPatches = detectAggregationPatches(residues, designedSequence, designedKd7);

  let aggResCount = 0;
  const wtAggResCount = wtKd7.filter((v) => v >= AGGREGATION_KD_THRESHOLD).length;
  for (let idx = 0; idx < perResidue.length; idx++) {
    const val = designedKd7[idx];
    perResidue[idx].designedHydropathy7 = val;
    const isAgg = val >= AGGREGATION_KD_THRESHOLD;
    perResidue[idx].inAggregationPatch = isAgg;
    if (isAgg) aggResCount++;
  }

  const nRes = residues.length;
  const sequenceRecoveryPct = r((100.0 * recoveredCount) / nRes, 1);
  const meanShannonEntropyBits = r(entropySum / nRes, 3);
  const perplexity = r(2.0 ** meanShannonEntropyBits, 3);

  const wtGravyScore = r(
    wtSequence.split("").reduce((acc, aa) => acc + AMINO_ACIDS[aa].hydropathy, 0) / nRes,
    3,
  );
  const designedGravyScore = r(
    designedSequence.split("").reduce((acc, aa) => acc + AMINO_ACIDS[aa].hydropathy, 0) / nRes,
    3,
  );

  const wtIsoelectricPointPi = computeIsoelectricPoint(wtSequence);
  const isoelectricPointPi = computeIsoelectricPoint(designedSequence);
  const wtNetChargePh74 = computeNetCharge(wtSequence, 7.4);
  const netChargePh74 = computeNetCharge(designedSequence, 7.4);

  const maxHydropathy7 = designedKd7.length ? r(Math.max(...designedKd7), 3) : 0.0;
  const wtMaxHydropathy7 = wtKd7.length ? r(Math.max(...wtKd7), 3) : 0.0;
  const piMargin = Math.abs(isoelectricPointPi - 7.4);

  const patchPenalty =
    aggResCount * 4.5 + Math.max(0.0, maxHydropathy7 - AGGREGATION_KD_THRESHOLD) * 12.0;
  const piPenalty = piMargin < 0.6 ? 18.0 : piMargin < 1.2 ? 8.0 : 0.0;
  const gravyPenalty = Math.max(0.0, designedGravyScore + 0.15) * 18.0;
  const developabilityScore = r(
    Math.max(5.0, Math.min(100.0, 100.0 - patchPenalty - piPenalty - gravyPenalty)),
    1,
  );

  const solubilityRiskGrade: SolubilityRiskGrade =
    aggResCount === 0 && developabilityScore >= 78.0
      ? "LOW_RISK_OPTIMAL"
      : developabilityScore >= 52.0
        ? "MODERATE_RISK"
        : "HIGH_AGGREGATION_RISK";

  const pdbId = structure.pdbId;
  const modeTag = optimizeSurfaceSolubility ? "THERMOSTABLE_SOLUBLE" : "BACKBONE_MPNN";
  const fastaText =
    `>${pdbId}_WT|${structure.targetId}|len=${nRes}|pI=${wtIsoelectricPointPi.toFixed(2)}|GRAVY=${wtGravyScore.toFixed(3)}|agg_res=${wtAggResCount}\n` +
    `${wtSequence}\n` +
    `>${pdbId}_${modeTag}|T=${samplingTemperature.toFixed(2)}|recovery=${sequenceRecoveryPct.toFixed(1)}%|pI=${isoelectricPointPi.toFixed(2)}|GRAVY=${designedGravyScore.toFixed(3)}|agg_res=${aggResCount}\n` +
    `${designedSequence}\n`;

  return {
    targetId,
    pdbId,
    targetName: structure.name,
    samplingTemperature: r(samplingTemperature, 2),
    optimizeSurfaceSolubility,
    preservePocketAnchors,
    designSeed,
    residueCount: nRes,
    wildTypeSequence: wtSequence,
    designedSequence,
    sequenceRecoveryPct,
    mutationCount: mutatedCount,
    meanShannonEntropyBits,
    perplexity,
    aggregationThreshold: AGGREGATION_KD_THRESHOLD,
    wtGravyScore,
    designedGravyScore,
    wtIsoelectricPointPi,
    isoelectricPointPi,
    wtNetChargePh74,
    netChargePh74,
    wtMaxHydropathy7,
    maxHydropathy7,
    wtAggregationResidueCount: wtAggResCount,
    aggregationResidueCount: aggResCount,
    wtAggregationPatches: wtPatches,
    aggregationPatches: designedPatches,
    developabilityScore,
    solubilityRiskGrade,
    fastaText,
    residues: perResidue,
  };
}

// ---------------------------------------------------------------------------
// Wave 11: TM-Score Structural Confidence, Hydrophobic Core SASA & APBS Field
// ---------------------------------------------------------------------------

export const MAX_ASA_TIEN_2013: Readonly<Record<string, number>> = {
  A: 129.0,
  R: 274.0,
  N: 195.0,
  D: 193.0,
  C: 167.0,
  Q: 225.0,
  E: 223.0,
  G: 104.0,
  H: 224.0,
  I: 197.0,
  L: 201.0,
  K: 236.0,
  M: 224.0,
  F: 240.0,
  P: 159.0,
  S: 155.0,
  T: 172.0,
  W: 285.0,
  Y: 263.0,
  V: 174.0,
};

export const APBS_BJERRUM_WATER_A = 7.135;

export function residueTitratedCharge(aa: string, ph: number): number {
  const code = aa.trim().toUpperCase();
  const props = AMINO_ACIDS[code];
  if (!props) return 0.0;
  if ((code === "D" || code === "E" || code === "C" || code === "Y") && props.pka !== null) {
    return -1.0 / (1.0 + 10.0 ** (props.pka - ph));
  }
  if ((code === "K" || code === "R" || code === "H") && props.pka !== null) {
    return 1.0 / (1.0 + 10.0 ** (ph - props.pka));
  }
  if (code === "N" || code === "Q" || code === "S" || code === "T") {
    return -0.08;
  }
  return 0.0;
}

export function evaluateApbsPotentialFromResidues(
  residues: readonly ResidueNode[],
  x: number,
  y: number,
  z: number,
  ph = 7.4,
  ionicStrengthM = 0.15,
  activeMutation?: ActiveMutationSpec | null,
): number {
  const kappa = Math.sqrt(Math.max(ionicStrengthM, 0.001)) / 3.04;
  const mutCode = activeMutation?.mutantAa ? activeMutation.mutantAa.trim().toUpperCase() : null;
  let phiTotal = 0.0;
  for (let i = 0; i < residues.length; i++) {
    const res = residues[i];
    const aa =
      activeMutation && res.resSeq === activeMutation.resSeq && mutCode && AMINO_ACIDS[mutCode]
        ? mutCode
        : res.aa;
    const q = residueTitratedCharge(aa, ph);
    if (Math.abs(q) < 1e-6) continue;
    const dx = x - res.sidechainX;
    const dy = y - res.sidechainY;
    const dz = z - res.sidechainZ;
    const rEff = Math.sqrt(dx * dx + dy * dy + dz * dz + 2.25);
    phiTotal += (APBS_BJERRUM_WATER_A * q * Math.exp(-kappa * rEff)) / rEff;
  }
  return r(Math.max(-12.0, Math.min(12.0, phiTotal)), 4);
}

export function evaluateApbsPotential(
  targetId: string,
  x: number,
  y: number,
  z: number,
  ph = 7.4,
  ionicStrengthM = 0.15,
  activeMutation?: ActiveMutationSpec | null,
): number {
  const structure = generateProteinStructure(targetId);
  return evaluateApbsPotentialFromResidues(
    structure.residues,
    x,
    y,
    z,
    ph,
    ionicStrengthM,
    activeMutation,
  );
}

export function applyPointMutationToStructure(
  structure: ProteinStructure,
  activeMutation?: ActiveMutationSpec | null,
): ProteinStructure {
  if (!activeMutation) return structure;
  const mutCode = activeMutation.mutantAa.trim().toUpperCase();
  const mutProps = AMINO_ACIDS[mutCode];
  if (!mutProps) return structure;
  const targetRes = structure.residues.find((res) => res.resSeq === activeMutation.resSeq);
  if (!targetRes || targetRes.aa === mutCode) return structure;

  const wtProps = AMINO_ACIDS[targetRes.aa];
  const volDiff = mutProps.volume - wtProps.volume;
  const mutLabel = `${wtProps.code1}${targetRes.resSeq}${mutProps.code1}`;

  const clonedResidues = structure.residues.map((res) => {
    if (res.resSeq !== activeMutation.resSeq) return res;
    let sx = res.sidechainX;
    let sy = res.sidechainY;
    let sz = res.sidechainZ;
    if (res.isPocketAnchor && volDiff > 25.0) {
      const inwardShift = Math.min(1.65, 0.028 * volDiff);
      const distOrigin = Math.max(Math.hypot(sx, sy, sz), 1e-6);
      const scale = Math.max(0.35, (distOrigin - inwardShift) / distOrigin);
      sx = r(sx * scale, 3);
      sy = r(sy * scale, 3);
      sz = r(sz * scale, 3);
    }
    return {
      ...res,
      aa: mutProps.code1,
      code3: mutProps.code3,
      name: mutProps.name,
      interactionRole: mutProps.role,
      pocketLabel: res.isPocketAnchor ? `${mutProps.code3}${res.resSeq} (${mutLabel})` : res.pocketLabel,
      sidechainX: sx,
      sidechainY: sy,
      sidechainZ: sz,
    };
  });

  return { ...structure, residues: clonedResidues };
}

export function computeStructuralMetrics(
  targetId: string,
  activeMutation?: ActiveMutationSpec | null,
): StructuralMetricsResult {
  const structure = generateProteinStructure(targetId);
  const residues = structure.residues;
  const nRes = residues.length;

  let mutCode: string | null = null;
  let mutDdgFold = 0.0;
  let activeMutationCode: string | null = null;
  if (activeMutation && activeMutation.mutantAa) {
    const candidate = activeMutation.mutantAa.trim().toUpperCase();
    if (AMINO_ACIDS[candidate]) {
      const mutScan = scanPointMutation(targetId, activeMutation.resSeq, candidate);
      if (mutScan.wildTypeAa !== mutScan.mutantAa) {
        mutCode = candidate;
        mutDdgFold = mutScan.deltaDeltaGFold;
        activeMutationCode = mutScan.mutationCode;
      }
    }
  }

  const helixDists: number[] = [];
  const sheetDists: number[] = [];
  for (let idx = 0; idx < nRes - 1; idx++) {
    const r0 = residues[idx];
    const r1 = residues[idx + 1];
    if (r0.segmentName === r1.segmentName) {
      const d = vDist([r0.x, r0.y, r0.z], [r1.x, r1.y, r1.z]);
      if (r0.secondaryStructure === "HELIX") helixDists.push(d);
      else if (r0.secondaryStructure === "SHEET") sheetDists.push(d);
    }
  }

  const helixMeanCaDistA = helixDists.length
    ? r(helixDists.reduce((a, b) => a + b, 0) / helixDists.length, 3)
    : 0.0;
  const sheetMeanCaDistA = sheetDists.length
    ? r(sheetDists.reduce((a, b) => a + b, 0) / sheetDists.length, 3)
    : 0.0;

  const d0 = Math.max(0.5, 1.24 * Math.max(nRes - 15, 1) ** (1.0 / 3.0) - 1.8);
  let tmSum = 0.0;
  let totalSasa = 0.0;
  let hydrophobicSasa = 0.0;
  let polarSasa = 0.0;
  let buriedHydrophobic = 0.0;
  let totalHydrophobicMax = 0.0;

  for (const res of residues) {
    const isMutSite = mutCode !== null && activeMutation !== undefined && activeMutation !== null && res.resSeq === activeMutation.resSeq;
    const aa = isMutSite && mutCode ? mutCode : res.aa;
    const props = AMINO_ACIDS[aa];
    let di = 0.25 + 6.5 * ((100.0 - res.plddt) / 100.0) ** 1.65;
    if (isMutSite && mutDdgFold > 0.0) {
      di += mutDdgFold * 0.35;
    }
    tmSum += 1.0 / (1.0 + (di / d0) ** 2);

    const maxAsa = MAX_ASA_TIEN_2013[aa];
    const exposedFrac = Math.max(0.05, Math.min(1.0, 1.0 - res.burial));
    const resSasa = maxAsa * exposedFrac;
    const resBuried = maxAsa * (1.0 - exposedFrac);
    totalSasa += resSasa;
    if (props.hydropathy > 0.0) {
      hydrophobicSasa += resSasa;
      buriedHydrophobic += resBuried;
      totalHydrophobicMax += maxAsa;
    } else {
      polarSasa += resSasa;
    }
  }

  const tmScore = r(tmSum / nRes, 4);
  const coreBurialPct = r((100.0 * buriedHydrophobic) / Math.max(totalHydrophobicMax, 1.0), 2);

  return {
    targetId,
    residueCount: nRes,
    meanPlddt: structure.meanPlddt,
    tmScore,
    d0ScaleA: r(d0, 4),
    helixMeanCaDistA,
    sheetMeanCaDistA,
    totalSasaA2: r(totalSasa, 2),
    hydrophobicSasaA2: r(hydrophobicSasa, 2),
    polarSasaA2: r(polarSasa, 2),
    buriedHydrophobicCoreA2: r(buriedHydrophobic, 2),
    hydrophobicCoreBurialPct: coreBurialPct,
    ramachandranFavoredPct: structure.ramachandranSummary.favoredPct,
    activeMutationCode,
  };
}

