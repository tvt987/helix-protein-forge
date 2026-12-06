# 01. Tổng Quan Dự Án / Project Overview — Helix Protein Forge v3.0

> **Song ngữ / Bilingual Engineering Dossier (VI / EN)**
> **Repository**: `helix-protein-forge` | **Studio**: `web/helix-studio` (React 18 + Three.js WebGL2) | **Backend**: `services/biophysics-engine-python` (Python 3.12 + FastAPI)

---

## 1. Tóm Tắt Điều Hành / Executive Summary

**Tiếng Việt:**
**Helix Protein Forge (v3.0)** là nền tảng sinh học cấu trúc tính toán (Computational Structural Biology) và thiết kế thuốc tiền lâm sàng chạy trực tiếp trên trình duyệt kèm dịch vụ backend lý sinh song song. Dự án hợp nhất trọn vẹn 5 bài toán cốt lõi của quy trình phát hiện thuốc hiện đại vào một hệ sinh thái duy nhất: gấp cuộn protein 3D tham số theo chuẩn AlphaFold `pLDDT`, gắn kết phân tử (Molecular Docking) theo hàm năng lượng Vina & nhiệt động lực học Gibbs `Kd`, thẩm định hình học Ramachandran `(phi, psi)` và quét đột biến kháng thuốc `ddG`, chấm điểm dược động học ADMET / Lipinski Rule-of-5 / xuất chuẩn cấu trúc `.pdb` và `.cif`, mô phỏng động lực học phân tử `100 ns MD` & dược động học uống `72h PK/PD`, cùng động cơ thiết kế chuỗi ngược kiểu **ProteinMPNN Inverse Folding**.

Điểm đột phá kỹ thuật của hệ thống là kiến trúc **Deterministic Twin 1:1** giữa động cơ Python 3.12 (`services/biophysics-engine-python/app/protein_physics.py`, `100` bài kiểm thử pytest) và bản song sinh TypeScript trên trình duyệt (`web/helix-studio/src/engines/proteinEngine.ts`, hơn `111` bài kiểm thử Vitest), được kiểm chứng chéo bằng bộ vector chuẩn `tests/golden_vectors.json` kết hợp sân khấu 3D **Living Cryo-EM Biolab** tương tác mượt ở 60 FPS.

**English:**
**Helix Protein Forge (v3.0)** is an end-to-end Computational Structural Biology and pre-clinical drug discovery workbench pairing a compiled **Python 3.12 FastAPI biophysics engine** (`100` pytest tests) with a 1:1 deterministic **TypeScript browser twin** (`111+` Vitest tests) and a full-bleed **Three.js WebGL2 Cryo-EM theater**. It unifies five core translational discovery workflows inside a zero-install studio: parametric 3D protein folding with AlphaFold-scale `pLDDT`, Vina-inspired molecular docking and exact Gibbs `Kd (nM)` thermodynamics, Ramachandran `(phi, psi)` steric validation with clinical resistance `ddG` deep mutational scanning, Lipinski Rule-of-5 / Bickerton QED / Clark `logBB` ADMET profiling with RCSB `.pdb` / `.cif` serialization, deterministic `100 ns` Molecular Dynamics (`RMSD` & `MM-GBSA`) coupled with `72h` oral `PK/PD` dosing simulation, and **ProteinMPNN-style Inverse Folding** with biologic developability guards.

---

## 2. Bài Toán Thực Tế & Mục Tiêu Hệ Thống / Real-World Domain Problem & System Goals

### Bài toán ngành dược sinh học (Industry Bottlenecks)
Trong nghiên cứu tiền lâm sàng (pre-clinical discovery), các nhóm sinh học cấu trúc và hóa dược thường phải rời rạc hóa công việc qua 5-6 công cụ riêng biệt (PyMOL/ChimeraX để xem 3D, AutoDock Vina cho docking, FoldX/Rosetta cho `ddG`, GROMACS cho quỹ đạo MD, phần mềm PK/PD rời rạc, và pipeline ProteinMPNN trên cụm GPU):

1. **Đứt gãy giữa hình ảnh 3D và số liệu nhiệt động lực học**: Thay đổi tư thế phối tử (ligand pose) hoặc mô phỏng đột biến kháng thuốc như **EGFR T790M** thường mất hàng phút chạy batch mà không thấy ngay phản hồi cầu liên kết hydro và va chạm không gian (steric clash).
2. **Sai lệch kết quả giữa máy chủ nghiên cứu và giao diện hiển thị**: Logic tính toán trên UI và backend dễ bị trôi (drift) khi thiếu bộ chuẩn kiểm thử vector đồng nhất.
3. **Rủi ro thất bại ở giai đoạn phát triển sinh phẩm (Developability & PK/PD)**: Một ứng viên có ái lực nanomolar (`Kd < 5 nM`) vẫn có thể thất bại nếu tụ đám kỵ nước (aggregation patches `KD7 >= +1.60`), trượt cửa sổ điều trị huyết tương (`C_max > Toxic ceiling`), hoặc bung khỏi túi gắn ở nhiệt độ sinh lý (`RMSD > 3.50 A`).

