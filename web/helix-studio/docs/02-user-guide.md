# 02. Hướng Dẫn Sử Dụng / Interactive User Guide — Helix Protein Forge

> **Tài liệu hướng dẫn thao tác từng bước (VI / EN)** cho toàn bộ sân khấu Cryo-EM 3D, chuỗi hoạt động Phòng Thí Nghiệm Sống (`Living Biolab`), kịch bản chuẩn **EGFR Kinase 4ZAU + Osimertinib**, và 4 phân hệ phân tích lý sinh chuyên sâu.

---

## 1. Thanh Điều Hướng Chính & Thông Số Thời Gian Thực / Masthead & Live Telemetry

Ngay ở thanh trên cùng (`.cryo-masthead`), người dùng điều khiển cấu hình thí nghiệm cốt lõi và đọc nhanh 5 chỉ số sinh lý thời gian thực:

1. **Chọn Mục Tiêu Protein (`Target Selector`)**: Mặc định khởi chạy với **EGFR Kinase Domain (`4ZAU`)**. Có thể chuyển tức thì sang `SARS-CoV-2 Mpro Protease (7RFW)`, `GLP-1R Peptide Agonist Complex (6X18)`, hoặc `KRAS G12C Oncoprotein (6OIM)`. Khi đổi mục tiêu, hệ thống tự động nạp phối tử mặc định tương ứng, đồng bộ thông số ADMET, và đưa các thanh trượt tư thế về điểm chuẩn tối ưu (`0.00 A`).
2. **Chọn Phân Tử Thuốc (`Ligand Selector`)**: Mặc định nạp **Osimertinib (AZD9291)**. Có thể hoán đổi sang **Gefitinib (ZD1839)** để đối chiếu thuốc thế hệ 1 trên cùng túi gắn `EGFR 4ZAU`, hoặc thử gắn chéo phân tử khác họ (hệ thống sẽ cộng phạt lệch họ hóa học `+1.25 kcal/mol`).
3. **Dải Chỉ Số KPI Trực Tiếp (`Live Biophysical Telemetry`)**:
   - `dG`: Năng lượng tự do gắn kết (`-12.31 kcal/mol` ở trạng thái chuẩn EGFR `4ZAU` + Osimertinib; chuyển đỏ thẫm khi xảy ra va chạm không gian `STERIC_CLASH`).
   - `Kd`: Hằng số phân ly nhiệt động lực học tính chính xác theo `exp(dG / (R * T)) * 1e9` (tự động định dạng `pM`, `nM`, `uM`, `mM`).
   - `pLDDT`: Điểm tin cậy cấu trúc gấp cuộn trung bình (`81.0` trên EGFR `4ZAU`).
   - `TM`: Điểm tương đồng cấu trúc **Zhang-Skolnick TM-score**.
   - `SASA`: Tổng diện tích bề mặt tiếp xúc dung môi (`A^2`).
4. **Cụm Công Cụ Phải (`Masthead Actions`)**:
   - `REPLAY`: Mã hóa toàn bộ cấu hình hiện tại (mục tiêu, thuốc, `Offset X/Z`, `Torsion`, `pH`, `Temp K`, đột biến đang bật) thành mã thông báo URL `?replay=<token>` ký số SHA-256 và sao chép vào clipboard.
   - `.PDB`: Tải ngay tệp tọa độ chuẩn RCSB Protein Data Bank (`4ZAU_osimertinib.pdb`) có chứa `ATOM`, `HETATM`, và `CONECT`.
   - `Docs` / `Tài Liệu`: Mở trình đọc hồ sơ kỹ thuật 4 phần tích hợp ngay trong ứng dụng (tự động tạm dừng WebGL nền để tiết kiệm 100% tài nguyên GPU trong lúc đọc).
   - `EN / VI`: Chuyển đổi ngôn ngữ giao diện song ngữ Anh - Việt tức thì (hoặc nhấn phím `L`).
   - `?`: Bật/tắt bảng tra cứu phím tắt nhanh (`Studio Shortcuts`).

---

## 2. Điều Khiển Sân Khấu Cryo-EM 3D / 3D Cryo-EM Viewport Controls

