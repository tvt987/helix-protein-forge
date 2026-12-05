import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ActiveMutationSpec,
  AdmetInput,
  LIGANDS_SPEC,
  T_STD_K,
  applyPointMutationToStructure,
  computeStructuralMetrics,
  evaluateAdmetLipinski,
  evaluateDocking,
  exportPdb,
  generateProteinStructure,
  listLigands,
  listTargets,
} from './engines/proteinEngine';
import type { DeepLabSection } from './components/DeepBiophysicsWorkbench';
import { DockingControlRail } from './components/DockingControlRail';
import type { LightingMode, RibbonColorMode, SurfaceDisplayMode } from './components/ProteinViewport3D';
import { Locale, TRANSLATIONS } from './i18n/translations';
import { matchStudioShortcut } from './utils/studioMotion';

// Field-Hardening Rule 5: <= 5 T=0 chunks (graphics-aaa + single consolidated workbench-deep)
const ProteinViewport3D = lazy(() =>
  import('./components/ProteinViewport3D').then((m) => ({ default: m.ProteinViewport3D })),
);
const DeepBiophysicsWorkbench = lazy(() =>
  import('./components/DeepBiophysicsWorkbench').then((m) => ({
    default: m.DeepBiophysicsWorkbench,
  })),
);

const DEEP_SECTIONS: readonly DeepLabSection[] = [
  'RAMACHANDRAN',
  'ADMET',
  'MD_PKPD',
  'INVERSE_FOLD',
];

function formatKd(kdNm: number): string {
  if (kdNm < 1.0) return `${(kdNm * 1000).toFixed(0)} pM`;
  if (kdNm < 1000) return `${kdNm.toFixed(2)} nM`;
  if (kdNm < 1_000_000) return `${(kdNm / 1000).toFixed(2)} uM`;
  if (kdNm < 1_000_000_000) return `${(kdNm / 1_000_000).toFixed(2)} mM`;
  return '> 1 M';
}

const StageSkeleton: React.FC<{ label: string; tall?: boolean }> = ({ label, tall = false }) => (
  <div
    className={`lab-skeleton ${tall ? 'lab-skeleton-tall' : ''}`}
    role="status"
    aria-live="polite"
  >
    <div className="skeleton-header">
      <span className="skeleton-pulse-dot" />
      <span className="micro-label">{label}</span>
    </div>
    <div className="skeleton-bar w-60" />
    <div className="skeleton-block" />
  </div>
);

