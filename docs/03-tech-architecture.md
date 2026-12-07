# 03. Công Nghệ Bên Trong / Tech Stack & System Architecture

> **Bản phân tích kiến trúc & kỹ thuật thực tế (VI / EN)** trích xuất trực tiếp từ mã nguồn `web/helix-studio/`, `services/biophysics-engine-python/`, `openapi/openapi.yaml`, và `.github/workflows/ci-and-deploy.yml`.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Verified Technology Stack

| Lớp Hệ Thống / Layer | Công Nghệ & Phiên Bản Chính Xác / Exact Stack & Versions | Vai Trò Kiến Trúc / Architectural Role |
| --- | --- | --- |
| **Frontend Core** | React `^18.3.1`, ReactDOM `^18.3.1`, TypeScript `^5.6.3` (`strict: true`, ES2022) | Giao diện điều khiển phản hồi tức thì, đồng bộ trạng thái song ngữ `EN / VI` với `useDeferredValue` & `startTransition`. |
| **3D Graphics Engine** | Three.js `^0.170.0` (`@types/three ^0.170.0`), WebGL2, Custom GLSL | Dựng dải băng polypeptide liên tục khung Bishop, lớp bề mặt APBS Connolly SAS, cụm thiết bị nano Cryo-EM AFM & kẹp phân tử tự hành, cùng PMREM IBL. |
| **Build & Bundling** | Vite `^6.0.3`, `@vitejs/plugin-react ^4.3.4`, Rollup `manualChunks` | Phân tách mã nguồn thông minh (`react`, `three`, `graphics-aaa`, `workbench-deep`, `helix-wave13-tools`) + lazy loading `React.lazy`. |
| **Frontend Testing** | Vitest `^2.1.8` (runtime `v2.1.9`), Node `22` | Kiểm thử đơn vị, đối chiếu Golden Vectors 1:1 với Python, kiểm tra OWASP CSP, SAST zero-XSS, zero-emoji, và parity từ điển `EN/VI`. |
| **Backend Service** | Python `3.12`, FastAPI `0.115.6`, Uvicorn `0.34.0`, Pydantic `2.10.4` | API REST lý sinh chuẩn OpenAPI `3.1.0` (`11` tuyến đường, chạy cổng `8006`) cho tích hợp hệ thống bên ngoài và tính toán phía máy chủ. |
| **Backend Testing** | Pytest `8.3.4`, HTTPX `0.28.1` (`100` pytest tests) | Kiểm thử toàn bộ hàm lý sinh, kiểm chứng hợp đồng endpoint FastAPI và bộ `tests/golden_vectors.json`. |
| **DevOps & CI/CD** | Docker Compose (`node:22-alpine` + Python 3.12), GitHub Actions, GitHub Pages | Chạy tự động hai luồng `backend-tests` (pytest) và `frontend-build` (Vitest + `tsc --noEmit` + Vite build) trước khi phát hành Pages. |

---

## 2. Sơ Đồ Kiến Trúc Tổng Thể / End-to-End Modular Architecture

