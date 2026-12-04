import React, { useMemo, useState } from "react";
import {
  AGGREGATION_KD_THRESHOLD,
  ProteinStructure,
  evaluateInverseFolding,
} from "../engines/proteinEngine";
import { Locale, TRANSLATIONS } from "../i18n/translations";

interface InverseFoldLabProps {
  structure: ProteinStructure;
  locale: Locale;
}

function triggerFastaDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const InverseFoldLab: React.FC<InverseFoldLabProps> = ({ structure, locale }) => {
  const t = TRANSLATIONS[locale];

  const [samplingTemp, setSamplingTemp] = useState<number>(0.25);
  const [optimizeSolubility, setOptimizeSolubility] = useState<boolean>(false);
  const [preservePocket, setPreservePocket] = useState<boolean>(true);
  const [designSeed, setDesignSeed] = useState<number>(42);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const result = useMemo(
    () =>
      evaluateInverseFolding({
        targetId: structure.targetId,
        samplingTemperature: samplingTemp,
        optimizeSurfaceSolubility: optimizeSolubility,
        preservePocketAnchors: preservePocket,
        designSeed,
      }),
    [structure.targetId, samplingTemp, optimizeSolubility, preservePocket, designSeed],
  );

  // Dual stacked SVG geometry: Top Kyte-Doolittle KD7 hydropathy + Bottom Shannon Entropy bars
  const SVG_W = 640;
  const SVG_H = 312;
  const PAD_L = 50;
  const PAD_R = 16;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const KD_TOP = 16;
  const KD_H = 156;
  const ENT_TOP = 200;
  const ENT_H = 82;

  const kdMin = -3.6;
  const kdMax = Math.max(3.6, Math.ceil(Math.max(result.wtMaxHydropathy7, result.maxHydropathy7) + 0.6));
  const nRes = Math.max(2, result.residueCount);

  const idxToX = (idx: number) => PAD_L + (idx / (nRes - 1)) * PLOT_W;
  const kdToY = (val: number) => KD_TOP + KD_H - ((val - kdMin) / (kdMax - kdMin)) * KD_H;
  const entToY = (bits: number) => ENT_TOP + ENT_H - (Math.min(4.32, bits) / 4.32) * ENT_H;

  const wtKdPath = useMemo(
    () =>
      result.residues
        .map((r, i) => `${i === 0 ? "M" : "L"}${idxToX(i).toFixed(1)},${kdToY(r.wtHydropathy7).toFixed(1)}`)
        .join(" "),
    [result.residues, kdMax],
  );

  const desKdPath = useMemo(
    () =>
      result.residues
        .map((r, i) => `${i === 0 ? "M" : "L"}${idxToX(i).toFixed(1)},${kdToY(r.designedHydropathy7).toFixed(1)}`)
        .join(" "),
    [result.residues, kdMax],
  );

  const thresholdY = kdToY(AGGREGATION_KD_THRESHOLD);
  const zeroKdY = kdToY(0);

  const activeResidue =
    hoverIdx !== null && result.residues[hoverIdx]
      ? result.residues[hoverIdx]
      : result.residues[0];

  const handlePointer = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const clamped = Math.max(PAD_L, Math.min(PAD_L + PLOT_W, svgX));
    const frac = (clamped - PAD_L) / PLOT_W;
    setHoverIdx(Math.round(frac * (result.residues.length - 1)));
  };

  const applyThermostableConsensus = () => {
    setSamplingTemp(0.15);
    setOptimizeSolubility(true);
    setPreservePocket(true);
    setExportNotice(null);
  };

  const applyBaseline = () => {
    setSamplingTemp(0.25);
    setOptimizeSolubility(false);
    setPreservePocket(true);
    setExportNotice(null);
  };

  const applyExplore = () => {
    setSamplingTemp(0.8);
    setOptimizeSolubility(false);
    setPreservePocket(true);
    setExportNotice(null);
  };

  const handleDownloadFasta = () => {
    const tag = optimizeSolubility ? "thermostable" : "mpnn";
    const fname = `${result.targetId}_${tag}_T${samplingTemp.toFixed(2)}.fasta`;
    triggerFastaDownload(fname, result.fastaText);
    setExportNotice(fname);
  };

  const riskBadgeClass =
    result.solubilityRiskGrade === "LOW_RISK_OPTIMAL"
      ? "badge-teal"
      : result.solubilityRiskGrade === "MODERATE_RISK"
        ? "badge-amber"
        : "badge-crimson";

  return (
    <div className="if-stack">
      <div className="if-top-grid">
        {/* LEFT: Inverse-Folding Controls & Interactive Kyte-Doolittle + Shannon Entropy Dual SVG */}
        <div className="panel-card">
          <div className="card-header">
            <div>
              <div className="micro-label">{t.ifMicro}</div>
              <h3 className="card-title">{t.ifTitle}</h3>
            </div>
            <span className={`status-pill ${riskBadgeClass}`}>
              {result.solubilityRiskGrade.replace(/_/g, " ")}
            </span>
          </div>

          <div className="if-preset-bar">
            <button
              type="button"
              className="btn-primary"
              onClick={applyThermostableConsensus}
            >
              {t.ifOptimizeBtn}
            </button>
            <button
              type="button"
              className={`cam-btn ${!optimizeSolubility && samplingTemp === 0.25 ? "active" : ""}`}
              onClick={applyBaseline}
            >
              {t.ifBaselineBtn}
            </button>
            <button
              type="button"
              className={`cam-btn ${!optimizeSolubility && samplingTemp >= 0.75 ? "active" : ""}`}
              onClick={applyExplore}
            >
              {t.ifExploreBtn}
            </button>
          </div>

          {/* 4 Biologic Developability KPI Tiles */}
          <div className="kpi-row-4">
            <div className="kpi-tile">
              <span className="stat-label">{t.ifKpiRecovery}</span>
              <span className="kpi-val text-cobalt">{result.sequenceRecoveryPct.toFixed(1)}%</span>
              <span className="stat-sub">
                {result.mutationCount} mut / {result.residueCount} res
              </span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.ifKpiEntropy}</span>
              <span className="kpi-val text-ink">{result.meanShannonEntropyBits.toFixed(2)} b</span>
              <span className="stat-sub">Perplexity {result.perplexity.toFixed(2)}</span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.ifKpiPiCharge}</span>
              <span className="kpi-val text-teal">pI {result.isoelectricPointPi.toFixed(2)}</span>
              <span className="stat-sub">
                q(7.4) = {result.netChargePh74 >= 0 ? "+" : ""}
                {result.netChargePh74.toFixed(2)} | GRAVY {result.designedGravyScore.toFixed(2)}
              </span>
            </div>

            <div className="kpi-tile">
              <span className="stat-label">{t.ifKpiAggDev}</span>
              <span
                className={`kpi-val ${
                  result.aggregationResidueCount === 0
                    ? "text-teal"
                    : result.aggregationResidueCount <= 3
                      ? "text-amber"
                      : "text-crimson"
                }`}
              >
                {result.aggregationResidueCount} agg / {result.developabilityScore.toFixed(0)}
              </span>
              <span className="stat-sub">
                WT {result.wtAggregationResidueCount} agg | max KD {result.maxHydropathy7.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Interactive SVG Kyte-Doolittle Hydropathy + Shannon Entropy Dual Chart */}
          <div className="chart-frame">
            <div className="chart-legend-bar">
              <span className="micro-label">{t.ifChartTitle}</span>
              <div className="chart-legend-items">
                <span className="legend-item">
                  <span className="swatch-line" style={{ borderColor: "#94A3B8" }} />
                  {t.ifWtLegend}
                </span>
                <span className="legend-item">
                  <span
                    className="swatch"
                    style={{ background: result.aggregationResidueCount > 0 ? "#1D4ED8" : "#0D9488" }}
                  />
                  {t.ifDesignedLegend}
                </span>
                <span className="legend-item">
                  <span className="swatch-line" style={{ borderColor: "#E11D48" }} />
                  {t.ifThresholdLegend}
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="telemetry-svg"
              role="img"
              aria-label="Kyte-Doolittle 7-residue hydropathy and per-residue Shannon entropy chart"
              onMouseMove={handlePointer}
              onClick={handlePointer}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Top KD7 plot frame */}
              <rect
                x={PAD_L}
                y={KD_TOP}
                width={PLOT_W}
                height={KD_H}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* Crimson Aggregation Risk Zone (KD7 >= 1.60) */}
              <rect
                x={PAD_L}
                y={KD_TOP}
                width={PLOT_W}
                height={Math.max(0, thresholdY - KD_TOP)}
                fill="#FFE4E6"
                fillOpacity={0.58}
              />

              {/* Horizontal KD7 gridlines & ticks */}
              {[-3, -1.5, 0, 1.6, 3].map((val) => {
                if (val > kdMax || val < kdMin) return null;
                const y = kdToY(val);
                const isGate = val === 1.6;
                return (
                  <g key={`kd-y-${val}`}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + PLOT_W}
                      y2={y}
                      stroke={isGate ? "#E11D48" : val === 0 ? "#94A3B8" : "#E2E8F0"}
                      strokeWidth={isGate ? 1.5 : 1}
                      strokeDasharray={isGate ? "5 3" : val === 0 ? "3 3" : undefined}
                    />
                    <text x={PAD_L - 7} y={y + 3} textAnchor="end" className="svg-axis-tick">
                      {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              <text
                x={PAD_L + PLOT_W - 6}
                y={Math.max(KD_TOP + 11, thresholdY - 5)}
                textAnchor="end"
                className="svg-alert-label"
              >
                AGGREGATION GATE +1.60
              </text>

              {/* Wild-Type dashed reference curve */}
              <path
                d={wtKdPath}
                fill="none"
                stroke="#94A3B8"
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />

              {/* Designed KD7 curve */}
              <path
                d={desKdPath}
                fill="none"
                stroke={result.aggregationResidueCount === 0 ? "#0D9488" : "#1D4ED8"}
                strokeWidth={2.3}
              />

              {/* Highlight aggregation hotspots (crimson) and solubility mutations (emerald) */}
              {result.residues.map((res, idx) => {
                if (!res.inAggregationPatch && !res.mutated) return null;
                return (
                  <circle
                    key={`pt-${res.resSeq}`}
                    cx={idxToX(idx)}
                    cy={kdToY(res.designedHydropathy7)}
                    r={res.inAggregationPatch ? 4.0 : 3.2}
                    fill={res.inAggregationPatch ? "#E11D48" : "#0D9488"}
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                  />
                );
              })}

              {/* Bottom Shannon Entropy Sub-Chart */}
              <text x={PAD_L} y={ENT_TOP - 6} className="svg-axis-title">
                {t.ifEntropyChartTitle}
              </text>
              <rect
                x={PAD_L}
                y={ENT_TOP}
                width={PLOT_W}
                height={ENT_H}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {[0, 2, 4].map((b) => {
                const y = entToY(b);
                return (
                  <g key={`ent-${b}`}>
                    <line x1={PAD_L} y1={y} x2={PAD_L + PLOT_W} y2={y} stroke="#E2E8F0" strokeWidth={1} />
                    <text x={PAD_L - 7} y={y + 3} textAnchor="end" className="svg-axis-tick">
                      {b}b
                    </text>
                  </g>
                );
              })}

              {result.residues.map((res, idx) => {
                const barW = Math.max(4, PLOT_W / nRes - 2);
                const x = idxToX(idx) - barW / 2;
                const y = entToY(res.shannonEntropyBits);
                const h = Math.max(1.5, ENT_TOP + ENT_H - y);
                const fill = res.isPocketAnchor
                  ? "#0D9488"
                  : res.mutated
                    ? "#F59E0B"
                    : "#1D4ED8";
                return (
                  <rect
                    key={`ebar-${res.resSeq}`}
                    x={Math.max(PAD_L, x)}
                    y={y}
                    width={barW}
                    height={h}
                    fill={fill}
                    fillOpacity={hoverIdx === idx ? 1 : 0.78}
                  />
                );
              })}

              {/* Shared X-Axis Residue Sequence Ticks */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
                const idx = Math.round(frac * (result.residues.length - 1));
                const rNode = result.residues[idx];
                const x = idxToX(idx);
                return (
                  <g key={`x-res-${idx}`}>
                    <line
                      x1={x}
                      y1={ENT_TOP + ENT_H}
                      x2={x}
                      y2={ENT_TOP + ENT_H + 4}
                      stroke="#94A3B8"
                      strokeWidth={1}
                    />
                    <text x={x} y={ENT_TOP + ENT_H + 16} textAnchor="middle" className="svg-axis-tick">
                      #{rNode.resSeq}
                    </text>
                  </g>
                );
              })}

              {/* Zero reference label */}
              <line x1={PAD_L} y1={zeroKdY} x2={PAD_L} y2={zeroKdY} />

              {/* Crosshair */}
              {activeResidue && (
                <g>
                  <line
                    x1={idxToX(activeResidue.index)}
                    y1={KD_TOP}
                    x2={idxToX(activeResidue.index)}
                    y2={ENT_TOP + ENT_H}
                    stroke="#0F172A"
                    strokeWidth={1}
                    strokeOpacity={0.35}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={idxToX(activeResidue.index)}
                    cy={kdToY(activeResidue.designedHydropathy7)}
                    r={4.5}
                    fill={activeResidue.inAggregationPatch ? "#E11D48" : "#0D9488"}
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                  />
                </g>
              )}
            </svg>

            <div className="scrub-bar">
              <span className="mono">
                Site #{activeResidue.resSeq} ({activeResidue.wildTypeAa} -&gt; {activeResidue.designedAa}) |
                KD7 {activeResidue.wtHydropathy7.toFixed(2)} -&gt; {activeResidue.designedHydropathy7.toFixed(2)} |
                H = {activeResidue.shannonEntropyBits.toFixed(2)} b | p = {(activeResidue.chosenProbability * 100).toFixed(1)}%
              </span>
              <span className="scrub-hint">{t.ifHoverHint}</span>
            </div>
          </div>

          {/* Interactive Sampling Sliders & Toggles */}
          <div className="sliders-grid">
            <label className="slider-row">
              <div className="slider-head">
                <span>{t.ifTempLabel}</span>
                <strong className="mono">T = {samplingTemp.toFixed(2)}</strong>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={samplingTemp}
                onChange={(e) => setSamplingTemp(Number(e.target.value))}
              />
            </label>

            <label className="slider-row">
              <div className="slider-head">
                <span>{t.ifSeedLabel}</span>
                <strong className="mono">#{designSeed}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={200}
                step={1}
                value={designSeed}
                onChange={(e) => setDesignSeed(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="if-toggles-row">
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={optimizeSolubility}
                onChange={(e) => setOptimizeSolubility(e.target.checked)}
              />
              <span>{t.ifSurfaceToggle}</span>
            </label>
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={preservePocket}
                onChange={(e) => setPreservePocket(e.target.checked)}
              />
              <span>{t.ifPocketToggle}</span>
            </label>
          </div>
        </div>

        {/* RIGHT: Sequence Alignment Diff, Aggregation Patches & 1-Click FASTA Export */}
        <div className="if-right-col">
          <div className="panel-card">
            <div className="card-header">
              <div>
                <div className="micro-label">{t.ifAlignMicro}</div>
                <h3 className="card-title">{t.ifAlignTitle}</h3>
              </div>
              <div className="chart-legend-items">
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#CCFBF1", border: "1px solid #0D9488" }} />
                  {t.ifMutatedLegend}
                </span>
                <span className="legend-item">
                  <span className="swatch" style={{ background: "#DBEAFE", border: "1px solid #1D4ED8" }} />
                  {t.ifAnchorLegend}
                </span>
              </div>
            </div>

            <div className="seq-diff-grid" aria-label="Wild-type versus designed amino acid alignment">
              {result.residues.map((res) => (
                <button
                  key={res.resSeq}
                  type="button"
                  className={`seq-cell ${res.mutated ? "seq-mut" : ""} ${res.isPocketAnchor ? "seq-anchor" : ""} ${res.inAggregationPatch ? "seq-agg" : ""}`}
                  onMouseEnter={() => setHoverIdx(res.index)}
                  onClick={() => setHoverIdx(res.index)}
                  title={`#${res.resSeq}: ${res.wildTypeAa} -> ${res.designedAa} | KD7=${res.designedHydropathy7}`}
                >
                  <span className="seq-pos">{res.resSeq}</span>
                  <span className="seq-wt">{res.wildTypeAa}</span>
                  <span className="seq-des">{res.designedAa}</span>
                </button>
              ))}
            </div>

            <div className="micro-label">{t.ifPatchMicro}</div>
            {result.aggregationPatches.length > 0 ? (
              <div className="contact-table">
                {result.aggregationPatches.map((patch) => (
                  <div key={`${patch.startResSeq}-${patch.endResSeq}`} className="contact-row clash-row">
                    <span className="mono">
                      Res {patch.startResSeq}-{patch.endResSeq} ({patch.sequenceSlice})
                    </span>
                    <span className="mono text-crimson">{patch.length} res</span>
                    <span className="mono text-crimson">peak +{patch.peakHydropathy.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="patch-clear-box">{t.ifPatchClear}</div>
            )}
          </div>

          <div className="panel-card">
            <div className="card-header">
              <div>
                <div className="micro-label">{t.ifFastaMicro}</div>
                <h3 className="card-title">{t.ifFastaTitle}</h3>
              </div>
              <button type="button" className="btn-primary" onClick={handleDownloadFasta}>
                {t.ifDownloadFasta}
              </button>
            </div>

            {exportNotice && (
              <div className="export-toast mono">EXPORTED FASTA: {exportNotice}</div>
            )}

            <div className="code-preview-box">
              <div className="code-preview-bar">
                <span>
                  {result.targetId}_{optimizeSolubility ? "thermostable" : "mpnn"}.fasta
                </span>
                <span>2 SEQUENCES // {result.residueCount} AA</span>
              </div>
              <pre className="code-preview-pre fasta-pre">{result.fastaText}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
