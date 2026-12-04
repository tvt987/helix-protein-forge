import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  AdmetInput,
  LIGANDS_SPEC,
  T_STD_K,
  evaluateAdmetLipinski,
  evaluateDocking,
  generateProteinStructure,
  listLigands,
  listTargets,
} from "./engines/proteinEngine";
import { Locale, TRANSLATIONS } from "./i18n/translations";
import { matchStudioShortcut } from "./utils/studioMotion";

// Lazy-loaded scientific workbenches for minimal initial entry bundle
const ProteinViewport3D = lazy(() =>
  import("./components/ProteinViewport3D").then((m) => ({ default: m.ProteinViewport3D })),
);
const RamachandranPlot = lazy(() =>
  import("./components/RamachandranPlot").then((m) => ({ default: m.RamachandranPlot })),
);
const MutationLab = lazy(() =>
  import("./components/MutationLab").then((m) => ({ default: m.MutationLab })),
);
const AdmetGauge = lazy(() =>
  import("./components/AdmetGauge").then((m) => ({ default: m.AdmetGauge })),
);
const MdPkpdLab = lazy(() =>
  import("./components/MdPkpdLab").then((m) => ({ default: m.MdPkpdLab })),
);
const InverseFoldLab = lazy(() =>
  import("./components/InverseFoldLab").then((m) => ({ default: m.InverseFoldLab })),
);

type WorkbenchTab = "DOCKING" | "RAMACHANDRAN" | "ADMET" | "MD_PKPD" | "INVERSE_FOLD";
const WORKBENCH_TABS: readonly WorkbenchTab[] = [
  "DOCKING",
  "RAMACHANDRAN",
  "ADMET",
  "MD_PKPD",
  "INVERSE_FOLD",
];

function formatKd(kdNm: number): string {
  if (kdNm < 1.0) return `${(kdNm * 1000).toFixed(0)} pM`;
  if (kdNm < 1000) return `${kdNm.toFixed(2)} nM`;
  if (kdNm < 1_000_000) return `${(kdNm / 1000).toFixed(2)} uM`;
  if (kdNm < 1_000_000_000) return `${(kdNm / 1_000_000).toFixed(2)} mM`;
  return "> 1 M (No Lock)";
}

const LabSkeleton: React.FC<{ label: string; tall?: boolean }> = ({ label, tall = false }) => (
  <div className={`lab-skeleton ${tall ? "lab-skeleton-tall" : ""}`} role="status" aria-live="polite">
    <div className="skeleton-header">
      <span className="skeleton-pulse-dot" />
      <span className="micro-label">{label}</span>
    </div>
    <div className="skeleton-bar w-60" />
    <div className="skeleton-block" />
    <div className="skeleton-row">
      <div className="skeleton-bar w-40" />
      <div className="skeleton-bar w-30" />
    </div>
  </div>
);

