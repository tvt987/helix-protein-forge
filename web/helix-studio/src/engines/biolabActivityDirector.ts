/**
 * Pure TypeScript Choreography Director for the Helix Protein Forge
 * Wave 21A Context-Authentic Nanoscale Cryo-EM Stage.
 *
 * Drives 4 interactive nanoscale biophysics choreography phases with deterministic
 * easing, smooth phase transitions, optional auto-cycle orchestration, and live
 * steric clash / T790M resistance recoil response across non-human cryo-EM instruments:
 *   - Articulated Cryo-EM Atomic-Force Scanning Probe & Magnetic Optical-Tweezers Ring
 *   - Autonomous Molecular Chaperone Nanocarrier / Docking Escort Ring
 *   - Emerald H-Bond Bridge Locks & EGFR Pocket Stability Crown
 */

export type BiolabPhaseId =
  | 'CRYO_SCAN'
  | 'LIGAND_DOCK'
  | 'HBOND_LOCK'
  | 'LEAD_VALIDATED';

export interface BiolabPhaseSpec {
  readonly id: BiolabPhaseId;
  readonly index: number;
  readonly stepCode: string;
  readonly durationSec: number;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly statusEn: string;
  readonly statusVi: string;
  readonly accentHex: string;
}

export interface BiolabDirectorState {
  readonly phase: BiolabPhaseId;
  readonly phaseElapsedSec: number;
  readonly totalElapsedSec: number;
  readonly autoCycle: boolean;
  readonly transitionProgress: number;
  readonly cycleCount: number;
}

export interface BiolabChoreographyContext {
  readonly isStericClash?: boolean;
  readonly hasResistanceMutation?: boolean;
}

export interface BiolabChoreographyFrame {
  readonly phase: BiolabPhaseId;
  readonly phaseIndex: number;
  readonly phaseProgress: number;
  readonly transitionProgress: number;
  /** 0..1 intensity of Cryo-EM electron-tomography beam cone & iridescent scan plane */
  readonly scanConeIntensity: number;
  /** World-Y coordinate of horizontal Cryo-EM tomography scan plane & AFM Z-carriage */
  readonly scanRingY: number;
  /** 0..1 radial extension of articulated sapphire-titanium AFM scanning probe arm */
  readonly afmArmReach: number;
  /** Precision pitch angle (rad) of AFM piezo emitter head tracking the binding pocket */
  readonly afmCantileverPitch: number;
  /** 0..1 intensity of calibrated AFM laser-interferometer alignment beam */
  readonly afmBeamIntensity: number;
  /** Radial aperture multiplier (0.62..1.12) of Magnetic Optical-Tweezers Ring */
  readonly tweezersApertureScale: number;
  /** 0..1 parametric position of Molecular Chaperone Nanocarrier along guidance curve */
  readonly ligandDockT: number;
  /** 0..1 closure of nanocarrier's 3 molecular-tweezers pincer prongs (1=clasped, 0=open) */
  readonly chaperoneGrip: number;
  /** 0..1 recoil & steric warning response on Clash / T790M gatekeeper resistance */
  readonly recoilIntensity: number;
  /** 0..1 visibility & pulse intensity of curved electrostatic guidance funnel */
  readonly guidanceArcIntensity: number;
  /** 0..1 illumination of emerald H-bond bridge locks & pocket phase-lock rings */
  readonly hbondLockIntensity: number;
  /** 0..1 illumination of emerald stability crown halo & validation deck ring */
  readonly validationHaloIntensity: number;
  /** Active phase or clash-coded accent hex color for nanoscale cryo-EM instruments */
  readonly instrumentAccentHex: string;
}