### 2.1. Thao Tác Chuột & Tương Tác Nguyên Tử Trực Tiếp
- **Xoay quỹ đạo (Orbit)**: Nhấn giữ chuột trái và kéo trên khung 3D để xoay mượt quanh tâm khe hoạt động.
- **Phóng to / Thu nhỏ (Zoom)**: Giữ `Ctrl` + cuộn chuột (hoặc `Alt`/`Meta` + cuộn chuột), hoặc bấm trực tiếp hai nút `+` và `-` ở thanh công cụ góc dưới bên phải. Cuộn chuột thông thường không giữ phím bổ trợ được giữ nguyên để cuộn trang mượt mà xuống bàn phân tích bên dưới.
- **Di chuột tra cứu Acid Amin (Hover Inspector)**: Di chuột qua bất kỳ phân đoạn nào của chuỗi protein để hiển thị thẻ thông tin góc dưới bên trái gồm mã 3 chữ cái, số thứ tự (`resSeq`), phân đoạn cấu trúc, `pLDDT`, và cặp góc nhị diện `(phi, psi)`.
- **Nhấp chọn & Đột biến trực tiếp trên 3D**: Nhấp vào một acid amin mỏ neo trong khe hoạt động (như `Thr790`, `Met793`, `Cys795`, `Leu858`) để kích hoạt hoặc hoàn tác ngay đột biến kháng thuốc tương ứng (`T790M`, `L858R`, `C795S`) ngay trên mô hình 3D.

### 2.2. Thanh Điều Khiển Góc Trên Bên Trái (`stage-hud-tl`)
- **4 Góc Máy Chuẩn (`Camera Presets`)**:
  - `Pocket` (`Khe Gắn`): Góc nhìn tổng quan tối ưu thấy trọn vẹn protein gấp cuộn EGFR, khe hoạt động, cần quét lực nguyên tử Cryo-EM AFM, vòng kẹp quang học từ trường và vòng kẹp phân tử tự hành.
  - `Ribbon` (`Toàn Dải`): Lùi rộng toàn khung nhìn để bao quát toàn bộ khối dải băng cấu trúc bậc hai và bệ quang học.
  - `Cutaway` (`Cắt Lớp`): Cận cảnh macro (`radius = 15.2`) chui sát vào khe hoạt động để quan sát rõ từng cầu liên kết hydro và nguyên tử CPK của Osimertinib.
  - `Top` (`Đỉnh`): Góc nhìn từ trên trục chùm tia electron xuống tâm túi gắn kết.
- **Chế Độ Chiếu Sáng (`Lighting Mode`)**: Chuyển đổi tức thì giữa `Daylight` (`Ánh Sáng` — phòng thí nghiệm alabaster sáng chuẩn lâm sàng) và `Darkfield` (`Nền Tối` — buồng hiển vi Cryo-EM tối giúp nổi bật tia H-bond và chùm electron).
- **Bề Mặt Tĩnh Điện APBS (`APBS Surface`)**:
  - `APBS Cutaway` (`Cắt APBS`): Hiển thị lớp vỏ Connolly SAS cắt bán cầu quanh khe gắn kết để vừa thấy thế tĩnh điện âm/dương vừa thấy rõ phối tử bên trong.
  - `Full SAS` (`Toàn SAS`): Đóng kín toàn bộ lớp bề mặt tiếp xúc dung môi quanh protein.
  - `Ribbon Only` (`Ẩn SAS`): Ẩn lớp vỏ bề mặt để tập trung hoàn toàn vào dải băng polypeptide và nhánh bên.
- **Bản Đồ Màu Dải Băng (`Ribbon Color Mapping`)**:
  - `pLDDT`: Phổ tin cậy AlphaFold (`>90` xanh coban đậm, `70-90` xanh lơ, `<70` vàng hổ phách / cam).
  - `Hydro` (`Kỵ Nước`): Phổ Kyte-Doolittle (vàng hổ phách cho lõi kỵ nước, xanh dương cho bề mặt ưa nước).
  - `SS`: Phân màu theo cấu trúc bậc hai (`Helix 3.83 A`, `Sheet 3.76 A`, `Loop`).

