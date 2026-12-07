# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> **Bản đồ năng lực cấp Solution Architect & Principal Engineer (VI / EN)** được chứng minh trực tiếp qua từng mô-đun mã nguồn, thuật toán, kiến trúc đồ họa 3D, và quy trình kiểm thử trong kho lưu trữ `helix-protein-forge`.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Giải Pháp / Solution & System Architecture

- **Kiến Trúc Song Sinh Tất Định Đa Ngôn Ngữ (Cross-Language Deterministic Twin)**:
  - Thiết kế và duy trì tương đương toán học 1:1 giữa động cơ backend **Python 3.12** (`app/protein_physics.py`) và động cơ frontend **TypeScript ES2022** (`src/engines/proteinEngine.ts`), kiểm chứng chéo bằng tập hợp đồng dữ liệu dùng chung `tests/golden_vectors.json`.
  - Triệt tiêu bài toán phân kỳ kết quả giữa mô hình khoa học phía máy chủ và trải nghiệm tương tác không độ trễ trên trình duyệt.
- **Thiết Kế API Hợp Đồng Chuẩn (Contract-First REST & OpenAPI 3.1.0)**:
  - Đặc tả đầy đủ `openapi/openapi.yaml` (v3.0.0, `11` tuyến đường) kết hợp lược đồ xác thực miền giá trị chặt chẽ bằng **Pydantic v2** (`ge`, `le`, `gt`, `Literal`) trong FastAPI (`0.115.6`).
- **Quản Trị Quyết Định Kiến Trúc (Architecture Decision Records)**:
  - Ghi nhận tường minh bối cảnh, lựa chọn thiết kế, và đánh đổi kỹ thuật qua bộ 3 tài liệu `docs/ADR-001`, `docs/ADR-002`, và `docs/ADR-003`.
- **Kiến Trúc Đóng Gói & Tải Lười Frontend (Bundle Engineering)**:
  - Tách biệt ranh giới tải ban đầu (`index.js`) khỏi các mô-đun nặng bằng `React.lazy`, `Suspense`, và chiến lược `manualChunks` chuẩn hóa đường dẫn Windows/POSIX trong `vite.config.ts` (giảm hơn `71.5%` kích thước gói khởi chạy).

---

## 2. Khoa Học Tính Toán & Toán Học Miền Chuyên Sâu / Computational Science & Applied Mathematics

- **Hình Học Cấu Trúc Sinh Học 3D (Structural Bioinformatics Geometry)**:
  - Dựng khung trục tọa độ cục bộ trực giao và đường xoắn tham số Alpha-Helix (`3.6` res/turn, `1.5 A` rise), Beta-Sheet gấp nếp, phép tính góc nhị diện `(phi, psi)` chuẩn hóa trên `[-180, 180]`, thước đo tương đồng **Zhang-Skolnick TM-score**, và ước lượng diện tích bề mặt **SASA** phân rã lõi kỵ nước.
- **Nhiệt Động Lực Học & Tĩnh Điện Phân Tử (Statistical Thermodynamics & Electrostatics)**:
  - Áp dụng trực tiếp phương trình năng lượng tự do Gibbs (`Kd = exp(dG / (R * T)) * 1e9`), hàm điểm gắn kết 6 thành phần theo cảm hứng AutoDock Vina, phương trình **Henderson-Hasselbalch** cho điện tích ion hóa theo `pH`, và thế sàng lọc **Debye-Huckel APBS**.
- **Mô Hình Hóa Dược Động Học & Động Lực Học (MD & PK/PD Modeling)**:
  - Mô phỏng quỹ đạo `100 ns` RMSD + MM-GBSA phản ứng với biến tính nhiệt (`300 K` vs `340 K`), lực ion, và va chạm ban đầu.
  - Giải tích hệ **1-Compartment Oral Bateman** đa liều có xử lý nhánh giới hạn `ka == ke`, tính tích phân `AUC`, và hàm đáp ứng dược lực **Hill `E_max`**.
