import { describe, expect, it, vi } from 'vitest';
import viteConfigRaw from '../../vite.config.ts?raw';
import appRaw from '../App.tsx?raw';
import viewportRaw from '../components/ProteinViewport3D.tsx?raw';
import stylesRaw from '../styles.css?raw';
import runtimeRaw from '../graphics/studioStageRuntime.ts?raw';
import livingActorsRaw from '../scene/livingBiolabActors.ts?raw';
import cryoSceneRaw from '../scene/HelixCryoScene.ts?raw';
import directorRaw from './biolabActivityDirector.ts?raw';
import tourRaw from './helixGuidedTour.ts?raw';
import { detectRenderTier } from '../graphics/studioStageRuntime';
import {
  HelixAudioFoley,
  type MinimalAudioContext,
} from './helixAudioFoley';
import {
  GUIDED_TOUR_STOPS,
  advanceGuidedTour,
  createGuidedTourState,
  evaluateGuidedTourCamera,
  getGuidedTourStop,
  selectGuidedTourStop,
  startGuidedTour,
  stepGuidedTourStop,
  stopGuidedTour,
} from './helixGuidedTour';

function createMockAudioContext(): {
  ctx: MinimalAudioContext;
  oscillators: Array<{ started: boolean; stopped: boolean; type: string }>;
  gains: Array<{ targetValues: number[] }>;
  resumed: { count: number };
  suspended: { count: number };
  closed: { count: number };
} {
  const oscillators: Array<{ started: boolean; stopped: boolean; type: string }> = [];
  const gains: Array<{ targetValues: number[] }> = [];
  const resumed = { count: 0 };
  const suspended = { count: 0 };
  const closed = { count: 0 };
  let state = 'running';

  const makeParam = (initial = 0, trackTargets?: number[]) => ({
    value: initial,
    setValueAtTime: vi.fn((v: number) => {
      if (trackTargets) trackTargets.push(v);
    }),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn((v: number) => {
      if (trackTargets) trackTargets.push(v);
    }),
  });

  const ctx: MinimalAudioContext = {
    currentTime: 1.0,
    get state() {
      return state;
    },
    destination: { connect: vi.fn() },
    createOscillator: vi.fn(() => {
      const rec = { started: false, stopped: false, type: 'sine' };
      oscillators.push(rec);
      return {
        get type() {
          return rec.type as OscillatorType;
        },
        set type(v: OscillatorType) {
          rec.type = v;
        },
        frequency: makeParam(440),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          rec.started = true;
        }),
        stop: vi.fn(() => {
          rec.stopped = true;
        }),
      };
    }),
    createGain: vi.fn(() => {
      const targetValues: number[] = [];
      gains.push({ targetValues });
      return {
        gain: makeParam(0, targetValues),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: makeParam(800),
      Q: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    resume: vi.fn(() => {
      state = 'running';
      resumed.count += 1;
      return Promise.resolve();
    }),
    suspend: vi.fn(() => {
      state = 'suspended';
      suspended.count += 1;
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      state = 'closed';
      closed.count += 1;
      return Promise.resolve();
    }),
  };

  return { ctx, oscillators, gains, resumed, suspended, closed };
}

function createMockGl(renderer: string, vendor = 'Google Inc.'): WebGLRenderingContext {
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info'
        ? { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 }
        : null,
    getParameter: (param: number) => {
      if (param === 0x9246 || param === 0x1f01) return renderer;
      if (param === 0x9245 || param === 0x1f00) return vendor;
      return '';
    },
  } as unknown as WebGLRenderingContext;
}

