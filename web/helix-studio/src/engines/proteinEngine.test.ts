import { describe, expect, it } from "vitest";
import goldenVectors from "../../../../tests/golden_vectors.json";
import indexHtmlRaw from "../../index.html?raw";
import appTsxRaw from "../App.tsx?raw";
import deepWbRaw from "../components/DeepBiophysicsWorkbench.tsx?raw";
import stageRuntimeRaw from "../graphics/studioStageRuntime.ts?raw";
import cryoSceneRaw from "../scene/HelixCryoScene.ts?raw";
import { TRANSLATIONS } from "../i18n/translations";
import {
  AGGREGATION_KD_THRESHOLD,
  LIGANDS_SPEC,
  MD_DENAT_TEMP_K,
  MD_PHYSIO_TEMP_K,
  MD_UNBINDING_RMSD_A,
  R_KCAL_MOL_K,
  T_STD_K,
  TARGETS_SPEC,
  applyPointMutationToStructure,
  classifyRamachandran,
  computeIsoelectricPoint,
  computeNetCharge,
  computeStructuralMetrics,
  deltaGToKdNm,
  evaluateAdmetLipinski,
  evaluateApbsPotential,
  evaluateDocking,
  evaluateInverseFolding,
  exportMmCif,
  exportPdb,
  generateProteinStructure,
  listLigands,
  listTargets,
  normalizeAngle,
  plddtToHexColor,
  residueTitratedCharge,
  scanDeepMutational,
  scanPointMutation,
  simulateMdTrajectory,
  simulatePkpdDosing,
} from "./proteinEngine";

