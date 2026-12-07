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
  it('defines 4 bilingual nanoscale Cryo-EM instrument phases in exact sequence', () => {
    expect(BIOLAB_PHASES).toHaveLength(4);
    expect(BIOLAB_PHASE_ORDER).toEqual([
      'CRYO_SCAN',
      'LIGAND_DOCK',
      'HBOND_LOCK',
      'LEAD_VALIDATED',
    ]);

    expect(getBiolabPhaseSpec('CRYO_SCAN').labelEn).toBe('Cryo-EM Probe');
    expect(getBiolabPhaseSpec('CRYO_SCAN').labelVi).toBe('Đầu Dò Cryo-EM');
    expect(getBiolabPhaseSpec('LIGAND_DOCK').labelEn).toBe('Tweezers Dock');
    expect(getBiolabPhaseSpec('LIGAND_DOCK').labelVi).toBe('Kẹp Quang Học');
    expect(getBiolabPhaseSpec('HBOND_LOCK').labelEn).toBe('H-Bond Bridges');
    expect(getBiolabPhaseSpec('HBOND_LOCK').labelVi).toBe('Cầu Liên Kết H');
    expect(getBiolabPhaseSpec('LEAD_VALIDATED').labelEn).toBe('EGFR Pocket');
    expect(getBiolabPhaseSpec('LEAD_VALIDATED').labelVi).toBe('Túi Gắn EGFR');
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

  it('produces distinct nanoscale Cryo-EM AFM Probe, Tweezers, H-Bond Lock, and EGFR Pocket choreography', () => {
    const scanState = advanceBiolabDirector(createBiolabDirectorState('CRYO_SCAN', false), 0.25);
    const scanFrame = evaluateBiolabChoreography(scanState);
    expect(scanFrame.scanConeIntensity).toBeGreaterThan(0.7);
    expect(scanFrame.afmBeamIntensity).toBeGreaterThan(0.7);
    expect(scanFrame.ligandDockT).toBeLessThan(0.15);
    expect(scanFrame.chaperoneGrip).toBeGreaterThan(0.8);
    expect(scanFrame.recoilIntensity).toBe(0);
    expect(scanFrame.validationHaloIntensity).toBe(0);

    let dockState = selectBiolabPhase(scanState, 'LIGAND_DOCK');
    for (let i = 0; i < 8; i++) {
      dockState = advanceBiolabDirector(dockState, 0.1);
    }
    const dockFrame = evaluateBiolabChoreography(dockState);
    expect(dockFrame.ligandDockT).toBeGreaterThan(0.75);
    expect(dockFrame.guidanceArcIntensity).toBeGreaterThan(0.85);
    expect(dockFrame.afmArmReach).toBeGreaterThan(0.85);
    expect(dockFrame.tweezersApertureScale).toBeLessThan(0.85);

    const lockState = advanceBiolabDirector(selectBiolabPhase(dockState, 'HBOND_LOCK'), 0.2);
    const lockFrame = evaluateBiolabChoreography(lockState);
    expect(lockFrame.ligandDockT).toBe(1.0);
    expect(lockFrame.chaperoneGrip).toBeLessThan(0.2);
    expect(lockFrame.hbondLockIntensity).toBeGreaterThan(0.65);

    const valState = advanceBiolabDirector(selectBiolabPhase(lockState, 'LEAD_VALIDATED'), 0.2);
    const valFrame = evaluateBiolabChoreography(valState);
    expect(valFrame.ligandDockT).toBe(1.0);
    expect(valFrame.validationHaloIntensity).toBeGreaterThan(0.75);
    expect(valFrame.instrumentAccentHex).toBe('#059669');
  });

  it('cleanly recoils the Molecular Chaperone Nanocarrier on Steric Clash and T790M Resistance', () => {
    const lockedState = advanceBiolabDirector(
      createBiolabDirectorState('HBOND_LOCK', false),
      0.3,
    );

    const wtFrame = evaluateBiolabChoreography(lockedState, {
      isStericClash: false,
      hasResistanceMutation: false,
    });
    expect(wtFrame.ligandDockT).toBe(1.0);
    expect(wtFrame.recoilIntensity).toBe(0);
    expect(wtFrame.hbondLockIntensity).toBeGreaterThan(0.65);

    const clashFrame = evaluateBiolabChoreography(lockedState, {
      isStericClash: true,
      hasResistanceMutation: false,
    });
    expect(clashFrame.recoilIntensity).toBe(1.0);
    expect(clashFrame.ligandDockT).toBeLessThan(0.45);
    expect(clashFrame.chaperoneGrip).toBe(0);
    expect(clashFrame.hbondLockIntensity).toBeLessThan(0.15);
    expect(clashFrame.validationHaloIntensity).toBe(0);
    expect(clashFrame.instrumentAccentHex).toBe('#e11d48');

    const t790mFrame = evaluateBiolabChoreography(lockedState, {
      isStericClash: false,
      hasResistanceMutation: true,
    });
    expect(t790mFrame.recoilIntensity).toBeGreaterThan(0.5);
    expect(t790mFrame.ligandDockT).toBeLessThan(0.62);
    expect(t790mFrame.validationHaloIntensity).toBe(0);
    expect(t790mFrame.instrumentAccentHex).toBe('#e11d48');
  });

  it('safely clamps negative, NaN, or extreme delta times', () => {
    const base = createBiolabDirectorState('CRYO_SCAN', true);
    expect(advanceBiolabDirector(base, -5)).toBe(base);
    expect(advanceBiolabDirector(base, Number.NaN)).toBe(base);

    const bigStep = advanceBiolabDirector(base, 100);
    expect(bigStep.totalElapsedSec).toBeCloseTo(0.25, 5);
  });
});
