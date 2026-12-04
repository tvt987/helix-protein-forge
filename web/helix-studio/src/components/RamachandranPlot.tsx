import React, { useState } from "react";
import { ProteinStructure, ResidueNode } from "../engines/proteinEngine";

interface RamachandranPlotProps {
  structure: ProteinStructure;
  selectedResSeq: number | null;
  onSelectResidue: (resSeq: number) => void;
}

const SIZE = 380;
const PAD = 42;
const PLOT = SIZE - PAD * 2;

function toX(phi: number): number {
  return PAD + ((phi + 180) / 360) * PLOT;
}

function toY(psi: number): number {
  return PAD + ((180 - psi) / 360) * PLOT;
}

function toRx(deg: number): number {
  return (deg / 360) * PLOT;
}

export const RamachandranPlot: React.FC<RamachandranPlotProps> = ({
  structure,
  selectedResSeq,
  onSelectResidue,
}) => {
  const [hovered, setHovered] = useState<ResidueNode | null>(null);
  const [colorMode, setColorMode] = useState<"CLASS" | "SS">("CLASS");

  const activeRes =
    hovered ?? structure.residues.find((r) => r.resSeq === selectedResSeq) ?? structure.residues[0];

  const getDotColor = (res: ResidueNode): string => {
    if (colorMode === "CLASS") {
      if (res.ramachandran === "FAVORED") return "#1D4ED8";
      if (res.ramachandran === "ALLOWED") return "#0D9488";
      return "#E11D48";
    }
    if (res.secondaryStructure === "HELIX") return "#1D4ED8";
    if (res.secondaryStructure === "SHEET") return "#0EA5E9";
    return "#F59E0B";
  };

  const ticks = [-180, -90, 0, 90, 180];

  return (
    <div className="panel-card">
      <div className="card-header">
        <div>
          <div className="micro-label">STERIC DIHEDRAL VALIDATION</div>
          <h3 className="card-title">Ramachandran (phi, psi) Torsion Map</h3>
        </div>
        <div className="segmented-mini">
          <button
            type="button"
            className={`seg-btn ${colorMode === "CLASS" ? "active" : ""}`}
            onClick={() => setColorMode("CLASS")}
          >
            STERIC CLASS
          </button>
          <button
            type="button"
            className={`seg-btn ${colorMode === "SS" ? "active" : ""}`}
            onClick={() => setColorMode("SS")}
          >
            SECONDARY SS
          </button>
        </div>
      </div>

      <div className="rama-layout">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="rama-svg"
          role="img"
          aria-label="Ramachandran phi psi torsion angle scatter plot"
        >
          {/* Plot background */}
          <rect x={PAD} y={PAD} width={PLOT} height={PLOT} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1} />

          {/* Allowed envelopes (1.58x radii) */}
          <g fill="#E0F2FE" fillOpacity={0.7} stroke="#7DD3FC" strokeWidth={1} strokeDasharray="3 2">
            <ellipse cx={toX(-63)} cy={toY(-43)} rx={toRx(28 * 1.58)} ry={toRx(26 * 1.58)} />
            <ellipse cx={toX(-120)} cy={toY(130)} rx={toRx(42 * 1.58)} ry={toRx(34 * 1.58)} />
            <ellipse cx={toX(-68)} cy={toY(142)} rx={toRx(22 * 1.58)} ry={toRx(24 * 1.58)} />
            <ellipse cx={toX(58)} cy={toY(42)} rx={toRx(18 * 1.58)} ry={toRx(22 * 1.58)} />
            <rect
              x={toX(-108)}
              y={toY(42)}
              width={toRx(66)}
              height={toRx(58)}
              rx={6}
            />
          </g>

          {/* Favored core basins */}
          <g fill="#DBEAFE" fillOpacity={0.9} stroke="#1D4ED8" strokeWidth={1.2}>
            <ellipse cx={toX(-63)} cy={toY(-43)} rx={toRx(28)} ry={toRx(26)} />
            <ellipse cx={toX(-120)} cy={toY(130)} rx={toRx(42)} ry={toRx(34)} />
            <ellipse cx={toX(-68)} cy={toY(142)} rx={toRx(22)} ry={toRx(24)} />
            <ellipse cx={toX(58)} cy={toY(42)} rx={toRx(18)} ry={toRx(22)} />
          </g>

          {/* Gridlines & axis ticks */}
          {ticks.map((deg) => (
            <g key={deg}>
              <line
                x1={toX(deg)}
                y1={PAD}
                x2={toX(deg)}
                y2={PAD + PLOT}
                stroke={deg === 0 ? "#94A3B8" : "#E2E8F0"}
                strokeWidth={deg === 0 ? 1.2 : 1}
                strokeDasharray={deg === 0 ? "4 3" : undefined}
              />
              <line
                x1={PAD}
                y1={toY(deg)}
                x2={PAD + PLOT}
                y2={toY(deg)}
                stroke={deg === 0 ? "#94A3B8" : "#E2E8F0"}
                strokeWidth={deg === 0 ? 1.2 : 1}
                strokeDasharray={deg === 0 ? "4 3" : undefined}
              />
              <text
                x={toX(deg)}
                y={PAD + PLOT + 15}
                textAnchor="middle"
                className="svg-axis-tick"
              >
                {deg}
              </text>
              <text
                x={PAD - 8}
                y={toY(deg) + 3}
                textAnchor="end"
                className="svg-axis-tick"
              >
                {deg}
              </text>
            </g>
          ))}

          {/* Basin labels */}
          <text x={toX(-63)} y={toY(-43) + 3} textAnchor="middle" className="svg-zone-label">
            alpha-R
          </text>
          <text x={toX(-124)} y={toY(132) + 3} textAnchor="middle" className="svg-zone-label">
            beta-Sheet
          </text>
          <text x={toX(-66)} y={toY(152)} textAnchor="middle" className="svg-zone-label">
            PPII
          </text>
          <text x={toX(58)} y={toY(42) + 3} textAnchor="middle" className="svg-zone-label">
            alpha-L
          </text>

          {/* Axis captions */}
          <text x={SIZE / 2} y={SIZE - 6} textAnchor="middle" className="svg-axis-title">
            PHI DIHEDRAL ANGLE (DEG)
          </text>
          <text
            x={13}
            y={SIZE / 2}
            textAnchor="middle"
            transform={`rotate(-90 13 ${SIZE / 2})`}
            className="svg-axis-title"
          >
            PSI DIHEDRAL ANGLE (DEG)
          </text>

          {/* Live residue data points */}
          {structure.residues.map((res) => {
            const isSelected = selectedResSeq === res.resSeq;
            const isOutlier = res.ramachandran === "OUTLIER";
            return (
              <circle
                key={res.resSeq}
                cx={toX(res.phi)}
                cy={toY(res.psi)}
                r={isSelected ? 6.5 : isOutlier ? 5.2 : 4.2}
                fill={getDotColor(res)}
                stroke={isSelected ? "#0F172A" : "#FFFFFF"}
                strokeWidth={isSelected ? 2.2 : 1.2}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHovered(res)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectResidue(res.resSeq)}
              />
            );
          })}
        </svg>

        <div className="rama-metrics-col">
          <div className="metric-stack">
            <div className="stat-box">
              <span className="stat-label">FAVORED RESIDUES</span>
              <span className="stat-value text-cobalt">
                {structure.ramachandranSummary.favoredPct.toFixed(1)}%
              </span>
              <span className="stat-sub">
                {structure.ramachandranSummary.favoredCount} / {structure.residueCount} residues
              </span>
            </div>
            <div className="stat-box">
              <span className="stat-label">ALLOWED CONFORMATIONS</span>
              <span className="stat-value text-teal">
                {structure.ramachandranSummary.allowedPct.toFixed(1)}%
              </span>
              <span className="stat-sub">
                {structure.ramachandranSummary.allowedCount} bridge / turn sites
              </span>
            </div>
            <div className="stat-box">
              <span className="stat-label">STERIC OUTLIERS</span>
              <span className="stat-value text-crimson">
                {structure.ramachandranSummary.outlierPct.toFixed(1)}%
              </span>
              <span className="stat-sub">
                {structure.ramachandranSummary.outlierCount} strained loop tips
              </span>
            </div>
          </div>

          {activeRes && (
            <div className="inspector-box">
              <div className="micro-label">INSPECTED RESIDUE</div>
              <div className="inspector-head">
                <strong>
                  {activeRes.code3} {activeRes.resSeq}
                </strong>
                <span className={`pill-sm pill-${activeRes.ramachandran.toLowerCase()}`}>
                  {activeRes.ramachandran}
                </span>
              </div>
              <div className="inspector-grid">
                <div>
                  <span>Segment</span>
                  <b>{activeRes.segmentName}</b>
                </div>
                <div>
                  <span>Secondary SS</span>
                  <b>{activeRes.secondaryStructure}</b>
                </div>
                <div>
                  <span>Phi / Psi</span>
                  <b>
                    {activeRes.phi.toFixed(1)} / {activeRes.psi.toFixed(1)} deg
                  </b>
                </div>
                <div>
                  <span>pLDDT / Zone</span>
                  <b>
                    {activeRes.plddt.toFixed(1)} ({activeRes.ramachandranZone})
                  </b>
                </div>
                <div>
                  <span>Rama Potential</span>
                  <b>{activeRes.ramachandranEnergy.toFixed(2)} kcal/mol</b>
                </div>
                <div>
                  <span>Pocket Burial</span>
                  <b>{Math.round(activeRes.burial * 100)}%</b>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