export const App: React.FC = () => {
  const targets = useMemo(() => listTargets(), []);
  const ligands = useMemo(() => listLigands(), []);

  const [locale, setLocale] = useState<Locale>('en');
  const [deepSection, setDeepSection] = useState<DeepLabSection>('RAMACHANDRAN');
  const [isScenePaused, setIsScenePaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [targetId, setTargetId] = useState<string>('egfr-kinase');
  const [ligandId, setLigandId] = useState<string>('osimertinib');

  const [lightingMode, setLightingMode] = useState<LightingMode>('DAYLIGHT');
  const [surfaceMode, setSurfaceMode] = useState<SurfaceDisplayMode>('CUTAWAY');
  const [ribbonColorMode, setRibbonColorMode] = useState<RibbonColorMode>('PLDDT');

  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [offsetZ, setOffsetZ] = useState<number>(0);
  const [torsionDeg, setTorsionDeg] = useState<number>(0);
  const [temperatureK, setTemperatureK] = useState<number>(T_STD_K);
  const [ph, setPh] = useState<number>(7.4);

  const [selectedResSeq, setSelectedResSeq] = useState<number>(790);
  const [mutantAa, setMutantAa] = useState<string>('M');
  const [activeMutation, setActiveMutation] = useState<ActiveMutationSpec | null>(null);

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

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const action = matchStudioShortcut(ev, DEEP_SECTIONS.length);
      if (!action) return;
      switch (action.type) {
        case 'tab':
          setDeepSection(DEEP_SECTIONS[action.index]);
          break;
        case 'togglePlay':
          ev.preventDefault();
          setIsScenePaused((prev) => !prev);
          break;
        case 'resetCamera':
          setCameraResetSeq((n) => n + 1);
          break;
        case 'toggleLocale':
          setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
          break;
        case 'toggleShortcuts':
          setShowShortcuts((prev) => !prev);
          break;
        case 'closeShortcuts':
          setShowShortcuts(false);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const t = TRANSLATIONS[locale];
  const baseStructure = useMemo(() => generateProteinStructure(targetId), [targetId]);
  const liveStructure = useMemo(
    () => applyPointMutationToStructure(baseStructure, activeMutation),
    [baseStructure, activeMutation],
  );
  const activeLigand = LIGANDS_SPEC[ligandId];
  const primaryClinicalMut = baseStructure.clinicalMutations[0];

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
      mutationResSeq: activeMutation?.resSeq ?? null,
      mutantAa: activeMutation?.mutantAa ?? null,
    }),
    [targetId, ligandId, offsetX, offsetY, offsetZ, torsionDeg, temperatureK, ph, activeMutation],
  );

  const docking = useMemo(() => evaluateDocking(dockingParams), [dockingParams]);
  const structuralMetrics = useMemo(
    () => computeStructuralMetrics(targetId, activeMutation),
    [targetId, activeMutation],
  );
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
    setActiveMutation(null);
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

  const handleSelect3DResidue = (resSeq: number, isPocketAnchor: boolean) => {
    setSelectedResSeq(resSeq);
    if (isPocketAnchor) {
      const matchingPreset = baseStructure.clinicalMutations.find((m) => m.resSeq === resSeq);
      const nextAa = matchingPreset ? matchingPreset.mutantAa : 'W';
      setMutantAa(nextAa);
      setActiveMutation((prev) =>
        prev && prev.resSeq === resSeq ? null : { resSeq, mutantAa: nextAa },
      );
    }
  };

  const handleTogglePrimaryMutation = () => {
    if (!primaryClinicalMut) return;
    if (activeMutation) {
      setActiveMutation(null);
    } else {
      setSelectedResSeq(primaryClinicalMut.resSeq);
      setMutantAa(primaryClinicalMut.mutantAa);
      setActiveMutation({
        resSeq: primaryClinicalMut.resSeq,
        mutantAa: primaryClinicalMut.mutantAa,
      });
    }
  };

  const applyPosePreset = (preset: 'OPTIMAL' | 'CLASH' | 'TORSION' | 'DISSOCIATED') => {
    if (preset === 'OPTIMAL') {
      setOffsetX(0);
      setOffsetY(0);
      setOffsetZ(0);
      setTorsionDeg(0);
      setActiveMutation(null);
    } else if (preset === 'CLASH') {
      setOffsetX(1.8);
      setOffsetY(0.2);
      setOffsetZ(0);
      setTorsionDeg(10);
    } else if (preset === 'TORSION') {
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

  const handleQuickPdbExport = () => {
    const pdb = exportPdb(dockingParams);
    const blob = new Blob([pdb], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseStructure.pdbId}_${ligandId}.pdb`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const jumpToWorkbench = (sec: DeepLabSection) => {
    setDeepSection(sec);
    if (!activeMutation && primaryClinicalMut) {
      setSelectedResSeq(primaryClinicalMut.resSeq);
      setMutantAa(primaryClinicalMut.mutantAa);
      setActiveMutation({
        resSeq: primaryClinicalMut.resSeq,
        mutantAa: primaryClinicalMut.mutantAa,
      });
    }
    window.scrollTo({ top: 460, behavior: 'auto' });
  };

  const isClash = docking.bindingState === 'STERIC_CLASH';

  return (
    <div className="app-shell">
      <header className="cryo-masthead">
        <div className="masthead-brand">
          <div className="brand-mark" aria-hidden="true">
            <span className="mark-bar b1" />
            <span className="mark-bar b2" />
            <span className="mark-bar b3" />
          </div>
          <div className="brand-copy">
            <h1 className="brand-title">Helix Protein Forge</h1>
            <span className="twin-pill mono">DETERMINISTIC TWIN</span>
          </div>
        </div>

        <div className="masthead-selectors">
          <select
            className="compact-select"
            aria-label={t.targetLabel}
            value={targetId}
            onChange={(e) => handleSelectTarget(e.target.value)}
          >
            {targets.map((tgt) => (
              <option key={tgt.id} value={tgt.id}>
                {tgt.name} ({tgt.pdbId})
              </option>
            ))}
          </select>

          <select
            className="compact-select"
            aria-label={t.ligandLabel}
            value={ligandId}
            onChange={(e) => handleSelectLigand(e.target.value)}
          >
            {ligands.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <div className="masthead-kpis mono" aria-label="Live biophysical telemetry">
          <div className={`mkpi ${isClash ? 'mkpi-danger' : ''}`}>
            <span className="mkpi-lbl">dG</span>
            <strong className={isClash ? 'text-crimson' : 'text-teal'}>
              {docking.deltaGKcalMol > 0 ? '+' : ''}
              {docking.deltaGKcalMol.toFixed(2)}
            </strong>
          </div>
          <div className="mkpi">
            <span className="mkpi-lbl">Kd</span>
            <strong className={isClash ? 'text-crimson' : 'text-cobalt'}>
              {formatKd(docking.kdNm)}
            </strong>
          </div>
          <div className="mkpi">
            <span className="mkpi-lbl">pLDDT</span>
            <strong className="text-cobalt">{liveStructure.meanPlddt.toFixed(1)}</strong>
          </div>
          <div className="mkpi">
            <span className="mkpi-lbl">TM</span>
            <strong className="text-teal">{structuralMetrics.tmScore.toFixed(3)}</strong>
          </div>
          <div className="mkpi">
            <span className="mkpi-lbl">SASA</span>
            <strong>{structuralMetrics.totalSasaA2.toFixed(0)} A^2</strong>
          </div>
        </div>

        <div className="masthead-right">
          <button type="button" className="masthead-btn mono" onClick={handleQuickPdbExport}>
            .PDB
          </button>
          <div className="lang-toggle" role="group" aria-label={t.langToggleAria}>
            <button
              type="button"
              className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === 'vi' ? 'active' : ''}`}
              onClick={() => setLocale('vi')}
            >
              VI
            </button>
          </div>
          <button
            type="button"
            className={`shortcut-trigger-btn mono ${showShortcuts ? 'active' : ''}`}
            aria-expanded={showShortcuts}
            aria-label="Studio keyboard shortcuts"
            onClick={() => setShowShortcuts((prev) => !prev)}
          >
            ?
          </button>
        </div>
      </header>

      <main className="hero-stage-grid">
        <div className="hero-canvas-column">
          <Suspense fallback={<StageSkeleton label={t.loadingModule} tall />}>
            <ProteinViewport3D
              structure={liveStructure}
              docking={docking}
              selectedResSeq={selectedResSeq}
              activeMutation={activeMutation}
              ph={ph}
              lightingMode={lightingMode}
              onChangeLightingMode={setLightingMode}
              surfaceMode={surfaceMode}
              onChangeSurfaceMode={setSurfaceMode}
              ribbonColorMode={ribbonColorMode}
              onChangeRibbonColorMode={setRibbonColorMode}
              onSelectResidue={handleSelect3DResidue}
              onTogglePrimaryMutation={handleTogglePrimaryMutation}
              primaryMutationCode={primaryClinicalMut?.code ?? 'T790M'}
              locale={locale}
              isPaused={isScenePaused}
              onTogglePause={() => setIsScenePaused((prev) => !prev)}
              cameraResetSeq={cameraResetSeq}
              onResetCamera={() => setCameraResetSeq((n) => n + 1)}
            />
          </Suspense>
        </div>

        <DockingControlRail
          baseStructure={baseStructure}
          docking={docking}
          structuralMetrics={structuralMetrics}
          admetSummary={admetSummary}
          activeMutation={activeMutation}
          offsetX={offsetX}
          offsetZ={offsetZ}
          torsionDeg={torsionDeg}
          ph={ph}
          temperatureK={temperatureK}
          deepSection={deepSection}
          locale={locale}
          onChangeOffsetX={setOffsetX}
          onChangeOffsetZ={setOffsetZ}
          onChangeTorsion={setTorsionDeg}
          onChangePh={setPh}
          onChangeTemp={setTemperatureK}
          onApplyPreset={applyPosePreset}
          onSelectMutation={(mut) => {
            if (mut) {
              setSelectedResSeq(mut.resSeq);
              setMutantAa(mut.mutantAa);
            }
            setActiveMutation(mut);
          }}
          onSelectResidue={(seq) => setSelectedResSeq(seq)}
          onJumpWorkbench={jumpToWorkbench}
        />
      </main>

      <Suspense fallback={<StageSkeleton label={t.loadingModule} />}>
        <DeepBiophysicsWorkbench
          activeSection={deepSection}
          onChangeSection={setDeepSection}
          structure={liveStructure}
          activeLigand={activeLigand}
          docking={docking}
          dockingParams={dockingParams}
          structuralMetrics={structuralMetrics}
          admetSummary={admetSummary}
          admetInput={admetInput}
          onChangeAdmetInput={setAdmetInput}
          onSyncAdmetFromLigand={() => syncAdmetFromLigand(ligandId)}
          selectedResSeq={selectedResSeq}
          mutantAa={mutantAa}
          activeMutation={activeMutation}
          onSelectResidue={(seq) => setSelectedResSeq(seq)}
          onSelectMutantAa={(aa) => setMutantAa(aa)}
          onApplyMutationTo3D={(resSeq, aa) => {
            setSelectedResSeq(resSeq);
            setMutantAa(aa);
            setActiveMutation({ resSeq, mutantAa: aa });
          }}
          onClearMutation3D={() => setActiveMutation(null)}
          locale={locale}
        />
      </Suspense>

      <footer className="lab-footer">
        <span>{t.footerLeft}</span>
        <span>{t.footerRight}</span>
      </footer>

      {showShortcuts && (
        <aside
          className="studio-shortcut-pill"
          role="dialog"
          aria-label={locale === 'vi' ? 'Phím tắt Studio' : 'Studio Keyboard Shortcuts'}
        >
          <div className="shortcut-pill-head">
            <span className="mono shortcut-pill-title">
              {locale === 'vi' ? 'PHÍM TẮT STUDIO' : 'STUDIO SHORTCUTS'}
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
              <kbd>1-4</kbd> {locale === 'vi' ? 'Chuyển mô-đun' : 'Switch labs'}
            </span>
            <span className="shortcut-item">
              <kbd>Space</kbd> {locale === 'vi' ? 'Chạy / Dừng 3D' : 'Play / Pause 3D'}
            </span>
            <span className="shortcut-item">
              <kbd>R</kbd> {locale === 'vi' ? 'Đặt lại camera' : 'Reset camera'}
            </span>
            <span className="shortcut-item">
              <kbd>L</kbd> {locale === 'vi' ? 'Đổi EN / VI' : 'Toggle EN / VI'}
            </span>
            <span className="shortcut-item">
              <kbd>?</kbd> {locale === 'vi' ? 'Bảng phím tắt' : 'Toggle legend'}
            </span>
          </div>
        </aside>
      )}
    </div>
  );
};

export default App;