```text
+---------------------------------------------------------------------------------+
|                         SHARED GOLDEN CONTRACT LAYER                            |
|  tests/golden_vectors.json  <-- 1:1 Parity -->  openapi/openapi.yaml (v3.0.0)   |
+-------------------------------------+-------------------------------------------+
                                      |
          +---------------------------+---------------------------+
          |                                                       |
          v                                                       v
+----------------------------------------+   +------------------------------------+
|  BACKEND ENGINE (Python 3.12 FastAPI)  |   |  FRONTEND STUDIO (React 18 + TS)   |
|  services/biophysics-engine-python/    |   |  web/helix-studio/                 |
|  - app/main.py (11 REST endpoints)     |   |  - src/engines/proteinEngine.ts    |
|  - app/protein_physics.py              |   |  - src/engines/biolabActivityDir.  |
|  - tests/test_protein_physics.py (100) |   |  - src/App.tsx (useDeferredValue)  |
+----------------------------------------+   +-----------------+------------------+
                                                               |
                     +-----------------------------------------+------------------+
                     |                                                            |
                     v                                                            v
+----------------------------------------------+   +------------------------------+
|  3D CRYO-EM STAGE (chunk: graphics-aaa)      |   |  DEEP WORKBENCH (lazy chunk) |
|  - ProteinViewport3D.tsx (zero rAF setState) |   |  - DeepBiophysicsWorkbench   |
|  - HelixCryoScene.ts (Bishop Ribbon + APBS)  |   |  - RamachandranPlot (SVG)    |
|  - livingBiolabActors.ts (5 Living Actors)   |   |  - MutationLab (20-AA DMS)   |
|  - studioStageRuntime.ts (60 FPS + FenceSync)|   |  - AdmetGauge (.pdb/.cif)    |
|  - glslShaderLibrary.ts + proceduralPbr      |   |  - MdPkpdLab (100ns + 72h)   |
|  - proceduralPmrem.ts (Daylight / Darkfield) |   |  - InverseFoldLab (MPNN/KD7) |
+----------------------------------------------+   +------------------------------+
                     |
                     v
+----------------------------------------------+
|  WAVE 13 & 18 ON-DEMAND TOOLS (lazy chunks)  |
|  - deterministicReplayCodec.ts (SHA-256 URL) |
|  - liveShaderMaterialInspector.ts (HUD)      |
|  - ProjectDocsDrawer.tsx (4 ?raw MD docs)    |
+----------------------------------------------+
```

---

## 3. Các Động Cơ Toán Học & Lý Sinh Cốt Lõi / Core Biophysics & Computational Engines

Toàn bộ thuật toán trong `src/engines/proteinEngine.ts` giữ tương đương tuyệt đối 1:1 với `services/biophysics-engine-python/app/protein_physics.py`:

### 3.1. Gấp Cuộn Protein Tham Số, TM-Score & Bề Mặt SASA
- **Hình học mạch chính C-alpha**: Xoắn Alpha chuẩn (`3.6` acid amin/vòng, bước nâng `1.5 A`, góc nhị diện `phi = -57 deg`, `psi = -47 deg`, khoảng cách `CA-CA ~ 3.83 A`), phiến Beta gấp nếp (`phi = -139 deg`, `psi = +135 deg`, khoảng cách `CA-CA ~ 3.76 A`), và vòng nối mềm (`LOOP`) có điểm `pLDDT` thấp hơn vùng có cấu trúc bền.
- **Thẩm định Ramachandran**: Phân loại 4 vùng năng lượng tối ưu (`ALPHA_R`, `BETA`, `PPII`, `ALPHA_L`), cầu `BRIDGE`, vùng đối xứng đặc biệt của Glycine (`GLY_SYMMETRIC`), và cảnh báo `OUTLIER` (`FORBIDDEN`).
- **Đo lường cấu trúc**: Tính chuẩn **Zhang-Skolnick TM-score** theo thang độ dài `d0`, phân rã tổng diện tích tiếp xúc dung môi **SASA** (`hydrophobicSasaA2 + polarSasaA2`), và tỷ lệ chôn vùi lõi kỵ nước (`hydrophobicCoreBurialPct`).

