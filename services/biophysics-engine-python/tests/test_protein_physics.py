"""Comprehensive unit & API tests for Helix Protein Forge biophysics engine."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.protein_physics import (
    AGGREGATION_KD_THRESHOLD,
    LIGANDS_SPEC,
    MD_DENAT_TEMP_K,
    MD_PHYSIO_TEMP_K,
    MD_UNBINDING_RMSD_A,
    R_KCAL_MOL_K,
    T_STD_K,
    TARGETS_SPEC,
    classify_ramachandran,
    compute_isoelectric_point,
    compute_net_charge,
    compute_structural_metrics,
    delta_g_to_kd_nm,
    evaluate_admet_lipinski,
    evaluate_apbs_potential,
    evaluate_docking,
    evaluate_inverse_folding,
    export_mmcif,
    export_pdb,
    generate_protein_structure,
    residue_titrated_charge,
    scan_deep_mutational,
    scan_point_mutation,
    simulate_md_trajectory,
    simulate_pkpd_dosing,
)

GOLDEN_VECTORS_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN_VECTORS = json.loads(GOLDEN_VECTORS_PATH.read_text(encoding="utf-8"))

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
    assert body["version"] == "3.0.0"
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


# ---------------------------------------------------------------------------
# 7. v2.0 Molecular Dynamics (100 ns RMSD & MM-GBSA) Tests
# ---------------------------------------------------------------------------


def test_md_trajectory_300k_physiological_stable_all_native_complexes() -> None:
    for tid, spec in TARGETS_SPEC.items():
        res = simulate_md_trajectory(tid, spec["defaultLigandId"], temperature_k=MD_PHYSIO_TEMP_K)
        assert len(res["frames"]) == 51
        assert res["frames"][0]["timeNs"] == 0.0
        assert res["frames"][0]["backboneRmsdA"] == 0.0
        assert res["frames"][0]["ligandRmsdA"] == 0.0
        assert res["frames"][-1]["timeNs"] == 100.0
        assert res["unbindingThresholdA"] == MD_UNBINDING_RMSD_A
        assert res["ligandUnbound"] is False
        assert res["unbindingTimeNs"] is None
        assert res["stabilityClass"] == "THERMALLY_STABLE"
        assert res["maxLigandRmsdA"] < 2.2
        assert res["maxBackboneRmsdA"] < 2.0
        assert res["meanMmgbsaKcalMol"] <= -10.5
        assert res["residenceStabilityScore"] >= 75.0


def test_md_trajectory_340k_thermal_denaturation_triggers_ligand_unbinding() -> None:
    phys = simulate_md_trajectory("egfr-kinase", "osimertinib", temperature_k=300.0)
    hot = simulate_md_trajectory("egfr-kinase", "osimertinib", temperature_k=MD_DENAT_TEMP_K)

    assert phys["ligandUnbound"] is False
    assert hot["ligandUnbound"] is True
    assert hot["stabilityClass"] == "LIGAND_UNBOUND"
    assert hot["maxLigandRmsdA"] > MD_UNBINDING_RMSD_A
    assert hot["unbindingTimeNs"] is not None
    assert 10.0 <= hot["unbindingTimeNs"] <= 70.0
    assert hot["maxBackboneRmsdA"] > phys["maxBackboneRmsdA"] + 1.0
    assert hot["finalMmgbsaKcalMol"] > phys["finalMmgbsaKcalMol"] + 8.0
    assert hot["meanHbondOccupancyPct"] < phys["meanHbondOccupancyPct"] - 25.0


def test_md_trajectory_310k_human_body_temp_remains_bound() -> None:
    body = simulate_md_trajectory("sars-mpro", "nirmatrelvir", temperature_k=310.15)
    assert body["ligandUnbound"] is False
    assert body["maxLigandRmsdA"] < MD_UNBINDING_RMSD_A
    assert body["stabilityClass"] == "THERMALLY_STABLE"


def test_md_trajectory_steric_clash_pose_causes_rapid_ejection() -> None:
    clashed = simulate_md_trajectory("egfr-kinase", "osimertinib", temperature_k=300.0, offset_x=1.8)
    assert clashed["ligandUnbound"] is True
    assert clashed["stabilityClass"] == "LIGAND_UNBOUND"
    assert clashed["unbindingTimeNs"] is not None
    assert clashed["unbindingTimeNs"] < 35.0
    assert clashed["maxLigandRmsdA"] > 4.0


def test_md_trajectory_determinism_and_ionic_perturbation() -> None:
    run1 = simulate_md_trajectory("kras-g12c", "sotorasib", temperature_k=300.0, solvent_ionic_strength_m=0.15)
    run2 = simulate_md_trajectory("kras-g12c", "sotorasib", temperature_k=300.0, solvent_ionic_strength_m=0.15)
    high_salt = simulate_md_trajectory("kras-g12c", "sotorasib", temperature_k=300.0, solvent_ionic_strength_m=0.50)
    assert run1 == run2
    assert high_salt["meanLigandRmsdA"] > run1["meanLigandRmsdA"]


def test_md_trajectory_validation_errors() -> None:
    with pytest.raises(ValueError, match="Unknown target_id"):
        simulate_md_trajectory("missing-target", "osimertinib")
    with pytest.raises(ValueError, match="Unknown ligand_id"):
        simulate_md_trajectory("egfr-kinase", "missing-ligand")
    with pytest.raises(ValueError, match="steps must be >= 5"):
        simulate_md_trajectory("egfr-kinase", "osimertinib", steps=3)
    with pytest.raises(ValueError, match="duration_ns must be > 0"):
        simulate_md_trajectory("egfr-kinase", "osimertinib", duration_ns=0.0)


# ---------------------------------------------------------------------------
# 8. v2.0 1-Compartment Oral PK/PD Pharmacokinetic Dosing Tests
# ---------------------------------------------------------------------------


def test_pkpd_bateman_single_dose_exact_analytical_formula() -> None:
    res = simulate_pkpd_dosing(
        target_id="egfr-kinase",
        ligand_id="osimertinib",
        dose_mg=80.0,
        bioavailability_f=0.70,
        half_life_h=16.0,
        vd_liters=250.0,
        dosing_interval_h=72.0,
        ka_per_h=1.20,
        duration_h=72.0,
        steps=145,
    )
    mw = LIGANDS_SPEC["osimertinib"]["molecularWeight"]
    dose_nmol = (80.0 / mw) * 1e6
    ke = math.log(2.0) / 16.0
    ka = 1.20
    # Verify exact analytical Bateman concentration at t = 4.0 h (index 8 at 0.5 h step)
    t_check = 4.0
    expected_c = (0.70 * dose_nmol / 250.0) * (ka / (ka - ke)) * (math.exp(-ke * t_check) - math.exp(-ka * t_check))
    assert res["curve"][0]["concentrationNm"] == 0.0
    assert res["curve"][8]["timeH"] == 4.0
    assert math.isclose(res["curve"][8]["concentrationNm"], expected_c, rel_tol=1e-3)
    assert math.isclose(res["kePerH"], ke, rel_tol=1e-3)
    assert math.isclose(res["clearanceLPerH"], ke * 250.0, rel_tol=1e-3)


def test_pkpd_bateman_limiting_case_ka_equals_ke() -> None:
    half_life = math.log(2.0) / 1.0  # ke = 1.0 / h
    res = simulate_pkpd_dosing(
        target_id="egfr-kinase",
        ligand_id="gefitinib",
        dose_mg=50.0,
        bioavailability_f=0.60,
        half_life_h=half_life,
        vd_liters=200.0,
        dosing_interval_h=72.0,
        ka_per_h=1.0,
        duration_h=24.0,
        steps=49,
    )
    mw = LIGANDS_SPEC["gefitinib"]["molecularWeight"]
    dose_nmol = (50.0 / mw) * 1e6
    # Limiting Bateman C(t=1) = (F * D / Vd) * k * t * exp(-k * t)
    expected_t1 = (0.60 * dose_nmol / 200.0) * 1.0 * 1.0 * math.exp(-1.0)
    assert res["curve"][2]["timeH"] == 1.0
    assert math.isclose(res["curve"][2]["concentrationNm"], expected_t1, rel_tol=1e-3)


def test_pkpd_standard_qd_regimen_locks_inside_therapeutic_window() -> None:
    res = simulate_pkpd_dosing(
        target_id="egfr-kinase",
        ligand_id="osimertinib",
        dose_mg=80.0,
        bioavailability_f=0.70,
        half_life_h=16.0,
        vd_liters=250.0,
        dosing_interval_h=24.0,
        toxic_cmax_nm=1000.0,
    )
    assert res["doseTimesH"] == [0.0, 24.0, 48.0]
    assert res["toxicBreach"] is False
    assert res["dosingStatus"] == "THERAPEUTIC_WINDOW_LOCK"
    assert res["cMaxNm"] < 1000.0
    assert res["cMaxNm"] > 450.0
    assert res["timeInWindowPct"] >= 90.0
    assert res["meanTargetOccupancyPct"] >= 85.0
    assert res["therapeuticIndexRatio"] > 20.0


def test_pkpd_overdose_triggers_toxic_cmax_breach() -> None:
    overdose = simulate_pkpd_dosing(
        target_id="egfr-kinase",
        ligand_id="osimertinib",
        dose_mg=240.0,
        bioavailability_f=0.75,
        half_life_h=16.0,
        vd_liters=250.0,
        dosing_interval_h=24.0,
        toxic_cmax_nm=1000.0,
    )
    assert overdose["toxicBreach"] is True
    assert overdose["dosingStatus"] == "TOXICITY_BREACH"
    assert overdose["cMaxNm"] > 1000.0
    assert overdose["timeAboveToxicH"] > 0.0


def test_pkpd_underdose_and_rapid_clearance_flag_subtherapeutic() -> None:
    under = simulate_pkpd_dosing(
        target_id="egfr-kinase",
        ligand_id="osimertinib",
        dose_mg=4.0,
        bioavailability_f=0.40,
        half_life_h=4.0,
        vd_liters=350.0,
        dosing_interval_h=24.0,
        ic50_nm=50.0,
        toxic_cmax_nm=1000.0,
    )
    assert under["toxicBreach"] is False
    assert under["dosingStatus"] == "SUBTHERAPEUTIC"
    assert under["timeAboveIc50Pct"] < 15.0
    assert under["cMaxNm"] < 50.0


def test_pkpd_linear_dose_proportionality_and_vd_inverse_scaling() -> None:
    base = simulate_pkpd_dosing("sars-mpro", "nirmatrelvir", dose_mg=100.0, vd_liters=200.0)
    dbl_dose = simulate_pkpd_dosing("sars-mpro", "nirmatrelvir", dose_mg=200.0, vd_liters=200.0)
    dbl_vd = simulate_pkpd_dosing("sars-mpro", "nirmatrelvir", dose_mg=100.0, vd_liters=400.0)

    assert math.isclose(dbl_dose["cMaxNm"], base["cMaxNm"] * 2.0, rel_tol=1e-3)
    assert math.isclose(dbl_dose["auc0ToEndNmH"], base["auc0ToEndNmH"] * 2.0, rel_tol=1e-3)
    assert math.isclose(dbl_vd["cMaxNm"], base["cMaxNm"] * 0.5, rel_tol=1e-3)
    assert math.isclose(dbl_vd["auc0ToEndNmH"], base["auc0ToEndNmH"] * 0.5, rel_tol=1e-3)


def test_pkpd_bid_split_dosing_reduces_cmax_and_raises_trough() -> None:
    qd = simulate_pkpd_dosing("kras-g12c", "sotorasib", dose_mg=120.0, dosing_interval_h=24.0, half_life_h=10.0)
    bid = simulate_pkpd_dosing("kras-g12c", "sotorasib", dose_mg=60.0, dosing_interval_h=12.0, half_life_h=10.0)

    assert len(qd["doseTimesH"]) == 3
    assert len(bid["doseTimesH"]) == 6
    assert bid["cMaxNm"] < qd["cMaxNm"]
    assert bid["cTroughEndNm"] > qd["cTroughEndNm"]


def test_pkpd_validation_errors() -> None:
    with pytest.raises(ValueError, match="dose_mg must be > 0"):
        simulate_pkpd_dosing(dose_mg=0.0)
    with pytest.raises(ValueError, match="bioavailability_f"):
        simulate_pkpd_dosing(bioavailability_f=1.5)
    with pytest.raises(ValueError, match="half_life_h"):
        simulate_pkpd_dosing(half_life_h=-2.0)
    with pytest.raises(ValueError, match="vd_liters"):
        simulate_pkpd_dosing(vd_liters=0.0)


# ---------------------------------------------------------------------------
# 9. v2.0 FastAPI Endpoint Integration Tests (/md/trajectory & /pkpd/simulate)
# ---------------------------------------------------------------------------


def test_api_md_trajectory_endpoint_physio_denat_and_error() -> None:
    r_phys = client.post(
        "/api/v1/md/trajectory",
        json={"target_id": "egfr-kinase", "ligand_id": "osimertinib", "temperature_k": 300.0},
    )
    assert r_phys.status_code == 200
    d_phys = r_phys.json()
    assert d_phys["stabilityClass"] == "THERMALLY_STABLE"
    assert d_phys["ligandUnbound"] is False
    assert len(d_phys["frames"]) == 51

    r_hot = client.post(
        "/api/v1/md/trajectory",
        json={"target_id": "egfr-kinase", "ligand_id": "osimertinib", "temperature_k": 340.0},
    )
    assert r_hot.status_code == 200
    d_hot = r_hot.json()
    assert d_hot["stabilityClass"] == "LIGAND_UNBOUND"
    assert d_hot["ligandUnbound"] is True
    assert d_hot["maxLigandRmsdA"] > 3.5

    r_err = client.post(
        "/api/v1/md/trajectory",
        json={"target_id": "unknown-target", "ligand_id": "osimertinib"},
    )
    assert r_err.status_code == 400


def test_api_pkpd_simulate_endpoint_window_toxic_and_error() -> None:
    r_ok = client.post(
        "/api/v1/pkpd/simulate",
        json={
            "target_id": "egfr-kinase",
            "ligand_id": "osimertinib",
            "dose_mg": 80.0,
            "bioavailability_f": 0.70,
            "half_life_h": 16.0,
            "vd_liters": 250.0,
            "dosing_interval_h": 24.0,
            "toxic_cmax_nm": 1000.0,
        },
    )
    assert r_ok.status_code == 200
    d_ok = r_ok.json()
    assert d_ok["dosingStatus"] == "THERAPEUTIC_WINDOW_LOCK"
    assert d_ok["toxicBreach"] is False
    assert len(d_ok["curve"]) == 145

    r_tox = client.post(
        "/api/v1/pkpd/simulate",
        json={
            "target_id": "egfr-kinase",
            "ligand_id": "osimertinib",
            "dose_mg": 260.0,
            "bioavailability_f": 0.80,
            "half_life_h": 16.0,
            "vd_liters": 220.0,
            "toxic_cmax_nm": 1000.0,
        },
    )
    assert r_tox.status_code == 200
    assert r_tox.json()["dosingStatus"] == "TOXICITY_BREACH"

    r_err = client.post(
        "/api/v1/pkpd/simulate",
        json={"target_id": "egfr-kinase", "ligand_id": "unknown-ligand"},
    )
    assert r_err.status_code == 400


# ---------------------------------------------------------------------------
# 10. v3.0 Inverse-Folding (ProteinMPNN-Style) & Biologic Developability Tests
# ---------------------------------------------------------------------------


def test_inverse_folding_temperature_monotonicity_entropy_and_recovery() -> None:
    temps = [0.10, 0.25, 0.50, 0.75, 1.00]
    for tid in TARGETS_SPEC:
        runs = [evaluate_inverse_folding(tid, sampling_temperature=t) for t in temps]
        entropies = [r["meanShannonEntropyBits"] for r in runs]
        recoveries = [r["sequenceRecoveryPct"] for r in runs]
        # Shannon entropy must strictly increase with sampling temperature T
        for i in range(len(entropies) - 1):
            assert entropies[i] < entropies[i + 1], f"{tid}: entropy not monotonic: {entropies}"
        # Descending Boltzmann CDF guarantees non-increasing recovery as T rises
        for i in range(len(recoveries) - 1):
            assert recoveries[i] >= recoveries[i + 1], f"{tid}: recovery increased with T: {recoveries}"
        assert recoveries[0] >= 90.0
        assert recoveries[-1] < 65.0
        assert entropies[-1] > 2.8


def test_inverse_folding_pocket_anchors_preserved_when_enabled() -> None:
    locked = evaluate_inverse_folding("egfr-kinase", sampling_temperature=1.00, preserve_pocket_anchors=True)
    for res in locked["residues"]:
        if res["isPocketAnchor"]:
            assert res["designedAa"] == res["wildTypeAa"]
            assert res["mutated"] is False

    unlocked = evaluate_inverse_folding("egfr-kinase", sampling_temperature=1.00, preserve_pocket_anchors=False)
    unlocked_mut_anchors = [r for r in unlocked["residues"] if r["isPocketAnchor"] and r["mutated"]]
    assert len(unlocked_mut_anchors) >= 1


def test_inverse_folding_thermostable_solubility_eliminates_aggregation_patches() -> None:
    for tid in ("egfr-kinase", "glp1r-agonist", "kras-g12c"):
        base = evaluate_inverse_folding(tid, sampling_temperature=0.25, optimize_surface_solubility=False)
        opt = evaluate_inverse_folding(tid, sampling_temperature=0.15, optimize_surface_solubility=True)
        assert base["wtAggregationResidueCount"] >= 2
        assert opt["aggregationResidueCount"] == 0
        assert opt["aggregationPatches"] == []
        assert opt["maxHydropathy7"] < AGGREGATION_KD_THRESHOLD
        assert opt["solubilityRiskGrade"] == "LOW_RISK_OPTIMAL"
        assert opt["developabilityScore"] > base["developabilityScore"]
        assert opt["sequenceRecoveryPct"] >= 85.0


def test_kyte_doolittle_hydropathy_window7_exact_values_and_patch_detection() -> None:
    res = evaluate_inverse_folding("kras-g12c", sampling_temperature=0.15, optimize_surface_solubility=False)
    # First 6 residues of KRAS G12C are LVVVGA (hydropathies: 3.8, 4.2, 4.2, 4.2, -0.4, 1.8)
    # Window at index 0 covers [0..3] => (3.8 + 4.2 + 4.2 + 4.2) / 4 = 4.100
    assert math.isclose(res["residues"][0]["wtHydropathy7"], 4.100, abs_tol=1e-3)
    assert res["wtAggregationResidueCount"] == 8
    assert len(res["wtAggregationPatches"]) >= 1
    assert res["wtAggregationPatches"][0]["startResSeq"] == 6
    assert res["wtAggregationPatches"][0]["peakHydropathy"] >= 4.0


def test_henderson_hasselbalch_net_charge_and_pi_acidic_basic_peptides() -> None:
    pi_acidic = compute_isoelectric_point("DDDDDD")
    pi_basic = compute_isoelectric_point("KKKKKK")
    assert pi_acidic < 3.5
    assert pi_basic > 10.5

    # Exact zero net charge at pH == pI
    assert abs(compute_net_charge("DDDDDD", pi_acidic)) < 1e-2
    assert abs(compute_net_charge("KKKKKK", pi_basic)) < 1e-2

    # At physiological pH 7.4: poly-Asp is strongly negative, poly-Lys is strongly positive
    assert compute_net_charge("DDDDDD", 7.4) < -5.5
    assert compute_net_charge("KKKKKK", 7.4) > 5.5


def test_henderson_hasselbalch_net_charge_strictly_monotonic_in_ph() -> None:
    struct = generate_protein_structure("egfr-kinase")
    seq = "".join(r["aa"] for r in struct["residues"])
    phs = [2.0, 4.5, 7.4, 9.5, 12.5]
    charges = [compute_net_charge(seq, p) for p in phs]
    for i in range(len(charges) - 1):
        assert charges[i] > charges[i + 1]


def test_inverse_folding_fasta_export_compliance() -> None:
    res = evaluate_inverse_folding("glp1r-agonist", sampling_temperature=0.15, optimize_surface_solubility=True)
    lines = res["fastaText"].strip().splitlines()
    assert len(lines) == 4
    assert lines[0].startswith(">6X18_WT|glp1r-agonist")
    assert lines[1] == res["wildTypeSequence"]
    assert lines[2].startswith(">6X18_THERMOSTABLE_SOLUBLE|T=0.15")
    assert lines[3] == res["designedSequence"]
    assert len(lines[1]) == len(lines[3]) == res["residueCount"]


def test_inverse_folding_determinism_and_seed_variation() -> None:
    a = evaluate_inverse_folding("egfr-kinase", sampling_temperature=0.80, design_seed=42)
    b = evaluate_inverse_folding("egfr-kinase", sampling_temperature=0.80, design_seed=42)
    c = evaluate_inverse_folding("egfr-kinase", sampling_temperature=0.80, design_seed=99)
    assert a == b
    assert a["designedSequence"] != c["designedSequence"]


def test_inverse_folding_perplexity_equals_two_pow_entropy() -> None:
    res = evaluate_inverse_folding("sars-mpro", sampling_temperature=0.55)
    expected_perp = 2.0 ** res["meanShannonEntropyBits"]
    assert math.isclose(res["perplexity"], expected_perp, rel_tol=1e-3)


def test_inverse_folding_validation_errors() -> None:
    with pytest.raises(ValueError, match="Unknown target_id"):
        evaluate_inverse_folding("not-a-target")
    with pytest.raises(ValueError, match="sampling_temperature"):
        evaluate_inverse_folding("egfr-kinase", sampling_temperature=0.05)
    with pytest.raises(ValueError, match="sampling_temperature"):
        evaluate_inverse_folding("egfr-kinase", sampling_temperature=1.25)


def test_inverse_folding_all_targets_residue_telemetry_integrity() -> None:
    max_bits = math.log2(20)
    for tid in TARGETS_SPEC:
        res = evaluate_inverse_folding(tid, sampling_temperature=0.45)
        assert len(res["residues"]) == res["residueCount"]
        diff_cnt = sum(1 for a, b in zip(res["wildTypeSequence"], res["designedSequence"]) if a != b)
        assert diff_cnt == res["mutationCount"]
        for entry in res["residues"]:
            assert 0.0 <= entry["shannonEntropyBits"] <= max_bits + 1e-3
            assert 0.0 < entry["chosenProbability"] <= 1.0


def test_api_design_inverse_fold_endpoint_default_and_optimized() -> None:
    r_base = client.post(
        "/api/v1/design/inverse-fold",
        json={"target_id": "kras-g12c", "sampling_temperature": 0.25, "optimize_surface_solubility": False},
    )
    assert r_base.status_code == 200
    d_base = r_base.json()
    assert d_base["pdbId"] == "6OIM"
    assert d_base["wtAggregationResidueCount"] == 8

    r_opt = client.post(
        "/api/v1/design/inverse-fold",
        json={"target_id": "kras-g12c", "sampling_temperature": 0.15, "optimize_surface_solubility": True},
    )
    assert r_opt.status_code == 200
    d_opt = r_opt.json()
    assert d_opt["aggregationResidueCount"] == 0
    assert d_opt["solubilityRiskGrade"] == "LOW_RISK_OPTIMAL"
    assert ">6OIM_THERMOSTABLE_SOLUBLE" in d_opt["fastaText"]


def test_api_design_inverse_fold_endpoint_high_temp_and_errors() -> None:
    r_hi = client.post(
        "/api/v1/design/inverse-fold",
        json={"target_id": "egfr-kinase", "sampling_temperature": 0.95},
    )
    assert r_hi.status_code == 200
    assert r_hi.json()["meanShannonEntropyBits"] > 2.8

    r_bad_target = client.post(
        "/api/v1/design/inverse-fold",
        json={"target_id": "nonexistent", "sampling_temperature": 0.25},
    )
    assert r_bad_target.status_code == 400

    r_bad_temp = client.post(
        "/api/v1/design/inverse-fold",
        json={"target_id": "egfr-kinase", "sampling_temperature": 2.5},
    )
    assert r_bad_temp.status_code == 422


def test_api_openapi_schema_exposes_v3_inverse_fold_route() -> None:
    r = client.get("/openapi.json")
    assert r.status_code == 200
    schema = r.json()
    assert schema["info"]["version"] == "3.0.0"
    assert "/api/v1/design/inverse-fold" in schema["paths"]
    assert "/api/v1/md/trajectory" in schema["paths"]
    assert "/api/v1/pkpd/simulate" in schema["paths"]
    assert "/api/v1/protein/metrics" in schema["paths"]


# ---------------------------------------------------------------------------
# 6. Shared Golden Vectors Parity (Wave 11 FE <-> FastAPI Exact Lock)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("case", GOLDEN_VECTORS["ramachandranCases"])
def test_golden_ramachandran_dihedral_classification(case: dict) -> None:
    res = classify_ramachandran(case["phi"], case["psi"], case["aa"])
    assert res["classification"] == case["classification"]
    assert res["zone"] == case["zone"]
    assert res["energyKcalMol"] == pytest.approx(case["energyKcalMol"], abs=1e-3)


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["structuralMetrics"])
def test_golden_structural_metrics_tm_score_and_hydrophobic_sasa(vec: dict) -> None:
    mut_seq = 790 if vec["activeMutationCode"] == "T790M" else None
    mut_aa = "M" if vec["activeMutationCode"] == "T790M" else None
    res = compute_structural_metrics(vec["targetId"], mut_seq, mut_aa)
    assert res["helixMeanCaDistA"] == pytest.approx(vec["helixMeanCaDistA"], abs=1e-3)
    assert res["sheetMeanCaDistA"] == pytest.approx(vec["sheetMeanCaDistA"], abs=1e-3)
    assert 3.78 <= res["helixMeanCaDistA"] <= 3.88
    if res["sheetMeanCaDistA"] > 0:
        assert 3.70 <= res["sheetMeanCaDistA"] <= 3.82
    assert res["ramachandranFavoredPct"] >= 80.0
    assert res["tmScore"] == pytest.approx(vec["tmScore"], abs=1e-4)
    assert 0.5 < res["tmScore"] <= 1.0
    assert res["totalSasaA2"] == pytest.approx(vec["totalSasaA2"], abs=0.05)
    assert res["hydrophobicSasaA2"] == pytest.approx(vec["hydrophobicSasaA2"], abs=0.05)
    assert res["polarSasaA2"] == pytest.approx(vec["polarSasaA2"], abs=0.05)
    assert res["buriedHydrophobicCoreA2"] == pytest.approx(vec["buriedHydrophobicCoreA2"], abs=0.05)
    assert res["hydrophobicCoreBurialPct"] == pytest.approx(vec["hydrophobicCoreBurialPct"], abs=0.05)
    assert res["totalSasaA2"] == pytest.approx(res["hydrophobicSasaA2"] + res["polarSasaA2"], abs=0.05)


@pytest.mark.parametrize("probe", GOLDEN_VECTORS["apbsProbes"])
def test_golden_apbs_electrostatic_potential_probes(probe: dict) -> None:
    val = evaluate_apbs_potential(
        probe["targetId"],
        probe["x"],
        probe["y"],
        probe["z"],
        probe["ph"],
        0.15,
        probe["mutationResSeq"],
        probe["mutantAa"],
    )
    assert val == pytest.approx(probe["potentialKtE"], abs=1e-3)
    assert -12.0 <= val <= 12.0


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["dockingVectors"])
def test_golden_docking_lj_coulomb_hbond_and_mutations(vec: dict) -> None:
    res = evaluate_docking(
        vec["targetId"],
        vec["ligandId"],
        vec["offsetX"],
        vec["offsetY"],
        vec["offsetZ"],
        vec["torsionDeg"],
        vec["temperatureK"],
        vec["ph"],
        vec["mutationResSeq"],
        vec["mutantAa"],
    )
    assert res["deltaGKcalMol"] == pytest.approx(vec["deltaGKcalMol"], abs=1e-3)
    assert res["kdNm"] == pytest.approx(vec["kdNm"], rel=1e-3, abs=1e-3)
    assert res["pKd"] == pytest.approx(vec["pKd"], abs=1e-3)
    assert res["bindingState"] == vec["bindingState"]
    assert res["hbondCount"] == vec["hbondCount"]
    assert res["clashCount"] == vec["clashCount"]
    assert res["minAtomDistance"] == pytest.approx(vec["minAtomDistance"], abs=1e-3)
    for k, expected in vec["energyBreakdown"].items():
        assert res["energyBreakdown"][k] == pytest.approx(expected, abs=1e-3)


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["gibbsVectors"])
def test_golden_gibbs_thermodynamics_identity(vec: dict) -> None:
    kd, pkd = delta_g_to_kd_nm(vec["deltaGKcalMol"], vec["temperatureK"])
    assert kd == pytest.approx(vec["kdNm"], rel=1e-4, abs=1e-4)
    assert pkd == pytest.approx(vec["pKd"], abs=1e-3)
    rt = R_KCAL_MOL_K * vec["temperatureK"]
    expected_pkd = -vec["deltaGKcalMol"] / (rt * math.log(10.0))
    assert pkd == pytest.approx(expected_pkd, abs=1e-3)


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["mutationVectors"])
def test_golden_clinical_resistance_mutations(vec: dict) -> None:
    m = scan_point_mutation(vec["targetId"], vec["resSeq"], vec["mutantAa"])
    assert m["mutationCode"] == vec["mutationCode"]
    assert m["deltaDeltaGFold"] == pytest.approx(vec["deltaDeltaGFold"], abs=1e-3)
    assert m["deltaDeltaGBind"] == pytest.approx(vec["deltaDeltaGBind"], abs=1e-3)
    assert m["foldChangeKd"] == pytest.approx(vec["foldChangeKd"], rel=1e-3, abs=1e-2)
    assert m["classification"] == vec["classification"]
    if vec["mutationCode"] in ("T790M", "E166V", "Y96D"):
        assert m["deltaDeltaGBind"] > 0.0
        assert m["foldChangeKd"] > 1.0


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["admetVectors"])
def test_golden_lipinski_and_bickerton_qed(vec: dict) -> None:
    lig = LIGANDS_SPEC[vec["ligandId"]]
    ad = evaluate_admet_lipinski(
        lig["molecularWeight"],
        lig["logP"],
        lig["hBondDonors"],
        lig["hBondAcceptors"],
        lig["tpsa"],
        lig["rotatableBonds"],
        lig["aromaticRings"],
        lig["structuralAlerts"],
        lig["name"],
    )
    assert ad["lipinskiViolations"] == vec["lipinskiViolations"]
    assert ad["lipinskiPass"] is vec["lipinskiPass"]
    assert ad["qedScore"] == pytest.approx(vec["qedScore"], abs=1e-3)
    assert 0.0 <= ad["qedScore"] <= 1.0
    assert ad["bbbPermeability"] == vec["bbbPermeability"]


@pytest.mark.parametrize("vec", GOLDEN_VECTORS["pdbExportVectors"])
def test_golden_pdb_fixed_column_serialization(vec: dict) -> None:
    pdb = export_pdb(vec["targetId"], vec["ligandId"])
    lines = [ln for ln in pdb.splitlines() if ln.strip()]
    atom_lines = [ln for ln in lines if ln.startswith("ATOM  ")]
    het_lines = [ln for ln in lines if ln.startswith("HETATM")]
    conect_lines = [ln for ln in lines if ln.startswith("CONECT")]
    assert len(atom_lines) == vec["atomCount"]
    assert len(het_lines) == vec["hetatmCount"]
    assert len(conect_lines) == vec["conectCount"]
    assert atom_lines[0] == vec["firstAtomLine"]
    assert het_lines[0] == vec["firstHetatmLine"]


def test_api_structural_metrics_and_live_mutation_docking_endpoints() -> None:
    r_wt = client.get("/api/v1/protein/metrics", params={"target_id": "egfr-kinase", "ph": 7.4})
    assert r_wt.status_code == 200
    d_wt = r_wt.json()
    assert 0.8 < d_wt["tmScore"] < 1.0
    assert d_wt["totalSasaA2"] > 3000.0
    assert "pocketApbsPotentialKtE" in d_wt

    r_mut = client.post(
        "/api/v1/docking/evaluate",
        json={
            "target_id": "egfr-kinase",
            "ligand_id": "osimertinib",
            "mutation_res_seq": 790,
            "mutant_aa": "M",
        },
    )
    assert r_mut.status_code == 200
    d_mut = r_mut.json()
    assert d_mut["activeMutationCode"] == "T790M"
    assert d_mut["bindingState"] == "STERIC_CLASH"
    assert d_mut["clashCount"] >= 1
    assert d_mut["energyBreakdown"]["resistancePenaltyKcalMol"] > 1.0


def test_titrated_charge_henderson_hasselbalch_bounds() -> None:
    assert residue_titrated_charge("D", 7.4) < -0.99
    assert residue_titrated_charge("K", 7.4) > 0.99
    assert residue_titrated_charge("H", 5.0) > residue_titrated_charge("H", 8.0)
    assert residue_titrated_charge("A", 7.4) == 0.0


def test_per_residue_3d_euclidean_hbonds_distinct_and_mutation_responsive() -> None:
    wt = evaluate_docking("egfr-kinase", "osimertinib")
    by_seq = {h["residueSeq"]: h for h in wt["hbonds"]}
    assert {790, 793, 745}.issubset(by_seq.keys())

    dists = [round(by_seq[s]["distance"], 2) for s in (790, 793, 745)]
    energies = [round(by_seq[s]["energyKcalMol"], 2) for s in (790, 793, 745)]
    assert len(set(dists)) == 3
    assert len(set(energies)) == 3
    for s in (790, 793, 745):
        hb = by_seq[s]
        euclid = _dist(hb["startPos"], hb["endPos"])
        assert hb["distance"] == pytest.approx(euclid, abs=1e-3)
        assert 2.50 <= hb["distance"] <= 3.30
        assert -2.75 <= hb["energyKcalMol"] <= -1.50

    l858r = evaluate_docking("egfr-kinase", "osimertinib", mutation_res_seq=858, mutant_aa="R")
    c795s = evaluate_docking("egfr-kinase", "osimertinib", mutation_res_seq=795, mutant_aa="S")
    by_l858r = {h["residueSeq"]: h for h in l858r["hbonds"]}
    by_c795s = {h["residueSeq"]: h for h in c795s["hbonds"]}
    assert by_l858r[790]["distance"] != by_seq[790]["distance"]
    assert by_c795s[795]["distance"] != by_seq[795]["distance"]