### 2.3. Thanh Công Cụ Tác Vụ Góc Dưới Bên Phải (`stage-hud-br`)
- `Mutate T790M` / `Revert WT`: Bật/tắt nhanh đột biến kháng thuốc đại diện của mục tiêu hiện tại.
- `Ruler A` (`Đo A`): Kích hoạt chế độ thước đo khoảng cách 3D giữa hai điểm theo đơn vị Angstrom (`A`).
- `Orbit` / `Static`: Bật hoặc tắt chế độ tự động xoay nhẹ sân khấu.
- `Play` / `Pause` (phím `Space`): Tạm dừng hoặc tiếp tục toàn bộ hoạt ảnh thời gian thực.
- `+` / `-` / `Reset` (phím `R`): Phóng to, thu nhỏ, và khôi phục góc nhìn `Pocket` mặc định.
- `Shader`: Bật **Live Shader & Material Studio Inspector** để tinh chỉnh độ phơi sáng (exposure), góc mặt trời, độ nhám/kim loại PBR, chế độ wireframe/normals, và xem biểu đồ thời gian khung hình trực tiếp.

---

## 3. Quy Trình 4 Pha Thiết Bị Nano Cryo-EM / Nanoscale Cryo-EM 4-Phase Choreography

Dải điều khiển `CRYO SEQ` (`CRYO-EM`) ngay phía dưới nhóm góc máy điều phối trực tiếp bộ đạo diễn **Cryo-EM Activity Director** (`biolabActivityDirector.ts`). Mỗi pha kéo dài `6.5` giây ở chế độ `Auto` (`Tự Động`), hoặc bạn có thể nhấp trực tiếp vào từng bước `01..04` để khóa pha và quan sát kỹ từng chuyển động tỷ lệ Angstrom:

| Pha / Phase | Mã Bước | Màu Chủ Đạo | Diễn Biến Thiết Bị Nano Cryo-EM & Kẹp Phân Tử Trên Sân Khấu 3D |
| --- | --- | --- | --- |
| **Cryo-EM Probe** (`Đầu Dò Cryo-EM`) | `01` | `#0284c7` (Cyan) | Cần quét lực nguyên tử sapphire-titan (**Cryo-EM AFM Scanning Probe**) trượt dọc theo trục Z, chiếu mặt phẳng cắt lớp ánh sắc cầu vồng `2.1 A` kèm lưới chia vạch Angstrom và vòng kẹp quang học từ trường quét qua toàn bộ dải xoắn **EGFR Kinase 4ZAU**. Vòng kẹp phân tử tự hành (**Molecular Chaperone Nanocarrier**) giữ **Osimertinib** sẵn sàng tại cổng phóng tĩnh điện. |
| **Tweezers Dock** (`Kẹp Quang Học`) | `02` | `#0d9488` (Teal) | Phễu dẫn đường tĩnh điện cong (`CatmullRomCurve3`) phát sáng rực rỡ với `12` hạt dẫn hướng chạy liên tục. Vòng kẹp phân tử tự hành với `3` ngàm kẹp quang học có khớp dẫn **Osimertinib** trượt mượt từ cổng phóng đi sâu vào đúng tâm túi cổng **Thr790** của `4ZAU`, đồng thời vòng kẹp quang học từ trường co khít lấy khe gắn kết và đầu dò AFM khóa mục tiêu giao thoa. |
| **H-Bond Bridges** (`Cầu Liên Kết H`) | `03` | `#d97706` (Amber-Gold) | Phối tử đạt điểm khóa `ligandDockT = 1.0`, `3` ngàm kẹp phân tử mở rộng sạch sẽ giải phóng **Osimertinib**. `6` cầu liên kết hydro vàng-ngọc lục bảo nối trực tiếp từ lõi thuốc tới các mỏ neo acid amin thật (`Thr790`, `Met793`, `Cys795`, `Lys745`, `Asp855`) bùng sáng kèm `18` hạt xung năng lượng và vòng khóa pha kép. |
| **EGFR Pocket** (`Túi Gắn EGFR`) | `04` | `#059669` (Emerald) | Vương miện hào quang ngọc lục bảo trên đỉnh phân tử protein, vòng xác nhận trên mặt bàn quang học, và `8` lăng kính khóa pha đồng loạt tỏa sáng, khẳng định phức hợp **EGFR-Osimertinib** đạt chuẩn ái lực nanomolar. Nếu người dùng kích hoạt va chạm `Clash` hoặc đột biến kháng thuốc `T790M`, vòng kẹp phân tử lập tức **giật lùi**, mở ngàm phòng vệ và phát sóng cảnh báo màu đỏ thẫm. |

