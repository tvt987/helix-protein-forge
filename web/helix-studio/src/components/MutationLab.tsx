import React, { useMemo } from "react";
import {
  AMINO_ACIDS,
  AMINO_ACID_LIST,
  MutationScanResult,
  ProteinStructure,
  scanDeepMutational,
  scanPointMutation,
} from "../engines/proteinEngine";
import { Locale, TRANSLATIONS } from "../i18n/translations";

interface MutationLabProps {
  structure: ProteinStructure;
  selectedResSeq: number;
  mutantAa: string;
  onSelectResidue: (resSeq: number) => void;
  onSelectMutantAa: (aa: string) => void;
  locale: Locale;
}

export const MutationLab: React.FC<MutationLabProps> = ({
  structure,
  selectedResSeq,
  mutantAa,
  onSelectResidue,
  onSelectMutantAa,
  locale,
}) => {
  const t = TRANSLATIONS[locale];

  const validResSeq = useMemo(() => {
    const found = structure.residues.find((r) => r.resSeq === selectedResSeq);
    return found ? found.resSeq : structure.residues[0].resSeq;
  }, [structure, selectedResSeq]);

  const scanResult: MutationScanResult = useMemo(
    () => scanPointMutation(structure.targetId, validResSeq, mutantAa),
    [structure.targetId, validResSeq, mutantAa],
  );

  const deepScan: MutationScanResult[] = useMemo(
    () => scanDeepMutational(structure.targetId, validResSeq),
    [structure.targetId, validResSeq],
  );

  const posMax = Math.max(3.5, Math.ceil(Math.max(...deepScan.map((d) => d.deltaDeltaGFold), 0)));
  const negMax = Math.max(1.5, Math.ceil(Math.abs(Math.min(...deepScan.map((d) => d.deltaDeltaGFold), 0))));
  const ZERO_Y = 98;
  const POS_PX = 76;
  const NEG_PX = 40;

  const badgeClass =
    scanResult.classification === "STABILIZING"
      ? "badge-teal"
      : scanResult.classification === "NEUTRAL"
        ? "badge-cobalt"
        : scanResult.classification === "MODERATELY_DESTABILIZING"
          ? "badge-amber"
          : "badge-crimson";

  return (
    <div className="panel-card">
      <div className="card-header">
        <div>
          <div className="micro-label">{t.mutMicro}</div>
          <h3 className="card-title">{t.mutTitle}</h3>
        </div>
        <span className={`status-pill ${badgeClass}`}>
          {scanResult.mutationCode} // {scanResult.classification.replace(/_/g, " ")}
        </span>
      </div>

      {/* Clinical resistance mutation presets */}
      <div className="preset-strip">
        <span className="micro-label">{t.clinicalPresets}</span>
        <div className="preset-buttons">
          {structure.clinicalMutations.map((mut) => {
            const active = validResSeq === mut.resSeq && mutantAa === mut.mutantAa;
            return (
              <button
                key={mut.code}
                type="button"
                className={`preset-chip ${active ? "active" : ""}`}
                onClick={() => {
                  onSelectResidue(mut.resSeq);
                  onSelectMutantAa(mut.mutantAa);
                }}
                title={mut.note}
              >
                <span className="mono">{mut.code}</span>
                <span className="preset-note">{mut.note}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Residue & Amino Acid Controls */}
      <div className="mutation-controls">
        <label className="control-field">
          <span className="micro-label">
            {t.residueSite} ({structure.pdbId})
          </span>
          <select
            className="select-input"
            value={validResSeq}
            onChange={(e) => onSelectResidue(Number(e.target.value))}
          >
            {structure.residues.map((res) => (
              <option key={res.resSeq} value={res.resSeq}>
                {res.code3} {res.resSeq} ({res.aa}) - {res.segmentName}
                {res.isPocketAnchor ? " [POCKET]" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="control-field">
          <span className="micro-label">{t.subAminoAcid}</span>
          <select
            className="select-input"
            value={mutantAa}
            onChange={(e) => onSelectMutantAa(e.target.value)}
          >
            {AMINO_ACID_LIST.map((code) => (
              <option key={code} value={code}>
                {code} - {AMINO_ACIDS[code].name} ({AMINO_ACIDS[code].code3})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Key Thermodynamic Readouts */}
      <div className="kpi-row-4">
        <div className="kpi-tile">
          <span className="stat-label">{t.foldingDdg}</span>
          <span
            className={`kpi-val ${
              scanResult.deltaDeltaGFold > 1.0
                ? "text-crimson"
                : scanResult.deltaDeltaGFold < -0.5
                  ? "text-teal"
                  : "text-cobalt"
            }`}
          >
            {scanResult.deltaDeltaGFold >= 0 ? "+" : ""}
            {scanResult.deltaDeltaGFold.toFixed(2)}
          </span>
          <span className="stat-sub">{t.destabilizesHint}</span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">{t.bindingResDdg}</span>
          <span className={`kpi-val ${scanResult.deltaDeltaGBind > 0.8 ? "text-crimson" : "text-teal"}`}>
            +{scanResult.deltaDeltaGBind.toFixed(2)}
          </span>
          <span className="stat-sub">
            {scanResult.isPocketAnchor ? t.activeCleftAnchor : t.distalSite}
          </span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">{t.kdAffinityShift}</span>
          <span className={`kpi-val ${scanResult.foldChangeKd > 5 ? "text-crimson" : "text-ink"}`}>
            {scanResult.foldChangeKd.toFixed(1)}x
          </span>
          <span className="stat-sub">exp(ddG_bind / RT)</span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">{t.contextLabel}</span>
          <span className="kpi-val text-cobalt">{scanResult.secondaryStructure}</span>
          <span className="stat-sub">
            {scanResult.wildTypeName} -&gt; {scanResult.mutantName}
          </span>
        </div>
      </div>

      {/* Energetic Decomposition Table */}
      <div className="decomp-grid">
        <div className="decomp-item">
          <span>{t.hydroSolvation}</span>
          <strong className="mono">{scanResult.components.hydrophobicCore.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>{t.stericVolume}</span>
          <strong className="mono">{scanResult.components.stericVolume.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>{t.secondaryProp}</span>
          <strong className="mono">{scanResult.components.secondaryPropensity.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>{t.buriedElectrostatic}</span>
          <strong className="mono">{scanResult.components.electrostaticStrain.toFixed(3)} kcal/mol</strong>
        </div>
      </div>

      {/* Deep Mutational Scanning SVG Bar Chart across all 20 Amino Acids */}
      <div className="dms-block">
        <div className="dms-header">
          <span className="micro-label">
            {t.dmsHeaderPrefix} {validResSeq} {t.dmsHeaderSuffix}
          </span>
          <span className="mono-chip">
            WT: {scanResult.wildTypeAa} | SEL: {scanResult.mutationCode} (
            {scanResult.deltaDeltaGFold >= 0 ? "+" : ""}
            {scanResult.deltaDeltaGFold.toFixed(2)})
          </span>
        </div>

        <svg viewBox="0 0 640 168" className="dms-svg" role="img" aria-label="Deep mutational scan bar chart">
          {/* Gridlines */}
          <line x1={32} y1={ZERO_Y - POS_PX} x2={628} y2={ZERO_Y - POS_PX} stroke="#E2E8F0" strokeWidth={1} />
          <line
            x1={32}
            y1={ZERO_Y - POS_PX / 2}
            x2={628}
            y2={ZERO_Y - POS_PX / 2}
            stroke="#E2E8F0"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <line x1={32} y1={ZERO_Y + NEG_PX} x2={628} y2={ZERO_Y + NEG_PX} stroke="#E2E8F0" strokeWidth={1} />
          <line x1={32} y1={ZERO_Y} x2={628} y2={ZERO_Y} stroke="#94A3B8" strokeWidth={1.2} />

          <text x={26} y={ZERO_Y + 3} textAnchor="end" className="svg-axis-tick">
            0
          </text>
          <text x={26} y={ZERO_Y - POS_PX + 3} textAnchor="end" className="svg-axis-tick">
            +{posMax.toFixed(0)}
          </text>
          <text x={26} y={ZERO_Y + NEG_PX + 3} textAnchor="end" className="svg-axis-tick">
            -{negMax.toFixed(0)}
          </text>

          {deepScan.map((entry, idx) => {
            const x = 36 + idx * 29.6;
            const val = entry.deltaDeltaGFold;
            const barH =
              val >= 0
                ? Math.min(POS_PX, (val / posMax) * POS_PX)
                : Math.min(NEG_PX, (Math.abs(val) / negMax) * NEG_PX);
            const y = val >= 0 ? ZERO_Y - barH : ZERO_Y;
            const isSelected = entry.mutantAa === mutantAa;
            const isWt = entry.mutantAa === entry.wildTypeAa;
            const fill = isWt
              ? "#94A3B8"
              : val > 2.0
                ? "#E11D48"
                : val > 0.5
                  ? "#F59E0B"
                  : val < -0.5
                    ? "#0D9488"
                    : "#1D4ED8";

            return (
              <g
                key={entry.mutantAa}
                style={{ cursor: "pointer" }}
                onClick={() => onSelectMutantAa(entry.mutantAa)}
              >
                <title>
                  {entry.mutationCode}: ddG_fold = {val.toFixed(2)} kcal/mol
                </title>
                <rect
                  x={x}
                  y={Math.max(ZERO_Y - POS_PX, y)}
                  width={20}
                  height={Math.max(3, barH)}
                  rx={2}
                  fill={fill}
                  fillOpacity={isSelected ? 1 : 0.78}
                  stroke={isSelected ? "#0F172A" : "none"}
                  strokeWidth={isSelected ? 2 : 0}
                />
                <text
                  x={x + 10}
                  y={159}
                  textAnchor="middle"
                  className={isSelected ? "svg-bar-label-active" : "svg-axis-tick"}
                >
                  {entry.mutantAa}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