describe('Wave 19A Zero-Lag & Bundle/Preload Hygiene', () => {
  it('excludes ProjectDocsDrawer, workbench-deep, and postprocessing from modulePreload', () => {
    expect(viteConfigRaw).toContain('modulePreload');
    expect(viteConfigRaw).toContain('resolveDependencies');
    expect(viteConfigRaw).toContain('ProjectDocsDrawer');
    expect(viteConfigRaw).toContain('workbench-deep');
    expect(viteConfigRaw).toContain('postprocessing');
  });

  it('uses lazy dynamic import() for postprocessing with zero static EffectComposer/UnrealBloomPass imports', () => {
    const staticPostImportRe =
      /^\s*import\s+[^;]*three\/examples\/jsm\/postprocessing\//m;
    expect(staticPostImportRe.test(runtimeRaw)).toBe(false);
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
  });

  it('optimizes shadow resolution and bypasses bloom on SwiftShader and integrated GPUs', () => {
    const sw = detectRenderTier(
      createMockGl('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'),
    );
    expect(sw.tier).toBe('balanced-swiftshader');
    expect(sw.shadowMapSize).toBeLessThanOrEqual(256);
    expect(sw.enableBloom).toBe(false);
    expect(sw.shadowAutoUpdate).toBe(false);

    const nullGl = detectRenderTier(null);
    expect(nullGl.tier).toBe('balanced-swiftshader');
    expect(nullGl.enableBloom).toBe(false);

    const intel = detectRenderTier(createMockGl('Intel(R) Iris(R) Xe Graphics', 'Intel'));
    expect(intel.tier).toBe('high-gpu');
    expect(intel.isIntegrated).toBe(true);
    expect(intel.shadowMapSize).toBeLessThanOrEqual(512);
    expect(intel.enableBloom).toBe(false);

    const discrete = detectRenderTier(createMockGl('NVIDIA GeForce RTX 4080', 'NVIDIA'));
    expect(discrete.tier).toBe('high-gpu');
    expect(discrete.isIntegrated).toBe(false);
    expect(discrete.shadowMapSize).toBe(1024);
  });

  it('defers non-urgent state transitions and enforces zero UI emojis and zero backdrop-filter', () => {
    expect(appRaw).toContain('startTransition');
    expect(appRaw).toContain('useDeferredValue');
    expect(appRaw).toContain('docsMounted');
    expect(appRaw).toContain('workbenchMounted');

    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    expect(emojiOrDingbatRe.test(appRaw)).toBe(false);
    expect(emojiOrDingbatRe.test(viewportRaw)).toBe(false);
    expect(emojiOrDingbatRe.test(stylesRaw)).toBe(false);
    expect(stylesRaw.includes('backdrop-filter')).toBe(false);
  });
});

describe('Wave 19D & 21A 4-Stop Guided Cinematic Camera Tour Kinematics', () => {
  it('defines all 4 bilingual nanoscale Cryo-EM landmarks in exact tour order', () => {
    expect(GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      'CRYO_EM_PROBE',
      'LIGAND_TWEEZERS',
      'HBOND_BRIDGES',
      'FULL_EGFR_POCKET',
    ]);
    expect(getGuidedTourStop(0).labelEn).toBe('Cryo-EM AFM Scanning Probe');
    expect(getGuidedTourStop(1).labelEn).toBe('Ligand Docking Tweezers');
    expect(getGuidedTourStop(2).labelEn).toBe('H-Bond Bridges & Thr790 Cleft');
    expect(getGuidedTourStop(3).labelEn).toBe('Full EGFR Pocket & Cryo Stage');

    for (const stop of GUIDED_TOUR_STOPS) {
      expect(stop.labelVi.length).toBeGreaterThan(4);
      expect(Number.isFinite(stop.theta)).toBe(true);
      expect(Number.isFinite(stop.phi)).toBe(true);
      expect(stop.radius).toBeGreaterThan(10);
      expect(stop.lookAt.every(Number.isFinite)).toBe(true);
    }
  });

  it('enforces Wave 21A context-authentic non-human nanoscale actors and zero PointLights', () => {
    const humanActorRe = /\b(scientistRoot|labCoatMat|headPivot|Biologist|biologist|scientist|researcher)\b/i;
    expect(humanActorRe.test(livingActorsRaw)).toBe(false);
    expect(humanActorRe.test(directorRaw)).toBe(false);
    expect(humanActorRe.test(tourRaw)).toBe(false);
    expect(humanActorRe.test(viewportRaw)).toBe(false);

    expect(livingActorsRaw).not.toContain('new THREE.PointLight');
    expect(cryoSceneRaw).not.toContain('new THREE.PointLight');
    expect(livingActorsRaw).toContain('CryoTomographyScanPlaneGLSL');
    expect(livingActorsRaw).toContain('buildCryoAfmScanningGantry');
    expect(livingActorsRaw).toContain('buildMolecularChaperoneNanocarrier');
  });

  it('advances smoothly across all 4 stops, cycles cleanly, and clamps invalid dt', () => {
    let state = createGuidedTourState(false);
    expect(state.active).toBe(false);
    expect(advanceGuidedTour(state, 1.0).stopChanged).toBe(false);

    state = startGuidedTour(state, 0);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);

    // Invalid / negative dt is safely ignored
    expect(advanceGuidedTour(state, -2).state).toBe(state);
    expect(advanceGuidedTour(state, Number.NaN).state).toBe(state);

    // Huge dt is clamped to <= 0.25s
    const clamped = advanceGuidedTour(state, 99);
    expect(clamped.state.stopElapsedSec).toBeCloseTo(0.25, 5);

    const visited = new Set<number>([state.stopIndex]);
    let stopChangeEvents = 0;
    for (let i = 0; i < 240; i++) {
      const stepped = advanceGuidedTour(state, 0.1);
      state = stepped.state;
      if (stepped.stopChanged) stopChangeEvents += 1;
      visited.add(state.stopIndex);

      const pose = evaluateGuidedTourCamera(state);
      expect(Number.isFinite(pose.theta)).toBe(true);
      expect(Number.isFinite(pose.phi)).toBe(true);
      expect(Number.isFinite(pose.radius)).toBe(true);
      expect(Number.isFinite(pose.lookX)).toBe(true);
      expect(Number.isFinite(pose.lookY)).toBe(true);
      expect(Number.isFinite(pose.lookZ)).toBe(true);
      expect(pose.stopProgress).toBeGreaterThanOrEqual(0);
      expect(pose.stopProgress).toBeLessThanOrEqual(1);
    }

    expect(visited.size).toBe(4);
    expect(stopChangeEvents).toBeGreaterThanOrEqual(4);
    expect(state.completedCycles).toBeGreaterThanOrEqual(1);

    // Manual jump and stop/cancel
    const jumped = selectGuidedTourStop(state, 1);
    expect(jumped.stopIndex).toBe(1);
    expect(evaluateGuidedTourCamera(jumped).stop.id).toBe('LIGAND_TWEEZERS');
    expect(evaluateGuidedTourCamera(jumped).lookX).toBeGreaterThan(1.5);

    const steppedNext = stepGuidedTourStop(jumped, 1);
    expect(steppedNext.stopIndex).toBe(2);

    const stopped = stopGuidedTour(steppedNext);
    expect(stopped.active).toBe(false);
  });
});

