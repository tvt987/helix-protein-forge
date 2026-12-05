"""FastAPI service exposing Helix Protein Forge structural biology, docking,
mutation stability scanning, Lipinski/ADMET scoring, and PDB/mmCIF coordinate export.
"""

from __future__ import annotations

from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.protein_physics import (
    MD_PHYSIO_TEMP_K,
    T_STD_K,
    compute_structural_metrics,
    evaluate_admet_lipinski,
    evaluate_apbs_potential,
    evaluate_docking,
    evaluate_inverse_folding,
    export_mmcif,
    export_pdb,
    generate_protein_structure,
    list_ligands,
    list_targets,
    scan_deep_mutational,
    scan_point_mutation,
    simulate_md_trajectory,
    simulate_pkpd_dosing,
)

app = FastAPI(
    title="Helix Protein Forge Biophysics Engine",
    version="3.0.0",
    description="Computational Structural Biology, De-Novo Protein Folding pLDDT, Molecular Docking, Mutation ddG, Lipinski ADMET, 100 ns MD RMSD/MM-GBSA, 1-Compartment PK/PD, and ProteinMPNN Inverse Folding API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class DockingRequest(BaseModel):
    target_id: str = Field(default="egfr-kinase", description="Curated therapeutic target identifier")
    ligand_id: str = Field(default="osimertinib", description="Small-molecule ligand identifier")
    offset_x: float = Field(default=0.0, ge=-5.0, le=5.0)
    offset_y: float = Field(default=0.0, ge=-5.0, le=5.0)
    offset_z: float = Field(default=0.0, ge=-5.0, le=5.0)
    torsion_deg: float = Field(default=0.0, ge=-180.0, le=180.0)
    temperature_k: float = Field(default=T_STD_K, ge=250.0, le=360.0)
    ph: float = Field(default=7.4, ge=4.0, le=10.0)
    mutation_res_seq: int | None = Field(default=None, ge=1)
    mutant_aa: str | None = Field(default=None, min_length=1, max_length=1)


class MutationScanRequest(BaseModel):
    target_id: str = Field(default="egfr-kinase")
    res_seq: int = Field(default=790, ge=1)
    mutant_aa: str | None = Field(default=None, min_length=1, max_length=1)
    include_deep_scan: bool = Field(default=False)


class AdmetRequest(BaseModel):
    compound_name: str = Field(default="Custom Candidate")
    molecular_weight: float = Field(..., gt=0.0, le=2500.0)
    log_p: float = Field(..., ge=-6.0, le=12.0)
    hbond_donors: int = Field(..., ge=0, le=30)
    hbond_acceptors: int = Field(..., ge=0, le=40)
    tpsa: float = Field(..., ge=0.0, le=500.0)
    rotatable_bonds: int = Field(default=5, ge=0, le=40)
    aromatic_rings: int = Field(default=2, ge=0, le=15)
    structural_alerts: int = Field(default=0, ge=0, le=10)


class ExportRequest(DockingRequest):
    format: Literal["pdb", "mmcif"] = Field(default="pdb")


class MdTrajectoryRequest(BaseModel):
    target_id: str = Field(default="egfr-kinase")
    ligand_id: str = Field(default="osimertinib")
    temperature_k: float = Field(default=MD_PHYSIO_TEMP_K, ge=260.0, le=380.0)
    duration_ns: float = Field(default=100.0, ge=10.0, le=200.0)
    steps: int = Field(default=51, ge=5, le=201)
    solvent_ionic_strength_m: float = Field(default=0.15, ge=0.0, le=0.6)
    offset_x: float = Field(default=0.0, ge=-5.0, le=5.0)
    offset_y: float = Field(default=0.0, ge=-5.0, le=5.0)
    offset_z: float = Field(default=0.0, ge=-5.0, le=5.0)
    torsion_deg: float = Field(default=0.0, ge=-180.0, le=180.0)
    ph: float = Field(default=7.4, ge=4.0, le=10.0)


class PkpdSimulateRequest(BaseModel):
    target_id: str = Field(default="egfr-kinase")
    ligand_id: str = Field(default="osimertinib")
    dose_mg: float = Field(default=80.0, gt=0.0, le=5000.0)
    bioavailability_f: float = Field(default=0.70, gt=0.0, le=1.0)
    half_life_h: float = Field(default=16.0, gt=0.0, le=240.0)
    vd_liters: float = Field(default=250.0, gt=0.0, le=5000.0)
    dosing_interval_h: float = Field(default=24.0, ge=4.0, le=168.0)
    ka_per_h: float = Field(default=1.20, gt=0.0, le=10.0)
    duration_h: float = Field(default=72.0, ge=12.0, le=168.0)
    ic50_nm: float | None = Field(default=None, gt=0.0, le=100000.0)
    toxic_cmax_nm: float = Field(default=1000.0, gt=0.0, le=100000.0)
    steps: int = Field(default=145, ge=10, le=400)


class InverseFoldRequest(BaseModel):
    target_id: str = Field(default="egfr-kinase")
    sampling_temperature: float = Field(default=0.25, ge=0.10, le=1.00)
    optimize_surface_solubility: bool = Field(default=False)
    preserve_pocket_anchors: bool = Field(default=True)
    design_seed: int = Field(default=42, ge=0, le=100000)


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "helix-biophysics-engine",
        "version": "3.0.0",
        "targetsLoaded": len(list_targets()),
        "ligandsLoaded": len(list_ligands()),
    }


