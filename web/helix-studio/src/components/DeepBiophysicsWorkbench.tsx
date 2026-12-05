import React, { useMemo } from 'react';
import {
  ActiveMutationSpec,
  AdmetInput,
  AdmetResult,
  DockingParams,
  DockingResult,
  LigandSpec,
  ProteinStructure,
  StructuralMetricsResult,
  exportPdb,
} from '../engines/proteinEngine';
import { Locale } from '../i18n/translations';
import { AdmetGauge } from './AdmetGauge';
import { InverseFoldLab } from './InverseFoldLab';
import { MdPkpdLab } from './MdPkpdLab';
import { MutationLab } from './MutationLab';
import { RamachandranPlot } from './RamachandranPlot';

export type DeepLabSection = 'RAMACHANDRAN' | 'ADMET' | 'MD_PKPD' | 'INVERSE_FOLD';

interface DeepBiophysicsWorkbenchProps {
  activeSection: DeepLabSection;
  onChangeSection: (section: DeepLabSection) => void;
  structure: ProteinStructure;
  activeLigand: LigandSpec;
  docking: DockingResult;
  dockingParams: DockingParams;
  structuralMetrics: StructuralMetricsResult;
  admetSummary: AdmetResult;
  admetInput: AdmetInput;
  onChangeAdmetInput: (next: AdmetInput) => void;
  onSyncAdmetFromLigand: () => void;
  selectedResSeq: number;
  mutantAa: string;
  activeMutation: ActiveMutationSpec | null;
  onSelectResidue: (resSeq: number) => void;
  onSelectMutantAa: (aa: string) => void;
  onApplyMutationTo3D: (resSeq: number, mutantAa: string) => void;
  onClearMutation3D: () => void;
  locale: Locale;
}