export const App: React.FC = () => {
  const targets = useMemo(() => listTargets(), []);
  const ligands = useMemo(() => listLigands(), []);

  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("DOCKING");
  const [isScenePaused, setIsScenePaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [targetId, setTargetId] = useState<string>("egfr-kinase");
  const [ligandId, setLigandId] = useState<string>("osimertinib");

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const action = matchStudioShortcut(ev, WORKBENCH_TABS.length);
      if (!action) return;
      switch (action.type) {
        case "tab":
          setActiveTab(WORKBENCH_TABS[action.index]);
          break;
        case "togglePlay":
          ev.preventDefault();
          setIsScenePaused((prev) => !prev);
          break;
        case "resetCamera":
          setCameraResetSeq((n) => n + 1);
          break;
        case "toggleLocale":
          setLocale((prev) => (prev === "en" ? "vi" : "en"));
          break;
        case "toggleShortcuts":
          setShowShortcuts((prev) => !prev);
          break;
        case "closeShortcuts":
          setShowShortcuts(false);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Live 3D Docking Pose & Physicochemical Conditions
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [offsetZ, setOffsetZ] = useState<number>(0);
  const [torsionDeg, setTorsionDeg] = useState<number>(0);
  const [temperatureK, setTemperatureK] = useState<number>(T_STD_K);
  const [ph, setPh] = useState<number>(7.4);

  // Selected residue for 3D / Ramachandran / Mutation Lab sync
  const [selectedResSeq, setSelectedResSeq] = useState<number>(790);
  const [mutantAa, setMutantAa] = useState<string>("M");

  // Custom ADMET descriptor workspace synced to active ligand
  const [admetInput, setAdmetInput] = useState<AdmetInput>(() => {
    const lig = LIGANDS_SPEC.osimertinib;
    return {
      compoundName: lig.name,
      molecularWeight: lig.molecularWeight,
      logP: lig.logP,
      hBondDonors: lig.hBondDonors,
      hBondAcceptors: lig.hBondAcceptors,
      tpsa: lig.tpsa,
      rotatableBonds: lig.rotatableBonds,
      aromaticRings: lig.aromaticRings,
      structuralAlerts: lig.structuralAlerts,
    };
  });

  const t = TRANSLATIONS[locale];
  const structure = useMemo(() => generateProteinStructure(targetId), [targetId]);
  const activeLigand = LIGANDS_SPEC[ligandId];

  const dockingParams = useMemo(
    () => ({
      targetId,
      ligandId,
      offsetX,
      offsetY,
      offsetZ,
      torsionDeg,
      temperatureK,
      ph,
    }),
    [targetId, ligandId, offsetX, offsetY, offsetZ, torsionDeg, temperatureK, ph],
  );

  const docking = useMemo(() => evaluateDocking(dockingParams), [dockingParams]);
  const admetSummary = useMemo(() => evaluateAdmetLipinski(admetInput), [admetInput]);

  const syncAdmetFromLigand = (nextLigandId: string) => {
    const lig = LIGANDS_SPEC[nextLigandId];
    if (!lig) return;
    setAdmetInput({
      compoundName: lig.name,
      molecularWeight: lig.molecularWeight,
      logP: lig.logP,
      hBondDonors: lig.hBondDonors,
      hBondAcceptors: lig.hBondAcceptors,
      tpsa: lig.tpsa,
      rotatableBonds: lig.rotatableBonds,
      aromaticRings: lig.aromaticRings,
      structuralAlerts: lig.structuralAlerts,
    });
  };

  const handleSelectTarget = (nextTargetId: string) => {
    setTargetId(nextTargetId);
    const nextStruct = generateProteinStructure(nextTargetId);
    setLigandId(nextStruct.defaultLigandId);
    syncAdmetFromLigand(nextStruct.defaultLigandId);
    const firstMut = nextStruct.clinicalMutations[0];
    if (firstMut) {
      setSelectedResSeq(firstMut.resSeq);
      setMutantAa(firstMut.mutantAa);
    } else {
      setSelectedResSeq(nextStruct.residues[0].resSeq);
    }
    setOffsetX(0);
    setOffsetY(0);
    setOffsetZ(0);
    setTorsionDeg(0);
  };

  const handleSelectLigand = (nextLigandId: string) => {
    setLigandId(nextLigandId);
    syncAdmetFromLigand(nextLigandId);
  };

  const applyPosePreset = (preset: "OPTIMAL" | "CLASH" | "TORSION" | "DISSOCIATED") => {
    if (preset === "OPTIMAL") {
      setOffsetX(0);
      setOffsetY(0);
      setOffsetZ(0);
      setTorsionDeg(0);
    } else if (preset === "CLASH") {
      setOffsetX(1.8);
      setOffsetY(0.2);
      setOffsetZ(0);
      setTorsionDeg(10);
    } else if (preset === "TORSION") {
      setOffsetX(0);
      setOffsetY(0);
      setOffsetZ(0);
      setTorsionDeg(90);
    } else {
      setOffsetX(0);
      setOffsetY(0);
      setOffsetZ(4.2);
      setTorsionDeg(0);
    }
  };

  const energyTerms = [
    { label: t.energyHbond, val: docking.energyBreakdown.hbondKcalMol, max: 12 },
    { label: t.energyVdw, val: docking.energyBreakdown.vdwKcalMol, max: 6 },
    { label: t.energyHydrophobic, val: docking.energyBreakdown.hydrophobicKcalMol, max: 4 },
    { label: t.energyElectrostatic, val: docking.energyBreakdown.electrostaticKcalMol, max: 3 },
    { label: t.energyTorsional, val: docking.energyBreakdown.torsionalPenaltyKcalMol, max: 4 },
    { label: t.energyClashWall, val: docking.energyBreakdown.clashPenaltyKcalMol, max: 25 },
  ];

  const isClash = docking.bindingState === "STERIC_CLASH";

  return (
    <div className="app-shell">
      {/* Cambridge Structural Lab Daylight Masthead */}
      <header className="lab-header">
        <div className="header-brand">
          <div className="brand-mark" aria-hidden="true">
            <span className="mark-bar b1" />
            <span className="mark-bar b2" />
            <span className="mark-bar b3" />
          </div>
          <div>
            <div className="micro-label">{t.mastheadMicro}</div>
            <h1 className="brand-title">Helix Protein Forge</h1>
          </div>
        </div>

        <div className="header-right">
          <div className="header-selectors">
            <label className="header-select-group">
              <span className="micro-label">{t.targetLabel}</span>
              <select
                className="select-input"
                value={targetId}
                onChange={(e) => handleSelectTarget(e.target.value)}
              >
                {targets.map((tgt) => (
                  <option key={tgt.id} value={tgt.id}>
                    {tgt.name} ({tgt.pdbId})
                  </option>
                ))}
              </select>
            </label>

            <label className="header-select-group">
              <span className="micro-label">{t.ligandLabel}</span>
              <select
                className="select-input"
                value={ligandId}
                onChange={(e) => handleSelectLigand(e.target.value)}
              >
                {ligands.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lang-toggle" role="group" aria-label={t.langToggleAria}>
            <button
              type="button"
              className={`lang-btn ${locale === "en" ? "active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === "vi" ? "active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
          <button
            type="button"
            className={`shortcut-trigger-btn mono ${showShortcuts ? "active" : ""}`}
            aria-expanded={showShortcuts}
            aria-label={locale === "vi" ? "Phím tắt Studio (?)" : "Studio Keyboard Shortcuts (?)"}
            title={locale === "vi" ? "Phím tắt (?)" : "Keyboard Shortcuts (?)"}
            onClick={() => setShowShortcuts((prev) => !prev)}
          >
            ?
          </button>
        </div>
      </header>

      {/* Real-Time Global Telemetry Strip */}
      <section className="telemetry-strip" aria-label="Primary biophysical telemetry">
        <div className={`telemetry-card ${isClash ? "card-clash" : ""}`}>
          <span className="stat-label">{t.kpiDgLabel}</span>
          <span className={`telemetry-val ${isClash ? "text-crimson" : "text-teal"}`}>
            {docking.deltaGKcalMol > 0 ? "+" : ""}
            {docking.deltaGKcalMol.toFixed(2)} <small>kcal/mol</small>
          </span>
          <span className="stat-sub">
            LE {docking.ligandEfficiency.toFixed(2)} kcal/HA | min d={docking.minAtomDistance.toFixed(2)} A
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">{t.kpiKdLabel}</span>
          <span className={`telemetry-val ${isClash ? "text-crimson" : "text-cobalt"}`}>
            {formatKd(docking.kdNm)}
          </span>
          <span className="stat-sub">
            pKd {docking.pKd.toFixed(2)} @ {temperatureK.toFixed(2)} K (pH {ph.toFixed(1)})
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">{t.kpiPlddtLabel}</span>
          <span className="telemetry-val text-cobalt">
            {structure.meanPlddt.toFixed(1)} <small>/ 100</small>
          </span>
          <span className="stat-sub">
            {structure.residueCount} {t.resUnit} | {structure.ramachandranSummary.favoredPct.toFixed(1)}%{" "}
            {t.ramaFavoredSub}
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">{t.kpiContactsLabel}</span>
          <span className={`telemetry-val ${docking.clashCount > 0 ? "text-crimson" : "text-teal"}`}>
            {docking.hbondCount} {t.hbondsWord} / {docking.clashCount} {t.clashesWord}
          </span>
          <span className="stat-sub">
            PDB {structure.pdbId} | UniProt {structure.uniprotId}
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">{t.kpiAdmetLabel}</span>
          <span
            className={`telemetry-val ${admetSummary.lipinskiPass ? "text-teal" : "text-crimson"}`}
          >
            {admetSummary.lipinskiPass ? t.ro5Pass : t.ro5Fail} ({admetSummary.lipinskiViolations}v)
          </span>
          <span className="stat-sub">
            QED {admetSummary.qedScore.toFixed(3)} | {admetSummary.bbbPermeability.replace(/_/g, " ")}
          </span>
        </div>
      </section>

      {/* Workbench Navigation Tabs (5 Deep Scientific Labs) */}
      <nav className="workbench-tabs" aria-label="Studio workbenches">
        <button
          type="button"
          className={`tab-btn ${activeTab === "DOCKING" ? "active" : ""}`}
          onClick={() => setActiveTab("DOCKING")}
        >
          {t.tab1}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "RAMACHANDRAN" ? "active" : ""}`}
          onClick={() => setActiveTab("RAMACHANDRAN")}
        >
          {t.tab2}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "ADMET" ? "active" : ""}`}
          onClick={() => setActiveTab("ADMET")}
        >
          {t.tab3}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "MD_PKPD" ? "active" : ""}`}
          onClick={() => setActiveTab("MD_PKPD")}
        >
          {t.tab4}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "INVERSE_FOLD" ? "active" : ""}`}
          onClick={() => setActiveTab("INVERSE_FOLD")}
        >
          {t.tab5}
        </button>
      </nav>

      {/* Workbench Content */}
      <main className="workbench-main">
        {activeTab === "DOCKING" && (
          <div className="docking-layout">
            {/* Left Column: Lazy-Loaded Interactive 3D Three.js Viewport + Target Context */}
            <div className="docking-viewport-col">
              <Suspense fallback={<LabSkeleton label={t.loadingModule} tall />}>
                <ProteinViewport3D
                  structure={structure}
                  docking={docking}
                  selectedResSeq={selectedResSeq}
                  onSelectResidue={(seq) => setSelectedResSeq(seq)}
                  locale={locale}
                  isPaused={isScenePaused}
                  onTogglePause={() => setIsScenePaused((prev) => !prev)}
                  cameraResetSeq={cameraResetSeq}
                  onResetCamera={() => setCameraResetSeq((n) => n + 1)}
                />
              </Suspense>

              <div className="panel-card target-brief">
                <div className="brief-meta">
                  <span className="mono-chip">{structure.pdbId}</span>
                  <span className="mono-chip">{structure.therapeuticArea}</span>
                  <span className="mono-chip">{activeLigand.formula}</span>
                  <span className="mono-chip">{activeLigand.chemblId}</span>
                </div>
                <p className="card-desc">{structure.description}</p>
                <p className="card-desc-muted">
                  {t.activeLigandMech}: {activeLigand.mechanism}. {t.clickResidueHint}
                </p>
              </div>
            </div>

            {/* Right Column: Pose Controls, Vina Energy Breakdown & H-Bond / Clash Log */}
            <div className="docking-controls-col">
              <div className="panel-card">
                <div className="card-header">
                  <div>
                    <div className="micro-label">{t.poseConsoleMicro}</div>
                    <h3 className="card-title">{t.poseConsoleTitle}</h3>
                  </div>
                </div>

                <div className="pose-presets">
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("OPTIMAL")}>
                    {t.presetOptimal}
                  </button>
                  <button
                    type="button"
                    className="preset-btn preset-danger"
                    onClick={() => applyPosePreset("CLASH")}
                  >
                    {t.presetClash}
                  </button>
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("TORSION")}>
                    {t.presetTorsion}
                  </button>
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("DISSOCIATED")}>
                    {t.presetEject}
                  </button>
                </div>

                <div className="sliders-stack">
                  <label className="slider-row">
                    <div className="slider-head">
                      <span>{t.offsetX}</span>
                      <strong className="mono">{offsetX.toFixed(2)} A</strong>
                    </div>
                    <input
                      type="range"
                      min={-3.5}
                      max={3.5}
                      step={0.05}
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                    />
                  </label>

                  <label className="slider-row">
                    <div className="slider-head">
                      <span>{t.offsetY}</span>
                      <strong className="mono">{offsetY.toFixed(2)} A</strong>
                    </div>
                    <input
                      type="range"
                      min={-3.5}
                      max={3.5}
                      step={0.05}
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                    />
                  </label>

                  <label className="slider-row">
                    <div className="slider-head">
                      <span>{t.offsetZ}</span>
                      <strong className="mono">{offsetZ.toFixed(2)} A</strong>
                    </div>
                    <input
                      type="range"
                      min={-4.5}
                      max={4.5}
                      step={0.05}
                      value={offsetZ}
                      onChange={(e) => setOffsetZ(Number(e.target.value))}
                    />
                  </label>

                  <label className="slider-row">
                    <div className="slider-head">
                      <span>{t.torsionAngle}</span>
                      <strong className="mono">{torsionDeg.toFixed(0)} deg</strong>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={2}
                      value={torsionDeg}
                      onChange={(e) => setTorsionDeg(Number(e.target.value))}
                    />
                  </label>

                  <div className="dual-sliders-inline">
                    <label className="slider-row">
                      <div className="slider-head">
                        <span>{t.bufferPh}</span>
                        <strong className="mono">{ph.toFixed(1)}</strong>
                      </div>
                      <input
                        type="range"
                        min={5.0}
                        max={9.0}
                        step={0.1}
                        value={ph}
                        onChange={(e) => setPh(Number(e.target.value))}
                      />
                    </label>

                    <label className="slider-row">
                      <div className="slider-head">
                        <span>{t.temperature}</span>
                        <strong className="mono">{temperatureK.toFixed(1)} K</strong>
                      </div>
                      <input
                        type="range"
                        min={273.15}
                        max={330.15}
                        step={1}
                        value={temperatureK}
                        onChange={(e) => setTemperatureK(Number(e.target.value))}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Energy Term Decomposition */}
              <div className="panel-card">
                <div className="micro-label">{t.energyDecompMicro}</div>
                <div className="energy-bars">
                  {energyTerms.map((term) => {
                    const pct = Math.min(100, (Math.abs(term.val) / term.max) * 100);
                    const favorable = term.val <= 0;
                    return (
                      <div key={term.label} className="energy-bar-row">
                        <div className="energy-bar-head">
                          <span>{term.label}</span>
                          <strong className={`mono ${favorable ? "text-teal" : "text-crimson"}`}>
                            {term.val > 0 ? "+" : ""}
                            {term.val.toFixed(2)}
                          </strong>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${pct}%`,
                              background: favorable ? "#0D9488" : "#E11D48",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active H-Bonds & Clash Diagnostic Table */}
              <div className="panel-card">
                <div className="micro-label">
                  {docking.clashes.length > 0
                    ? `${t.clashAlertsMicro} (${docking.clashCount})`
                    : `${t.activeHbondsMicro} (${docking.hbondCount})`}
                </div>

                {docking.clashes.length > 0 ? (
                  <div className="contact-table">
                    {docking.clashes.slice(0, 5).map((cl, idx) => (
                      <div key={`${cl.ligandAtomId}-${cl.residueSeq}-${idx}`} className="contact-row clash-row">
                        <span className="mono">
                          {cl.ligandAtomId} -&gt; {cl.residueLabel}
                        </span>
                        <span className="mono text-crimson">{cl.distance.toFixed(2)} A</span>
                        <span className="mono text-crimson">+{cl.penaltyKcalMol.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                ) : docking.hbonds.length > 0 ? (
                  <div className="contact-table">
                    {docking.hbonds.map((hb) => (
                      <div
                        key={`${hb.ligandAtomId}-${hb.residueSeq}`}
                        className="contact-row"
                        onClick={() => setSelectedResSeq(hb.residueSeq)}
                        style={{ cursor: "pointer" }}
                      >
                        <span className="mono">
                          {hb.ligandAtomId} -- {hb.residueLabel}
                        </span>
                        <span className="mono text-cobalt">{hb.distance.toFixed(2)} A</span>
                        <span className="mono text-teal">{hb.energyKcalMol.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">{t.noHbondsEmpty}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "RAMACHANDRAN" && (
          <div className="rama-tab-grid">
            <Suspense fallback={<LabSkeleton label={t.loadingModule} />}>
              <RamachandranPlot
                structure={structure}
                selectedResSeq={selectedResSeq}
                onSelectResidue={(seq) => setSelectedResSeq(seq)}
                locale={locale}
              />
            </Suspense>
            <Suspense fallback={<LabSkeleton label={t.loadingModule} />}>
              <MutationLab
                structure={structure}
                selectedResSeq={selectedResSeq}
                mutantAa={mutantAa}
                onSelectResidue={(seq) => setSelectedResSeq(seq)}
                onSelectMutantAa={(aa) => setMutantAa(aa)}
                locale={locale}
              />
            </Suspense>
          </div>
        )}

        {activeTab === "ADMET" && (
          <Suspense fallback={<LabSkeleton label={t.loadingModule} tall />}>
            <AdmetGauge
              activeLigand={activeLigand}
              dockingParams={dockingParams}
              customDescriptors={admetInput}
              onChangeDescriptors={setAdmetInput}
              onSyncFromLigand={() => syncAdmetFromLigand(ligandId)}
              locale={locale}
            />
          </Suspense>
        )}

        {activeTab === "MD_PKPD" && (
          <Suspense fallback={<LabSkeleton label={t.loadingModule} tall />}>
            <MdPkpdLab
              structure={structure}
              activeLigand={activeLigand}
              docking={docking}
              dockingParams={dockingParams}
              admet={admetSummary}
              locale={locale}
            />
          </Suspense>
        )}

        {activeTab === "INVERSE_FOLD" && (
          <Suspense fallback={<LabSkeleton label={t.loadingModule} tall />}>
            <InverseFoldLab structure={structure} locale={locale} />
          </Suspense>
        )}
      </main>

      <footer className="lab-footer">
        <span>{t.footerLeft}</span>
        <span>{t.footerRight}</span>
      </footer>

      {showShortcuts && (
        <aside
          className="studio-shortcut-pill"
          role="dialog"
          aria-label={locale === "vi" ? "Phím tắt Studio" : "Studio Keyboard Shortcuts"}
        >
          <div className="shortcut-pill-head">
            <span className="mono shortcut-pill-title">
              {locale === "vi" ? "PHÍM TẮT STUDIO" : "STUDIO SHORTCUTS"}
            </span>
            <button
              type="button"
              className="cam-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label="Close shortcuts"
            >
              ESC
            </button>
          </div>
          <div className="shortcut-pill-grid mono">
            <span className="shortcut-item">
              <kbd>1-5</kbd> {locale === "vi" ? "Chuyển tab" : "Switch tabs"}
            </span>
            <span className="shortcut-item">
              <kbd>Space</kbd> {locale === "vi" ? "Chạy / Dừng 3D" : "Play / Pause 3D"}
            </span>
            <span className="shortcut-item">
              <kbd>R</kbd> {locale === "vi" ? "Đặt lại camera" : "Reset camera"}
            </span>
            <span className="shortcut-item">
              <kbd>L</kbd> {locale === "vi" ? "Đổi EN / VI" : "Toggle EN / VI"}
            </span>
            <span className="shortcut-item">
              <kbd>?</kbd> {locale === "vi" ? "Bảng phím tắt" : "Toggle legend"}
            </span>
          </div>
        </aside>
      )}
    </div>
  );
};

export default App;
