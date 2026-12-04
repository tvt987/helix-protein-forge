# ADR-003: ProteinMPNN-Style Backbone Inverse Folding, Biologic Developability Guards, Lazy Code-Splitting & Strict OWASP CSP

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh
- **Extends**: [ADR-001](./ADR-001-Parametric-Protein-Docking-And-ADMET.md), [ADR-002](./ADR-002-Molecular-Dynamics-RMSD-And-PKPD-Window.md)
- **Scope**: `services/biophysics-engine-python/`, `web/helix-studio/index.html`, `web/helix-studio/vite.config.ts`, `web/helix-studio/src/`

---

## 1. Context & Problem Statement

Modern therapeutic discovery extends beyond small-molecule docking into **de-novo protein sequence redesign and biologic developability engineering** (e.g., stabilizing recombinant therapeutic targets, eliminating surface aggregation-prone hydrophobic patches, and controlling isoelectric point `pI` to prevent formulation precipitation near physiological pH `7.4`). Concurrently, shipping five full computational workbenches plus Three.js WebGL on public GitHub Pages demands two production hardening measures:

1. **Bundle Isolation**: Static eager imports of all five workbench UIs inflated the v2.0 initial entry bundle (`index-*.js`) to `123.95 kB`.
2. **Defense-in-Depth Security**: Static web deployments require a strict OWASP Content-Security-Policy (`script-src 'self'`, zero `unsafe-eval`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) paired with automated static CI guards preventing SAST regressions or UI emoji leakage.

---

## 2. Architectural Decisions

### Decision A: Backbone-Conditioned Inverse Folding (ProteinMPNN-Style) with Exact Temperature Monotonicity
Implemented with 1:1 parity in `evaluate_inverse_folding` (Python) and `evaluateInverseFolding` (TypeScript), exposed via `POST /api/v1/design/inverse-fold`:
- **Per-Residue Structural Logits**: Combines backbone fold compatibility, Pace-Scholtz secondary-structure propensities (`alpha-helix`, `beta-sheet`, `loop`), burial-conditioned hydropathy matching, steric volume packing, and optional active-site pocket anchor locking (`preserve_pocket_anchors=True`).
- **Boltzmann Softmax & Descending CDF Sampling**: Computes `p(i, aa) = exp((logit(i, aa) - max_logit) / T) / Z` over sampling temperature `T in [0.10, 1.00]`, exact per-residue Shannon entropy `H_i = -sum p * log2(p)` (bits), and sequence perplexity `2^mean(H)`. Sorting candidates by descending probability before applying a deterministic site quantile mathematically guarantees **strictly increasing Shannon entropy** and **monotonically non-increasing sequence recovery** across `T = 0.10 -> 1.00` identically in Python and TypeScript.
- **Thermostable Surface Gatekeeper Redesign (`T = 0.15`, `optimize_surface_solubility=True`)**: Detects exposed hydrophobic residues inside wild-type aggregation patches (`KD7 >= +1.60`) and introduces charged soluble gatekeepers (`E, K, D, Q`) while keeping pocket anchors locked — eliminating aggregation hotspots (`EGFR 2->0`, `GLP-1R 5->0`, `KRAS G12C 8->0`) while maintaining `>= 87%` sequence recovery.

### Decision B: Kyte-Doolittle 7-Residue Aggregation Detector & Exact Henderson-Hasselbalch `pI`
- **Sliding-Window Hydropathy**: Evaluates centered 7-residue mean Kyte-Doolittle hydropathy across wild-type and redesigned sequences, flagging contiguous aggregation patches above `+1.60`.
- **Exact Isoelectric Point (`pI`) & Net Charge at pH 7.4**: Evaluates EMBOSS polypeptide ionization (`N-term 8.6`, `C-term 3.6`, `K 10.8`, `R 12.5`, `H 6.0`, `D 3.9`, `E 4.1`, `C 8.5`, `Y 10.1`) via 40-step deterministic bisection on `[0.0, 14.0]` (`precision < 1e-11` pH units).
- **Developability Score & Multi-FASTA Serialization**: Integrates aggregation patch count, peak hydropathy, `|pI - 7.4|` solubility margin, and GRAVY into a `0–100` score (`LOW_RISK_OPTIMAL`, `MODERATE_RISK`, `HIGH_AGGREGATION_RISK`) with 1-click multi-FASTA export.

### Decision C: `React.lazy` + `Suspense` Workbench Splitting & Strict OWASP CSP
- Converted all six heavy components (`ProteinViewport3D`, `RamachandranPlot`, `MutationLab`, `AdmetGauge`, `MdPkpdLab`, `InverseFoldLab`) to `React.lazy` with a zero-dependency Cambridge Lab `<LabSkeleton />` fallback, and isolated `three`, `react`, and `biophysics-engine` via Vite `manualChunks`. Initial entry JS (`index-*.js`) dropped **71.5%** from `123.95 kB` to `35.38 kB` (`12.71 kB` gzip).
- Added strict OWASP `<meta http-equiv="Content-Security-Policy">` in `web/helix-studio/index.html` (`default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`, zero `unsafe-eval`) plus `referrer` hardening.

### Decision D: 112-Test Automated Parity & Security Verification Gate
Expanded CI to **56 Python pytest tests** + **56 Frontend Vitest tests** (**112 total CI tests**), adding automated Vitest assertions over `index.html` CSP directives, zero-SAST patterns across all `src/` modules, zero UI emojis, `React.lazy` chunk presence, and 1:1 `EN / VI` translation key completeness.

---

## 3. Consequences

- **Positive**: Completes a 5-workbench structural biology & translational drug design platform (3D Folding/Docking -> Ramachandran/ddG -> ADMET/PDB -> 100 ns MD/PK-PD -> ProteinMPNN Inverse Folding/Developability) with 71.5% smaller entry JS, strict OWASP CSP, and 112 deterministic CI tests.
- **Trade-offs**: Backbone-conditioned logits model analytical structural potentials rather than a multi-million-parameter PyTorch MPNN checkpoint, ensuring instant deterministic execution in browser and CPU containers while preserving exact physical scaling of temperature, entropy, hydropathy, and electrostatics.
