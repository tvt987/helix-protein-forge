import React from 'react';
import {
  ActiveMutationSpec,
  AdmetResult,
  DockingResult,
  ProteinStructure,
  StructuralMetricsResult,
} from '../engines/proteinEngine';
import type { DeepLabSection } from './DeepBiophysicsWorkbench';
import { Locale } from '../i18n/translations';

interface DockingControlRailProps {
  baseStructure: ProteinStructure;
  docking: DockingResult;
  structuralMetrics: StructuralMetricsResult;
  admetSummary: AdmetResult;
  activeMutation: ActiveMutationSpec | null;
  offsetX: number;
  offsetZ: number;
  torsionDeg: number;
  ph: number;
  temperatureK: number;
  deepSection: DeepLabSection;
  locale: Locale;
  onChangeOffsetX: (v: number) => void;
  onChangeOffsetZ: (v: number) => void;
  onChangeTorsion: (v: number) => void;
  onChangePh: (v: number) => void;
  onChangeTemp: (v: number) => void;
  onApplyPreset: (preset: 'OPTIMAL' | 'CLASH' | 'TORSION' | 'DISSOCIATED') => void;
  onSelectMutation: (mut: ActiveMutationSpec | null) => void;
  onSelectResidue: (resSeq: number) => void;
  onJumpWorkbench: (section: DeepLabSection) => void;
}

