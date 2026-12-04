# Helix Protein Forge (v3.0)

[![CI & GitHub Pages](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml)
[![Live Studio](https://img.shields.io/badge/Live%20Studio-GitHub%20Pages-1D4ED8)](https://tvt987.github.io/helix-protein-forge/)
[![Python 3.12](https://img.shields.io/badge/Backend-Python%203.12%20FastAPI-0D9488)](services/biophysics-engine-python/)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-0EA5E9)](web/helix-studio/)
[![Tests](https://img.shields.io/badge/CI%20Tests-112%20Passing%20(56%20pytest%20%2B%2056%20Vitest)-0D9488)](.github/workflows/ci-and-deploy.yml)

**Computational Structural Biology, De-Novo Protein Folding pLDDT, Molecular Docking, 100 ns MD RMSD Trajectory, Oral PK/PD Pharmacology & ProteinMPNN Inverse-Folding Studio.**

Live interactive workbench (EN / VI bilingual, Strict OWASP CSP, `React.lazy` code-split): **[https://tvt987.github.io/helix-protein-forge/](https://tvt987.github.io/helix-protein-forge/)**

---

## Architectural Overview

Helix Protein Forge v3.0 combines a compiled, tested **Python 3.12 FastAPI biophysics engine** (`services/biophysics-engine-python/`) with a 1:1 deterministic **TypeScript browser twin** (`web/helix-studio/src/engines/proteinEngine.ts`) and an interactive **Three.js WebGL structural viewport**. All six workbench components are code-split via `React.lazy` + `Suspense` (`index-*.js` entry reduced **71.5%** to `35.38 kB` / `12.71 kB` gzip) and hardened with a strict OWASP Content-Security-Policy (`script-src 'self'`, zero `unsafe-eval`, zero SAST hits).

### Five Integrated Computational Workbenches

1. **Tab 01 — Parametric 3D Protein Folding, AlphaFold pLDDT & Molecular Docking**
   - Canonical Alpha-Helix (`phi = -57 deg`, `psi = -47 deg`, `3.6` res/turn, `1.5 A` rise), Beta-Sheet (`phi = -139 deg`, `psi = +135 deg`), and flexible loop C-alpha trajectories with residue-level `pLDDT` (`0–100`) and 4 camera presets (`POCKET`, `FULL RIBBON`, `SIDE CLEFT`, `TOP`).
   - Therapeutic targets: **EGFR Kinase Domain** (`4ZAU`), **SARS-CoV-2 Mpro Protease** (`7RFW`), **GLP-1R Peptide Agonist Complex** (`6X18`), and **KRAS G12C Oncoprotein** (`6OIM`).
   - Vina-inspired docking scorer evaluating vdW contacts, directional H-bonds (`-2.20 kcal/mol` optimal at `2.80 A`, pH-modulated), hydrophobic burial, torsional entropy, steric clash walls (`< 2.35 A`), and exact `Kd (nM) = exp(DeltaG / (R * T)) * 1e9`.
2. **Tab 02 — Ramachandran `(phi, psi)` Steric Validation & Mutation `ddG` Lab**
   - Clipped interactive SVG `(phi, psi)` contour scatter plot (`FAVORED`, `ALLOWED`, `OUTLIER`) synchronized with single-point `ddG_fold`, active-pocket resistance `ddG_bind` (`T790M`, `L858R`, `C795S`, `E166V`, `Y96D`), and 20-amino-acid deep mutational scanning.
3. **Tab 03 — Lipinski Rule-of-5, Veber, Bickerton QED, BBB ADMET & PDB/mmCIF Export**
   - 5-axis compliance radar (`MW`, `LogP`, `HBD`, `HBA`, `TPSA`), Bickerton `QED`, Clark `logBB` CNS permeability, and 1-click RCSB `.pdb` (pLDDT in B-factor cols 61–66 + `HETATM` + `CONECT`), `.cif`, and `.json` exports.
4. **Tab 04 — 100 ns Molecular Dynamics RMSD Trajectory & 72h Oral PK/PD Dosing Lab**
   - Deterministic 100 ns MD backbone & ligand RMSD (`A`) + MM-GBSA trajectory (`300 K` physiological vs. `310.15 K` body temp vs. `340 K` thermal denaturation vs. clash ejection; unbinding gate at `3.50 A`).
   - 1-Compartment Oral PK/PD Bateman multi-dose & Hill `E_max` simulator plotting 72-hour Plasma Concentration (`nM`) against `IC50 / Kd` Therapeutic Window and Toxic `C_max` ceiling, with a unified 4-gate Pre-Clinical Go/No-Go Matrix and 1-click JSON Lead Report export.
5. **Tab 05 (New in v3.0) — ProteinMPNN-Style Inverse Folding & Biologic Developability Engine**
   - Backbone-conditioned Boltzmann inverse folding across sampling temperature `T (0.10 -> 1.00)`, computing Sequence Recovery %, Per-Residue Shannon Entropy (bits) & Perplexity, **Kyte-Doolittle 7-Residue Sliding-Window Hydropathy & Aggregation Patch Detector** (`+1.60` gate), exact Henderson-Hasselbalch **Isoelectric Point (`pI`) & Net Charge at pH 7.4**, Solubility Risk Grade, 1-click **"OPTIMIZE THERMOSTABLE CONSENSUS (T=0.15)"**, interactive dual SVG Hydropathy/Entropy chart, and 1-click **Multi-FASTA export**.

---

## Architecture Decision Records

- [ADR-001: Parametric 3D Protein Folding, Vina-Inspired Docking Thermodynamics & Dual-Engine Parity](docs/ADR-001-Parametric-Protein-Docking-And-ADMET.md)
- [ADR-002: Deterministic 100 ns Molecular Dynamics (RMSD & MM-GBSA) & 1-Compartment Oral PK/PD Window](docs/ADR-002-Molecular-Dynamics-RMSD-And-PKPD-Window.md)
- [ADR-003: ProteinMPNN Inverse Folding, Biologic Developability Guards, Lazy Splitting & Strict OWASP CSP](docs/ADR-003-Inverse-Folding-And-Developability-Guard.md)

---

## Repository Structure

```text
helix-protein-forge/
├── .github/workflows/ci-and-deploy.yml        # 56 pytest + 56 Vitest + Vite lazy build + GitHub Pages
├── docs/
│   ├── ADR-001-Parametric-Protein-Docking-And-ADMET.md
│   ├── ADR-002-Molecular-Dynamics-RMSD-And-PKPD-Window.md
│   └── ADR-003-Inverse-Folding-And-Developability-Guard.md
├── openapi/openapi.yaml                       # OpenAPI 3.1.0 REST specification (v3.0.0, 10 routes)
├── docker-compose.yml                         # FastAPI + Vite full-stack orchestration
├── services/biophysics-engine-python/         # Python 3.12 FastAPI engine + 56 pytest tests
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── protein_physics.py
│   │   └── main.py
│   └── tests/test_protein_physics.py
└── web/helix-studio/                          # React 18 + TS + Three.js + Strict CSP + 56 Vitest tests
    ├── index.html                             # Strict OWASP Content-Security-Policy meta tag
    ├── vite.config.ts                         # Lazy workbench chunks + three/react/engine manualChunks
    └── src/
        ├── i18n/translations.ts               # Bilingual EN / VI dictionary (1:1 key parity tested)
        ├── engines/proteinEngine.ts           # Deterministic TS twin (v3.0)
        ├── engines/proteinEngine.test.ts      # 56 parity, physics, CSP, SAST & i18n tests
        └── components/
            ├── ProteinViewport3D.tsx          # Lazy Three.js ribbon + ligand + H-bond lasers
            ├── RamachandranPlot.tsx           # Lazy clipped SVG (phi, psi) contour scatter plot
            ├── MutationLab.tsx                # Lazy clinical ddG & 20-AA deep mutational scan
            ├── AdmetGauge.tsx                 # Lazy 5-axis Lipinski radar + PDB/mmCIF/JSON export
            ├── MdPkpdLab.tsx                  # Lazy 100 ns MD RMSD/MM-GBSA & 72h PK/PD lab
            └── InverseFoldLab.tsx             # Lazy ProteinMPNN inverse folding & KD7/FASTA lab
```

---

## Local Development & Verification

### 1. Python 3.12 FastAPI Engine (`56 pytest tests`)
```bash
cd services/biophysics-engine-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8006
```

### 2. React 18 + Three.js Workbench (`56 Vitest tests`)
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

## Key REST Endpoints (`openapi/openapi.yaml` v3.0.0)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health (`v3.0.0`) and curated catalog counts |
| `GET` | `/api/v1/protein/targets` | Target protein and small-molecule ligand catalogs |
| `GET` | `/api/v1/protein/structure?target_id=egfr-kinase` | Parametric 3D coordinates, pLDDT, and Ramachandran validation |
| `POST` | `/api/v1/docking/evaluate` | Vina-inspired `DeltaG`, `Kd (nM)`, `pKd`, H-bonds, and steric clashes |
| `POST` | `/api/v1/mutation/scan` | Point-mutation `ddG_fold`, `ddG_bind`, `Kd` fold-shift, and 20-AA DMS |
| `POST` | `/api/v1/admet/lipinski` | Lipinski Rule-of-5, Veber, QED, and Clark `logBB` scoring |
| `POST` | `/api/v1/export/structure` | Standards-compliant RCSB `.pdb` or PDBx `.cif` coordinate export |
| `POST` | `/api/v1/md/trajectory` | Deterministic 100 ns MD backbone/ligand RMSD (`A`), MM-GBSA, and unbinding gate |
| `POST` | `/api/v1/pkpd/simulate` | 72-hour 1-compartment oral PK/PD plasma concentration (`nM`) & Hill target occupancy |
| `POST` | `/api/v1/design/inverse-fold` | ProteinMPNN inverse folding, KD7 aggregation patches, Henderson-Hasselbalch `pI`, & FASTA |

---

## License & Author

Architected and implemented by **Truong Van Tinh** ([github.com/tvt987](https://github.com/tvt987)).