- **Sinh Học Tính Toán Generative & Tối Ưu Chuỗi (Inverse Folding & Developability)**:
  - Xây dựng phân phối **Boltzmann Softmax** với cơ chế lấy mẫu tích lũy sắp giảm dần đảm bảo tính đơn điệu nghiêm ngặt của **Shannon Entropy** và **Perplexity (`2^H`)**.
  - Thuật toán cửa sổ trượt **Kyte-Doolittle 7 acid amin** phát hiện vùng tụ đám (`KD7 >= +1.60`) và thuật toán chia đôi 40 bước tính điểm đẳng điện `pI` đạt độ chính xác `< 1e-11`.
- **Tuần Tự Hóa Chuẩn Tin Sinh Học (Bioinformatics Data Standards)**:
  - Xuất định dạng cố định cột chuẩn **RCSB `.pdb`** (chèn `pLDDT` vào cột B-factor `61-66`, `HETATM`, `CONECT`), **PDBx `.cif`**, và **Multi-FASTA**.

---

## 3. Kỹ Thuật Đồ Họa 3D, GLSL & Hoạt Hình Thủ Tục / 3D Graphics, GLSL & Procedural Animation

- **Hình Học Tham Số Không Xoắn Vặn (Parallel-Transport Bishop Frames)**:
  - Lập trình trình dựng lưới `BufferGeometry` thủ công bằng khung Bishop dọc đường cong `CatmullRomCurve3` kết hợp tiết diện siêu elip và mũi tên Beta-Sheet 3D, loại bỏ hoàn toàn hiện tượng xoắn đột ngột của khung Frenet-Serret và cho phép đổi màu đỉnh tại chỗ (`O(V)`) không cần tái tạo lưới.
- **Lập Trình Custom GLSL Shaders**:
  - Viết và điều phối **8 shader GLSL chuyên dụng** (subsurface biopolymer ribbon, cutaway APBS electrostatic surface với cắt bán cầu thời gian thực, photonic H-bond / clash beams, volumetric aperture field, optical stage plate, studio cyclorama, nón tia electron Fresnel `CryoElectronBeamConeGLSL`, và mặt phẳng cắt lớp ánh sắc `CryoTomographyScanPlaneGLSL`).
- **Tổng Hợp Vật Liệu PBR & Môi Trường IBL Thủ Tục**:
  - Tạo 6 bộ bản đồ PBR (`albedo`, `normal`, `roughness`, `metalness`) bằng thuật toán hạt giống xác định không cần tải tệp ảnh ngoài, kết hợp nướng trước **PMREM Environment Maps** cho hai bối cảnh `ClinicalDaylight` và `ObsidianLab`.
- **Đạo Diễn Hoạt Động & Thiết Bị Nano Cryo-EM 3D (Nanoscale Cryo-EM Choreography)**:
  - Tách biệt hoàn toàn logic trạng thái đạo diễn thuần TypeScript (`biolabActivityDirector.ts` — dễ kiểm thử đơn vị 100% không cần DOM/WebGL, hỗ trợ phản xạ giật lùi Clash/T790M) khỏi lớp thể hiện thiết bị nano 3D (`livingBiolabActors.ts`, dùng hàm giảm chấn hàm mũ `dampValue` độc lập với tốc độ khung hình).

---

## 4. Kỹ Thuật Hiệu Năng & Độ Bền Vận Hành / Performance Engineering & Runtime Resilience

- **Tối Ưu 60 FPS Đa Phần Cứng (Hardware GPU & SwiftShader Resilience)**:
  - Xây dựng bộ khung `StudioStageRuntime` nhận diện trình kết xuất qua `WEBGL_debug_renderer_info`, tự động điều chỉnh `DPR`, kích thước `shadowMap`, nhịp khung hình SwiftShader, và điều tiết hàng đợi lệnh GPU bằng **WebGL2 `fenceSync` / `clientWaitSync`**.
  - Tuân thủ triệt để kiến trúc **0 PointLights**, `shadowMap.autoUpdate = false`, gom nhóm bằng `InstancedMesh`, và kho bộ nhớ tạm `StageScratchPool` triệt tiêu cấp phát rác GC trong vòng lặp `requestAnimationFrame`.
- **Tối Ưu Luồng Phản Hồi React 18 (Concurrent Rendering & Direct DOM Bridges)**:
  - Áp dụng `useDeferredValue` cho các thanh trượt tính toán nặng và `startTransition` khi khôi phục trạng thái Replay để giữ tương tác UI mượt không nghẽn khung hình.
  - Cập nhật HUD tốc độ cao (`FPS`, hover residue, ghim chiếu 3D, thước đo `Ruler A`) trực tiếp qua DOM refs thay vì gọi React `setState` bên trong vòng lặp `rAF`.