export const BIOLAB_PHASES: readonly BiolabPhaseSpec[] = [
  {
    id: 'CRYO_SCAN',
    index: 0,
    stepCode: '01',
    durationSec: 6.5,
    labelEn: 'Cryo-EM Probe',
    labelVi: 'Đầu Dò Cryo-EM',
    statusEn: 'Atomic-force gantry sweeping 2.1 A electron-tomography plane across EGFR ribbon',
    statusVi: 'Cần quét lực nguyên tử chiếu mặt cắt Cryo-EM 2.1 A dọc dải xoắn EGFR',
    accentHex: '#0284c7',
  },
  {
    id: 'LIGAND_DOCK',
    index: 1,
    stepCode: '02',
    durationSec: 6.5,
    labelEn: 'Tweezers Dock',
    labelVi: 'Kẹp Quang Học',
    statusEn: 'Molecular chaperone tweezers guiding Osimertinib into the Thr790 Gatekeeper pocket',
    statusVi: 'Kẹp phân tử tự hành dẫn Osimertinib trượt vào túi cổng Thr790',
    accentHex: '#0d9488',
  },
  {
    id: 'HBOND_LOCK',
    index: 2,
    stepCode: '03',
    durationSec: 6.5,
    labelEn: 'H-Bond Bridges',
    labelVi: 'Cầu Liên Kết H',
    statusEn: 'Emerald hydrogen-bond bridges locking Thr790, Met793 & Lys745 pocket anchors',
    statusVi: 'Cầu liên kết hydro ngọc lục bảo khóa chặt mỏ neo Thr790, Met793 & Lys745',
    accentHex: '#d97706',
  },
  {
    id: 'LEAD_VALIDATED',
    index: 3,
    stepCode: '04',
    durationSec: 6.5,
    labelEn: 'EGFR Pocket',
    labelVi: 'Túi Gắn EGFR',
    statusEn: 'Nanomolar EGFR pocket complex verified by optical-tweezers ring and stability crown',
    statusVi: 'Phức hợp túi EGFR nanomolar được xác nhận bởi vòng kẹp quang học và hào quang ổn định',
    accentHex: '#059669',
  },
] as const;

export const BIOLAB_PHASE_ORDER: readonly BiolabPhaseId[] = BIOLAB_PHASES.map((p) => p.id);