const SOURCE_FILES_RAW = import.meta.glob(
  ["../App.tsx", "../main.tsx", "../components/*.tsx", "../engines/proteinEngine.ts", "../i18n/*.ts"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

function dist3d(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

describe("Protein Folding Parametric Backbone & pLDDT Engine", () => {
  it("generates canonical Alpha-Helix geometry (3.6 res/turn, 1.5 A rise, phi=-57, psi=-47)", () => {
    const struct = generateProteinStructure("egfr-kinase");
    const helix = struct.residues.filter((res) => res.segmentName === "Alpha-C Helix");
    expect(helix).toHaveLength(11);

    for (let i = 0; i < helix.length - 1; i++) {
      const d = dist3d(helix[i], helix[i + 1]);
      expect(d).toBeGreaterThanOrEqual(3.7);
      expect(d).toBeLessThanOrEqual(3.95);
    }

    const pitch4 = dist3d(helix[0], helix[4]);
    expect(pitch4).toBeGreaterThanOrEqual(5.7);
    expect(pitch4).toBeLessThanOrEqual(6.5);

    for (const res of helix) {
      expect(res.phi).toBeGreaterThanOrEqual(-65);
      expect(res.phi).toBeLessThanOrEqual(-49);
      expect(res.psi).toBeGreaterThanOrEqual(-55);
      expect(res.psi).toBeLessThanOrEqual(-39);
      expect(res.ramachandran).toBe("FAVORED");
    }
  });

  it("generates canonical Beta-Sheet geometry (phi=-139, psi=+135, pleated CA-CA ~3.76 A)", () => {
    const struct = generateProteinStructure("egfr-kinase");
    const sheet = struct.residues.filter((res) => res.segmentName === "Beta-1 N-Lobe");
    expect(sheet).toHaveLength(6);

    for (let i = 0; i < sheet.length - 1; i++) {
      const d = dist3d(sheet[i], sheet[i + 1]);
      expect(d).toBeGreaterThanOrEqual(3.6);
      expect(d).toBeLessThanOrEqual(3.95);
    }

    for (const res of sheet) {
      expect(res.phi).toBeGreaterThanOrEqual(-150);
      expect(res.phi).toBeLessThanOrEqual(-128);
      expect(res.psi).toBeGreaterThanOrEqual(124);
      expect(res.psi).toBeLessThanOrEqual(146);
      expect(res.ramachandran).toBe("FAVORED");
    }
  });

  it("assigns higher pLDDT confidence to helices/sheets than disordered flexible loops", () => {
    const struct = generateProteinStructure("kras-g12c");
    const helices = struct.residues.filter((r) => r.secondaryStructure === "HELIX");
    const loops = struct.residues.filter((r) => r.secondaryStructure === "LOOP");
    const avgHelix = helices.reduce((a, b) => a + b.plddt, 0) / helices.length;
    const avgLoop = loops.reduce((a, b) => a + b.plddt, 0) / loops.length;

    expect(avgHelix).toBeGreaterThan(90);
    expect(avgLoop).toBeLessThan(75);
    expect(avgHelix).toBeGreaterThan(avgLoop);
    expect(struct.residues.every((r) => r.plddt >= 0 && r.plddt <= 100)).toBe(true);
  });

  it("maps AlphaFold pLDDT spectrum colors accurately", () => {
    expect(plddtToHexColor(95)).toBe("#1D4ED8");
    expect(plddtToHexColor(82)).toBe("#0EA5E9");
    expect(plddtToHexColor(62)).toBe("#F59E0B");
    expect(plddtToHexColor(41)).toBe("#EA580C");
  });

  it("matches exact Python engine parity for all 4 curated therapeutic targets", () => {
    expect(listTargets()).toHaveLength(4);
    expect(listLigands()).toHaveLength(5);

    const egfr = generateProteinStructure("egfr-kinase");
    const sars = generateProteinStructure("sars-mpro");
    const glp1r = generateProteinStructure("glp1r-agonist");
    const kras = generateProteinStructure("kras-g12c");

    expect(egfr.meanPlddt).toBeCloseTo(81.01, 2);
    expect(sars.meanPlddt).toBeCloseTo(82.58, 2);
    expect(glp1r.meanPlddt).toBeCloseTo(84.28, 2);
    expect(kras.meanPlddt).toBeCloseTo(80.58, 2);
  });

  it("throws on unknown protein target ID", () => {
    expect(() => generateProteinStructure("invalid-target")).toThrow("Unknown target_id");
  });
});

describe("Ramachandran (phi, psi) Steric Classifier", () => {
  it("normalizes arbitrary dihedral angles cleanly into [-180, 180]", () => {
    expect(normalizeAngle(190)).toBe(-170);
    expect(normalizeAngle(-200)).toBe(160);
    expect(normalizeAngle(180)).toBe(180);
  });

  it("classifies right-handed alpha, beta-sheet, PPII, and left-handed alpha as FAVORED", () => {
    expect(classifyRamachandran(-57, -47, "A")).toMatchObject({ classification: "FAVORED", zone: "ALPHA_R" });
    expect(classifyRamachandran(-139, 135, "V")).toMatchObject({ classification: "FAVORED", zone: "BETA" });
    expect(classifyRamachandran(-70, 145, "P")).toMatchObject({ classification: "FAVORED", zone: "PPII" });
    expect(classifyRamachandran(58, 42, "N")).toMatchObject({ classification: "FAVORED", zone: "ALPHA_L" });
  });

  it("recognizes alpha-beta bridge and Glycine symmetric allowed region", () => {
    expect(classifyRamachandran(-80, 12, "A").classification).toBe("ALLOWED");
    expect(classifyRamachandran(85, -145, "A").classification).toBe("OUTLIER");
    expect(classifyRamachandran(85, -145, "G")).toMatchObject({
      classification: "ALLOWED",
      zone: "GLY_SYMMETRIC",
    });
  });

  it("flags sterically forbidden conformations as OUTLIER with positive penalty energy", () => {
    const out = classifyRamachandran(120, -60, "L");
    expect(out.classification).toBe("OUTLIER");
    expect(out.zone).toBe("FORBIDDEN");
    expect(out.energyKcalMol).toBeGreaterThan(2.0);
  });
});

describe("Vina-Inspired Molecular Docking & Thermodynamic Affinity", () => {
  it("computes exact Gibbs free energy Kd (nM) and pKd at 298.15 K", () => {
    const dg = -11.4;
    const { kdNm, pKd } = deltaGToKdNm(dg, T_STD_K);
    const expectedKdNm = Math.exp(dg / (R_KCAL_MOL_K * T_STD_K)) * 1e9;
    const expectedPKd = -Math.log10(expectedKdNm * 1e-9);
    expect(kdNm).toBeCloseTo(expectedKdNm, 3);
    expect(pKd).toBeCloseTo(expectedPKd, 3);
    expect(kdNm).toBeGreaterThan(4.0);
    expect(kdNm).toBeLessThan(4.8);
  });

  it("achieves exact Python parity nanomolar lock on all 4 native drug complexes", () => {
    const dEgfr = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib" });
    const dSars = evaluateDocking({ targetId: "sars-mpro", ligandId: "nirmatrelvir" });
    const dGlp = evaluateDocking({ targetId: "glp1r-agonist", ligandId: "orforglipron" });
    const dKras = evaluateDocking({ targetId: "kras-g12c", ligandId: "sotorasib" });

    expect(dEgfr.deltaGKcalMol).toBeCloseTo(-12.308, 2);
    expect(dSars.deltaGKcalMol).toBeCloseTo(-12.588, 2);
    expect(dGlp.deltaGKcalMol).toBeCloseTo(-12.421, 2);
    expect(dKras.deltaGKcalMol).toBeCloseTo(-13.71, 2);

    for (const d of [dEgfr, dSars, dGlp, dKras]) {
      expect(d.bindingState).toBe("NANOMOLAR_LOCK");
      expect(d.clashCount).toBe(0);
      expect(d.hbondCount).toBe(5);
      expect(d.kdNm).toBeLessThan(5.0);
    }
  });

  it("triggers steric clash crimson regime when ligand is pushed into pocket walls", () => {
    const opt = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", offsetX: 0 });
    const clash = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", offsetX: 1.8 });
    const severe = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", offsetX: 2.2 });

    expect(opt.clashCount).toBe(0);
    expect(clash.bindingState).toBe("STERIC_CLASH");
    expect(clash.clashCount).toBeGreaterThanOrEqual(2);
    expect(clash.deltaGKcalMol).toBeCloseTo(8.031, 2);
    expect(severe.energyBreakdown.clashPenaltyKcalMol).toBeGreaterThan(
      clash.energyBreakdown.clashPenaltyKcalMol,
    );
  });

  it("breaks directional hydrogen bonds when ligand is translated beyond 3.5 A", () => {
    const pulled = evaluateDocking({
      targetId: "sars-mpro",
      ligandId: "nirmatrelvir",
      offsetZ: 4.2,
    });
    expect(pulled.hbondCount).toBe(0);
    expect(pulled.energyBreakdown.hbondKcalMol).toBe(0);
    expect(pulled.deltaGKcalMol).toBeGreaterThan(-2.5);
  });

  it("penalizes conformational torsion misalignment", () => {
    const aligned = evaluateDocking({ targetId: "kras-g12c", ligandId: "sotorasib", torsionDeg: 0 });
    const rotated = evaluateDocking({ targetId: "kras-g12c", ligandId: "sotorasib", torsionDeg: 90 });
    expect(rotated.deltaGKcalMol).toBeGreaterThan(aligned.deltaGKcalMol + 3.0);
  });

  it("responds physically to pH ionization shifts and temperature torsional entropy", () => {
    const ref = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", ph: 7.4, temperatureK: 298.15 });
    const lowPh = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", ph: 5.0, temperatureK: 298.15 });
    const highTemp = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", ph: 7.4, temperatureK: 325.15 });
    expect(lowPh.deltaGKcalMol).not.toBe(ref.deltaGKcalMol);
    expect(highTemp.energyBreakdown.torsionalPenaltyKcalMol).toBeGreaterThan(
      ref.energyBreakdown.torsionalPenaltyKcalMol,
    );
  });

  it("applies chemotype mismatch penalty for cross-target ligand docking", () => {
    const native = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib" });
    const cross = evaluateDocking({ targetId: "egfr-kinase", ligandId: "nirmatrelvir" });
    expect(native.energyBreakdown.chemotypePenaltyKcalMol).toBe(0);
    expect(cross.energyBreakdown.chemotypePenaltyKcalMol).toBe(1.25);
  });

  it("throws on unknown ligand ID", () => {
    expect(() => evaluateDocking({ targetId: "egfr-kinase", ligandId: "fake-drug" })).toThrow(
      "Unknown ligand_id",
    );
  });
});

describe("Point-Mutation ddG Stability & Deep Mutational Scanning", () => {
  it("quantifies clinical drug resistance mutations with exact Python parity", () => {
    const t790m = scanPointMutation("egfr-kinase", 790, "M");
    const l858r = scanPointMutation("egfr-kinase", 858, "R");
    const e166v = scanPointMutation("sars-mpro", 166, "V");

    expect(t790m.mutationCode).toBe("T790M");
    expect(t790m.deltaDeltaGBind).toBeCloseTo(1.498, 2);
    expect(t790m.foldChangeKd).toBeCloseTo(12.53, 1);

    expect(l858r.deltaDeltaGFold).toBeCloseTo(3.69, 2);
    expect(l858r.classification).toBe("HIGHLY_DESTABILIZING");

    expect(e166v.deltaDeltaGBind).toBeCloseTo(3.1, 2);
    expect(e166v.foldChangeKd).toBeCloseTo(187.2, 1);
  });

  it("penalizes Proline substitution inside an Alpha-Helix severely", () => {
    const a755p = scanPointMutation("egfr-kinase", 755, "P");
    expect(a755p.secondaryStructure).toBe("HELIX");
    expect(a755p.components.secondaryPropensity).toBeCloseTo(3.16, 2);
    expect(a755p.deltaDeltaGFold).toBeGreaterThan(3.0);
  });

  it("returns zero ddG for wild-type identity and scans all 20 amino acids in DMS", () => {
    const wt = scanPointMutation("egfr-kinase", 790, "T");
    expect(wt.deltaDeltaGFold).toBe(0);
    expect(wt.foldChangeKd).toBe(1);

    const dms = scanDeepMutational("egfr-kinase", 790);
    expect(dms).toHaveLength(20);
    expect(new Set(dms.map((m) => m.mutantAa)).size).toBe(20);
  });
});

describe("Lipinski Rule-of-5, Veber, QED, BBB ADMET & Structural File Export", () => {
  it("passes oral drug-likeness and CNS penetrance for Gefitinib", () => {
    const gef = LIGANDS_SPEC.gefitinib;
    const res = evaluateAdmetLipinski({
      compoundName: gef.name,
      molecularWeight: gef.molecularWeight,
      logP: gef.logP,
      hBondDonors: gef.hBondDonors,
      hBondAcceptors: gef.hBondAcceptors,
      tpsa: gef.tpsa,
      rotatableBonds: gef.rotatableBonds,
      aromaticRings: gef.aromaticRings,
      structuralAlerts: gef.structuralAlerts,
    });
    expect(res.lipinskiViolations).toBe(0);
    expect(res.lipinskiPass).toBe(true);
    expect(res.veberPass).toBe(true);
    expect(res.bbbPermeability).toBe("CNS_PENETRANT");
    expect(res.qedScore).toBeCloseTo(0.848, 2);
  });

  it("flags Beyond-Rule-of-5 violations on Orforglipron", () => {
    const orf = LIGANDS_SPEC.orforglipron;
    const res = evaluateAdmetLipinski({
      compoundName: orf.name,
      molecularWeight: orf.molecularWeight,
      logP: orf.logP,
      hBondDonors: orf.hBondDonors,
      hBondAcceptors: orf.hBondAcceptors,
      tpsa: orf.tpsa,
      rotatableBonds: orf.rotatableBonds,
      aromaticRings: orf.aromaticRings,
      structuralAlerts: orf.structuralAlerts,
    });
    expect(res.lipinskiViolations).toBe(3);
    expect(res.lipinskiPass).toBe(false);
    expect(res.veberPass).toBe(false);
    expect(res.bbbPermeability).toBe("PERIPHERAL_RESTRICTED");
    expect(res.qedScore).toBeCloseTo(0.269, 2);
  });

  it("tolerates 1 Lipinski violation (MW > 500) for Sotorasib while passing Rule-of-5", () => {
    const sot = LIGANDS_SPEC.sotorasib;
    const res = evaluateAdmetLipinski({
      compoundName: sot.name,
      molecularWeight: sot.molecularWeight,
      logP: sot.logP,
      hBondDonors: sot.hBondDonors,
      hBondAcceptors: sot.hBondAcceptors,
      tpsa: sot.tpsa,
      rotatableBonds: sot.rotatableBonds,
      aromaticRings: sot.aromaticRings,
      structuralAlerts: sot.structuralAlerts,
    });
    expect(res.lipinskiViolations).toBe(1);
    expect(res.lipinskiPass).toBe(true);
    expect(res.zeroViolations).toBe(false);
  });

  it("penalizes QED sharply when PAINS structural alerts are present", () => {
    const clean = evaluateAdmetLipinski({
      molecularWeight: 340,
      logP: 2.5,
      hBondDonors: 1,
      hBondAcceptors: 4,
      tpsa: 62,
      rotatableBonds: 4,
      aromaticRings: 2,
      structuralAlerts: 0,
    });
    const flagged = evaluateAdmetLipinski({
      molecularWeight: 340,
      logP: 2.5,
      hBondDonors: 1,
      hBondAcceptors: 4,
      tpsa: 62,
      rotatableBonds: 4,
      aromaticRings: 2,
      structuralAlerts: 3,
    });
    expect(flagged.qedScore).toBeLessThan(clean.qedScore - 0.2);
  });

  it("exports standards-compliant PDB ATOM/HETATM and mmCIF coordinate records", () => {
    const pdb = exportPdb({ targetId: "egfr-kinase", ligandId: "osimertinib" });
    const lines = pdb.trim().split("\n");
    expect(lines[0].startsWith("HEADER")).toBe(true);
    expect(lines.some((l) => l.startsWith("ATOM  ") && l.includes(" CA "))).toBe(true);
    expect(lines.some((l) => l.startsWith("HETATM") && l.includes(" LIG "))).toBe(true);
    expect(lines.some((l) => l.startsWith("CONECT"))).toBe(true);
    expect(lines[lines.length - 1]).toBe("END");

    const cif = exportMmCif({ targetId: "egfr-kinase", ligandId: "osimertinib" });
    expect(cif).toContain("data_4ZAU_HELIX_FORGE");
    expect(cif).toContain("_atom_site.B_iso_or_equiv");
    expect(cif).toContain("HETATM ");
  });
});

describe("v2.0 Molecular Dynamics (100 ns RMSD & MM-GBSA) Parity Engine", () => {
  it("matches exact Python parity at 300 K physiological equilibrium for EGFR + Osimertinib", () => {
    const md = simulateMdTrajectory({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      temperatureK: MD_PHYSIO_TEMP_K,
    });
    expect(md.frames).toHaveLength(51);
    expect(md.frames[0].timeNs).toBe(0);
    expect(md.frames[0].backboneRmsdA).toBe(0);
    expect(md.frames[0].ligandRmsdA).toBe(0);
    expect(md.frames[50].timeNs).toBe(100);
    expect(md.unbindingThresholdA).toBe(MD_UNBINDING_RMSD_A);
    expect(md.ligandUnbound).toBe(false);
    expect(md.unbindingTimeNs).toBeNull();
    expect(md.stabilityClass).toBe("THERMALLY_STABLE");

    expect(md.meanBackboneRmsdA).toBeCloseTo(1.238, 3);
    expect(md.maxBackboneRmsdA).toBeCloseTo(1.501, 3);
    expect(md.meanLigandRmsdA).toBeCloseTo(1.291, 3);
    expect(md.maxLigandRmsdA).toBeCloseTo(1.516, 3);
    expect(md.meanMmgbsaKcalMol).toBeCloseTo(-12.297, 2);
    expect(md.residenceStabilityScore).toBeCloseTo(93.8, 1);
  });

  it("matches exact Python parity at 340 K thermal denaturation stress and flags ligand unbinding (> 3.5 A)", () => {
    const hot = simulateMdTrajectory({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      temperatureK: MD_DENAT_TEMP_K,
    });
    expect(hot.ligandUnbound).toBe(true);
    expect(hot.stabilityClass).toBe("LIGAND_UNBOUND");
    expect(hot.maxLigandRmsdA).toBeGreaterThan(MD_UNBINDING_RMSD_A);
    expect(hot.unbindingTimeNs).toBeCloseTo(28.0, 1);
    expect(hot.meanBackboneRmsdA).toBeCloseTo(2.044, 3);
    expect(hot.maxBackboneRmsdA).toBeCloseTo(3.362, 3);
    expect(hot.meanLigandRmsdA).toBeCloseTo(5.397, 3);
    expect(hot.maxLigandRmsdA).toBeCloseTo(7.635, 3);
    expect(hot.finalMmgbsaKcalMol).toBeCloseTo(1.284, 2);
  });

  it("keeps all 4 native drug complexes thermally stable at 300 K and 310.15 K", () => {
    for (const [tid, spec] of Object.entries(TARGETS_SPEC)) {
      const md300 = simulateMdTrajectory({
        targetId: tid,
        ligandId: spec.defaultLigandId,
        temperatureK: 300.0,
      });
      const md310 = simulateMdTrajectory({
        targetId: tid,
        ligandId: spec.defaultLigandId,
        temperatureK: 310.15,
      });
      expect(md300.ligandUnbound).toBe(false);
      expect(md300.stabilityClass).toBe("THERMALLY_STABLE");
      expect(md310.ligandUnbound).toBe(false);
      expect(md310.maxLigandRmsdA).toBeLessThan(MD_UNBINDING_RMSD_A);
    }
  });

  it("ejects ligand rapidly when initialized in a steric clash pose", () => {
    const clashed = simulateMdTrajectory({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      temperatureK: 300.0,
      offsetX: 1.8,
    });
    expect(clashed.ligandUnbound).toBe(true);
    expect(clashed.stabilityClass).toBe("LIGAND_UNBOUND");
    expect(clashed.unbindingTimeNs).not.toBeNull();
    expect(clashed.unbindingTimeNs as number).toBeLessThan(35);
    expect(clashed.maxLigandRmsdA).toBeGreaterThan(4.0);
  });

  it("is 100% deterministic and increases RMSD drift under elevated ionic strength", () => {
    const a = simulateMdTrajectory({ targetId: "kras-g12c", ligandId: "sotorasib", solventIonicStrengthM: 0.15 });
    const b = simulateMdTrajectory({ targetId: "kras-g12c", ligandId: "sotorasib", solventIonicStrengthM: 0.15 });
    const salt = simulateMdTrajectory({ targetId: "kras-g12c", ligandId: "sotorasib", solventIonicStrengthM: 0.5 });
    expect(a).toEqual(b);
    expect(salt.meanLigandRmsdA).toBeGreaterThan(a.meanLigandRmsdA);
  });

  it("throws validation errors on invalid MD simulation parameters", () => {
    expect(() => simulateMdTrajectory({ targetId: "unknown" })).toThrow("Unknown target_id");
    expect(() => simulateMdTrajectory({ ligandId: "unknown" })).toThrow("Unknown ligand_id");
    expect(() => simulateMdTrajectory({ steps: 3 })).toThrow("steps must be >= 5");
    expect(() => simulateMdTrajectory({ durationNs: 0 })).toThrow("duration_ns must be > 0");
  });
});

describe("v2.0 1-Compartment Oral PK/PD Pharmacokinetic Dosing Simulator", () => {
  it("matches exact Python parity for standard 80 mg QD Osimertinib therapeutic window", () => {
    const pk = simulatePkpdDosing({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      doseMg: 80.0,
      bioavailabilityF: 0.7,
      halfLifeH: 16.0,
      vdLiters: 250.0,
      dosingIntervalH: 24.0,
      toxicCmaxNm: 1000.0,
    });
    expect(pk.curve).toHaveLength(145);
    expect(pk.doseTimesH).toEqual([0, 24, 48]);
    expect(pk.dosingStatus).toBe("THERAPEUTIC_WINDOW_LOCK");
    expect(pk.toxicBreach).toBe(false);
    expect(pk.cMaxNm).toBeCloseTo(593.99, 1);
    expect(pk.tMaxH).toBeCloseTo(50.5, 1);
    expect(pk.cTroughEndNm).toBeCloseTo(243.15, 1);
    expect(pk.auc0ToEndNmH).toBeCloseTo(25401.6, 0);
    expect(pk.timeInWindowPct).toBeCloseTo(100.0, 1);
    expect(pk.meanTargetOccupancyPct).toBeCloseTo(93.1, 1);
  });

  it("matches exact Python parity for 240 mg QD toxic ceiling breach", () => {
    const tox = simulatePkpdDosing({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      doseMg: 240.0,
      bioavailabilityF: 0.75,
      halfLifeH: 16.0,
      vdLiters: 250.0,
      toxicCmaxNm: 1000.0,
    });
    expect(tox.toxicBreach).toBe(true);
    expect(tox.dosingStatus).toBe("TOXICITY_BREACH");
    expect(tox.cMaxNm).toBeCloseTo(1909.24, 1);
    expect(tox.timeAboveToxicH).toBeCloseTo(42.0, 1);
  });

  it("matches exact analytical Bateman single-dose concentration including ka == ke limit", () => {
    const single = simulatePkpdDosing({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      doseMg: 80.0,
      bioavailabilityF: 0.7,
      halfLifeH: 16.0,
      vdLiters: 250.0,
      dosingIntervalH: 72.0,
      kaPerH: 1.2,
      durationH: 72.0,
      steps: 145,
    });
    const mw = LIGANDS_SPEC.osimertinib.molecularWeight;
    const doseNmol = (80.0 / mw) * 1e6;
    const ke = Math.LN2 / 16.0;
    const ka = 1.2;
    const expected4h =
      ((0.7 * doseNmol) / 250.0) * (ka / (ka - ke)) * (Math.exp(-ke * 4.0) - Math.exp(-ka * 4.0));
    expect(single.curve[0].concentrationNm).toBe(0);
    expect(single.curve[8].timeH).toBe(4.0);
    expect(single.curve[8].concentrationNm).toBeCloseTo(expected4h, 1);

    const eqRes = simulatePkpdDosing({
      targetId: "egfr-kinase",
      ligandId: "gefitinib",
      doseMg: 50.0,
      bioavailabilityF: 0.6,
      halfLifeH: Math.LN2 / 1.0,
      vdLiters: 200.0,
      dosingIntervalH: 72.0,
      kaPerH: 1.0,
      durationH: 24.0,
      steps: 49,
    });
    const gefNmol = (50.0 / LIGANDS_SPEC.gefitinib.molecularWeight) * 1e6;
    const expected1h = ((0.6 * gefNmol) / 200.0) * Math.exp(-1.0);
    expect(eqRes.curve[2].concentrationNm).toBeCloseTo(expected1h, 1);
  });

  it("flags subtherapeutic dosing when plasma stays below target IC50", () => {
    const low = simulatePkpdDosing({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      doseMg: 4.0,
      bioavailabilityF: 0.4,
      halfLifeH: 4.0,
      vdLiters: 350.0,
      ic50Nm: 50.0,
      toxicCmaxNm: 1000.0,
    });
    expect(low.toxicBreach).toBe(false);
    expect(low.dosingStatus).toBe("SUBTHERAPEUTIC");
    expect(low.cMaxNm).toBeLessThan(50.0);
    expect(low.timeAboveIc50Pct).toBeLessThan(15.0);
  });

  it("obeys linear dose proportionality and inverse Vd scaling in 1-compartment kinetics", () => {
    const base = simulatePkpdDosing({ targetId: "sars-mpro", ligandId: "nirmatrelvir", doseMg: 100, vdLiters: 200 });
    const x2Dose = simulatePkpdDosing({ targetId: "sars-mpro", ligandId: "nirmatrelvir", doseMg: 200, vdLiters: 200 });
    const x2Vd = simulatePkpdDosing({ targetId: "sars-mpro", ligandId: "nirmatrelvir", doseMg: 100, vdLiters: 400 });

    expect(x2Dose.cMaxNm).toBeCloseTo(base.cMaxNm * 2, 1);
    expect(x2Dose.auc0ToEndNmH).toBeCloseTo(base.auc0ToEndNmH * 2, 0);
    expect(x2Vd.cMaxNm).toBeCloseTo(base.cMaxNm * 0.5, 1);
    expect(x2Vd.auc0ToEndNmH).toBeCloseTo(base.auc0ToEndNmH * 0.5, 0);
  });

  it("reduces peak Cmax and elevates trough when splitting QD into BID dosing", () => {
    const qd = simulatePkpdDosing({ targetId: "kras-g12c", ligandId: "sotorasib", doseMg: 120, dosingIntervalH: 24, halfLifeH: 10 });
    const bid = simulatePkpdDosing({ targetId: "kras-g12c", ligandId: "sotorasib", doseMg: 60, dosingIntervalH: 12, halfLifeH: 10 });
    expect(qd.doseTimesH).toHaveLength(3);
    expect(bid.doseTimesH).toHaveLength(6);
    expect(bid.cMaxNm).toBeLessThan(qd.cMaxNm);
    expect(bid.cTroughEndNm).toBeGreaterThan(qd.cTroughEndNm);
  });

  it("validates PK/PD parameter bounds cleanly", () => {
    expect(() => simulatePkpdDosing({ doseMg: 0 })).toThrow("dose_mg must be > 0");
    expect(() => simulatePkpdDosing({ bioavailabilityF: 1.5 })).toThrow("bioavailability_f");
    expect(() => simulatePkpdDosing({ halfLifeH: -1 })).toThrow("half_life_h");
    expect(() => simulatePkpdDosing({ vdLiters: 0 })).toThrow("vd_liters");
  });

  it("computes Hill Emax occupancy monotonically with plasma concentration", () => {
    const lowDose = simulatePkpdDosing({ doseMg: 10, ic50Nm: 100 });
    const midDose = simulatePkpdDosing({ doseMg: 60, ic50Nm: 100 });
    const hiDose = simulatePkpdDosing({ doseMg: 150, ic50Nm: 100 });
    expect(lowDose.meanTargetOccupancyPct).toBeLessThan(midDose.meanTargetOccupancyPct);
    expect(midDose.meanTargetOccupancyPct).toBeLessThan(hiDose.meanTargetOccupancyPct);
    expect(hiDose.meanTargetOccupancyPct).toBeLessThanOrEqual(100);
  });
});

describe("v3.0 Inverse-Folding (ProteinMPNN-Style) & Biologic Developability Parity", () => {
  it("matches exact Python parity for EGFR baseline (T=0.25) and thermostable consensus (T=0.15)", () => {
    const base = evaluateInverseFolding({
      targetId: "egfr-kinase",
      samplingTemperature: 0.25,
      optimizeSurfaceSolubility: false,
    });
    expect(base.designedSequence).toBe("ITVAIKELREAATSPKANKEILTQLMPCVHRDLADFGLAKLGAEEKEY");
    expect(base.sequenceRecoveryPct).toBeCloseTo(97.9, 1);
    expect(base.meanShannonEntropyBits).toBeCloseTo(0.224, 3);
    expect(base.perplexity).toBeCloseTo(1.168, 3);
    expect(base.isoelectricPointPi).toBeCloseTo(5.547, 3);
    expect(base.netChargePh74).toBeCloseTo(-1.0949, 3);
    expect(base.maxHydropathy7).toBeCloseTo(2.86, 2);
    expect(base.aggregationResidueCount).toBe(3);
    expect(base.developabilityScore).toBeCloseTo(71.4, 1);
    expect(base.solubilityRiskGrade).toBe("MODERATE_RISK");

    const opt = evaluateInverseFolding({
      targetId: "egfr-kinase",
      samplingTemperature: 0.15,
      optimizeSurfaceSolubility: true,
    });
    expect(opt.designedSequence).toBe("ETVAIKEDREAATSPKANKEILTQEMPCVHRDLADDGLAKDGAEEKEY");
    expect(opt.sequenceRecoveryPct).toBeCloseTo(87.5, 1);
    expect(opt.meanShannonEntropyBits).toBeCloseTo(0.206, 3);
    expect(opt.isoelectricPointPi).toBeCloseTo(4.253, 3);
    expect(opt.netChargePh74).toBeCloseTo(-6.0929, 3);
    expect(opt.maxHydropathy7).toBeCloseTo(1.26, 2);
    expect(opt.aggregationResidueCount).toBe(0);
    expect(opt.developabilityScore).toBeCloseTo(100.0, 1);
    expect(opt.solubilityRiskGrade).toBe("LOW_RISK_OPTIMAL");
  });

  it("matches exact Python parity at high sampling temperature (T=0.90) and KRAS G12C optimization", () => {
    const hi = evaluateInverseFolding({
      targetId: "egfr-kinase",
      samplingTemperature: 0.9,
      optimizeSurfaceSolubility: false,
    });
    expect(hi.designedSequence).toBe("WTVCVKCLRQDATAPDQNKKVFTRNMPCVHKEMQDFGLPTLGARYMEY");
    expect(hi.sequenceRecoveryPct).toBeCloseTo(50.0, 1);
    expect(hi.meanShannonEntropyBits).toBeCloseTo(3.055, 3);

    const kras = evaluateInverseFolding({
      targetId: "kras-g12c",
      samplingTemperature: 0.15,
      optimizeSurfaceSolubility: true,
    });
    expect(kras.designedSequence).toBe("KQQVGQCGDGKSALTKQLIQDEYDPILDTAGQEEYSAMRDQYMHYR");
    expect(kras.wtAggregationResidueCount).toBe(8);
    expect(kras.aggregationResidueCount).toBe(0);
    expect(kras.maxHydropathy7).toBeCloseTo(0.829, 3);
    expect(kras.isoelectricPointPi).toBeCloseTo(4.483, 3);
    expect(kras.solubilityRiskGrade).toBe("LOW_RISK_OPTIMAL");
  });

  it("enforces strict Shannon entropy monotonicity and non-increasing recovery across T=0.10..1.00", () => {
    const temps = [0.1, 0.25, 0.5, 0.75, 1.0];
    for (const tid of Object.keys(TARGETS_SPEC)) {
      const runs = temps.map((samplingTemperature) =>
        evaluateInverseFolding({ targetId: tid, samplingTemperature }),
      );
      for (let i = 0; i < runs.length - 1; i++) {
        expect(runs[i].meanShannonEntropyBits).toBeLessThan(runs[i + 1].meanShannonEntropyBits);
        expect(runs[i].sequenceRecoveryPct).toBeGreaterThanOrEqual(runs[i + 1].sequenceRecoveryPct);
      }
      expect(runs[0].sequenceRecoveryPct).toBeGreaterThanOrEqual(90.0);
      expect(runs[runs.length - 1].meanShannonEntropyBits).toBeGreaterThan(2.8);
    }
  });

  it("locks 100% of active-site pocket anchors when preservePocketAnchors is true", () => {
    const locked = evaluateInverseFolding({
      targetId: "egfr-kinase",
      samplingTemperature: 1.0,
      preservePocketAnchors: true,
    });
    for (const res of locked.residues) {
      if (res.isPocketAnchor) {
        expect(res.designedAa).toBe(res.wildTypeAa);
        expect(res.mutated).toBe(false);
      }
    }

    const unlocked = evaluateInverseFolding({
      targetId: "egfr-kinase",
      samplingTemperature: 1.0,
      preservePocketAnchors: false,
    });
    const mutAnchors = unlocked.residues.filter((r) => r.isPocketAnchor && r.mutated);
    expect(mutAnchors.length).toBeGreaterThanOrEqual(1);
  });

  it("eliminates aggregation patches across EGFR, GLP-1R, and KRAS under thermostable solubility mode", () => {
    for (const tid of ["egfr-kinase", "glp1r-agonist", "kras-g12c"]) {
      const opt = evaluateInverseFolding({
        targetId: tid,
        samplingTemperature: 0.15,
        optimizeSurfaceSolubility: true,
      });
      expect(opt.aggregationResidueCount).toBe(0);
      expect(opt.aggregationPatches).toHaveLength(0);
      expect(opt.maxHydropathy7).toBeLessThan(AGGREGATION_KD_THRESHOLD);
      expect(opt.solubilityRiskGrade).toBe("LOW_RISK_OPTIMAL");
      expect(opt.sequenceRecoveryPct).toBeGreaterThanOrEqual(85.0);
    }
  });

  it("computes exact 7-residue Kyte-Doolittle sliding-window hydropathy on KRAS LVVVGA motif", () => {
    const res = evaluateInverseFolding({ targetId: "kras-g12c", samplingTemperature: 0.15 });
    expect(res.residues[0].wtHydropathy7).toBeCloseTo(4.1, 3);
    expect(res.wtAggregationPatches.length).toBeGreaterThanOrEqual(1);
    expect(res.wtAggregationPatches[0].startResSeq).toBe(6);
  });

  it("matches exact Python Henderson-Hasselbalch pI and net charge at pH 7.4", () => {
    const piAcid = computeIsoelectricPoint("DDDDDD");
    const piBase = computeIsoelectricPoint("KKKKKK");
    expect(piAcid).toBeCloseTo(3.069, 3);
    expect(piBase).toBeCloseTo(11.5, 3);
    expect(computeNetCharge("DDDDDD", 7.4)).toBeCloseTo(-6.0573, 3);
    expect(computeNetCharge("KKKKKK", 7.4)).toBeCloseTo(5.9384, 3);
    expect(Math.abs(computeNetCharge("DDDDDD", piAcid))).toBeLessThan(0.01);
    expect(Math.abs(computeNetCharge("KKKKKK", piBase))).toBeLessThan(0.01);
  });

  it("enforces strictly decreasing polypeptide net charge as pH increases", () => {
    const seq = generateProteinStructure("egfr-kinase").residues.map((r) => r.aa).join("");
    const phs = [2.0, 4.5, 7.4, 9.5, 12.5];
    const charges = phs.map((ph) => computeNetCharge(seq, ph));
    for (let i = 0; i < charges.length - 1; i++) {
      expect(charges[i]).toBeGreaterThan(charges[i + 1]);
    }
  });

  it("exports standards-compliant multi-FASTA containing Wild-Type and Designed sequences", () => {
    const res = evaluateInverseFolding({
      targetId: "glp1r-agonist",
      samplingTemperature: 0.15,
      optimizeSurfaceSolubility: true,
    });
    const lines = res.fastaText.trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain(">6X18_WT|glp1r-agonist");
    expect(lines[1]).toBe(res.wildTypeSequence);
    expect(lines[2]).toContain(">6X18_THERMOSTABLE_SOLUBLE|T=0.15");
    expect(lines[3]).toBe(res.designedSequence);
  });

  it("satisfies perplexity = 2^H, determinism, seed diversity, and parameter bounds", () => {
    const r1 = evaluateInverseFolding({ targetId: "sars-mpro", samplingTemperature: 0.7, designSeed: 42 });
    const r2 = evaluateInverseFolding({ targetId: "sars-mpro", samplingTemperature: 0.7, designSeed: 42 });
    const r3 = evaluateInverseFolding({ targetId: "sars-mpro", samplingTemperature: 0.7, designSeed: 99 });
    expect(r1).toEqual(r2);
    expect(r1.designedSequence).not.toBe(r3.designedSequence);
    expect(r1.perplexity).toBeCloseTo(2 ** r1.meanShannonEntropyBits, 2);

    expect(() => evaluateInverseFolding({ targetId: "missing" })).toThrow("Unknown target_id");
    expect(() => evaluateInverseFolding({ samplingTemperature: 0.05 })).toThrow("sampling_temperature");
    expect(() => evaluateInverseFolding({ samplingTemperature: 1.5 })).toThrow("sampling_temperature");
  });
});

describe("v3.0 Security Hardening, OWASP CSP, Code-Splitting & Bilingual i18n Guards", () => {
  it("enforces strict OWASP Content-Security-Policy meta tag in index.html with zero unsafe-eval", () => {
    expect(indexHtmlRaw).toContain('http-equiv="Content-Security-Policy"');
    expect(indexHtmlRaw).toContain("default-src 'self'");
    expect(indexHtmlRaw).toContain("script-src 'self'");
    expect(indexHtmlRaw).toContain("object-src 'none'");
    expect(indexHtmlRaw).toContain("base-uri 'self'");
    expect(indexHtmlRaw).toContain("form-action 'self'");
    expect(indexHtmlRaw).not.toContain("unsafe-eval");
  });

  it("enforces zero SAST anti-patterns across all frontend TypeScript/React source modules", () => {
    const files = Object.entries(SOURCE_FILES_RAW);
    expect(files.length).toBeGreaterThanOrEqual(8);
    const bannedPatterns: [string, RegExp][] = [
      ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
      ["innerHTML", /\.innerHTML\b/],
      ["outerHTML", /\.outerHTML\b/],
      ["eval", /\beval\s*\(/],
      ["new Function", /\bnew\s+Function\s*\(/],
      ["hardcoded secret", /(AKIA[0-9A-Z]{16}|sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,})/],
    ];
    for (const [filePath, src] of files) {
      for (const [ruleName, regex] of bannedPatterns) {
        expect(regex.test(src), `${filePath} violated SAST rule: ${ruleName}`).toBe(false);
      }
    }
  });

  it("enforces zero UI emojis across all frontend TypeScript/React source modules", () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    for (const [filePath, src] of Object.entries(SOURCE_FILES_RAW)) {
      expect(emojiRe.test(src), `${filePath} contains disallowed emoji`).toBe(false);
    }
  });

  it("verifies Wave 11 Rule 5 lazy code-splitting (graphics-aaa + consolidated workbench-deep) and Field-Hardening guards", () => {
    expect(appTsxRaw).toContain("Suspense");
    expect(appTsxRaw).toContain("import('./components/ProteinViewport3D')");
    expect(appTsxRaw).toContain("import('./components/DeepBiophysicsWorkbench')");
    for (const mod of ["RamachandranPlot", "MutationLab", "AdmetGauge", "MdPkpdLab", "InverseFoldLab"]) {
      expect(deepWbRaw).toContain(`./${mod}`);
    }
    expect(stageRuntimeRaw).toContain("preserveDrawingBuffer: false");
    expect(stageRuntimeRaw).toContain("fenceSync");
    expect(cryoSceneRaw).toContain("e.ctrlKey || e.metaKey || e.altKey");
    expect(indexHtmlRaw).not.toContain("fonts.googleapis.com");
    expect(indexHtmlRaw).not.toContain("unpkg.com");
  });

  it("enforces 1:1 EN and VI bilingual translation key parity with non-empty localized strings", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(enKeys).toEqual(viKeys);
    expect(enKeys.length).toBeGreaterThanOrEqual(130);
    for (const key of enKeys) {
      const k = key as keyof typeof TRANSLATIONS.en;
      expect(TRANSLATIONS.en[k].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.vi[k].trim().length).toBeGreaterThan(0);
    }
    expect(TRANSLATIONS.en.tab5).not.toBe(TRANSLATIONS.vi.tab5);
    expect(TRANSLATIONS.en.ifOptimizeBtn).not.toBe(TRANSLATIONS.vi.ifOptimizeBtn);
  });

  it("verifies residue-level inverse-folding telemetry invariants across all 4 targets", () => {
    const maxBits = Math.log2(20);
    for (const tid of Object.keys(TARGETS_SPEC)) {
      const res = evaluateInverseFolding({ targetId: tid, samplingTemperature: 0.45 });
      expect(res.residues).toHaveLength(res.residueCount);
      for (const entry of res.residues) {
        expect(entry.shannonEntropyBits).toBeGreaterThanOrEqual(0);
        expect(entry.shannonEntropyBits).toBeLessThanOrEqual(maxBits + 0.001);
        expect(entry.chosenProbability).toBeGreaterThan(0);
        expect(entry.chosenProbability).toBeLessThanOrEqual(1);
      }
    }
  });
});

// Touch TARGETS_SPEC so unused-export checks stay clean
expect(Object.keys(TARGETS_SPEC)).toHaveLength(4);

describe("Wave 11 Shared Golden Vectors Parity (tests/golden_vectors.json <-> FastAPI 1:1)", () => {
  it.each(goldenVectors.ramachandranCases)(
    "matches golden Ramachandran classification for ($phi, $psi, $aa) -> $zone",
    (c) => {
      const res = classifyRamachandran(c.phi, c.psi, c.aa);
      expect(res.classification).toBe(c.classification);
      expect(res.zone).toBe(c.zone);
      expect(res.energyKcalMol).toBeCloseTo(c.energyKcalMol, 3);
    },
  );

  it.each(goldenVectors.structuralMetrics)(
    "matches golden TM-score, canonical CA spacing, and hydrophobic core SASA for $targetId ($activeMutationCode)",
    (vec) => {
      const mut =
        vec.activeMutationCode === "T790M" ? { resSeq: 790, mutantAa: "M" } : null;
      const res = computeStructuralMetrics(vec.targetId, mut);
      expect(res.helixMeanCaDistA).toBeCloseTo(vec.helixMeanCaDistA, 3);
      expect(res.sheetMeanCaDistA).toBeCloseTo(vec.sheetMeanCaDistA, 3);
      expect(res.helixMeanCaDistA).toBeGreaterThanOrEqual(3.78);
      expect(res.helixMeanCaDistA).toBeLessThanOrEqual(3.88);
      if (res.sheetMeanCaDistA > 0) {
        expect(res.sheetMeanCaDistA).toBeGreaterThanOrEqual(3.7);
        expect(res.sheetMeanCaDistA).toBeLessThanOrEqual(3.82);
      }
      expect(res.ramachandranFavoredPct).toBeGreaterThanOrEqual(80.0);
      expect(res.tmScore).toBeCloseTo(vec.tmScore, 4);
      expect(res.totalSasaA2).toBeCloseTo(vec.totalSasaA2, 2);
      expect(res.hydrophobicSasaA2).toBeCloseTo(vec.hydrophobicSasaA2, 2);
      expect(res.polarSasaA2).toBeCloseTo(vec.polarSasaA2, 2);
      expect(res.buriedHydrophobicCoreA2).toBeCloseTo(vec.buriedHydrophobicCoreA2, 2);
      expect(res.hydrophobicCoreBurialPct).toBeCloseTo(vec.hydrophobicCoreBurialPct, 2);
      expect(res.totalSasaA2).toBeCloseTo(res.hydrophobicSasaA2 + res.polarSasaA2, 1);
    },
  );

  it.each(goldenVectors.apbsProbes)(
    "matches golden Debye-Huckel APBS electrostatic potential at ($x,$y,$z) pH=$ph for $targetId",
    (probe) => {
      const mut =
        probe.mutationResSeq && probe.mutantAa
          ? { resSeq: probe.mutationResSeq, mutantAa: probe.mutantAa }
          : null;
      const val = evaluateApbsPotential(
        probe.targetId,
        probe.x,
        probe.y,
        probe.z,
        probe.ph,
        0.15,
        mut,
      );
      expect(val).toBeCloseTo(probe.potentialKtE, 3);
      expect(val).toBeGreaterThanOrEqual(-12.0);
      expect(val).toBeLessThanOrEqual(12.0);
    },
  );

  it.each(goldenVectors.dockingVectors)(
    "matches golden LJ+Coulomb+H-bond+mutation docking parity for $id",
    (vec) => {
      const res = evaluateDocking({
        targetId: vec.targetId,
        ligandId: vec.ligandId,
        offsetX: vec.offsetX,
        offsetY: vec.offsetY,
        offsetZ: vec.offsetZ,
        torsionDeg: vec.torsionDeg,
        temperatureK: vec.temperatureK,
        ph: vec.ph,
        mutationResSeq: vec.mutationResSeq,
        mutantAa: vec.mutantAa,
      });
      expect(res.deltaGKcalMol).toBeCloseTo(vec.deltaGKcalMol, 3);
      expect(res.pKd).toBeCloseTo(vec.pKd, 3);
      if (vec.kdNm < 1e9) {
        expect(res.kdNm).toBeCloseTo(vec.kdNm, 2);
      } else {
        expect(Math.abs(res.kdNm - vec.kdNm) / vec.kdNm).toBeLessThan(1e-3);
      }
      expect(res.bindingState).toBe(vec.bindingState);
      expect(res.hbondCount).toBe(vec.hbondCount);
      expect(res.clashCount).toBe(vec.clashCount);
      expect(res.minAtomDistance).toBeCloseTo(vec.minAtomDistance, 3);
      expect(res.energyBreakdown.vdwKcalMol).toBeCloseTo(vec.energyBreakdown.vdwKcalMol, 3);
      expect(res.energyBreakdown.hbondKcalMol).toBeCloseTo(vec.energyBreakdown.hbondKcalMol, 3);
      expect(res.energyBreakdown.hydrophobicKcalMol).toBeCloseTo(vec.energyBreakdown.hydrophobicKcalMol, 3);
      expect(res.energyBreakdown.electrostaticKcalMol).toBeCloseTo(vec.energyBreakdown.electrostaticKcalMol, 3);
      expect(res.energyBreakdown.clashPenaltyKcalMol).toBeCloseTo(vec.energyBreakdown.clashPenaltyKcalMol, 3);
      expect(res.energyBreakdown.torsionalPenaltyKcalMol).toBeCloseTo(vec.energyBreakdown.torsionalPenaltyKcalMol, 3);
      expect(res.energyBreakdown.resistancePenaltyKcalMol).toBeCloseTo(
        vec.energyBreakdown.resistancePenaltyKcalMol,
        3,
      );
    },
  );

  it.each(goldenVectors.gibbsVectors)(
    "matches golden Gibbs Kd & pKd thermodynamic identity at dG=$deltaGKcalMol, T=$temperatureK",
    (vec) => {
      const { kdNm, pKd } = deltaGToKdNm(vec.deltaGKcalMol, vec.temperatureK);
      expect(pKd).toBeCloseTo(vec.pKd, 3);
      expect(Math.abs(kdNm - vec.kdNm) / Math.max(vec.kdNm, 1e-6)).toBeLessThan(1e-3);
      const rt = R_KCAL_MOL_K * vec.temperatureK;
      expect(pKd).toBeCloseTo(-vec.deltaGKcalMol / (rt * Math.LN10), 3);
    },
  );

  it.each(goldenVectors.mutationVectors)(
    "matches golden clinical resistance ddG & foldChangeKd for $targetId $mutationCode",
    (vec) => {
      const m = scanPointMutation(vec.targetId, vec.resSeq, vec.mutantAa);
      expect(m.mutationCode).toBe(vec.mutationCode);
      expect(m.deltaDeltaGFold).toBeCloseTo(vec.deltaDeltaGFold, 3);
      expect(m.deltaDeltaGBind).toBeCloseTo(vec.deltaDeltaGBind, 3);
      expect(m.foldChangeKd).toBeCloseTo(vec.foldChangeKd, 2);
      expect(m.classification).toBe(vec.classification);
      if (["T790M", "E166V", "Y96D"].includes(vec.mutationCode)) {
        expect(m.deltaDeltaGBind).toBeGreaterThan(0);
        expect(m.foldChangeKd).toBeGreaterThan(1.0);
      }
    },
  );

  it.each(goldenVectors.admetVectors)(
    "matches golden Lipinski Ro5 & Bickerton QED for $ligandId",
    (vec) => {
      const lig = LIGANDS_SPEC[vec.ligandId];
      const ad = evaluateAdmetLipinski({
        compoundName: lig.name,
        molecularWeight: lig.molecularWeight,
        logP: lig.logP,
        hBondDonors: lig.hBondDonors,
        hBondAcceptors: lig.hBondAcceptors,
        tpsa: lig.tpsa,
        rotatableBonds: lig.rotatableBonds,
        aromaticRings: lig.aromaticRings,
        structuralAlerts: lig.structuralAlerts,
      });
      expect(ad.lipinskiViolations).toBe(vec.lipinskiViolations);
      expect(ad.lipinskiPass).toBe(vec.lipinskiPass);
      expect(ad.qedScore).toBeCloseTo(vec.qedScore, 3);
      expect(ad.qedScore).toBeGreaterThanOrEqual(0);
      expect(ad.qedScore).toBeLessThanOrEqual(1);
      expect(ad.bbbPermeability).toBe(vec.bbbPermeability);
    },
  );

  it.each(goldenVectors.pdbExportVectors)(
    "matches golden fixed-column PDB ATOM/HETATM/CONECT export for $targetId + $ligandId",
    (vec) => {
      const pdb = exportPdb({ targetId: vec.targetId, ligandId: vec.ligandId });
      const lines = pdb.split("\n").filter((ln) => ln.trim().length > 0);
      const atomLines = lines.filter((ln) => ln.startsWith("ATOM  "));
      const hetLines = lines.filter((ln) => ln.startsWith("HETATM"));
      const conectLines = lines.filter((ln) => ln.startsWith("CONECT"));
      expect(atomLines).toHaveLength(vec.atomCount);
      expect(hetLines).toHaveLength(vec.hetatmCount);
      expect(conectLines).toHaveLength(vec.conectCount);
      expect(atomLines[0]).toBe(vec.firstAtomLine);
      expect(hetLines[0]).toBe(vec.firstHetatmLine);
    },
  );

  it("mutates 3D pocket sidechain coordinates inward for bulky gatekeeper resistance T790M", () => {
    const wt = generateProteinStructure("egfr-kinase");
    const mut = applyPointMutationToStructure(wt, { resSeq: 790, mutantAa: "M" });
    const wt790 = wt.residues.find((r) => r.resSeq === 790)!;
    const mut790 = mut.residues.find((r) => r.resSeq === 790)!;
    expect(mut790.aa).toBe("M");
    expect(mut790.code3).toBe("MET");
    const dWt = Math.hypot(wt790.sidechainX, wt790.sidechainY, wt790.sidechainZ);
    const dMut = Math.hypot(mut790.sidechainX, mut790.sidechainY, mut790.sidechainZ);
    expect(dMut).toBeLessThan(dWt - 1.0);
  });

  it("evaluates Henderson-Hasselbalch titrated partial charges accurately across pH", () => {
    expect(residueTitratedCharge("D", 7.4)).toBeLessThan(-0.99);
    expect(residueTitratedCharge("K", 7.4)).toBeGreaterThan(0.99);
    expect(residueTitratedCharge("H", 5.0)).toBeGreaterThan(residueTitratedCharge("H", 8.0));
    expect(residueTitratedCharge("A", 7.4)).toBe(0);
  });

  it("computes distinct true 3D Euclidean donor-acceptor H-bond distances and Vina angular energies across Thr790, Met793, and Lys745 that respond dynamically to sliders and T790M/L858R/C795S", () => {
    const wt = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib" });
    const byRes = (d: ReturnType<typeof evaluateDocking>, seq: number) =>
      d.hbonds.find((h) => h.residueSeq === seq);

    const hb790 = byRes(wt, 790);
    const hb793 = byRes(wt, 793);
    const hb745 = byRes(wt, 745);
    expect(hb790).toBeDefined();
    expect(hb793).toBeDefined();
    expect(hb745).toBeDefined();

    // Exact 3D Euclidean norm identity between startPos (ligand polar atom) and endPos (protein heteroatom)
    for (const hb of [hb790!, hb793!, hb745!]) {
      const euclid = dist3d(hb.startPos, hb.endPos);
      expect(hb.distance).toBeCloseTo(euclid, 3);
      expect(hb.distance).toBeGreaterThanOrEqual(2.5);
      expect(hb.distance).toBeLessThanOrEqual(3.3);
      expect(hb.energyKcalMol).toBeLessThanOrEqual(-1.5);
      expect(hb.energyKcalMol).toBeGreaterThanOrEqual(-2.75);
      expect(hb.donorAcceptorAngleDeg).toBeGreaterThanOrEqual(110);
      expect(hb.donorAcceptorAngleDeg).toBeLessThanOrEqual(180);
    }

    // All 3 key residues MUST have distinct Angstrom distances AND distinct kcal/mol energies (even at 2 decimals!)
    const distSet = new Set([hb790!.distance.toFixed(2), hb793!.distance.toFixed(2), hb745!.distance.toFixed(2)]);
    const energySet = new Set([
      hb790!.energyKcalMol.toFixed(2),
      hb793!.energyKcalMol.toFixed(2),
      hb745!.energyKcalMol.toFixed(2),
    ]);
    expect(distSet.size).toBe(3);
    expect(energySet.size).toBe(3);

    // Dynamic response to Offset X, Offset Z, and Torsion sliders
    const shiftedX = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", offsetX: 0.35 });
    const shiftedZ = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", offsetZ: 0.45 });
    const twisted = evaluateDocking({ targetId: "egfr-kinase", ligandId: "osimertinib", torsionDeg: 24 });
    expect(byRes(shiftedX, 790)!.distance).not.toBeCloseTo(hb790!.distance, 2);
    expect(byRes(shiftedX, 793)!.distance).not.toBeCloseTo(hb793!.distance, 2);
    expect(byRes(shiftedZ, 745)!.distance).not.toBeCloseTo(hb745!.distance, 2);
    expect(byRes(twisted, 793)!.energyKcalMol).not.toBeCloseTo(hb793!.energyKcalMol, 2);

    // Dynamic response to T790M, L858R, and C795S clinical mutations
    const mutT790M = evaluateDocking({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      mutationResSeq: 790,
      mutantAa: "M",
    });
    const mutL858R = evaluateDocking({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      mutationResSeq: 858,
      mutantAa: "R",
    });
    const mutC795S = evaluateDocking({
      targetId: "egfr-kinase",
      ligandId: "osimertinib",
      mutationResSeq: 795,
      mutantAa: "S",
    });

    // T790M breaks gatekeeper H-bond via steric clash AND shifts Met793/Lys745 pocket coordinates
    expect(byRes(mutT790M, 790)).toBeUndefined();
    expect(byRes(mutT790M, 793)!.distance).not.toBeCloseTo(hb793!.distance, 2);
    expect(byRes(mutT790M, 745)!.distance).not.toBeCloseTo(hb745!.distance, 2);

    // L858R & C795S dynamically shift allosteric donor-acceptor distances & Vina energies
    expect(byRes(mutL858R, 790)!.distance).not.toBeCloseTo(hb790!.distance, 2);
    expect(byRes(mutL858R, 793)!.distance).not.toBeCloseTo(hb793!.distance, 2);
    expect(byRes(mutC795S, 790)!.distance).not.toBeCloseTo(hb790!.distance, 2);
    expect(byRes(mutC795S, 795)!.distance).not.toBeCloseTo(byRes(wt, 795)!.distance, 2);
  });

  it("verifies signed deterministic replay codec round-trip and tamper rejection", async () => {
    const { encodeReplayToken, decodeAndVerifyReplayToken } = await import(
      "../tools/deterministicReplayCodec"
    );
    const { token } = await encodeReplayToken({
      appId: "helix-protein-forge",
      seed: 42,
      stepCount: 1,
      params: {
        targetId: "egfr-kinase",
        ligandId: "osimertinib",
        offsetX: 0.25,
        torsionDeg: 18,
      },
    });
    const ok = await decodeAndVerifyReplayToken(token);
    expect(ok.valid).toBe(true);
    expect(ok.payload?.appId).toBe("helix-protein-forge");
    expect(ok.payload?.params.offsetX).toBe(0.25);

    const tampered = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    const bad = await decodeAndVerifyReplayToken(tampered);
    expect(bad.valid).toBe(false);
  });
});

