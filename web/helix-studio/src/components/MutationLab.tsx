import React, { useMemo } from "react";
import {
  AMINO_ACIDS,
  AMINO_ACID_LIST,
  MutationScanResult,
  ProteinStructure,
  scanDeepMutational,
  scanPointMutation,
} from "../engines/proteinEngine";

interface MutationLabProps {
  structure: ProteinStructure;
  selectedResSeq: number;
  mutantAa: string;
  onSelectResidue: (resSeq: number) => void;
  onSelectMutantAa: (aa: string) => void;
}

export const MutationLab: React.FC<MutationLabProps> = ({
  structure,
  selectedResSeq,
  mutantAa,
  onSelectResidue,
  onSelectMutantAa,
}) => {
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

  const maxAbsDdg = Math.max(
    3.5,
    ...deepScan.map((item) => Math.abs(item.deltaDeltaGFold)),
  );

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
          <div className="micro-label">THERMODYNAMIC STABILITY &amp; RESISTANCE</div>
          <h3 className="card-title">Point-Mutation ddG Scanner &amp; Deep Mutational Profile</h3>
        </div>
        <span className={`status-pill ${badgeClass}`}>
          {scanResult.mutationCode} // {scanResult.classification.replace("_", " ")}
        </span>
      </div>

      {/* Clinical resistance mutation presets */}
      <div className="preset-strip">
        <span className="micro-label">CLINICAL PRESETS</span>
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
          <span className="micro-label">RESIDUE SITE ({structure.pdbId})</span>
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
          <span className="micro-label">SUBSTITUTION AMINO ACID</span>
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
          <span className="stat-label">FOLDING ddG</span>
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
          <span className="stat-sub">kcal/mol (+ destabilizes)</span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">BINDING RESISTANCE ddG</span>
          <span className={`kpi-val ${scanResult.deltaDeltaGBind > 0.8 ? "text-crimson" : "text-teal"}`}>
            +{scanResult.deltaDeltaGBind.toFixed(2)}
          </span>
          <span className="stat-sub">
            {scanResult.isPocketAnchor ? "Active cleft anchor" : "Distal allosteric site"}
          </span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">Kd AFFINITY SHIFT</span>
          <span className={`kpi-val ${scanResult.foldChangeKd > 5 ? "text-crimson" : "text-ink"}`}>
            {scanResult.foldChangeKd.toFixed(1)}x
          </span>
          <span className="stat-sub">exp(ddG_bind / RT)</span>
        </div>

        <div className="kpi-tile">
          <span className="stat-label">CONTEXT</span>
          <span className="kpi-val text-cobalt">{scanResult.secondaryStructure}</span>
          <span className="stat-sub">
            {scanResult.wildTypeName} -&gt; {scanResult.mutantName}
          </span>
        </div>
      </div>

      {/* Energetic Decomposition Table */}
      <div className="decomp-grid">
        <div className="decomp-item">
          <span>Hydrophobic Core Solvation</span>
          <strong className="mono">{scanResult.components.hydrophobicCore.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>Steric Volume / Cavity Strain</span>
          <strong className="mono">{scanResult.components.stericVolume.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>Secondary Propensity Shift</span>
          <strong className="mono">{scanResult.components.secondaryPropensity.toFixed(3)} kcal/mol</strong>
        </div>
        <div className="decomp-item">
          <span>Buried Electrostatic Strain</span>
          <strong className="mono">{scanResult.components.electrostaticStrain.toFixed(3)} kcal/mol</strong>
        </div>
      </div>

      {/* Deep Mutational Scanning SVG Bar Chart across all 20 Amino Acids */}
      <div className="dms-block">
        <div className="dms-header">
          <span className="micro-label">
            DEEP MUTATIONAL SCAN // ALL 20 SUBSTITUTIONS AT SITE {validResSeq} (CLICK BAR TO INSPECT)
          </span>
          <span className="mono-chip">WT: {scanResult.wildTypeAa}</span>
        </div>

        <svg viewBox="0 0 640 164" className="dms-svg" role="img" aria-label="Deep mutational scan bar chart">
          {/* Baseline zero line */}
          <line x1={26} y1={96} x2={628} y2={96} stroke="#94A3B8" strokeWidth={1.2} />
          <text x={20} y={99} textAnchor="end" className="svg-axis-tick">
            0
          </text>
          <text x={20} y={24} textAnchor="end" className="svg-axis-tick">
            +{maxAbsDdg.toFixed(0)}
          </text>
          <text x={20} y={145} textAnchor="end" className="svg-axis-tick">
            -{(maxAbsDdg * 0.6).toFixed(0)}
          </text>

          {deepScan.map((entry, idx) => {
            const x = 32 + idx * 29.8;
            const val = entry.deltaDeltaGFold;
            const barH = Math.min(76, (Math.abs(val) / maxAbsDdg) * 74);
            const y = val >= 0 ? 96 - barH : 96;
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
                <rect
                  x={x}
                  y={Math.max(16, y)}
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
                  y={156}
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