@app.get("/api/v1/protein/targets")
def get_targets() -> dict[str, Any]:
    return {"targets": list_targets(), "ligands": list_ligands()}


@app.get("/api/v1/protein/structure")
def get_protein_structure(
    target_id: str = Query(default="egfr-kinase", description="Therapeutic protein target ID"),
) -> dict[str, Any]:
    try:
        return generate_protein_structure(target_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/docking/evaluate")
def post_docking_evaluate(req: DockingRequest) -> dict[str, Any]:
    try:
        return evaluate_docking(
            target_id=req.target_id,
            ligand_id=req.ligand_id,
            offset_x=req.offset_x,
            offset_y=req.offset_y,
            offset_z=req.offset_z,
            torsion_deg=req.torsion_deg,
            temperature_k=req.temperature_k,
            ph=req.ph,
            mutation_res_seq=req.mutation_res_seq,
            mutant_aa=req.mutant_aa,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/v1/protein/metrics")
def get_structural_metrics(
    target_id: str = Query(default="egfr-kinase"),
    mutation_res_seq: int | None = Query(default=None, ge=1),
    mutant_aa: str | None = Query(default=None, min_length=1, max_length=1),
    ph: float = Query(default=7.4, ge=4.0, le=10.0),
) -> dict[str, Any]:
    try:
        metrics = compute_structural_metrics(target_id, mutation_res_seq, mutant_aa)
        metrics["pocketApbsPotentialKtE"] = evaluate_apbs_potential(
            target_id, 0.0, 0.0, 0.0, ph, 0.15, mutation_res_seq, mutant_aa
        )
        return metrics
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/mutation/scan")
def post_mutation_scan(req: MutationScanRequest) -> dict[str, Any]:
    try:
        result: dict[str, Any] = {}
        if req.mutant_aa is not None:
            result["pointMutation"] = scan_point_mutation(req.target_id, req.res_seq, req.mutant_aa)
        if req.include_deep_scan or req.mutant_aa is None:
            result["deepMutationalScan"] = scan_deep_mutational(req.target_id, req.res_seq)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/admet/lipinski")
def post_admet_lipinski(req: AdmetRequest) -> dict[str, Any]:
    return evaluate_admet_lipinski(
        molecular_weight=req.molecular_weight,
        log_p=req.log_p,
        hbond_donors=req.hbond_donors,
        hbond_acceptors=req.hbond_acceptors,
        tpsa=req.tpsa,
        rotatable_bonds=req.rotatable_bonds,
        aromatic_rings=req.aromatic_rings,
        structural_alerts=req.structural_alerts,
        compound_name=req.compound_name,
    )


@app.post("/api/v1/export/structure", response_class=PlainTextResponse)
def post_export_structure(req: ExportRequest) -> str:
    try:
        if req.format == "mmcif":
            return export_mmcif(
                target_id=req.target_id,
                ligand_id=req.ligand_id,
                offset_x=req.offset_x,
                offset_y=req.offset_y,
                offset_z=req.offset_z,
                torsion_deg=req.torsion_deg,
                temperature_k=req.temperature_k,
                ph=req.ph,
            )
        return export_pdb(
            target_id=req.target_id,
            ligand_id=req.ligand_id,
            offset_x=req.offset_x,
            offset_y=req.offset_y,
            offset_z=req.offset_z,
            torsion_deg=req.torsion_deg,
            temperature_k=req.temperature_k,
            ph=req.ph,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/md/trajectory")
def post_md_trajectory(req: MdTrajectoryRequest) -> dict[str, Any]:
    try:
        return simulate_md_trajectory(
            target_id=req.target_id,
            ligand_id=req.ligand_id,
            temperature_k=req.temperature_k,
            duration_ns=req.duration_ns,
            steps=req.steps,
            solvent_ionic_strength_m=req.solvent_ionic_strength_m,
            offset_x=req.offset_x,
            offset_y=req.offset_y,
            offset_z=req.offset_z,
            torsion_deg=req.torsion_deg,
            ph=req.ph,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/pkpd/simulate")
def post_pkpd_simulate(req: PkpdSimulateRequest) -> dict[str, Any]:
    try:
        return simulate_pkpd_dosing(
            target_id=req.target_id,
            ligand_id=req.ligand_id,
            dose_mg=req.dose_mg,
            bioavailability_f=req.bioavailability_f,
            half_life_h=req.half_life_h,
            vd_liters=req.vd_liters,
            dosing_interval_h=req.dosing_interval_h,
            ka_per_h=req.ka_per_h,
            duration_h=req.duration_h,
            ic50_nm=req.ic50_nm,
            toxic_cmax_nm=req.toxic_cmax_nm,
            steps=req.steps,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/design/inverse-fold")
def post_design_inverse_fold(req: InverseFoldRequest) -> dict[str, Any]:
    try:
        return evaluate_inverse_folding(
            target_id=req.target_id,
            sampling_temperature=req.sampling_temperature,
            optimize_surface_solubility=req.optimize_surface_solubility,
            preserve_pocket_anchors=req.preserve_pocket_anchors,
            design_seed=req.design_seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