- **Quản Lý Vòng Đời Tài Nguyên & Tiết Kiệm GPU**:
  - Quản trị giải phóng toàn bộ geometry, material, texture và PMREM qua `DisposableRegistry` để chống rò rỉ VRAM.
  - Ngắt tải GPU về `0%` qua `visibilitychange`, `IntersectionObserver`, cửa sổ chống giật cuộn `220 ms`, và kiến trúc sự kiện `tvt:pause-bg-webgl`.

---

## 5. Bảo Mật, Mật Mã Ứng Dụng & Kỷ Luật Kiểm Thử / Security, Cryptography & Verification Rigor

- **An Toàn Ứng Dụng Web Chuẩn OWASP**:
  - Triển khai Strict CSP (`script-src 'self'`, `object-src 'none'`, zero `unsafe-eval`, zero external CDN), thiết kế bộ render Markdown thuần React JSX không dùng bất kỳ điểm chèn HTML thô nào, và chặn liên kết URL không an toàn.
- **Mật Mã Kiểm Chứng Trạng Thái (Tamper-Evident Replay Codec)**:
  - Thiết kế định dạng gói `Base64URL` dùng `SplitMix32 + FNV-1a + WebCrypto SHA-256` kèm so sánh digest thời gian hằng số và lớp phòng thủ chống **Prototype Pollution**.
- **Kỷ Luật Kiểm Thử Tự Động & CI/CD Toàn Diện**:
  - Kết hợp kiểm thử backend (`pytest` + `httpx`), kiểm thử toán học & bảo mật frontend (`Vitest` bao phủ parity Golden Vectors, CSP, SAST, zero-emoji, i18n 1:1, director state machine, và docs verification), biên dịch TypeScript `strict` (`noUnusedLocals`, `noUnusedParameters`), cùng xác minh trực quan trên trình duyệt thật bằng **Playwright** ở cả độ phân giải Desktop (`1440x900`) và Mobile (`390x844`).

---

## 6. Bảng Truy Vết Kỹ Năng Tới Mã Nguồn / Skill-to-Artifact Traceability Matrix

| Nhóm Kỹ Năng / Skill Domain | Tệp Mã Nguồn Minh Chứng / Concrete Evidence Files |
| --- | --- |
| **Dual-Engine Parity & Biophysics Math** | `services/biophysics-engine-python/app/protein_physics.py`, `web/helix-studio/src/engines/proteinEngine.ts`, `tests/golden_vectors.json` |
| **FastAPI REST & OpenAPI 3.1.0** | `services/biophysics-engine-python/app/main.py`, `openapi/openapi.yaml`, `docker-compose.yml` |
| **3D Bishop Ribbon, APBS & Custom GLSL** | `web/helix-studio/src/scene/HelixCryoScene.ts`, `web/helix-studio/src/graphics/glslShaderLibrary.ts`, `web/helix-studio/src/graphics/proceduralPbrFoundry.ts` |
| **Living World 3D Actors & State Director** | `web/helix-studio/src/scene/livingBiolabActors.ts`, `web/helix-studio/src/engines/biolabActivityDirector.ts`, `web/helix-studio/src/engines/biolabActivityDirector.test.ts` |
| **60 FPS Runtime, FenceSync & GPU Lifecycle** | `web/helix-studio/src/graphics/studioStageRuntime.ts`, `web/helix-studio/src/components/ProteinViewport3D.tsx`, `web/helix-studio/src/tools/liveShaderMaterialInspector.ts` |
| **React 18 UI, Code-Splitting & Docs UX** | `web/helix-studio/src/App.tsx`, `web/helix-studio/vite.config.ts`, `web/helix-studio/src/components/DeepBiophysicsWorkbench.tsx`, `web/helix-studio/src/components/ProjectDocsDrawer.tsx` |
| **OWASP CSP, SHA-256 Replay & CI/CD** | `web/helix-studio/index.html`, `web/helix-studio/src/tools/deterministicReplayCodec.ts`, `web/helix-studio/src/engines/proteinEngine.test.ts`, `.github/workflows/ci-and-deploy.yml` |