describe('Wave 19D Opt-In Procedural Web Audio Foley & Safe Fallback', () => {
  it('stays muted by default and degrades safely without throwing when Web Audio is unavailable', () => {
    const foley = new HelixAudioFoley(() => null);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isAudible()).toBe(false);
    expect(foley.getSnapshot().contextState).toBe('uninitialized');

    // Opting in when backend returns null stays safely muted with zero throw
    expect(foley.setEnabled(true)).toBe(false);
    expect(foley.isEnabled()).toBe(false);

    expect(() => {
      foley.playCryoScanPulse();
      foley.playLigandDockChime();
      foley.playHBondLockChord();
      foley.playLeadValidatedChord();
      foley.playStericClashAlert();
      foley.playTourStopCue(2);
      foley.playPhaseCue('HBOND_LOCK');
      foley.setSuspended(true);
      foley.dispose();
    }).not.toThrow();

    // Throwing constructor factory is also handled gracefully
    const throwingFoley = new HelixAudioFoley(() => {
      throw new Error('Blocked by policy');
    });
    expect(throwingFoley.setEnabled(true)).toBe(false);
    throwingFoley.dispose();
  });

  it('synthesizes cryo-lab ambient sheen + molecular chords on opt-in and auto-silences on pause', () => {
    let createdCount = 0;
    const mock = createMockAudioContext();
    const foley = new HelixAudioFoley(() => {
      createdCount += 1;
      return mock.ctx;
    });

    // Zero AudioContext allocation while muted by default
    expect(createdCount).toBe(0);
    expect(foley.isEnabled()).toBe(false);
    foley.playLigandDockChime();
    expect(createdCount).toBe(0);

    // Opt-in starts ambient sheen (3 oscillators) + initial scan pulse (2 oscillators)
    expect(foley.setEnabled(true)).toBe(true);
    expect(createdCount).toBe(1);
    expect(foley.isAudible()).toBe(true);
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(5);

    const beforeDock = mock.oscillators.length;
    foley.playLigandDockChime();
    expect(mock.oscillators.length).toBeGreaterThan(beforeDock);
    expect(foley.getSnapshot().lastCue).toBe('LIGAND_DOCK');

    const beforeLock = mock.oscillators.length;
    foley.playHBondLockChord();
    expect(mock.oscillators.length).toBeGreaterThan(beforeLock);
    expect(foley.getSnapshot().lastCue).toBe('HBOND_LOCK');

    foley.playTourStopCue(1);
    expect(foley.getSnapshot().lastCue).toBe('TOUR_STOP');

    // Auto-silence when suspended (e.g. scene paused / modal open)
    foley.setSuspended(true);
    expect(foley.isAudible()).toBe(false);
    expect(mock.suspended.count).toBeGreaterThanOrEqual(1);

    const oscCountWhilePaused = mock.oscillators.length;
    foley.playLeadValidatedChord();
    expect(mock.oscillators.length).toBe(oscCountWhilePaused);

    // Resume and dispose cleanly
    foley.setSuspended(false);
    expect(foley.isAudible()).toBe(true);
    expect(mock.resumed.count).toBeGreaterThanOrEqual(1);

    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(mock.closed.count).toBe(1);
  });
});