const PHASE_LOOKUP: Record<BiolabPhaseId, BiolabPhaseSpec> = {
  CRYO_SCAN: BIOLAB_PHASES[0],
  LIGAND_DOCK: BIOLAB_PHASES[1],
  HBOND_LOCK: BIOLAB_PHASES[2],
  LEAD_VALIDATED: BIOLAB_PHASES[3],
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function getBiolabPhaseSpec(phase: BiolabPhaseId): BiolabPhaseSpec {
  return PHASE_LOOKUP[phase];
}

export function createBiolabDirectorState(
  initialPhase: BiolabPhaseId = 'CRYO_SCAN',
  autoCycle = true,
): BiolabDirectorState {
  return {
    phase: initialPhase,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    autoCycle,
    transitionProgress: 1,
    cycleCount: 0,
  };
}

export function selectBiolabPhase(
  state: BiolabDirectorState,
  phase: BiolabPhaseId,
  keepAutoCycle = false,
): BiolabDirectorState {
  if (state.phase === phase && !keepAutoCycle && !state.autoCycle) {
    return {
      ...state,
      phaseElapsedSec: 0,
      transitionProgress: 0.35,
    };
  }
  return {
    ...state,
    phase,
    phaseElapsedSec: 0,
    autoCycle: keepAutoCycle ? state.autoCycle : false,
    transitionProgress: 0.35,
  };
}

export function stepNextBiolabPhase(state: BiolabDirectorState): BiolabDirectorState {
  const currentIdx = PHASE_LOOKUP[state.phase].index;
  const nextIdx = (currentIdx + 1) % BIOLAB_PHASES.length;
  const wrapped = nextIdx === 0;
  return {
    ...state,
    phase: BIOLAB_PHASES[nextIdx].id,
    phaseElapsedSec: 0,
    transitionProgress: 0.2,
    cycleCount: state.cycleCount + (wrapped ? 1 : 0),
  };
}

export function toggleBiolabAutoCycle(
  state: BiolabDirectorState,
  enabled?: boolean,
): BiolabDirectorState {
  const nextAuto = typeof enabled === 'boolean' ? enabled : !state.autoCycle;
  return {
    ...state,
    autoCycle: nextAuto,
  };
}

export function advanceBiolabDirector(
  state: BiolabDirectorState,
  rawDtSec: number,
): BiolabDirectorState {
  const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(rawDtSec, 0.25) : 0;
  if (dt === 0) return state;

  const totalElapsedSec = state.totalElapsedSec + dt;
  const nextTransition = clamp01(state.transitionProgress + dt * 2.2);
  let phase = state.phase;
  let phaseElapsedSec = state.phaseElapsedSec + dt;
  let cycleCount = state.cycleCount;

  if (state.autoCycle) {
    const spec = PHASE_LOOKUP[phase];
    if (phaseElapsedSec >= spec.durationSec) {
      phaseElapsedSec -= spec.durationSec;
      const nextIdx = (spec.index + 1) % BIOLAB_PHASES.length;
      if (nextIdx === 0) {
        cycleCount += 1;
      }
      phase = BIOLAB_PHASES[nextIdx].id;
      return {
        phase,
        phaseElapsedSec,
        totalElapsedSec,
        autoCycle: true,
        transitionProgress: 0.25,
        cycleCount,
      };
    }
  } else {
    // Keep elapsed time smoothly bounded while looping ambient micro-motion
    const maxLoop = PHASE_LOOKUP[phase].durationSec * 4;
    if (phaseElapsedSec > maxLoop) {
      phaseElapsedSec -= PHASE_LOOKUP[phase].durationSec;
    }
  }

  return {
    phase,
    phaseElapsedSec,
    totalElapsedSec,
    autoCycle: state.autoCycle,
    transitionProgress: nextTransition,
    cycleCount,
  };
}

export function evaluateBiolabChoreography(
  state: BiolabDirectorState,
  context?: BiolabChoreographyContext,
): BiolabChoreographyFrame {
  const spec = PHASE_LOOKUP[state.phase];
  const t = state.totalElapsedSec;
  const localT = state.phaseElapsedSec;
  const phaseProgress = clamp01(localT / Math.max(0.1, spec.durationSec));
  const isClash = Boolean(context?.isStericClash);
  const hasResistance = Boolean(context?.hasResistanceMutation);

  let scanConeIntensity = 0.28;
  let scanRingY = 0.0;
  let afmArmReach = 0.65;
  let afmCantileverPitch = 0.0;
  let afmBeamIntensity = 0.58;
  let tweezersApertureScale = 0.96;
  let ligandDockT = 0.08;
  let chaperoneGrip = 0.85;
  let guidanceArcIntensity = 0.28;
  let hbondLockIntensity = 0.0;
  let validationHaloIntensity = 0.0;

  switch (state.phase) {
    case 'CRYO_SCAN': {
      scanConeIntensity = 0.88 + 0.1 * Math.sin(t * 3.1);
      // Smooth continuous vertical tomography plane sweep across EGFR kinase domain
      scanRingY = Math.sin(t * 1.35) * 6.8;
      afmArmReach = 0.68 + 0.14 * Math.cos(t * 1.35);
      afmCantileverPitch = -scanRingY * 0.032;
      afmBeamIntensity = 0.86 + 0.1 * Math.sin(t * 4.0);
      tweezersApertureScale = 0.98 + 0.06 * Math.sin(t * 2.0);
      // Chaperone nanocarrier poised prominently at magnetic launch aperture gripping Osimertinib
      ligandDockT = 0.07 + 0.025 * Math.sin(t * 1.9);
      chaperoneGrip = 0.9;
      guidanceArcIntensity = 0.45 + 0.12 * Math.sin(t * 2.4);
      hbondLockIntensity = 0.06;
      validationHaloIntensity = 0.0;
      break;
    }

    case 'LIGAND_DOCK': {
      scanConeIntensity = 0.56 + 0.08 * Math.sin(t * 2.6);
      // Scan plane & AFM carriage lock smoothly onto active Thr790 Gatekeeper cleft equator
      scanRingY = 0.25 + Math.sin(t * 2.0) * 0.95;
      afmArmReach = 0.92 + 0.05 * Math.sin(t * 2.4);
      afmCantileverPitch = -0.06 + Math.sin(t * 2.0) * 0.04;
      afmBeamIntensity = 0.95;
      // Optical tweezers constrict smoothly around Osimertinib entry path
      tweezersApertureScale = 0.74 + 0.05 * Math.sin(t * 3.0);
      // Fast-entry smooth electrostatic glide into Thr790 Gatekeeper pocket
      const fastGlide = 0.42 + 0.56 * (1 - Math.exp(-localT * 1.65));
      const hoverPulse = 0.02 * Math.sin(localT * 3.2);
      ligandDockT = clamp01(fastGlide + hoverPulse);
      // Molecular tweezers hold ligand firmly during transit, easing open on arrival
      chaperoneGrip = 0.86 - smoothstep(0.75, 0.98, ligandDockT) * 0.58;
      guidanceArcIntensity = 0.96;
      hbondLockIntensity = smoothstep(0.66, 0.98, ligandDockT) * 0.62;
      validationHaloIntensity = 0.08;
      break;
    }

    case 'HBOND_LOCK': {
      scanConeIntensity = 0.3 + 0.06 * Math.sin(t * 2.4);
      scanRingY = 0.22 + Math.sin(t * 2.6) * 0.42;
      afmArmReach = 0.84 + 0.04 * Math.sin(t * 2.8);
      afmCantileverPitch = -0.02 + Math.sin(t * 2.6) * 0.025;
      afmBeamIntensity = 0.74;
      tweezersApertureScale = 0.68 + 0.04 * Math.sin(t * 3.8);
      ligandDockT = 1.0;
      // Tweezers prongs open cleanly to release Osimertinib as emerald H-bonds snap locked
      chaperoneGrip = 0.06 + 0.04 * Math.sin(t * 3.4);
      guidanceArcIntensity = 0.34;
      hbondLockIntensity = 0.86 + 0.14 * Math.sin(t * 4.2);
      validationHaloIntensity = 0.32 + 0.1 * Math.sin(t * 2.5);
      break;
    }

    case 'LEAD_VALIDATED': {
      scanConeIntensity = 0.36 + 0.08 * Math.sin(t * 2.0);
      scanRingY = 0.15 + Math.sin(t * 1.5) * 0.35;
      afmArmReach = 0.72 + 0.04 * Math.sin(t * 1.8);
      afmCantileverPitch = 0.02;
      afmBeamIntensity = 0.56;
      tweezersApertureScale = 0.82 + 0.04 * Math.sin(t * 2.2);
      ligandDockT = 1.0;
      chaperoneGrip = 0.04;
      guidanceArcIntensity = 0.22;
      hbondLockIntensity = 0.74 + 0.12 * Math.sin(t * 2.6);
      validationHaloIntensity = 0.92 + 0.08 * Math.sin(t * 2.8);
      break;
    }
  }

  // Live biophysical steric clash or gatekeeper resistance mutation (e.g. T790M) recoil!
  const recoilIntensity = isClash ? 1.0 : hasResistance ? 0.68 : 0.0;
  let instrumentAccentHex = spec.accentHex;

  if (recoilIntensity > 0) {
    const recoilPulse = 0.045 * Math.sin(t * 7.5);
    const maxAllowedT = isClash ? 0.34 : 0.52;
    if (ligandDockT > maxAllowedT) {
      ligandDockT = clamp01(maxAllowedT + recoilPulse);
    }
    // AFM cantilever retracts slightly for clearance; tweezers flare defensively open
    afmArmReach = Math.max(0.35, afmArmReach - recoilIntensity * 0.26);
    tweezersApertureScale = Math.min(1.12, tweezersApertureScale + recoilIntensity * 0.2);
    chaperoneGrip = Math.max(0.0, 0.18 - recoilIntensity * 0.18);
    guidanceArcIntensity = Math.max(guidanceArcIntensity, 0.72);
    hbondLockIntensity *= isClash ? 0.08 : 0.28;
    validationHaloIntensity = 0.0;
    instrumentAccentHex = '#e11d48';
  }

  return {
    phase: state.phase,
    phaseIndex: spec.index,
    phaseProgress,
    transitionProgress: state.transitionProgress,
    scanConeIntensity: clamp01(scanConeIntensity),
    scanRingY,
    afmArmReach: clamp01(afmArmReach),
    afmCantileverPitch,
    afmBeamIntensity: clamp01(afmBeamIntensity),
    tweezersApertureScale,
    ligandDockT,
    chaperoneGrip: clamp01(chaperoneGrip),
    recoilIntensity,
    guidanceArcIntensity: clamp01(guidanceArcIntensity),
    hbondLockIntensity: clamp01(hbondLockIntensity),
    validationHaloIntensity: clamp01(validationHaloIntensity),
    instrumentAccentHex,
  };
}
