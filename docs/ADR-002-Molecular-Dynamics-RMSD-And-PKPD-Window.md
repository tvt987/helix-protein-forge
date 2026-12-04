# ADR-002: Deterministic 100 ns Molecular Dynamics (RMSD & MM-GBSA) and 1-Compartment Oral PK/PD Therapeutic Window Modeling

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh
- **Supersedes / Extends**: [ADR-001](./ADR-001-Parametric-Protein-Docking-And-ADMET.md)
- **Scope**: `services/biophysics-engine-python/`, `web/helix-studio/src/engines/proteinEngine.ts`, `web/helix-studio/src/components/MdPkpdLab.tsx`, `openapi/openapi.yaml`

---

## 1. Context & Problem Statement

Static single-frame molecular docking (`DeltaG`, `Kd`) and Lipinski Rule-of-5 descriptors capture instantaneous enthalpic complementarity and drug-likeness, yet late-stage pre-clinical attrition is frequently driven by two dynamic failure modes that static docking misses:

1. **Dynamic Residence Instability & Thermal Unbinding**: A ligand that appears locked in a static crystal frame (`DeltaG < -10 kcal/mol`) may drift out of the binding cleft under solvent thermal fluctuations (`300 K` physiological vs. `340 K` thermal denaturation stress) or rapidly eject when initialized under steric clash strain.
2. **Pharmacokinetic / Pharmacodynamic (PK/PD) Window Failure**: Even a sub-nanomolar binder fails in vivo if oral dosing (`Dose mg`, bioavailability `F`, half-life `t1/2`, volume of distribution `Vd`) cannot maintain plasma concentration `C(t)` above the target cellular `IC50 / Kd` floor across the dosing interval without breaching the toxic `C_max` ceiling.

To bridge structural biology with translational lead optimization while preserving zero cold-start GitHub Pages responsiveness, v2.0 introduces a unified **Molecular Dynamics RMSD/MM-GBSA** engine and a **1-Compartment Oral PK/PD Dosing** simulator with exact 1:1 Python/TypeScript parity.

---

## 2. Architectural Decisions

### Decision A: Deterministic 100 ns MD RMSD & MM-GBSA Trajectory Model
Implemented symmetrically in `simulate_md_trajectory` (Python) and `simulateMdTrajectory` (TypeScript):
- **Initial Condition Coupling**: Anchors directly to live `evaluate_docking(...)` free energy (`base_dg`), H-bond count, steric clash count, and AlphaFold `meanPlddt` fold rigidity so any pose perturbation or steric clash from Tab 01 propagates directly into dynamic residence behavior.
- **Backbone C-Alpha RMSD (`backboneRmsdA`)**: Exponential equilibration (`tau = 14 ns`) toward a pLDDT-modulated plateau (`~1.2–1.5 A` at `300 K`), overlaid with deterministic multi-harmonic Langevin oscillations and Arrhenius thermal unfolding drift above `315 K`.
- **Ligand Heavy-Atom RMSD (`ligandRmsdA`) & Cooperative Unbinding**:
  - Effective complex melting midpoint `T_m = 320.0 + 0.65 * min(14.0, lock_strength)` (~`328 K` for tight nanomolar binders).
  - Logistic thermal denaturation fraction `denat_frac = 1 / (1 + exp(-(T - T_m) / 4.2))` keeps `300 K` physiological and `310.15 K` (37 C) complexes tightly locked (`< 2.2 A`), while `340 K` denaturation stress triggers a smooth cooperative unbinding transition crossing the canonical **`3.50 A` unbinding gate** (`ligandUnbound = true`, recording exact `unbindingTimeNs`).
  - Steric clash initial poses (`clashCount > 0`) trigger immediate repulsive pocket ejection (`unbindingTimeNs < 35 ns`).
- **MM-GBSA Binding Free Energy & H-Bond Occupancy**: As `ligandRmsdA` drifts above `1.65 A`, interfacial contact retention decays as `exp(-(RMSD - 1.65) / 2.20)`, collapsing `MM-GBSA` from `-12.3 kcal/mol` toward unbound `~0/+1 kcal/mol` and reducing H-bond occupancy proportionately.

### Decision B: Analytical 1-Compartment Oral Bateman PK & Hill `E_max` PD Engine
Implemented symmetrically in `simulate_pkpd_dosing` (Python) and `simulatePkpdDosing` (TypeScript):
- **Unit-Exact Molar Conversion**: Converts oral mass dose (`mg`) via active ligand molecular weight (`g/mol`) into `dose_nmol = (dose_mg / MW) * 1e6`, yielding plasma concentration strictly in nanomolar (`nM = nmol / L`).
- **Multi-Dose Bateman Superposition (`0–72 h`, `0.5 h` step)**:
  - Elimination rate `k_e = ln(2) / t_{1/2}`, systemic clearance `CL = k_e * V_d`.
  - For each dose at `t_d in {0, tau, 2*tau, ...}`:
    - `C_single(dt) = (F * D_nmol / V_d) * (k_a / (k_a - k_e)) * (exp(-k_e * dt) - exp(-k_a * dt))`, with exact analytic L'Hopital limiting branch `C_single(dt) = (F * D_nmol / V_d) * k_e * dt * exp(-k_e * dt)` when `|k_a - k_e| < 1e-4`.
- **Therapeutic Window & Hill Target Occupancy**:
  - Target `IC50` floor defaults to docking `Kd * 25` (modeling ~96% plasma protein binding / cellular shift, bounded `[15, 5000] nM`) or accepts explicit clinical override.
  - Hill `E_max` occupancy `Occ(t) = 100 * C(t) / (IC50 + C(t))`.
  - Trapezoidal `AUC(0-72h)`, peak `C_max / T_max`, trough `C_72h`, Therapeutic Index `TI = Toxic_Cmax / IC50`, and automated regimen classification (`THERAPEUTIC_WINDOW_LOCK`, `PARTIAL_COVERAGE`, `SUBTHERAPEUTIC`, `TOXICITY_BREACH`).

### Decision C: Unified Pre-Clinical Go/No-Go Decision Matrix & JSON Dossier Export
Tab `04 // MD RMSD & PK/PD DOSING LAB` synthesizes all four pillars (Docking `dG <= -9.0`, MD 100 ns `RMSD <= 3.5 A`, PK/PD `>= 75%` window coverage with zero toxic breach, and Lipinski Ro5 `PASS`) into a 1-click structured JSON Pre-Clinical Lead Optimization Report (`schemaVersion: "2.0.0"`), accompanied by full bilingual `EN / VI` interface localization.

### Decision D: Cross-Language Verification Contract
The Python 3.12 FastAPI engine exposes `POST /api/v1/md/trajectory` and `POST /api/v1/pkpd/simulate` documented in `openapi/openapi.yaml` (`2.0.0`). CI enforces **42 pytest tests** and **40 Vitest parity tests** (**82 total tests**), asserting 3-decimal numerical agreement across physiological MD, thermal denaturation unbinding, Bateman single- and multi-dose superposition, linear dose proportionality, and BID vs. QD trough smoothing.

---

## 3. Consequences

- **Positive**: Completes an end-to-end computational drug discovery workflow from 3D protein folding and docking through dynamic residence verification, clinical PK/PD dosing window engineering, and IND readiness export—all deterministic, auditable, and zero-latency.
- **Trade-offs**: Deterministic Langevin harmonic surrogates replace explicit-solvent atomistic GPU integration (GROMACS/OpenMM) for instant browser interactivity, while accurately reproducing equilibrium RMSD plateaus, cooperative melting curves, clash ejection, and analytical Bateman pharmacokinetics.
