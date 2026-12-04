import React, { useMemo, useState } from "react";
import {
  AdmetInput,
  DockingParams,
  LigandSpec,
  evaluateAdmetLipinski,
  exportMmCif,
  exportPdb,
} from "../engines/proteinEngine";
import { Locale, TRANSLATIONS } from "../i18n/translations";

interface AdmetGaugeProps {
  activeLigand: LigandSpec;
  dockingParams: DockingParams;
  customDescriptors: AdmetInput;
  onChangeDescriptors: (next: AdmetInput) => void;
  onSyncFromLigand: () => void;
  locale: Locale;
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const AdmetGauge: React.FC<AdmetGaugeProps> = ({
  activeLigand,
  dockingParams,
  customDescriptors,
  onChangeDescriptors,
  onSyncFromLigand,
  locale,
}) => {
  const t = TRANSLATIONS[locale];
  const [exportFormat, setExportFormat] = useState<"pdb" | "mmcif">("pdb");
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const admet = useMemo(() => evaluateAdmetLipinski(customDescriptors), [customDescriptors]);

  const structureExportText = useMemo(
    () => (exportFormat === "pdb" ? exportPdb(dockingParams) : exportMmCif(dockingParams)),
    [exportFormat, dockingParams],
  );

  // 5-axis normalized radar coordinates in spacious 304x276 viewBox
  const radarAxes = useMemo(() => {
    const cx = 152;
    const cy = 138;
    const maxR = 86;
    return admet.rules.map((rule, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / admet.rules.length;
      const ratio = Math.min(1.45, Math.max(0.08, rule.value / rule.threshold));
      const rScaled = (ratio / 1.45) * maxR;
      const thresholdR = (1.0 / 1.45) * maxR;
      return {
        rule,
        angle,
        x: cx + rScaled * Math.cos(angle),
        y: cy + rScaled * Math.sin(angle),
        tx: cx + thresholdR * Math.cos(angle),
        ty: cy + thresholdR * Math.sin(angle),
        lx: cx + (maxR + 24) * Math.cos(angle),
        ly: cy + (maxR + 20) * Math.sin(angle),
      };
    });
  }, [admet.rules]);

  const polygonPoints = radarAxes.map((a) => `${a.x.toFixed(1)},${a.y.toFixed(1)}`).join(" ");
  const thresholdPoints = radarAxes.map((a) => `${a.tx.toFixed(1)},${a.ty.toFixed(1)}`).join(" ");

  const handleDownloadStructure = () => {
    const ext = exportFormat === "pdb" ? "pdb" : "cif";
    const fname = `${dockingParams.targetId}_${dockingParams.ligandId}.${ext}`;
    triggerFileDownload(fname, structureExportText, "text/plain;charset=utf-8");
    setDownloadNotice(`EXPORTED ${fname}`);
  };

  const handleDownloadAdmetJson = () => {
    const payload = JSON.stringify(
      {
        schemaVersion: "2.0.0",
        exportedAt: new Date().toISOString(),
        targetId: dockingParams.targetId,
        ligandId: dockingParams.ligandId,
        admetProfile: admet,
      },
      null,
      2,
    );
    const fname = `${dockingParams.ligandId}_admet_dossier.json`;
    triggerFileDownload(fname, payload, "application/json;charset=utf-8");
    setDownloadNotice(`EXPORTED ${fname}`);
  };

  return (
    <div className="admet-grid">
      {/* Left: 5-Axis Lipinski Compliance Radar + Live Physicochemical Sliders */}
      <div className="panel-card">
        <div className="card-header">
          <div>
            <div className="micro-label">{t.admetMicro}</div>
            <h3 className="card-title">{t.admetTitle}</h3>
          </div>
          <div className="toolbar-group">
            <button type="button" className="cam-btn" onClick={onSyncFromLigand}>
              {t.syncFrom} {activeLigand.id.toUpperCase()}
            </button>
            <span className={`status-pill ${admet.lipinskiPass ? "badge-teal" : "badge-crimson"}`}>
              {admet.lipinskiPass
                ? t.ro5Compliant
                : `${admet.lipinskiViolations} ${t.ro5ViolationsSuffix}`}
            </span>
          </div>
        </div>

        <div className="radar-split">
          <svg
            viewBox="0 0 304 276"
            className="radar-svg"
            role="img"
            aria-label="Lipinski 5-axis compliance radar"
          >
            {[0.35, 0.69, 1.0].map((frac, idx) => (
              <circle
                key={idx}
                cx={152}
                cy={138}
                r={86 * frac}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth={1}
              />
            ))}

            <polygon
              points={thresholdPoints}
              fill="none"
              stroke="#0D9488"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />

            {radarAxes.map((axis) => (
              <line
                key={axis.rule.id}
                x1={152}
                y1={138}
                x2={152 + 86 * Math.cos(axis.angle)}
                y2={138 + 86 * Math.sin(axis.angle)}
                stroke="#CBD5E1"
                strokeWidth={1}
              />
            ))}

            <polygon
              points={polygonPoints}
              fill={admet.lipinskiPass ? "#1D4ED8" : "#E11D48"}
              fillOpacity={0.18}
              stroke={admet.lipinskiPass ? "#1D4ED8" : "#E11D48"}
              strokeWidth={2}
            />

            {radarAxes.map((axis) => (
              <g key={axis.rule.id}>
                <circle
                  cx={axis.x}
                  cy={axis.y}
                  r={4.2}
                  fill={axis.rule.passed ? "#0D9488" : "#E11D48"}
                  stroke="#FFFFFF"
                  strokeWidth={1.4}
                />
                <text x={axis.lx} y={axis.ly} textAnchor="middle" className="svg-zone-label">
                  {axis.rule.id}
                </text>
              </g>
            ))}
          </svg>

          <div className="admet-kpis">
            <div className="stat-box">
              <span className="stat-label">{t.qedScoreLabel}</span>
              <span className={`stat-value ${admet.qedScore >= 0.6 ? "text-cobalt" : "text-amber"}`}>
                {admet.qedScore.toFixed(3)}
              </span>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${Math.min(100, admet.qedScore * 100)}%`,
                    background: admet.qedScore >= 0.6 ? "#1D4ED8" : "#F59E0B",
                  }}
                />
              </div>
            </div>

            <div className="stat-box">
              <span className="stat-label">{t.bbbLabel}</span>
              <span className="stat-value text-ink">{admet.logBB.toFixed(3)}</span>
              <span className="stat-sub">{admet.bbbPermeability.replace(/_/g, " ")}</span>
            </div>

            <div className="stat-box">
              <span className="stat-label">{t.giBioavailLabel}</span>
              <span className="stat-value text-teal">{admet.bioavailabilityScore.toFixed(2)}</span>
              <span className="stat-sub">{admet.giAbsorption.replace(/_/g, " ")}</span>
            </div>
          </div>
        </div>

        {/* Rule-of-5 Status Table */}
        <div className="rules-list">
          {admet.rules.map((rule) => (
            <div key={rule.id} className="rule-row">
              <span className="rule-label">{rule.label}</span>
              <span className="mono">
                {rule.value} / {rule.threshold} {rule.unit}
              </span>
              <span className={`pill-sm ${rule.passed ? "pill-favored" : "pill-outlier"}`}>
                {rule.passed ? t.passBadge : t.violationBadge}
              </span>
            </div>
          ))}
        </div>

        {/* Interactive Medicinal Chemistry Parameter Tuning */}
        <div className="sliders-grid">
          <label className="slider-row">
            <div className="slider-head">
              <span>{t.mwLabel}</span>
              <strong className="mono">{customDescriptors.molecularWeight.toFixed(1)}</strong>
            </div>
            <input
              type="range"
              min={180}
              max={950}
              step={1}
              value={customDescriptors.molecularWeight}
              onChange={(e) =>
                onChangeDescriptors({ ...customDescriptors, molecularWeight: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-row">
            <div className="slider-head">
              <span>{t.logpLabel}</span>
              <strong className="mono">{customDescriptors.logP.toFixed(2)}</strong>
            </div>
            <input
              type="range"
              min={-1}
              max={7.5}
              step={0.05}
              value={customDescriptors.logP}
              onChange={(e) =>
                onChangeDescriptors({ ...customDescriptors, logP: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-row">
            <div className="slider-head">
              <span>{t.tpsaLabel}</span>
              <strong className="mono">{customDescriptors.tpsa.toFixed(1)}</strong>
            </div>
            <input
              type="range"
              min={20}
              max={210}
              step={0.5}
              value={customDescriptors.tpsa}
              onChange={(e) =>
                onChangeDescriptors({ ...customDescriptors, tpsa: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-row">
            <div className="slider-head">
              <span>{t.hbdHbaLabel}</span>
              <strong className="mono">
                {customDescriptors.hBondDonors} HBD / {customDescriptors.hBondAcceptors} HBA
              </strong>
            </div>
            <div className="dual-range">
              <input
                type="range"
                min={0}
                max={9}
                step={1}
                value={customDescriptors.hBondDonors}
                onChange={(e) =>
                  onChangeDescriptors({ ...customDescriptors, hBondDonors: Number(e.target.value) })
                }
              />
              <input
                type="range"
                min={1}
                max={16}
                step={1}
                value={customDescriptors.hBondAcceptors}
                onChange={(e) =>
                  onChangeDescriptors({ ...customDescriptors, hBondAcceptors: Number(e.target.value) })
                }
              />
            </div>
          </label>
        </div>
      </div>

      {/* Right: Standards-Compliant PDB / mmCIF Coordinate Exporter & JSON Dossier */}
      <div className="panel-card">
        <div className="card-header">
          <div>
            <div className="micro-label">{t.exportMicro}</div>
            <h3 className="card-title">{t.exportTitle}</h3>
          </div>
          <div className="segmented-mini">
            <button
              type="button"
              className={`seg-btn ${exportFormat === "pdb" ? "active" : ""}`}
              onClick={() => setExportFormat("pdb")}
            >
              PDB (.pdb)
            </button>
            <button
              type="button"
              className={`seg-btn ${exportFormat === "mmcif" ? "active" : ""}`}
              onClick={() => setExportFormat("mmcif")}
            >
              mmCIF (.cif)
            </button>
          </div>
        </div>

        <p className="card-desc">{t.exportDesc}</p>

        <div className="export-actions">
          <button type="button" className="btn-primary" onClick={handleDownloadStructure}>
            {t.downloadCoordsPrefix} {exportFormat.toUpperCase()}
          </button>
          <button type="button" className="btn-secondary" onClick={handleDownloadAdmetJson}>
            {t.exportAdmetJson}
          </button>
          {downloadNotice && <span className="mono-chip">{downloadNotice}</span>}
        </div>

        <div className="code-preview-box">
          <div className="code-preview-bar">
            <span>
              {dockingParams.targetId}_{dockingParams.ligandId}.{exportFormat === "pdb" ? "pdb" : "cif"}
            </span>
            <span>
              {structureExportText.trim().split("\n").length} {t.recordsSuffix}
            </span>
          </div>
          <pre className="code-preview-pre">{structureExportText}</pre>
        </div>
      </div>
    </div>
  );
};