### Mục tiêu thiết kế (Architectural Goals)
- **Tất định tuyệt đối 1:1 (1:1 Deterministic Parity)**: Mọi chỉ số `dG`, `Kd`, `TM-score`, `SASA`, `APBS`, `ddG`, `QED`, `RMSD`, `C_max`, `pI`, và `FASTA` phải khớp chính xác giữa Python FastAPI và TypeScript client.
- **Tương tác 3D trực quan tức thì**: Phản hồi thời gian thực khi kéo thanh trượt dịch chuyển `X/Z`, góc xoắn `Torsion`, độ `pH` đệm, nhiệt độ `Temp K`, hoặc kích hoạt đột biến kháng thuốc trực tiếp trên cấu trúc 3D.
- **Trình diễn phòng thí nghiệm sống Cryo-EM (Living Cryo-EM Biolab)**: Biên đạo trực quan hóa 4 pha nghiên cứu cấu trúc (`Cryo-EM Scan -> Ligand Dock -> H-Bond Lock -> Lead Validated`) bằng hệ nhân vật và thiết bị 3D sống động.
- **Bảo mật & sẵn sàng triển khai thực tế**: Khóa chặt bằng Strict OWASP Content-Security-Policy, zero-SAST, chia tách gói mã `React.lazy`, và liên kết chia sẻ trạng thái ký số SHA-256 (`?replay=<token>`).

---

## 3. Danh Mục Mục Tiêu Điều Trị & Phối Tử Chuẩn / Curated Therapeutic Targets & Ligands

Hệ thống tích hợp sẵn **4 mục tiêu protein điều trị lâm sàng** (`TARGETS_SPEC`) và **5 phân tử thuốc đối chiếu** (`LIGANDS_SPEC`) với tọa độ khung C-alpha, mỏ neo túi gắn kết (pocket anchors), và các đột biến kháng thuốc thực tế:

### 3.1. Bốn Mục Tiêu Protein (Curated Protein Targets)

| Target ID | Tên Mục Tiêu / Target Name | PDB ID | UniProt | Lĩnh Vực Điều Trị / Therapeutic Area | Phối Tử Mặc Định | Mean pLDDT | Native dG (kcal/mol) | Đột Biến Lâm Sàng Tiêu Biểu |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `egfr-kinase` | **EGFR Kinase Domain** | `4ZAU` | `P00533` | Oncology (NSCLC Tyrosine Kinase) | Osimertinib | `81.01` | `-12.31` | `T790M`, `L858R`, `C795S`, `K745A` |
| `sars-mpro` | **SARS-CoV-2 Mpro Protease** | `7RFW` | `P0DTD1` | Antiviral (3CLpro Main Protease) | Nirmatrelvir | `82.58` | `-12.59` | `E166V`, `H41A`, `C145S`, `S144A` |
| `glp1r-agonist` | **GLP-1R Peptide Agonist Complex** | `6X18` | `P43220` | Metabolic / Endocrine (Class B GPCR) | Orforglipron | `84.28` | `-12.42` | `R195A`, `Y152F`, `W145A`, `E365D` |
| `kras-g12c` | **KRAS G12C Oncoprotein** | `6OIM` | `P01116` | Oncology (Switch-II Allosteric GTPase) | Sotorasib | `80.58` | `-13.71` | `C12G`, `C12D`, `Y96D`, `Q61H` |

### 3.2. Năm Phối Tử Phân Tử Nhỏ (Curated Small-Molecule Ligands)

| Ligand ID | Tên Thuốc / Compound | ChEMBL ID | Công Thức | MW (Da) | LogP | HBD / HBA | TPSA (A^2) | Hồ Sơ ADMET / Cơ Chế |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `osimertinib` | **Osimertinib (AZD9291)** | `CHEMBL3353410` | `C28H33N7O2` | `499.61` | `3.74` | `2 / 7` | `87.55` | 3rd-gen irreversible EGFR T790M/L858R inhibitor |
| `gefitinib` | **Gefitinib (ZD1839)** | `CHEMBL939` | `C22H24ClFN4O3` | `446.90` | `4.15` | `1 / 7` | `68.74` | 1st-gen reversible EGFR TKI (0 Ro5 violations, QED `0.848`, CNS penetrant) |
| `nirmatrelvir` | **Nirmatrelvir (PF-07321332)** | `CHEMBL4802135` | `C23H32F3N5O4` | `499.53` | `1.82` | `3 / 6` | `131.40` | Peptidomimetic nitrile covalent SARS-CoV-2 Mpro inhibitor |
| `sotorasib` | **Sotorasib (AMG-510)** | `CHEMBL4594350` | `C30H30F2N6O3` | `560.59` | `4.12` | `1 / 7` | `102.31` | Covalent KRAS G12C Switch-II inhibitor (1 Ro5 violation, passes Ro5) |
| `orforglipron` | **Orforglipron (LY3502970)** | `CHEMBL4650284` | `C48H48F2N10O5` | `882.97` | `5.48` | `2 / 11` | `149.20` | Non-peptide oral bRo5 GLP-1R agonist (3 violations, QED `0.269`, peripheral) |

