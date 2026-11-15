# Kế hoạch triển khai MyLeetCode

**Cập nhật:** 2026-11-20  
**Nguồn đối chiếu:** [DESIGN.md](./DESIGN.md), [README.md](./README.md) và mã nguồn hiện tại.

## 1. Mục tiêu

Hoàn thiện vòng lặp nghiệp vụ cốt lõi:

> Xem danh mục bài → mở đề → viết và chạy thử → nộp bài → nhận kết quả chấm → xem lịch sử và tiến độ.

Ưu tiên MVP trước các tính năng mở rộng như contest, gamification, gợi ý bằng AI hay thêm nhiều ngôn ngữ. Trạng thái **Đã có** dưới đây nghĩa là đã có triển khai cơ bản, không mặc định là đã đạt yêu cầu production.

### Quyết định và tiến độ triển khai

- **Quyết định kiến trúc cho MVP:** giữ stack hiện tại (React/Vite, Express, Prisma/PostgreSQL, RabbitMQ, Redis); không migration sang Next.js/NestJS/BullMQ trong cùng đợt.
- **Đã triển khai trong worktree:** catalog có guest access và API phân trang/tìm kiếm/lọc; Run Code gọi backend với sample/custom testcase; transition của submission có điều kiện; lifecycle Draft/Published/Archived; admin CRUD problem/company, cờ VIP và liên kết một bài với nhiều công ty.
- **VIP/interview đã triển khai:** gói 30.000₫/tháng gia hạn thủ công; VNPAY signed checkout/IPN, callback idempotent và entitlement expiration; public company collections seeded cho Facebook/Amazon/Microsoft; nội dung VIP được gate ở detail, Run, Submit, discussions và community solutions.
- **Đã kiểm tra:** migration VIP/interview đã áp dụng lên PostgreSQL; Prisma báo schema up-to-date; backend type-check, schema validation và 91 backend unit tests qua; frontend build và lint qua. Kiểm thử VNPAY dùng chữ ký/fake callback, không thực hiện giao dịch ngoài sandbox.
- **Còn cần xác minh tích hợp:** chưa hoàn tất thanh toán VNPAY sandbox thật qua IPN public URL; cũng chưa kiểm tra verdict sai, retry/worker-failure và timeout/output lớn qua E2E trên dịch vụ đang chạy.
- **Còn cần xác minh tích hợp:** chưa kiểm tra verdict sai, retry/worker-failure và các tình huống timeout/output lớn qua E2E trên dịch vụ đang chạy.
- **MVP chưa hoàn tất:** outbox/recovery đầy đủ, màn hình history chi tiết, progress/profile/favorites và percentile analytics vẫn còn.
- **Tính năng mới đang triển khai:** VIP 30.000₫/tháng qua VNPAY (gia hạn thủ công), bộ đề phỏng vấn theo công ty, admin CRUD company/problem và bảo vệ nội dung VIP ở backend.

## 2. Hiện trạng

### Frontend

| Nghiệp vụ | Trạng thái | Ghi chú |
|---|---|---|
| Giao diện ban đêm | Đã có | Night mode là giao diện mặc định trên workspace, đăng nhập, admin và các trang nội bộ. |
| Đăng ký, đăng nhập, khôi phục phiên | Đã có | Có UI và gọi API; chưa có UI quên mật khẩu. |
| Danh mục và chi tiết bài | Một phần | Khách xem bài Published; tìm theo tên/lọc độ khó/phân trang gọi server. Chưa có status filter và frontend chưa có bộ lọc topic. |
| Workspace và chọn ngôn ngữ | Một phần | Có vùng nhập code và chọn 3 ngôn ngữ; dùng `textarea`, chưa có lưu nháp. |
| Run Code | Đã triển khai, chờ E2E judge | API khởi động và các public endpoints đã smoke-test với dịch vụ thật; chưa chạy code qua Docker judge end-to-end. |
| Submit và lịch sử theo bài | Một phần | Submit thật và polling trạng thái; giao diện kết quả/lịch sử còn tối giản. |
| Quản lý bài tập | Đã có cơ bản | Admin CRUD problem, nhập testcase từ file, publish/unpublish/archive, gắn nhiều công ty và chọn VIP; chưa có cấu hình giới hạn chạy hoặc preview riêng. |
| VIP và bài phỏng vấn | Đã triển khai, chờ E2E gateway | Có badge/khóa bài, checkout VNPAY, màn hình VIP theo tháng và catalog phỏng vấn Facebook/Amazon/Microsoft. Chưa thực hiện giao dịch sandbox thật. |
| Thảo luận và lời giải | Đã có cơ bản | Có tạo/xem bài viết; tương tác cộng đồng còn giới hạn. |
| Favorites, profile, progress | Chưa có | Study plan hiện lưu tiến độ cục bộ trong trình duyệt, chưa đồng bộ backend. |

