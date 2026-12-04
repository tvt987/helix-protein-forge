import React, { useMemo, useState } from "react";
import {
  AdmetResult,
  DockingParams,
  DockingResult,
  LigandSpec,
  MD_DENAT_TEMP_K,
  MD_PHYSIO_TEMP_K,
  ProteinStructure,
  simulateMdTrajectory,
  simulatePkpdDosing,
} from "../engines/proteinEngine";
import { Locale, TRANSLATIONS } from "../i18n/translations";

interface MdPkpdLabProps {
  structure: ProteinStructure;
  activeLigand: LigandSpec;
  docking: DockingResult;
  dockingParams: DockingParams;
  admet: AdmetResult;
  locale: Locale;
}

function triggerJsonDownload(filename: string, payload: unknown): void {
  const text = JSON.stringify(payload, null, 2);
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const MdPkpdLab: React.FC<MdPkpdLabProps> = ({
  structure,
  activeLigand,
  docking,
  dockingParams,
  admet,
  locale,
}) => {
  const t = TRANSLATIONS[locale];

  // Molecular Dynamics (100 ns) state
  const [mdTempK, setMdTempK] = useState<number>(MD_PHYSIO_TEMP_K);
  const [ionicM, setIonicM] = useState<number>(0.15);
  const [durationNs, setDurationNs] = useState<number>(100);
  const [injectClashStress, setInjectClashStress] = useState<boolean>(false);
  const [mdHoverIdx, setMdHoverIdx] = useState<number | null>(null);

  // 1-Compartment Oral PK/PD (72 h) state
  const [doseMg, setDoseMg] = useState<number>(80);
  const [bioavailF, setBioavailF] = useState<number>(0.7);
  const [halfLifeH, setHalfLifeH] = useState<number>(16);
  const [vdLiters, setVdLiters] = useState<number>(250);
  const [intervalH, setIntervalH] = useState<number>(24);
  const [toxicCmaxNm, setToxicCmaxNm] = useState<number>(1000);
  const [autoIc50, setAutoIc50] = useState<boolean>(true);
  const [manualIc50Nm, setManualIc50Nm] = useState<number>(35);
  const [pkHoverIdx, setPkHoverIdx] = useState<number | null>(null);

  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const mdResult = useMemo(
    () =>
      simulateMdTrajectory({
        targetId: structure.targetId,
        ligandId: activeLigand.id,
        temperatureK: mdTempK,
        durationNs,
        steps: 51,
        solventIonicStrengthM: ionicM,
        offsetX: injectClashStress ? 1.8 : (dockingParams.offsetX ?? 0),
        offsetY: dockingParams.offsetY ?? 0,
        offsetZ: dockingParams.offsetZ ?? 0,
        torsionDeg: dockingParams.torsionDeg ?? 0,
        ph: dockingParams.ph ?? 7.4,
      }),
    [
      structure.targetId,
      activeLigand.id,
      mdTempK,
      durationNs,
      ionicM,
      injectClashStress,
      dockingParams.offsetX,
      dockingParams.offsetY,
      dockingParams.offsetZ,
      dockingParams.torsionDeg,
      dockingParams.ph,
    ],
  );

  const pkResult = useMemo(
    () =>
      simulatePkpdDosing({
        targetId: structure.targetId,
        ligandId: activeLigand.id,
        doseMg,
        bioavailabilityF: bioavailF,
        halfLifeH,
        vdLiters,
        dosingIntervalH: intervalH,
        durationH: 72,
        ic50Nm: autoIc50 ? null : manualIc50Nm,
        toxicCmaxNm,
        steps: 145,
      }),
    [
      structure.targetId,
      activeLigand.id,
      doseMg,
      bioavailF,
      halfLifeH,
      vdLiters,
      intervalH,
      autoIc50,
      manualIc50Nm,
      toxicCmaxNm,
    ],
  );

  // MD Chart geometry (Dual stacked SVG: RMSD top + MM-GBSA bottom)
  const MD_W = 580;
  const MD_H = 308;
  const MD_PAD_L = 48;
  const MD_PAD_R = 16;
  const MD_PLOT_W = MD_W - MD_PAD_L - MD_PAD_R;
  const RMSD_TOP = 16;
  const RMSD_H = 150;
  const MM_TOP = 194;
  const MM_H = 84;

  const rmsdYMax = useMemo(() => {
    const peak = Math.max(4.6, mdResult.maxLigandRmsdA + 0.7, mdResult.maxBackboneRmsdA + 0.5);
    return Math.ceil(peak);
  }, [mdResult.maxLigandRmsdA, mdResult.maxBackboneRmsdA]);

  const mmBounds = useMemo(() => {
    const vals = mdResult.frames.map((f) => f.mmgbsaKcalMol);
    const minV = Math.min(-14.0, Math.floor(Math.min(...vals) - 1.5));
    const maxV = Math.max(2.0, Math.ceil(Math.max(...vals) + 1.5));
    return { minV, maxV };
  }, [mdResult.frames]);

  const mdToX = (timeNs: number) => MD_PAD_L + (timeNs / Math.max(1, mdResult.durationNs)) * MD_PLOT_W;
  const rmsdToY = (rmsdA: number) => RMSD_TOP + RMSD_H - (rmsdA / rmsdYMax) * RMSD_H;
  const mmToY = (dg: number) =>
    MM_TOP + MM_H - ((dg - mmBounds.minV) / Math.max(1, mmBounds.maxV - mmBounds.minV)) * MM_H;

  const bbPath = useMemo(
    () =>
      mdResult.frames
        .map((f, i) => `${i === 0 ? "M" : "L"}${mdToX(f.timeNs).toFixed(1)},${rmsdToY(f.backboneRmsdA).toFixed(1)}`)
        .join(" "),
    [mdResult.frames, mdResult.durationNs, rmsdYMax],
  );

  const ligPath = useMemo(
    () =>
      mdResult.frames
        .map((f, i) => `${i === 0 ? "M" : "L"}${mdToX(f.timeNs).toFixed(1)},${rmsdToY(f.ligandRmsdA).toFixed(1)}`)
        .join(" "),
    [mdResult.frames, mdResult.durationNs, rmsdYMax],
  );

  const mmPath = useMemo(
    () =>
      mdResult.frames
        .map((f, i) => `${i === 0 ? "M" : "L"}${mdToX(f.timeNs).toFixed(1)},${mmToY(f.mmgbsaKcalMol).toFixed(1)}`)
        .join(" "),
    [mdResult.frames, mdResult.durationNs, mmBounds],
  );

  const activeMdFrame =
    mdHoverIdx !== null && mdResult.frames[mdHoverIdx]
      ? mdResult.frames[mdHoverIdx]
      : mdResult.frames[mdResult.frames.length - 1];

  // PK/PD Chart geometry (72-hour Plasma Concentration vs IC50 & Toxic Cmax)
  const PK_W = 580;
  const PK_H = 308;
  const PK_PAD_L = 54;
  const PK_PAD_R = 16;
  const PK_PAD_T = 20;
  const PK_PAD_B = 34;
  const PK_PLOT_W = PK_W - PK_PAD_L - PK_PAD_R;
  const PK_PLOT_H = PK_H - PK_PAD_T - PK_PAD_B;

  const pkYMax = useMemo(() => {
    const raw = Math.max(pkResult.cMaxNm * 1.15, pkResult.parameters.toxicCmaxNm * 1.25, pkResult.parameters.ic50Nm * 3.0);
    return Math.ceil(raw / 100) * 100;
  }, [pkResult.cMaxNm, pkResult.parameters.toxicCmaxNm, pkResult.parameters.ic50Nm]);

  const pkToX = (tH: number) => PK_PAD_L + (tH / 72.0) * PK_PLOT_W;
  const pkToY = (cNm: number) => PK_PAD_T + PK_PLOT_H - (Math.min(cNm, pkYMax) / pkYMax) * PK_PLOT_H;

  const pkLinePath = useMemo(
    () =>
      pkResult.curve
        .map((pt, i) => `${i === 0 ? "M" : "L"}${pkToX(pt.timeH).toFixed(1)},${pkToY(pt.concentrationNm).toFixed(1)}`)
        .join(" "),
    [pkResult.curve, pkYMax],
  );

  const pkAreaPath = useMemo(() => {
    const baseY = (PK_PAD_T + PK_PLOT_H).toFixed(1);
    return `${pkLinePath} L${pkToX(72).toFixed(1)},${baseY} L${pkToX(0).toFixed(1)},${baseY} Z`;
  }, [pkLinePath]);

  const activePkPoint =
    pkHoverIdx !== null && pkResult.curve[pkHoverIdx]
      ? pkResult.curve[pkHoverIdx]
      : pkResult.curve.reduce((best, pt) => (pt.concentrationNm > best.concentrationNm ? pt : best), pkResult.curve[0]);

  // Unified 4-Gate Pre-Clinical Readiness Evaluation
  const gateDockingPass = docking.deltaGKcalMol <= -9.0 && docking.clashCount === 0;
  const gateMdPass = !mdResult.ligandUnbound;
  const gatePkpdPass = !pkResult.toxicBreach && pkResult.timeInWindowPct >= 75.0;
  const gateAdmetPass = admet.lipinskiPass;
  const allGatesGo = gateDockingPass && gateMdPass && gatePkpdPass && gateAdmetPass;

  const applyMdPreset = (preset: "PHYSIO" | "BODY" | "DENAT" | "CLASH") => {
    if (preset === "PHYSIO") {
      setMdTempK(MD_PHYSIO_TEMP_K);
      setIonicM(0.15);
      setDurationNs(100);
      setInjectClashStress(false);
    } else if (preset === "BODY") {
      setMdTempK(310.15);
      setIonicM(0.15);
      setDurationNs(100);
      setInjectClashStress(false);
    } else if (preset === "DENAT") {
      setMdTempK(MD_DENAT_TEMP_K);
      setIonicM(0.15);
      setDurationNs(100);
      setInjectClashStress(false);
    } else {
      setMdTempK(MD_PHYSIO_TEMP_K);
      setIonicM(0.15);
      setDurationNs(100);
      setInjectClashStress(true);
    }
  };

  const applyPkPreset = (preset: "STD" | "BID" | "TOXIC" | "LOW") => {
    if (preset === "STD") {
      setDoseMg(80);
      setBioavailF(0.7);
      setHalfLifeH(16);
      setVdLiters(250);
      setIntervalH(24);
      setToxicCmaxNm(1000);
      setAutoIc50(true);
    } else if (preset === "BID") {
      setDoseMg(40);
      setBioavailF(0.7);
      setHalfLifeH(12);
      setVdLiters(250);
      setIntervalH(12);
      setToxicCmaxNm(1000);
      setAutoIc50(true);
    } else if (preset === "TOXIC") {
      setDoseMg(240);
      setBioavailF(0.75);
      setHalfLifeH(16);
      setVdLiters(250);
      setIntervalH(24);
      setToxicCmaxNm(1000);
      setAutoIc50(true);
    } else {
      setDoseMg(10);
      setBioavailF(0.45);
      setHalfLifeH(6);
      setVdLiters(320);
      setIntervalH(24);
      setToxicCmaxNm(1000);
      setAutoIc50(false);
      setManualIc50Nm(50);
    }
  };

  const handleExportPreclinicalReport = () => {
    const filename = `${structure.targetId}_${activeLigand.id}_preclinical_lead_report_v2.json`;
    const report = {
      schemaVersion: "2.0.0",
      studio: "Helix Protein Forge",
      generatedAt: new Date().toISOString(),
      preClinicalDecision: {
        verdict: allGatesGo ? "GO_ADVANCE_TO_IND" : "HOLD_OPTIMIZE_LEAD",
        gates: {
          dockingAffinityPass: gateDockingPass,
          md100nsStabilityPass: gateMdPass,
          pkpd72hTherapeuticWindowPass: gatePkpdPass,
          lipinskiRo5Pass: gateAdmetPass,
        },
      },
      target: {
        targetId: structure.targetId,
        name: structure.name,
        pdbId: structure.pdbId,
        uniprotId: structure.uniprotId,
        meanPlddt: structure.meanPlddt,
        ramachandranFavoredPct: structure.ramachandranSummary.favoredPct,
      },
      ligand: {
        ligandId: activeLigand.id,
        name: activeLigand.name,
        chemblId: activeLigand.chemblId,
        formula: activeLigand.formula,
        molecularWeight: activeLigand.molecularWeight,
      },
      dockingThermodynamics: {
        deltaGKcalMol: docking.deltaGKcalMol,
        kdNm: docking.kdNm,
        pKd: docking.pKd,
        ligandEfficiency: docking.ligandEfficiency,
        bindingState: docking.bindingState,
        hbondCount: docking.hbondCount,
        clashCount: docking.clashCount,
        energyBreakdown: docking.energyBreakdown,
      },
      molecularDynamics100ns: {
        temperatureK: mdResult.temperatureK,
        durationNs: mdResult.durationNs,
        unbindingThresholdA: mdResult.unbindingThresholdA,
        meanBackboneRmsdA: mdResult.meanBackboneRmsdA,
        maxBackboneRmsdA: mdResult.maxBackboneRmsdA,
        meanLigandRmsdA: mdResult.meanLigandRmsdA,
        maxLigandRmsdA: mdResult.maxLigandRmsdA,
        meanMmgbsaKcalMol: mdResult.meanMmgbsaKcalMol,
        finalMmgbsaKcalMol: mdResult.finalMmgbsaKcalMol,
        ligandUnbound: mdResult.ligandUnbound,
        unbindingTimeNs: mdResult.unbindingTimeNs,
        residenceStabilityScore: mdResult.residenceStabilityScore,
        stabilityClass: mdResult.stabilityClass,
        frames: mdResult.frames,
      },
      pharmacokinetics72h: {
        parameters: pkResult.parameters,
        dockingKdNm: pkResult.dockingKdNm,
        kePerH: pkResult.kePerH,
        clearanceLPerH: pkResult.clearanceLPerH,
        cMaxNm: pkResult.cMaxNm,
        tMaxH: pkResult.tMaxH,
        cTroughEndNm: pkResult.cTroughEndNm,
        auc0ToEndNmH: pkResult.auc0ToEndNmH,
        timeInWindowPct: pkResult.timeInWindowPct,
        meanTargetOccupancyPct: pkResult.meanTargetOccupancyPct,
        therapeuticIndexRatio: pkResult.therapeuticIndexRatio,
        toxicBreach: pkResult.toxicBreach,
        dosingStatus: pkResult.dosingStatus,
        curveSampledHourly: pkResult.curve.filter((_, idx) => idx % 2 === 0),
      },
      admetSummary: {
        lipinskiPass: admet.lipinskiPass,
        lipinskiViolations: admet.lipinskiViolations,
        veberPass: admet.veberPass,
        qedScore: admet.qedScore,
        logBB: admet.logBB,
        bbbPermeability: admet.bbbPermeability,
        giAbsorption: admet.giAbsorption,
      },
    };
    triggerJsonDownload(filename, report);
    setExportNotice(filename);
  };

  const mdBadgeTone =
    mdResult.stabilityClass === "THERMALLY_STABLE"
      ? "badge-teal"
      : mdResult.stabilityClass === "METASTABLE_DRIFT"
        ? "badge-amber"
        : "badge-crimson";

  const pkBadgeTone =
    pkResult.dosingStatus === "THERAPEUTIC_WINDOW_LOCK"
      ? "badge-teal"
      : pkResult.dosingStatus === "PARTIAL_COVERAGE"
        ? "badge-amber"
        : "badge-crimson";

  const handleMdPointer = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * MD_W;
    const clamped = Math.max(MD_PAD_L, Math.min(MD_PAD_L + MD_PLOT_W, svgX));
    const frac = (clamped - MD_PAD_L) / MD_PLOT_W;
    const idx = Math.round(frac * (mdResult.frames.length - 1));
    setMdHoverIdx(idx);
  };

  const handlePkPointer = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * PK_W;
    const clamped = Math.max(PK_PAD_L, Math.min(PK_PAD_L + PK_PLOT_W, svgX));
    const frac = (clamped - PK_PAD_L) / PK_PLOT_W;
    const idx = Math.round(frac * (pkResult.curve.length - 1));
    setPkHoverIdx(idx);
  };

  const rmsdThresholdY = rmsdToY(mdResult.unbindingThresholdA);
  const pkIc50Y = pkToY(pkResult.parameters.ic50Nm);
  const pkToxicY = pkToY(pkResult.parameters.toxicCmaxNm);

  return (
    <div className="md-pkpd-stack">
      <div className="md-pkpd-grid">
        {/* LEFT PANEL: 100 ns Molecular Dynamics RMSD & MM-GBSA Simulator */}
        <div className="panel-card">
          <div className="card-header">
            <div>
              <div className="micro-label">{t.mdMicro}</div>
              <h3 className="card-title">{t.mdTitle}</h3>
            </div>
            <span className={`status-pill ${mdBadgeTone}`}>
              {mdResult.stabilityClass.replace(/_/g, " ")}
            </span>
          </div>

          <div className="pose-presets">
            <button
              type="button"
              className={`preset-btn ${mdTempK === 300 && !injectClashStress ? "preset-active" : ""}`}
              onClick={() => applyMdPreset("PHYSIO")}
            >
              {t.mdPreset300}
            </button>
            <button
              type="button"
              className={`preset-btn ${Math.abs(mdTempK - 310.15) < 0.5 && !injectClashStress ? "preset-active" : ""}`}
              onClick={() => applyMdPreset("BODY")}
            >
              {t.mdPreset310}
            </button>
            <button
              type="button"
              className={`preset-btn preset-danger ${mdTempK === 340 && !injectClashStress ? "preset-active-danger" : ""}`}
              onClick={() => applyMdPreset("DENAT")}
            >
              {t.mdPreset340}
            </button>
            <button
              type="button"
              className={`preset-btn preset-danger ${injectClashStress ? "preset-active-danger" : ""}`}
              onClick={() => applyMdPreset("CLASH")}
            >
              {t.mdPresetClash}
            </button>
          </div>

          {/* MD KPI Tiles */}
          <div className="kpi-row-4">
            <div className="kpi-tile">
              <span className="stat-label">{t.mdMaxLigRmsd}</span>
              <span className={`kpi-val ${mdResult.ligandUnbound ? "text-crimson" : "text-teal"}`}>
                {mdResult.maxLigandRmsdA.toFixed(2)} A
              </span>
              <span className="stat-sub">
                {mdResult.unbindingTimeNs !== null
                  ? `${t.mdUnbindDetected} ${mdResult.unbindingTimeNs.toFixed(0)} ns`
                  : t.mdBoundLocked}
              </span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.mdMeanBbRmsd}</span>
              <span className="kpi-val text-cobalt">{mdResult.meanBackboneRmsdA.toFixed(2)} A</span>
              <span className="stat-sub">max {mdResult.maxBackboneRmsdA.toFixed(2)} A</span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.mdMeanMmgbsa}</span>
              <span className={`kpi-val ${mdResult.finalMmgbsaKcalMol > -5 ? "text-crimson" : "text-teal"}`}>
                {mdResult.meanMmgbsaKcalMol.toFixed(2)}
              </span>
              <span className="stat-sub">end {mdResult.finalMmgbsaKcalMol.toFixed(2)} kcal/mol</span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.mdResidenceScore}</span>
              <span
                className={`kpi-val ${
                  mdResult.residenceStabilityScore >= 70
                    ? "text-teal"
                    : mdResult.residenceStabilityScore >= 40
                      ? "text-amber"
                      : "text-crimson"
                }`}
              >
                {mdResult.residenceStabilityScore.toFixed(1)}/100
              </span>
              <span className="stat-sub">
                Tm {mdResult.meltingMidpointK.toFixed(1)} K | H-B {mdResult.meanHbondOccupancyPct.toFixed(0)}%
              </span>
            </div>
          </div>

          {/* Interactive Dual SVG Chart 1: RMSD (top) + MM-GBSA (bottom) */}
          <div className="chart-frame">
            <div className="chart-legend-bar">
              <span className="micro-label">{t.mdChartTitle}</span>
              <div className="chart-legend-items">
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#1D4ED8" }} />
                  {t.mdBackboneLegend}
                </span>
                <span className="legend-item">
                  <span
                    className="swatch"
                    style={{ background: mdResult.ligandUnbound ? "#E11D48" : "#0D9488" }}
                  />
                  {t.mdLigandLegend}
                </span>
                <span className="legend-item">
                  <span className="swatch-line" style={{ borderColor: "#E11D48" }} />
                  {t.mdThresholdLegend}
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${MD_W} ${MD_H}`}
              className="telemetry-svg"
              role="img"
              aria-label="100 nanosecond Molecular Dynamics RMSD and MM-GBSA trajectory chart"
              onMouseMove={handleMdPointer}
              onClick={handleMdPointer}
              onMouseLeave={() => setMdHoverIdx(null)}
            >
              {/* Top RMSD Panel background */}
              <rect
                x={MD_PAD_L}
                y={RMSD_TOP}
                width={MD_PLOT_W}
                height={RMSD_H}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* Unbinding Danger Zone (> 3.5 A) */}
              <rect
                x={MD_PAD_L}
                y={RMSD_TOP}
                width={MD_PLOT_W}
                height={Math.max(0, rmsdThresholdY - RMSD_TOP)}
                fill="#FFE4E6"
                fillOpacity={0.55}
              />

              {/* RMSD Y-Axis grid & ticks */}
              {[0, Math.round(rmsdYMax * 0.25), Math.round(rmsdYMax * 0.5), Math.round(rmsdYMax * 0.75), rmsdYMax]
                .filter((v, idx, arr) => arr.indexOf(v) === idx)
                .map((val) => {
                  const y = rmsdToY(val);
                  return (
                    <g key={`rmsd-y-${val}`}>
                      <line
                        x1={MD_PAD_L}
                        y1={y}
                        x2={MD_PAD_L + MD_PLOT_W}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                      />
                      <text x={MD_PAD_L - 7} y={y + 3} textAnchor="end" className="svg-axis-tick">
                        {val.toFixed(1)} A
                      </text>
                    </g>
                  );
                })}

              {/* 3.50 A Unbinding Threshold Dashed Line */}
              <line
                x1={MD_PAD_L}
                y1={rmsdThresholdY}
                x2={MD_PAD_L + MD_PLOT_W}
                y2={rmsdThresholdY}
                stroke="#E11D48"
                strokeWidth={1.5}
                strokeDasharray="5 3"
              />
              <text
                x={MD_PAD_L + MD_PLOT_W - 6}
                y={Math.max(RMSD_TOP + 11, rmsdThresholdY - 5)}
                textAnchor="end"
                className="svg-alert-label"
              >
                UNBINDING GATE 3.50 A
              </text>

              {/* Vertical Unbinding Time Marker */}
              {mdResult.unbindingTimeNs !== null && (
                <g>
                  <line
                    x1={mdToX(mdResult.unbindingTimeNs)}
                    y1={RMSD_TOP}
                    x2={mdToX(mdResult.unbindingTimeNs)}
                    y2={RMSD_TOP + RMSD_H}
                    stroke="#E11D48"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={mdToX(mdResult.unbindingTimeNs)}
                    cy={rmsdThresholdY}
                    r={4.2}
                    fill="#E11D48"
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                </g>
              )}

              {/* Backbone & Ligand RMSD Polylines */}
              <path d={bbPath} fill="none" stroke="#1D4ED8" strokeWidth={2.0} />
              <path
                d={ligPath}
                fill="none"
                stroke={mdResult.ligandUnbound ? "#E11D48" : "#0D9488"}
                strokeWidth={2.4}
              />

              {/* Bottom MM-GBSA Sub-Panel */}
              <text x={MD_PAD_L} y={MM_TOP - 6} className="svg-axis-title">
                {t.mdMmgbsaChartTitle}
              </text>
              <rect
                x={MD_PAD_L}
                y={MM_TOP}
                width={MD_PLOT_W}
                height={MM_H}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* Zero kcal/mol line */}
              {mmBounds.minV < 0 && mmBounds.maxV > 0 && (
                <line
                  x1={MD_PAD_L}
                  y1={mmToY(0)}
                  x2={MD_PAD_L + MD_PLOT_W}
                  y2={mmToY(0)}
                  stroke="#94A3B8"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
              )}

              {[mmBounds.minV, Math.round((mmBounds.minV + mmBounds.maxV) / 2), mmBounds.maxV].map((val) => {
                const y = mmToY(val);
                return (
                  <text key={`mm-y-${val}`} x={MD_PAD_L - 7} y={y + 3} textAnchor="end" className="svg-axis-tick">
                    {val > 0 ? `+${val}` : val}
                  </text>
                );
              })}

              <path d={mmPath} fill="none" stroke="#0EA5E9" strokeWidth={2.1} />

              {/* Shared X-Axis Ticks (ns) */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
                const tVal = mdResult.durationNs * frac;
                const x = mdToX(tVal);
                return (
                  <g key={`md-x-${frac}`}>
                    <line
                      x1={x}
                      y1={MM_TOP + MM_H}
                      x2={x}
                      y2={MM_TOP + MM_H + 4}
                      stroke="#94A3B8"
                      strokeWidth={1}
                    />
                    <text x={x} y={MM_TOP + MM_H + 16} textAnchor="middle" className="svg-axis-tick">
                      {tVal.toFixed(0)} ns
                    </text>
                  </g>
                );
              })}

              {/* Interactive Crosshair Scrubber */}
              {activeMdFrame && (
                <g>
                  <line
                    x1={mdToX(activeMdFrame.timeNs)}
                    y1={RMSD_TOP}
                    x2={mdToX(activeMdFrame.timeNs)}
                    y2={MM_TOP + MM_H}
                    stroke="#0F172A"
                    strokeWidth={1}
                    strokeOpacity={0.35}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={mdToX(activeMdFrame.timeNs)}
                    cy={rmsdToY(activeMdFrame.backboneRmsdA)}
                    r={3.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                  />
                  <circle
                    cx={mdToX(activeMdFrame.timeNs)}
                    cy={rmsdToY(activeMdFrame.ligandRmsdA)}
                    r={4}
                    fill={mdResult.ligandUnbound ? "#E11D48" : "#0D9488"}
                    stroke="#FFFFFF"
                    strokeWidth={1.4}
                  />
                  <circle
                    cx={mdToX(activeMdFrame.timeNs)}
                    cy={mmToY(activeMdFrame.mmgbsaKcalMol)}
                    r={3.5}
                    fill="#0EA5E9"
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                  />
                </g>
              )}
            </svg>

            <div className="scrub-bar">
              <span className="mono">
                t = {activeMdFrame.timeNs.toFixed(0)} ns | BB {activeMdFrame.backboneRmsdA.toFixed(2)} A | LIG{" "}
                {activeMdFrame.ligandRmsdA.toFixed(2)} A | MM-GBSA {activeMdFrame.mmgbsaKcalMol.toFixed(2)} kcal/mol |
                H-B {activeMdFrame.hbondOccupancyPct.toFixed(0)}%
              </span>
              <span className="scrub-hint">{t.mdHoverHint}</span>
            </div>
          </div>

          {/* MD Tuning Sliders */}
          <div className="sliders-grid">
            <label className="slider-row">
              <div className="slider-head">
                <span>{t.mdTempLabel}</span>
                <strong className="mono">
                  {mdTempK.toFixed(1)} K ({(mdTempK - 273.15).toFixed(1)} C)
                </strong>
              </div>
              <input
                type="range"
                min={270}
                max={370}
                step={1}
                value={mdTempK}
                onChange={(e) => setMdTempK(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.mdIonicLabel}</span>
                <strong className="mono">{ionicM.toFixed(2)} M</strong>
              </div>
              <input
                type="range"
                min={0}
                max={0.5}
                step={0.01}
                value={ionicM}
                onChange={(e) => setIonicM(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.mdHorizonLabel}</span>
                <strong className="mono">{durationNs} ns</strong>
              </div>
              <input
                type="range"
                min={20}
                max={150}
                step={10}
                value={durationNs}
                onChange={(e) => setDurationNs(Number(e.target.value))}
              />
            </label>

            <div className="slider-row">
              <div className="slider-head">
                <span>Initial Pose Stress Mode</span>
                <strong className={`mono ${injectClashStress ? "text-crimson" : "text-teal"}`}>
                  {injectClashStress ? "CLASH (+1.8 A)" : "LIVE TAB 01 POSE"}
                </strong>
              </div>
              <button
                type="button"
                className={`cam-btn ${injectClashStress ? "active" : ""}`}
                onClick={() => setInjectClashStress((prev) => !prev)}
              >
                {injectClashStress ? "RESTORE LIVE POSE" : "INJECT CLASH STRESS"}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: 72-Hour 1-Compartment Oral PK/PD Dosing Simulator */}
        <div className="panel-card">
          <div className="card-header">
            <div>
              <div className="micro-label">{t.pkMicro}</div>
              <h3 className="card-title">{t.pkTitle}</h3>
            </div>
            <span className={`status-pill ${pkBadgeTone}`}>
              {pkResult.dosingStatus.replace(/_/g, " ")}
            </span>
          </div>

          <div className="pose-presets">
            <button type="button" className="preset-btn" onClick={() => applyPkPreset("STD")}>
              {t.pkPresetStd}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPkPreset("BID")}>
              {t.pkPresetBid}
            </button>
            <button type="button" className="preset-btn preset-danger" onClick={() => applyPkPreset("TOXIC")}>
              {t.pkPresetToxic}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPkPreset("LOW")}>
              {t.pkPresetLow}
            </button>
          </div>

          {/* PK/PD KPI Tiles */}
          <div className="kpi-row-4">
            <div className="kpi-tile">
              <span className="stat-label">{t.pkCmaxTmax}</span>
              <span className={`kpi-val ${pkResult.toxicBreach ? "text-crimson" : "text-cobalt"}`}>
                {pkResult.cMaxNm.toFixed(0)} nM
              </span>
              <span className="stat-sub">
                Tmax {pkResult.tMaxH.toFixed(1)}h | C72 {pkResult.cTroughEndNm.toFixed(0)}
              </span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.pkWindowCov}</span>
              <span
                className={`kpi-val ${
                  pkResult.toxicBreach
                    ? "text-crimson"
                    : pkResult.timeInWindowPct >= 75
                      ? "text-teal"
                      : "text-amber"
                }`}
              >
                {pkResult.timeInWindowPct.toFixed(1)}%
              </span>
              <span className="stat-sub">
                {pkResult.timeInWindowH.toFixed(1)}h / 72h (TI {pkResult.therapeuticIndexRatio.toFixed(1)}x)
              </span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.pkTargetOcc}</span>
              <span className="kpi-val text-teal">{pkResult.meanTargetOccupancyPct.toFixed(1)}%</span>
              <span className="stat-sub">IC50 {pkResult.parameters.ic50Nm.toFixed(1)} nM</span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.pkAucClearance}</span>
              <span className="kpi-val text-ink">{(pkResult.auc0ToEndNmH / 1000).toFixed(1)}k</span>
              <span className="stat-sub">nM*h | CL {pkResult.clearanceLPerH.toFixed(1)} L/h</span>
            </div>
          </div>

          {/* Interactive SVG Chart 2: 72-Hour Plasma Concentration vs Therapeutic Window */}
          <div className="chart-frame">
            <div className="chart-legend-bar">
              <span className="micro-label">{t.pkChartTitle}</span>
              <div className="chart-legend-items">
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#CCFBF1", border: "1px solid #0D9488" }} />
                  {t.pkWindowBandLegend}
                </span>
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#FFE4E6", border: "1px solid #E11D48" }} />
                  {t.pkToxicBandLegend}
                </span>
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#1D4ED8" }} />
                  {t.pkConcLegend}
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${PK_W} ${PK_H}`}
              className="telemetry-svg"
              role="img"
              aria-label="72 hour oral PK/PD plasma concentration curve against IC50 and toxic Cmax"
              onMouseMove={handlePkPointer}
              onClick={handlePkPointer}
              onMouseLeave={() => setPkHoverIdx(null)}
            >
              {/* Background */}
              <rect
                x={PK_PAD_L}
                y={PK_PAD_T}
                width={PK_PLOT_W}
                height={PK_PLOT_H}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* Toxic Cmax Zone (> toxicCmaxNm) */}
              <rect
                x={PK_PAD_L}
                y={PK_PAD_T}
                width={PK_PLOT_W}
                height={Math.max(0, pkToxicY - PK_PAD_T)}
                fill="#FFE4E6"
                fillOpacity={0.62}
              />

              {/* Therapeutic Window Band [IC50, Toxic Cmax] */}
              <rect
                x={PK_PAD_L}
                y={pkToxicY}
                width={PK_PLOT_W}
                height={Math.max(0, pkIc50Y - pkToxicY)}
                fill="#CCFBF1"
                fillOpacity={0.38}
              />

              {/* Horizontal grid & Y ticks */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
                const val = pkYMax * frac;
                const y = pkToY(val);
                return (
                  <g key={`pk-y-${frac}`}>
                    <line
                      x1={PK_PAD_L}
                      y1={y}
                      x2={PK_PAD_L + PK_PLOT_W}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth={1}
                    />
                    <text x={PK_PAD_L - 7} y={y + 3} textAnchor="end" className="svg-axis-tick">
                      {val.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* Toxic Cmax Ceiling Line */}
              <line
                x1={PK_PAD_L}
                y1={pkToxicY}
                x2={PK_PAD_L + PK_PLOT_W}
                y2={pkToxicY}
                stroke="#E11D48"
                strokeWidth={1.5}
                strokeDasharray="5 3"
              />
              <text
                x={PK_PAD_L + PK_PLOT_W - 6}
                y={Math.max(PK_PAD_T + 11, pkToxicY - 5)}
                textAnchor="end"
                className="svg-alert-label"
              >
                TOXIC C_max {pkResult.parameters.toxicCmaxNm.toFixed(0)} nM
              </text>

              {/* IC50 / Kd Target Floor Line */}
              <line
                x1={PK_PAD_L}
                y1={pkIc50Y}
                x2={PK_PAD_L + PK_PLOT_W}
                y2={pkIc50Y}
                stroke="#0D9488"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <text
                x={PK_PAD_L + PK_PLOT_W - 6}
                y={Math.min(PK_PAD_T + PK_PLOT_H - 4, pkIc50Y - 4)}
                textAnchor="end"
                className="svg-teal-label"
              >
                IC50 FLOOR {pkResult.parameters.ic50Nm.toFixed(1)} nM (Kd {pkResult.dockingKdNm.toFixed(2)})
              </text>

              {/* Plasma Concentration Fill & Stroke */}
              <path
                d={pkAreaPath}
                fill={pkResult.toxicBreach ? "#E11D48" : "#1D4ED8"}
                fillOpacity={0.12}
              />
              <path
                d={pkLinePath}
                fill="none"
                stroke={pkResult.toxicBreach ? "#E11D48" : "#1D4ED8"}
                strokeWidth={2.4}
              />

              {/* Dose Administration Markers along X-axis */}
              {pkResult.doseTimesH.map((td) => {
                const x = pkToX(td);
                const yBase = PK_PAD_T + PK_PLOT_H;
                return (
                  <polygon
                    key={`dose-${td}`}
                    points={`${x},${yBase - 6} ${x - 4},${yBase + 1} ${x + 4},${yBase + 1}`}
                    fill="#0F172A"
                  />
                );
              })}

              {/* X-Axis ticks (hours) */}
              {[0, 12, 24, 36, 48, 60, 72].map((hr) => {
                const x = pkToX(hr);
                return (
                  <g key={`pk-x-${hr}`}>
                    <line
                      x1={x}
                      y1={PK_PAD_T + PK_PLOT_H}
                      x2={x}
                      y2={PK_PAD_T + PK_PLOT_H + 4}
                      stroke="#94A3B8"
                      strokeWidth={1}
                    />
                    <text x={x} y={PK_PAD_T + PK_PLOT_H + 17} textAnchor="middle" className="svg-axis-tick">
                      {hr}h
                    </text>
                  </g>
                );
              })}

              {/* Axis caption */}
              <text x={PK_PAD_L + PK_PLOT_W / 2} y={PK_H - 3} textAnchor="middle" className="svg-axis-title">
                TIME POST-INITIAL DOSE (HOURS) // BLACK MARKERS = ORAL DOSES
              </text>

              {/* Crosshair Scrubber */}
              {activePkPoint && (
                <g>
                  <line
                    x1={pkToX(activePkPoint.timeH)}
                    y1={PK_PAD_T}
                    x2={pkToX(activePkPoint.timeH)}
                    y2={PK_PAD_T + PK_PLOT_H}
                    stroke="#0F172A"
                    strokeWidth={1}
                    strokeOpacity={0.35}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={pkToX(activePkPoint.timeH)}
                    cy={pkToY(activePkPoint.concentrationNm)}
                    r={4.2}
                    fill={activePkPoint.aboveToxic ? "#E11D48" : activePkPoint.inWindow ? "#0D9488" : "#F59E0B"}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                </g>
              )}
            </svg>

            <div className="scrub-bar">
              <span className="mono">
                t = {activePkPoint.timeH.toFixed(1)} h | C(t) = {activePkPoint.concentrationNm.toFixed(1)} nM |
                Occupancy {activePkPoint.targetOccupancyPct.toFixed(1)}% |{" "}
                {activePkPoint.aboveToxic
                  ? "TOXIC BREACH"
                  : activePkPoint.inWindow
                    ? "IN WINDOW"
                    : "BELOW IC50"}
              </span>
              <span className="scrub-hint">{t.pkHoverHint}</span>
            </div>
          </div>

          {/* PK/PD Sliders */}
          <div className="sliders-grid">
            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkDoseLabel}</span>
                <strong className="mono">{doseMg} mg</strong>
              </div>
              <input
                type="range"
                min={5}
                max={400}
                step={5}
                value={doseMg}
                onChange={(e) => setDoseMg(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkBioavailLabel}</span>
                <strong className="mono">{(bioavailF * 100).toFixed(0)}% (F={bioavailF.toFixed(2)})</strong>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.02}
                value={bioavailF}
                onChange={(e) => setBioavailF(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkHalfLifeLabel}</span>
                <strong className="mono">{halfLifeH.toFixed(1)} h</strong>
              </div>
              <input
                type="range"
                min={2}
                max={48}
                step={0.5}
                value={halfLifeH}
                onChange={(e) => setHalfLifeH(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkVdLabel}</span>
                <strong className="mono">{vdLiters} L</strong>
              </div>
              <input
                type="range"
                min={50}
                max={800}
                step={10}
                value={vdLiters}
                onChange={(e) => setVdLiters(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkIntervalLabel}</span>
                <strong className="mono">q{intervalH}h</strong>
              </div>
              <input
                type="range"
                min={6}
                max={48}
                step={6}
                value={intervalH}
                onChange={(e) => setIntervalH(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.pkToxicCeilLabel}</span>
                <strong className="mono">{toxicCmaxNm} nM</strong>
              </div>
              <input
                type="range"
                min={300}
                max={2500}
                step={50}
                value={toxicCmaxNm}
                onChange={(e) => setToxicCmaxNm(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="ic50-toggle-row">
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={autoIc50}
                onChange={(e) => setAutoIc50(e.target.checked)}
              />
              <span>{t.pkAutoIc50Label}</span>
            </label>
            {!autoIc50 && (
              <label className="slider-row ic50-manual-slider">
                <div className="slider-head">
                  <span>{t.pkManualIc50Label}</span>
                  <strong className="mono">{manualIc50Nm} nM</strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={400}
                  step={5}
                  value={manualIc50Nm}
                  onChange={(e) => setManualIc50Nm(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Unified Pre-Clinical Lead Optimization Readiness Gate & 1-Click JSON Report */}
      <div className="panel-card preclinical-gate-card">
        <div className="card-header">
          <div>
            <div className="micro-label">{t.gateMicro}</div>
            <h3 className="card-title">{t.gateTitle}</h3>
          </div>
          <div className="toolbar-group">
            <span className={`status-pill ${allGatesGo ? "badge-teal" : "badge-crimson"}`}>
              {allGatesGo ? t.gateVerdictGo : t.gateVerdictHold}
            </span>
            <button type="button" className="btn-primary" onClick={handleExportPreclinicalReport}>
              {t.exportPreclinicalBtn}
            </button>
          </div>
        </div>

        <div className="gates-row-4">
          <div className={`gate-tile ${gateDockingPass ? "gate-pass" : "gate-fail"}`}>
            <span className="stat-label">{t.gateDocking}</span>
            <strong className="mono">
              dG {docking.deltaGKcalMol.toFixed(2)} kcal/mol | {gateDockingPass ? t.passBadge : t.violationBadge}
            </strong>
          </div>
          <div className={`gate-tile ${gateMdPass ? "gate-pass" : "gate-fail"}`}>
            <span className="stat-label">{t.gateMd}</span>
            <strong className="mono">
              Max {mdResult.maxLigandRmsdA.toFixed(2)} A @ {mdResult.temperatureK.toFixed(0)} K |{" "}
              {gateMdPass ? t.passBadge : t.violationBadge}
            </strong>
          </div>
          <div className={`gate-tile ${gatePkpdPass ? "gate-pass" : "gate-fail"}`}>
            <span className="stat-label">{t.gatePkpd}</span>
            <strong className="mono">
              {pkResult.timeInWindowPct.toFixed(1)}% Window | Cmax {pkResult.cMaxNm.toFixed(0)} nM |{" "}
              {gatePkpdPass ? t.passBadge : t.violationBadge}
            </strong>
          </div>
          <div className={`gate-tile ${gateAdmetPass ? "gate-pass" : "gate-fail"}`}>
            <span className="stat-label">{t.gateAdmet}</span>
            <strong className="mono">
              QED {admet.qedScore.toFixed(3)} ({admet.lipinskiViolations}v) |{" "}
              {gateAdmetPass ? t.passBadge : t.violationBadge}
            </strong>
          </div>
        </div>

        {exportNotice && (
          <div className="export-toast mono">
            EXPORTED PRE-CLINICAL DOSSIER: {exportNotice}
          </div>
        )}
      </div>
    </div>
  );
};
