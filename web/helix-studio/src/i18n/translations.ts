export type Locale = "en" | "vi";

export interface UiCopy {
  mastheadMicro: string;
  targetLabel: string;
  ligandLabel: string;
  langToggleAria: string;
  kpiDgLabel: string;
  kpiKdLabel: string;
  kpiPlddtLabel: string;
  kpiContactsLabel: string;
  kpiAdmetLabel: string;
  hbondsWord: string;
  clashesWord: string;
  ramaFavoredSub: string;
  resUnit: string;
  ro5Pass: string;
  ro5Fail: string;
  tab1: string;
  tab2: string;
  tab3: string;
  tab4: string;
  tab5: string;
  loadingModule: string;
  // Viewport 3D
  camLabel: string;
  camPocket: string;
  camFullRibbon: string;
  camSideCleft: string;
  camTop: string;
  orbitOn: string;
  orbitPaused: string;
  plddtSpectrumTitle: string;
  plddtVeryHigh: string;
  plddtConfident: string;
  plddtLow: string;
  plddtDisordered: string;
  hbondLaser: string;
  stericClashLegend: string;
  pocketAnchorPrefix: string;
  // Docking controls
  activeLigandMech: string;
  clickResidueHint: string;
  poseConsoleMicro: string;
  poseConsoleTitle: string;
  presetOptimal: string;
  presetClash: string;
  presetTorsion: string;
  presetEject: string;
  offsetX: string;
  offsetY: string;
  offsetZ: string;
  torsionAngle: string;
  bufferPh: string;
  temperature: string;
  energyDecompMicro: string;
  energyHbond: string;
  energyVdw: string;
  energyHydrophobic: string;
  energyElectrostatic: string;
  energyTorsional: string;
  energyClashWall: string;
  clashAlertsMicro: string;
  activeHbondsMicro: string;
  noHbondsEmpty: string;
  // Ramachandran
  ramaMicro: string;
  ramaTitle: string;
  ramaModeClass: string;
  ramaModeSs: string;
  ramaFavored: string;
  ramaAllowed: string;
  ramaOutliers: string;
  ramaResSub: string;
  ramaBridgeSub: string;
  ramaStrainedSub: string;
  inspectedResidue: string;
  segment: string;
  secondarySs: string;
  plddtZone: string;
  ramaPotential: string;
  pocketBurial: string;
  phiAxisTitle: string;
  psiAxisTitle: string;
  // Mutation lab
  mutMicro: string;
  mutTitle: string;
  clinicalPresets: string;
  residueSite: string;
  subAminoAcid: string;
  foldingDdg: string;
  destabilizesHint: string;
  bindingResDdg: string;
  activeCleftAnchor: string;
  distalSite: string;
  kdAffinityShift: string;
  contextLabel: string;
  hydroSolvation: string;
  stericVolume: string;
  secondaryProp: string;
  buriedElectrostatic: string;
  dmsHeaderPrefix: string;
  dmsHeaderSuffix: string;
  // ADMET & Export
  admetMicro: string;
  admetTitle: string;
  syncFrom: string;
  ro5Compliant: string;
  ro5ViolationsSuffix: string;
  qedScoreLabel: string;
  bbbLabel: string;
  giBioavailLabel: string;
  passBadge: string;
  violationBadge: string;
  mwLabel: string;
  logpLabel: string;
  tpsaLabel: string;
  hbdHbaLabel: string;
  exportMicro: string;
  exportTitle: string;
  exportDesc: string;
  downloadCoordsPrefix: string;
  exportAdmetJson: string;
  recordsSuffix: string;
  // Tab 04: MD RMSD & PK/PD Lab
  mdMicro: string;
  mdTitle: string;
  mdPreset300: string;
  mdPreset310: string;
  mdPreset340: string;
  mdPresetClash: string;
  mdTempLabel: string;
  mdIonicLabel: string;
  mdHorizonLabel: string;
  mdMaxLigRmsd: string;
  mdMeanBbRmsd: string;
  mdMeanMmgbsa: string;
  mdResidenceScore: string;
  mdUnbindDetected: string;
  mdBoundLocked: string;
  mdChartTitle: string;
  mdMmgbsaChartTitle: string;
  mdBackboneLegend: string;
  mdLigandLegend: string;
  mdThresholdLegend: string;
  mdHoverHint: string;
  pkMicro: string;
  pkTitle: string;
  pkPresetStd: string;
  pkPresetBid: string;
  pkPresetToxic: string;
  pkPresetLow: string;
  pkDoseLabel: string;
  pkBioavailLabel: string;
  pkHalfLifeLabel: string;
  pkVdLabel: string;
  pkIntervalLabel: string;
  pkToxicCeilLabel: string;
  pkAutoIc50Label: string;
  pkManualIc50Label: string;
  pkCmaxTmax: string;
  pkWindowCov: string;
  pkTargetOcc: string;
  pkAucClearance: string;
  pkChartTitle: string;
  pkWindowBandLegend: string;
  pkToxicBandLegend: string;
  pkConcLegend: string;
  pkHoverHint: string;
  gateMicro: string;
  gateTitle: string;
  gateDocking: string;
  gateMd: string;
  gatePkpd: string;
  gateAdmet: string;
  gateVerdictGo: string;
  gateVerdictHold: string;
  exportPreclinicalBtn: string;
  // Tab 05: Inverse Folding & Biologic Developability
  ifMicro: string;
  ifTitle: string;
  ifOptimizeBtn: string;
  ifBaselineBtn: string;
  ifExploreBtn: string;
  ifTempLabel: string;
  ifSeedLabel: string;
  ifSurfaceToggle: string;
  ifPocketToggle: string;
  ifKpiRecovery: string;
  ifKpiEntropy: string;
  ifKpiPiCharge: string;
  ifKpiAggDev: string;
  ifChartTitle: string;
  ifEntropyChartTitle: string;
  ifWtLegend: string;
  ifDesignedLegend: string;
  ifThresholdLegend: string;
  ifHoverHint: string;
  ifAlignMicro: string;
  ifAlignTitle: string;
  ifWtLabel: string;
  ifDesLabel: string;
  ifMutatedLegend: string;
  ifAnchorLegend: string;
  ifPatchMicro: string;
  ifPatchClear: string;
  ifFastaMicro: string;
  ifFastaTitle: string;
  ifDownloadFasta: string;
  // Footer
  footerLeft: string;
  footerRight: string;
}