### Backend

| Nghiệp vụ | Trạng thái | Ghi chú |
|---|---|---|
| Auth và session | Đã có cơ bản | Register/login/refresh/logout; admin dựa trên danh sách email cấu hình. |
| API bài tập | Đã có cơ bản | List và detail công khai chỉ trả bài Published; admin có API quản trị trạng thái. Tìm kiếm/lọc độ khó/tag/phân trang và lọc testcase ẩn đã có. Chưa có slug/version và cấu hình giới hạn chạy. |
| VIP, VNPAY và công ty | Đã triển khai | Có checkout ký HMAC-SHA512, IPN verify merchant/hash/amount, trạng thái thanh toán idempotent, gia hạn VIP theo tháng, company CRUD và liên kết nhiều công ty với một problem. Callback gateway thật còn cần E2E. |
| Submission và judge | Đã có cơ bản | Queue RabbitMQ, worker và Docker runner cho JavaScript, Python, C++; lưu verdict và log. |
| Đọc submission/lịch sử | Đã có cơ bản | Có kiểm tra sở hữu và danh sách giới hạn 100 bản ghi; chưa có phân trang. |
| Run Code | Đã triển khai, chờ E2E judge | API dùng Docker executor hiện có, giới hạn testcase và dùng chung rate limiter với submit; chưa kiểm chứng chạy code qua judge container. |
| Progress, profile, favorites | Chưa có | Chưa có API nghiệp vụ tương ứng. |
| Analytics và vận hành judge | Chưa có | Chưa có percentile/cohort, dashboard queue/worker hoặc SSE. |
| Độ tin cậy của job | Một phần | Transition claim/final/error có điều kiện; chưa có outbox/idempotency key/retry/dead-letter đầy đủ theo thiết kế. |

### Database

| Nhóm dữ liệu | Trạng thái | Ghi chú |
|---|---|---|
| User/session/reset token | Đã có schema | Có session refresh token dạng hash; chưa có luồng UI/API reset mật khẩu được xác nhận. |
| Problem/testcase | Đã có schema cơ bản | Bài gồm title/description/difficulty/tags/topics và trạng thái Draft/Published/Archived; testcase lưu input/expected và `isHidden`. Migration giữ bài cũ Published và đặt mặc định mới là Draft. |
| Submission/execution log | Đã có schema cơ bản | Lưu source, trạng thái, score/result JSON và log thực thi. |
| Solutions/discussions | Đã có schema | Chưa có schema comment/vote đầy đủ. |
| Problem lifecycle/version | Một phần | Có `status` publish/archive và migration đã chạy trên PostgreSQL tích hợp; 4 bài hiện có vẫn Published, bài mới mặc định Draft. Vẫn thiếu `slug` và version bài. |
| VIP/interview | Đã triển khai | `Problem.isVip`, Company/ProblemCompany, VipMembership và VipPayment đã có migration và áp dụng lên PostgreSQL. Đã tạo sẵn Facebook, Amazon, Microsoft; chưa có problem interview nào được admin gắn vào. |
| Ngôn ngữ và giới hạn judge | Chưa có | Starter code lưu JSON; thiếu quan hệ language/template và cấu hình time/memory limit theo bài. |
| Progress/favorites/metrics | Chưa có | Thiếu các bảng phục vụ solved progress, bookmark và cohort metrics. |
| Giao dịch queue | Chưa có đầy đủ | Chưa có outbox/idempotency key và mô hình quản lý job/dead-letter trong DB. |

## 3. Quyết định cần chốt trước khi mở rộng

