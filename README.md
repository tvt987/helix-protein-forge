# Helix Protein Forge (v2.0)

[![CI & GitHub Pages](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml)
[![Live Studio](https://img.shields.io/badge/Live%20Studio-GitHub%20Pages-1D4ED8)](https://tvt987.github.io/helix-protein-forge/)
[![Python 3.12](https://img.shields.io/badge/Backend-Python%203.12%20FastAPI-0D9488)](services/biophysics-engine-python/)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-0EA5E9)](web/helix-studio/)
[![Tests](https://img.shields.io/badge/CI%20Tests-82%20Passing%20(42%20pytest%20%2B%2040%20Vitest)-0D9488)](.github/workflows/ci-and-deploy.yml)

**Computational Structural Biology, De-Novo Protein Folding pLDDT, Molecular Docking, 100 ns MD RMSD Trajectory & Oral PK/PD Pharmacology Studio.**

Live interactive workbench (EN / VI bilingual): **[https://tvt987.github.io/helix-protein-forge/](https://tvt987.github.io/helix-protein-forge/)**

---

## Architectural Overview

Helix Protein Forge v2.0 combines a compiled, tested **Python 3.12 FastAPI biophysics engine** (`services/biophysics-engine-python/`) with a 1:1 deterministic **TypeScript browser twin** (`web/helix-studio/src/engines/proteinEngine.ts`) and an interactive **Three.js WebGL structural viewport**. Every geometric, thermodynamic, mutational, cheminformatics, molecular dynamics, and pharmacokinetic equation maintains exact cross-language numerical parity, enabling 60 FPS manipulation on static hosting with zero server cold-start alongside full REST API / OpenAPI 3.1.0 microservice deployment.

### Core Biophysical & Translational Capabilities

1. **Tab 01 — Parametric 3D Protein Folding, AlphaFold pLDDT & Molecular Docking**
   - Generates canonical Alpha-Helix (`phi = -57 deg`, `psi = -47 deg`, `3.6` residues/turn, `1.5 A` axial rise, `3.83 A` C-alpha spacing), Beta-Sheet (`phi = -139 deg`, `psi = +135 deg`), and flexible loop C-alpha trajectories with residue-level `pLDDT` (`0–100`) and 4 interactive camera presets (`POCKET`, `FULL RIBBON`, `SIDE CLEFT`, `TOP`).
   - Curated therapeutic drug targets: **EGFR Kinase Domain** (`4ZAU`), **SARS-CoV-2 Mpro Protease** (`7RFW`), **GLP-1R Peptide Agonist Complex** (`6X18`), and **KRAS G12C Oncoprotein** (`6OIM`).
   - Vina-inspired docking scorer evaluating Lennard-Jones vdW contacts, directional H-bonds (`-2.20 kcal/mol` optimal at `2.80 A`, pH-modulated), hydrophobic burial, torsional entropy, steric clash walls (`< 2.35 A`), and exact `Kd (nM) = exp(DeltaG / (R * T)) * 1e9`.
2. **Tab 02 — Ramachandran `(phi, psi)` Steric Validation & Mutation `ddG` Lab**
   - Classifies every residue across `FAVORED` (`alpha-R`, `beta`, `PPII`, `alpha-L`), `ALLOWED` (`Bridge`, `Glycine-Symmetric`), and `OUTLIER` zones with a clipped interactive SVG contour map.
   - Evaluates single-point folding stability (`ddG_fold`), active-pocket drug resistance (`ddG_bind` and `Kd` fold-shift for `T790M`, `L858R`, `C795S`, `E166V`, `Y96D`), and full 20-amino-acid deep mutational scanning.
3. **Tab 03 — Lipinski Rule-of-5, Veber, Bickerton QED, BBB ADMET & PDB/mmCIF Export**
   - 5-axis compliance radar (`MW <= 500`, `LogP <= 5`, `HBD <= 5`, `HBA <= 10`, `TPSA <= 140`), Bickerton weighted geometric-mean `QED`, Clark `logBB` CNS permeability, and 1-click `.pdb` (pLDDT in B-factor cols 61–66 + `HETATM` + `CONECT`), `.cif`, and `.json` exports.
4. **Tab 04 (New in v2.0) — 100 ns Molecular Dynamics RMSD Trajectory & 72h Oral PK/PD Dosing Lab**
   - Deterministic 100 ns MD backbone C-alpha & ligand heavy-atom **RMSD (`Å`)** and **MM-GBSA Binding Free Energy** trajectory simulator (`300 K` physiological vs. `310.15 K` body temp vs. `340 K` thermal denaturation stress vs. clash ejection; automatically flags ligand unbinding when `RMSD > 3.50 Å`).
   - 1-Compartment Oral **PK/PD Pharmacokinetic Simulator** (analytical Bateman multi-dose superposition + Hill `E_max` target occupancy) plotting 72-hour Plasma Concentration (`nM`) against target `IC50 / Kd` Therapeutic Window and Toxic `C_max` ceiling.
   - Unified 4-Gate Pre-Clinical Lead Optimization Readiness Matrix (`GO / HOLD`) with **1-click JSON Pre-Clinical Lead Optimization Report export** and full **Bilingual `EN / VI` toggle** across the studio.

---

## Architecture Decision Records

- [ADR-001: Parametric 3D Protein Folding, Vina-Inspired Docking Thermodynamics, and Dual-Engine Parity](docs/ADR-001-Parametric-Protein-Docking-And-ADMET.md)
- [ADR-002: Deterministic 100 ns Molecular Dynamics (RMSD & MM-GBSA) and 1-Compartment Oral PK/PD Therapeutic Window](docs/ADR-002-Molecular-Dynamics-RMSD-And-PKPD-Window.md)

---

## Repository Structure

```text
helix-protein-forge/
├── .github/workflows/ci-and-deploy.yml        # Backend pytest (42) + Vitest (40) + Vite + GitHub Pages
├── docs/
│   ├── ADR-001-Parametric-Protein-Docking-And-ADMET.md
│   └── ADR-002-Molecular-Dynamics-RMSD-And-PKPD-Window.md
├── openapi/openapi.yaml                       # OpenAPI 3.1.0 REST specification (v2.0.0)
├── docker-compose.yml                         # FastAPI + Vite full-stack orchestration
├── services/biophysics-engine-python/         # Python 3.12 FastAPI engine + 42 pytest tests
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── protein_physics.py
│   │   └── main.py
│   └── tests/test_protein_physics.py
└── web/helix-studio/                          # React 18 + TypeScript + Three.js + 40 Vitest tests
    ├── vite.config.ts                         # base: "/helix-protein-forge/", three/react manualChunks
    └── src/
        ├── i18n/translations.ts               # Bilingual EN / VI dictionary
        ├── engines/proteinEngine.ts           # Deterministic TS twin (v2.0)
        ├── engines/proteinEngine.test.ts      # 40 parity & biophysics tests
        └── components/
            ├── ProteinViewport3D.tsx          # Interactive Three.js ribbon + ligand + H-bond lasers
            ├── RamachandranPlot.tsx           # Clipped interactive SVG (phi, psi) contour scatter plot
            ├── MutationLab.tsx                # Clinical ddG & 20-AA deep mutational scan chart
            ├── AdmetGauge.tsx                 # 5-axis Lipinski radar + PDB/mmCIF/JSON exporter
            └── MdPkpdLab.tsx                  # 100 ns MD RMSD/MM-GBSA & 72h PK/PD dual-chart lab
```

---

## Local Development & Verification

### 1. Python 3.12 FastAPI Engine (`42 pytest tests`)
```bash
cd services/biophysics-engine-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8006
```

### 2. React 18 + Three.js Workbench (`40 Vitest tests`)
```bash
cd web/helix-studio
npm ci
npm test
npm run build
npm run dev
```

### 3. Containerized Full Stack
```bash
docker compose up --build
```

---

## Key REST Endpoints (`openapi/openapi.yaml` v2.0.0)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health (`v2.0.0`) and curated catalog counts |
| `GET` | `/api/v1/protein/targets` | Target protein and small-molecule ligand catalogs |
| `GET` | `/api/v1/protein/structure?target_id=egfr-kinase` | Parametric 3D coordinates, pLDDT, and Ramachandran validation |
| `POST` | `/api/v1/docking/evaluate` | Vina-inspired `DeltaG`, `Kd (nM)`, `pKd`, H-bonds, and steric clashes |
| `POST` | `/api/v1/mutation/scan` | Point-mutation `ddG_fold`, `ddG_bind`, `Kd` fold-shift, and 20-AA DMS |
| `POST` | `/api/v1/admet/lipinski` | Lipinski Rule-of-5, Veber, QED, and Clark `logBB` scoring |
| `POST` | `/api/v1/export/structure` | Standards-compliant RCSB `.pdb` or PDBx `.cif` coordinate export |
| `POST` | `/api/v1/md/trajectory` | Deterministic 100 ns MD backbone/ligand RMSD (`A`), MM-GBSA, and unbinding gate |
| `POST` | `/api/v1/pkpd/simulate` | 72-hour 1-compartment oral PK/PD plasma concentration (`nM`) & Hill target occupancy |

---

## License & Author

Architected and implemented by **Truong Van Tinh** ([github.com/tvt987](https://github.com/tvt987)).
