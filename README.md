# Helix Protein Forge

[![CI & GitHub Pages](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/helix-protein-forge/actions/workflows/ci-and-deploy.yml)
[![Live Studio](https://img.shields.io/badge/Live%20Studio-GitHub%20Pages-1D4ED8)](https://tvt987.github.io/helix-protein-forge/)
[![Python 3.12](https://img.shields.io/badge/Backend-Python%203.12%20FastAPI-0D9488)](services/biophysics-engine-python/)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-0EA5E9)](web/helix-studio/)

**Computational Structural Biology, De-Novo Protein Folding pLDDT & Molecular Docking Studio.**

Live interactive workbench: **[https://tvt987.github.io/helix-protein-forge/](https://tvt987.github.io/helix-protein-forge/)**

---

## Architectural Overview

Helix Protein Forge combines a compiled, tested **Python 3.12 FastAPI biophysics engine** (`services/biophysics-engine-python/`) with a 1:1 deterministic **TypeScript browser twin** (`web/helix-studio/src/engines/proteinEngine.ts`) and an interactive **Three.js WebGL structural viewport**. Every geometric, thermodynamic, mutational, and cheminformatics equation maintains exact cross-language parity, allowing instant 60 FPS manipulation on static hosting with zero server cold-start alongside full REST API / OpenAPI 3.1.0 microservice deployment.

### Core Biophysical Capabilities

1. **Parametric 3D Protein Folding & AlphaFold pLDDT Confidence**
   - Generates canonical Alpha-Helix (`phi = -57 deg`, `psi = -47 deg`, `3.6` residues/turn, `1.5 A` axial rise, `3.83 A` C-alpha spacing), Beta-Sheet (`phi = -139 deg`, `psi = +135 deg`), and flexible loop C-alpha trajectories with residue-level `pLDDT` (`0–100`).
   - Curated therapeutic drug targets: **EGFR Kinase Domain** (`4ZAU`), **SARS-CoV-2 Mpro Protease** (`7RFW`), **GLP-1R Peptide Agonist Complex** (`6X18`), and **KRAS G12C Oncoprotein** (`6OIM`).
2. **Vina-Inspired Molecular Docking & Exact Gibbs Thermodynamics**
   - Evaluates Lennard-Jones van der Waals contacts, directional Hydrogen-Bond energies (`-2.20 kcal/mol` optimal at `2.80 A`, pH-modulated), hydrophobic pocket burial, temperature-scaled torsional entropy, and soft-core steric clash walls (`< 2.35 A`).
   - Converts `DeltaG (kcal/mol)` to exact dissociation constant `Kd (nM) = exp(DeltaG / (R * T)) * 1e9` (`T = 298.15 K`) and `pKd`.
3. **Ramachandran `(phi, psi)` Steric Validation & Mutation `ddG` Lab**
   - Classifies every residue across MolProbity-inspired `FAVORED` (`alpha-R`, `beta`, `PPII`, `alpha-L`), `ALLOWED` (`Bridge`, `Glycine-Symmetric`), and `OUTLIER` zones with an interactive SVG scatter plot.
   - Evaluates single-point folding stability (`ddG_fold`), active-pocket drug resistance (`ddG_bind` and `Kd` fold-shift for `T790M`, `L858R`, `C795S`, `E166V`, `Y96D`), and full 20-amino-acid deep mutational scanning.
4. **Lipinski Rule-of-5, Veber, Bickerton QED, BBB ADMET & PDB/mmCIF Export**
   - 5-axis interactive compliance radar (`MW <= 500`, `LogP <= 5`, `HBD <= 5`, `HBA <= 10`, `TPSA <= 140`), Bickerton weighted geometric-mean `QED`, Clark `logBB` CNS permeability, and 1-click `.pdb` (`ATOM` with pLDDT in B-factor cols 61–66 + `HETATM` + `CONECT`), `.cif`, and `.json` dossier exports.

---

## Repository Structure

```text
helix-protein-forge/
├── .github/workflows/ci-and-deploy.yml        # Backend pytest + Vitest + Vite + GitHub Pages
├── docs/ADR-001-Parametric-Protein-Docking-And-ADMET.md
├── openapi/openapi.yaml                       # OpenAPI 3.1.0 REST specification
├── docker-compose.yml                         # FastAPI + Vite full-stack orchestration
├── services/biophysics-engine-python/         # Python 3.12 FastAPI engine + 26 pytest tests
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── protein_physics.py
│   │   └── main.py
│   └── tests/test_protein_physics.py
└── web/helix-studio/                          # React 18 + TypeScript + Three.js + 26 Vitest tests
    ├── vite.config.ts                         # base: "/helix-protein-forge/", three chunk split
    └── src/
        ├── engines/proteinEngine.ts           # Deterministic TS twin
        ├── engines/proteinEngine.test.ts      # 26 parity & biophysics tests
        └── components/
            ├── ProteinViewport3D.tsx          # Interactive Three.js ribbon + ligand + H-bond lasers
            ├── RamachandranPlot.tsx           # Interactive SVG (phi, psi) contour scatter plot
            ├── MutationLab.tsx                # Clinical ddG & 20-AA deep mutational scan chart
            └── AdmetGauge.tsx                 # 5-axis Lipinski radar + PDB/mmCIF/JSON exporter
```

---

## Local Development & Verification

### 1. Python 3.12 FastAPI Engine
```bash
cd services/biophysics-engine-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8006
```

### 2. React 18 + Three.js Workbench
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

## Key REST Endpoints (`openapi/openapi.yaml`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health and curated catalog counts |
| `GET` | `/api/v1/protein/targets` | Target protein and small-molecule ligand catalogs |
| `GET` | `/api/v1/protein/structure?target_id=egfr-kinase` | Parametric 3D coordinates, pLDDT, and Ramachandran validation |
| `POST` | `/api/v1/docking/evaluate` | Vina-inspired `DeltaG`, `Kd (nM)`, `pKd`, H-bonds, and steric clashes |
| `POST` | `/api/v1/mutation/scan` | Point-mutation `ddG_fold`, `ddG_bind`, `Kd` fold-shift, and 20-AA DMS |
| `POST` | `/api/v1/admet/lipinski` | Lipinski Rule-of-5, Veber, QED, and Clark `logBB` scoring |
| `POST` | `/api/v1/export/structure` | Standards-compliant RCSB `.pdb` or PDBx `.cif` coordinate export |

---

## License & Author

Architected and implemented by **Truong Van Tinh** ([github.com/tvt987](https://github.com/tvt987)).