1. **Kiến trúc đang chạy:** code hiện là React + Vite, Express, Prisma/PostgreSQL, RabbitMQ và Redis. Quyết định cho đợt này là tiếp tục với stack hiện tại; nếu cần chuyển sang Next.js/NestJS/BullMQ thì lập migration riêng.
2. **Trạng thái Problem:** Draft/Published/Archived; khách chỉ được xem bài Published.
3. **Run và Submit:** Run chỉ dùng sample/custom input; Submit mới chạy toàn bộ bộ test authoritative và cập nhật tiến độ.
4. **Verdict và metric:** thống nhất tên trạng thái, acceptance-rate denominator, cách ghi runtime/memory và chính sách ẩn dữ liệu testcase.
5. **Ngôn ngữ MVP:** hiện có JavaScript, Python, C++; xác nhận phạm vi hỗ trợ trước khi làm template và test.

## 4. Lộ trình triển khai

### VIP — Gói thành viên và bộ đề phỏng vấn

- [x] Thêm schema và migration cho cờ VIP, company association, membership expiry và payment orders; migration đã chạy trên PostgreSQL.
- [x] Thêm VNPAY checkout 30.000₫, HMAC-SHA512 IPN, đối chiếu merchant/amount, cập nhật thanh toán + membership transactionally và chống callback lặp.
- [x] Gate nội dung đề bài, Run, Submit, discussions và solutions theo VIP còn hiệu lực; public catalog chỉ trả metadata.
- [x] Thêm trang phỏng vấn theo công ty, VIP status/checkout và admin CRUD company/problem, gồm thao tác delete có xác nhận.
- [x] Kiểm thử chữ ký sai, amount sai, giao dịch thất bại, callback lặp, entitlement/expiry gate, payload VIP/company.
- [ ] Chạy giao dịch VNPAY sandbox thật qua IPN URL HTTPS public; xác nhận return URL chỉ đọc trạng thái đã cập nhật từ server.
- [ ] Admin tạo và publish các bài phỏng vấn thực tế cho từng công ty; hiện các công ty đã seed nhưng chưa có câu hỏi liên kết.

**Nghiệm thu:** VNPAY IPN hợp lệ mới cấp VIP; callback lặp không cộng thêm tháng; VIP hết hạn không thể xem/chạy/nộp nội dung premium; admin quản lý được company và problem.

### M0 — Chốt hợp đồng và trạng thái nghiệp vụ

**Mục tiêu:** một định nghĩa thống nhất giữa thiết kế, API, frontend và database.

- [x] Chọn giữ stack hiện tại cho MVP; chưa chỉnh `README.md`/`DESIGN.md` vì các file đó đã có thay đổi sẵn trong worktree.
- [ ] Chốt đầy đủ API contracts cho các luồng hiện có và còn thiếu.
- [x] Chuẩn hóa trạng thái Problem Draft/Published/Archived và Submission; loại `SYSTEM_ERROR` khỏi acceptance rate.
- [x] Chốt quyền khách chỉ xem bài Published; testcase ẩn không trả qua detail công khai.

**Nghiệm thu:** các luồng và payload chính có cùng tên/trạng thái ở tài liệu, API và frontend; không còn quyết định MVP mâu thuẫn.

### M1 — Database nền tảng và catalog công khai

**Frontend**
- [x] Cho khách vào trang danh mục và chi tiết bài.
- [ ] Thêm trạng thái loading/error/empty rõ ràng cho khách và người dùng.
- [x] Gọi API tìm kiếm/lọc độ khó/phân trang; bỏ lọc local trên danh sách chưa đầy đủ.

**Backend**
- [x] Thêm query tìm kiếm/lọc độ khó/tag/phân trang có giới hạn page size.
- [x] Chỉ trả bài Published trên API công khai.
- [ ] Trả `userStatus` khi người dùng đăng nhập; không trả trạng thái cá nhân cho khách.

**Database**
- [x] Migration Problem status và index catalog đã áp dụng; slug/version vẫn chưa có.
- [ ] Chốt quan hệ taxonomy/tag; giữ tương thích dữ liệu hiện có trong migration.

**Nghiệm thu:** khách xem được bài công khai; catalog phân trang từ server; bài Draft/Archived không xuất hiện trong API công khai.

### M2 — Quản trị nội dung bài tập

**Frontend**
- [x] Bổ sung danh sách bài admin và form tạo/sửa nháp.
- [ ] Bổ sung quản lý starter code, testcase, cấu hình giới hạn và preview.
- [x] Hiển thị lỗi validate và có thao tác publish/unpublish/archive; chưa có bước xác nhận riêng trước khi đổi trạng thái.

