/**
 * Wave 21A 4-Stop Guided Cinematic Camera Tour Kinematics for Helix Protein Forge.
 *
 * Glides smoothly across 4 domain-authentic nanoscale cryo-EM landmarks:
 *   01. Cryo-EM AFM Scanning Probe
 *   02. Ligand Docking Tweezers
 *   03. H-Bond Bridges & Thr790 Cleft
 *   04. Full EGFR Pocket & Cryo Stage
 *
 * Pure deterministic TypeScript (zero Three.js allocations, safe dt clamping).
 */

import type { BiolabPhaseId } from './biolabActivityDirector';

export type GuidedTourStopId =
  | 'CRYO_EM_PROBE'
  | 'LIGAND_TWEEZERS'
  | 'HBOND_BRIDGES'
  | 'FULL_EGFR_POCKET';

export interface GuidedTourStopSpec {
  readonly id: GuidedTourStopId;
  readonly index: number;
  readonly stepCode: string;
  readonly durationSec: number;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
  readonly theta: number;
  readonly phi: number;
  readonly radius: number;
  readonly lookAt: readonly [number, number, number];
  readonly driftThetaPerSec: number;
  readonly recommendedPhase: BiolabPhaseId;
}

export interface GuidedTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopElapsedSec: number;
  readonly totalElapsedSec: number;
  readonly completedCycles: number;
}

export interface GuidedTourCameraPose {
  readonly stop: GuidedTourStopSpec;
  readonly stopIndex: number;
  readonly stopProgress: number;
  readonly theta: number;
  readonly phi: number;
  readonly radius: number;
  readonly lookX: number;
  readonly lookY: number;
  readonly lookZ: number;
}

export const GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  {
    id: 'CRYO_EM_PROBE',
    index: 0,
    stepCode: '01',
    durationSec: 5.2,
    labelEn: 'Cryo-EM AFM Scanning Probe',
    labelVi: 'Đầu Dò Quét Lực Cryo-EM',
    captionEn: 'Sapphire-titanium atomic-force gantry sweeping 2.1 A tomography plane & Angstrom reticles',
    captionVi: 'Cần quét lực nguyên tử sapphire-titan chiếu mặt cắt Cryo-EM 2.1 A & lưới Angstrom',
    theta: 0.32,
    phi: 1.22,
    radius: 28.5,
    lookAt: [4.6, -0.4, 0.2],
    driftThetaPerSec: 0.06,
    recommendedPhase: 'CRYO_SCAN',
  },
  {
    id: 'LIGAND_TWEEZERS',
    index: 1,
    stepCode: '02',
    durationSec: 5.2,
    labelEn: 'Ligand Docking Tweezers',
    labelVi: 'Kẹp Quang Học Gắn Ligand',
    captionEn: 'Autonomous molecular chaperone nanocarrier guiding Osimertinib into the Thr790 cleft',
    captionVi: 'Vòng kẹp phân tử tự hành dẫn Osimertinib theo phễu tĩnh điện vào khe Thr790',
    theta: 0.58,
    phi: 1.18,
    radius: 21.8,
    lookAt: [2.6, 1.3, 1.6],
    driftThetaPerSec: 0.065,
    recommendedPhase: 'LIGAND_DOCK',
  },
  {
    id: 'HBOND_BRIDGES',
    index: 2,
    stepCode: '03',
    durationSec: 5.2,
    labelEn: 'H-Bond Bridges & Thr790 Cleft',
    labelVi: 'Cầu Liên Kết Hydro & Khe Thr790',
    captionEn: 'Macro APBS pocket cutaway with emerald hydrogen-bond locks & magnetic tweezers ring',
    captionVi: 'Cận cảnh mặt cắt APBS với cầu liên kết hydro ngọc lục bảo & vòng kẹp từ trường',
    theta: 0.4,
    phi: 1.24,
    radius: 17.6,
    lookAt: [0.25, 0.22, 0.35],
    driftThetaPerSec: 0.085,
    recommendedPhase: 'HBOND_LOCK',
  },
  {
    id: 'FULL_EGFR_POCKET',
    index: 3,
    stepCode: '04',
    durationSec: 5.2,
    labelEn: 'Full EGFR Pocket & Cryo Stage',
    labelVi: 'Toàn Cảnh Túi EGFR & Bàn Cryo-EM',
    captionEn: 'Validated nanomolar EGFR-Osimertinib complex across optical plinth & cryo-EM emitter array',
    captionVi: 'Toàn cảnh phức hợp EGFR-Osimertinib nanomolar trên bàn quang học & hệ đầu dò Cryo-EM',
    theta: 0.48,
    phi: 1.18,
    radius: 42.4,
    lookAt: [0.0, -1.1, 0.0],
    driftThetaPerSec: 0.055,
    recommendedPhase: 'LEAD_VALIDATED',
  },
] as const;