---

## 4. Năm Phân Hệ Chức Năng Cốt Lõi / Five Integrated Computational Workbenches

1. **Sân Khấu Cryo-EM 3D & Gắn Kết Phân Tử (`ProteinViewport3D` + `DockingControlRail`)**:
   - Dựng dải băng polypeptide liên tục theo khung parallel-transport Bishop (`Helix`, `Sheet` có mũi tên 3D đầu C, `Loop` mềm), bề mặt điện thế tĩnh điện **Connolly SAS / APBS** cắt lớp mở khe hoạt động, `14` phân tử nước tinh thể `H2O` góc liên kết chuẩn `104.5 deg`, thanh tỷ lệ `10 A`, hệ trục tinh thể `(a, b, c)`, thước đo khoảng cách 3D (`Ruler A`), và bộ phân rã 6 thành phần năng lượng Vina theo thời gian thực.
2. **Phòng Thẩm Định Ramachandran & Quét Đột Biến `ddG` (`RamachandranPlot` + `MutationLab`)**:
   - Biểu đồ phân tán góc nhị diện `(phi, psi)` phân vùng `FAVORED` / `ALLOWED` / `OUTLIER` (`ALPHA_R`, `BETA`, `PPII`, `ALPHA_L`, `BRIDGE`, `GLY_SYMMETRIC`) đồng bộ với tính toán đột biến điểm `ddG_fold`, `ddG_bind`, hệ số suy giảm ái lực `Kd fold-shift` (ví dụ `T790M -> 12.53x`, `E166V -> 187.2x`), và quét bão hòa toàn bộ **20 acid amin (Deep Mutational Scanning)**.
3. **Phòng ADMET, Lipinski Rule-of-5 & Xuất Cấu Trúc Chuẩn (`AdmetGauge`)**:
   - Radar 5 trục (`MW`, `LogP`, `HBD`, `HBA`, `TPSA`), tiêu chuẩn Veber, điểm **Bickerton QED**, độ thấm hàng rào máu não **Clark `logBB`**, xuất 1 chạm định dạng chuẩn **RCSB `.pdb`** (lưu `pLDDT` vào cột B-factor `61-66`, kèm `HETATM` và `CONECT`), **PDBx `.cif`**, và hồ sơ **Lead Dossier `.json`**.
4. **Phòng Động Lực Học Phân Tử `100 ns MD` & Dược Động Học `72h PK/PD` (`MdPkpdLab`)**:
   - Mô phỏng `51` khung quỹ đạo `100 ns` theo dõi `Backbone RMSD`, `Ligand RMSD`, và năng lượng tự do `MM-GBSA` (so sánh trạng thái cân bằng sinh lý `300 K` đạt `THERMALLY_STABLE` với biến tính nhiệt `340 K` bung thuốc vượt ngưỡng `3.50 A` tại `28.0 ns`).
   - Mô phỏng **1-Compartment Oral Bateman PK/PD** đa liều `72h` (`145` điểm thời gian) kết hợp hàm bão hòa đích **Hill `E_max`**, đối chiếu `C_max`, `C_trough`, `AUC`, và ma trận quyết định **4-Gate Pre-Clinical Go/No-Go**.
5. **Phòng Thiết Kế Chuỗi Ngược ProteinMPNN & Khả Năng Phát Triển Sinh Phẩm (`InverseFoldLab`)**:
   - Lấy mẫu Boltzmann theo khung xương với nhiệt độ `T in [0.10, 1.00]`, tính % khôi phục chuỗi, Shannon Entropy (bits), Perplexity (`2^H`), bộ phát hiện vùng tụ đám kỵ nước trượt 7 acid amin **Kyte-Doolittle (`KD7 >= +1.60`)**, điểm đẳng điện **Henderson-Hasselbalch `pI`** (chia đôi 40 bước chính xác `< 1e-11`), tối ưu đồng thuận bền nhiệt `T = 0.15` (xóa sạch vùng tụ đám trên `EGFR 3->0`, `KRAS G12C 8->0`), và xuất **Multi-FASTA**.

---

## 5. Hệ Nhân Vật & Thiết Bị Phòng Thí Nghiệm Sống 3D / Living Cryo-EM Biolab Actors