**Backend**
- [x] Áp dụng kiểm tra quyền admin trên các API quản trị.
- [x] Validate payload và điều kiện publish; cấu hình giới hạn theo bài chưa có.
- [ ] Thực hiện cập nhật nội dung/testcase theo transaction phù hợp.

**Database**
- [ ] Lưu cấu hình giới hạn và dữ liệu version cần thiết cho judge.
- [ ] Bảo đảm thay đổi testcase không làm thay đổi ngầm ngữ nghĩa submission cũ.

**Nghiệm thu:** admin tạo/sửa/preview bài; chỉ bài hợp lệ mới publish; testcase ẩn không bị trả qua API public.

### M3 — Workspace và Run Code thật

**Frontend**
- [x] Kết nối nút Run với API, hiển thị input, stdout, stderr và lỗi an toàn.
- [x] Cho phép thêm/xóa testcase tùy chỉnh và phân biệt Run với Submit.
- [ ] Lưu nháp theo user/problem/language; cảnh báo khi reset hoặc rời trang có code chưa lưu.
- [ ] Nâng cấp editor theo stack đã chốt; không yêu cầu Monaco nếu chưa nằm trong MVP.

**Backend**
- [x] Thêm endpoint Run dùng sample hoặc input do người dùng cung cấp.
- [x] Áp giới hạn request, testcase, thời gian chạy và rate limit.
- [x] Run không tạo submission authoritative hay cập nhật progress/acceptance rate.

**Database**
- [ ] Chỉ thêm lưu trữ Run history nếu đã quyết định sản phẩm cần tính năng đó; mặc định Run không tạo submission authoritative.

**Nghiệm thu:** code thực sự được chạy; input/output hiển thị đúng; Run không làm thay đổi submission/progress.

**Trạng thái hiện tại:** API và giao diện đã triển khai; unit test service đã có. Chưa nghiệm thu bằng Docker thật do môi trường chưa chạy các dịch vụ local.

### M4 — Submission và judge đáng tin cậy

**Frontend**
- [ ] Hiển thị trạng thái queued/running/final, có retry khi truy vấn trạng thái lỗi.
- [ ] Cho phép rời workspace mà submission vẫn tiếp tục; mở lại submission bằng ID.

**Backend**
- [ ] Bảo đảm submission được lưu trước khi enqueue; thêm idempotency key và outbox.
- [x] Claim submission một lần; chỉ cho phép final/error transition khi submission đang ở trạng thái phù hợp.
- [ ] Phân biệt lỗi hạ tầng với lỗi chương trình; retry lỗi tạm thời theo chính sách rõ ràng.
- [ ] Tách worker khỏi tiến trình API khi chuẩn bị triển khai cho người dùng bên ngoài.
- [ ] Giới hạn CPU, thời gian, bộ nhớ, process và output; dọn sandbox cả khi lỗi/timeout.
- [ ] Không ghi source code hoặc nội dung testcase ẩn vào log thông thường.

**Database/queue**
- [ ] Thêm outbox hoặc cơ chế bền vững tương đương cho DB/queue dual-write.
- [ ] Lưu các mốc thời gian queue/compile/execute/complete và dữ liệu an toàn theo testcase.

**Nghiệm thu:** job giao lặp không nhân đôi tiến độ; kết quả cuối không bị retry ghi đè; lỗi judge không bị báo nhầm thành verdict code.

### M5 — Kết quả và submission history

**Frontend**
- [ ] Tạo màn hình kết quả chi tiết: verdict, testcase pass/total, runtime, lỗi biên dịch/runtime.
- [x] Hiển thị biểu đồ cột runtime theo testcase công khai và tổng runtime sau khi submission Accepted.
- [ ] Thêm trang lịch sử toàn bộ submission, lọc và phân trang.
- [ ] Ẩn input/expected output của testcase ẩn và thông tin nội bộ.

**Backend**
- [ ] Thêm phân trang và bộ lọc lịch sử.
- [ ] Kiểm tra quyền sở hữu cho mọi truy vấn submission riêng tư.
- [ ] Trả DTO an toàn, không trả dữ liệu judge nội bộ.

**Database**
- [ ] Lưu runtime/memory và metadata cần cho lịch sử; không dựa vào giá trị giả hoặc thiếu định nghĩa.

**Nghiệm thu:** người dùng chỉ đọc được submission của mình; kết quả và lịch sử nhất quán sau khi tải lại trang.

### M6 — Progress, profile, favorites và analytics

