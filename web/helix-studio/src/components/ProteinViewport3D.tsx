import React, { useEffect, useRef, useState } from 'react';
import {
  BIOLAB_PHASES,
  BiolabPhaseId,
  getBiolabPhaseSpec,
} from '../engines/biolabActivityDirector';
import {
  ActiveMutationSpec,
  DockingResult,
  ProteinStructure,
  ResidueNode,
} from '../engines/proteinEngine';
import { Locale, TRANSLATIONS } from '../i18n/translations';
import {
  CameraPreset,
  HelixCryoSceneController,
  LightingMode,
  RibbonColorMode,
  SurfaceDisplayMode,
} from '../scene/HelixCryoScene';

export type { CameraPreset, LightingMode, RibbonColorMode, SurfaceDisplayMode };

interface ProteinViewport3DProps {
  structure: ProteinStructure;
  docking: DockingResult;
  selectedResSeq: number | null;
  activeMutation: ActiveMutationSpec | null;
  ph: number;
  lightingMode: LightingMode;
  onChangeLightingMode: (mode: LightingMode) => void;
  surfaceMode: SurfaceDisplayMode;
  onChangeSurfaceMode: (mode: SurfaceDisplayMode) => void;
  ribbonColorMode: RibbonColorMode;
  onChangeRibbonColorMode: (mode: RibbonColorMode) => void;
  onSelectResidue: (resSeq: number, isPocketAnchor: boolean) => void;
  onTogglePrimaryMutation: () => void;
  primaryMutationCode: string;
  locale: Locale;
  isPaused: boolean;
  onTogglePause: () => void;
  cameraResetSeq: number;
  onResetCamera: () => void;
}

