import React, { useMemo, useState } from "react";
import { AdmetGauge } from "./components/AdmetGauge";
import { MutationLab } from "./components/MutationLab";
import { ProteinViewport3D } from "./components/ProteinViewport3D";
import { RamachandranPlot } from "./components/RamachandranPlot";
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

type WorkbenchTab = "DOCKING" | "RAMACHANDRAN" | "ADMET";

function formatKd(kdNm: number): string {
  if (kdNm < 1.0) return `${(kdNm * 1000).toFixed(0)} pM`;
  if (kdNm < 1000) return `${kdNm.toFixed(2)} nM`;
  if (kdNm < 1_000_000) return `${(kdNm / 1000).toFixed(2)} uM`;
  if (kdNm < 1_000_000_000) return `${(kdNm / 1_000_000).toFixed(2)} mM`;
  return "> 1 M (No Lock)";
}

export const App: React.FC = () => {
  const targets = useMemo(() => listTargets(), []);
  const ligands = useMemo(() => listLigands(), []);

  const [activeTab, setActiveTab] = useState<WorkbenchTab>("DOCKING");
  const [targetId, setTargetId] = useState<string>("egfr-kinase");
  const [ligandId, setLigandId] = useState<string>("osimertinib");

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
    { label: "Directional H-Bonds", val: docking.energyBreakdown.hbondKcalMol, max: 12 },
    { label: "Lennard-Jones vdW", val: docking.energyBreakdown.vdwKcalMol, max: 6 },
    { label: "Hydrophobic Burial", val: docking.energyBreakdown.hydrophobicKcalMol, max: 4 },
    { label: "Electrostatic / pH", val: docking.energyBreakdown.electrostaticKcalMol, max: 3 },
    { label: "Torsional Entropy", val: docking.energyBreakdown.torsionalPenaltyKcalMol, max: 4 },
    { label: "Steric Clash Wall", val: docking.energyBreakdown.clashPenaltyKcalMol, max: 25 },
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
            <div className="micro-label">COMPUTATIONAL STRUCTURAL BIOLOGY STUDIO // V1.0</div>
            <h1 className="brand-title">Helix Protein Forge</h1>
          </div>
        </div>

        <div className="header-selectors">
          <label className="header-select-group">
            <span className="micro-label">THERAPEUTIC TARGET</span>
            <select
              className="select-input"
              value={targetId}
              onChange={(e) => handleSelectTarget(e.target.value)}
            >
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.pdbId})
                </option>
              ))}
            </select>
          </label>

          <label className="header-select-group">
            <span className="micro-label">SMALL-MOLECULE LIGAND</span>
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
      </header>

      {/* Real-Time Global Telemetry Strip */}
      <section className="telemetry-strip" aria-label="Primary biophysical telemetry">
        <div className={`telemetry-card ${isClash ? "card-clash" : ""}`}>
          <span className="stat-label">BINDING FREE ENERGY (dG)</span>
          <span className={`telemetry-val ${isClash ? "text-crimson" : "text-teal"}`}>
            {docking.deltaGKcalMol > 0 ? "+" : ""}
            {docking.deltaGKcalMol.toFixed(2)} <small>kcal/mol</small>
          </span>
          <span className="stat-sub">
            LE {docking.ligandEfficiency.toFixed(2)} kcal/HA | min d={docking.minAtomDistance.toFixed(2)} A
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">THERMODYNAMIC Kd / pKd</span>
          <span className={`telemetry-val ${isClash ? "text-crimson" : "text-cobalt"}`}>
            {formatKd(docking.kdNm)}
          </span>
          <span className="stat-sub">
            pKd {docking.pKd.toFixed(2)} @ {temperatureK.toFixed(2)} K (pH {ph.toFixed(1)})
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">ALPHAFOLD MEAN pLDDT</span>
          <span className="telemetry-val text-cobalt">
            {structure.meanPlddt.toFixed(1)} <small>/ 100</small>
          </span>
          <span className="stat-sub">
            {structure.residueCount} res | {structure.ramachandranSummary.favoredPct.toFixed(1)}% Rama favored
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">NON-BONDED CONTACTS</span>
          <span className={`telemetry-val ${docking.clashCount > 0 ? "text-crimson" : "text-teal"}`}>
            {docking.hbondCount} H-Bonds / {docking.clashCount} Clashes
          </span>
          <span className="stat-sub">
            PDB {structure.pdbId} | UniProt {structure.uniprotId}
          </span>
        </div>

        <div className="telemetry-card">
          <span className="stat-label">LIPINSKI RO5 &amp; QED</span>
          <span
            className={`telemetry-val ${admetSummary.lipinskiPass ? "text-teal" : "text-crimson"}`}
          >
            {admetSummary.lipinskiPass ? "PASS" : "bRo5 FAIL"} ({admetSummary.lipinskiViolations}v)
          </span>
          <span className="stat-sub">
            QED {admetSummary.qedScore.toFixed(3)} | {admetSummary.bbbPermeability.replace("_", " ")}
          </span>
        </div>
      </section>

      {/* Workbench Navigation Tabs */}
      <nav className="workbench-tabs" aria-label="Studio workbenches">
        <button
          type="button"
          className={`tab-btn ${activeTab === "DOCKING" ? "active" : ""}`}
          onClick={() => setActiveTab("DOCKING")}
        >
          01 // 3D FOLDING pLDDT &amp; MOLECULAR DOCKING
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "RAMACHANDRAN" ? "active" : ""}`}
          onClick={() => setActiveTab("RAMACHANDRAN")}
        >
          02 // RAMACHANDRAN TORSION &amp; MUTATION ddG LAB
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "ADMET" ? "active" : ""}`}
          onClick={() => setActiveTab("ADMET")}
        >
          03 // ADMET LIPINSKI RULE-OF-5 &amp; PDB EXPORT
        </button>
      </nav>

      {/* Workbench Content */}
      <main className="workbench-main">
        {activeTab === "DOCKING" && (
          <div className="docking-layout">
            {/* Left Column: Interactive 3D Three.js Viewport + Target Context */}
            <div className="docking-viewport-col">
              <ProteinViewport3D
                structure={structure}
                docking={docking}
                selectedResSeq={selectedResSeq}
                onSelectResidue={(seq) => setSelectedResSeq(seq)}
              />

              <div className="panel-card target-brief">
                <div className="brief-meta">
                  <span className="mono-chip">{structure.pdbId}</span>
                  <span className="mono-chip">{structure.therapeuticArea}</span>
                  <span className="mono-chip">{activeLigand.formula}</span>
                  <span className="mono-chip">{activeLigand.chemblId}</span>
                </div>
                <p className="card-desc">{structure.description}</p>
                <p className="card-desc-muted">
                  Active Ligand Mechanism: {activeLigand.mechanism}. Click any C-alpha or pocket
                  sidechain sphere in 3D to synchronize residue inspection with the Ramachandran and
                  Mutation ddG labs.
                </p>
              </div>
            </div>

            {/* Right Column: Pose Controls, Vina Energy Breakdown & H-Bond / Clash Log */}
            <div className="docking-controls-col">
              <div className="panel-card">
                <div className="card-header">
                  <div>
                    <div className="micro-label">VINA-INSPIRED POSE CONSOLE</div>
                    <h3 className="card-title">Ligand Translation, Torsion &amp; Buffer</h3>
                  </div>
                </div>

                <div className="pose-presets">
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("OPTIMAL")}>
                    OPTIMAL LOCK
                  </button>
                  <button
                    type="button"
                    className="preset-btn preset-danger"
                    onClick={() => applyPosePreset("CLASH")}
                  >
                    INDUCE CLASH
                  </button>
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("TORSION")}>
                    TWIST 90 DEG
                  </button>
                  <button type="button" className="preset-btn" onClick={() => applyPosePreset("DISSOCIATED")}>
                    EJECT LIGAND
                  </button>
                </div>

                <div className="sliders-stack">
                  <label className="slider-row">
                    <div className="slider-head">
                      <span>Ligand Offset X (Angstrom)</span>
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
                      <span>Ligand Offset Y (Angstrom)</span>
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
                      <span>Ligand Offset Z (Angstrom)</span>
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
                      <span>Conformational Torsion Angle</span>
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
                        <span>Buffer pH</span>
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
                        <span>Temperature</span>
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
                <div className="micro-label">ENERGY TERM DECOMPOSITION (KCAL/MOL)</div>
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
                    ? `STERIC CLASH ALERTS (${docking.clashCount} OVERLAPS < 2.35 A)`
                    : `ACTIVE HYDROGEN-BOND BRIDGES (${docking.hbondCount})`}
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
                  <div className="empty-state">
                    No directional hydrogen bonds within 3.50 A cutoff. Re-center ligand to restore
                    catalytic cleft lock.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "RAMACHANDRAN" && (
          <div className="rama-tab-grid">
            <RamachandranPlot
              structure={structure}
              selectedResSeq={selectedResSeq}
              onSelectResidue={(seq) => setSelectedResSeq(seq)}
            />
            <MutationLab
              structure={structure}
              selectedResSeq={selectedResSeq}
              mutantAa={mutantAa}
              onSelectResidue={(seq) => setSelectedResSeq(seq)}
              onSelectMutantAa={(aa) => setMutantAa(aa)}
            />
          </div>
        )}

        {activeTab === "ADMET" && (
          <AdmetGauge
            activeLigand={activeLigand}
            dockingParams={dockingParams}
            customDescriptors={admetInput}
            onChangeDescriptors={setAdmetInput}
            onSyncFromLigand={() => syncAdmetFromLigand(ligandId)}
          />
        )}
      </main>

      <footer className="lab-footer">
        <span>HELIX PROTEIN FORGE // DETERMINISTIC BIOPHYSICS ENGINE (PYTHON 3.12 FASTAPI + TS TWIN)</span>
        <span>ARCHITECTED BY TRUONG VAN TINH // CAMBRIDGE STRUCTURAL LAB DAYLIGHT</span>
      </footer>
    </div>
  );
};

export default App;