**Frontend**
- [ ] Bổ sung profile, progress dashboard và favorites.
- [ ] Đồng bộ study plan/progress với backend nếu giữ tính năng này trong phạm vi sản phẩm.
- [ ] Hiển thị acceptance rate và percentile chỉ khi có dữ liệu đủ điều kiện.

**Backend**
- [ ] Tính solved progress từ Accepted submission theo cơ chế idempotent.
- [ ] Thêm API favorites, profile và progress.
- [ ] Tính metric theo cùng problem/version/language/runtime/environment; đặt ngưỡng sample size.

**Database**
- [ ] Thêm bảng progress/favorites và cohort metrics cùng unique constraints/indexes.

**Nghiệm thu:** submission Accepted lặp không tăng solved count; metric có sample size/cohort; dữ liệu thiếu được hiển thị là “chưa đủ dữ liệu”.

### M7 — Kiểm thử, vận hành và phát hành MVP

- [ ] Unit/integration test cho auth, quyền, publish validation, judge state transition và output comparison.
- [x] E2E smoke slice: browse → đăng ký/đăng nhập → Run → Submit Accepted → poll kết quả submission qua API và Docker judge.
- [ ] E2E bổ sung: verdict failed, retry/worker failure, timeout/output lớn và trang history toàn bộ.
- [ ] Kiểm tra testcase ẩn, job lặp, timeout, output lớn và worker lỗi.
- [ ] Theo dõi queue depth, oldest job age, worker health, API/DB/Redis lỗi.
- [ ] Hoàn thiện cấu hình môi trường và tài liệu triển khai; không đưa secrets vào repo.

**Nghiệm thu MVP:** các luồng chính chạy trên môi trường tích hợp; lỗi được quan sát và truy vết; không lộ testcase ẩn hoặc dữ liệu riêng tư.

## 5. Kiểm tra đã chạy

- Backend: `pnpm test` — **16 test files, 92 tests passed**.
- Backend: `pnpm exec tsc --noEmit` — **passed**.
- Backend: `pnpm exec prisma validate` — **passed**.
- Frontend: `pnpm build` — **passed**.
- Frontend: `pnpm lint` — **passed**.
- `git diff --check` — còn báo trailing whitespace trong các thay đổi có sẵn ở `DESIGN.md`/`README.md`; không chỉnh sửa các dòng đó.
- PostgreSQL/Redis/RabbitMQ: health checks thành công; Prisma báo schema up-to-date sau migration.
- VIP/interview migration: đã áp dụng trên PostgreSQL; `prisma migrate status` báo database up to date; VNPAY config có trong backend environment nhưng không hiển thị giá trị. Signed IPN activation/idempotency đã chạy với dữ liệu tạm trên PostgreSQL và cleanup thành công; chưa phát sinh giao dịch VNPAY thật.
- HTTP smoke test: `/health`, catalog phân trang (4 bài), detail bài và testcase public thành công; detail không trả testcase ẩn.
- Authenticated Run API chạy code qua Docker image thành công và trả kết quả testcase mong đợi.
- Authenticated Submit đi qua RabbitMQ worker và Docker judge, nhận verdict `ACCEPTED`, sau đó đọc kết quả bằng submission detail API.
- Tài khoản và submission thử nghiệm đã được xóa sau khi xác minh; không để lại dữ liệu test trong database.
- Chưa xác minh E2E verdict failed, retry/worker failure hoặc timeout/output limit.

## 6. Ngoài phạm vi MVP

Chỉ xem xét sau khi M0–M7 đạt yêu cầu:

- Contest, ranking/rating.
- Comment/reply/vote đầy đủ, badge/streak nâng cao.
- Gợi ý bài theo điểm yếu, AI tutor, collaborative editor.
- Thêm ngôn ngữ mới ngoài phạm vi đã chốt.

## 7. Nguyên tắc theo dõi tiến độ

- Mỗi hạng mục chỉ đánh dấu hoàn thành khi có kiểm thử hoặc tiêu chí nghiệm thu tương ứng.
- Thực hiện migration có thể nâng cấp dữ liệu hiện tại; không xóa dữ liệu người dùng để đơn giản hóa triển khai.
- Ưu tiên hoàn tất một vertical slice chạy được từ UI đến DB/worker trước khi mở rộng sang tính năng ngang.
- Khi phạm vi hoặc hợp đồng API thay đổi, cập nhật tài liệu và frontend/backend/database cùng một đợt.