> **Mẹo thao tác / Tip:** Khi bạn nhấp chọn thủ công một pha (ví dụ `03 H-Bond Bridges`) hoặc bật nút **`Tour`** (`Tham Quan 4 Điểm`: *Cryo-EM AFM Scanning Probe -> Ligand Docking Tweezers -> H-Bond Bridges & Thr790 Cleft -> Full EGFR Pocket & Cryo Stage*), nút `Auto` tự động tắt để giữ nguyên trạng thái pha đó cho bạn xoay camera và phóng cận cảnh. Nhấp lại `Auto` bất cứ lúc nào để tiếp tục chu trình trình diễn tự động.

---

## 4. Kịch Bản Thực Hành Chuẩn: EGFR Kinase (4ZAU) + Osimertinib / Flagship Walkthrough

Làm theo 5 bước sau trên bảng điều khiển bên phải (`DockingControlRail`) để kiểm chứng trực tiếp cơ chế sinh học cấu trúc của thuốc đích ung thư phổi NSCLC:

1. **Bước 1 — Khóa Nanomolar Trạng Thái Hoang Dại (`WT` + `Optimal`)**:
   - Đảm bảo đang chọn `EGFR Kinase Domain (4ZAU)` và `Osimertinib (AZD9291)`, nhấn `Optimal` và `WT`.
   - Quan sát kết quả: `dG = -12.31 kcal/mol`, `Kd < 1.0 nM`, `5` cầu liên kết hydro hoạt động (`Thr790`, `Met793`, `Lys745`...), `0` va chạm (`0 C`), nhãn góc trên phải hiển thị màu xanh ngọc **`NANOMOLAR LOCK`**.
2. **Bước 2 — Kích Hoạt Đột Biến Kháng Thuốc Gatekeeper `T790M`**:
   - Bấm chip `T790M` trên thanh `Docking & Resistance` (hoặc bấm nút `Mutate T790M` ở góc dưới bên phải khung 3D).
   - Quan sát trên 3D: Nhánh bên acid amin tại vị trí `790` chuyển từ `Thr` sang `Met` cồng kềnh lấn sâu vào trong khe túi gắn và sáng màu đỏ thẫm; cầu H-bond với `Thr790` bị phá vỡ, tọa độ tương đối với `Met793` và `Lys745` dịch chuyển, đồng thời năng lượng `Clash / Resist` tăng vọt.
   - Thử tiếp `L858R` (đột biến vòng kích hoạt exon 21) và `C795S` (mất điểm neo cộng hóa trị) để so sánh mức ảnh hưởng.
3. **Bước 3 — Kiểm Thử Va Chạm Không Gian, Góc Xoắn & Đẩy Khỏi Túi Gắn**:
   - Nhấn `Clash` (`Offset X = +1.80 A`): phối tử đâm vào thành túi gắn (`< 2.35 A`), `dG` nhảy dương (`+8.03 kcal/mol`), cảnh báo **`STERIC CLASH`** và tia đỏ va chạm xuất hiện trực tiếp trong 3D.
   - Nhấn `Torsion` (`90 deg`): xoay cấu dạng thuốc làm tăng phạt góc xoắn và suy giảm ái lực `> 3.0 kcal/mol`.
   - Nhấn `Eject` (`Offset Z = +4.20 A`): kéo thuốc ra ngoài ngưỡng `3.50 A`, toàn bộ cầu liên kết hydro bị đứt (`0 H`).
4. **Bước 4 — Điều Chỉnh Môi Trường Sinh Lý (`Buffer pH` & `Temp K`)**:
   - Kéo `Buffer pH` từ `7.4` xuống `5.0`: điện tích từng phần trên các nhánh bên ion hóa (như `His`, `Asp`, `Glu`, `Lys`) thay đổi theo phương trình **Henderson-Hasselbalch**, làm cập nhật trực tiếp màu thế tĩnh điện bề mặt **APBS** và thành phần năng lượng Coulomb / H-bond.
   - Tăng `Temp K` lên `325 K`: phạt entropy góc xoắn tăng lên rõ rệt.
5. **Bước 5 — Nhấp Thẳng Vào Cầu Liên Kết Hydro**:
   - Trong thẻ `Active H-Bond Bridges`, nhấp vào bất kỳ hàng liên kết nào (ví dụ `L3 -- THR790`) để chọn thẳng acid amin đó cho phòng phân tích Ramachandran & Mutation `ddG` phía dưới.

---

## 5. Bốn Phòng Phân Tích Lý Sinh Chuyên Sâu / Deep Biophysics Workbench

Cuộn xuống phía dưới (hoặc bấm `Workbench Lab` / `MD & PK/PD` ở cuối thanh phải) để sử dụng 4 mô-đun phân tích chuyên sâu đồng bộ 2 chiều với sân khấu 3D:

1. **Tab `1` — Ramachandran & `ddG` (`RamachandranPlot` + `MutationLab`)**:
   - Quan sát phân bố tất cả các acid amin trên bản đồ `(phi, psi)`. Nhấp một điểm bất kỳ để chọn `resSeq`.
   - Bên phải (`MutationLab`), chọn acid amin đột biến đích (từ bảng 20 acid amin **Deep Mutational Scanning**) để xem ngay `ddG_fold`, `ddG_bind`, và `Fold-Change Kd`. Nhấn `Apply` trên thanh ribbon để đẩy đột biến đó lên trực tiếp mô hình 3D phía trên.
2. **Tab `2` — ADMET & Xuất PDB (`AdmetGauge`)**:
   - Đánh giá thuốc theo **Lipinski Rule-of-5**, quy tắc **Veber**, điểm **Bickerton QED**, và độ thấm thần kinh trung ương **Clark `logBB`**.
   - Có thể chỉnh tay các thanh trượt `MW`, `LogP`, `HBD`, `HBA`, `TPSA`, `Structural Alerts` để mô phỏng tối ưu hóa hóa dược (Medicinal Chemistry SAR), hoặc bấm đồng bộ lại từ phối tử hiện hành, rồi xuất `.pdb`, `.cif`, hoặc `.json`.
3. **Tab `3` — `100 ns MD` & `PK/PD` (`MdPkpdLab`)**:
   - **Động lực học phân tử 100 ns**: So sánh nhanh kịch bản sinh lý `300 K` (Osimertinib ổn định với `mean Ligand RMSD = 1.29 A`, `MM-GBSA = -12.30 kcal/mol`) với kịch bản ứng suất nhiệt `340 K` (thuốc bung khỏi túi tại `28.0 ns` vượt ngưỡng `3.50 A`).
   - **Dược động học uống 72h**: Thử liều chuẩn `80 mg QD` (`C_max = 593.99 nM`, `100%` nằm trong cửa sổ điều trị, độ chiếm đích `93.1%`) so với liều quá ngưỡng `240 mg QD` (`C_max = 1909.24 nM`, kích hoạt cảnh báo `TOXICITY_BREACH`), hoặc tách liều `BID` (`12h`) để hạ đỉnh `C_max` và nâng đáy `C_trough`.
4. **Tab `4` — Thiết Kế Chuỗi Ngược & SASA (`InverseFoldLab`)**:
   - Điều chỉnh nhiệt độ lấy mẫu `T (0.10 -> 1.00)` để thấy quy luật đơn điệu: `T` tăng thì **Shannon Entropy** tăng và **Sequence Recovery %** giảm.
   - Bật khóa `Preserve Pocket Anchors` để bảo vệ 100% các acid amin tâm xúc tác.
   - Nhấn nút 1 chạm **Optimize Thermostable Consensus (`T = 0.15`)**: động cơ tự động thay thế các acid amin bề mặt kỵ nước bằng nhóm phân cực tích điện, đưa số vùng tụ đám `KD7 >= +1.60` về `0` (điểm Developability đạt `100.0 / LOW_RISK_OPTIMAL`), rồi tải tệp **Multi-FASTA** (gồm cả chuỗi Wild-Type và Designed).

---

## 6. Bảng Phím Tắt Nhanh / Studio Keyboard Shortcuts

| Phím / Key | Chức Năng (Tiếng Việt) | Action (English) |
| --- | --- | --- |
| `1` - `4` | Chuyển nhanh 4 phòng phân tích chuyên sâu bên dưới | Switch between the 4 Deep Biophysics Workbench tabs |
| `Space` | Tạm dừng / Tiếp tục hoạt ảnh sân khấu Cryo-EM 3D | Play / Pause 3D Cryo-EM stage animation |
| `R` | Đặt lại góc máy 3D về preset `Pocket` mặc định | Reset 3D camera to default `Pocket` preset |
| `L` | Chuyển đổi ngôn ngữ giao diện `EN` / `VI` | Toggle `EN` / `VI` interface locale |
| `?` | Mở / Đóng bảng chú giải phím tắt | Toggle Studio Shortcuts legend |
| `Esc` | Đóng bảng phím tắt hoặc hộp thoại tài liệu dự án | Close Shortcuts legend or Project Docs Drawer |
