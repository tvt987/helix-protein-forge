/**
 * Pure TypeScript Choreography Director for the Helix Protein Forge
 * Wave 18 Living Cryo-EM Biolab Stage.
 *
 * Drives 4 interactive structural-biology workflow phases with deterministic
 * easing, smooth phase transitions, and optional auto-cycle orchestration.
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

export interface BiolabChoreographyFrame {
  readonly phase: BiolabPhaseId;
  readonly phaseIndex: number;
  readonly phaseProgress: number;
  readonly transitionProgress: number;
  /** 0..1 intensity of vertical cyan Cryo-EM electron beam cone */
  readonly scanConeIntensity: number;
  /** World-Y coordinate of horizontal electron-density scanning ring */
  readonly scanRingY: number;
  /** 0..1 parametric position of sculpted ligand docking probe along guidance curve */
  readonly ligandDockT: number;
  /** 0..1 visibility & pulse intensity of curved electrostatic guidance trajectory */
  readonly guidanceArcIntensity: number;
  /** 0..1 illumination of golden-emerald H-bond lock arcs & pocket lock rings */
  readonly hbondLockIntensity: number;
  /** 0..1 illumination of emerald validation crown halo & workstation confirmation rim */
  readonly validationHaloIntensity: number;
  /** Scientist head pitch (rad, positive = slight nod down toward console/pocket) */
  readonly scientistHeadPitch: number;
  /** Scientist head yaw (rad, negative = looking toward protein, positive = console) */
  readonly scientistHeadYaw: number;
  /** Scientist right arm elevation pointing molecular stylus toward protein (rad) */
  readonly stylusRaiseRad: number;
  /** Scientist stylus laser beam intensity (0..1) */
  readonly stylusBeamIntensity: number;
  /** Scientist left hand console interaction cadence (0..1) */
  readonly consoleGesturePhase: number;
  /** Accent hex color for Cryo-EM console edge glow & status ring */
  readonly consoleAccentHex: string;
}

