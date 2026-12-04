import { describe, expect, it } from "vitest";
import {
  LIGANDS_SPEC,
  R_KCAL_MOL_K,
  T_STD_K,
  TARGETS_SPEC,
  classifyRamachandran,
  deltaGToKdNm,
  evaluateAdmetLipinski,
  evaluateDocking,
  exportMmCif,
  exportPdb,
  generateProteinStructure,
  listLigands,
  listTargets,
  normalizeAngle,
  plddtToHexColor,
  scanDeepMutational,
  scanPointMutation,
} from "./proteinEngine";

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

// Touch TARGETS_SPEC so unused-export checks stay clean
expect(Object.keys(TARGETS_SPEC)).toHaveLength(4);
