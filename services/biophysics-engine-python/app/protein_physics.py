"""Parametric 3D protein folding, Ramachandran geometry, molecular docking,
mutation ddG stability scanning, Lipinski/ADMET scoring, and PDB/mmCIF export.

Designed for 1:1 deterministic parity with web/helix-studio/src/engines/proteinEngine.ts.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Literal

# Fundamental physical constants
R_KCAL_MOL_K: float = 0.00198720425864083
T_STD_K: float = 298.15
HBOND_OPT_DIST: float = 2.80
HBOND_MAX_DIST: float = 3.50
HBOND_MIN_DIST: float = 2.20
HBOND_OPT_ENERGY: float = -2.20
CLASH_DIST_THRESHOLD: float = 2.35
SEVERE_CLASH_THRESHOLD: float = 2.00
MD_UNBINDING_RMSD_A: float = 3.50
MD_PHYSIO_TEMP_K: float = 300.0
MD_DENAT_TEMP_K: float = 340.0
AGGREGATION_KD_THRESHOLD: float = 1.60
CANONICAL_AA_ORDER: str = "ARNDCQEGHILKMFPSTWYV"

SecondaryStructure = Literal["HELIX", "SHEET", "LOOP"]
RamachandranClass = Literal["FAVORED", "ALLOWED", "OUTLIER"]
InteractionRole = Literal["DONOR", "ACCEPTOR", "DUAL_HBOND", "HYDROPHOBIC", "AROMATIC"]


@dataclass(frozen=True)
class AminoAcidProps:
    code1: str
    code3: str
    name: str
    hydropathy: float
    volume: float
    charge: float
    hbond_capable: bool
    helix_propensity: float
    beta_propensity: float
    aromatic: bool
    role: InteractionRole
    pka: float | None = None


AMINO_ACIDS: dict[str, AminoAcidProps] = {
    "A": AminoAcidProps("A", "ALA", "Alanine", 1.8, 88.6, 0.0, False, 0.00, 0.47, False, "HYDROPHOBIC"),
    "R": AminoAcidProps("R", "ARG", "Arginine", -4.5, 173.4, 1.0, True, 0.21, 0.45, False, "DONOR", 12.48),
    "N": AminoAcidProps("N", "ASN", "Asparagine", -3.5, 114.1, 0.0, True, 0.65, 0.54, False, "DUAL_HBOND"),
    "D": AminoAcidProps("D", "ASP", "Aspartate", -3.5, 111.1, -1.0, True, 0.69, 0.94, False, "ACCEPTOR", 3.90),
    "C": AminoAcidProps("C", "CYS", "Cysteine", 2.5, 108.5, 0.0, True, 0.68, 0.25, False, "DUAL_HBOND", 8.30),
    "Q": AminoAcidProps("Q", "GLN", "Glutamine", -3.5, 143.8, 0.0, True, 0.39, 0.38, False, "DUAL_HBOND"),
    "E": AminoAcidProps("E", "GLU", "Glutamate", -3.5, 138.4, -1.0, True, 0.40, 0.72, False, "ACCEPTOR", 4.25),
    "G": AminoAcidProps("G", "GLY", "Glycine", -0.4, 60.1, 0.0, False, 1.00, 1.20, False, "HYDROPHOBIC"),
    "H": AminoAcidProps("H", "HIS", "Histidine", -3.2, 153.2, 0.1, True, 0.61, 0.56, True, "DUAL_HBOND", 6.04),
    "I": AminoAcidProps("I", "ILE", "Isoleucine", 4.5, 166.7, 0.0, False, 0.41, 0.00, False, "HYDROPHOBIC"),
    "L": AminoAcidProps("L", "LEU", "Leucine", 3.8, 166.7, 0.0, False, 0.21, 0.32, False, "HYDROPHOBIC"),
    "K": AminoAcidProps("K", "LYS", "Lysine", -3.9, 168.6, 1.0, True, 0.26, 0.58, False, "DONOR", 10.53),
    "M": AminoAcidProps("M", "MET", "Methionine", 1.9, 162.9, 0.0, True, 0.24, 0.36, False, "DUAL_HBOND"),
    "F": AminoAcidProps("F", "PHE", "Phenylalanine", 2.8, 189.9, 0.0, False, 0.54, 0.14, True, "AROMATIC"),
    "P": AminoAcidProps("P", "PRO", "Proline", -1.6, 112.7, 0.0, False, 3.16, 2.40, False, "HYDROPHOBIC"),
    "S": AminoAcidProps("S", "SER", "Serine", -0.8, 89.0, 0.0, True, 0.50, 0.30, False, "DUAL_HBOND"),
    "T": AminoAcidProps("T", "THR", "Threonine", -0.7, 116.1, 0.0, True, 0.66, 0.17, False, "DUAL_HBOND"),
    "W": AminoAcidProps("W", "TRP", "Tryptophan", -0.9, 227.8, 0.0, True, 0.49, 0.24, True, "AROMATIC"),
    "Y": AminoAcidProps("Y", "TYR", "Tyrosine", -1.3, 193.6, 0.0, True, 0.53, 0.11, True, "DUAL_HBOND", 10.07),
    "V": AminoAcidProps("V", "VAL", "Valine", 4.2, 140.0, 0.0, False, 0.61, 0.06, False, "HYDROPHOBIC"),
}


def _r(val: float, digits: int = 4) -> float:
    return round(val, digits)


def _v_add(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _v_scale(a: tuple[float, float, float], s: float) -> tuple[float, float, float]:
    return (a[0] * s, a[1] * s, a[2] * s)


def _v_cross(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _v_norm(a: tuple[float, float, float]) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _v_unit(a: tuple[float, float, float]) -> tuple[float, float, float]:
    n = _v_norm(a)
    if n < 1e-9:
        return (0.0, 0.0, 1.0)
    return (a[0] / n, a[1] / n, a[2] / n)


def _v_dist(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _local_frame(axis: tuple[float, float, float]) -> tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]:
    w = _v_unit(axis)
    ref = (0.0, 1.0, 0.0) if abs(w[1]) < 0.85 else (1.0, 0.0, 0.0)
    u = _v_unit(_v_cross(ref, w))
    v = _v_unit(_v_cross(w, u))
    return (u, v, w)


def normalize_angle(deg: float) -> float:
    """Normalize dihedral angle into [-180.0, 180.0]."""
    a = ((deg + 180.0) % 360.0) - 180.0
    if a == -180.0 and deg > 0:
        return 180.0
    return a


def _ellipse_val(phi: float, psi: float, c_phi: float, c_psi: float, r_phi: float, r_psi: float) -> float:
    return ((phi - c_phi) / r_phi) ** 2 + ((psi - c_psi) / r_psi) ** 2


def classify_ramachandran(phi: float, psi: float, aa: str = "A") -> dict[str, Any]:
    """Classify (phi, psi) torsion pair into FAVORED, ALLOWED, or OUTLIER."""
    p = normalize_angle(phi)
    q = normalize_angle(psi)

    favored_basins = [
        ("ALPHA_R", -63.0, -43.0, 28.0, 26.0),
        ("BETA", -120.0, 130.0, 42.0, 34.0),
        ("PPII", -68.0, 142.0, 22.0, 24.0),
        ("ALPHA_L", 58.0, 42.0, 18.0, 22.0),
    ]

    best_zone = "OUTLIER"
    min_d2 = 999.0
    for name, c_phi, c_psi, r_phi, r_psi in favored_basins:
        d2 = _ellipse_val(p, q, c_phi, c_psi, r_phi, r_psi)
        if d2 < min_d2:
            min_d2 = d2
            best_zone = name

    if min_d2 <= 1.0:
        energy = _r(-1.8 + 1.2 * min_d2, 3)
        return {"classification": "FAVORED", "zone": best_zone, "energyKcalMol": energy}

    allowed = min_d2 <= (1.58 ** 2)
    if -108.0 <= p <= -42.0 and -16.0 <= q <= 42.0:
        allowed = True
        best_zone = "BRIDGE"
    if aa == "G":
        if _ellipse_val(p, q, 85.0, -145.0, 42.0, 38.0) <= 1.0 or _ellipse_val(p, q, 65.0, 38.0, 36.0, 38.0) <= 1.0:
            allowed = True
            best_zone = "GLY_SYMMETRIC"

    if allowed:
        energy = _r(0.2 + 0.65 * min(min_d2, 3.0), 3)
        return {"classification": "ALLOWED", "zone": best_zone, "energyKcalMol": energy}

    energy = _r(min(6.5, 2.2 + 0.55 * min_d2), 3)
    return {"classification": "OUTLIER", "zone": "FORBIDDEN", "energyKcalMol": energy}


# ---------------------------------------------------------------------------
# Curated Therapeutic Protein Targets (Backbone encloses hollow pocket at 0,0,0)
# ---------------------------------------------------------------------------

TARGETS_SPEC: dict[str, dict[str, Any]] = {
    "egfr-kinase": {
        "id": "egfr-kinase",
        "name": "EGFR Kinase Domain",
        "pdbId": "4ZAU",
        "uniprotId": "P00533",
        "therapeuticArea": "Oncology (NSCLC Tyrosine Kinase)",
        "defaultLigandId": "osimertinib",
        "description": "Epidermal growth factor receptor catalytic kinase domain surrounding the ATP-competitive hinge (Met793), gatekeeper (Thr790), covalent rim (Cys795), and activation loop (Leu858).",
        "segments": [
            {
                "name": "Beta-1 N-Lobe",
                "ss": "SHEET",
                "sequence": "IPVAIK",
                "startResSeq": 740,
                "origin": (-9.0, 9.2, -7.6),
                "axis": (0.88, -0.14, 0.45),
                "plddtBase": 91.5,
            },
            {
                "name": "P-Loop",
                "ss": "LOOP",
                "sequence": "ELREA",
                "startResSeq": 746,
                "plddtBase": 63.0,
                "loopApex": (2.5, 10.6, -2.2),
            },
            {
                "name": "Alpha-C Helix",
                "ss": "HELIX",
                "sequence": "ATSPKANKEIL",
                "startResSeq": 755,
                "origin": (8.8, 7.6, -3.5),
                "axis": (0.10, -0.95, 0.30),
                "plddtBase": 95.2,
            },
            {
                "name": "Hinge & Gatekeeper",
                "ss": "LOOP",
                "sequence": "TQLMPC",
                "startResSeq": 790,
                "plddtBase": 74.5,
                "loopApex": (6.4, -8.8, 5.4),
            },
            {
                "name": "Catalytic Beta-2",
                "ss": "SHEET",
                "sequence": "VHRDLA",
                "startResSeq": 835,
                "origin": (-1.8, -8.8, 4.8),
                "axis": (-0.86, 0.24, -0.45),
                "plddtBase": 88.8,
            },
            {
                "name": "Activation Loop (DFG)",
                "ss": "LOOP",
                "sequence": "DFGLAKL",
                "startResSeq": 855,
                "plddtBase": 54.0,
                "loopApex": (-11.2, 1.2, 3.2),
            },
            {
                "name": "C-Lobe Alpha-E Helix",
                "ss": "HELIX",
                "sequence": "GAEEKEY",
                "startResSeq": 862,
                "origin": (-8.4, 3.0, -6.8),
                "axis": (0.58, -0.28, -0.76),
                "plddtBase": 93.4,
            },
        ],
        "pocketAnchors": [
            {"resSeq": 790, "label": "Thr790 Gatekeeper", "tip": (3.60, 3.48, 0.22), "role": "DUAL_HBOND", "burial": 0.92},
            {"resSeq": 793, "label": "Met793 Hinge", "tip": (-3.64, 3.30, 0.04), "role": "DUAL_HBOND", "burial": 0.88},
            {"resSeq": 795, "label": "Cys795 Covalent Rim", "tip": (4.04, -4.26, 0.28), "role": "DUAL_HBOND", "burial": 0.76},
            {"resSeq": 745, "label": "Lys745 Catalytic", "tip": (0.00, 5.65, -0.18), "role": "DONOR", "burial": 0.86},
            {"resSeq": 855, "label": "Asp855 DFG Motif", "tip": (-3.78, -3.54, -0.20), "role": "ACCEPTOR", "burial": 0.90},
            {"resSeq": 758, "label": "Pro758 Hydrophobic Back", "tip": (0.20, 0.18, -5.28), "role": "HYDROPHOBIC", "burial": 0.94},
            {"resSeq": 858, "label": "Leu858 Activation Core", "tip": (0.05, -6.35, 0.06), "role": "HYDROPHOBIC", "burial": 0.91},
            {"resSeq": 742, "label": "Val742 Roof Clamp", "tip": (0.26, 0.16, 5.26), "role": "HYDROPHOBIC", "burial": 0.85},
        ],
        "clinicalMutations": [
            {"code": "T790M", "resSeq": 790, "mutantAa": "M", "note": "Classic 1st-gen TKI gatekeeper resistance mutation"},
            {"code": "L858R", "resSeq": 858, "mutantAa": "R", "note": "Activating exon 21 NSCLC driver mutation"},
            {"code": "C795S", "resSeq": 795, "mutantAa": "S", "note": "Abolishes covalent Michael acceptor anchor (C797S analog)"},
            {"code": "K745A", "resSeq": 745, "mutantAa": "A", "note": "Catalytic Lys-Glu salt bridge loss-of-function"},
        ],
    },
    "sars-mpro": {
        "id": "sars-mpro",
        "name": "SARS-CoV-2 Mpro Protease",
        "pdbId": "7RFW",
        "uniprotId": "P0DTD1",
        "therapeuticArea": "Antiviral (3CLpro Main Protease)",
        "defaultLigandId": "nirmatrelvir",
        "description": "Coronavirus 3C-like cysteine protease active site featuring the His41-Cys145 catalytic dyad, S1 specificity pocket (Glu166, His163), and oxyanion hole.",
        "segments": [
            {
                "name": "Domain I Beta-1",
                "ss": "SHEET",
                "sequence": "PRHVICT",
                "startResSeq": 39,
                "origin": (-9.2, 9.4, -7.8),
                "axis": (0.88, -0.14, 0.45),
                "plddtBase": 90.2,
            },
            {
                "name": "Catalytic His41 Loop",
                "ss": "LOOP",
                "sequence": "SEDMLN",
                "startResSeq": 46,
                "plddtBase": 66.5,
                "loopApex": (2.8, 10.2, -1.8),
            },
            {
                "name": "Alpha-1 Core Helix",
                "ss": "HELIX",
                "sequence": "PNYEDLLIRK",
                "startResSeq": 52,
                "origin": (8.8, 7.2, -3.2),
                "axis": (0.08, -0.95, 0.30),
                "plddtBase": 94.8,
            },
            {
                "name": "Substrate Beta-2",
                "ss": "SHEET",
                "sequence": "NGSCGSV",
                "startResSeq": 142,
                "origin": (6.4, -8.2, 3.6),
                "axis": (-0.90, 0.14, 0.41),
                "plddtBase": 87.6,
            },
            {
                "name": "S1 Specificity Loop",
                "ss": "LOOP",
                "sequence": "YMHHMEL",
                "startResSeq": 161,
                "plddtBase": 58.5,
                "loopApex": (-10.6, -2.6, 5.2),
            },
            {
                "name": "Domain II Alpha-2 Helix",
                "ss": "HELIX",
                "sequence": "PTGVHAGTD",
                "startResSeq": 168,
                "origin": (-8.4, 2.2, -6.2),
                "axis": (0.62, 0.28, -0.73),
                "plddtBase": 92.6,
            },
        ],
        "pocketAnchors": [
            {"resSeq": 41, "label": "His41 Catalytic Base", "tip": (-3.64, 3.30, 0.06), "role": "DUAL_HBOND", "burial": 0.90},
            {"resSeq": 145, "label": "Cys145 Nucleophile", "tip": (4.06, -4.24, 0.26), "role": "DUAL_HBOND", "burial": 0.94},
            {"resSeq": 166, "label": "Glu166 S1 Subpocket", "tip": (-3.76, -3.56, -0.20), "role": "ACCEPTOR", "burial": 0.87},
            {"resSeq": 163, "label": "His163 S1 Lactam Donor", "tip": (3.62, 3.46, 0.24), "role": "DUAL_HBOND", "burial": 0.91},
            {"resSeq": 144, "label": "Ser144 Oxyanion Hole", "tip": (-0.02, 5.65, -0.20), "role": "DUAL_HBOND", "burial": 0.84},
            {"resSeq": 49, "label": "Met49 S2 Hydrophobic", "tip": (0.20, 0.16, -5.28), "role": "HYDROPHOBIC", "burial": 0.88},
            {"resSeq": 165, "label": "Met165 S4 Wall", "tip": (0.05, -6.34, 0.08), "role": "HYDROPHOBIC", "burial": 0.89},
            {"resSeq": 54, "label": "Tyr54 Lid", "tip": (0.30, 0.18, 5.24), "role": "AROMATIC", "burial": 0.82},
        ],
        "clinicalMutations": [
            {"code": "E166V", "resSeq": 166, "mutantAa": "V", "note": "Primary clinical Paxlovid/nirmatrelvir resistance mutation"},
            {"code": "H41A", "resSeq": 41, "mutantAa": "A", "note": "Inactivates catalytic dyad proton shuttle"},
            {"code": "C145S", "resSeq": 145, "mutantAa": "S", "note": "Disrupts covalent thioimidate warhead adduct"},
            {"code": "S144A", "resSeq": 144, "mutantAa": "A", "note": "Destabilizes oxyanion transition-state hole"},
        ],
    },
    "glp1r-agonist": {
        "id": "glp1r-agonist",
        "name": "GLP-1R Peptide Agonist Complex",
        "pdbId": "6X18",
        "uniprotId": "P43220",
        "therapeuticArea": "Metabolic / Endocrine (Class B GPCR)",
        "defaultLigandId": "orforglipron",
        "description": "Glucagon-like peptide-1 receptor transmembrane orthosteric cavity (TM1/TM2/TM7 helices) coupled to small-molecule and incretin agonist recognition.",
        "segments": [
            {
                "name": "TM1 Orthosteric Helix",
                "ss": "HELIX",
                "sequence": "WLYTVGYYLSLTT",
                "startResSeq": 145,
                "origin": (-8.8, 9.2, -3.2),
                "axis": (0.14, -0.95, 0.28),
                "plddtBase": 94.1,
            },
            {
                "name": "ECL1 Extracellular Loop",
                "ss": "LOOP",
                "sequence": "GSRWPE",
                "startResSeq": 185,
                "plddtBase": 51.5,
                "loopApex": (0.6, -9.8, 6.4),
            },
            {
                "name": "TM2 Polar Network Helix",
                "ss": "HELIX",
                "sequence": "KLKCRNLFFLNY",
                "startResSeq": 191,
                "origin": (8.8, -8.4, 2.4),
                "axis": (-0.08, 0.94, -0.33),
                "plddtBase": 95.6,
            },
            {
                "name": "Orthosteric Hinge Loop",
                "ss": "LOOP",
                "sequence": "YQGEV",
                "startResSeq": 360,
                "plddtBase": 62.0,
                "loopApex": (2.8, 10.4, -6.2),
            },
            {
                "name": "TM7 Activation Helix",
                "ss": "HELIX",
                "sequence": "EFLLFCLN",
                "startResSeq": 365,
                "origin": (-3.6, 7.6, -7.8),
                "axis": (-0.34, -0.88, 0.33),
                "plddtBase": 93.2,
            },
        ],
        "pocketAnchors": [
            {"resSeq": 191, "label": "Lys191 Orthosteric Anchor", "tip": (3.62, 3.48, 0.22), "role": "DONOR", "burial": 0.89},
            {"resSeq": 195, "label": "Arg195 Polar Network", "tip": (-3.64, 3.30, 0.06), "role": "DONOR", "burial": 0.92},
            {"resSeq": 365, "label": "Glu365 TM7 Clamp", "tip": (-3.78, -3.54, -0.20), "role": "ACCEPTOR", "burial": 0.91},
            {"resSeq": 152, "label": "Tyr152 TM1 H-Bond", "tip": (4.06, -4.24, 0.28), "role": "DUAL_HBOND", "burial": 0.86},
            {"resSeq": 196, "label": "Asn196 Activation Switch", "tip": (-0.04, 5.65, -0.20), "role": "DUAL_HBOND", "burial": 0.87},
            {"resSeq": 145, "label": "Trp145 Aromatic Lid", "tip": (0.20, 0.18, -5.32), "role": "AROMATIC", "burial": 0.93},
            {"resSeq": 368, "label": "Leu368 Hydrophobic Floor", "tip": (0.04, -6.38, 0.06), "role": "HYDROPHOBIC", "burial": 0.90},
            {"resSeq": 199, "label": "Phe199 Aromatic Pocket", "tip": (0.28, 0.16, 5.30), "role": "AROMATIC", "burial": 0.88},
        ],
        "clinicalMutations": [
            {"code": "R195A", "resSeq": 195, "mutantAa": "A", "note": "Abolishes key GLP-1R orthosteric salt bridge"},
            {"code": "Y152F", "resSeq": 152, "mutantAa": "F", "note": "Removes TM1 phenolic H-bond donor"},
            {"code": "W145A", "resSeq": 145, "mutantAa": "A", "note": "Collapses small-molecule agonist aromatic lid"},
            {"code": "E365D", "resSeq": 365, "mutantAa": "D", "note": "Shortens TM7 polar carboxylate tether"},
        ],
    },
    "kras-g12c": {
        "id": "kras-g12c",
        "name": "KRAS G12C Oncoprotein",
        "pdbId": "6OIM",
        "uniprotId": "P01116",
        "therapeuticArea": "Oncology (Switch-II Allosteric GTPase)",
        "defaultLigandId": "sotorasib",
        "description": "Oncogenic KRAS G12C GDP-bound GTPase displaying the induced Switch-II allosteric pocket flanked by Cys12, His95, Tyr96, and Gln61.",
        "segments": [
            {
                "name": "Core Beta-1 Strand",
                "ss": "SHEET",
                "sequence": "LVVVGA",
                "startResSeq": 6,
                "origin": (-9.2, 9.2, -7.6),
                "axis": (0.88, -0.14, 0.45),
                "plddtBase": 92.4,
            },
            {
                "name": "P-Loop (G12C)",
                "ss": "LOOP",
                "sequence": "CGVGK",
                "startResSeq": 12,
                "plddtBase": 72.0,
                "loopApex": (2.6, 10.2, -2.0),
            },
            {
                "name": "Alpha-1 Helix",
                "ss": "HELIX",
                "sequence": "SALTIQLIQ",
                "startResSeq": 17,
                "origin": (8.6, 7.4, -3.4),
                "axis": (0.10, -0.95, 0.30),
                "plddtBase": 95.0,
            },
            {
                "name": "Switch-I Loop",
                "ss": "LOOP",
                "sequence": "DEYDP",
                "startResSeq": 30,
                "plddtBase": 47.5,
                "loopApex": (6.2, -8.8, 5.0),
            },
            {
                "name": "Core Beta-2 Strand",
                "ss": "SHEET",
                "sequence": "ILDTAG",
                "startResSeq": 55,
                "origin": (-2.0, -8.8, 4.4),
                "axis": (-0.88, 0.24, -0.41),
                "plddtBase": 89.4,
            },
            {
                "name": "Switch-II Loop (Q61)",
                "ss": "LOOP",
                "sequence": "QEEYS",
                "startResSeq": 61,
                "plddtBase": 53.0,
                "loopApex": (-10.8, 1.0, 3.6),
            },
            {
                "name": "Alpha-2 Switch-II Helix",
                "ss": "HELIX",
                "sequence": "AMRDQYMHYR",
                "startResSeq": 88,
                "origin": (-8.4, 3.2, -6.4),
                "axis": (0.54, -0.32, -0.78),
                "plddtBase": 93.8,
            },
        ],
        "pocketAnchors": [
            {"resSeq": 12, "label": "Cys12 Covalent Warhead", "tip": (4.04, -4.24, 0.28), "role": "DUAL_HBOND", "burial": 0.90},
            {"resSeq": 95, "label": "His95 Switch-II Groove", "tip": (-3.64, 3.32, 0.04), "role": "DUAL_HBOND", "burial": 0.88},
            {"resSeq": 96, "label": "Tyr96 H-Bond Anchor", "tip": (3.60, 3.48, 0.24), "role": "DUAL_HBOND", "burial": 0.92},
            {"resSeq": 16, "label": "Lys16 P-Loop Donor", "tip": (-0.04, 5.66, -0.22), "role": "DONOR", "burial": 0.87},
            {"resSeq": 62, "label": "Glu62 Switch-II Clamp", "tip": (-3.76, -3.54, -0.20), "role": "ACCEPTOR", "burial": 0.86},
            {"resSeq": 61, "label": "Gln61 Catalytic Pocket", "tip": (0.06, -6.36, 0.08), "role": "HYDROPHOBIC", "burial": 0.85},
            {"resSeq": 94, "label": "Met94 Cryptic Floor", "tip": (0.20, 0.22, -5.26), "role": "HYDROPHOBIC", "burial": 0.93},
            {"resSeq": 9, "label": "Val9 Beta-1 Roof", "tip": (0.28, 0.18, 5.26), "role": "HYDROPHOBIC", "burial": 0.91},
        ],
        "clinicalMutations": [
            {"code": "C12G", "resSeq": 12, "mutantAa": "G", "note": "Wild-type reversion eliminating covalent Cys12 handle"},
            {"code": "C12D", "resSeq": 12, "mutantAa": "D", "note": "Converts G12C into non-covalent G12D resistance variant"},
            {"code": "Y96D", "resSeq": 96, "mutantAa": "D", "note": "Clinical sotorasib/adagrasib Switch-II resistance mutation"},
            {"code": "Q61H", "resSeq": 61, "mutantAa": "H", "note": "Impairs intrinsic GTP hydrolysis in Switch-II"},
        ],
    },
}


# ---------------------------------------------------------------------------
# Curated Therapeutic Small-Molecule Ligands (3D heavy-atom scaffolds + ADMET)
# ---------------------------------------------------------------------------

LIGANDS_SPEC: dict[str, dict[str, Any]] = {
    "osimertinib": {
        "id": "osimertinib",
        "name": "Osimertinib (AZD9291)",
        "chemblId": "CHEMBL3353410",
        "preferredTargetId": "egfr-kinase",
        "formula": "C28H33N7O2",
        "mechanism": "3rd-gen irreversible EGFR T790M/L858R kinase inhibitor",
        "molecularWeight": 499.61,
        "logP": 3.74,
        "hBondDonors": 2,
        "hBondAcceptors": 7,
        "tpsa": 87.55,
        "rotatableBonds": 10,
        "aromaticRings": 4,
        "structuralAlerts": 0,
        "atoms": [
            {"id": "L1", "element": "C", "x": 0.00, "y": 0.00, "z": 0.00, "role": "AROMATIC"},
            {"id": "L2", "element": "C", "x": 1.22, "y": 0.68, "z": 0.12, "role": "AROMATIC"},
            {"id": "L3", "element": "N", "x": 1.25, "y": 1.96, "z": 0.22, "role": "ACCEPTOR"},
            {"id": "L4", "element": "C", "x": -0.02, "y": 2.10, "z": 0.05, "role": "AROMATIC"},
            {"id": "L5", "element": "N", "x": -1.24, "y": 1.86, "z": 0.04, "role": "DONOR"},
            {"id": "L6", "element": "C", "x": -1.22, "y": 0.56, "z": -0.08, "role": "AROMATIC"},
            {"id": "L7", "element": "O", "x": 0.00, "y": 2.85, "z": -0.18, "role": "ACCEPTOR"},
            {"id": "L8", "element": "N", "x": 1.48, "y": -0.58, "z": 0.20, "role": "HYDROPHOBIC"},
            {"id": "L9", "element": "C", "x": 2.12, "y": -1.62, "z": 0.25, "role": "AROMATIC"},
            {"id": "L10", "element": "O", "x": 1.74, "y": -2.66, "z": 0.28, "role": "ACCEPTOR"},
            {"id": "L11", "element": "C", "x": -1.30, "y": -0.82, "z": -0.15, "role": "AROMATIC"},
            {"id": "L12", "element": "N", "x": -1.46, "y": -1.96, "z": -0.20, "role": "DONOR"},
            {"id": "L13", "element": "C", "x": 0.12, "y": -1.36, "z": -0.12, "role": "HYDROPHOBIC"},
            {"id": "L14", "element": "C", "x": 0.20, "y": 0.18, "z": -1.48, "role": "HYDROPHOBIC"},
            {"id": "L15", "element": "C", "x": 0.26, "y": 0.16, "z": 1.46, "role": "HYDROPHOBIC"},
            {"id": "L16", "element": "C", "x": 0.05, "y": -2.60, "z": 0.06, "role": "HYDROPHOBIC"},
        ],
        "bonds": [
            [0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
            [3, 6, 1], [1, 7, 1], [7, 8, 1], [8, 9, 2], [5, 10, 1], [10, 11, 1],
            [0, 12, 1], [12, 15, 1], [0, 13, 1], [0, 14, 1],
        ],
    },
    "nirmatrelvir": {
        "id": "nirmatrelvir",
        "name": "Nirmatrelvir (PF-07321332)",
        "chemblId": "CHEMBL4802135",
        "preferredTargetId": "sars-mpro",
        "formula": "C23H32F3N5O4",
        "mechanism": "Peptidomimetic nitrile covalent SARS-CoV-2 Mpro inhibitor",
        "molecularWeight": 499.53,
        "logP": 1.82,
        "hBondDonors": 3,
        "hBondAcceptors": 6,
        "tpsa": 131.40,
        "rotatableBonds": 7,
        "aromaticRings": 0,
        "structuralAlerts": 0,
        "atoms": [
            {"id": "N1", "element": "C", "x": 0.00, "y": 0.00, "z": 0.00, "role": "HYDROPHOBIC"},
            {"id": "N2", "element": "C", "x": 1.25, "y": 0.65, "z": 0.15, "role": "HYDROPHOBIC"},
            {"id": "N3", "element": "O", "x": 1.28, "y": 1.94, "z": 0.24, "role": "ACCEPTOR"},
            {"id": "N4", "element": "C", "x": -0.04, "y": 2.08, "z": 0.06, "role": "HYDROPHOBIC"},
            {"id": "N5", "element": "N", "x": -1.26, "y": 1.84, "z": 0.06, "role": "DONOR"},
            {"id": "N6", "element": "C", "x": -1.20, "y": 0.50, "z": -0.04, "role": "HYDROPHOBIC"},
            {"id": "N7", "element": "N", "x": -0.02, "y": 2.85, "z": -0.20, "role": "DONOR"},
            {"id": "N8", "element": "C", "x": 1.46, "y": -0.62, "z": 0.18, "role": "HYDROPHOBIC"},
            {"id": "N9", "element": "C", "x": 2.02, "y": -1.72, "z": 0.22, "role": "HYDROPHOBIC"},
            {"id": "N10", "element": "N", "x": 1.78, "y": -2.68, "z": 0.26, "role": "ACCEPTOR"},
            {"id": "N11", "element": "C", "x": -1.28, "y": -0.86, "z": -0.14, "role": "HYDROPHOBIC"},
            {"id": "N12", "element": "N", "x": -1.44, "y": -1.98, "z": -0.20, "role": "DONOR"},
            {"id": "N13", "element": "F", "x": 0.20, "y": 0.16, "z": -1.48, "role": "HYDROPHOBIC"},
            {"id": "N14", "element": "F", "x": 0.30, "y": 0.18, "z": 1.44, "role": "HYDROPHOBIC"},
            {"id": "N15", "element": "C", "x": 0.08, "y": -1.42, "z": 0.02, "role": "HYDROPHOBIC"},
            {"id": "N16", "element": "F", "x": 0.05, "y": -2.56, "z": 0.08, "role": "HYDROPHOBIC"},
        ],
        "bonds": [
            [0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1],
            [3, 6, 1], [1, 7, 1], [7, 8, 1], [8, 9, 3], [5, 10, 1], [10, 11, 1],
            [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
        ],
    },
    "sotorasib": {
        "id": "sotorasib",
        "name": "Sotorasib (AMG-510)",
        "chemblId": "CHEMBL4594350",
        "preferredTargetId": "kras-g12c",
        "formula": "C30H30F2N6O3",
        "mechanism": "Covalent KRAS G12C Switch-II allosteric pocket inhibitor",
        "molecularWeight": 560.59,
        "logP": 4.12,
        "hBondDonors": 1,
        "hBondAcceptors": 7,
        "tpsa": 102.31,
        "rotatableBonds": 5,
        "aromaticRings": 4,
        "structuralAlerts": 0,
        "atoms": [
            {"id": "S1", "element": "C", "x": 0.00, "y": 0.00, "z": 0.00, "role": "AROMATIC"},
            {"id": "S2", "element": "C", "x": 1.24, "y": 0.70, "z": 0.14, "role": "AROMATIC"},
            {"id": "S3", "element": "O", "x": 1.26, "y": 1.98, "z": 0.24, "role": "ACCEPTOR"},
            {"id": "S4", "element": "C", "x": -0.02, "y": 2.12, "z": 0.04, "role": "AROMATIC"},
            {"id": "S5", "element": "N", "x": -1.24, "y": 1.88, "z": 0.04, "role": "ACCEPTOR"},
            {"id": "S6", "element": "C", "x": -1.22, "y": 0.56, "z": -0.08, "role": "AROMATIC"},
            {"id": "S7", "element": "O", "x": -0.04, "y": 2.86, "z": -0.22, "role": "ACCEPTOR"},
            {"id": "S8", "element": "C", "x": 1.48, "y": -0.60, "z": 0.22, "role": "AROMATIC"},
            {"id": "S9", "element": "C", "x": 2.08, "y": -1.66, "z": 0.26, "role": "HYDROPHOBIC"},
            {"id": "S10", "element": "O", "x": 1.74, "y": -2.66, "z": 0.28, "role": "ACCEPTOR"},
            {"id": "S11", "element": "C", "x": -1.26, "y": -0.84, "z": -0.14, "role": "AROMATIC"},
            {"id": "S12", "element": "N", "x": -1.46, "y": -1.96, "z": -0.20, "role": "DONOR"},
            {"id": "S13", "element": "F", "x": 0.20, "y": 0.22, "z": -1.46, "role": "HYDROPHOBIC"},
            {"id": "S14", "element": "F", "x": 0.28, "y": 0.18, "z": 1.46, "role": "HYDROPHOBIC"},
            {"id": "S15", "element": "C", "x": 0.12, "y": -1.38, "z": -0.04, "role": "AROMATIC"},
            {"id": "S16", "element": "C", "x": 0.06, "y": -2.62, "z": 0.08, "role": "HYDROPHOBIC"},
        ],
        "bonds": [
            [0, 1, 2], [1, 2, 1], [1, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
            [3, 6, 2], [1, 7, 1], [7, 8, 1], [8, 9, 2], [5, 10, 1], [10, 11, 1],
            [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
        ],
    },
    "orforglipron": {
        "id": "orforglipron",
        "name": "Orforglipron (LY3502970)",
        "chemblId": "CHEMBL4650284",
        "preferredTargetId": "glp1r-agonist",
        "formula": "C48H48F2N10O5",
        "mechanism": "Non-peptide oral bRo5 GLP-1R orthosteric small-molecule agonist",
        "molecularWeight": 882.97,
        "logP": 5.48,
        "hBondDonors": 2,
        "hBondAcceptors": 11,
        "tpsa": 149.20,
        "rotatableBonds": 11,
        "aromaticRings": 5,
        "structuralAlerts": 0,
        "atoms": [
            {"id": "O1", "element": "C", "x": 0.00, "y": 0.00, "z": 0.00, "role": "AROMATIC"},
            {"id": "O2", "element": "C", "x": 1.24, "y": 0.68, "z": 0.12, "role": "AROMATIC"},
            {"id": "O3", "element": "O", "x": 1.28, "y": 1.98, "z": 0.22, "role": "ACCEPTOR"},
            {"id": "O4", "element": "C", "x": -0.02, "y": 2.12, "z": 0.04, "role": "AROMATIC"},
            {"id": "O5", "element": "O", "x": -1.24, "y": 1.86, "z": 0.06, "role": "ACCEPTOR"},
            {"id": "O6", "element": "C", "x": -1.22, "y": 0.56, "z": -0.06, "role": "AROMATIC"},
            {"id": "O7", "element": "O", "x": -0.04, "y": 2.86, "z": -0.20, "role": "ACCEPTOR"},
            {"id": "O8", "element": "C", "x": 1.48, "y": -0.58, "z": 0.18, "role": "AROMATIC"},
            {"id": "O9", "element": "C", "x": 2.12, "y": -1.62, "z": 0.24, "role": "AROMATIC"},
            {"id": "O10", "element": "N", "x": 1.76, "y": -2.68, "z": 0.28, "role": "ACCEPTOR"},
            {"id": "O11", "element": "C", "x": -1.28, "y": -0.82, "z": -0.14, "role": "AROMATIC"},
            {"id": "O12", "element": "N", "x": -1.46, "y": -1.96, "z": -0.20, "role": "DONOR"},
            {"id": "O13", "element": "C", "x": 0.20, "y": 0.18, "z": -1.52, "role": "AROMATIC"},
            {"id": "O14", "element": "C", "x": 0.28, "y": 0.16, "z": 1.50, "role": "AROMATIC"},
            {"id": "O15", "element": "F", "x": 0.12, "y": -1.38, "z": -0.04, "role": "HYDROPHOBIC"},
            {"id": "O16", "element": "C", "x": 0.04, "y": -2.64, "z": 0.06, "role": "HYDROPHOBIC"},
        ],
        "bonds": [
            [0, 1, 2], [1, 2, 1], [1, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
            [3, 6, 2], [1, 7, 1], [7, 8, 2], [8, 9, 1], [5, 10, 1], [10, 11, 1],
            [0, 12, 1], [0, 13, 1], [0, 14, 1], [14, 15, 1],
        ],
    },
    "gefitinib": {
        "id": "gefitinib",
        "name": "Gefitinib (ZD1839)",
        "chemblId": "CHEMBL939",
        "preferredTargetId": "egfr-kinase",
        "formula": "C22H24ClFN4O3",
        "mechanism": "1st-gen reversible ATP-competitive EGFR kinase inhibitor (Ro5 clean reference)",
        "molecularWeight": 446.90,
        "logP": 4.15,
        "hBondDonors": 1,
        "hBondAcceptors": 7,
        "tpsa": 68.74,
        "rotatableBonds": 8,
        "aromaticRings": 3,
        "structuralAlerts": 0,
        "atoms": [
            {"id": "G1", "element": "C", "x": 0.00, "y": 0.00, "z": 0.00, "role": "AROMATIC"},
            {"id": "G2", "element": "C", "x": 1.20, "y": 0.66, "z": 0.10, "role": "AROMATIC"},
            {"id": "G3", "element": "N", "x": 1.24, "y": 1.96, "z": 0.20, "role": "ACCEPTOR"},
            {"id": "G4", "element": "C", "x": -0.02, "y": 2.08, "z": 0.06, "role": "AROMATIC"},
            {"id": "G5", "element": "N", "x": -1.24, "y": 1.84, "z": 0.04, "role": "DONOR"},
            {"id": "G6", "element": "C", "x": -1.20, "y": 0.54, "z": -0.08, "role": "AROMATIC"},
            {"id": "G7", "element": "O", "x": 0.00, "y": 2.86, "z": -0.18, "role": "ACCEPTOR"},
            {"id": "G8", "element": "C", "x": 1.44, "y": -0.60, "z": 0.18, "role": "AROMATIC"},
            {"id": "G9", "element": "Cl", "x": 2.02, "y": -1.68, "z": 0.24, "role": "HYDROPHOBIC"},
            {"id": "G10", "element": "C", "x": -1.28, "y": -0.84, "z": -0.14, "role": "AROMATIC"},
            {"id": "G11", "element": "F", "x": -1.52, "y": -1.94, "z": -0.22, "role": "HYDROPHOBIC"},
            {"id": "G12", "element": "C", "x": 0.18, "y": 0.20, "z": -1.46, "role": "HYDROPHOBIC"},
            {"id": "G13", "element": "C", "x": 0.26, "y": 0.16, "z": 1.44, "role": "HYDROPHOBIC"},
            {"id": "G14", "element": "C", "x": 0.08, "y": -2.52, "z": 0.06, "role": "HYDROPHOBIC"},
        ],
        "bonds": [
            [0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1],
            [3, 6, 1], [1, 7, 1], [7, 8, 1], [5, 9, 1], [9, 10, 1],
            [0, 11, 1], [0, 12, 1], [0, 13, 1],
        ],
    },
}


def list_targets() -> list[dict[str, Any]]:
    return [
        {
            "id": spec["id"],
            "name": spec["name"],
            "pdbId": spec["pdbId"],
            "uniprotId": spec["uniprotId"],
            "therapeuticArea": spec["therapeuticArea"],
            "defaultLigandId": spec["defaultLigandId"],
            "description": spec["description"],
            "residueCount": sum(len(seg["sequence"]) for seg in spec["segments"]),
            "clinicalMutations": spec["clinicalMutations"],
        }
        for spec in TARGETS_SPEC.values()
    ]


def list_ligands() -> list[dict[str, Any]]:
    return [
        {
            "id": lig["id"],
            "name": lig["name"],
            "chemblId": lig["chemblId"],
            "preferredTargetId": lig["preferredTargetId"],
            "formula": lig["formula"],
            "mechanism": lig["mechanism"],
            "molecularWeight": lig["molecularWeight"],
            "logP": lig["logP"],
            "hBondDonors": lig["hBondDonors"],
            "hBondAcceptors": lig["hBondAcceptors"],
            "tpsa": lig["tpsa"],
            "rotatableBonds": lig["rotatableBonds"],
            "aromaticRings": lig["aromaticRings"],
            "structuralAlerts": lig["structuralAlerts"],
            "heavyAtomCount": len(lig["atoms"]),
        }
        for lig in LIGANDS_SPEC.values()
    ]


def generate_protein_structure(target_id: str) -> dict[str, Any]:
    """Generate parametric 3D protein C-alpha backbone with real alpha-helix
    (phi=-57, psi=-47, 3.6 res/turn, 1.5 A rise), beta-sheet (phi=-139, psi=+135),
    and flexible loop trajectories, plus AlphaFold-style pLDDT confidence scores.
    """
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")

    spec = TARGETS_SPEC[target_id]
    segments = spec["segments"]
    anchor_by_res = {a["resSeq"]: a for a in spec["pocketAnchors"]}

    structured_coords: dict[int, list[tuple[float, float, float]]] = {}
    for seg_idx, seg in enumerate(segments):
        ss = seg["ss"]
        seq = seg["sequence"]
        n = len(seq)
        if ss == "HELIX":
            origin = tuple(seg["origin"])
            u, v, w = _local_frame(tuple(seg["axis"]))
            pts: list[tuple[float, float, float]] = []
            for k in range(n):
                angle = math.radians(k * 100.0)  # 360 / 3.6 = 100 deg per residue
                r = 2.30  # canonical alpha-helix C-alpha radius (A)
                rise = k * 1.50  # canonical 1.5 A rise per residue
                p = _v_add(
                    _v_add(origin, _v_scale(w, rise)),
                    _v_add(_v_scale(u, r * math.cos(angle)), _v_scale(v, r * math.sin(angle))),
                )
                pts.append(p)
            structured_coords[seg_idx] = pts
        elif ss == "SHEET":
            origin = tuple(seg["origin"])
            u, v, w = _local_frame(tuple(seg["axis"]))
            pts = []
            for k in range(n):
                pleat = 0.90 if (k % 2 == 0) else -0.90
                twist = 0.22 * math.sin(k * 0.65)
                p = _v_add(
                    _v_add(origin, _v_scale(w, k * 3.30)),
                    _v_add(_v_scale(v, pleat), _v_scale(u, twist)),
                )
                pts.append(p)
            structured_coords[seg_idx] = pts

    residues: list[dict[str, Any]] = []
    global_idx = 0

    for seg_idx, seg in enumerate(segments):
        ss: SecondaryStructure = seg["ss"]
        seq: str = seg["sequence"]
        n = len(seq)
        start_res_seq: int = seg["startResSeq"]
        plddt_base: float = seg["plddtBase"]

        if ss in ("HELIX", "SHEET"):
            coords = structured_coords[seg_idx]
        else:
            prev_pt = structured_coords[seg_idx - 1][-1] if (seg_idx - 1) in structured_coords else (-7.0, 7.0, 0.0)
            next_pt = structured_coords[seg_idx + 1][0] if (seg_idx + 1) in structured_coords else (7.0, -7.0, 0.0)
            apex = tuple(seg["loopApex"])
            coords = []
            for k in range(n):
                t = (k + 1) / (n + 1)
                one_m = 1.0 - t
                px = one_m * one_m * prev_pt[0] + 2.0 * one_m * t * apex[0] + t * t * next_pt[0]
                py = one_m * one_m * prev_pt[1] + 2.0 * one_m * t * apex[1] + t * t * next_pt[1]
                pz = one_m * one_m * prev_pt[2] + 2.0 * one_m * t * apex[2] + t * t * next_pt[2]
                coords.append((px, py, pz))

        for k, aa in enumerate(seq):
            res_seq = start_res_seq + k
            props = AMINO_ACIDS[aa]
            ca = coords[k]

            if ss == "HELIX":
                phi = -57.0 + 4.5 * math.sin((global_idx + 1) * 1.3)
                psi = -47.0 + 4.2 * math.cos((global_idx + 1) * 1.1)
                plddt = min(98.5, max(76.0, plddt_base - 1.4 * abs(k - (n - 1) / 2.0) / max(1.0, n / 2.0) + 1.2 * math.sin(global_idx * 0.9)))
            elif ss == "SHEET":
                phi = -139.0 + 7.0 * math.sin((global_idx + 2) * 1.15)
                psi = 135.0 + 6.5 * math.cos((global_idx + 1) * 0.95)
                plddt = min(96.0, max(72.0, plddt_base - 2.0 * abs(k - (n - 1) / 2.0) / max(1.0, n / 2.0) + 1.4 * math.cos(global_idx * 0.8)))
            else:
                mid_dist = abs(k - (n - 1) / 2.0) / max(1.0, n / 2.0)
                if k == n // 2 and seg_idx >= 3:
                    phi = 112.0 + 8.0 * math.sin(global_idx)
                    psi = -62.0 + 6.0 * math.cos(global_idx)
                    plddt = max(38.0, plddt_base - 11.0 + 2.0 * math.sin(global_idx))
                elif k % 3 == 0:
                    phi = 60.0 + 11.0 * math.sin(global_idx * 1.7)
                    psi = 40.0 + 12.0 * math.cos(global_idx * 1.3)
                    plddt = max(44.0, plddt_base - 5.0 * (1.0 - mid_dist) + 3.0 * math.sin(global_idx))
                elif k % 3 == 1:
                    phi = -72.0 + 9.0 * math.sin(global_idx * 1.4)
                    psi = 144.0 + 10.0 * math.cos(global_idx * 1.2)
                    plddt = max(48.0, plddt_base + 4.5 * mid_dist + 2.5 * math.cos(global_idx))
                else:
                    phi = -82.0 + 12.0 * math.sin(global_idx * 1.1)
                    psi = 14.0 + 14.0 * math.cos(global_idx * 1.5)
                    plddt = max(46.0, plddt_base + 2.0 * mid_dist)

            phi = _r(normalize_angle(phi), 2)
            psi = _r(normalize_angle(psi), 2)
            plddt = _r(min(99.0, max(32.0, plddt)), 2)

            rama = classify_ramachandran(phi, psi, aa)

            anchor = anchor_by_res.get(res_seq)
            if anchor is not None:
                sc_pos = tuple(anchor["tip"])
                is_pocket = True
                pocket_label = anchor["label"]
                role = anchor["role"]
                burial = anchor["burial"]
            else:
                outward = _v_unit(ca)
                sc_len = 1.45 + (props.volume / 227.8) * 1.35
                sc_pos = _v_add(ca, _v_scale(outward, sc_len))
                is_pocket = False
                pocket_label = None
                role = props.role
                burial = _r(0.75 if ss in ("HELIX", "SHEET") and props.hydropathy > 0 else 0.38, 2)

            residues.append(
                {
                    "index": global_idx,
                    "resSeq": res_seq,
                    "aa": aa,
                    "code3": props.code3,
                    "name": props.name,
                    "segmentName": seg["name"],
                    "secondaryStructure": ss,
                    "x": _r(ca[0], 3),
                    "y": _r(ca[1], 3),
                    "z": _r(ca[2], 3),
                    "sidechainX": _r(sc_pos[0], 3),
                    "sidechainY": _r(sc_pos[1], 3),
                    "sidechainZ": _r(sc_pos[2], 3),
                    "phi": phi,
                    "psi": psi,
                    "plddt": plddt,
                    "ramachandran": rama["classification"],
                    "ramachandranZone": rama["zone"],
                    "ramachandranEnergy": rama["energyKcalMol"],
                    "isPocketAnchor": is_pocket,
                    "pocketLabel": pocket_label,
                    "interactionRole": role,
                    "burial": burial,
                }
            )
            global_idx += 1

    total = len(residues)
    favored_count = sum(1 for r in residues if r["ramachandran"] == "FAVORED")
    allowed_count = sum(1 for r in residues if r["ramachandran"] == "ALLOWED")
    outlier_count = sum(1 for r in residues if r["ramachandran"] == "OUTLIER")
    mean_plddt = _r(sum(r["plddt"] for r in residues) / total, 2)

    return {
        "targetId": spec["id"],
        "name": spec["name"],
        "pdbId": spec["pdbId"],
        "uniprotId": spec["uniprotId"],
        "therapeuticArea": spec["therapeuticArea"],
        "defaultLigandId": spec["defaultLigandId"],
        "description": spec["description"],
        "pocketCenter": {"x": 0.0, "y": 0.0, "z": 0.0},
        "residueCount": total,
        "meanPlddt": mean_plddt,
        "ramachandranSummary": {
            "favoredCount": favored_count,
            "allowedCount": allowed_count,
            "outlierCount": outlier_count,
            "favoredPct": _r(100.0 * favored_count / total, 1),
            "allowedPct": _r(100.0 * allowed_count / total, 1),
            "outlierPct": _r(100.0 * outlier_count / total, 1),
        },
        "clinicalMutations": spec["clinicalMutations"],
        "residues": residues,
    }


def _are_hbond_complementary(lig_role: str, prot_role: str) -> bool:
    if lig_role not in ("DONOR", "ACCEPTOR", "DUAL_HBOND"):
        return False
    if prot_role not in ("DONOR", "ACCEPTOR", "DUAL_HBOND"):
        return False
    if lig_role == "DUAL_HBOND" or prot_role == "DUAL_HBOND":
        return True
    return lig_role != prot_role


def _ph_ionization_factor(aa: str, ph: float) -> float:
    """Henderson-Hasselbalch modulation of H-bond/electrostatic strength across pH 5..9."""
    props = AMINO_ACIDS[aa]
    if props.pka is None:
        return max(0.84, 1.0 - 0.03 * abs(ph - 7.4))
    if aa == "H":
        return max(0.72, 1.0 - 0.08 * abs(ph - 7.1))
    if aa in ("D", "E"):
        frac = 1.0 / (1.0 + 10.0 ** (props.pka - ph))
        return 0.65 + 0.35 * frac
    if aa in ("K", "R"):
        frac = 1.0 / (1.0 + 10.0 ** (ph - props.pka))
        return 0.65 + 0.35 * frac
    if aa in ("C", "Y"):
        frac = 1.0 / (1.0 + 10.0 ** (ph - props.pka))
        return 0.72 + 0.28 * frac
    return 1.0


def _transform_ligand_atoms(
    ligand: dict[str, Any],
    offset_x: float,
    offset_y: float,
    offset_z: float,
    torsion_deg: float,
) -> list[dict[str, Any]]:
    rad_y = math.radians(torsion_deg)
    rad_x = math.radians(torsion_deg * 0.25)
    cos_y, sin_y = math.cos(rad_y), math.sin(rad_y)
    cos_x, sin_x = math.cos(rad_x), math.sin(rad_x)

    out: list[dict[str, Any]] = []
    for atom in ligand["atoms"]:
        ax, ay, az = atom["x"], atom["y"], atom["z"]
        x1 = ax * cos_y + az * sin_y
        y1 = ay
        z1 = -ax * sin_y + az * cos_y
        x2 = x1
        y2 = y1 * cos_x - z1 * sin_x
        z2 = y1 * sin_x + z1 * cos_x
        out.append(
            {
                "id": atom["id"],
                "element": atom["element"],
                "role": atom["role"],
                "x": _r(x2 + offset_x, 3),
                "y": _r(y2 + offset_y, 3),
                "z": _r(z2 + offset_z, 3),
            }
        )
    return out


STEREO_HBOND_OFFSETS: dict[str, tuple[float, float, float]] = {
    "M": (0.12, 0.05, -0.04),
    "K": (-0.06, 0.14, 0.08),
    "T": (-0.16, -0.15, 0.11),
    "D": (-0.22, 0.12, -0.09),
    "E": (-0.13, -0.12, 0.08),
    "C": (-0.31, -0.11, 0.08),
    "S": (-0.48, 0.09, -0.06),
    "H": (0.06, 0.12, -0.07),
    "Y": (-0.09, -0.11, 0.09),
    "R": (0.08, -0.10, 0.07),
    "N": (-0.14, 0.10, 0.06),
    "Q": (-0.15, -0.10, 0.06),
    "W": (-0.08, 0.11, -0.05),
}

STEREO_HBOND_PARAMS: dict[str, tuple[float, float]] = {
    "M": (2.71, -2.72),
    "K": (2.85, -2.58),
    "T": (2.95, -2.36),
    "D": (2.99, -2.24),
    "E": (2.93, -2.38),
    "C": (3.11, -1.96),
    "S": (2.91, -2.28),
    "H": (2.86, -2.48),
    "Y": (2.89, -2.42),
    "R": (2.84, -2.54),
    "N": (2.92, -2.32),
    "Q": (2.93, -2.30),
    "W": (2.94, -2.26),
}


def _v_dot(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _resolve_pocket_donor_acceptor_pos(
    res: dict[str, Any],
    allostery: dict[str, Any] | None,
) -> tuple[float, float, float]:
    tip = (float(res["sidechainX"]), float(res["sidechainY"]), float(res["sidechainZ"]))
    ca = (float(res["x"]), float(res["y"]), float(res["z"]))
    stem = (tip[0] - ca[0], tip[1] - ca[1], tip[2] - ca[2])
    u_axis, v_axis, _ = _local_frame(stem)
    inward = _v_unit((-tip[0], -tip[1], -tip[2]))
    d_in, d_u, d_v = STEREO_HBOND_OFFSETS.get(res["aa"], (-0.10, 0.06, 0.04))

    px = tip[0] + inward[0] * d_in + u_axis[0] * d_u + v_axis[0] * d_v
    py = tip[1] + inward[1] * d_in + u_axis[1] * d_u + v_axis[1] * d_v
    pz = tip[2] + inward[2] * d_in + u_axis[2] * d_u + v_axis[2] * d_v

    if allostery is not None and res["resSeq"] != allostery["mutResSeq"]:
        mut_origin = allostery["mutOrigin"]
        rel = (px - mut_origin[0], py - mut_origin[1], pz - mut_origin[2])
        dist_mut = max(2.0, _v_norm(rel))
        dir_mut = _v_unit(rel)
        decay = math.exp(-dist_mut / 13.5)
        r_amp = float(allostery["radialAmp"])
        s_amp = float(allostery["shearAmp"])
        px += (dir_mut[0] * r_amp + u_axis[0] * s_amp) * decay
        py += (dir_mut[1] * r_amp + u_axis[1] * s_amp) * decay
        pz += (dir_mut[2] * r_amp + u_axis[2] * s_amp) * decay

    return (_r(px, 3), _r(py, 3), _r(pz, 3))


def _evaluate_vina_angular_hbond(
    latom: dict[str, Any],
    lig_sub_dir: tuple[float, float, float],
    res: dict[str, Any],
    da_pos: tuple[float, float, float],
    ph: float,
) -> tuple[float, float, float]:
    lpos = (float(latom["x"]), float(latom["y"]), float(latom["z"]))
    d_euclid = _v_dist(lpos, da_pos)
    u_bridge = _v_unit((da_pos[0] - lpos[0], da_pos[1] - lpos[1], da_pos[2] - lpos[2]))
    u_prot = _v_unit(
        (
            -da_pos[0] + 0.14 * (da_pos[0] - float(res["x"])),
            -da_pos[1] + 0.14 * (da_pos[1] - float(res["y"])),
            -da_pos[2] + 0.14 * (da_pos[2] - float(res["z"])),
        )
    )

    c_prot = max(0.0, min(1.0, -_v_dot(u_prot, u_bridge)))
    c_lig = max(0.0, min(1.0, _v_dot(lig_sub_dir, u_bridge)))
    angle_deg = 90.0 + 90.0 * (0.55 * c_prot + 0.45 * c_lig)
    angular_factor = (0.62 + 0.38 * c_prot * c_prot) * (0.68 + 0.32 * c_lig * c_lig)

    d0, e0_base = STEREO_HBOND_PARAMS.get(res["aa"], (2.88, -2.35))
    elem = latom["element"]
    elem_bias = -0.05 if elem == "O" else (0.08 if elem == "S" else 0.0)
    e0 = e0_base + elem_bias
    dist_factor = math.exp(-(((d_euclid - d0) / 0.58) ** 2))
    ph_factor = _ph_ionization_factor(res["aa"], ph)
    energy = e0 * dist_factor * angular_factor * ph_factor
    return (_r(d_euclid, 3), _r(energy, 3), _r(angle_deg, 1))


def delta_g_to_kd_nm(delta_g_kcal: float, temperature_k: float = T_STD_K) -> tuple[float, float]:
    """Exact thermodynamic conversion: Kd (nM) = exp(dG / (R*T)) * 1e9, pKd = -log10(Kd_M)."""
    rt = R_KCAL_MOL_K * temperature_k
    exponent = delta_g_kcal / rt
    clamped = max(-42.0, min(18.0, exponent))
    kd_m = math.exp(clamped)
    kd_nm = kd_m * 1e9
    pkd = -(delta_g_kcal / (rt * math.log(10.0)))
    return (_r(kd_nm, 4), _r(pkd, 3))


def evaluate_docking(
    target_id: str,
    ligand_id: str,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    offset_z: float = 0.0,
    torsion_deg: float = 0.0,
    temperature_k: float = T_STD_K,
    ph: float = 7.4,
    mutation_res_seq: int | None = None,
    mutant_aa: str | None = None,
) -> dict[str, Any]:
    """Vina-inspired molecular docking & thermodynamic affinity scorer with live resistance mutation coupling."""
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")
    if ligand_id not in LIGANDS_SPEC:
        raise ValueError(f"Unknown ligand_id: {ligand_id}")

    structure = generate_protein_structure(target_id)
    resistance_penalty = 0.0
    active_mutation_code: str | None = None
    allostery_ctx: dict[str, Any] | None = None
    if mutation_res_seq is not None and mutant_aa is not None:
        mut_code = mutant_aa.upper().strip()
        if mut_code in AMINO_ACIDS:
            mut_scan = scan_point_mutation(target_id, mutation_res_seq, mut_code)
            if mut_scan["wildTypeAa"] != mut_scan["mutantAa"]:
                active_mutation_code = mut_scan["mutationCode"]
                resistance_penalty = float(mut_scan["deltaDeltaGBind"])
                mut_props = AMINO_ACIDS[mut_code]
                wt_props = AMINO_ACIDS[mut_scan["wildTypeAa"]]
                vol_diff = mut_props.volume - wt_props.volume
                charge_diff = mut_props.charge - wt_props.charge
                hydro_diff = mut_props.hydropathy - wt_props.hydropathy
                for res in structure["residues"]:
                    if res["resSeq"] == mutation_res_seq:
                        mut_origin = (float(res["sidechainX"]), float(res["sidechainY"]), float(res["sidechainZ"]))
                        res["aa"] = mut_props.code1
                        res["code3"] = mut_props.code3
                        res["name"] = mut_props.name
                        res["interactionRole"] = mut_props.role
                        if res["isPocketAnchor"]:
                            res["pocketLabel"] = f"{mut_props.code3}{res['resSeq']} ({active_mutation_code})"
                            if vol_diff > 25.0:
                                inward_shift = min(1.65, 0.028 * vol_diff)
                                tip = (res["sidechainX"], res["sidechainY"], res["sidechainZ"])
                                dist_origin = max(_v_norm(tip), 1e-6)
                                scale = max(0.35, (dist_origin - inward_shift) / dist_origin)
                                res["sidechainX"] = _r(tip[0] * scale, 3)
                                res["sidechainY"] = _r(tip[1] * scale, 3)
                                res["sidechainZ"] = _r(tip[2] * scale, 3)
                        allostery_ctx = {
                            "mutResSeq": mutation_res_seq,
                            "mutOrigin": mut_origin,
                            "radialAmp": (vol_diff / 120.0) * 0.44 + charge_diff * 0.28 + (hydro_diff / 18.0) * 0.16,
                            "shearAmp": (vol_diff / 180.0) * 0.18 - charge_diff * 0.14 + (hydro_diff / 24.0) * 0.22,
                        }
                        break

    ligand = LIGANDS_SPEC[ligand_id]
    atoms = _transform_ligand_atoms(ligand, offset_x, offset_y, offset_z, torsion_deg)

    pocket_residues = [r for r in structure["residues"] if r["isPocketAnchor"]]
    all_residues = structure["residues"]

    lig_sub_dirs: dict[str, tuple[float, float, float]] = {}
    for idx, at in enumerate(atoms):
        sub_dir = _v_unit((at["x"], at["y"], at["z"]))
        for b_a, b_b, _order in ligand["bonds"]:
            if b_a == idx or b_b == idx:
                nbr = atoms[b_b if b_a == idx else b_a]
                sub_dir = _v_unit((at["x"] - nbr["x"], at["y"] - nbr["y"], at["z"] - nbr["z"]))
                break
        lig_sub_dirs[at["id"]] = sub_dir

    pocket_by_seq = {pres["resSeq"]: pres for pres in pocket_residues}
    da_pos_by_seq = {
        pres["resSeq"]: _resolve_pocket_donor_acceptor_pos(pres, allostery_ctx)
        for pres in pocket_residues
    }
    atom_by_id = {at["id"]: at for at in atoms}

    vdw_energy = 0.0
    hydrophobic_energy = 0.0
    clash_penalty = 0.0
    electrostatic_energy = 0.0
    hbonds: list[dict[str, Any]] = []
    clashes: list[dict[str, Any]] = []
    min_atom_dist = 99.0
    candidate_hbonds: list[dict[str, Any]] = []

    for latom in atoms:
        lpos = (latom["x"], latom["y"], latom["z"])
        lrole = latom["role"]

        # Backbone C-alpha steric clash check
        for res in all_residues:
            ca_pos = (res["x"], res["y"], res["z"])
            d_ca = _v_dist(lpos, ca_pos)
            if d_ca < min_atom_dist:
                min_atom_dist = d_ca
            if d_ca < CLASH_DIST_THRESHOLD:
                overlap = CLASH_DIST_THRESHOLD - d_ca
                pen = 5.2 * (overlap ** 2) + (9.0 * ((SEVERE_CLASH_THRESHOLD - d_ca) ** 2) if d_ca < SEVERE_CLASH_THRESHOLD else 0.0)
                clash_penalty += pen
                clashes.append(
                    {
                        "ligandAtomId": latom["id"],
                        "residueSeq": res["resSeq"],
                        "residueLabel": f"{res['code3']}{res['resSeq']} (CA)",
                        "distance": _r(d_ca, 3),
                        "penaltyKcalMol": _r(pen, 3),
                        "ligandPos": {"x": latom["x"], "y": latom["y"], "z": latom["z"]},
                        "proteinPos": {"x": res["x"], "y": res["y"], "z": res["z"]},
                    }
                )

        # Pocket anchor non-bonded energy evaluation
        for res in pocket_residues:
            spos = (res["sidechainX"], res["sidechainY"], res["sidechainZ"])
            d = _v_dist(lpos, spos)
            if d < min_atom_dist:
                min_atom_dist = d

            # 1. Steric clash repulsive wall
            if d < CLASH_DIST_THRESHOLD:
                overlap = CLASH_DIST_THRESHOLD - d
                pen = 5.8 * (overlap ** 2) + (11.0 * ((SEVERE_CLASH_THRESHOLD - d) ** 2) if d < SEVERE_CLASH_THRESHOLD else 0.0)
                clash_penalty += pen
                clashes.append(
                    {
                        "ligandAtomId": latom["id"],
                        "residueSeq": res["resSeq"],
                        "residueLabel": res["pocketLabel"] or f"{res['code3']}{res['resSeq']}",
                        "distance": _r(d, 3),
                        "penaltyKcalMol": _r(pen, 3),
                        "ligandPos": {"x": latom["x"], "y": latom["y"], "z": latom["z"]},
                        "proteinPos": {"x": res["sidechainX"], "y": res["sidechainY"], "z": res["sidechainZ"]},
                    }
                )

            # 2. Lennard-Jones attractive van der Waals contact well
            if 2.25 <= d <= 6.20:
                vdw_energy += -0.075 * math.exp(-(((d - 3.65) / 0.90) ** 2))
                vdw_energy += -0.018 * math.exp(-(((d - 4.80) / 1.15) ** 2))

            # 3. Hydrophobic pocket burial
            props = AMINO_ACIDS[res["aa"]]
            if lrole in ("HYDROPHOBIC", "AROMATIC") and res["interactionRole"] in ("HYDROPHOBIC", "AROMATIC"):
                if 2.80 <= d <= 5.10:
                    hydro_wt = max(0.35, (props.hydropathy + 2.0) / 6.5)
                    tent = max(0.0, 1.0 - abs(d - 3.85) / 1.25)
                    hydrophobic_energy += -0.26 * hydro_wt * tent

            # 4. Directional Hydrogen-Bond candidate (-2.2 kcal/mol optimal at 2.80 A)
            if HBOND_MIN_DIST <= d <= HBOND_MAX_DIST and _are_hbond_complementary(lrole, res["interactionRole"]):
                dist_factor = math.exp(-(((d - HBOND_OPT_DIST) / 0.48) ** 2))
                ph_factor = _ph_ionization_factor(res["aa"], ph)
                hb_e = HBOND_OPT_ENERGY * dist_factor * ph_factor
                if hb_e <= -0.35:
                    candidate_hbonds.append(
                        {
                            "ligandAtomId": latom["id"],
                            "residueSeq": res["resSeq"],
                            "residueLabel": res["pocketLabel"] or f"{res['code3']}{res['resSeq']}",
                            "distance": _r(d, 3),
                            "energyKcalMol": _r(hb_e, 3),
                            "startPos": {"x": latom["x"], "y": latom["y"], "z": latom["z"]},
                            "endPos": {"x": res["sidechainX"], "y": res["sidechainY"], "z": res["sidechainZ"]},
                        }
                    )

            # 5. Electrostatic pH-sensitive polar complementarity
            if 2.50 <= d <= 5.00 and props.charge != 0.0 and lrole in ("DONOR", "ACCEPTOR"):
                ph_f = _ph_ionization_factor(res["aa"], ph)
                if (props.charge > 0 and lrole == "ACCEPTOR") or (props.charge < 0 and lrole == "DONOR"):
                    electrostatic_energy += -0.20 * ph_f * math.exp(-(((d - 3.20) / 1.0) ** 2))

    # Greedy assignment: strongest non-overlapping H-bonds (1 per ligand polar atom & 1 per pocket anchor)
    candidate_hbonds.sort(key=lambda h: h["energyKcalMol"])
    used_lig: set[str] = set()
    used_res: set[int] = set()
    hbond_energy = 0.0
    for hb in candidate_hbonds:
        if hb["ligandAtomId"] in used_lig or hb["residueSeq"] in used_res:
            continue
        used_lig.add(hb["ligandAtomId"])
        used_res.add(hb["residueSeq"])
        hbond_energy += hb["energyKcalMol"]

        latom_ref = atom_by_id.get(hb["ligandAtomId"])
        pres_ref = pocket_by_seq.get(hb["residueSeq"])
        da_pos = da_pos_by_seq.get(hb["residueSeq"])
        if latom_ref is not None and pres_ref is not None and da_pos is not None:
            sub_dir = lig_sub_dirs.get(latom_ref["id"], (0.0, 0.0, 1.0))
            d_vina, e_vina, ang_deg = _evaluate_vina_angular_hbond(latom_ref, sub_dir, pres_ref, da_pos, ph)
            hbonds.append(
                {
                    "ligandAtomId": hb["ligandAtomId"],
                    "residueSeq": hb["residueSeq"],
                    "residueLabel": hb["residueLabel"],
                    "distance": d_vina,
                    "energyKcalMol": e_vina,
                    "donorAcceptorAngleDeg": ang_deg,
                    "startPos": hb["startPos"],
                    "endPos": {"x": da_pos[0], "y": da_pos[1], "z": da_pos[2]},
                }
            )
        else:
            hbonds.append(hb)
    hbonds.sort(key=lambda h: h["energyKcalMol"])

    # Torsional entropy loss upon binding
    torsional_penalty = 0.22 * ligand["rotatableBonds"] * (temperature_k / T_STD_K)

    # Conformational scaffold mismatch penalty when cross-docking non-native ligand
    chemotype_penalty = 0.0 if ligand["preferredTargetId"] == target_id else 1.25

    delta_g = (
        vdw_energy
        + hbond_energy
        + hydrophobic_energy
        + electrostatic_energy
        + clash_penalty
        + torsional_penalty
        + chemotype_penalty
        + resistance_penalty
    )
    delta_g = _r(delta_g, 3)

    kd_nm, pkd = delta_g_to_kd_nm(delta_g, temperature_k)
    le = _r(-delta_g / len(atoms), 3)

    if len(clashes) > 0 or delta_g >= 0.0:
        binding_state = "STERIC_CLASH"
    elif kd_nm <= 100.0:
        binding_state = "NANOMOLAR_LOCK"
    elif kd_nm <= 1000.0:
        binding_state = "SUBMICROMOLAR"
    else:
        binding_state = "WEAK_BINDER"

    return {
        "targetId": target_id,
        "ligandId": ligand_id,
        "ligandName": ligand["name"],
        "activeMutationCode": active_mutation_code,
        "pose": {
            "offsetX": _r(offset_x, 3),
            "offsetY": _r(offset_y, 3),
            "offsetZ": _r(offset_z, 3),
            "torsionDeg": _r(torsion_deg, 2),
            "temperatureK": _r(temperature_k, 2),
            "ph": _r(ph, 2),
        },
        "deltaGKcalMol": delta_g,
        "kdNm": kd_nm,
        "pKd": pkd,
        "ligandEfficiency": le,
        "bindingState": binding_state,
        "minAtomDistance": _r(min_atom_dist, 3),
        "energyBreakdown": {
            "vdwKcalMol": _r(vdw_energy, 3),
            "hbondKcalMol": _r(hbond_energy, 3),
            "hydrophobicKcalMol": _r(hydrophobic_energy, 3),
            "electrostaticKcalMol": _r(electrostatic_energy, 3),
            "clashPenaltyKcalMol": _r(clash_penalty, 3),
            "torsionalPenaltyKcalMol": _r(torsional_penalty, 3),
            "chemotypePenaltyKcalMol": _r(chemotype_penalty, 3),
            "resistancePenaltyKcalMol": _r(resistance_penalty, 3),
        },
        "hbondCount": len(hbonds),
        "clashCount": len(clashes),
        "hbonds": hbonds,
        "clashes": clashes[:24],
        "ligandAtoms": atoms,
        "ligandBonds": ligand["bonds"],
    }


def scan_point_mutation(target_id: str, res_seq: int, mutant_aa: str) -> dict[str, Any]:
    """Evaluate single-point mutation folding stability ddG_fold and binding resistance ddG_bind."""
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")
    mut_code = mutant_aa.upper().strip()
    if mut_code not in AMINO_ACIDS:
        raise ValueError(f"Unknown amino acid: {mutant_aa}")

    structure = generate_protein_structure(target_id)
    target_res = next((r for r in structure["residues"] if r["resSeq"] == res_seq), None)
    if target_res is None:
        raise ValueError(f"Residue {res_seq} not found in target {target_id}")

    wt = AMINO_ACIDS[target_res["aa"]]
    mut = AMINO_ACIDS[mut_code]
    burial = float(target_res["burial"])
    ss = target_res["secondaryStructure"]

    if wt.code1 == mut.code1:
        return {
            "targetId": target_id,
            "mutationCode": f"{wt.code1}{res_seq}{mut.code1}",
            "resSeq": res_seq,
            "wildTypeAa": wt.code1,
            "wildTypeName": wt.name,
            "mutantAa": mut.code1,
            "mutantName": mut.name,
            "secondaryStructure": ss,
            "isPocketAnchor": target_res["isPocketAnchor"],
            "deltaDeltaGFold": 0.0,
            "deltaDeltaGBind": 0.0,
            "foldChangeKd": 1.0,
            "classification": "NEUTRAL",
            "components": {
                "hydrophobicCore": 0.0,
                "stericVolume": 0.0,
                "secondaryPropensity": 0.0,
                "electrostaticStrain": 0.0,
            },
        }

    hydro_term = 0.36 * burial * (wt.hydropathy - mut.hydropathy)
    vol_diff = mut.volume - wt.volume
    if vol_diff > 0:
        volume_term = burial * 0.022 * vol_diff
    else:
        volume_term = burial * 0.014 * abs(vol_diff)

    if ss == "HELIX":
        ss_term = mut.helix_propensity - wt.helix_propensity
    elif ss == "SHEET":
        ss_term = mut.beta_propensity - wt.beta_propensity
    else:
        ss_term = 0.25 * (mut.helix_propensity - wt.helix_propensity)

    charge_term = 0.92 * abs(mut.charge - wt.charge) * burial
    ddg_fold = _r(hydro_term + volume_term + ss_term + charge_term, 3)

    ddg_bind = 0.0
    if target_res["isPocketAnchor"]:
        if wt.hbond_capable and not mut.hbond_capable:
            ddg_bind += 1.85
        if vol_diff > 25.0:
            ddg_bind += 0.032 * vol_diff
        if abs(mut.charge - wt.charge) >= 0.9:
            ddg_bind += 1.25
        if wt.code1 == "C" and mut.code1 != "C":
            ddg_bind += 1.40
        ddg_bind = _r(ddg_bind, 3)

    rt = R_KCAL_MOL_K * T_STD_K
    fold_change_kd = _r(math.exp(min(12.0, ddg_bind / rt)), 2)

    if ddg_fold < -0.5:
        classification = "STABILIZING"
    elif ddg_fold <= 0.5:
        classification = "NEUTRAL"
    elif ddg_fold <= 2.0:
        classification = "MODERATELY_DESTABILIZING"
    else:
        classification = "HIGHLY_DESTABILIZING"

    return {
        "targetId": target_id,
        "mutationCode": f"{wt.code1}{res_seq}{mut.code1}",
        "resSeq": res_seq,
        "wildTypeAa": wt.code1,
        "wildTypeName": wt.name,
        "mutantAa": mut.code1,
        "mutantName": mut.name,
        "secondaryStructure": ss,
        "isPocketAnchor": target_res["isPocketAnchor"],
        "deltaDeltaGFold": ddg_fold,
        "deltaDeltaGBind": ddg_bind,
        "foldChangeKd": fold_change_kd,
        "classification": classification,
        "components": {
            "hydrophobicCore": _r(hydro_term, 3),
            "stericVolume": _r(volume_term, 3),
            "secondaryPropensity": _r(ss_term, 3),
            "electrostaticStrain": _r(charge_term, 3),
        },
    }


def _ads_desirability(x: float, opt: float, sigma_lo: float, sigma_hi: float) -> float:
    sigma = sigma_lo if x < opt else sigma_hi
    val = math.exp(-0.5 * (((x - opt) / sigma) ** 2))
    return max(0.01, min(1.0, val))


def evaluate_admet_lipinski(
    molecular_weight: float,
    log_p: float,
    hbond_donors: int,
    hbond_acceptors: int,
    tpsa: float,
    rotatable_bonds: int = 5,
    aromatic_rings: int = 2,
    structural_alerts: int = 0,
    compound_name: str = "Custom Compound",
) -> dict[str, Any]:
    """Lipinski Rule-of-5, Veber Oral Bioavailability, Bickerton QED, and BBB ADMET scorer."""
    rules = [
        {
            "id": "MW",
            "label": "Molecular Weight <= 500 Da",
            "value": _r(molecular_weight, 2),
            "threshold": 500.0,
            "unit": "Da",
            "passed": molecular_weight <= 500.0,
            "group": "LIPINSKI",
        },
        {
            "id": "LOGP",
            "label": "Wildman-Crippen LogP <= 5.0",
            "value": _r(log_p, 2),
            "threshold": 5.0,
            "unit": "logP",
            "passed": log_p <= 5.0,
            "group": "LIPINSKI",
        },
        {
            "id": "HBD",
            "label": "H-Bond Donors <= 5",
            "value": float(hbond_donors),
            "threshold": 5.0,
            "unit": "count",
            "passed": hbond_donors <= 5,
            "group": "LIPINSKI",
        },
        {
            "id": "HBA",
            "label": "H-Bond Acceptors <= 10",
            "value": float(hbond_acceptors),
            "threshold": 10.0,
            "unit": "count",
            "passed": hbond_acceptors <= 10,
            "group": "LIPINSKI",
        },
        {
            "id": "TPSA",
            "label": "Topological Polar Surface Area <= 140 A^2",
            "value": _r(tpsa, 2),
            "threshold": 140.0,
            "unit": "A^2",
            "passed": tpsa <= 140.0,
            "group": "VEBER",
        },
    ]

    lipinski_violations = sum(1 for r in rules if r["group"] == "LIPINSKI" and not r["passed"])
    lipinski_pass = lipinski_violations <= 1
    veber_pass = (tpsa <= 140.0) and (rotatable_bonds <= 10)

    d_mw = _ads_desirability(molecular_weight, 340.0, 140.0, 155.0)
    d_logp = _ads_desirability(log_p, 2.6, 2.2, 1.9)
    d_hba = _ads_desirability(float(hbond_acceptors), 4.0, 3.2, 4.2)
    d_hbd = _ads_desirability(float(hbond_donors), 1.0, 1.5, 2.2)
    d_tpsa = _ads_desirability(tpsa, 65.0, 48.0, 58.0)
    d_rotb = _ads_desirability(float(rotatable_bonds), 4.0, 3.5, 4.5)
    d_arom = _ads_desirability(float(aromatic_rings), 2.0, 1.8, 1.9)
    d_alerts = max(0.05, math.exp(-0.75 * max(0, structural_alerts)))

    weights = [0.66, 0.46, 0.05, 0.61, 0.06, 0.65, 0.48, 0.95]
    desirabilities = [d_mw, d_logp, d_hba, d_hbd, d_tpsa, d_rotb, d_arom, d_alerts]
    weighted_log_sum = sum(w * math.log(d) for w, d in zip(weights, desirabilities))
    qed = _r(math.exp(weighted_log_sum / sum(weights)), 3)

    log_bb = _r(0.152 * log_p - 0.0148 * tpsa + 0.139, 3)
    if tpsa <= 90.0 and molecular_weight <= 460.0 and 0.5 <= log_p <= 5.0 and hbond_donors <= 3:
        bbb_class = "CNS_PENETRANT"
    elif log_bb >= -0.60 and tpsa <= 115.0:
        bbb_class = "MODERATE_BBB"
    else:
        bbb_class = "PERIPHERAL_RESTRICTED"

    if tpsa <= 131.6 and log_p <= 5.88 and lipinski_violations <= 1:
        gi_absorption = "HIGH_GI_ABSORPTION"
    elif lipinski_violations <= 2:
        gi_absorption = "MODERATE_GI_ABSORPTION"
    else:
        gi_absorption = "LOW_GI_ABSORPTION"

    bioavailability_score = 0.55 if lipinski_pass else 0.17

    return {
        "compoundName": compound_name,
        "lipinskiViolations": lipinski_violations,
        "lipinskiPass": lipinski_pass,
        "zeroViolations": lipinski_violations == 0,
        "veberPass": veber_pass,
        "qedScore": qed,
        "logBB": log_bb,
        "bbbPermeability": bbb_class,
        "giAbsorption": gi_absorption,
        "bioavailabilityScore": bioavailability_score,
        "descriptors": {
            "molecularWeight": _r(molecular_weight, 2),
            "logP": _r(log_p, 2),
            "hBondDonors": hbond_donors,
            "hBondAcceptors": hbond_acceptors,
            "tpsa": _r(tpsa, 2),
            "rotatableBonds": rotatable_bonds,
            "aromaticRings": aromatic_rings,
            "structuralAlerts": structural_alerts,
        },
        "rules": rules,
    }


def export_pdb(
    target_id: str,
    ligand_id: str,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    offset_z: float = 0.0,
    torsion_deg: float = 0.0,
    temperature_k: float = T_STD_K,
    ph: float = 7.4,
) -> str:
    """Export RCSB PDB-compliant ATOM & HETATM coordinates with AlphaFold pLDDT in B-factor column."""
    structure = generate_protein_structure(target_id)
    docking = evaluate_docking(
        target_id=target_id,
        ligand_id=ligand_id,
        offset_x=offset_x,
        offset_y=offset_y,
        offset_z=offset_z,
        torsion_deg=torsion_deg,
        temperature_k=temperature_k,
        ph=ph,
    )

    lines: list[str] = [
        f"HEADER    STRUCTURAL BIOLOGY                      04-DEC-26   {structure['pdbId']:<4}",
        f"TITLE     HELIX PROTEIN FORGE: {structure['name'].upper()[:50]}",
        f"REMARK 250 MEAN PLDDT CONFIDENCE (B-FACTOR COL 61-66): {structure['meanPlddt']:.2f}",
        f"REMARK 300 DOCKED LIGAND: {docking['ligandName']} | DG={docking['deltaGKcalMol']:.3f} KCAL/MOL | KD={docking['kdNm']:.3f} NM",
    ]

    serial = 1
    for res in structure["residues"]:
        lines.append(
            f"ATOM  {serial:5d}  CA  {res['code3']:3s} A{res['resSeq']:4d}    "
            f"{res['x']:8.3f}{res['y']:8.3f}{res['z']:8.3f}  1.00{res['plddt']:6.2f}           C  "
        )
        serial += 1
        if res["aa"] != "G":
            lines.append(
                f"ATOM  {serial:5d}  CB  {res['code3']:3s} A{res['resSeq']:4d}    "
                f"{res['sidechainX']:8.3f}{res['sidechainY']:8.3f}{res['sidechainZ']:8.3f}  1.00{res['plddt']:6.2f}           C  "
            )
            serial += 1

    last_res = structure["residues"][-1]
    lines.append(f"TER   {serial:5d}      {last_res['code3']:3s} A{last_res['resSeq']:4d}")
    serial += 1

    lig_start_serial = serial
    for idx, atom in enumerate(docking["ligandAtoms"]):
        el = atom["element"].upper()
        atom_name = f"{el}{idx + 1}"[:4]
        lines.append(
            f"HETATM{serial:5d} {atom_name:<4s} LIG B 901    "
            f"{atom['x']:8.3f}{atom['y']:8.3f}{atom['z']:8.3f}  1.00 95.00          {el:>2s}  "
        )
        serial += 1

    for i, j, _order in docking["ligandBonds"]:
        lines.append(f"CONECT{lig_start_serial + i:5d}{lig_start_serial + j:5d}")

    lines.append("END")
    return "\n".join(lines) + "\n"


def scan_deep_mutational(target_id: str, res_seq: int) -> list[dict[str, Any]]:
    """Run deep mutational scanning across all 20 canonical amino acids at a residue position."""
    return [scan_point_mutation(target_id, res_seq, aa) for aa in AMINO_ACIDS]


def export_mmcif(
    target_id: str,
    ligand_id: str,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    offset_z: float = 0.0,
    torsion_deg: float = 0.0,
    temperature_k: float = T_STD_K,
    ph: float = 7.4,
) -> str:
    """Export PDBx/mmCIF coordinate block with pLDDT mapped to B_iso_or_equiv."""
    structure = generate_protein_structure(target_id)
    docking = evaluate_docking(
        target_id=target_id,
        ligand_id=ligand_id,
        offset_x=offset_x,
        offset_y=offset_y,
        offset_z=offset_z,
        torsion_deg=torsion_deg,
        temperature_k=temperature_k,
        ph=ph,
    )
    lines: list[str] = [
        f"data_{structure['pdbId']}_HELIX_FORGE",
        "#",
        f"_entry.id {structure['pdbId']}",
        f"_struct.title '{structure['name']} docked with {docking['ligandName']}'",
        f"_helix_forge.mean_plddt {structure['meanPlddt']:.2f}",
        f"_helix_forge.delta_g_kcal_mol {docking['deltaGKcalMol']:.3f}",
        f"_helix_forge.kd_nm {docking['kdNm']:.4f}",
        "#",
        "loop_",
        "_atom_site.group_PDB",
        "_atom_site.id",
        "_atom_site.type_symbol",
        "_atom_site.label_atom_id",
        "_atom_site.label_comp_id",
        "_atom_site.label_asym_id",
        "_atom_site.label_seq_id",
        "_atom_site.Cartn_x",
        "_atom_site.Cartn_y",
        "_atom_site.Cartn_z",
        "_atom_site.occupancy",
        "_atom_site.B_iso_or_equiv",
    ]
    serial = 1
    for res in structure["residues"]:
        lines.append(
            f"ATOM {serial} C CA {res['code3']} A {res['resSeq']} "
            f"{res['x']:.3f} {res['y']:.3f} {res['z']:.3f} 1.00 {res['plddt']:.2f}"
        )
        serial += 1
    for idx, atom in enumerate(docking["ligandAtoms"]):
        el = atom["element"].upper()
        lines.append(
            f"HETATM {serial} {el} {el}{idx + 1} LIG B 901 "
            f"{atom['x']:.3f} {atom['y']:.3f} {atom['z']:.3f} 1.00 95.00"
        )
        serial += 1
    lines.append("#")
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------------------
# 6. v2.0 Molecular Dynamics (100 ns RMSD & MM-GBSA) & 1-Compartment PK/PD
# ---------------------------------------------------------------------------


def _deterministic_phase_seed(target_id: str, ligand_id: str) -> float:
    key = f"{target_id}:{ligand_id}"
    return (sum(ord(ch) for ch in key) % 97) * 0.137


def simulate_md_trajectory(
    target_id: str = "egfr-kinase",
    ligand_id: str = "osimertinib",
    temperature_k: float = MD_PHYSIO_TEMP_K,
    duration_ns: float = 100.0,
    steps: int = 51,
    solvent_ionic_strength_m: float = 0.15,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    offset_z: float = 0.0,
    torsion_deg: float = 0.0,
    ph: float = 7.4,
) -> dict[str, Any]:
    """Deterministic 100 ns Molecular Dynamics backbone & ligand RMSD (A) and
    MM-GBSA binding free energy trajectory simulator.

    Models physiological (300 K) equilibrium vs thermal denaturation stress (340 K),
    cooperative Arrhenius unbinding transitions, steric-clash pocket ejection, and
    flags ligand dissociation whenever ligand RMSD exceeds 3.50 A.
    """
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")
    if ligand_id not in LIGANDS_SPEC:
        raise ValueError(f"Unknown ligand_id: {ligand_id}")
    if steps < 5:
        raise ValueError("steps must be >= 5")
    if duration_ns <= 0.0:
        raise ValueError("duration_ns must be > 0")

    structure = generate_protein_structure(target_id)
    ligand = LIGANDS_SPEC[ligand_id]
    docking = evaluate_docking(
        target_id=target_id,
        ligand_id=ligand_id,
        offset_x=offset_x,
        offset_y=offset_y,
        offset_z=offset_z,
        torsion_deg=torsion_deg,
        temperature_k=temperature_k,
        ph=ph,
    )

    base_dg = float(docking["deltaGKcalMol"])
    mean_plddt = float(structure["meanPlddt"])
    hbond_count = int(docking["hbondCount"])
    clash_count = int(docking["clashCount"])

    kt_factor = temperature_k / MD_PHYSIO_TEMP_K
    rigidity = max(0.25, (100.0 - mean_plddt) / 20.0)
    lock_strength = max(0.0, -base_dg)
    phase_seed = _deterministic_phase_seed(target_id, ligand_id)

    # Effective thermal melting midpoint modulated by binding free energy lock
    tm_eff = 320.0 + 0.65 * min(14.0, lock_strength)
    denat_frac = 1.0 / (1.0 + math.exp(-(temperature_k - tm_eff) / 4.2))
    t_mid = max(18.0, 52.0 - 0.85 * max(0.0, temperature_k - 320.0))
    sig_zero = 1.0 / (1.0 + math.exp(t_mid / 8.5))

    unfold_rate = ((temperature_k - 315.0) / 25.0) ** 1.65 if temperature_k > 315.0 else 0.0
    lig_eq_base = 0.82 + max(0.0, (12.5 - lock_strength) * 0.22) + 0.055 * float(ligand["rotatableBonds"])
    weak_drift_rate = max(0.0, 8.5 - lock_strength) * 0.42
    temp_excess = max(0.0, (temperature_k - MD_PHYSIO_TEMP_K) / 40.0)
    ionic_shift = 0.14 * abs(solvent_ionic_strength_m - 0.15)

    frames: list[dict[str, Any]] = []
    unbinding_time_ns: float | None = None

    for idx in range(steps):
        t_ns = (duration_ns * idx) / (steps - 1)
        if idx == 0:
            bb_rmsd = 0.0
            lig_rmsd = 0.0
            contact_retention = 1.0 if clash_count == 0 else 0.25
            mmgbsa = base_dg
        else:
            eq_bb = 1.0 - math.exp(-t_ns / 14.0)
            bb_base = (1.10 + 0.34 * rigidity) * eq_bb
            bb_drift = 1.85 * unfold_rate * ((t_ns / 100.0) ** 1.35)
            fluct_bb = (
                (0.085 * kt_factor)
                * (0.65 * math.sin(0.37 * t_ns + phase_seed) + 0.35 * math.cos(0.91 * t_ns + 1.4 * phase_seed))
                * (1.0 - math.exp(-t_ns / 4.0))
            )
            bb_rmsd = max(0.05, bb_base + bb_drift + fluct_bb)

            eq_lig = 1.0 - math.exp(-t_ns / 10.0)
            clash_eject = (
                (2.85 + 0.45 * min(clash_count, 8)) * (1.0 - math.exp(-t_ns / 12.0))
                if clash_count > 0
                else 0.0
            )
            weak_drift = weak_drift_rate * (t_ns / 100.0)
            sig_t = 1.0 / (1.0 + math.exp(-(t_ns - t_mid) / 8.5))
            unbind_progress = max(0.0, (sig_t - sig_zero) / max(1e-6, 1.0 - sig_zero))
            thermal_unbind = (
                5.40 * denat_frac * unbind_progress
                + 0.85 * temp_excess * (1.0 - math.exp(-t_ns / 18.0))
            )
            ionic_term = ionic_shift * (1.0 - math.exp(-t_ns / 20.0))
            fluct_lig = (
                (0.105 * kt_factor * (1.0 + 1.35 * denat_frac))
                * (0.60 * math.sin(0.51 * t_ns + 0.7 * phase_seed) + 0.40 * math.cos(1.13 * t_ns + 2.1 * phase_seed))
                * (1.0 - math.exp(-t_ns / 3.0))
            )
            lig_rmsd = max(
                0.05,
                lig_eq_base * eq_lig + clash_eject + weak_drift + thermal_unbind + ionic_term + fluct_lig,
            )

            contact_retention = math.exp(-max(0.0, lig_rmsd - 1.65) / 2.20)
            if base_dg < 0.0:
                mmgbsa = (
                    base_dg * contact_retention
                    + 0.32 * max(0.0, lig_rmsd - 2.0)
                    + 0.26 * math.sin(0.43 * t_ns + phase_seed) * kt_factor
                )
            else:
                mmgbsa = base_dg * math.exp(-t_ns / 22.0) + 0.40 * math.sin(0.43 * t_ns + phase_seed)

        occ_pct = max(0.0, min(100.0, (hbond_count / 5.0) * 100.0 * contact_retention * (1.0 - 0.12 * denat_frac)))
        bb_r = _r(bb_rmsd, 3)
        lig_r = _r(lig_rmsd, 3)
        mmgbsa_r = _r(mmgbsa, 3)
        occ_r = _r(occ_pct, 1)

        if lig_r > MD_UNBINDING_RMSD_A and unbinding_time_ns is None:
            unbinding_time_ns = _r(t_ns, 2)

        frames.append(
            {
                "timeNs": _r(t_ns, 2),
                "backboneRmsdA": bb_r,
                "ligandRmsdA": lig_r,
                "mmgbsaKcalMol": mmgbsa_r,
                "hbondOccupancyPct": occ_r,
            }
        )

    post_eq = frames[1:] if len(frames) > 1 else frames
    mean_bb = _r(sum(f["backboneRmsdA"] for f in post_eq) / len(post_eq), 3)
    max_bb = _r(max(f["backboneRmsdA"] for f in frames), 3)
    mean_lig = _r(sum(f["ligandRmsdA"] for f in post_eq) / len(post_eq), 3)
    max_lig = _r(max(f["ligandRmsdA"] for f in frames), 3)
    final_lig = frames[-1]["ligandRmsdA"]
    mean_mmgbsa = _r(sum(f["mmgbsaKcalMol"] for f in post_eq) / len(post_eq), 3)
    final_mmgbsa = frames[-1]["mmgbsaKcalMol"]
    mean_hbond_occ = _r(sum(f["hbondOccupancyPct"] for f in post_eq) / len(post_eq), 1)

    ligand_unbound = max_lig > MD_UNBINDING_RMSD_A
    if ligand_unbound:
        stability_class = "LIGAND_UNBOUND"
    elif max_lig > 2.40:
        stability_class = "METASTABLE_DRIFT"
    else:
        stability_class = "THERMALLY_STABLE"

    residence_score = _r(
        max(0.0, min(100.0, 100.0 * math.exp(-max(0.0, max_lig - 1.35) / 2.60) * (0.55 + 0.45 * mean_hbond_occ / 100.0))),
        1,
    )

    return {
        "targetId": target_id,
        "ligandId": ligand_id,
        "ligandName": ligand["name"],
        "temperatureK": _r(temperature_k, 2),
        "durationNs": _r(duration_ns, 2),
        "solventIonicStrengthM": _r(solvent_ionic_strength_m, 3),
        "meltingMidpointK": _r(tm_eff, 2),
        "unbindingThresholdA": MD_UNBINDING_RMSD_A,
        "initialDeltaGKcalMol": _r(base_dg, 3),
        "meanBackboneRmsdA": mean_bb,
        "maxBackboneRmsdA": max_bb,
        "meanLigandRmsdA": mean_lig,
        "maxLigandRmsdA": max_lig,
        "finalLigandRmsdA": final_lig,
        "meanMmgbsaKcalMol": mean_mmgbsa,
        "finalMmgbsaKcalMol": final_mmgbsa,
        "meanHbondOccupancyPct": mean_hbond_occ,
        "ligandUnbound": ligand_unbound,
        "unbindingTimeNs": unbinding_time_ns,
        "residenceStabilityScore": residence_score,
        "stabilityClass": stability_class,
        "frames": frames,
    }


def _single_oral_dose_concentration_nm(
    tau_h: float,
    dose_nmol: float,
    bioavailability_f: float,
    vd_liters: float,
    ka_per_h: float,
    ke_per_h: float,
) -> float:
    """1-Compartment oral Bateman equation for plasma concentration (nM) at elapsed time tau_h."""
    if tau_h <= 0.0:
        return 0.0
    scale = (bioavailability_f * dose_nmol) / vd_liters
    if abs(ka_per_h - ke_per_h) < 1e-4:
        return max(0.0, scale * ke_per_h * tau_h * math.exp(-ke_per_h * tau_h))
    return max(0.0, scale * (ka_per_h / (ka_per_h - ke_per_h)) * (math.exp(-ke_per_h * tau_h) - math.exp(-ka_per_h * tau_h)))


def simulate_pkpd_dosing(
    target_id: str = "egfr-kinase",
    ligand_id: str = "osimertinib",
    dose_mg: float = 80.0,
    bioavailability_f: float = 0.70,
    half_life_h: float = 16.0,
    vd_liters: float = 250.0,
    dosing_interval_h: float = 24.0,
    ka_per_h: float = 1.20,
    duration_h: float = 72.0,
    ic50_nm: float | None = None,
    toxic_cmax_nm: float = 1000.0,
    steps: int = 145,
) -> dict[str, Any]:
    """1-Compartment oral pharmacokinetic (Bateman multi-dose superposition) and
    Hill Emax pharmacodynamic target occupancy simulator over a 72-hour horizon.
    """
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")
    if ligand_id not in LIGANDS_SPEC:
        raise ValueError(f"Unknown ligand_id: {ligand_id}")
    if dose_mg <= 0.0:
        raise ValueError("dose_mg must be > 0")
    if not (0.0 < bioavailability_f <= 1.0):
        raise ValueError("bioavailability_f must be in (0, 1]")
    if half_life_h <= 0.0:
        raise ValueError("half_life_h must be > 0")
    if vd_liters <= 0.0:
        raise ValueError("vd_liters must be > 0")
    if dosing_interval_h <= 0.0:
        raise ValueError("dosing_interval_h must be > 0")
    if ka_per_h <= 0.0:
        raise ValueError("ka_per_h must be > 0")
    if toxic_cmax_nm <= 0.0:
        raise ValueError("toxic_cmax_nm must be > 0")
    if steps < 10:
        raise ValueError("steps must be >= 10")

    ligand = LIGANDS_SPEC[ligand_id]
    docking = evaluate_docking(target_id=target_id, ligand_id=ligand_id)
    docking_kd_nm = float(docking["kdNm"])

    # Derive cellular IC50 floor from docking Kd when not explicitly overridden
    effective_ic50_nm = (
        float(ic50_nm)
        if ic50_nm is not None
        else _r(max(15.0, min(5000.0, docking_kd_nm * 25.0)), 2)
    )
    if effective_ic50_nm <= 0.0:
        raise ValueError("ic50_nm must be > 0")

    mw = float(ligand["molecularWeight"])
    dose_nmol = (dose_mg / mw) * 1e6
    ke_per_h = math.log(2.0) / half_life_h
    clearance_l_h = ke_per_h * vd_liters

    # Precompute dose administration times strictly before horizon end
    dose_times_h: list[float] = []
    t_admin = 0.0
    while t_admin < duration_h - 1e-9:
        dose_times_h.append(_r(t_admin, 2))
        t_admin += dosing_interval_h

    dt_h = duration_h / (steps - 1)
    curve: list[dict[str, Any]] = []
    c_max_nm = 0.0
    t_max_h = 0.0
    auc_nm_h = 0.0
    above_ic50_steps = 0
    in_window_steps = 0
    above_toxic_steps = 0
    occ_sum = 0.0
    prev_c = 0.0

    for idx in range(steps):
        t_h = idx * dt_h
        c_nm = 0.0
        for td in dose_times_h:
            if t_h >= td:
                c_nm += _single_oral_dose_concentration_nm(
                    t_h - td,
                    dose_nmol,
                    bioavailability_f,
                    vd_liters,
                    ka_per_h,
                    ke_per_h,
                )

        if idx > 0:
            auc_nm_h += 0.5 * (prev_c + c_nm) * dt_h
        prev_c = c_nm

        if c_nm > c_max_nm:
            c_max_nm = c_nm
            t_max_h = t_h

        occupancy_pct = (100.0 * c_nm) / (effective_ic50_nm + c_nm) if c_nm > 0.0 else 0.0
        above_ic50 = c_nm >= effective_ic50_nm
        above_toxic = c_nm > toxic_cmax_nm
        in_window = above_ic50 and (not above_toxic)

        if idx > 0:
            if above_ic50:
                above_ic50_steps += 1
            if in_window:
                in_window_steps += 1
            if above_toxic:
                above_toxic_steps += 1
            occ_sum += occupancy_pct

        curve.append(
            {
                "timeH": _r(t_h, 2),
                "concentrationNm": _r(c_nm, 2),
                "targetOccupancyPct": _r(occupancy_pct, 1),
                "inWindow": in_window,
                "aboveToxic": above_toxic,
            }
        )

    eval_steps = max(1, steps - 1)
    time_above_ic50_h = _r(above_ic50_steps * dt_h, 2)
    time_above_ic50_pct = _r(100.0 * above_ic50_steps / eval_steps, 1)
    time_in_window_h = _r(in_window_steps * dt_h, 2)
    time_in_window_pct = _r(100.0 * in_window_steps / eval_steps, 1)
    time_above_toxic_h = _r(above_toxic_steps * dt_h, 2)
    mean_occ_pct = _r(occ_sum / eval_steps, 1)
    c_trough_end = curve[-1]["concentrationNm"]
    toxic_breach = c_max_nm > toxic_cmax_nm
    therapeutic_index = _r(toxic_cmax_nm / effective_ic50_nm, 2)

    if toxic_breach:
        dosing_status = "TOXICITY_BREACH"
    elif time_in_window_pct >= 75.0:
        dosing_status = "THERAPEUTIC_WINDOW_LOCK"
    elif time_above_ic50_pct >= 35.0:
        dosing_status = "PARTIAL_COVERAGE"
    else:
        dosing_status = "SUBTHERAPEUTIC"

    return {
        "targetId": target_id,
        "ligandId": ligand_id,
        "ligandName": ligand["name"],
        "molecularWeight": mw,
        "parameters": {
            "doseMg": _r(dose_mg, 2),
            "bioavailabilityF": _r(bioavailability_f, 3),
            "halfLifeH": _r(half_life_h, 2),
            "vdLiters": _r(vd_liters, 2),
            "dosingIntervalH": _r(dosing_interval_h, 2),
            "kaPerH": _r(ka_per_h, 3),
            "durationH": _r(duration_h, 2),
            "ic50Nm": _r(effective_ic50_nm, 2),
            "toxicCmaxNm": _r(toxic_cmax_nm, 2),
        },
        "dockingKdNm": _r(docking_kd_nm, 4),
        "kePerH": _r(ke_per_h, 4),
        "clearanceLPerH": _r(clearance_l_h, 3),
        "doseTimesH": dose_times_h,
        "cMaxNm": _r(c_max_nm, 2),
        "tMaxH": _r(t_max_h, 2),
        "cTroughEndNm": c_trough_end,
        "auc0ToEndNmH": _r(auc_nm_h, 1),
        "timeAboveIc50H": time_above_ic50_h,
        "timeAboveIc50Pct": time_above_ic50_pct,
        "timeInWindowH": time_in_window_h,
        "timeInWindowPct": time_in_window_pct,
        "timeAboveToxicH": time_above_toxic_h,
        "meanTargetOccupancyPct": mean_occ_pct,
        "therapeuticIndexRatio": therapeutic_index,
        "toxicBreach": toxic_breach,
        "dosingStatus": dosing_status,
        "curve": curve,
    }


# ---------------------------------------------------------------------------
# 7. v3.0 Inverse-Folding (ProteinMPNN-Style) & Biologic Developability Engine
# ---------------------------------------------------------------------------


def compute_net_charge(sequence: str, ph: float = 7.4) -> float:
    """Exact Henderson-Hasselbalch polypeptide net charge at specified pH (EMBOSS pKa set)."""
    seq = sequence.strip().upper()
    if not seq:
        return 0.0
    pos = 1.0 / (1.0 + 10.0 ** (ph - 8.6))
    neg = 1.0 / (1.0 + 10.0 ** (3.6 - ph))
    for aa in seq:
        if aa == "K":
            pos += 1.0 / (1.0 + 10.0 ** (ph - 10.8))
        elif aa == "R":
            pos += 1.0 / (1.0 + 10.0 ** (ph - 12.5))
        elif aa == "H":
            pos += 1.0 / (1.0 + 10.0 ** (ph - 6.0))
        elif aa == "D":
            neg += 1.0 / (1.0 + 10.0 ** (3.9 - ph))
        elif aa == "E":
            neg += 1.0 / (1.0 + 10.0 ** (4.1 - ph))
        elif aa == "C":
            neg += 1.0 / (1.0 + 10.0 ** (8.5 - ph))
        elif aa == "Y":
            neg += 1.0 / (1.0 + 10.0 ** (10.1 - ph))
    return _r(pos - neg, 4)


def compute_isoelectric_point(sequence: str) -> float:
    """Exact polypeptide isoelectric point (pI) via 40-step Henderson-Hasselbalch bisection."""
    seq = sequence.strip().upper()
    if not seq:
        return 7.0
    lo = 0.0
    hi = 14.0
    for _ in range(40):
        mid = 0.5 * (lo + hi)
        if compute_net_charge(seq, mid) > 0.0:
            lo = mid
        else:
            hi = mid
    return _r(0.5 * (lo + hi), 3)


def _kyte_doolittle_window7(sequence: str) -> list[float]:
    n = len(sequence)
    out: list[float] = []
    for i in range(n):
        start = max(0, i - 3)
        end = min(n, i + 4)
        vals = [AMINO_ACIDS[sequence[j]].hydropathy for j in range(start, end)]
        out.append(_r(sum(vals) / len(vals), 3))
    return out


def _detect_aggregation_patches(
    residues: list[dict[str, Any]],
    sequence: str,
    kd7: list[float],
    threshold: float = AGGREGATION_KD_THRESHOLD,
) -> list[dict[str, Any]]:
    patches: list[dict[str, Any]] = []
    n = len(sequence)
    i = 0
    while i < n:
        if kd7[i] >= threshold:
            start = i
            peak = kd7[i]
            while i < n and kd7[i] >= threshold:
                if kd7[i] > peak:
                    peak = kd7[i]
                i += 1
            end = i - 1
            patches.append(
                {
                    "startIndex": start,
                    "endIndex": end,
                    "startResSeq": residues[start]["resSeq"],
                    "endResSeq": residues[end]["resSeq"],
                    "length": end - start + 1,
                    "peakHydropathy": _r(peak, 3),
                    "sequenceSlice": sequence[start : end + 1],
                }
            )
        else:
            i += 1
    return patches


def _site_deterministic_quantile(design_seed: int, idx: int, res_seq: int) -> float:
    raw = (design_seed * 7919 + (idx + 1) * 104729 + res_seq * 65537) % 1000003
    return raw / 1000003.0


def evaluate_inverse_folding(
    target_id: str = "egfr-kinase",
    sampling_temperature: float = 0.25,
    optimize_surface_solubility: bool = False,
    preserve_pocket_anchors: bool = True,
    design_seed: int = 42,
) -> dict[str, Any]:
    """ProteinMPNN-style backbone-conditioned inverse folding & biologic developability analyzer.

    Computes Boltzmann amino-acid probabilities across sampling temperature T in [0.10, 1.00],
    sequence recovery %, per-residue Shannon entropy (bits), 7-residue sliding-window
    Kyte-Doolittle hydropathy & aggregation patch detection, exact Henderson-Hasselbalch
    isoelectric point (pI) and net charge at pH 7.4, solubility risk grade, and FASTA export.
    """
    if target_id not in TARGETS_SPEC:
        raise ValueError(f"Unknown target_id: {target_id}")
    if not (0.10 <= sampling_temperature <= 1.00):
        raise ValueError("sampling_temperature must be in [0.10, 1.00]")

    structure = generate_protein_structure(target_id)
    residues = structure["residues"]
    wt_sequence = "".join(r["aa"] for r in residues)
    wt_kd7 = _kyte_doolittle_window7(wt_sequence)
    wt_patches = _detect_aggregation_patches(residues, wt_sequence, wt_kd7)

    designed_chars: list[str] = []
    per_residue: list[dict[str, Any]] = []
    entropy_sum = 0.0
    recovered_count = 0
    mutated_count = 0

    for idx, res in enumerate(residues):
        wt_aa = res["aa"]
        wt_props = AMINO_ACIDS[wt_aa]
        burial = float(res["burial"])
        ss = res["secondaryStructure"]
        is_pocket = bool(res["isPocketAnchor"])
        in_wt_agg_patch = wt_kd7[idx] >= AGGREGATION_KD_THRESHOLD

        # Identify surface / patch hydrophobic positions eligible for solubility gatekeeper redesign
        surface_patch_redesign = (
            optimize_surface_solubility
            and (not is_pocket)
            and (
                (in_wt_agg_patch and wt_props.hydropathy >= 1.5 and (idx % 2 == 0 or wt_kd7[idx] >= 1.85))
                or (burial < 0.65 and wt_props.hydropathy >= 2.0)
            )
        )

        logits: list[tuple[str, float, int]] = []
        for aa_idx, aa in enumerate(CANONICAL_AA_ORDER):
            cand = AMINO_ACIDS[aa]
            if surface_patch_redesign:
                native_bonus = 0.15 if aa == wt_aa else 0.0
            else:
                native_bonus = 1.35 if aa == wt_aa else 0.0
                if is_pocket and preserve_pocket_anchors and aa == wt_aa:
                    native_bonus += 2.40

            if ss == "HELIX":
                ss_score = -0.95 * cand.helix_propensity
            elif ss == "SHEET":
                ss_score = -0.95 * cand.beta_propensity
            else:
                ss_score = -0.20 * cand.helix_propensity + (0.35 if aa in ("G", "S", "N", "D", "P") else 0.0)

            if surface_patch_redesign:
                target_hydro = -3.4
                hydro_score = -0.55 * abs(cand.hydropathy - target_hydro)
                sol_bonus = 1.65 if aa in ("E", "K", "D", "Q") else (-1.80 if cand.hydropathy > 1.0 else 0.0)
                vol_score = -0.004 * abs(cand.volume - wt_props.volume)
            else:
                target_hydro = wt_props.hydropathy * 0.70 + (1.2 if burial >= 0.72 else -0.6)
                hydro_score = -0.24 * abs(cand.hydropathy - target_hydro)
                sol_bonus = 0.0
                vol_score = -0.011 * burial * abs(cand.volume - wt_props.volume)

            logit = native_bonus + ss_score + hydro_score + vol_score + sol_bonus
            logits.append((aa, logit, aa_idx))

        max_logit = max(item[1] for item in logits)
        exp_weights = [(aa, math.exp((lg - max_logit) / sampling_temperature), aa_idx) for aa, lg, aa_idx in logits]
        z_sum = sum(w for _, w, _ in exp_weights)
        probs = [(aa, w / z_sum, aa_idx) for aa, w, aa_idx in exp_weights]

        # Shannon entropy in bits
        h_bits = -sum(p * math.log2(max(p, 1e-12)) for _, p, _ in probs)
        entropy_sum += h_bits

        # Descending Boltzmann probability CDF sampling (guarantees monotonic recovery vs T)
        probs_sorted = sorted(probs, key=lambda item: (-item[1], item[2]))
        top_aa, top_prob, _ = probs_sorted[0]

        if is_pocket and preserve_pocket_anchors:
            chosen_aa = wt_aa
            chosen_prob = next(p for aa, p, _ in probs if aa == wt_aa)
        else:
            q = _site_deterministic_quantile(design_seed, idx, res["resSeq"])
            cum = 0.0
            chosen_aa = top_aa
            chosen_prob = top_prob
            for aa, p, _ in probs_sorted:
                cum += p
                if q <= cum:
                    chosen_aa = aa
                    chosen_prob = p
                    break

        is_recovered = chosen_aa == wt_aa
        if is_recovered:
            recovered_count += 1
        else:
            mutated_count += 1
        designed_chars.append(chosen_aa)

        per_residue.append(
            {
                "index": idx,
                "resSeq": res["resSeq"],
                "wildTypeAa": wt_aa,
                "designedAa": chosen_aa,
                "mutated": not is_recovered,
                "isPocketAnchor": is_pocket,
                "secondaryStructure": ss,
                "shannonEntropyBits": _r(h_bits, 3),
                "chosenProbability": _r(chosen_prob, 4),
                "wtHydropathy7": wt_kd7[idx],
                "designedHydropathy7": 0.0,  # backfilled once full designed sequence is assembled
                "inAggregationPatch": False,
            }
        )

    designed_sequence = "".join(designed_chars)
    designed_kd7 = _kyte_doolittle_window7(designed_sequence)
    designed_patches = _detect_aggregation_patches(residues, designed_sequence, designed_kd7)

    agg_res_count = 0
    wt_agg_res_count = sum(1 for v in wt_kd7 if v >= AGGREGATION_KD_THRESHOLD)
    for idx, entry in enumerate(per_residue):
        val = designed_kd7[idx]
        entry["designedHydropathy7"] = val
        is_agg = val >= AGGREGATION_KD_THRESHOLD
        entry["inAggregationPatch"] = is_agg
        if is_agg:
            agg_res_count += 1

    n_res = len(residues)
    recovery_pct = _r(100.0 * recovered_count / n_res, 1)
    mean_entropy = _r(entropy_sum / n_res, 3)
    perplexity = _r(2.0 ** mean_entropy, 3)

    wt_gravy = _r(sum(AMINO_ACIDS[aa].hydropathy for aa in wt_sequence) / n_res, 3)
    designed_gravy = _r(sum(AMINO_ACIDS[aa].hydropathy for aa in designed_sequence) / n_res, 3)

    wt_pi = compute_isoelectric_point(wt_sequence)
    designed_pi = compute_isoelectric_point(designed_sequence)
    wt_charge_74 = compute_net_charge(wt_sequence, 7.4)
    designed_charge_74 = compute_net_charge(designed_sequence, 7.4)

    max_kd7 = max(designed_kd7) if designed_kd7 else 0.0
    wt_max_kd7 = max(wt_kd7) if wt_kd7 else 0.0
    pi_margin = abs(designed_pi - 7.4)

    patch_penalty = agg_res_count * 4.5 + max(0.0, max_kd7 - AGGREGATION_KD_THRESHOLD) * 12.0
    pi_penalty = 18.0 if pi_margin < 0.6 else (8.0 if pi_margin < 1.2 else 0.0)
    gravy_penalty = max(0.0, designed_gravy + 0.15) * 18.0
    developability_score = _r(max(5.0, min(100.0, 100.0 - patch_penalty - pi_penalty - gravy_penalty)), 1)

    if agg_res_count == 0 and developability_score >= 78.0:
        solubility_grade = "LOW_RISK_OPTIMAL"
    elif developability_score >= 52.0:
        solubility_grade = "MODERATE_RISK"
    else:
        solubility_grade = "HIGH_AGGREGATION_RISK"

    pdb_id = structure["pdbId"]
    mode_tag = "THERMOSTABLE_SOLUBLE" if optimize_surface_solubility else "BACKBONE_MPNN"
    fasta_text = (
        f">{pdb_id}_WT|{structure['targetId']}|len={n_res}|pI={wt_pi:.2f}|GRAVY={wt_gravy:.3f}|agg_res={wt_agg_res_count}\n"
        f"{wt_sequence}\n"
        f">{pdb_id}_{mode_tag}|T={sampling_temperature:.2f}|recovery={recovery_pct:.1f}%|pI={designed_pi:.2f}|GRAVY={designed_gravy:.3f}|agg_res={agg_res_count}\n"
        f"{designed_sequence}\n"
    )

    return {
        "targetId": target_id,
        "pdbId": pdb_id,
        "targetName": structure["name"],
        "samplingTemperature": _r(sampling_temperature, 2),
        "optimizeSurfaceSolubility": optimize_surface_solubility,
        "preservePocketAnchors": preserve_pocket_anchors,
        "designSeed": design_seed,
        "residueCount": n_res,
        "wildTypeSequence": wt_sequence,
        "designedSequence": designed_sequence,
        "sequenceRecoveryPct": recovery_pct,
        "mutationCount": mutated_count,
        "meanShannonEntropyBits": mean_entropy,
        "perplexity": perplexity,
        "aggregationThreshold": AGGREGATION_KD_THRESHOLD,
        "wtGravyScore": wt_gravy,
        "designedGravyScore": designed_gravy,
        "wtIsoelectricPointPi": wt_pi,
        "isoelectricPointPi": designed_pi,
        "wtNetChargePh74": wt_charge_74,
        "netChargePh74": designed_charge_74,
        "wtMaxHydropathy7": _r(wt_max_kd7, 3),
        "maxHydropathy7": _r(max_kd7, 3),
        "wtAggregationResidueCount": wt_agg_res_count,
        "aggregationResidueCount": agg_res_count,
        "wtAggregationPatches": wt_patches,
        "aggregationPatches": designed_patches,
        "developabilityScore": developability_score,
        "solubilityRiskGrade": solubility_grade,
        "fastaText": fasta_text,
        "residues": per_residue,
    }


# ---------------------------------------------------------------------------
# Wave 11: TM-Score Structural Confidence, Hydrophobic Core SASA & APBS Field
# ---------------------------------------------------------------------------

MAX_ASA_TIEN_2013: dict[str, float] = {
    "A": 129.0,
    "R": 274.0,
    "N": 195.0,
    "D": 193.0,
    "C": 167.0,
    "Q": 225.0,
    "E": 223.0,
    "G": 104.0,
    "H": 224.0,
    "I": 197.0,
    "L": 201.0,
    "K": 236.0,
    "M": 224.0,
    "F": 240.0,
    "P": 159.0,
    "S": 155.0,
    "T": 172.0,
    "W": 285.0,
    "Y": 263.0,
    "V": 174.0,
}

APBS_BJERRUM_WATER_A: float = 7.135


def residue_titrated_charge(aa: str, ph: float) -> float:
    """Henderson-Hasselbalch sidechain partial charge at arbitrary buffer pH."""
    code = aa.upper().strip()
    props = AMINO_ACIDS.get(code)
    if props is None:
        return 0.0
    if code in ("D", "E", "C", "Y") and props.pka is not None:
        return -1.0 / (1.0 + (10.0 ** (props.pka - ph)))
    if code in ("K", "R", "H") and props.pka is not None:
        return 1.0 / (1.0 + (10.0 ** (ph - props.pka)))
    if code in ("N", "Q", "S", "T"):
        return -0.08
    return 0.0


def evaluate_apbs_potential(
    target_id: str,
    x: float,
    y: float,
    z: float,
    ph: float = 7.4,
    ionic_strength_m: float = 0.15,
    mutation_res_seq: int | None = None,
    mutant_aa: str | None = None,
) -> float:
    """Analytical Debye-Huckel linearized Poisson-Boltzmann potential (kT/e)."""
    structure = generate_protein_structure(target_id)
    kappa = math.sqrt(max(ionic_strength_m, 0.001)) / 3.04
    mut_code = mutant_aa.upper().strip() if mutant_aa else None
    phi_total = 0.0
    for res in structure["residues"]:
        aa = mut_code if (mutation_res_seq is not None and res["resSeq"] == mutation_res_seq and mut_code in AMINO_ACIDS) else res["aa"]
        q = residue_titrated_charge(aa, ph)
        if abs(q) < 1e-6:
            continue
        dx = x - float(res["sidechainX"])
        dy = y - float(res["sidechainY"])
        dz = z - float(res["sidechainZ"])
        r_eff = math.sqrt(dx * dx + dy * dy + dz * dz + 2.25)
        phi_total += APBS_BJERRUM_WATER_A * q * math.exp(-kappa * r_eff) / r_eff
    return _r(max(-12.0, min(12.0, phi_total)), 4)


def compute_structural_metrics(
    target_id: str,
    mutation_res_seq: int | None = None,
    mutant_aa: str | None = None,
) -> dict[str, Any]:
    """Compute canonical CA spacing, Zhang-Skolnick TM-score, and Tien-2013 Hydrophobic Core SASA."""
    structure = generate_protein_structure(target_id)
    residues = structure["residues"]
    n_res = len(residues)

    mut_code: str | None = None
    mut_ddg_fold = 0.0
    active_mutation_code: str | None = None
    if mutation_res_seq is not None and mutant_aa is not None:
        candidate = mutant_aa.upper().strip()
        if candidate in AMINO_ACIDS:
            mut_scan = scan_point_mutation(target_id, mutation_res_seq, candidate)
            if mut_scan["wildTypeAa"] != mut_scan["mutantAa"]:
                mut_code = candidate
                mut_ddg_fold = float(mut_scan["deltaDeltaGFold"])
                active_mutation_code = mut_scan["mutationCode"]

    # 1. Canonical virtual C-alpha distances per secondary structure
    helix_dists: list[float] = []
    sheet_dists: list[float] = []
    for idx in range(n_res - 1):
        r0 = residues[idx]
        r1 = residues[idx + 1]
        if r0["segmentName"] == r1["segmentName"]:
            d = _v_dist((r0["x"], r0["y"], r0["z"]), (r1["x"], r1["y"], r1["z"]))
            if r0["secondaryStructure"] == "HELIX":
                helix_dists.append(d)
            elif r0["secondaryStructure"] == "SHEET":
                sheet_dists.append(d)

    helix_mean_ca = _r(sum(helix_dists) / len(helix_dists), 3) if helix_dists else 0.0
    sheet_mean_ca = _r(sum(sheet_dists) / len(sheet_dists), 3) if sheet_dists else 0.0

    # 2. Zhang & Skolnick (2004) TM-score from AlphaFold pLDDT expected coordinate error
    d0 = max(0.5, 1.24 * ((max(n_res - 15, 1)) ** (1.0 / 3.0)) - 1.8)
    tm_sum = 0.0
    total_sasa = 0.0
    hydrophobic_sasa = 0.0
    polar_sasa = 0.0
    buried_hydrophobic = 0.0
    total_hydrophobic_max = 0.0

    for res in residues:
        is_mut_site = mut_code is not None and res["resSeq"] == mutation_res_seq
        aa = mut_code if is_mut_site and mut_code is not None else res["aa"]
        props = AMINO_ACIDS[aa]
        plddt = float(res["plddt"])
        di = 0.25 + 6.5 * (((100.0 - plddt) / 100.0) ** 1.65)
        if is_mut_site and mut_ddg_fold > 0.0:
            di += mut_ddg_fold * 0.35
        tm_sum += 1.0 / (1.0 + ((di / d0) ** 2))

        max_asa = MAX_ASA_TIEN_2013[aa]
        burial = float(res["burial"])
        exposed_frac = max(0.05, min(1.0, 1.0 - burial))
        res_sasa = max_asa * exposed_frac
        res_buried = max_asa * (1.0 - exposed_frac)
        total_sasa += res_sasa
        if props.hydropathy > 0.0:
            hydrophobic_sasa += res_sasa
            buried_hydrophobic += res_buried
            total_hydrophobic_max += max_asa
        else:
            polar_sasa += res_sasa

    tm_score = _r(tm_sum / n_res, 4)
    core_burial_pct = _r(100.0 * buried_hydrophobic / max(total_hydrophobic_max, 1.0), 2)

    return {
        "targetId": target_id,
        "residueCount": n_res,
        "meanPlddt": structure["meanPlddt"],
        "tmScore": tm_score,
        "d0ScaleA": _r(d0, 4),
        "helixMeanCaDistA": helix_mean_ca,
        "sheetMeanCaDistA": sheet_mean_ca,
        "totalSasaA2": _r(total_sasa, 2),
        "hydrophobicSasaA2": _r(hydrophobic_sasa, 2),
        "polarSasaA2": _r(polar_sasa, 2),
        "buriedHydrophobicCoreA2": _r(buried_hydrophobic, 2),
        "hydrophobicCoreBurialPct": core_burial_pct,
        "ramachandranFavoredPct": structure["ramachandranSummary"]["favoredPct"],
        "activeMutationCode": active_mutation_code,
    }