export const DockingControlRail: React.FC<DockingControlRailProps> = ({
  baseStructure,
  docking,
  structuralMetrics,
  admetSummary,
  activeMutation,
  offsetX,
  offsetZ,
  torsionDeg,
  ph,
  temperatureK,
  deepSection,
  locale,
  onChangeOffsetX,
  onChangeOffsetZ,
  onChangeTorsion,
  onChangePh,
  onChangeTemp,
  onApplyPreset,
  onSelectMutation,
  onSelectResidue,
  onJumpWorkbench,
}) => {
  const resistPenalty = docking.energyBreakdown.resistancePenaltyKcalMol ?? 0;

  const energyTerms = [
    { label: locale === 'vi' ? 'Liên kết H' : 'H-Bond', val: docking.energyBreakdown.hbondKcalMol, max: 12 },
    { label: 'LJ vdW', val: docking.energyBreakdown.vdwKcalMol, max: 6 },
    { label: locale === 'vi' ? 'Kỵ nước' : 'Hydrophobic', val: docking.energyBreakdown.hydrophobicKcalMol, max: 4 },
    { label: 'Coulomb', val: docking.energyBreakdown.electrostaticKcalMol, max: 3 },
    { label: locale === 'vi' ? 'Góc xoắn' : 'Torsion', val: docking.energyBreakdown.torsionalPenaltyKcalMol, max: 4 },
    {
      label: locale === 'vi' ? 'Va chạm / Kháng' : 'Clash / Resist',
      val: docking.energyBreakdown.clashPenaltyKcalMol + resistPenalty,
      max: 20,
    },
  ];

  return (
    <aside className="studio-rail" aria-label="Docking, mutation and energy console">
      {/* 1. Pose & Live 3D Clinical Resistance Mutator */}
      <div className="rail-card">
        <div className="rail-card-head">
          <span className="rail-heading">
            {locale === 'vi' ? 'Docking & Đột Biến 3D' : '3D Docking & Resistance'}
          </span>
          <span className="mono-chip">{baseStructure.pdbId}</span>
        </div>

        <div className="rail-preset-grid">
          <button type="button" className="rail-btn" onClick={() => onApplyPreset('OPTIMAL')}>
            {locale === 'vi' ? 'Tối Ưu' : 'Optimal'}
          </button>
          <button
            type="button"
            className="rail-btn rail-btn-danger"
            onClick={() => onApplyPreset('CLASH')}
          >
            {locale === 'vi' ? 'Va Chạm' : 'Clash'}
          </button>
          <button type="button" className="rail-btn" onClick={() => onApplyPreset('TORSION')}>
            {locale === 'vi' ? 'Xoay 90' : 'Torsion'}
          </button>
          <button type="button" className="rail-btn" onClick={() => onApplyPreset('DISSOCIATED')}>
            {locale === 'vi' ? 'Đẩy Ra' : 'Eject'}
          </button>
        </div>

        <div className="rail-mut-strip">
          <button
            type="button"
            className={`rail-mut-chip mono ${activeMutation === null ? 'active' : ''}`}
            onClick={() => onSelectMutation(null)}
          >
            WT
          </button>
          {baseStructure.clinicalMutations.slice(0, 3).map((mut) => {
            const isActive =
              activeMutation?.resSeq === mut.resSeq &&
              activeMutation?.mutantAa === mut.mutantAa;
            return (
              <button
                key={mut.code}
                type="button"
                className={`rail-mut-chip mono ${isActive ? 'active-danger' : ''}`}
                onClick={() =>
                  onSelectMutation(
                    isActive ? null : { resSeq: mut.resSeq, mutantAa: mut.mutantAa },
                  )
                }
                title={mut.note}
              >
                {mut.code}
              </button>
            );
          })}
        </div>

        <div className="rail-sliders">
          <label className="compact-slider">
            <div className="slider-head">
              <span>{locale === 'vi' ? 'Dịch X' : 'Offset X'}</span>
              <strong className="mono">{offsetX.toFixed(2)} A</strong>
            </div>
            <input
              type="range"
              min={-3.5}
              max={3.5}
              step={0.05}
              value={offsetX}
              onChange={(e) => onChangeOffsetX(Number(e.target.value))}
            />
          </label>

          <label className="compact-slider">
            <div className="slider-head">
              <span>{locale === 'vi' ? 'Dịch Z' : 'Offset Z'}</span>
              <strong className="mono">{offsetZ.toFixed(2)} A</strong>
            </div>
            <input
              type="range"
              min={-4.5}
              max={4.5}
              step={0.05}
              value={offsetZ}
              onChange={(e) => onChangeOffsetZ(Number(e.target.value))}
            />
          </label>

          <label className="compact-slider">
            <div className="slider-head">
              <span>{locale === 'vi' ? 'Góc Xoắn' : 'Torsion'}</span>
              <strong className="mono">{torsionDeg.toFixed(0)} deg</strong>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              step={2}
              value={torsionDeg}
              onChange={(e) => onChangeTorsion(Number(e.target.value))}
            />
          </label>

          <div className="dual-sliders-inline">
            <label className="compact-slider">
              <div className="slider-head">
                <span>{locale === 'vi' ? 'pH Đệm' : 'Buffer pH'}</span>
                <strong className="mono">{ph.toFixed(1)}</strong>
              </div>
              <input
                type="range"
                min={5.0}
                max={9.0}
                step={0.1}
                value={ph}
                onChange={(e) => onChangePh(Number(e.target.value))}
              />
            </label>

            <label className="compact-slider">
              <div className="slider-head">
                <span>{locale === 'vi' ? 'Nhiệt Độ' : 'Temp K'}</span>
                <strong className="mono">{temperatureK.toFixed(0)} K</strong>
              </div>
              <input
                type="range"
                min={273.15}
                max={330.15}
                step={1}
                value={temperatureK}
                onChange={(e) => onChangeTemp(Number(e.target.value))}
              />
            </label>
          </div>
        </div>
      </div>

      {/* 2. Vina Energy Decomposition + Core SASA */}
      <div className="rail-card">
        <div className="rail-card-head">
          <span className="rail-heading">
            {locale === 'vi' ? 'Năng Lượng Vina' : 'Vina Energy Breakdown'}
          </span>
          <span className="mono-chip">
            {docking.hbondCount} H / {docking.clashCount} C
          </span>
        </div>

        <div className="energy-bars compact-bars">
          {energyTerms.map((term) => {
            const pct = Math.min(100, (Math.abs(term.val) / term.max) * 100);
            const favorable = term.val <= 0;
            return (
              <div key={term.label} className="energy-bar-row">
                <div className="energy-bar-head">
                  <span>{term.label}</span>
                  <strong className={`mono ${favorable ? 'text-teal' : 'text-crimson'}`}>
                    {term.val > 0 ? '+' : ''}
                    {term.val.toFixed(2)}
                  </strong>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${pct}%`,
                      background: favorable ? '#0D9488' : '#E11D48',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="rail-sasa-row mono">
          <span>
            Ro5: <strong>{admetSummary.lipinskiPass ? 'PASS' : 'bRo5'}</strong>
          </span>
          <span>
            QED: <strong>{admetSummary.qedScore.toFixed(2)}</strong>
          </span>
          <span>
            Core: <strong>{structuralMetrics.hydrophobicCoreBurialPct.toFixed(0)}%</strong>
          </span>
        </div>
      </div>

      {/* 3. Active Contacts & Coupled Workbench Launcher */}
      <div className="rail-card">
        <div className="rail-card-head">
          <span className="rail-heading">
            {docking.clashes.length > 0
              ? locale === 'vi'
                ? 'Cảnh Báo Va Chạm'
                : 'Steric Clash Alerts'
              : locale === 'vi'
                ? 'Cầu Liên Kết Hydro'
                : 'Active H-Bond Bridges'}
          </span>
          <span className="mono-chip">min {docking.minAtomDistance.toFixed(2)} A</span>
        </div>

        {docking.clashes.length > 0 ? (
          <div className="contact-table">
            {docking.clashes.slice(0, 3).map((cl, idx) => (
              <div
                key={`${cl.ligandAtomId}-${cl.residueSeq}-${idx}`}
                className="contact-row clash-row"
              >
                <span className="mono">
                  {cl.ligandAtomId} -&gt; {cl.residueLabel.split(' ')[0]}
                </span>
                <span className="mono text-crimson">{cl.distance.toFixed(2)} A</span>
                <span className="mono text-crimson">+{cl.penaltyKcalMol.toFixed(1)}</span>
              </div>
            ))}
          </div>
        ) : docking.hbonds.length > 0 ? (
          <div className="contact-table">
            {docking.hbonds.slice(0, 3).map((hb) => (
              <button
                key={`${hb.ligandAtomId}-${hb.residueSeq}`}
                type="button"
                className="contact-row contact-row-btn"
                onClick={() => onSelectResidue(hb.residueSeq)}
              >
                <span className="mono">
                  {hb.ligandAtomId} -- {hb.residueLabel.split(' ')[0]}
                </span>
                <span className="mono text-cobalt">{hb.distance.toFixed(2)} A</span>
                <span className="mono text-teal">{hb.energyKcalMol.toFixed(2)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-state-compact">
            {locale === 'vi' ? 'Không có liên kết H trong 3.5 A' : 'No H-bonds within 3.50 A'}
          </div>
        )}

        <div className="rail-lab-jump-grid">
          <button
            type="button"
            className={`rail-btn ${deepSection === 'RAMACHANDRAN' ? 'rail-btn-active' : ''}`}
            onClick={() => onJumpWorkbench('RAMACHANDRAN')}
          >
            {locale === 'vi' ? 'Bàn Phân Tích' : 'Workbench Lab'}
          </button>
          <button
            type="button"
            className={`rail-btn ${deepSection === 'MD_PKPD' ? 'rail-btn-active' : ''}`}
            onClick={() => onJumpWorkbench('MD_PKPD')}
          >
            {locale === 'vi' ? 'MD & PK/PD' : 'MD & PK/PD'}
          </button>
        </div>
      </div>
    </aside>
  );
};
