import { describe, expect, it } from 'vitest';
import {
  BIOLAB_PHASES,
  BIOLAB_PHASE_ORDER,
  advanceBiolabDirector,
  createBiolabDirectorState,
  evaluateBiolabChoreography,
  getBiolabPhaseSpec,
  selectBiolabPhase,
  stepNextBiolabPhase,
  toggleBiolabAutoCycle,
} from './biolabActivityDirector';

describe('biolabActivityDirector', () => {
  it('defines 4 bilingual Cryo-EM living lab phases in exact sequence', () => {
    expect(BIOLAB_PHASES).toHaveLength(4);
    expect(BIOLAB_PHASE_ORDER).toEqual([
      'CRYO_SCAN',
      'LIGAND_DOCK',
      'HBOND_LOCK',
      'LEAD_VALIDATED',
    ]);

    expect(getBiolabPhaseSpec('CRYO_SCAN').labelEn).toBe('Cryo-EM Scan');
    expect(getBiolabPhaseSpec('CRYO_SCAN').labelVi).toBe('Quét Kính Hiển Vi Cryo-EM');
    expect(getBiolabPhaseSpec('LIGAND_DOCK').labelEn).toBe('Ligand Dock');
    expect(getBiolabPhaseSpec('LIGAND_DOCK').labelVi).toBe('Gắn Phân Tử Thuốc');
    expect(getBiolabPhaseSpec('HBOND_LOCK').labelEn).toBe('H-Bond Lock');
    expect(getBiolabPhaseSpec('HBOND_LOCK').labelVi).toBe('Khóa Liên Kết Hydro');
    expect(getBiolabPhaseSpec('LEAD_VALIDATED').labelEn).toBe('Lead Validated');
    expect(getBiolabPhaseSpec('LEAD_VALIDATED').labelVi).toBe('Xác Nhận Ứng Viên Thuốc');
  });

  it('cycles smoothly across all 4 phases when autoCycle is enabled and tracks cycleCount', () => {
    let state = createBiolabDirectorState('CRYO_SCAN', true);
    expect(state.phase).toBe('CRYO_SCAN');
    expect(state.cycleCount).toBe(0);

    // Advance through 4 full phases using clamped 0.1s steps
    const visited = new Set<string>([state.phase]);
    for (let i = 0; i < 280; i++) {
      state = advanceBiolabDirector(state, 0.1);
      visited.add(state.phase);
    }

    expect(visited.size).toBe(4);
    expect(state.cycleCount).toBeGreaterThanOrEqual(1);
    expect(state.totalElapsedSec).toBeCloseTo(28.0, 2);
  });

  it('locks onto manually selected phase and pauses autoCycle until re-enabled', () => {
    let state = createBiolabDirectorState('CRYO_SCAN', true);
    state = selectBiolabPhase(state, 'LIGAND_DOCK');
    expect(state.phase).toBe('LIGAND_DOCK');
    expect(state.autoCycle).toBe(false);
    expect(state.phaseElapsedSec).toBe(0);

    // Advancing 12s while autoCycle is false stays in LIGAND_DOCK
    for (let i = 0; i < 120; i++) {
      state = advanceBiolabDirector(state, 0.1);
    }
    expect(state.phase).toBe('LIGAND_DOCK');

    state = toggleBiolabAutoCycle(state, true);
    expect(state.autoCycle).toBe(true);
    state = stepNextBiolabPhase(state);
    expect(state.phase).toBe('HBOND_LOCK');
  });

  it('produces distinct choreography telemetry across Scan, Dock, H-Bond Lock, and Lead Validated', () => {
    const scanState = advanceBiolabDirector(createBiolabDirectorState('CRYO_SCAN', false), 0.25);
    const scanFrame = evaluateBiolabChoreography(scanState);
    expect(scanFrame.scanConeIntensity).toBeGreaterThan(0.7);
    expect(scanFrame.ligandDockT).toBeLessThan(0.15);
    expect(scanFrame.validationHaloIntensity).toBe(0);

    let dockState = selectBiolabPhase(scanState, 'LIGAND_DOCK');
    for (let i = 0; i < 8; i++) {
      dockState = advanceBiolabDirector(dockState, 0.1);
    }
    const dockFrame = evaluateBiolabChoreography(dockState);
    expect(dockFrame.ligandDockT).toBeGreaterThan(0.75);
    expect(dockFrame.guidanceArcIntensity).toBeGreaterThan(0.85);
    expect(dockFrame.stylusBeamIntensity).toBeGreaterThan(0.8);

    const lockState = advanceBiolabDirector(selectBiolabPhase(dockState, 'HBOND_LOCK'), 0.2);
    const lockFrame = evaluateBiolabChoreography(lockState);
    expect(lockFrame.ligandDockT).toBe(1.0);
    expect(lockFrame.hbondLockIntensity).toBeGreaterThan(0.65);

    const valState = advanceBiolabDirector(selectBiolabPhase(lockState, 'LEAD_VALIDATED'), 0.2);
    const valFrame = evaluateBiolabChoreography(valState);
    expect(valFrame.ligandDockT).toBe(1.0);
    expect(valFrame.validationHaloIntensity).toBeGreaterThan(0.75);
  });

  it('safely clamps negative, NaN, or extreme delta times', () => {
    const base = createBiolabDirectorState('CRYO_SCAN', true);
    expect(advanceBiolabDirector(base, -5)).toBe(base);
    expect(advanceBiolabDirector(base, Number.NaN)).toBe(base);

    const bigStep = advanceBiolabDirector(base, 100);
    expect(bigStep.totalElapsedSec).toBeCloseTo(0.25, 5);
  });
});