Bên cạnh phân tử protein và thuốc, `web/helix-studio/src/scene/livingBiolabActors.ts` kết hợp với bộ đạo diễn trạng thái `src/engines/biolabActivityDirector.ts` xây dựng **5 cụm thực thể 3D sống động** (vận hành hoàn toàn với **0 PointLights** và **0 cấp phát bộ nhớ heap mỗi khung hình**):

1. **Chuyên Gia Sinh Học Cấu Trúc Trưởng (Lead Structural Biologist)**: Nhân vật 3D có tỷ lệ điêu khắc hoàn chỉnh đứng trên bệ quan sát titan tích hợp, khuôn mặt sáng rõ với mắt 3D có điểm bắt sáng, lông mày biểu cảm theo pha nghiên cứu, kính bảo hộ khung titan mảnh, áo blouse trắng khoác ngoài đồng phục teal, tay phải cầm **bút chỉ thị phân tử (Molecular Stylus)** phát tia ngắm cyan vào túi gắn kết và tay trái thao tác trên bàn điều khiển.
2. **Bàn Điều Khiển Mật Độ Electron Cryo-EM Kính Sáng (Illuminated Glass Cryo-EM Console)**: Màn hình `512x320` vẽ bản đồ đồng mức Fourier `2.1 A`, đồ thị phễu năng lượng gắn kết `dG`, phổ thanh tin cậy `pLDDT`, màn chiếu hologram lơ lửng phía trên, và vòng xác nhận màu ngọc lục bảo.
3. **Chùm Tia Electron Cryo-EM & Vòng Quét Mật Độ (Cryo-EM Electron Beam Cone & Scan Ring)**: Cụm thấu kính điện từ phía trên, nón tia electron bán trong suốt viết bằng custom GLSL (`CryoElectronBeamConeGLSL`) cùng vòng quét kép di chuyển dọc theo trục phân tử protein.
4. **Đầu Dò Phối Tử & Phễu Dẫn Đường Tĩnh Điện (Ligand Docking Probe & Guidance Funnel)**: Mô hình dược chất 10 nguyên tử màu ngọc-vàng-coban trượt mượt theo đường cong `CatmullRomCurve3` cùng `12` hạt dẫn đường `InstancedMesh` hướng thẳng vào khe hoạt động.
5. **Hệ Cầu Liên Kết Hydro & Hào Quang Xác Nhận (H-Bond Lock Arcs & Lead Validated Stability Crown)**: `6` cầu nối liên kết hydro uốn cong đồng bộ trực tiếp vào tọa độ thật của các mỏ neo túi gắn (`syncPocketAnchors`), `18` hạt năng lượng `InstancedMesh`, vòng khóa kép, cùng hào quang vương miện ngọc lục bảo và `8` khối kim cương quay quanh khi ứng viên thuốc đạt chuẩn xác nhận.

---

## 6. Giá Trị Kinh Doanh & ROI Kỹ Thuật / Business Value & Engineering ROI

| Khía Cạnh / Dimension | Tác Động Định Lượng & Giá Trị Thực Tế / Quantifiable Impact & ROI |
| --- | --- |
| **Tốc Độ Tương Tác & Đánh Giá** | Rút gọn chu trình thẩm định `Docking -> Mutation -> ADMET -> MD/PK-PD -> Inverse Fold` từ hàng giờ chuyển đổi công cụ xuống phản hồi tức thì dưới mili-giây ngay trên trình duyệt. |
| **Độ Tin Cậy Song Sinh (Parity)** | Cặp động cơ Python 3.12 (`100` pytest) + TypeScript (`111+` Vitest) khớp tuyệt đối qua `tests/golden_vectors.json`, triệt tiêu rủi ro lệch công thức giữa bản trình diễn frontend và API backend sản xuất. |
| **Tái Lập Thí Nghiệm Bằng Chứng** | Cơ chế chia sẻ URL `?replay=<token>` dùng `SplitMix32 + FNV-1a + WebCrypto SHA-256` cho phép gửi nguyên trạng cấu hình thí nghiệm có kiểm chứng chống giả mạo chỉ bằng một đường dẫn. |
| **Hiệu Năng 60 FPS & Tối Ưu Tài Nguyên** | Tự động nhận diện GPU phần cứng vs SwiftShader phần mềm, `0 PointLights`, tự động ngắt tải GPU về `0%` qua sự kiện `tvt:pause-bg-webgl` khi mở hộp thoại hoặc chuyển tab. |
| **An Toàn Bảo Mật Doanh Nghiệp** | Chính sách **OWASP Strict CSP** (`script-src 'self'`, không `unsafe-eval`, không CDN bên ngoài), 0 cảnh báo SAST, phù hợp triển khai trong môi trường nghiên cứu dược phẩm nội bộ. |