export const ProteinViewport3D: React.FC<ProteinViewport3DProps> = ({
  structure,
  docking,
  selectedResSeq,
  activeMutation,
  ph,
  lightingMode,
  onChangeLightingMode,
  surfaceMode,
  onChangeSurfaceMode,
  ribbonColorMode,
  onChangeRibbonColorMode,
  onSelectResidue,
  onTogglePrimaryMutation,
  primaryMutationCode,
  locale,
  isPaused,
  onTogglePause,
  cameraResetSeq,
  onResetCamera,
}) => {
  const t = TRANSLATIONS[locale];
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<HelixCryoSceneController | null>(null);

  // Rule 9: Live per-frame HUD readouts & 3D projected callouts mutate DOM refs directly (ZERO React setState in rAF!)
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const hoverPillRef = useRef<HTMLDivElement | null>(null);
  const hoverTitleRef = useRef<HTMLSpanElement | null>(null);
  const hoverSubRef = useRef<HTMLSpanElement | null>(null);
  const pinSlot0Ref = useRef<HTMLDivElement | null>(null);
  const pinSlot1Ref = useRef<HTMLDivElement | null>(null);
  const rulerLineRef = useRef<HTMLDivElement | null>(null);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('POCKET');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [activityPhase, setActivityPhase] = useState<BiolabPhaseId>('CRYO_SCAN');
  const [activityAutoCycle, setActivityAutoCycle] = useState<boolean>(true);
  const [shaderInspectorOpen, setShaderInspectorOpen] = useState<boolean>(false);
  const inspectorRef = useRef<{
    mountHud: (container: HTMLElement) => HTMLElement | null;
    unmountHud: () => void;
    apply: () => boolean;
    dispose: () => void;
    recordFrame: (cpuWorkMs: number) => unknown;
  } | null>(null);

  const onSelectRef = useRef(onSelectResidue);
  onSelectRef.current = onSelectResidue;

  const isDark = lightingMode === 'DARKFIELD';

  // Mount ONE persistent WebGL2 canvas + HelixCryoSceneController (never unmounts on tab/preset/mutation!)
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let ctrl: HelixCryoSceneController | null = null;
    try {
      ctrl = new HelixCryoSceneController(
        host,
        {
          structure,
          docking,
          selectedResSeq,
          activeMutation,
          ph,
          cameraPreset,
          lightingMode,
          ribbonColorMode,
          surfaceMode,
          autoRotate,
          isPaused,
          measureMode,
          activityPhase,
          activityAutoCycle,
        },
        {
          onSelectResidue: (resSeq, isPocket) => {
            onSelectRef.current(resSeq, isPocket);
          },
          onActivityPhaseChange: (nextPhase) => {
            setActivityPhase(nextPhase);
          },
          onHoverResidue: (res: ResidueNode | null) => {
            const box = hoverPillRef.current;
            const titleEl = hoverTitleRef.current;
            const subEl = hoverSubRef.current;
            if (!box || !titleEl || !subEl) return;
            if (!res) {
              box.style.opacity = '0';
              return;
            }
            box.style.opacity = '1';
            titleEl.textContent = `${res.code3}${res.resSeq} (${res.aa}) | ${res.segmentName}`;
            subEl.textContent = `${res.secondaryStructure} | pLDDT ${res.plddt.toFixed(1)} | phi ${res.phi.toFixed(0)} psi ${res.psi.toFixed(0)}${res.pocketLabel ? ` | ${res.pocketLabel}` : ''}`;
          },
          onHudMetrics: (fps, cpuWorkMs, tier) => {
            if (inspectorRef.current) {
              inspectorRef.current.apply();
              inspectorRef.current.recordFrame(cpuWorkMs);
            }
            if (!fpsPillRef.current) return;
            const tag = tier === 'balanced-swiftshader' ? 'SW' : 'GPU';
            const nextText = `${Math.min(60, fps)} FPS · ${cpuWorkMs.toFixed(1)}ms | ${tag}`;
            if (fpsPillRef.current.textContent !== nextText) {
              fpsPillRef.current.textContent = nextText;
            }
          },
          onOverlayUpdate: (callouts, measurements) => {
            const slots = [pinSlot0Ref.current, pinSlot1Ref.current];
            for (let i = 0; i < slots.length; i++) {
              const el = slots[i];
              if (!el) continue;
              const pin = callouts[i];
              if (!pin) {
                el.style.opacity = '0';
                continue;
              }
              el.style.opacity = '1';
              el.style.transform = `translate3d(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px, 0)`;
              const tNode = el.firstElementChild as HTMLElement | null;
              const sNode = el.lastElementChild as HTMLElement | null;
              if (tNode && tNode.textContent !== pin.title) tNode.textContent = pin.title;
              const subTxt = pin.subtitle ?? '';
              if (sNode && sNode.textContent !== subTxt) sNode.textContent = subTxt;
            }

            const rEl = rulerLineRef.current;
            if (rEl) {
              const m = measurements[0];
              if (!m || !m.visible) {
                rEl.style.opacity = '0';
              } else {
                rEl.style.opacity = '1';
                rEl.style.transform = `translate3d(${Math.round(m.midpoint2D[0])}px, ${Math.round(m.midpoint2D[1])}px, 0)`;
                const distLabel = `${m.lengthMeters.toFixed(2)} A`;
                if (rEl.textContent !== distLabel) rEl.textContent = distLabel;
              }
            }
          },
        },
      );
      controllerRef.current = ctrl;
    } catch {
      const fallback = document.createElement('div');
      fallback.className = 'viewport-fallback';
      const title = document.createElement('div');
      title.className = 'fallback-title';
      title.textContent = 'WEBGL2 CONTEXT UNAVAILABLE // DETERMINISTIC ENGINE ACTIVE';
      fallback.append(title);
      host.replaceChildren(fallback);
    }

    return () => {
      inspectorRef.current?.dispose();
      inspectorRef.current = null;
      ctrl?.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync discrete React state changes cleanly into live Three.js scene
  useEffect(() => {
    controllerRef.current?.syncStateToScene({
      structure,
      docking,
      selectedResSeq,
      activeMutation,
      ph,
      cameraPreset,
      lightingMode,
      ribbonColorMode,
      surfaceMode,
      autoRotate,
      isPaused,
      measureMode,
      activityPhase,
      activityAutoCycle,
    });
  }, [
    structure,
    docking,
    selectedResSeq,
    activeMutation,
    ph,
    cameraPreset,
    lightingMode,
    ribbonColorMode,
    surfaceMode,
    autoRotate,
    isPaused,
    measureMode,
    activityPhase,
    activityAutoCycle,
  ]);

  useEffect(() => {
    if (cameraResetSeq > 0) {
      setCameraPreset('POCKET');
      controllerRef.current?.resetCamera();
    }
  }, [cameraResetSeq]);

  const activePhaseSpec = getBiolabPhaseSpec(activityPhase);

  const statusTone =
    docking.bindingState === 'NANOMOLAR_LOCK'
      ? 'badge-teal'
      : docking.bindingState === 'STERIC_CLASH'
        ? 'badge-crimson'
        : 'badge-amber';

  const camLabels: Record<CameraPreset, string> = {
    POCKET: locale === 'vi' ? 'Khe Gắn' : 'Pocket',
    FULL_RIBBON: locale === 'vi' ? 'Toàn Dải' : 'Ribbon',
    CUTAWAY_MACRO: locale === 'vi' ? 'Cắt Lớp' : 'Cutaway',
    TOP: locale === 'vi' ? 'Đỉnh' : 'Top',
  };

  return (
    <div className={`cryo-stage-frame ${isDark ? 'cryo-stage-dark' : ''}`}>
      {/* Persistent Full-Bleed WebGL2 Canvas */}
      <div
        ref={canvasHostRef}
        className="cryo-canvas-host"
        aria-label="Interactive 3D Cryo-EM structural biology theater"
      />

      {/* Projected 3D Spatial Callout Pins (Direct DOM ref transforms, zero rAF React setState!) */}
      <div className="cryo-spatial-overlay" aria-hidden="true">
        <div ref={pinSlot0Ref} className="spatial-pin-card" style={{ opacity: 0 }}>
          <span className="spatial-pin-title" />
          <span className="spatial-pin-sub mono" />
        </div>
        <div ref={pinSlot1Ref} className="spatial-pin-card spatial-pin-secondary" style={{ opacity: 0 }}>
          <span className="spatial-pin-title" />
          <span className="spatial-pin-sub mono" />
        </div>
        <div ref={rulerLineRef} className="spatial-ruler-badge mono" style={{ opacity: 0 }} />
      </div>

      {/* Top-Left Floating Controls Bar (Crisp architectural solid fill, ZERO per Rule 11!) */}
      <div className="stage-hud-tl">
        <div className="hud-pill-group" role="group" aria-label={t.camLabel}>
          {(['POCKET', 'FULL_RIBBON', 'CUTAWAY_MACRO', 'TOP'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`hud-btn ${cameraPreset === preset ? 'active' : ''}`}
              onClick={() => setCameraPreset(preset)}
            >
              {camLabels[preset]}
            </button>
          ))}
        </div>

        <div className="hud-pill-group" role="group" aria-label="Cryo-EM lighting mode">
          <button
            type="button"
            className={`hud-btn ${lightingMode === 'DAYLIGHT' ? 'active' : ''}`}
            onClick={() => onChangeLightingMode('DAYLIGHT')}
          >
            {locale === 'vi' ? 'Ánh Sáng' : 'Daylight'}
          </button>
          <button
            type="button"
            className={`hud-btn ${lightingMode === 'DARKFIELD' ? 'active' : ''}`}
            onClick={() => onChangeLightingMode('DARKFIELD')}
          >
            {locale === 'vi' ? 'Nền Tối' : 'Darkfield'}
          </button>
        </div>

        <div className="hud-pill-group" role="group" aria-label="APBS molecular surface">
          <button
            type="button"
            className={`hud-btn ${surfaceMode === 'CUTAWAY' ? 'active' : ''}`}
            onClick={() => onChangeSurfaceMode('CUTAWAY')}
          >
            {locale === 'vi' ? 'Cắt APBS' : 'APBS Cutaway'}
          </button>
          <button
            type="button"
            className={`hud-btn ${surfaceMode === 'FULL_SAS' ? 'active' : ''}`}
            onClick={() => onChangeSurfaceMode('FULL_SAS')}
          >
            {locale === 'vi' ? 'Toàn SAS' : 'Full SAS'}
          </button>
          <button
            type="button"
            className={`hud-btn ${surfaceMode === 'HIDDEN' ? 'active' : ''}`}
            onClick={() => onChangeSurfaceMode('HIDDEN')}
          >
            {locale === 'vi' ? 'Ẩn SAS' : 'Ribbon Only'}
          </button>
        </div>

        <div className="hud-pill-group" role="group" aria-label="Ribbon color mapping">
          <button
            type="button"
            className={`hud-btn ${ribbonColorMode === 'PLDDT' ? 'active' : ''}`}
            onClick={() => onChangeRibbonColorMode('PLDDT')}
          >
            pLDDT
          </button>
          <button
            type="button"
            className={`hud-btn ${ribbonColorMode === 'HYDROPATHY' ? 'active' : ''}`}
            onClick={() => onChangeRibbonColorMode('HYDROPATHY')}
          >
            {locale === 'vi' ? 'Kỵ Nước' : 'Hydro'}
          </button>
          <button
            type="button"
            className={`hud-btn ${ribbonColorMode === 'SECONDARY_SS' ? 'active' : ''}`}
            onClick={() => onChangeRibbonColorMode('SECONDARY_SS')}
          >
            SS
          </button>
        </div>

        {/* Cryo-EM Living Lab Sequence Bar (Wave 18 Interactive Activity Director) */}
        <div className="hud-row-break">
          <div
            className="biolab-director-bar"
            role="group"
            aria-label={locale === 'vi' ? 'Chuỗi hoạt động phòng thí nghiệm Cryo-EM' : 'Cryo-EM Living Lab Sequence'}
          >
            <span className="director-brand mono">
              <span
                className="director-status-dot"
                style={{ background: activePhaseSpec.accentHex }}
                aria-hidden="true"
              />
              {locale === 'vi' ? 'CRYO-EM' : 'LAB SEQ'}
            </span>
            <div className="director-steps">
              {BIOLAB_PHASES.map((spec) => {
                const isSelected = activityPhase === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`director-step-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      setActivityPhase(spec.id);
                      setActivityAutoCycle(false);
                    }}
                  >
                    <span className="director-step-num mono">{spec.stepCode}</span>
                    <span>{locale === 'vi' ? spec.labelVi : spec.labelEn}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-pressed={activityAutoCycle}
              className={`director-auto-btn mono ${activityAutoCycle ? 'active' : ''}`}
              onClick={() => setActivityAutoCycle((prev) => !prev)}
              title={
                locale === 'vi'
                  ? 'Tự động luân chuyển 4 giai đoạn Cryo-EM'
                  : 'Auto-cycle all 4 Cryo-EM living lab phases'
              }
            >
              <svg
                className="director-cycle-svg"
                width="11"
                height="11"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M13.5 8a5.5 5.5 0 0 1-9.35 3.92M2.5 8a5.5 5.5 0 0 1 9.35-3.92"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M12.2 2.2v2.6H9.6M3.8 13.8v-2.6h2.6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{locale === 'vi' ? 'Tự Động' : 'Auto'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top-Right Status Badges (Live Rule 3 FPS + CPU work ms, Binding State, Active Mutation) */}
      <div className="stage-hud-tr">
        <span className={`hud-status-badge mono ${statusTone}`}>
          {docking.bindingState.replace(/_/g, ' ')}
        </span>
        <span className={`hud-status-badge mono ${activeMutation ? 'badge-crimson' : 'badge-cobalt'}`}>
          {activeMutation ? `MUT ${docking.activeMutationCode ?? primaryMutationCode}` : 'WILD-TYPE'}
        </span>
        <span className="hud-status-badge mono badge-neutral">
          {lightingMode} | {surfaceMode}
        </span>
        <span
          ref={fpsPillRef}
          className="hud-status-badge mono badge-fps"
          aria-label="Live WebGL2 frame rate"
        >
          60 FPS · 1.8ms | GPU
        </span>
      </div>

      {/* Bottom-Left Compact Biophysical Legend & Dynamic Hover Inspector */}
      <div className="stage-hud-bl">
        <div ref={hoverPillRef} className="hud-hover-pill" style={{ opacity: 0 }}>
          <span ref={hoverTitleRef} className="mono hover-pill-title" />
          <span ref={hoverSubRef} className="mono hover-pill-sub" />
        </div>

        <div className="hud-legend-bar mono">
          <span className="legend-chip">
            <i className="swatch" style={{ background: '#1D4ED8' }} />
            {ribbonColorMode === 'PLDDT'
              ? 'pLDDT >90'
              : ribbonColorMode === 'HYDROPATHY'
                ? 'Polar'
                : 'Helix 3.83A'}
          </span>
          <span className="legend-chip">
            <i className="swatch" style={{ background: '#0891B2' }} />
            {ribbonColorMode === 'PLDDT'
              ? '70-90'
              : ribbonColorMode === 'HYDROPATHY'
                ? 'Amphipathic'
                : 'Sheet 3.76A'}
          </span>
          <span className="legend-chip">
            <i className="swatch" style={{ background: '#D97706' }} />
            {ribbonColorMode === 'HYDROPATHY' ? 'Hydrophobic' : 'Loop <70'}
          </span>
          <span className="legend-chip">
            <i className="swatch" style={{ background: '#059669' }} />
            H-Bond
          </span>
          <span className="legend-chip">
            <i className="swatch" style={{ background: '#E11D48' }} />
            APBS- / Clash
          </span>
        </div>
      </div>

      {/* Bottom-Right Direct 3D Action Controls */}
      <div className="stage-hud-br">
        <button
          type="button"
          className={`hud-action-btn ${activeMutation ? 'active-danger' : ''}`}
          onClick={onTogglePrimaryMutation}
        >
          {activeMutation
            ? locale === 'vi'
              ? 'Khôi Phục WT'
              : 'Revert WT'
            : locale === 'vi'
              ? `Đột Biến ${primaryMutationCode}`
              : `Mutate ${primaryMutationCode}`}
        </button>
        <button
          type="button"
          className={`hud-action-btn ${measureMode ? 'active' : ''}`}
          onClick={() => setMeasureMode((m) => !m)}
        >
          {locale === 'vi' ? 'Đo A' : 'Ruler A'}
        </button>
        <button
          type="button"
          className={`hud-action-btn ${autoRotate ? 'active' : ''}`}
          onClick={() => setAutoRotate((prev) => !prev)}
        >
          {autoRotate ? (locale === 'vi' ? 'Xoay Bật' : 'Orbit') : locale === 'vi' ? 'Xoay Tắt' : 'Static'}
        </button>
        <button type="button" className="hud-action-btn" onClick={onTogglePause}>
          {isPaused ? (locale === 'vi' ? 'Chạy' : 'Play') : locale === 'vi' ? 'Dừng' : 'Pause'}
        </button>
        <button
          type="button"
          className="hud-action-btn mono"
          aria-label="Zoom in 3D view"
          title={locale === 'vi' ? 'Phóng to (Ctrl+Cuộn)' : 'Zoom In (Ctrl+Scroll)'}
          onClick={() => controllerRef.current?.zoomBy(-3.2)}
        >
          +
        </button>
        <button
          type="button"
          className="hud-action-btn mono"
          aria-label="Zoom out 3D view"
          title={locale === 'vi' ? 'Thu nhỏ (Ctrl+Cuộn)' : 'Zoom Out (Ctrl+Scroll)'}
          onClick={() => controllerRef.current?.zoomBy(3.2)}
        >
          -
        </button>
        <button type="button" className="hud-action-btn" onClick={onResetCamera}>
          {locale === 'vi' ? 'Đặt Lại' : 'Reset'}
        </button>
        <button
          type="button"
          className={`hud-action-btn mono ${shaderInspectorOpen ? 'active' : ''}`}
          onClick={async () => {
            const ctrl = controllerRef.current;
            const host = canvasHostRef.current?.parentElement;
            if (!ctrl || !host) return;
            if (!inspectorRef.current) {
              const mod = await import('../tools/liveShaderMaterialInspector');
              const handles = ctrl.getInspectorHandles();
              inspectorRef.current = new mod.LiveShaderMaterialInspector({
                scene: handles.scene,
                renderer: handles.renderer,
                sunLight: handles.sunLight,
                hudOffsetBottomPx: 52,
              });
            }
            const inst = inspectorRef.current;
            if (!inst) return;
            if (shaderInspectorOpen) {
              inst.unmountHud();
              setShaderInspectorOpen(false);
            } else {
              inst.mountHud(host);
              setShaderInspectorOpen(true);
            }
          }}
        >
          Shader
        </button>
      </div>
    </div>
  );
};
