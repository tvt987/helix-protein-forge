# ADR-001: Parametric 3D Protein Folding, Vina-Inspired Docking Thermodynamics, and Dual-Engine Browser Parity

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh
- **Scope**: `services/biophysics-engine-python/` and `web/helix-studio/src/engines/proteinEngine.ts`

---

## 1. Context & Problem Statement

Interactive structural biology tools typically suffer from one of two operational failure modes when deployed as public engineering demonstrations:

1. **Cold-Start Server Dependency**: Relying exclusively on a remote Python/FastAPI or GPU inference microservice introduces multi-second latency on slider interactions (ligand translation, torsion rotation, buffer pH sweep, and deep mutational scanning) and breaks completely on static CDN hosting such as GitHub Pages.
2. **Toy Visual Approximations**: Purely cosmetic WebGL demos that substitute random spline tubes or arbitrary heuristic scores fail structural biology scrutiny (non-canonical C-alpha bond lengths, unphysical Ramachandran distributions, disconnected binding energy vs. dissociation constant `Kd`, or invalid PDB fixed-column outputs).

We require an architecture that provides **canonical structural biophysics**, **100% deterministic numerical parity** between a compiled/tested Python 3.12 FastAPI service and a zero-latency TypeScript browser engine, and **standards-compliant coordinate serialization**.

---

## 2. Architectural Decisions

### Decision A: Parametric Secondary-Structure Backbone Generator with Exact Virtual C-Alpha Geometry
Instead of shipping multi-megabyte opaque coordinate blobs, each therapeutic drug target (`EGFR Kinase Domain 4ZAU`, `SARS-CoV-2 Mpro 7RFW`, `GLP-1R 6X18`, `KRAS G12C 6OIM`) is synthesized deterministically from canonical secondary-structure kinematics:
- **Alpha-Helix**: Right-handed cylinder radius `r = 2.30 A`, `3.6` residues/turn (`100.0 deg` azimuth increment), `1.50 A` axial rise per residue -> yielding C-alpha to C-alpha virtual bond length `sqrt(1.50^2 + (2 * 2.30 * sin(50 deg))^2) = 3.83 A`, matching real experimental polypeptide geometry (`3.80 A`), with `(phi, psi)` clustered around `(-57 deg, -47 deg)`.
- **Beta-Sheet**: Axial step `3.30 A` with alternating `+-0.90 A` pleat -> C-alpha spacing `3.76 A`, with `(phi, psi)` centered near `(-139 deg, +135 deg)`.
- **Flexible Loops**: Smooth quadratic Bezier transitions connecting structured anchor endpoints, with realistic lower AlphaFold-style `pLDDT` (`42–74`) and controlled turn/outlier torsions.
- **Hollow Catalytic Binding Pocket**: Structural walls enclose an active cleft centered at `(0, 0, 0)` with inward-projecting pocket sidechain tips (`Thr790`, `Met793`, `Cys795`, `His41`, `Cys145`, `Glu166`, `Cys12`, `Tyr96`, etc.).

### Decision B: Real-Time Vina-Inspired Scoring Function & Exact Gibbs Thermodynamics
Docking free energy `DeltaG` (kcal/mol) is evaluated directly from 3D Euclidean heavy-atom distances between transformed ligand atoms and protein pocket/backbone sites:
- **Directional Hydrogen Bonds**: Complementary donor/acceptor contacts in `[2.20, 3.50] A` peaking at `-2.20 kcal/mol` at `2.80 A`, modulated by Henderson-Hasselbalch pKa ionization across buffer pH `5.0–9.0`, with greedy 1-to-1 polar site assignment to prevent double-counting.
- **Lennard-Jones van der Waals & Hydrophobic Burial**: Smooth Gaussian attractive well centered at `3.65 A` paired with Kyte-Doolittle hydrophobic contact burial (`2.80–5.10 A`).
- **Soft-Core Steric Clash Wall**: Quadratic repulsive penalties below `2.35 A` (intensifying below `2.00 A`) against both pocket sidechains and all backbone C-alpha atoms, triggering instant `STERIC_CLASH` transitions and crimson 3D alert rings.
- **Torsional Entropy Penalty**: Temperature-scaled conformational entropy loss (`0.22 * N_rot * T / 298.15`).
- **Exact Thermodynamic Conversion**:
  - `Kd (nM) = exp(DeltaG / (R * T)) * 1e9`, where `R = 0.00198720425864083 kcal/(mol*K)` and `T = 298.15 K`.
  - `pKd = -log10(Kd_M) = -DeltaG / (R * T * ln(10))`.

### Decision C: Point-Mutation Stability (`ddG_fold` / `ddG_bind`) and Bickerton QED ADMET
- **Mutation Scanner**: Decomposes single-point substitutions across hydrophobic core solvation, steric volume/cavity strain, Pace-Scholtz helix/beta secondary-structure propensity (capturing Proline helix breakers at `+3.16 kcal/mol`), buried electrostatic strain, and active-pocket drug resistance (`foldChangeKd = exp(ddG_bind / RT)`).
- **ADMET Scorer**: Combines Lipinski Rule-of-5 (`MW <= 500`, `LogP <= 5`, `HBD <= 5`, `HBA <= 10`), Veber oral bioavailability (`TPSA <= 140`, `RotBonds <= 10`), Bickerton et al. (*Nature Chemistry* 2012) weighted geometric-mean `QED`, and Clark's `logBB` blood-brain barrier permeability model.

### Decision D: Dual-Engine Parity Contract & Coordinate Serialization
Both `services/biophysics-engine-python/app/protein_physics.py` and `web/helix-studio/src/engines/proteinEngine.ts` implement identical constants, equations, and curated datasets, verified by **26 pytest tests** and **26 Vitest parity tests** asserting agreement across all 4 targets, optimal docking `DeltaG`, steric clash jumps, clinical resistance mutations (`T790M`, `L858R`, `E166V`), and QED scores. PDB export follows the AlphaFold convention of encoding residue `pLDDT` into B-factor columns `61–66` alongside docked ligand `HETATM` and `CONECT` records.

---

## 3. Consequences

- **Positive**: Zero cold-start latency on GitHub Pages; sub-millisecond interactive 3D docking slider responsiveness at 60 FPS; full REST API & OpenAPI 3.1.0 readiness for enterprise Python pipelines; verified mathematical consistency across server and client.
- **Trade-offs**: Parametrically synthesized domains represent catalytic active subdomains (44–48 residues) rather than full 1,000-residue cryo-EM assemblies, optimizing browser frame rate and clarity of the binding pocket while keeping all backbone geometry, dihedrals, and PDB records standards-compliant.