export const BIOLAB_PHASES: readonly BiolabPhaseSpec[] = [
  {
    id: 'CRYO_SCAN',
    index: 0,
    stepCode: '01',
    durationSec: 6.5,
    labelEn: 'Cryo-EM Scan',
    labelVi: 'Quét Kính Hiển Vi Cryo-EM',
    statusEn: 'Electron-density map scanning active cleft at 2.1 A resolution',
    statusVi: 'Đang quét bản đồ mật độ electron khe hoạt động ở độ phân giải 2.1 A',
    accentHex: '#0284c7',
  },
  {
    id: 'LIGAND_DOCK',
    index: 1,
    stepCode: '02',
    durationSec: 6.5,
    labelEn: 'Ligand Dock',
    labelVi: 'Gắn Phân Tử Thuốc',
    statusEn: 'Small-molecule lead gliding along electrostatic funnel into pocket',
    statusVi: 'Phân tử thuốc trượt theo quỹ đạo tĩnh điện vào túi gắn kết',
    accentHex: '#0d9488',
  },
  {
    id: 'HBOND_LOCK',
    index: 2,
    stepCode: '03',
    durationSec: 6.5,
    labelEn: 'H-Bond Lock',
    labelVi: 'Khóa Liên Kết Hydro',
    statusEn: 'Golden-emerald hydrogen-bond bridges locking active-site residues',
    statusVi: 'Cầu liên kết hydro vàng-ngọc lục bảo khóa chặt acid amin túi gắn',
    accentHex: '#d97706',
  },
  {
    id: 'LEAD_VALIDATED',
    index: 3,
    stepCode: '04',
    durationSec: 6.5,
    labelEn: 'Lead Validated',
    labelVi: 'Xác Nhận Ứng Viên Thuốc',
    statusEn: 'Nanomolar binding affinity and folded stability verified on console',
    statusVi: 'Đã xác nhận ái lực gắn kết nanomolar và độ bền cấu trúc gấp',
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
): BiolabChoreographyFrame {
  const spec = PHASE_LOOKUP[state.phase];
  const t = state.totalElapsedSec;
  const localT = state.phaseElapsedSec;
  const phaseProgress = clamp01(localT / Math.max(0.1, spec.durationSec));
  const breath = Math.sin(t * 2.1);
  const gentleWave = Math.sin(t * 1.35);

  let scanConeIntensity = 0.24;
  let scanRingY = 0.0;
  let ligandDockT = 0.08;
  let guidanceArcIntensity = 0.25;
  let hbondLockIntensity = 0.0;
  let validationHaloIntensity = 0.0;
  let scientistHeadPitch = 0.04 + breath * 0.03;
  let scientistHeadYaw = -0.18 + gentleWave * 0.14;
  let stylusRaiseRad = 0.62 + Math.sin(t * 1.7) * 0.08;
  let stylusBeamIntensity = 0.52;
  let consoleGesturePhase = (t * 0.65) % 1;

  switch (state.phase) {
    case 'CRYO_SCAN': {
      scanConeIntensity = 0.86 + 0.12 * Math.sin(t * 3.1);
      // Smooth continuous vertical density sweep through the folded protein
      scanRingY = Math.sin(t * 1.45) * 7.6;
      // Sculpted drug-candidate waits prominently near entry beacon, gently poised
      ligandDockT = 0.06 + 0.03 * Math.sin(t * 1.9);
      guidanceArcIntensity = 0.42 + 0.12 * Math.sin(t * 2.4);
      hbondLockIntensity = 0.06;
      validationHaloIntensity = 0.0;
      scientistHeadYaw = -0.12 + Math.sin(t * 0.95) * 0.22;
      scientistHeadPitch = 0.03 + Math.sin(t * 1.3) * 0.04;
      stylusRaiseRad = 0.68 + Math.sin(t * 1.8) * 0.12;
      stylusBeamIntensity = 0.72;
      consoleGesturePhase = (t * 0.85) % 1;
      break;
    }

    case 'LIGAND_DOCK': {
      scanConeIntensity = 0.54 + 0.08 * Math.sin(t * 2.6);
      // Scan ring locks around active binding pocket equator
      scanRingY = Math.sin(t * 2.1) * 1.25;
      // Fast-entry smooth glide so ligand visibly travels deep along the curved funnel quickly
      const fastGlide = 0.42 + 0.55 * (1 - Math.exp(-localT * 1.65));
      const hoverPulse = 0.025 * Math.sin(localT * 3.2);
      ligandDockT = clamp01(fastGlide + hoverPulse);
      guidanceArcIntensity = 0.95;
      hbondLockIntensity = smoothstep(0.68, 0.98, ligandDockT) * 0.55;
      validationHaloIntensity = 0.08;
      // Scientist leans gaze attentively toward the active pocket while guiding docking stylus
      scientistHeadYaw = -0.32 + Math.sin(t * 1.2) * 0.08;
      scientistHeadPitch = -0.04 + Math.sin(t * 2.0) * 0.04;
      stylusRaiseRad = 0.88 + Math.sin(t * 2.4) * 0.09;
      stylusBeamIntensity = 0.94;
      consoleGesturePhase = (t * 1.25) % 1;
      break;
    }

    case 'HBOND_LOCK': {
      scanConeIntensity = 0.28 + 0.06 * Math.sin(t * 2.4);
      scanRingY = 0.2 + Math.sin(t * 2.8) * 0.55;
      ligandDockT = 1.0;
      guidanceArcIntensity = 0.36;
      // Immediate bright golden-emerald lock ignition with lively harmonic pulses
      hbondLockIntensity = 0.82 + 0.18 * Math.sin(t * 4.2);
      validationHaloIntensity = 0.32 + 0.1 * Math.sin(t * 2.5);
      // Expressive affirming nod while inspecting glowing H-bond lock
      scientistHeadYaw = -0.22 + Math.sin(t * 0.9) * 0.1;
      scientistHeadPitch = 0.06 + Math.sin(t * 3.6) * 0.09;
      stylusRaiseRad = 0.78 + Math.sin(t * 2.2) * 0.07;
      stylusBeamIntensity = 0.68;
      consoleGesturePhase = (t * 0.95) % 1;
      break;
    }

    case 'LEAD_VALIDATED': {
      scanConeIntensity = 0.34 + 0.08 * Math.sin(t * 2.0);
      scanRingY = 0.0;
      ligandDockT = 1.0;
      guidanceArcIntensity = 0.22;
      hbondLockIntensity = 0.72 + 0.12 * Math.sin(t * 2.6);
      // Crown emerald stability halo illuminates protein & workstation console
      validationHaloIntensity = 0.9 + 0.1 * Math.sin(t * 2.8);
      // Proud, confident upright posture facing 3/4 toward viewer & console
      scientistHeadYaw = -0.06 + Math.sin(t * 0.85) * 0.12;
      scientistHeadPitch = -0.02 + Math.sin(t * 2.5) * 0.06;
      stylusRaiseRad = 0.94 + Math.sin(t * 1.9) * 0.06;
      stylusBeamIntensity = 0.45;
      consoleGesturePhase = (t * 0.55) % 1;
      break;
    }
  }

  return {
    phase: state.phase,
    phaseIndex: spec.index,
    phaseProgress,
    transitionProgress: state.transitionProgress,
    scanConeIntensity: clamp01(scanConeIntensity),
    scanRingY,
    ligandDockT,
    guidanceArcIntensity: clamp01(guidanceArcIntensity),
    hbondLockIntensity: clamp01(hbondLockIntensity),
    validationHaloIntensity: clamp01(validationHaloIntensity),
    scientistHeadPitch,
    scientistHeadYaw,
    stylusRaiseRad,
    stylusBeamIntensity: clamp01(stylusBeamIntensity),
    consoleGesturePhase,
    consoleAccentHex: spec.accentHex,
  };
}