function normalizeStopIndex(index: number): number {
  const n = GUIDED_TOUR_STOPS.length;
  if (!Number.isFinite(index)) return 0;
  return ((Math.floor(index) % n) + n) % n;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutSine(t: number): number {
  const x = clamp01(t);
  return -(Math.cos(Math.PI * x) - 1) * 0.5;
}

export function getGuidedTourStop(index: number): GuidedTourStopSpec {
  return GUIDED_TOUR_STOPS[normalizeStopIndex(index)];
}

export function createGuidedTourState(active = false, startIndex = 0): GuidedTourState {
  return {
    active,
    stopIndex: normalizeStopIndex(startIndex),
    stopElapsedSec: 0,
    totalElapsedSec: 0,
    completedCycles: 0,
  };
}

export function startGuidedTour(
  state: GuidedTourState,
  startIndex = 0,
): GuidedTourState {
  return {
    active: true,
    stopIndex: normalizeStopIndex(startIndex),
    stopElapsedSec: 0,
    totalElapsedSec: state.totalElapsedSec,
    completedCycles: state.completedCycles,
  };
}

export function stopGuidedTour(state: GuidedTourState): GuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function selectGuidedTourStop(
  state: GuidedTourState,
  index: number,
): GuidedTourState {
  return {
    ...state,
    active: true,
    stopIndex: normalizeStopIndex(index),
    stopElapsedSec: 0,
  };
}

export function stepGuidedTourStop(
  state: GuidedTourState,
  delta = 1,
): GuidedTourState {
  const nextIndex = normalizeStopIndex(state.stopIndex + delta);
  const wrappedForward = delta > 0 && nextIndex === 0;
  return {
    ...state,
    active: true,
    stopIndex: nextIndex,
    stopElapsedSec: 0,
    completedCycles: state.completedCycles + (wrappedForward ? 1 : 0),
  };
}

export function advanceGuidedTour(
  state: GuidedTourState,
  rawDtSec: number,
): { readonly state: GuidedTourState; readonly stopChanged: boolean } {
  if (!state.active) {
    return { state, stopChanged: false };
  }
  const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(rawDtSec, 0.25) : 0;
  if (dt === 0) {
    return { state, stopChanged: false };
  }

  const currentSpec = getGuidedTourStop(state.stopIndex);
  const nextTotal = state.totalElapsedSec + dt;
  let nextElapsed = state.stopElapsedSec + dt;

  if (nextElapsed >= currentSpec.durationSec) {
    nextElapsed -= currentSpec.durationSec;
    const nextIdx = (state.stopIndex + 1) % GUIDED_TOUR_STOPS.length;
    const wrapped = nextIdx === 0;
    return {
      state: {
        active: true,
        stopIndex: nextIdx,
        stopElapsedSec: nextElapsed,
        totalElapsedSec: nextTotal,
        completedCycles: state.completedCycles + (wrapped ? 1 : 0),
      },
      stopChanged: true,
    };
  }

  return {
    state: {
      active: true,
      stopIndex: state.stopIndex,
      stopElapsedSec: nextElapsed,
      totalElapsedSec: nextTotal,
      completedCycles: state.completedCycles,
    },
    stopChanged: false,
  };
}

export function evaluateGuidedTourCamera(state: GuidedTourState): GuidedTourCameraPose {
  const stop = getGuidedTourStop(state.stopIndex);
  const stopProgress = clamp01(state.stopElapsedSec / Math.max(0.1, stop.durationSec));
  const eased = easeInOutSine(stopProgress);
  const driftOffset = (eased - 0.5) * stop.driftThetaPerSec * stop.durationSec;
  const subtleBreathingPhi = Math.sin(stopProgress * Math.PI) * 0.025;

  return {
    stop,
    stopIndex: stop.index,
    stopProgress,
    theta: stop.theta + driftOffset,
    phi: stop.phi - subtleBreathingPhi,
    radius: stop.radius,
    lookX: stop.lookAt[0],
    lookY: stop.lookAt[1],
    lookZ: stop.lookAt[2],
  };
}