### 3.2. Gắn Kết Phân Tử Vina, Điện Thế APBS & Quét Đột Biến `ddG`
- **Hàm điểm Docking**: Tổ hợp 6 hạng tử vật lý gồm liên kết hydro định hướng (tối ưu `-2.20 kcal/mol` tại `2.80 A`, khoảng cắt `[2.20, 3.50] A`, phụ thuộc góc donor-acceptor và độ `pH`), Lennard-Jones vdW, hiệu ứng kỵ nước, tương tác tĩnh điện Coulomb, phạt entropy góc xoắn phụ thuộc nhiệt độ `T`, và tường phạt va chạm không gian (`< 2.35 A`, nghiêm trọng `< 2.00 A`).
- **Nhiệt động lực học Gibbs chính xác**: Quy đổi `dG` sang hằng số phân ly `Kd (nM) = exp(dG / (R * T)) * 1e9` và `pKd = -log10(Kd * 1e-9)` với `R = 0.00198720425864083 kcal/(mol*K)` tại `T_STD_K = 298.15 K`.
- **Điện thế APBS Debye-Huckel**: Tính điện tích từng phần của các nhánh bên ion hóa (`D`, `E`, `H`, `C`, `Y`, `K`, `R`) theo phương trình **Henderson-Hasselbalch** ở độ `pH` và lực ion dung môi `0.15 M`, sau đó nạp sẵn vào thuộc tính đỉnh `aPotential` của lưới Connolly SAS để tô bóng fragment với độ phức tạp `O(1)`.
- **Đột biến điểm & 20-AA DMS**: Đánh giá đồng thời `ddG_fold` (dựa trên khuynh hướng cấu trúc bậc hai Pace-Scholtz, ví dụ thay Proline trong xoắn Alpha bị phạt `+3.16 kcal/mol`), `ddG_bind`, biến dạng tọa độ nhánh bên 3D (như `T790M` lấn vào trong túi gắn `> 1.0 A`), và hệ số đổi `Kd`.

### 3.3. Động Lực Học `100 ns MD`, Dược Động Học `72h PK/PD` & `ProteinMPNN Inverse Folding`
- **MD `100 ns`**: Tích phân tất định `51` khung (`0 -> 100 ns`) mô phỏng dao động nhiệt khung xương, trôi phối tử `Ligand RMSD`, và năng lượng `MM-GBSA`; kích hoạt cổng bung thuốc (`LIGAND_UNBOUND`) khi `Ligand RMSD > 3.50 A`.
- **Oral PK/PD `72h`**: Giải tích phương trình **Bateman 1 ngăn** đa liều (xử lý chính xác cả giới hạn suy biến `ka == ke`), kết hợp đường cong chiếm đích **Hill `E_max`** đánh giá vùng điều trị `[IC50, Toxic C_max]`.
- **Inverse Folding & Developability**: Phân phối softmax Boltzmann `p(i, aa) = exp((logit - max) / T) / Z` trên bảng 20 acid amin sắp xếp giảm dần theo xác suất giúp đảm bảo toán học tính đơn điệu tuyệt đối của **Shannon Entropy** và **Sequence Recovery %** trên `T in [0.10, 1.00]`. Kết hợp cửa sổ trượt **Kyte-Doolittle 7 acid amin** (`AGGREGATION_KD_THRESHOLD = +1.60`) và giải `pI` bằng phương pháp chia đôi 40 bước (`< 1e-11` đơn vị pH).

### 3.4. Giao Diện REST Backend (`services/biophysics-engine-python/app/main.py`)
Dịch vụ FastAPI v3.0.0 công bố đầy đủ **11 endpoint** đặc tả tại `openapi/openapi.yaml`:
- `GET /health`, `GET /api/v1/protein/targets`, `GET /api/v1/protein/structure`, `GET /api/v1/protein/metrics`
- `POST /api/v1/docking/evaluate`, `POST /api/v1/mutation/scan`, `POST /api/v1/admet/lipinski`, `POST /api/v1/export/structure`
- `POST /api/v1/md/trajectory`, `POST /api/v1/pkpd/simulate`, `POST /api/v1/design/inverse-fold`

---

## 4. Pipeline Đồ Họa 3D WebGL2 & Chiến Lược Chống Giật 60 FPS / 3D Rendering & 60 FPS SwiftShader Strategy