export const TRANSLATIONS: Record<Locale, UiCopy> = {
  en: {
    mastheadMicro: "COMPUTATIONAL STRUCTURAL BIOLOGY STUDIO // V3.0",
    targetLabel: "THERAPEUTIC TARGET",
    ligandLabel: "SMALL-MOLECULE LIGAND",
    langToggleAria: "Switch interface language",
    kpiDgLabel: "BINDING FREE ENERGY (dG)",
    kpiKdLabel: "THERMODYNAMIC Kd / pKd",
    kpiPlddtLabel: "ALPHAFOLD MEAN pLDDT",
    kpiContactsLabel: "NON-BONDED CONTACTS",
    kpiAdmetLabel: "LIPINSKI RO5 & QED",
    hbondsWord: "H-Bonds",
    clashesWord: "Clashes",
    ramaFavoredSub: "Rama favored",
    resUnit: "res",
    ro5Pass: "PASS",
    ro5Fail: "bRo5 FAIL",
    tab1: "01 // 3D FOLDING & DOCKING",
    tab2: "02 // RAMACHANDRAN & ddG",
    tab3: "03 // ADMET & PDB EXPORT",
    tab4: "04 // MD RMSD & PK/PD LAB",
    tab5: "05 // INVERSE FOLD & DEVELOPABILITY",
    loadingModule: "INITIALIZING BIOPHYSICS MODULE...",
    camLabel: "CAMERA",
    camPocket: "POCKET",
    camFullRibbon: "FULL RIBBON",
    camSideCleft: "SIDE CLEFT",
    camTop: "TOP",
    orbitOn: "ORBIT ON",
    orbitPaused: "ORBIT PAUSED",
    plddtSpectrumTitle: "ALPHAFOLD pLDDT SPECTRUM",
    plddtVeryHigh: ">90 Very High",
    plddtConfident: "70-90 Confident",
    plddtLow: "50-70 Low",
    plddtDisordered: "<50 Disordered",
    hbondLaser: "H-Bond Laser",
    stericClashLegend: "Steric Clash",
    pocketAnchorPrefix: "POCKET ANCHOR",
    activeLigandMech: "Active Ligand Mechanism",
    clickResidueHint:
      "Click any C-alpha or pocket sidechain sphere in 3D to synchronize residue inspection across Ramachandran and Mutation ddG labs.",
    poseConsoleMicro: "VINA-INSPIRED POSE CONSOLE",
    poseConsoleTitle: "Ligand Translation, Torsion & Buffer",
    presetOptimal: "OPTIMAL LOCK",
    presetClash: "INDUCE CLASH",
    presetTorsion: "TWIST 90 DEG",
    presetEject: "EJECT LIGAND",
    offsetX: "Ligand Offset X (Angstrom)",
    offsetY: "Ligand Offset Y (Angstrom)",
    offsetZ: "Ligand Offset Z (Angstrom)",
    torsionAngle: "Conformational Torsion Angle",
    bufferPh: "Buffer pH",
    temperature: "Temperature",
    energyDecompMicro: "ENERGY TERM DECOMPOSITION (KCAL/MOL)",
    energyHbond: "Directional H-Bonds",
    energyVdw: "Lennard-Jones vdW",
    energyHydrophobic: "Hydrophobic Burial",
    energyElectrostatic: "Electrostatic / pH",
    energyTorsional: "Torsional Entropy",
    energyClashWall: "Steric Clash Wall",
    clashAlertsMicro: "STERIC CLASH ALERTS (< 2.35 A)",
    activeHbondsMicro: "ACTIVE HYDROGEN-BOND BRIDGES",
    noHbondsEmpty:
      "No directional hydrogen bonds within 3.50 A cutoff. Re-center ligand to restore catalytic cleft lock.",
    ramaMicro: "STERIC DIHEDRAL VALIDATION",
    ramaTitle: "Ramachandran (phi, psi) Torsion Map",
    ramaModeClass: "STERIC CLASS",
    ramaModeSs: "SECONDARY SS",
    ramaFavored: "FAVORED RESIDUES",
    ramaAllowed: "ALLOWED CONFORMATIONS",
    ramaOutliers: "STERIC OUTLIERS",
    ramaResSub: "residues",
    ramaBridgeSub: "bridge / turn sites",
    ramaStrainedSub: "strained loop tips",
    inspectedResidue: "INSPECTED RESIDUE",
    segment: "Segment",
    secondarySs: "Secondary SS",
    plddtZone: "pLDDT / Zone",
    ramaPotential: "Rama Potential",
    pocketBurial: "Pocket Burial",
    phiAxisTitle: "PHI DIHEDRAL ANGLE (DEG)",
    psiAxisTitle: "PSI DIHEDRAL ANGLE (DEG)",
    mutMicro: "THERMODYNAMIC STABILITY & RESISTANCE",
    mutTitle: "Point-Mutation ddG Scanner & Deep Mutational Profile",
    clinicalPresets: "CLINICAL PRESETS",
    residueSite: "RESIDUE SITE",
    subAminoAcid: "SUBSTITUTION AMINO ACID",
    foldingDdg: "FOLDING ddG",
    destabilizesHint: "kcal/mol (+ destabilizes)",
    bindingResDdg: "BINDING RESISTANCE ddG",
    activeCleftAnchor: "Active cleft anchor",
    distalSite: "Distal allosteric site",
    kdAffinityShift: "Kd AFFINITY SHIFT",
    contextLabel: "CONTEXT",
    hydroSolvation: "Hydrophobic Core Solvation",
    stericVolume: "Steric Volume / Cavity Strain",
    secondaryProp: "Secondary Propensity Shift",
    buriedElectrostatic: "Buried Electrostatic Strain",
    dmsHeaderPrefix: "DEEP MUTATIONAL SCAN // ALL 20 SUBSTITUTIONS AT SITE",
    dmsHeaderSuffix: "(CLICK BAR TO INSPECT)",
    admetMicro: "MEDICINAL CHEMISTRY FILTERING",
    admetTitle: "Lipinski Rule-of-5, Veber & Bickerton QED Gauge",
    syncFrom: "SYNC FROM",
    ro5Compliant: "RO5 COMPLIANT",
    ro5ViolationsSuffix: "RO5 VIOLATIONS",
    qedScoreLabel: "BICKERTON QED SCORE",
    bbbLabel: "BLOOD-BRAIN BARRIER (logBB)",
    giBioavailLabel: "GI ORAL ABSORPTION / BIOAVAIL",
    passBadge: "PASS",
    violationBadge: "VIOLATION",
    mwLabel: "Molecular Weight (Da)",
    logpLabel: "cLogP Lipophilicity",
    tpsaLabel: "TPSA Polar Surface (A^2)",
    hbdHbaLabel: "H-Bond Donors / Acceptors",
    exportMicro: "COORDINATE SERIALIZATION",
    exportTitle: "RCSB PDB / mmCIF Atomic Coordinate Export",
    exportDesc:
      "Outputs standards-compliant fixed-column ATOM backbone/sidechain records encoding AlphaFold pLDDT confidence into the B-factor column (cols 61-66), plus docked ligand HETATM and CONECT bond tables at the live 3D pose.",
    downloadCoordsPrefix: "DOWNLOAD",
    exportAdmetJson: "EXPORT ADMET JSON DOSSIER",
    recordsSuffix: "RECORDS",
    mdMicro: "100 NS EXPLICIT-SOLVENT MOLECULAR DYNAMICS",
    mdTitle: "Backbone & Ligand RMSD + MM-GBSA Trajectory Simulator",
    mdPreset300: "300 K PHYSIO",
    mdPreset310: "310 K BODY (37C)",
    mdPreset340: "340 K DENATURE",
    mdPresetClash: "CLASH EJECT",
    mdTempLabel: "Simulation Temperature (K)",
    mdIonicLabel: "NaCl Ionic Strength (M)",
    mdHorizonLabel: "Trajectory Horizon (ns)",
    mdMaxLigRmsd: "MAX LIGAND RMSD",
    mdMeanBbRmsd: "MEAN BACKBONE RMSD",
    mdMeanMmgbsa: "MEAN MM-GBSA dG",
    mdResidenceScore: "RESIDENCE STABILITY",
    mdUnbindDetected: "UNBOUND AT",
    mdBoundLocked: "BOUND LOCK < 3.5 A",
    mdChartTitle: "RMSD TRAJECTORY (ANGSTROM) VS 3.50 A UNBINDING GATE",
    mdMmgbsaChartTitle: "MM-GBSA BINDING FREE ENERGY (KCAL/MOL)",
    mdBackboneLegend: "Backbone C-alpha",
    mdLigandLegend: "Ligand Heavy-Atom",
    mdThresholdLegend: "Unbinding Gate (3.5 A)",
    mdHoverHint: "Hover or click chart to scrub nanosecond frame telemetry",
    pkMicro: "1-COMPARTMENT ORAL PHARMACOKINETICS & HILL EMAX",
    pkTitle: "72-Hour Plasma Concentration vs Therapeutic Window",
    pkPresetStd: "80 mg QD (LOCK)",
    pkPresetBid: "40 mg BID (SMOOTH)",
    pkPresetToxic: "240 mg QD (TOXIC)",
    pkPresetLow: "10 mg QD (LOW)",
    pkDoseLabel: "Oral Dose (mg)",
    pkBioavailLabel: "Oral Bioavailability (F)",
    pkHalfLifeLabel: "Elimination Half-Life t1/2 (h)",
    pkVdLabel: "Distribution Volume Vd (L)",
    pkIntervalLabel: "Dosing Interval (h)",
    pkToxicCeilLabel: "Toxic C_max Ceiling (nM)",
    pkAutoIc50Label: "Auto-sync Target IC50 from Docking Kd (25x cellular shift)",
    pkManualIc50Label: "Target Cellular IC50 Floor (nM)",
    pkCmaxTmax: "PEAK C_max / T_max",
    pkWindowCov: "THERAPEUTIC WINDOW",
    pkTargetOcc: "MEAN TARGET OCCUPANCY",
    pkAucClearance: "AUC (0-72h) / CL",
    pkChartTitle: "72-HOUR PLASMA CONCENTRATION (nM) VS IC50 & TOXIC CEILING",
    pkWindowBandLegend: "Therapeutic Window",
    pkToxicBandLegend: "Toxic Zone (> C_max)",
    pkConcLegend: "Plasma C(t) nM",
    pkHoverHint: "Hover or click curve to inspect plasma concentration and Hill occupancy",
    gateMicro: "PRE-CLINICAL LEAD OPTIMIZATION READINESS GATE",
    gateTitle: "Unified Structural, Dynamics, PK/PD & ADMET Decision Matrix",
    gateDocking: "Docking Affinity (dG <= -9.0)",
    gateMd: "100 ns MD Lock (RMSD <= 3.5 A)",
    gatePkpd: "72h PK/PD Window (>= 75%, Safe)",
    gateAdmet: "Lipinski Rule-of-5 Compliance",
    gateVerdictGo: "GO // ADVANCE TO PRE-CLINICAL IND",
    gateVerdictHold: "HOLD // LEAD OPTIMIZATION REQUIRED",
    exportPreclinicalBtn: "EXPORT PRE-CLINICAL JSON REPORT",
    ifMicro: "PROTEINMPNN-STYLE BACKBONE INVERSE FOLDING",
    ifTitle: "Sequence Redesign, Kyte-Doolittle Hydropathy & Developability",
    ifOptimizeBtn: "OPTIMIZE THERMOSTABLE CONSENSUS (T=0.15)",
    ifBaselineBtn: "BASELINE CONSENSUS (T=0.25)",
    ifExploreBtn: "DIVERSITY EXPLORATION (T=0.80)",
    ifTempLabel: "Boltzmann Sampling Temperature (T)",
    ifSeedLabel: "Deterministic Design Seed",
    ifSurfaceToggle: "Surface Gatekeeper Solubility Redesign (remove aggregation patches)",
    ifPocketToggle: "Lock Active-Site Pocket Anchor Residues",
    ifKpiRecovery: "SEQUENCE RECOVERY",
    ifKpiEntropy: "SHANNON ENTROPY / PERP",
    ifKpiPiCharge: "ISOELECTRIC pI / pH 7.4",
    ifKpiAggDev: "AGGREGATION / DEV SCORE",
    ifChartTitle: "KYTE-DOOLITTLE 7-RESIDUE HYDROPATHY & AGGREGATION HOTSPOTS",
    ifEntropyChartTitle: "PER-RESIDUE SHANNON ENTROPY (BITS)",
    ifWtLegend: "Wild-Type KD7",
    ifDesignedLegend: "Designed KD7",
    ifThresholdLegend: "Aggregation Gate (+1.60)",
    ifHoverHint: "Hover or click residue position to inspect Boltzmann probability and hydropathy",
    ifAlignMicro: "SEQUENCE ALIGNMENT DIFF",
    ifAlignTitle: "Wild-Type vs Backbone-Designed Sequence",
    ifWtLabel: "WT",
    ifDesLabel: "DESIGN",
    ifMutatedLegend: "Redesigned Substitution",
    ifAnchorLegend: "Locked Pocket Anchor",
    ifPatchMicro: "AGGREGATION-PRONE HYDROPHOBIC PATCHES (KD7 >= +1.60)",
    ifPatchClear:
      "Zero aggregation-prone hydrophobic patches detected across the 7-residue sliding window. Sequence meets low-risk soluble biologic developability criteria.",
    ifFastaMicro: "SEQUENCE SERIALIZATION",
    ifFastaTitle: "Multi-FASTA Sequence Export (Wild-Type + Designed)",
    ifDownloadFasta: "EXPORT FASTA (.fasta)",
    footerLeft: "HELIX PROTEIN FORGE V3.0 // DETERMINISTIC BIOPHYSICS ENGINE (PYTHON 3.12 FASTAPI + TS TWIN)",
    footerRight: "ARCHITECTED BY TRUONG VAN TINH // CAMBRIDGE STRUCTURAL LAB DAYLIGHT",
  },
  vi: {
    mastheadMicro: "PHÒNG THÍ NGHIỆM SINH HỌC CẤU TRÚC TÍNH TOÁN // V3.0",
    targetLabel: "MỤC TIÊU PROTEIN ĐIỀU TRỊ",
    ligandLabel: "PHÂN TỬ NHỎ (LIGAND)",
    langToggleAria: "Chuyển ngôn ngữ giao diện",
    kpiDgLabel: "NĂNG LƯỢNG GẮN KẾT (dG)",
    kpiKdLabel: "HẰNG SỐ PHÂN LY Kd / pKd",
    kpiPlddtLabel: "ĐỘ TIN CẬY ALPHAFOLD pLDDT",
    kpiContactsLabel: "TƯƠNG TÁC PHI CỘNG HÓA TRỊ",
    kpiAdmetLabel: "LUẬT LIPINSKI RO5 & QED",
    hbondsWord: "Liên kết H",
    clashesWord: "Va chạm",
    ramaFavoredSub: "Rama tối ưu",
    resUnit: "acid amin",
    ro5Pass: "ĐẠT CHUẨN",
    ro5Fail: "VƯỢT RO5",
    tab1: "01 // GẤP 3D & DOCKING",
    tab2: "02 // RAMACHANDRAN & ddG",
    tab3: "03 // ADMET & XUẤT PDB",
    tab4: "04 // MD RMSD & PK/PD",
    tab5: "05 // THIẾT KẾ CHUỖI & ĐỘ TAN",
    loadingModule: "ĐANG NẠP MÔ-ĐUN LÝ SINH...",
    camLabel: "GÓC NHÌN",
    camPocket: "TÚI HOẠT ĐỘNG",
    camFullRibbon: "TOÀN MẠCH",
    camSideCleft: "MẶT CẮT BÊN",
    camTop: "TRÊN XUỐNG",
    orbitOn: "XOAY TỰ ĐỘNG",
    orbitPaused: "TẠM DỪNG",
    plddtSpectrumTitle: "PHỔ ĐỘ TIN CẬY ALPHAFOLD pLDDT",
    plddtVeryHigh: ">90 Rất cao",
    plddtConfident: "70-90 Tin cậy",
    plddtLow: "50-70 Thấp",
    plddtDisordered: "<50 Linh hoạt",
    hbondLaser: "Cầu liên kết H",
    stericClashLegend: "Va chạm không gian",
    pocketAnchorPrefix: "ĐIỂM NEO TÚI GẮN",
    activeLigandMech: "Cơ chế tác dụng Ligand",
    clickResidueHint:
      "Bấm vào bất kỳ hạt C-alpha hoặc mạch bên nào trong 3D để đồng bộ phân tích trên bản đồ Ramachandran và quét đột biến ddG.",
    poseConsoleMicro: "BẢNG ĐIỀU KHIỂN TƯ THẾ DOCKING VINA",
    poseConsoleTitle: "Tịnh tiến, Xoay góc xoắn & Môi trường đệm",
    presetOptimal: "KHÓA TỐI ƯU",
    presetClash: "GÂY VA CHẠM",
    presetTorsion: "XOAY 90 ĐỘ",
    presetEject: "ĐẨY LIGAND RA",
    offsetX: "Dịch chuyển Ligand X (Angstrom)",
    offsetY: "Dịch chuyển Ligand Y (Angstrom)",
    offsetZ: "Dịch chuyển Ligand Z (Angstrom)",
    torsionAngle: "Góc xoắn cấu hình (Torsion)",
    bufferPh: "Độ pH dung dịch",
    temperature: "Nhiệt độ",
    energyDecompMicro: "PHÂN RÃ THÀNH PHẦN NĂNG LƯỢNG (KCAL/MOL)",
    energyHbond: "Liên kết Hydro định hướng",
    energyVdw: "Lực van der Waals Lennard-Jones",
    energyHydrophobic: "Vùi lấp kỵ nước trong túi",
    energyElectrostatic: "Tĩnh điện / ion hóa pH",
    energyTorsional: "Tổn hao Entropy góc xoắn",
    energyClashWall: "Rào phạt va chạm không gian",
    clashAlertsMicro: "CẢNH BÁO VA CHẠM KHÔNG GIAN (< 2.35 A)",
    activeHbondsMicro: "CẦU LIÊN KẾT HYDRO ĐANG HOẠT ĐỘNG",
    noHbondsEmpty:
      "Không có liên kết Hydro định hướng trong ngưỡng 3.50 A. Đưa ligand về tâm túi để khôi phục trạng thái khóa nanomolar.",
    ramaMicro: "KIỂM ĐỊNH GÓC NHỊ DIỆN KHÔNG GIAN",
    ramaTitle: "Bản đồ Góc xoắn Ramachandran (phi, psi)",
    ramaModeClass: "PHÂN LOẠI STERIC",
    ramaModeSs: "CẤU TRÚC BẬC HAI",
    ramaFavored: "VÙNG TỐI ƯU (FAVORED)",
    ramaAllowed: "VÙNG CHO PHÉP (ALLOWED)",
    ramaOutliers: "NGOẠI LỆ BIẾN DẠNG",
    ramaResSub: "acid amin",
    ramaBridgeSub: "vùng cầu nối / vòng gập",
    ramaStrainedSub: "đỉnh vòng loop căng",
    inspectedResidue: "ACID AMIN ĐANG KIỂM TRA",
    segment: "Phân đoạn",
    secondarySs: "Cấu trúc bậc 2",
    plddtZone: "pLDDT / Vùng",
    ramaPotential: "Thế năng Rama",
    pocketBurial: "Độ vùi trong túi",
    phiAxisTitle: "GÓC NHỊ DIỆN PHI (ĐỘ)",
    psiAxisTitle: "GÓC NHỊ DIỆN PSI (ĐỘ)",
    mutMicro: "ĐỘ BỀN NHIỆT ĐỘNG & KHÁNG THUỐC",
    mutTitle: "Máy quét Đột biến điểm ddG & Hồ sơ 20 Acid amin",
    clinicalPresets: "ĐỘT BIẾN LÂM SÀNG ĐIỂN HÌNH",
    residueSite: "VỊ TRÍ ACID AMIN",
    subAminoAcid: "ACID AMIN THAY THẾ",
    foldingDdg: "ddG ĐỘ BỀN GẤP",
    destabilizesHint: "kcal/mol (+ mất ổn định)",
    bindingResDdg: "ddG KHÁNG GẮN KẾT",
    activeCleftAnchor: "Điểm neo túi hoạt động",
    distalSite: "Vị trí dị lập thể xa",
    kdAffinityShift: "HỆ SỐ DỊCH Kd",
    contextLabel: "BỐI CẢNH",
    hydroSolvation: "Solvat hóa lõi kỵ nước",
    stericVolume: "Căng thể tích / lỗ hổng",
    secondaryProp: "Thiên hướng cấu trúc bậc 2",
    buriedElectrostatic: "Căng tĩnh điện trong lõi",
    dmsHeaderPrefix: "QUÉT ĐỘT BIẾN SÂU // 20 THAY THẾ TẠI VỊ TRÍ",
    dmsHeaderSuffix: "(BẤM CỘT ĐỂ XEM)",
    admetMicro: "SÀNG LỌC HÓA DƯỢC ADMET",
    admetTitle: "Luật Lipinski Rule-of-5, Veber & Chỉ số QED Bickerton",
    syncFrom: "ĐỒNG BỘ TỪ",
    ro5Compliant: "ĐẠT LUẬT RO5",
    ro5ViolationsSuffix: "VI PHẠM RO5",
    qedScoreLabel: "CHỈ SỐ QED BICKERTON",
    bbbLabel: "HÀNG RÀO MÁU NÃO (logBB)",
    giBioavailLabel: "HẤP THU RUỘT / SINH KHẢ DỤNG",
    passBadge: "ĐẠT",
    violationBadge: "VI PHẠM",
    mwLabel: "Khối lượng phân tử (Da)",
    logpLabel: "Độ ưa mỡ cLogP",
    tpsaLabel: "Diện tích cực TPSA (A^2)",
    hbdHbaLabel: "Cho H (HBD) / Nhận H (HBA)",
    exportMicro: "CHUẨN HÓA TỌA ĐỘ NGUYÊN TỬ",
    exportTitle: "Xuất File Tọa độ Chuẩn RCSB PDB / mmCIF",
    exportDesc:
      "Xuất các bản ghi ATOM cột cố định chuẩn RCSB với chỉ số tin cậy AlphaFold pLDDT ghi vào cột B-factor (cột 61-66), kèm HETATM và bảng liên kết CONECT cho ligand tại tư thế 3D hiện tại.",
    downloadCoordsPrefix: "TẢI XUỐNG",
    exportAdmetJson: "XUẤT HỒ SƠ ADMET JSON",
    recordsSuffix: "BẢN GHI",
    mdMicro: "MÔ PHỎNG ĐỘNG LỰC HỌC PHÂN TỬ 100 NS",
    mdTitle: "Quỹ đạo RMSD Khung xương & Ligand + Năng lượng MM-GBSA",
    mdPreset300: "300 K SINH LÝ",
    mdPreset310: "310 K THÂN NHIỆT",
    mdPreset340: "340 K BIẾN TÍNH",
    mdPresetClash: "ĐẨY DO VA CHẠM",
    mdTempLabel: "Nhiệt độ mô phỏng (K)",
    mdIonicLabel: "Cường độ ion NaCl (M)",
    mdHorizonLabel: "Thời lượng quỹ đạo (ns)",
    mdMaxLigRmsd: "RMSD LIGAND CỰC ĐẠI",
    mdMeanBbRmsd: "RMSD KHUNG XƯƠNG TB",
    mdMeanMmgbsa: "MM-GBSA TRUNG BÌNH",
    mdResidenceScore: "ĐIỂM ỔN ĐỊNH LƯU TÚI",
    mdUnbindDetected: "TÁCH LIGAND LÚC",
    mdBoundLocked: "KHÓA ỔN ĐỊNH < 3.5 A",
    mdChartTitle: "QUỸ ĐẠO RMSD (ANGSTROM) SO VỚI NGƯỠNG TÁCH 3.50 A",
    mdMmgbsaChartTitle: "NĂNG LƯỢNG TỰ DO GẮN KẾT MM-GBSA (KCAL/MOL)",
    mdBackboneLegend: "Khung C-alpha",
    mdLigandLegend: "Ligand nguyên tử nặng",
    mdThresholdLegend: "Ngưỡng tách (3.5 A)",
    mdHoverHint: "Di chuột hoặc bấm vào biểu đồ để đọc thông số từng nano-giây",
    pkMicro: "DƯỢC ĐỘNG HỌC 1 NGĂN ĐƯỜNG UỐNG & HILL EMAX",
    pkTitle: "Nồng độ Huyết tương 72 Giờ & Cửa sổ Điều trị",
    pkPresetStd: "80 mg QD (CHUẨN)",
    pkPresetBid: "40 mg BID (ÊM)",
    pkPresetToxic: "240 mg QD (ĐỘC)",
    pkPresetLow: "10 mg QD (THẤP)",
    pkDoseLabel: "Liều uống mỗi lần (mg)",
    pkBioavailLabel: "Sinh khả dụng đường uống (F)",
    pkHalfLifeLabel: "Thời gian bán thải t1/2 (giờ)",
    pkVdLabel: "Thể tích phân bố Vd (Lít)",
    pkIntervalLabel: "Khoảng cách liều (giờ)",
    pkToxicCeilLabel: "Ngưỡng trần độc tính C_max (nM)",
    pkAutoIc50Label: "Tự động đồng bộ IC50 mục tiêu từ Docking Kd (hệ số 25x tế bào)",
    pkManualIc50Label: "Ngưỡng sàn hiệu lực IC50 (nM)",
    pkCmaxTmax: "ĐỈNH C_max / T_max",
    pkWindowCov: "ĐỘ PHỦ CỬA SỔ ĐIỀU TRỊ",
    pkTargetOcc: "ĐỘ CHIẾM ĐÍCH TRUNG BÌNH",
    pkAucClearance: "AUC (0-72h) / ĐỘ THANH THẢI",
    pkChartTitle: "NỒNG ĐỘ HUYẾT TƯƠNG 72 GIỜ (nM) VS IC50 & TRẦN ĐỘC TÍNH",
    pkWindowBandLegend: "Cửa sổ điều trị",
    pkToxicBandLegend: "Vùng độc tính (> C_max)",
    pkConcLegend: "Nồng độ C(t) nM",
    pkHoverHint: "Di chuột hoặc bấm lên đường cong để kiểm tra C(t) và độ chiếm đích Hill",
    gateMicro: "CỔNG KIỂM DUYỆT TỐI ƯU HÓA TIỀN LÂM SÀNG",
    gateTitle: "Ma trận Quyết định Cấu trúc, Động lực học, PK/PD & ADMET",
    gateDocking: "Ái lực Docking (dG <= -9.0)",
    gateMd: "Ổn định MD 100 ns (RMSD <= 3.5 A)",
    gatePkpd: "Cửa sổ PK/PD 72h (>= 75%, An toàn)",
    gateAdmet: "Tuân thủ Luật Lipinski Ro5",
    gateVerdictGo: "ĐẠT // TIẾN LÊN HỒ SƠ TIỀN LÂM SÀNG IND",
    gateVerdictHold: "TẠM DỪNG // CẦN TỐI ƯU HÓA PHÂN TỬ",
    exportPreclinicalBtn: "XUẤT BÁO CÁO TIỀN LÂM SÀNG JSON",
    ifMicro: "THIẾT KẾ CHUỖI NGƯỢC KIỂU PROTEINMPNN",
    ifTitle: "Tối ưu Chuỗi Acid Amin, Biểu đồ Kyte-Doolittle & Khả năng Phát triển",
    ifOptimizeBtn: "TỐI ƯU ĐỒNG THUẬN BỀN NHIỆT (T=0.15)",
    ifBaselineBtn: "CHUẨN CƠ SỞ (T=0.25)",
    ifExploreBtn: "KHÁM PHÁ ĐA DẠNG (T=0.80)",
    ifTempLabel: "Nhiệt độ lấy mẫu Boltzmann (T)",
    ifSeedLabel: "Hạt giống thiết kế xác định (Seed)",
    ifSurfaceToggle: "Tối ưu độ tan bề mặt (thay thế mảng kỵ nước gây kết tụ)",
    ifPocketToggle: "Khóa cố định các acid amin neo túi hoạt động",
    ifKpiRecovery: "PHỤC HỒI CHUỖI",
    ifKpiEntropy: "ENTROPY SHANNON / PERP",
    ifKpiPiCharge: "ĐIỂM ĐẲNG ĐIỆN pI / pH 7.4",
    ifKpiAggDev: "KẾT TỤ / ĐIỂM PHÁT TRIỂN",
    ifChartTitle: "BIỂU ĐỒ KỴ NƯỚC KYTE-DOOLITTLE 7 ACID AMIN & VÙNG KẾT TỤ",
    ifEntropyChartTitle: "ENTROPY SHANNON TỪNG VỊ TRÍ (BITS)",
    ifWtLegend: "Chuỗi gốc WT KD7",
    ifDesignedLegend: "Chuỗi thiết kế KD7",
    ifThresholdLegend: "Ngưỡng kết tụ (+1.60)",
    ifHoverHint: "Di chuột hoặc bấm lên vị trí để xem xác suất Boltzmann và độ kỵ nước",
    ifAlignMicro: "SO SÁNH CĂN HÀNG CHUỖI",
    ifAlignTitle: "Chuỗi Gốc (Wild-Type) so với Chuỗi Thiết kế ProteinMPNN",
    ifWtLabel: "GỐC",
    ifDesLabel: "MỚI",
    ifMutatedLegend: "Vị trí đột biến thiết kế",
    ifAnchorLegend: "Điểm neo túi khóa cố định",
    ifPatchMicro: "MẢNG KỴ NƯỚC CÓ NGUY CƠ KẾT TỤ (KD7 >= +1.60)",
    ifPatchClear:
      "Không phát hiện mảng kỵ nước kết tụ nào trên cửa sổ trượt 7 acid amin. Chuỗi đạt tiêu chuẩn độ tan sinh học rủi ro thấp.",
    ifFastaMicro: "CHUẨN HÓA CHUỖI SINH HỌC",
    ifFastaTitle: "Xuất Chuỗi Đa FASTA (Chuỗi Gốc + Thiết kế)",
    ifDownloadFasta: "XUẤT FILE FASTA (.fasta)",
    footerLeft: "HELIX PROTEIN FORGE V3.0 // ĐỘNG CƠ LÝ SINH XÁC ĐỊNH (PYTHON 3.12 FASTAPI + TS TWIN)",
    footerRight: "KIẾN TRÚC BỞI TRƯƠNG VĂN TÌNH // CAMBRIDGE STRUCTURAL LAB DAYLIGHT",
  },
};
