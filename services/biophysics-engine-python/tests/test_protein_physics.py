"""Comprehensive unit & API tests for Helix Protein Forge biophysics engine."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.protein_physics import (
    LIGANDS_SPEC,
    R_KCAL_MOL_K,
    T_STD_K,
    TARGETS_SPEC,
    classify_ramachandran,
    delta_g_to_kd_nm,
    evaluate_admet_lipinski,
    evaluate_docking,
    export_mmcif,
    export_pdb,
    generate_protein_structure,
    scan_deep_mutational,
    scan_point_mutation,
)

client = TestClient(app)


def _dist(r1: dict, r2: dict) -> float:
    return math.sqrt((r1["x"] - r2["x"]) ** 2 + (r1["y"] - r2["y"]) ** 2 + (r1["z"] - r2["z"]) ** 2)


# ---------------------------------------------------------------------------
# 1. Parametric 3D Protein Folding & Geometry Tests
# ---------------------------------------------------------------------------


def test_alpha_helix_canonical_geometry_and_torsions() -> None:
    struct = generate_protein_structure("egfr-kinase")
    helix_res = [r for r in struct["residues"] if r["segmentName"] == "Alpha-C Helix"]
    assert len(helix_res) == 11

    # Check canonical alpha-helix C-alpha spacing (~3.83 A from r=2.3 A, 100 deg/res, 1.5 A rise)
    for i in range(len(helix_res) - 1):
        d = _dist(helix_res[i], helix_res[i + 1])
        assert 3.70 <= d <= 3.95, f"Unexpected helix CA-CA spacing: {d}"

    # Check 3.6-residue turn axial pitch: residue i to i+4 spans ~6.0 A axial rise
    d_turn = _dist(helix_res[0], helix_res[4])
    assert 5.70 <= d_turn <= 6.50

    # Check phi near -57 deg and psi near -47 deg, all FAVORED
    for r in helix_res:
        assert -65.0 <= r["phi"] <= -49.0
        assert -55.0 <= r["psi"] <= -39.0
        assert r["ramachandran"] == "FAVORED"


def test_beta_sheet_canonical_geometry_and_torsions() -> None:
    struct = generate_protein_structure("egfr-kinase")
    sheet_res = [r for r in struct["residues"] if r["segmentName"] == "Beta-1 N-Lobe"]
    assert len(sheet_res) == 6

    for i in range(len(sheet_res) - 1):
        d = _dist(sheet_res[i], sheet_res[i + 1])
        assert 3.60 <= d <= 3.95, f"Unexpected beta-sheet CA-CA spacing: {d}"

    for r in sheet_res:
        assert -150.0 <= r["phi"] <= -128.0
        assert 124.0 <= r["psi"] <= 146.0
        assert r["ramachandran"] == "FAVORED"


def test_plddt_confidence_ranges_and_order() -> None:
    struct = generate_protein_structure("kras-g12c")
    helices = [r["plddt"] for r in struct["residues"] if r["secondaryStructure"] == "HELIX"]
    loops = [r["plddt"] for r in struct["residues"] if r["secondaryStructure"] == "LOOP"]
    assert all(0.0 <= r["plddt"] <= 100.0 for r in struct["residues"])
    assert sum(helices) / len(helices) > 90.0
    assert sum(loops) / len(loops) < 75.0
    assert sum(helices) / len(helices) > sum(loops) / len(loops)


def test_all_four_curated_targets_deterministic() -> None:
    assert set(TARGETS_SPEC.keys()) == {"egfr-kinase", "sars-mpro", "glp1r-agonist", "kras-g12c"}
    for tid in TARGETS_SPEC:
        s1 = generate_protein_structure(tid)
        s2 = generate_protein_structure(tid)
        assert s1 == s2
        assert s1["residueCount"] >= 40
        assert s1["ramachandranSummary"]["favoredPct"] >= 80.0


def test_unknown_target_raises_value_error() -> None:
    with pytest.raises(ValueError, match="Unknown target_id"):
        generate_protein_structure("nonexistent-protein")


# ---------------------------------------------------------------------------
# 2. Ramachandran Steric Evaluator Tests
# ---------------------------------------------------------------------------


def test_ramachandran_favored_zones() -> None:
    assert classify_ramachandran(-57.0, -47.0, "A")["classification"] == "FAVORED"
    assert classify_ramachandran(-57.0, -47.0, "A")["zone"] == "ALPHA_R"
    assert classify_ramachandran(-139.0, 135.0, "V")["classification"] == "FAVORED"
    assert classify_ramachandran(-139.0, 135.0, "V")["zone"] == "BETA"
    assert classify_ramachandran(58.0, 42.0, "N")["classification"] == "FAVORED"
    assert classify_ramachandran(58.0, 42.0, "N")["zone"] == "ALPHA_L"


def test_ramachandran_allowed_bridge_and_glycine_symmetry() -> None:
    bridge = classify_ramachandran(-80.0, 12.0, "A")
    assert bridge["classification"] == "ALLOWED"

    # Right-bottom quadrant is forbidden for Alanine but allowed for flexible Glycine
    ala_res = classify_ramachandran(85.0, -145.0, "A")
    gly_res = classify_ramachandran(85.0, -145.0, "G")
    assert ala_res["classification"] == "OUTLIER"
    assert gly_res["classification"] == "ALLOWED"
    assert gly_res["zone"] == "GLY_SYMMETRIC"


def test_ramachandran_outlier_forbidden_steric_zone() -> None:
    out = classify_ramachandran(120.0, -60.0, "L")
    assert out["classification"] == "OUTLIER"
    assert out["zone"] == "FORBIDDEN"
    assert out["energyKcalMol"] > 2.0


# ---------------------------------------------------------------------------
# 3. Thermodynamics & Molecular Docking Tests
# ---------------------------------------------------------------------------


def test_thermodynamic_delta_g_to_kd_nm_exact() -> None:
    dg = -11.4
    kd_nm, pkd = delta_g_to_kd_nm(dg, T_STD_K)
    expected_kd_nm = math.exp(dg / (R_KCAL_MOL_K * T_STD_K)) * 1e9
    expected_pkd = -math.log10(expected_kd_nm * 1e-9)
    assert math.isclose(kd_nm, expected_kd_nm, rel_tol=1e-4)
    assert math.isclose(pkd, expected_pkd, abs_tol=1e-3)
    assert 4.0 <= kd_nm <= 4.8


def test_optimal_nanomolar_docking_all_native_complexes() -> None:
    for tid, spec in TARGETS_SPEC.items():
        res = evaluate_docking(tid, spec["defaultLigandId"])
        assert res["clashCount"] == 0
        assert res["hbondCount"] >= 4
        assert res["deltaGKcalMol"] <= -10.5
        assert res["kdNm"] < 50.0
        assert res["bindingState"] == "NANOMOLAR_LOCK"
        assert res["energyBreakdown"]["hbondKcalMol"] <= -8.0
        assert res["energyBreakdown"]["vdwKcalMol"] < 0.0
        assert res["energyBreakdown"]["hydrophobicKcalMol"] < 0.0


def test_steric_clash_penalty_when_ligand_pushed_too_close() -> None:
    opt = evaluate_docking("egfr-kinase", "osimertinib", offset_x=0.0)
    clashed = evaluate_docking("egfr-kinase", "osimertinib", offset_x=1.8)
    severe = evaluate_docking("egfr-kinase", "osimertinib", offset_x=2.2)
    assert opt["clashCount"] == 0
    assert clashed["clashCount"] >= 2
    assert clashed["bindingState"] == "STERIC_CLASH"
    assert clashed["energyBreakdown"]["clashPenaltyKcalMol"] > 8.0
    assert severe["energyBreakdown"]["clashPenaltyKcalMol"] > clashed["energyBreakdown"]["clashPenaltyKcalMol"]
    assert clashed["deltaGKcalMol"] > opt["deltaGKcalMol"] + 15.0
    assert clashed["minAtomDistance"] < 2.0


def test_ligand_pulled_out_of_pocket_loses_hbonds() -> None:
    opt = evaluate_docking("sars-mpro", "nirmatrelvir", offset_z=0.0)
    pulled = evaluate_docking("sars-mpro", "nirmatrelvir", offset_z=4.2)
    assert opt["hbondCount"] >= 4
    assert pulled["hbondCount"] == 0
    assert pulled["deltaGKcalMol"] > opt["deltaGKcalMol"] + 9.0


def test_torsion_rotation_degrades_complementarity() -> None:
    opt = evaluate_docking("kras-g12c", "sotorasib", torsion_deg=0.0)
    twisted = evaluate_docking("kras-g12c", "sotorasib", torsion_deg=90.0)
    assert twisted["deltaGKcalMol"] > opt["deltaGKcalMol"] + 3.0


def test_ph_and_temperature_modulation() -> None:
    neutral = evaluate_docking("egfr-kinase", "osimertinib", ph=7.4, temperature_k=298.15)
    acidic = evaluate_docking("egfr-kinase", "osimertinib", ph=5.0, temperature_k=298.15)
    hot = evaluate_docking("egfr-kinase", "osimertinib", ph=7.4, temperature_k=320.15)
    assert acidic["deltaGKcalMol"] != neutral["deltaGKcalMol"]
    assert hot["energyBreakdown"]["torsionalPenaltyKcalMol"] > neutral["energyBreakdown"]["torsionalPenaltyKcalMol"]


def test_cross_docking_non_native_ligand_has_chemotype_penalty() -> None:
    native = evaluate_docking("egfr-kinase", "osimertinib")
    cross = evaluate_docking("egfr-kinase", "nirmatrelvir")
    assert native["energyBreakdown"]["chemotypePenaltyKcalMol"] == 0.0
    assert cross["energyBreakdown"]["chemotypePenaltyKcalMol"] > 1.0


# ---------------------------------------------------------------------------
# 4. Point-Mutation ddG & Deep Mutational Scanning Tests
# ---------------------------------------------------------------------------


def test_clinical_mutations_stability_and_resistance() -> None:
    # EGFR T790M gatekeeper steric resistance
    t790m = scan_point_mutation("egfr-kinase", 790, "M")
    assert t790m["mutationCode"] == "T790M"
    assert t790m["deltaDeltaGBind"] > 1.0
    assert t790m["foldChangeKd"] > 5.0

    # EGFR L858R introducing charged Arg into hydrophobic activation loop core
    l858r = scan_point_mutation("egfr-kinase", 858, "R")
    assert l858r["mutationCode"] == "L858R"
    assert l858r["deltaDeltaGFold"] > 2.0
    assert l858r["classification"] == "HIGHLY_DESTABILIZING"

    # SARS-CoV-2 Mpro E166V Paxlovid resistance
    e166v = scan_point_mutation("sars-mpro", 166, "V")
    assert e166v["mutationCode"] == "E166V"
    assert e166v["deltaDeltaGBind"] >= 2.5
    assert e166v["foldChangeKd"] > 50.0


def test_proline_helix_breaker_severe_destabilization() -> None:
    # Residue 755 is Alanine in EGFR Alpha-C Helix
    a755p = scan_point_mutation("egfr-kinase", 755, "P")
    assert a755p["secondaryStructure"] == "HELIX"
    assert a755p["components"]["secondaryPropensity"] > 3.0
    assert a755p["deltaDeltaGFold"] > 3.0


def test_identity_mutation_is_zero_and_deep_scan_returns_20() -> None:
    ident = scan_point_mutation("egfr-kinase", 790, "T")
    assert ident["deltaDeltaGFold"] == 0.0
    assert ident["deltaDeltaGBind"] == 0.0
    assert ident["foldChangeKd"] == 1.0

    dms = scan_deep_mutational("egfr-kinase", 790)
    assert len(dms) == 20
    assert {m["mutantAa"] for m in dms} == set("ARNDCQEGHILKMFPSTWYV")


# ---------------------------------------------------------------------------
# 5. Lipinski Rule-of-5, QED, BBB ADMET & PDB/mmCIF Export Tests
# ---------------------------------------------------------------------------


def test_lipinski_rule_of_5_compliant_and_violations() -> None:
    gef = LIGANDS_SPEC["gefitinib"]
    admet_gef = evaluate_admet_lipinski(
        gef["molecularWeight"],
        gef["logP"],
        gef["hBondDonors"],
        gef["hBondAcceptors"],
        gef["tpsa"],
        gef["rotatableBonds"],
        gef["aromaticRings"],
        gef["structuralAlerts"],
        gef["name"],
    )
    assert admet_gef["lipinskiViolations"] == 0
    assert admet_gef["lipinskiPass"] is True
    assert admet_gef["veberPass"] is True
    assert admet_gef["bbbPermeability"] == "CNS_PENETRANT"
    assert admet_gef["qedScore"] > 0.70

    # Orforglipron: bRo5 molecule violating MW, LogP, HBA, and TPSA
    orf = LIGANDS_SPEC["orforglipron"]
    admet_orf = evaluate_admet_lipinski(
        orf["molecularWeight"],
        orf["logP"],
        orf["hBondDonors"],
        orf["hBondAcceptors"],
        orf["tpsa"],
        orf["rotatableBonds"],
        orf["aromaticRings"],
        orf["structuralAlerts"],
        orf["name"],
    )
    assert admet_orf["lipinskiViolations"] == 3
    assert admet_orf["lipinskiPass"] is False
    assert admet_orf["veberPass"] is False
    assert admet_orf["bbbPermeability"] == "PERIPHERAL_RESTRICTED"
    assert admet_orf["qedScore"] < admet_gef["qedScore"]


def test_admet_structural_alerts_penalize_qed() -> None:
    clean = evaluate_admet_lipinski(340.0, 2.5, 1, 4, 62.0, 4, 2, 0, "Clean")
    dirty = evaluate_admet_lipinski(340.0, 2.5, 1, 4, 62.0, 4, 2, 3, "PAINS-Flagged")
    assert dirty["qedScore"] < clean["qedScore"] - 0.2


def test_pdb_and_mmcif_export_compliance() -> None:
    pdb_text = export_pdb("egfr-kinase", "osimertinib")
    lines = pdb_text.strip().splitlines()
    assert lines[0].startswith("HEADER")
    assert any(line.startswith("ATOM  ") and " CA " in line for line in lines)
    assert any(line.startswith("HETATM") and " LIG " in line for line in lines)
    assert any(line.startswith("CONECT") for line in lines)
    assert lines[-1] == "END"

    cif_text = export_mmcif("egfr-kinase", "osimertinib")
    assert "data_4ZAU_HELIX_FORGE" in cif_text
    assert "_atom_site.B_iso_or_equiv" in cif_text
    assert "HETATM " in cif_text


# ---------------------------------------------------------------------------
# 6. FastAPI Endpoint Integration Tests
# ---------------------------------------------------------------------------


def test_api_health_and_targets() -> None:
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["targetsLoaded"] == 4
    assert body["ligandsLoaded"] == 5

    r_targets = client.get("/api/v1/protein/targets")
    assert r_targets.status_code == 200
    assert len(r_targets.json()["targets"]) == 4


def test_api_protein_structure_success_and_404() -> None:
    r = client.get("/api/v1/protein/structure", params={"target_id": "sars-mpro"})
    assert r.status_code == 200
    data = r.json()
    assert data["pdbId"] == "7RFW"
    assert len(data["residues"]) == 46

    r_missing = client.get("/api/v1/protein/structure", params={"target_id": "unknown"})
    assert r_missing.status_code == 404


def test_api_docking_evaluate_endpoint() -> None:
    r = client.post(
        "/api/v1/docking/evaluate",
        json={
            "target_id": "egfr-kinase",
            "ligand_id": "osimertinib",
            "offset_x": 0.0,
            "offset_y": 0.0,
            "offset_z": 0.0,
            "torsion_deg": 0.0,
            "temperature_k": 298.15,
            "ph": 7.4,
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["bindingState"] == "NANOMOLAR_LOCK"
    assert data["deltaGKcalMol"] < -10.0


def test_api_mutation_scan_and_admet_endpoints() -> None:
    r_mut = client.post(
        "/api/v1/mutation/scan",
        json={"target_id": "egfr-kinase", "res_seq": 790, "mutant_aa": "M", "include_deep_scan": True},
    )
    assert r_mut.status_code == 200
    mut_body = r_mut.json()
    assert mut_body["pointMutation"]["mutationCode"] == "T790M"
    assert len(mut_body["deepMutationalScan"]) == 20

    r_admet = client.post(
        "/api/v1/admet/lipinski",
        json={
            "compound_name": "Macrocycle-X",
            "molecular_weight": 680.0,
            "log_p": 6.1,
            "hbond_donors": 6,
            "hbond_acceptors": 12,
            "tpsa": 165.0,
            "rotatable_bonds": 14,
            "aromatic_rings": 4,
            "structural_alerts": 1,
        },
    )
    assert r_admet.status_code == 200
    admet_body = r_admet.json()
    assert admet_body["lipinskiViolations"] == 4
    assert admet_body["lipinskiPass"] is False


def test_api_export_structure_pdb_and_mmcif() -> None:
    r_pdb = client.post(
        "/api/v1/export/structure",
        json={"target_id": "kras-g12c", "ligand_id": "sotorasib", "format": "pdb"},
    )
    assert r_pdb.status_code == 200
    assert "HEADER" in r_pdb.text
    assert "HETATM" in r_pdb.text

    r_cif = client.post(
        "/api/v1/export/structure",
        json={"target_id": "kras-g12c", "ligand_id": "sotorasib", "format": "mmcif"},
    )
    assert r_cif.status_code == 200
    assert "data_6OIM_HELIX_FORGE" in r_cif.text