### 4.1. Hình Học Hữu Cơ Liên Tục & Hệ Thống Shader GLSL
- **Dải băng Bishop Frame liên tục (`buildSculptedProteinRibbonGeometry`)**: Tạo đúng **một** `BufferGeometry` duy nhất cho toàn bộ chuỗi polypeptide bằng phép tịnh tiến song song (parallel-transport Bishop frame) với tiết diện siêu elip vát cạnh và mũi tên 3D tự động loe ở đầu C của mỗi phiến Beta. Khi đổi chế độ màu (`pLDDT` / `Hydro` / `SS`), hàm `updateRibbonVertexColors` ghi trực tiếp vào thuộc tính `aColor` mà **không dựng lại hình học**.
- **Vỏ Connolly SAS tiết kiệm đa giác**: Khởi tạo từ `IcosahedronGeometry(1.0, 4)` (`5,120` tam giác — luôn dưới ngân sách `6,000` tam giác), chiếu lên đường bao metaball của các acid amin và tính sẵn `aPotential` một lần mỗi khi đổi mục tiêu/pH/đột biến.
- **8 Custom GLSL Shaders trực tiếp trên GPU**:
  1. `CryoStudioCycloramaGLSL` (vòm phông chuyển sắc Daylight / Darkfield)
  2. `CryoOpticalStageGLSL` (mặt bàn quang học thạch anh có chia vạch Angstrom)
  3. `BiopolymerSubsurfaceRibbonGLSL` (tán xạ dưới bề mặt cho dải băng protein)
  4. `MolecularElectrostaticSurfaceGLSL` (cắt lớp bán cầu quanh túi gắn + bản đồ màu APBS đỏ-trắng-xanh)
  5. `PhotonicHBondBeamGLSL` (tia liên kết hydro và tia cảnh báo va chạm không gian)
  6. `VolumetricFieldGLSL` (vòng khẩu độ quang học quanh khe hoạt động)
  7. `CryoElectronBeamConeGLSL` (nón chùm tia electron với hiệu ứng Fresnel rim và dải sóng quét dọc trong `LivingBiolabActors`)
  8. `CryoTomographyScanPlaneGLSL` (mặt phẳng cắt lớp Cryo-EM ánh sắc cầu vồng với lưới chia vạch Angstrom và tia quét phương vị)
- **6 Bộ Texture PBR Sinh Thủ Tục (`proceduralPbrFoundry.ts`) & Dual PMREM IBL**: Tạo bản đồ `map`, `normalMap` (`normalScale <= 0.24`), `roughnessMap`, `metalnessMap` bằng hạt giống xác định (`brushed-titanium`, `sapphire-ceramic`, `alabaster-deck`, `optical-breadboard`, `enamel-sidechain`, `cpk-ceramic`), chiếu sáng môi trường bằng `ClinicalDaylightPMREM` và `ObsidianLabPMREM`.
- **Tối ưu Draw Call bằng `InstancedMesh`**: Toàn bộ `12` kẹp mẫu vật, `12` vạch chia Angstrom trên vòng quét, `14` phân tử nước `H2O` (O + 28 H), `12` hạt dẫn đường phối tử, `18` hạt xung H-bond, và `8` lăng kính khóa pha đều gom vào `InstancedMesh`.

### 4.2. Chiếu Sáng 0 PointLights & Kiến Trúc Anti-Lag (`StudioStageRuntime`)
- **Chính sách 0 PointLights**: Toàn bộ cảnh 3D và 5 cụm thiết bị nano Cryo-EM chỉ sử dụng đúng 1 `HemisphereLight` + 2 `DirectionalLight` (Key Light đổ bóng với `shadowMap.autoUpdate = false` chỉ cập nhật khi đổi hình học, cùng Rim Light màu cyan). Toàn bộ điểm phát sáng cục bộ trên cần quét AFM, đầu ngàm kẹp quang học, mặt cắt tomography và hào quang đều dùng vật liệu `emissive` / shader `O(1)` thay cho `PointLight`.
- **Tự động phân tầng GPU vs SwiftShader (`detectRenderTier`)**:
  - **Hardware GPU (`high-gpu`)**: `maxDpr` `1.25` (iGPU) hoặc `1.5` (dGPU), `shadowMapSize = 1024`, tự hạ `adaptiveDprScale` (`0.85 -> 0.72`) nếu phát hiện chuỗi 6 khung chậm liên tiếp (`> 22 ms`).
  - **Software Rasterizer (`balanced-swiftshader`)**: Phát hiện `SwiftShader` / `llvmpipe` / `Mesa` qua `WEBGL_debug_renderer_info`, tự khóa `maxDpr = 1.0`, `shadowMapSize = 512`, điều nhịp `swiftshaderMinFrameIntervalMs = 140`, và áp dụng đồng bộ bất đồng bộ WebGL2 **`fenceSync` + `clientWaitSync`** để không bao giờ làm nghẽn hàng đợi lệnh trình duyệt.