function downloadBlob(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DeepBiophysicsWorkbench: React.FC<DeepBiophysicsWorkbenchProps> = ({
  activeSection,
  onChangeSection,
  structure,
  activeLigand,
  docking,
  dockingParams,
  structuralMetrics,
  admetSummary,
  admetInput,
  onChangeAdmetInput,
  onSyncAdmetFromLigand,
  selectedResSeq,
  mutantAa,
  activeMutation,
  onSelectResidue,
  onSelectMutantAa,
  onApplyMutationTo3D,
  onClearMutation3D,
  locale,
}) => {
  const sections: Array<{ id: DeepLabSection; en: string; vi: string }> = [
    { id: 'RAMACHANDRAN', en: 'Ramachandran & ddG', vi: 'Ramachandran & ddG' },
    { id: 'ADMET', en: 'ADMET & PDB Export', vi: 'ADMET & Xuất PDB' },
    { id: 'MD_PKPD', en: '100 ns MD & PK/PD', vi: 'MD 100 ns & PK/PD' },
    { id: 'INVERSE_FOLD', en: 'Inverse Fold & SASA', vi: 'Thiết Kế Chuỗi & SASA' },
  ];

  const handleExportDossierJson = () => {
    const payload = JSON.stringify(
      {
        schemaVersion: '3.1.0',
        generatedAt: new Date().toISOString(),
        target: {
          id: structure.targetId,
          name: structure.name,
          pdbId: structure.pdbId,
          uniprotId: structure.uniprotId,
          activeMutation: docking.activeMutationCode ?? 'WILD_TYPE',
        },
        structuralMetrics,
        docking: {
          ligandId: docking.ligandId,
          ligandName: docking.ligandName,
          deltaGKcalMol: docking.deltaGKcalMol,
          kdNm: docking.kdNm,
          pKd: docking.pKd,
          bindingState: docking.bindingState,
          energyBreakdown: docking.energyBreakdown,
          hbondCount: docking.hbondCount,
          clashCount: docking.clashCount,
        },
        admet: {
          lipinskiPass: admetSummary.lipinskiPass,
          lipinskiViolations: admetSummary.lipinskiViolations,
          qedScore: admetSummary.qedScore,
          logBB: admetSummary.logBB,
          bbbPermeability: admetSummary.bbbPermeability,
        },
      },
      null,
      2,
    );
    downloadBlob(
      `${structure.pdbId}_${activeLigand.id}_lead_dossier.json`,
      payload,
      'application/json;charset=utf-8',
    );
  };

  const handleQuickPdb = () => {
    const pdb = exportPdb(dockingParams);
    downloadBlob(
      `${structure.pdbId}_${activeLigand.id}.pdb`,
      pdb,
      'text/plain;charset=utf-8',
    );
  };

  const selectedResidue = useMemo(
    () => structure.residues.find((r) => r.resSeq === selectedResSeq) ?? structure.residues[0],
    [structure.residues, selectedResSeq],
  );

  return (
    <section
      id="deep-biophysics-workbench"
      className="deep-workbench-section"
      aria-label="Coupled Computational Structural Biology Workbench"
    >
      <div className="deep-workbench-bar">
        <div className="deep-bar-title-block">
          <span className="micro-label">
            {locale === 'vi' ? 'BÀN PHÂN TÍCH LÝ SINH CHUYÊN SÂU' : 'COUPLED BIOPHYSICS WORKBENCH'}
          </span>
          <h2 className="deep-bar-heading">
            {structure.name} ({structure.pdbId}) + {activeLigand.name}
          </h2>
        </div>

        <div className="deep-section-tabs" role="tablist" aria-label="Deep analysis labs">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={activeSection === sec.id}
              className={`deep-tab-btn ${activeSection === sec.id ? 'active' : ''}`}
              onClick={() => onChangeSection(sec.id)}
            >
              {locale === 'vi' ? sec.vi : sec.en}
            </button>
          ))}
        </div>

        <div className="deep-bar-actions">
          <button type="button" className="cam-btn" onClick={handleQuickPdb}>
            {locale === 'vi' ? 'Xuất .PDB' : 'Export .PDB'}
          </button>
          <button type="button" className="cam-btn active-secondary" onClick={handleExportDossierJson}>
            {locale === 'vi' ? 'Hồ Sơ Dossier' : 'Lead Dossier'}
          </button>
          <button type="button" className="cam-btn" onClick={() => window.print()}>
            {locale === 'vi' ? 'In PDF A4' : 'A4 PDF'}
          </button>
        </div>
      </div>

      {/* Coupled Structural Confidence, TM-Score & Hydrophobic Core SASA Summary Strip */}
      <div className="deep-metrics-ribbon">
        <div className="deep-metric-chip">
          <span className="stat-label">TM-SCORE (ZHANG-SKOLNICK)</span>
          <strong className="mono text-cobalt">{structuralMetrics.tmScore.toFixed(4)}</strong>
          <span className="stat-sub">
            d0 = {structuralMetrics.d0ScaleA.toFixed(2)} A | pLDDT {structuralMetrics.meanPlddt.toFixed(1)}
          </span>
        </div>
        <div className="deep-metric-chip">
          <span className="stat-label">CANONICAL CA SPACING</span>
          <strong className="mono text-teal">
            H {structuralMetrics.helixMeanCaDistA.toFixed(2)} A / S{' '}
            {structuralMetrics.sheetMeanCaDistA > 0
              ? `${structuralMetrics.sheetMeanCaDistA.toFixed(2)} A`
              : 'N/A'}
          </strong>
          <span className="stat-sub">
            Rama Favored {structuralMetrics.ramachandranFavoredPct.toFixed(1)}%
          </span>
        </div>
        <div className="deep-metric-chip">
          <span className="stat-label">HYDROPHOBIC CORE SASA</span>
          <strong className="mono text-cobalt">{structuralMetrics.totalSasaA2.toFixed(1)} A^2</strong>
          <span className="stat-sub">
            Buried Core {structuralMetrics.hydrophobicCoreBurialPct.toFixed(1)}% (
            {structuralMetrics.buriedHydrophobicCoreA2.toFixed(0)} A^2)
          </span>
        </div>
        <div className="deep-metric-chip">
          <span className="stat-label">3D POCKET MUTATION SYNC</span>
          <div className="sync-mut-row">
            <strong className={`mono ${activeMutation ? 'text-crimson' : 'text-teal'}`}>
              {docking.activeMutationCode ?? 'WILD-TYPE'}
            </strong>
            <button
              type="button"
              className="cam-btn active"
              onClick={() => onApplyMutationTo3D(selectedResidue.resSeq, mutantAa)}
            >
              {locale === 'vi'
                ? `Áp ${docking.activeMutationCode ?? `${selectedResidue.aa}${selectedResidue.resSeq}${mutantAa}`}`
                : `Apply ${docking.activeMutationCode ?? `${selectedResidue.aa}${selectedResidue.resSeq}${mutantAa}`}`}
            </button>
            {activeMutation && (
              <button type="button" className="cam-btn" onClick={onClearMutation3D}>
                WT
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Active Coupled Deep Scientific Module */}
      <div className="deep-workbench-body">
        {activeSection === 'RAMACHANDRAN' && (
          <div className="rama-tab-grid">
            <RamachandranPlot
              structure={structure}
              selectedResSeq={selectedResSeq}
              onSelectResidue={onSelectResidue}
              locale={locale}
            />
            <MutationLab
              structure={structure}
              selectedResSeq={selectedResSeq}
              mutantAa={mutantAa}
              onSelectResidue={onSelectResidue}
              onSelectMutantAa={(aa) => {
                onSelectMutantAa(aa);
                onApplyMutationTo3D(selectedResSeq, aa);
              }}
              locale={locale}
            />
          </div>
        )}

        {activeSection === 'ADMET' && (
          <AdmetGauge
            activeLigand={activeLigand}
            dockingParams={dockingParams}
            customDescriptors={admetInput}
            onChangeDescriptors={onChangeAdmetInput}
            onSyncFromLigand={onSyncAdmetFromLigand}
            locale={locale}
          />
        )}

        {activeSection === 'MD_PKPD' && (
          <MdPkpdLab
            structure={structure}
            activeLigand={activeLigand}
            docking={docking}
            dockingParams={dockingParams}
            admet={admetSummary}
            locale={locale}
          />
        )}

        {activeSection === 'INVERSE_FOLD' && (
          <InverseFoldLab structure={structure} locale={locale} />
        )}
      </div>
    </section>
  );
};

export default DeepBiophysicsWorkbench;