- **Kỷ luật 0 cấp phát & 0 `setState` trong `rAF`**:
  - Toàn bộ vector/ma trận/quaternion tạm dùng lại từ `StageScratchPool` và biến scratch nội bộ của `LivingBiolabActors` (0 GC stall).
  - Nhãn `FPS`, thẻ hover residue, ghim không gian 3D và thước đo `Ruler A` cập nhật trực tiếp qua DOM refs trong `ProteinViewport3D.tsx`.
- **Đóng băng GPU về 0% theo vòng đời**: `StudioStageRuntime` lắng nghe `visibilitychange`, `IntersectionObserver`, cửa sổ chống giật cuộn trang `220 ms`, và sự kiện tùy chỉnh **`tvt:pause-bg-webgl`** (phát ra khi mở bảng phím tắt hoặc hộp thoại `ProjectDocsDrawer`) để dừng hoàn toàn vòng lặp vẽ khi người dùng đang đọc tài liệu.

---

## 5. Bảo Mật OWASP Strict CSP & Tối Ưu Gói Mã / Security Hardening & Code-Splitting

1. **OWASP Strict Content-Security-Policy (`web/helix-studio/index.html`)**:
   ```http
   default-src 'self';
   script-src 'self';
   style-src 'self' 'unsafe-inline';
   font-src 'self';
   img-src 'self' data: blob:;
   connect-src 'self';
   object-src 'none';
   base-uri 'self';
   form-action 'self';
   ```
   - Cấm tuyệt đối `unsafe-eval`, cấm `object-src`, không tải phông chữ hay thư viện từ CDN ngoài (`fonts.googleapis.com`, `unpkg.com`), và khóa `referrer` ở mức `strict-origin-when-cross-origin`.
2. **Kiểm soát SAST & Zero-XSS tự động trong CI**:
   - Bộ kiểm thử Vitest quét tĩnh toàn bộ mã nguồn `src/` để khẳng định không tồn tại bất kỳ điểm tiêm HTML thô, hàm thực thi chuỗi động, khóa bí mật mã hóa cứng, hay ký tự UI emoji.
   - Trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích cú pháp Markdown sang **100% cây React JSX thuần**, chặn tuyệt đối liên kết không thuộc giao thức an toàn `http(s)://` hoặc `#`.
3. **Mã hóa Replay Chống Giả Mạo (`deterministicReplayCodec.ts`)**:
   - Kết hợp bộ sinh số giả ngẫu nhiên `SplitMix32`, dấu vân tay `FNV-1a`, chuẩn hóa số nguyên micro-unit JSON đồng nhất giữa Node 22 / Python 3 / .NET 10, bảo vệ chống ô nhiễm prototype (`__proto__`, `constructor`, `prototype`), và chữ ký `WebCrypto SHA-256` so sánh thời gian hằng số.
4. **Chia Tách Gói Mã (`vite.config.ts` + `React.lazy`)**:
   - Các khối nặng (`ProteinViewport3D`, `DeepBiophysicsWorkbench`, `ProjectDocsDrawer`, `deterministicReplayCodec`, `liveShaderMaterialInspector`) đều tải lười theo yêu cầu kết hợp `manualChunks` tách biệt `react`, `three`, `graphics-aaa`, `workbench-deep`, và `helix-wave13-tools`.
