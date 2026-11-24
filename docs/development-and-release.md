# Hướng dẫn phát triển tính năng mới và triển khai

Tài liệu dành cho người tự duy trì dự án `restaurant-management`: từ sửa code, kiểm thử, commit từng file, push GitHub, theo dõi CI/CD đến kiểm tra production và rollback.

Cập nhật ngày **23/11/2026**, đối chiếu với cấu hình tại commit `49e7c6c`. Khi đổi hosting, workflow, script hoặc biến môi trường, cập nhật hướng dẫn này cùng thay đổi đó.

**Luồng sử dụng thường xuyên:** tạo nhánh → phát triển → kiểm thử → commit từng file → push nhánh → mở pull request → kiểm tra CI và Preview → chuẩn bị database/env → merge vào `main` → theo dõi Vercel và Actions → kiểm tra website thật.

## Mục lục

- [1. Hệ thống hiện tại](#he-thong)
- [2. Chuẩn bị máy và quyền truy cập](#chuan-bi)
- [3. Bắt đầu một tính năng](#bat-dau)
- [4. Kiểm thử tại máy](#kiem-thu)
- [5. Commit từng file và push GitHub](#commit)
- [6. Pull request và môi trường Preview](#pull-request)
- [7. Thay đổi database Supabase](#database)
- [8. Cấu hình môi trường và email](#moi-truong)
- [9. Merge và deploy production trên Vercel](#production)
- [10. Theo dõi và chạy lại CI/CD](#ci-cd)
- [11. Kiểm tra sau deploy](#sau-deploy)
- [12. Rollback khi phát hành lỗi](#rollback)
- [13. Triển khai Docker trên VPS khi cần](#docker)
- [14. Xử lý lỗi thường gặp](#xu-ly-loi)
- [15. Tệp cần giữ và sao lưu](#sao-luu)
- [16. Checklist và mẫu ghi nhận phát hành](#checklist)

<a id="he-thong"></a>

## 1. Hệ thống hiện tại

| Thành phần | Nơi sử dụng | Vai trò |
| --- | --- | --- |
| Source code | [GitHub repository](https://github.com/lekhactung/restaurant-management) | Lưu lịch sử thay đổi; nhánh chính là `main` |
| Website production | [liushanmen.vercel.app](https://liushanmen.vercel.app/) | Website khách hàng và trang admin |
| Hosting | [Vercel project liushanmen](https://vercel.com/lekhactungs-projects/liushanmen) | Build và deploy website qua kết nối GitHub |
| CI/CD | [GitHub Actions](https://github.com/lekhactung/restaurant-management/actions) | Kiểm tra code/database thử; build, kiểm tra và phát hành Docker image |
| Database | [Supabase Dashboard](https://supabase.com/dashboard) | Lưu đặt bàn, admin, phiên đăng nhập và giờ nhận bàn |
| Email | [Resend Dashboard](https://resend.com/overview) | Gửi thông tin đặt bàn đến email của chi nhánh |
| Docker registry | `ghcr.io/lekhactung/restaurant-management` | Lưu image để có thể chạy trên Docker/VPS |

Các khái niệm:

- **Commit:** một mốc lưu thay đổi trong Git tại máy. Commit chưa đồng nghĩa với đưa website lên mạng.
- **Push:** gửi các commit lên GitHub.
- **Pull request, viết tắt PR:** đề nghị ghép nhánh tính năng vào `main`, có chỗ xem diff và kết quả kiểm tra.
- **CI:** tự động lint, test, build và kiểm tra ứng dụng.
- **CD/deploy:** phát hành phiên bản để người dùng truy cập.
- **Preview:** bản xem thử của nhánh; **production:** website đang phục vụ khách thật.
- **Migration:** file SQL có phiên bản để thay đổi cấu trúc hoặc dữ liệu nền của database.
- **SHA:** mã định danh commit; dùng để biết chính xác phiên bản nào đang chạy.

### Ba luồng cần kiểm tra riêng

1. **GitHub Actions:** PR vào `main` chạy kiểm tra. Push/merge vào `main` chạy kiểm tra và, khi đạt, phát hành image lên GHCR.
2. **Vercel:** kết nối GitHub tự build/deploy website khi có thay đổi trên production branch, hiện sử dụng `main`. Nhánh khác có thể có Preview theo cấu hình dự án. Xem [cách Vercel deploy từ Git](https://vercel.com/docs/git).
3. **Supabase:** migration production cần áp dụng riêng. Workflow hiện tại chỉ kiểm tra SQL trên PostgreSQL tạm, không cập nhật database thật.

**Vercel và GitHub Actions chạy độc lập.** Workflow hiện tại không có bước buộc Vercel chờ CI. Push trực tiếp vào `main` có thể làm website cập nhật trước khi Actions kết thúc. Vì vậy, quy trình khuyến nghị là kiểm tra PR trước khi merge.

Image GHCR phát hành thành công cũng không có nghĩa VPS đã cập nhật. Repo chưa có bước SSH hoặc tự động thay container trên VPS. Website Vercel hiện tại không dùng image GHCR này.

<a id="chuan-bi"></a>

## 2. Chuẩn bị máy và quyền truy cập

### Công cụ

- Git và trình soạn code, ví dụ VS Code.
- Node.js **24.x**, phù hợp `package.json` và workflow.
- npm đi kèm Node.js; dùng `npm ci` để cài đúng dependency trong `package-lock.json`.
- Docker Desktop với Linux containers nếu muốn kiểm tra image hoặc chạy Supabase local; các lệnh phát triển giao diện thông thường không cần Docker.

Kiểm tra bằng **PowerShell**:

```powershell
git --version
node --version
npm --version
```

Các lệnh PowerShell dưới đây chạy tại thư mục gốc repository:

```powershell
Set-Location -LiteralPath "D:\LE TUNG\Project\Ongoing\Restaurant Management\restaurant-management"
git status
```

Nếu dùng máy mới, clone repository về vị trí mong muốn, vào thư mục vừa clone rồi chạy `npm ci`. Đăng nhập GitHub bằng cơ chế đăng nhập của Git/Git Credential Manager; không chèn token vào URL repository.

### Quyền truy cập cần giữ

- GitHub: quyền đọc/ghi repo, xem Actions và tạo/merge PR.
- Vercel: quyền quản lý project `liushanmen`, biến môi trường, log và deployment.
- Supabase: quyền đúng project, SQL Editor, log và sao lưu khi thay đổi database.
- Resend: quyền xem lỗi gửi email, API key và domain.

Lưu thông tin khôi phục tài khoản và secret trong trình quản lý mật khẩu. Tài liệu này không lưu mật khẩu admin, API key hay mật khẩu PostgreSQL.

### Cấu hình local lần đầu

1. Chạy `npm ci`.
2. Nếu chưa có `.env.local`, sao chép `.env.example` thành `.env.local` rồi điền cấu hình của môi trường thử. Giữ nguyên file hiện có nếu máy đã cấu hình.
3. Kiểm tra database đó đã có các migration cần thiết theo [hướng dẫn Supabase](supabase.md).
4. Chạy `npm run dev`, mở `http://localhost:3000`.

**Local và Preview nên trỏ đến database thử và hộp thư thử.** Nếu dùng URL/key của production, thao tác tạo đặt bàn hoặc sửa giờ nhận bàn tại local/Preview cũng ghi vào database thật.

<a id="bat-dau"></a>

## 3. Bắt đầu một tính năng

### 3.1. Xác định phạm vi

Ghi ngắn gọn: người dùng làm gì, kết quả mong muốn, ảnh hưởng chi nhánh nào, có thay đổi database/env/email không, và kiểm tra bằng cách nào.

Ví dụ: “Đổi nội dung nút đặt bàn ở ba ngôn ngữ; giữ đúng chi nhánh đang chọn; kiểm tra trên desktop và mobile.”

### 3.2. Tạo nhánh từ main mới nhất

```powershell
git status --short
```

Nếu có thay đổi chưa lưu vào Git, xem và xử lý chúng trước khi chuyển nhánh hoặc pull. Commit chúng trên đúng nhánh công việc; không xóa thay đổi chỉ để có trạng thái sạch.

Khi working tree sạch:

```powershell
git switch main
git pull --ff-only origin main
git rev-parse HEAD
git switch -c feature/ten-chuc-nang
```

Thay `feature/ten-chuc-nang` bằng tên mới cho mỗi tính năng, ví dụ `feature/update-booking-message`. Lưu SHA của `main` trước khi sửa để có mốc đối chiếu.

Nếu `pull --ff-only` báo lịch sử phân kỳ, dừng và xem `git log --oneline --graph --all -20`; kiểm tra các commit local trước khi quyết định merge/rebase. Không dùng force push để xử lý thông báo này.

### 3.3. Vị trí sửa thường gặp

| Nhu cầu | Tệp/thư mục cần xem |
| --- | --- |
| Trang và server actions | `app/` |
| Header, biểu mẫu, menu viewer, giao diện dùng chung | `components/` |
| Thông tin chi nhánh | `data/company.ts` |
| Thứ tự, tên và nhóm trang menu | `data/menu.ts` |
| Bản dịch giao diện | `lib/i18n.ts` và mã locale liên quan trong `lib/` |
| Xác thực, phân quyền, đọc ghi dữ liệu, gửi mail | `lib/` và server actions liên quan |
| Ảnh giao diện/menu | `public/` |
| Migration database | `supabase/migrations/` |
| Kiểm tra tự động | `tests/database.test.mjs`, `scripts/smoke.mjs`, `supabase/tests/` |
| CI/CD | `.github/workflows/ci-cd.yml` |
| Docker | `Dockerfile`, `compose.yml`, `.dockerignore` |

Khi sửa dependency, lưu cả `package.json` và `package-lock.json`. Khi thêm biến môi trường, bổ sung tên biến vào `.env.example` với giá trị trống và hướng dẫn cấu hình tương ứng.

<a id="kiem-thu"></a>

## 4. Kiểm thử tại máy

### 4.1. Các lệnh trước khi phát hành

Dừng dev server bằng `Ctrl+C` trước khi build production trong cùng thư mục. Chạy từng lệnh dưới đây; nếu một lệnh thất bại, sửa nguyên nhân rồi chạy lại kiểm tra liên quan trước khi tiếp tục.

```powershell
npm ci
npm run lint -- --max-warnings=0
npm test
npm run build
```

| Kiểm tra | Ý nghĩa | Giới hạn |
| --- | --- | --- |
| Lint | Phát hiện lỗi quy tắc code, không chấp nhận warning | Không chứng minh tính năng hoạt động đúng |
| `npm test` | Kiểm tra logic dữ liệu, xác thực, phân quyền và các luồng đã có test | Mô phỏng Supabase/Resend; không gửi mail thật |
| Build | Kiểm tra ứng dụng có build production được không | Không chứng minh production đủ env/schema |
| Smoke | Đọc các trang, asset, bản dịch và một số dấu hiệu HTML | Không tạo đặt bàn, không đăng nhập và không gửi mail thật |
| Kiểm tra trình duyệt | Xác nhận tương tác, bố cục, thao tác thực tế | Cần kiểm tra đúng môi trường và dữ liệu |

`npm ci` phù hợp khi vừa clone, vừa pull thay đổi dependency hoặc muốn kiểm tra cài mới. Khi chỉ sửa nội dung và dependency đã khớp lockfile, có thể chạy trực tiếp lint/test/build.

### 4.2. Chạy bản production local và smoke test

Dự án dùng `output: "standalone"`. Sau khi build thành công, tại terminal thứ nhất:

```powershell
New-Item -ItemType Directory -Force -Path ".next/standalone/.next" | Out-Null
Copy-Item -LiteralPath "public" -Destination ".next/standalone" -Recurse -Force
Copy-Item -LiteralPath ".next/static" -Destination ".next/standalone/.next" -Recurse -Force
$env:PORT = "3001"
$env:HOSTNAME = "127.0.0.1"
node --env-file-if-exists=.env.local .next/standalone/server.js
```

Lệnh Node.js 24 ở trên nạp `.env.local` nếu có; không cần sao chép secret vào thư mục build. Mở `http://127.0.0.1:3001`.

Tại terminal thứ hai, cũng ở thư mục repository:

```powershell
$env:SMOKE_BASE_URL = "http://127.0.0.1:3001"
try {
    npm run test:smoke
    if ($LASTEXITCODE -ne 0) { throw "Smoke test that bai" }
} finally {
    Remove-Item Env:SMOKE_BASE_URL -ErrorAction SilentlyContinue
}
```

Smoke test cần server chạy sẵn. Khi xong, dừng server ở terminal thứ nhất bằng `Ctrl+C`, rồi xóa hai biến tạm nếu còn dùng terminal đó:

```powershell
Remove-Item Env:PORT -ErrorAction SilentlyContinue
Remove-Item Env:HOSTNAME -ErrorAction SilentlyContinue
```

Trong CI, server local không có secret database nên smoke cho phép một số giao diện chưa cấu hình. Khi kiểm tra URL remote, smoke yêu cầu biểu mẫu chọn sẵn Tân Bình xuất hiện. Trong cả hai trường hợp, vẫn cần kiểm tra thao tác ghi dữ liệu và email riêng.

### 4.3. Kiểm tra thủ công theo phạm vi thay đổi

- Desktop và mobile: header/menu đóng mở được, nút đặt bàn đúng chi nhánh, menu vuốt và phóng to được.
- Tiếng Việt, English, 繁體中文: nội dung mới có bản dịch; đổi ngôn ngữ giữ dữ liệu biểu mẫu.
- Quận 7, Bình Tân, Tân Bình: chọn đúng menu, đúng chi nhánh đặt bàn và đúng giờ nhận bàn.
- Số khách nhập được trong phạm vi hiện tại 1–60; dữ liệu không hợp lệ bị từ chối.
- Admin chi nhánh thao tác đúng chi nhánh được gán; master admin đọc/ghi được mọi chi nhánh.
- Nếu sửa đặt bàn/email: tạo yêu cầu thử bằng thông tin của người kiểm tra, ghi chú `TEST`, kiểm tra đúng email nhận và trạng thái trong admin trên môi trường thử.
- Nếu sửa giờ chốt: kiểm tra đúng giờ cuối được nhận, sau giờ cuối bị từ chối. Giá trị mặc định hiện tại là 18:00 thứ Sáu đến Chủ nhật, 20:30 các ngày còn lại; giờ đã chỉnh trong admin có thể khác.

Không cần chạy các thao tác ghi dữ liệu không liên quan cho một thay đổi nhỏ. Với thay đổi ảnh/menu, kiểm tra đủ trang bị thay, tên món, giá, thứ tự trang và hiển thị trên điện thoại.

<a id="commit"></a>

## 5. Commit từng file và push GitHub

Quy ước đang dùng: **mỗi file thay đổi một commit; push sau khi đã hoàn thành đủ các file của tính năng**. Một tính năng có thể có nhiều commit phụ thuộc nhau; kiểm thử phiên bản cuối đầy đủ trước khi push/merge.

### 5.1. Xem thay đổi trước khi stage

```powershell
git status --short
git diff --stat
git diff
git diff --cached --name-only
```

`git diff` xem thay đổi chưa stage của file đã được Git theo dõi. File mới chưa được theo dõi cần mở đọc hoặc stage rồi xem `git diff --cached`. Ảnh cần mở kiểm tra trực quan.

### 5.2. Stage và commit đúng một file

Ví dụ sửa file bản dịch:

```powershell
git add -- "lib/i18n.ts"
git diff --cached --name-only
git diff --cached
git commit -m "feat: update booking translations"
git show --stat --oneline HEAD
```

Trước lệnh commit, danh sách staged phải đúng file dự định. Lặp lại cho từng file còn lại, dùng thông điệp mô tả đúng nội dung file đó. Với file bị xóa, `git add -- "duong-dan-file"` cũng stage việc xóa.

Nếu stage nhầm, bỏ stage file đó bằng:

```powershell
git restore --staged -- "duong-dan-file"
```

Lệnh trên giữ thay đổi tại máy. **`git restore -- "duong-dan-file"` có ý nghĩa khác: nó có thể loại bỏ thay đổi chưa stage của file.**

Chọn file rõ ràng bằng `git add -- "..."` để dễ kiểm soát phạm vi. Kiểm tra đặc biệt trước khi commit:

- Không có `.env.local`, `.env.production`, API key, mật khẩu, dữ liệu khách hàng hoặc log chứa dữ liệu thật.
- `.env.example` chỉ có tên biến, ví dụ an toàn hoặc giá trị trống.
- Không đưa PDF nguồn, `node_modules`, `.next`, `tmp` hoặc ảnh kiểm thử vào commit phát hành.
- File mới và asset cần thiết đã được thêm đủ; file bị ignore không tự được đưa lên GitHub.

Có thể xem lý do một file bị ignore bằng:

```powershell
git check-ignore -v -- "duong-dan-file"
```

### 5.3. Kiểm tra toàn bộ nhánh rồi push

```powershell
git status --short
git diff origin/main...HEAD --stat
git log --oneline origin/main..HEAD
git push -u origin feature/ten-chuc-nang
```

Thay tên nhánh đúng với nhánh đã tạo ở mục 3. Sau commit đầy đủ, `git status --short` nên trống. Nếu còn file thay đổi, xác định chúng thuộc tính năng này hay công việc khác trước khi tiếp tục.

Commit đã push có lỗi thì tạo commit sửa tiếp và push lại cùng nhánh. Quy trình thông thường không cần sửa lịch sử hoặc force push.

<a id="pull-request"></a>

## 6. Pull request và môi trường Preview

1. Mở repository GitHub, chọn **Pull requests → New pull request**.
2. Chọn base `main`, compare nhánh `feature/...` vừa push.
3. Đọc **Files changed**, kiểm tra đúng phạm vi và đủ file.
4. Ghi chức năng thay đổi, cách kiểm tra, migration/env cần chuẩn bị, và cách rollback.
5. Tạo PR, chờ các kiểm tra chạy trên commit mới nhất.

**Push nhánh tính năng chưa tự kích hoạt GitHub Actions của repo nếu chưa có PR.** Workflow hiện chỉ nhận PR vào `main`, push vào `main`, hoặc chạy thủ công.

Trên PR, cần hai job thành công:

- `Lint, build and smoke test`.
- `Validate Supabase schema and permissions`.

Job `Publish tested Docker image` bị **skipped** trên PR là đúng cấu hình. Image được phát hành ở luồng `main`.

Nếu Vercel tạo Preview, mở liên kết Preview trong check/comment của Vercel để thử tính năng. Kiểm tra Preview có env của môi trường thử trước khi thao tác ghi. Preview được bảo vệ đăng nhập có thể không chạy được smoke từ terminal; dùng trình duyệt được cấp quyền để kiểm tra, giữ nguyên bảo vệ truy cập.

Nếu thay code sau review, kiểm tra lại các check trên SHA mới nhất. Trước merge, chuẩn bị xong các bước database/env ở mục 7–8 nếu tính năng cần.

### Khuyến nghị cấu hình bảo vệ main

Chủ repo có thể dùng **Settings → Rules/Rulesets** hoặc **Branches → Branch protection** để yêu cầu PR và hai check trên trước khi merge, nếu gói GitHub hỗ trợ. Đây là khuyến nghị; tài liệu không xác nhận các quy tắc này đã bật. Xem [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).

Nếu muốn giữ từng commit theo file, chọn **Create a merge commit** khi repo cho phép. Phương thức **Squash and merge** gom các commit thành một commit trên `main`.

<a id="database"></a>

## 7. Thay đổi database Supabase

Nếu tính năng chỉ đổi chữ, bố cục hoặc ảnh, thường có thể bỏ qua mục này. Khi thêm bảng, cột, ràng buộc, RPC, quyền hoặc dữ liệu cấu hình nền, cần migration.

### 7.1. Nguyên tắc của repo

- Lưu SQL mới trong `supabase/migrations/`, có phiên bản mới; giữ lịch sử file đã phát hành.
- Ưu tiên thay đổi bổ sung tương thích code cũ: thêm cột/bảng trước, deploy code sử dụng sau. Xóa/đổi tên cột thực hiện ở đợt riêng sau khi hết code phụ thuộc.
- Kiểm tra quyền theo mô hình hiện tại: ứng dụng truy cập bằng secret key từ server; admin/master được kiểm tra ở server. Không mở quyền công khai chỉ để hết lỗi truy cập.
- CI áp dụng toàn bộ migration **hai lần** trên PostgreSQL tạm và kiểm tra schema/quyền/chi nhánh. SQL mới cần phù hợp yêu cầu chạy lại này.
- File `supabase/tests/` dành cho database thử của CI, không chạy trên database production.

### 7.2. Tạo và thử migration mới

Nếu dùng Supabase CLI đã cài, xem phiên bản và trợ giúp trước:

```powershell
supabase --version
supabase --help
supabase migration new --help
supabase migration new ten_thay_doi
```

CLI tạo tên file có timestamp. Viết SQL vào file vừa tạo, thử trên database thử/local rồi review diff. Nếu chỉnh schema qua công cụ local, tạo migration từ thay đổi theo [quy trình Supabase local development](https://supabase.com/docs/guides/local-development/overview).

Repo hiện có thư mục migration và kiểm tra SQL, chưa có `supabase/config.toml`. Việc dựng đầy đủ Supabase local hoặc chuyển sang deploy bằng CLI cần thiết lập riêng theo tài liệu CLI; không giả định chỉ chạy lệnh push là đã cấu hình xong.

### 7.3. Áp dụng production theo cách thủ công đang được tài liệu repo mô tả

1. Xác nhận đúng project Supabase qua project reference và `SUPABASE_URL` đang dùng trên Vercel. Xác nhận môi trường production trước khi chạy SQL.
2. Kiểm tra migration nào đã áp dụng; đối chiếu schema thực tế và ghi nhận phát hành. Một số thay đổi có thể đã được áp dụng qua SQL Editor hoặc công cụ khác.
3. Kiểm tra bản sao lưu gần nhất và khả năng phục hồi trước thay đổi schema/dữ liệu quan trọng.
4. Mở SQL Editor, chạy **file migration mới đã review**, theo thứ tự, sau khi đã thử thành công trên môi trường thử. Không chạy lại cả thư mục một cách mặc định.
5. Xác nhận bảng/cột/RPC/quyền cần thiết đã có, dữ liệu hiện tại còn nguyên và bản ứng dụng cũ vẫn hoạt động.
6. Ghi lại tên file, thời gian, người thực hiện và project đã áp dụng; sau đó mới cho code phụ thuộc migration lên production.

Đọc thêm [schema và tài khoản của dự án](supabase.md). Tân Bình đã có migration riêng trong repo; môi trường đã áp dụng không cần tự động chạy lại chỉ vì deploy giao diện.

### 7.4. Khi chuyển sang quản lý migration bằng CLI

Đối chiếu lịch sử remote với file local và trạng thái schema trước. SQL Editor không tự ghi lịch sử migration theo cách `db push` quản lý. Lịch sử lệch cần được xử lý có kiểm chứng trước khi dùng CLI cho production. Xem [migration và lịch sử đồng bộ](https://supabase.com/docs/guides/deployment/database-migrations).

**CLI v3 đổi mặc định database sang local; thao tác remote cần chỉ rõ remote và xác nhận.** Không sao chép nguyên lệnh v2 vào v3. Kiểm tra `--help` của `migration list`, `db push`, cách chọn project/remote và chế độ `--dry-run` trên phiên bản đã cài. Xem [thay đổi CLI v3](https://supabase.com/changelog/supabase-cli-v3) và [tham chiếu db push](https://supabase.com/docs/reference/cli/supabase-db-push).

Chỉ push migration khi bản xem trước liệt kê đúng các file dự định và đúng project. `migration repair` chỉ sửa lịch sử, không thực thi hoặc hoàn tác SQL. Không dùng `db reset` trên production để chữa lỗi migration.

<a id="moi-truong"></a>

## 8. Cấu hình môi trường và email

### 8.1. Các biến hiện có

| Biến | Mục đích |
| --- | --- |
| `SUPABASE_URL` | URL project database |
| `SUPABASE_SECRET_KEY` | Secret API key chỉ dùng ở server |
| `RESEND_API_KEY` | API key gửi mail |
| `BOOKING_EMAIL_FROM` | Địa chỉ gửi |
| `BOOKING_EMAIL_QUAN_7` | Email nhận của Quận 7 |
| `BOOKING_EMAIL_BINH_TAN` | Email nhận của Bình Tân |
| `BOOKING_EMAIL_TAN_BINH` | Email nhận của Tân Bình |

Tên biến theo [`.env.example`](../.env.example). Không thêm tiền tố `NEXT_PUBLIC_` cho secret. Tài khoản admin nằm trong database, không cấu hình username/password qua env.

### 8.2. Đặt biến ở đúng nơi

- **Local:** `.env.local`, rồi khởi động lại server.
- **Vercel:** project → **Settings → Environment Variables**, chọn đúng Production/Preview/Development. Giá trị mới áp dụng cho deployment tiếp theo; tạo deployment mới hoặc Redeploy để dùng cấu hình mới. Tham khảo [Vercel environment variables](https://vercel.com/docs/environment-variables).
- **Docker/VPS:** `.env.production` tại máy chủ theo mục 13, rồi cập nhật/tạo lại container.

Sửa `.env.local` trên máy cá nhân không thay cấu hình Vercel. GitHub Actions hiện không cần Supabase/Resend key thật, vì các kiểm tra dùng dịch vụ mô phỏng và database tạm.

### 8.3. Test Resend khi chưa có domain

Dùng `BOOKING_EMAIL_FROM=onboarding@resend.dev`. Đặt cả ba biến email chi nhánh về **email đăng ký tài khoản Resend** để thử; thư vẫn thể hiện chi nhánh trong nội dung. Gửi tới địa chỉ chi nhánh khác cần xác minh domain và đổi địa chỉ gửi theo [giới hạn resend.dev](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

Đặt bàn được lưu trước khi gửi mail. Nếu gửi lỗi, kiểm tra cấu hình/log Resend rồi dùng **Thử gửi email** trong admin; không tạo lại đặt bàn chỉ để gửi lại thư. Trạng thái `sent` cho biết Resend đã chấp nhận, cần kiểm tra thêm inbox/spam hoặc tình trạng giao thư. Xem [quy trình email của dự án](booking-email.md).

### 8.4. Tạo admin khi cần

Trong terminal tương tác tại repo, với `.env.local` trỏ đến đúng database:

```powershell
npm run admin:create
```

Hoặc tạo master admin:

```powershell
npm run admin:create-master
```

Nhập username và mật khẩu ẩn theo lời nhắc. Hiện mật khẩu cần 24–128 ký tự; username đã tồn tại không bị ghi đè. Master có quyền mọi chi nhánh; admin thường theo chi nhánh được gán. Không cần tạo lại admin mỗi lần deploy. Chi tiết quản lý tài khoản ở [hướng dẫn Supabase](supabase.md).

<a id="production"></a>

## 9. Merge và deploy production trên Vercel

### 9.1. Điều kiện trước merge

- PR đúng phạm vi; tất cả file tính năng và asset đã có trên GitHub.
- Hai job kiểm tra PR đạt trên commit mới nhất; Preview đã được kiểm tra nếu có.
- Migration bổ sung tương thích đã áp dụng và xác minh trên production nếu tính năng cần.
- Biến mới đã được cấu hình cho Production trên Vercel.
- Biết deployment trước đó đang hoạt động để có thể rollback.

### 9.2. Merge

Trên GitHub, merge PR vào `main` bằng phương thức phù hợp quy ước lịch sử. GitHub tạo/cập nhật commit trên `main`, đồng thời kích hoạt workflow và kết nối Vercel.

Ghi lại SHA mới nhất trên `main`. Sau merge, đồng bộ máy:

```powershell
git switch main
git pull --ff-only origin main
git rev-parse HEAD
```

### 9.3. Kiểm tra Vercel

1. Mở project `liushanmen` → **Deployments**.
2. Tìm deployment **Production** của nhánh `main`, đối chiếu SHA với commit vừa merge.
3. Chờ build/deploy đạt **Ready**. Nếu lỗi, mở Build Logs; lỗi khi thao tác website thì xem Runtime Logs.
4. Xác nhận deployment đang phục vụ production domain, rồi mở [website thật](https://liushanmen.vercel.app/).
5. Thực hiện kiểm tra ở mục 11. Một deployment Preview hoặc một deployment Ready chưa gắn production domain chưa đủ để kết luận website thật đã cập nhật.

Nếu vừa thay env hoặc cần build lại cùng code, chọn deployment đúng SHA → menu `…` → **Redeploy**. Kiểm tra đúng môi trường trước khi xác nhận. Xem [quản lý và redeploy Vercel](https://vercel.com/docs/deployments/managing-deployments).

### 9.4. Trường hợp push trực tiếp main

Repo hiện kích hoạt deploy khi push vào `main`, nên cách này cập nhật production ngay khi Vercel nhận thay đổi. Chỉ dùng khi đã chủ động chọn luồng này và hoàn thành các bước chuẩn bị/kiểm thử trước đó.

Khi đang ở `main` và các commit đúng phạm vi đã sẵn sàng:

```powershell
git branch --show-current
git status --short
git log --oneline origin/main..HEAD
git push origin main
```

Sau push vẫn phải theo dõi cả Actions lẫn Vercel. Không push từng file lên `main` khi tính năng còn thiếu các file phụ thuộc.

<a id="ci-cd"></a>

## 10. Theo dõi và chạy lại CI/CD

Nguồn cấu hình chính xác là [workflow CI/CD](../.github/workflows/ci-cd.yml).

| Job | Khi nào chạy | Công việc |
| --- | --- | --- |
| `Lint, build and smoke test` | PR vào main, push main, chạy thủ công | Node 24, `npm ci`, lint, test, build, chạy standalone server và smoke |
| `Validate Supabase schema and permissions` | Cùng các sự kiện trên | PostgreSQL 17 tạm; áp migration hai lần; kiểm tra schema, quyền và chi nhánh |
| `Publish tested Docker image` | Chỉ ref main, không phải sự kiện PR, sau hai job đạt | Build image, smoke chính image, kiểm tra không chứa env/PDF rồi push GHCR |

### Xem kết quả

1. Mở **Actions → CI / CD** trên GitHub.
2. Chọn run đúng nhánh và SHA; không chỉ nhìn run xanh cũ.
3. Mở từng job/step bị đỏ, đọc lỗi đầu tiên có liên quan.
4. Trên `main`, cả ba job cần thành công để hoàn thành luồng phát hành image. Trên PR, hai job kiểm tra thành công và publish skipped là bình thường.

### Chạy lại

- Lỗi tạm thời của runner/network: mở run → **Re-run failed jobs** hoặc **Re-run all jobs** theo lựa chọn giao diện. Lần chạy lại vẫn dùng SHA/ref ban đầu. Xem [GitHub hướng dẫn chạy lại](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs).
- Lỗi code/test/build: sửa code, kiểm thử, commit file sửa và push lại nhánh để tạo lượt kiểm tra mới.
- Muốn chạy thủ công: **Actions → CI / CD → Run workflow**, chọn `main` để chạy đầy đủ luồng có publish image. Chạy thủ công workflow này không tự redeploy Vercel hoặc migrate Supabase.

Khi publish thành công, job summary cho biết image:

```text
ghcr.io/lekhactung/restaurant-management:sha-MA_COMMIT_DAY_DU
ghcr.io/lekhactung/restaurant-management:latest
```

`MA_COMMIT_DAY_DU` là SHA đầy đủ, ví dụ lấy bằng `git rev-parse HEAD`. Tag `latest` thay đổi theo lần phát hành; tag theo SHA phù hợp ghi nhận phiên bản và rollback.

<a id="sau-deploy"></a>

## 11. Kiểm tra sau deploy

### 11.1. Smoke website thật

Ở máy đã cài dependency:

```powershell
$env:SMOKE_BASE_URL = "https://liushanmen.vercel.app"
try {
    npm run test:smoke
    if ($LASTEXITCODE -ne 0) { throw "Production smoke test that bai" }
} finally {
    Remove-Item Env:SMOKE_BASE_URL -ErrorAction SilentlyContinue
}
```

Smoke này chỉ đọc, không tạo đặt bàn hay gửi email. Nếu smoke báo fail, đọc đường dẫn/assertion lỗi và xem website/log; không coi mỗi HTTP 200 là xác nhận đầy đủ chức năng.

### 11.2. Trình duyệt và nghiệp vụ

- Mở domain production, kiểm tra chức năng vừa phát hành trên desktop và điện thoại.
- Kiểm tra các nhánh/ngôn ngữ có liên quan, asset và điều hướng.
- Đăng nhập admin phù hợp, kiểm tra quyền và trạng thái dữ liệu liên quan.
- Với thay đổi ảnh hưởng ghi dữ liệu/email: thực hiện một kiểm tra vận hành có kiểm soát bằng dữ liệu của người kiểm tra, đánh dấu `TEST`, xác nhận đúng chi nhánh và hộp thư; chuyển yêu cầu thử sang **Từ chối** trong admin để tránh cửa hàng hiểu là khách thật.
- Xem Runtime Logs Vercel và log Resend sau thao tác; không chia sẻ log chứa key hoặc thông tin khách khi chưa che dữ liệu.
- Ghi SHA, PR, CI run, deployment và migration đã áp dụng vào ghi nhận phát hành.

Chỉ kết thúc phát hành khi website thật chạy đúng, các kiểm tra cần thiết đạt và không còn lỗi chưa xử lý trong phạm vi thay đổi.

<a id="rollback"></a>

## 12. Rollback khi phát hành lỗi

Cần phân biệt ba việc: **đưa website về deployment cũ**, **đưa code trên Git về trạng thái phù hợp**, và **xử lý database/env**. Một thao tác không tự làm cả ba.

### 12.1. Khôi phục website nhanh trên Vercel

1. Xác định deployment production tốt gần nhất.
2. Trong Deployments, dùng menu `…` → **Instant Rollback** với deployment đủ điều kiện; kiểm tra lại website.
3. Sau khi có bản sửa đã kiểm tra, dùng **Undo Rollback** và chọn deployment muốn đưa lên production để khôi phục tự gán domain cho các lần phát hành sau.

Sau rollback, push mới có thể chưa tự thay domain cho đến khi hoàn tất Undo Rollback/promote. Deployment cũ giữ cấu hình/env của nó; database không được hoàn tác. Quyền và phiên bản rollback được phụ thuộc gói Vercel. Xem [Instant Rollback](https://vercel.com/docs/instant-rollback).

### 12.2. Hoàn tác thay đổi trên GitHub

**Nếu tính năng được merge bằng PR:** mở PR đã merge, dùng nút **Revert** nếu GitHub cung cấp. Review PR hoàn tác, chạy kiểm tra rồi merge. Nếu GitHub không tự revert được do xung đột, tạo nhánh revert và xử lý xung đột trước khi merge.

**Nếu phát hành bằng nhiều commit từng file trực tiếp trên main:** hoàn tác đủ các commit của tính năng. Chỉ revert commit cuối có thể chỉ thay một file, để lại code phụ thuộc chưa được hoàn tác.

Ví dụ dưới đây dùng khi tính năng là một đoạn commit liên tiếp, không có merge commit hoặc công việc khác chen giữa. Thay hai chuỗi SHA bằng giá trị đã xác minh; không dùng nguyên ví dụ để chạy:

```powershell
git switch main
git pull --ff-only origin main
git switch -c revert/ten-chuc-nang
$goodSha = "SHA_TRUOC_TINH_NANG"
$badSha = "SHA_CUOI_TINH_NANG"
git log --oneline "$goodSha..$badSha"
```

Đọc danh sách trước: khoảng `good..bad` gồm các commit sau `good` đến hết `bad`. Chỉ khi toàn bộ danh sách đúng phần cần hoàn tác mới chạy:

```powershell
git revert --no-commit "$goodSha..$badSha"
git diff --cached --stat
git diff --cached
```

Nếu không có xung đột, kiểm thử trạng thái sau revert, rồi:

```powershell
git commit -m "revert: roll back ten chuc nang"
git push -u origin revert/ten-chuc-nang
```

Mở PR hoàn tác vào `main`. Commit hoàn tác có thể bao gồm nhiều file vì mục đích là đưa cả tính năng về trạng thái nhất quán.

Nếu có xung đột, xem `git status`, sửa từng file và stage đúng file; làm theo hướng dẫn của Git. Có thể dùng `git revert --abort` khi một chuỗi revert đang dở để hủy chuỗi đó. Với lịch sử có merge commit hoặc commit xen kẽ, xác định các commit cần hoàn tác riêng; không áp dụng lệnh khoảng trên một cách mặc định.

Giữ lịch sử bằng commit revert, sau đó kiểm tra CI và deployment mới. Quy trình rollback thông thường không cần `git reset --hard` hoặc force push lên `main`.

### 12.3. Database và env

- Rollback Git/Vercel/image không xóa migration đã chạy hoặc phục hồi dữ liệu đã sửa.
- Nếu schema bổ sung còn tương thích code cũ, có thể giữ schema đó và sửa tiếp bằng migration mới.
- Nếu đã xóa/đổi cột hoặc sửa dữ liệu, đánh giá phương án sửa tiếp/phục hồi có kiểm tra trước khi chạy SQL khác. Khôi phục bản backup có thể làm mất dữ liệu phát sinh sau thời điểm backup.
- Xác nhận env của deployment đang phục vụ, nhất là khi vừa đổi Supabase project hoặc cấu hình email.

<a id="docker"></a>

## 13. Triển khai Docker trên VPS khi cần

**Mục này là luồng bổ sung cho VPS/Docker.** Với website Vercel hiện tại, thực hiện mục 9; không cần dựng VPS để deploy mỗi tính năng.

### 13.1. Chuẩn bị một lần

Máy chủ Linux cần Docker Engine/Compose, file `compose.yml`, cấu hình runtime và reverse proxy HTTPS. Chi tiết tại [hướng dẫn Docker](deployment.md).

Tại thư mục deploy của máy chủ, tạo `.env.production` với các biến Supabase/email ở mục 8 và:

```dotenv
APP_IMAGE=ghcr.io/lekhactung/restaurant-management:sha-MA_COMMIT_DAY_DU
APP_PORT=3000
```

Chọn image có SHA đã publish thành công. Giữ `.env.production` trên máy chủ, giới hạn người đọc; không đưa lên Git. Nếu package private, đăng nhập GHCR bằng tài khoản/token có quyền đọc package qua lời nhắc hoặc stdin, không chèn token vào câu lệnh được lưu trong tài liệu.

### 13.2. Cập nhật một phiên bản

Các lệnh sau là **Bash trên VPS Linux**, không phải PowerShell tại máy Windows:

```bash
cd /opt/restaurant-management
chmod 600 .env.production
docker compose --env-file .env.production pull
docker compose --env-file .env.production up -d --wait --wait-timeout 90
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs --tail=100 web
```

Thay đường dẫn bằng thư mục deploy thật. Trước mỗi lần cập nhật, sửa `APP_IMAGE` sang SHA muốn dùng và áp dụng migration tương thích nếu cần. Dừng xử lý khi một lệnh thất bại, đọc log rồi khắc phục trước khi tiếp tục.

Compose hiện bind web vào `127.0.0.1:3000` trên máy chủ; public traffic đi qua reverse proxy. HTTPS cần thiết cho cookie đăng nhập production. Database nằm ở Supabase, không nằm trong container web.

Sau khi container healthy, kiểm tra domain VPS thật và chức năng như mục 11. Để rollback image, đổi `APP_IMAGE` về SHA tốt trước đó rồi chạy lại `pull` và `up`; database vẫn giữ nguyên.

### 13.3. Khi thêm asset mới

`.dockerignore` hiện dùng danh sách cho phép. Thư mục asset mới có thể chạy được trên Vercel nhưng bị thiếu trong image Docker nếu chưa được cho phép. Kiểm tra và cập nhật `.dockerignore` khi thêm thư mục ảnh/font hoặc loại file cần đóng gói; vẫn loại PDF nguồn, env, dữ liệu riêng và thư mục tạm.

<a id="xu-ly-loi"></a>

## 14. Xử lý lỗi thường gặp

| Hiện tượng | Kiểm tra và xử lý |
| --- | --- |
| Push bị rejected | Fetch/xem lịch sử remote và các commit local; đồng bộ có chủ đích. Giữ thay đổi local, không force push main |
| Không thấy Actions chạy sau push nhánh | Mở PR vào main; workflow không chạy mọi nhánh push |
| PR xanh nhưng publish skipped | Đúng cấu hình PR; publish chỉ chạy trên ref main và không phải sự kiện PR |
| Lint/test/build đỏ | Mở đúng step lỗi, tái hiện bằng cùng lệnh tại máy, sửa rồi push commit mới |
| Job database đỏ | Xem migration/SQL test lỗi, thứ tự file, khả năng chạy lại và quyền; không thử chữa bằng SQL trực tiếp trên production |
| CI xanh nhưng website chưa đổi | Kiểm tra Vercel đúng SHA, môi trường Production, domain đang trỏ và trạng thái rollback; mở lại trang sau khi xác nhận deployment |
| Vercel Ready nhưng đặt bàn lỗi | Xem Runtime Logs, URL/key đúng project, schema/RPC/giờ nhận bàn và quyền; build thành công không xác nhận database thật |
| Admin không đăng nhập | Kiểm tra đúng database, tài khoản active, HTTPS và migration tài khoản; không đổi mật khẩu thô trong cột hash |
| Master chỉ thấy một phần dữ liệu | Kiểm tra bộ lọc chi nhánh/ngày, tài khoản có quyền master trong database và session hợp lệ |
| Đặt bàn có nhưng mail failed | Xem đúng biến email chi nhánh, key/domain/hạn mức Resend, giới hạn resend.dev; sửa rồi thử gửi lại trong admin |
| Mail sent nhưng không ở inbox | Xem spam và log giao thư/bounce Resend; sent chưa xác nhận vào inbox |
| Ảnh/menu 404 | Kiểm tra file đã commit, đúng chữ hoa/thường trên Linux, đường dẫn trong data và whitelist Docker |
| Smoke không kết nối được | Kiểm tra server đã chạy, đúng cổng và SMOKE_BASE_URL; smoke không tự khởi động server |
| Smoke Preview báo 401/403 | Có thể do bảo vệ deployment; kiểm tra bằng trình duyệt được cấp quyền |
| Thay env nhưng ứng dụng vẫn dùng giá trị cũ | Khởi động lại local, Redeploy Vercel hoặc cập nhật/tạo lại container tương ứng |
| Image mới có nhưng VPS vẫn cũ | Sửa APP_IMAGE đúng SHA rồi pull/up; GHCR publish không tự thay container |

<a id="sao-luu"></a>

## 15. Tệp cần giữ và sao lưu

| Loại | Cách duy trì |
| --- | --- |
| Source, migration, test, docs, lockfile | Lưu trong GitHub; mỗi thay đổi có commit rõ ràng |
| Secret, quyền tài khoản, mã khôi phục | Lưu an toàn riêng, có thể khôi phục khi đổi máy |
| Dữ liệu đặt bàn/admin/giờ nhận bàn | Quản lý backup và phục hồi tại Supabase; Git không chứa dữ liệu này |
| PDF menu gốc | Giữ bản nguồn riêng; PDF đang bị ignore nên clone repo không lấy lại được |
| Ảnh menu WebP dùng trên web | Lưu trong Git; thay menu phải kiểm tra ảnh và data tương ứng |
| `.env.local` / `.env.production` | Giữ cấu hình theo đúng môi trường; không đưa vào Git |
| `node_modules` / `.next` | Có thể tạo lại bằng npm ci/build |
| `tmp` / `outputs` | Công việc tạm, log/ảnh thử; ứng dụng và CI không phụ thuộc các nội dung hiện có trong đó |

Với menu Tân Bình, file nguồn local là `public/Tân Bình Menu.pdf`; website dùng 16 ảnh WebP trong `public/menu/tan-binh/`, khai báo trong `data/menu.ts`. Quận 7/Bình Tân dùng bộ 17 trang tại `public/menu/`. Khi có PDF mới, xuất ảnh tối ưu, cập nhật thứ tự/tên/nhóm trang và các kiểm tra bị ảnh hưởng; không chỉ thay PDF nguồn rồi chờ website tự đổi.

Nếu có script trong `tmp` muốn dùng lâu dài, chuyển phần cần thiết sang `scripts/` hoặc `tests/`, bỏ dữ liệu riêng, kiểm tra và commit như code thường. Không cần giữ toàn bộ `tmp` để tự duy trì dự án; xác nhận không còn file nguồn cần giữ và không có tiến trình đang dùng trước khi dọn.

<a id="checklist"></a>

## 16. Checklist và mẫu ghi nhận phát hành

### Trước khi merge hoặc push main

- [ ] Biết rõ phạm vi và kết quả mong muốn.
- [ ] Đúng nhánh; diff không lẫn công việc khác hoặc secret.
- [ ] Đủ file source, asset, lockfile, migration và tài liệu cần thiết.
- [ ] Đã commit từng file và kiểm tra phiên bản đầy đủ của tính năng.
- [ ] Lint, test và build đạt; smoke/kiểm tra trình duyệt phù hợp đã đạt.
- [ ] PR và Preview đã kiểm tra trên SHA mới nhất nếu dùng luồng PR.
- [ ] Database production sẵn sàng nếu có migration; đã kiểm tra sao lưu cần thiết.
- [ ] Production env đã được cấu hình nếu có biến mới.
- [ ] Biết deployment/SHA trước đó để rollback.

### Sau khi phát hành

- [ ] Actions đúng SHA đạt các job cần thiết.
- [ ] Vercel production đúng SHA đã Ready và đang phục vụ domain thật.
- [ ] Smoke website thật đạt.
- [ ] Chức năng mới hoạt động trên các nhánh/ngôn ngữ/thiết bị có liên quan.
- [ ] Đã kiểm tra admin/dữ liệu/email nếu thay đổi có ảnh hưởng.
- [ ] Đã chuyển yêu cầu TEST sang Từ chối và ghi nhận kết quả phát hành.
- [ ] Nếu dùng VPS, image SHA đúng đã được pull/up và kiểm tra domain VPS.

### Mẫu ghi nhận để sao chép

```text
Ngày giờ phát hành:
Người thực hiện:
Tên tính năng và kết quả mong muốn:
PR hoặc danh sách commit:
SHA main sau phát hành:
Link GitHub Actions run:
Link Vercel deployment / image SHA nếu dùng VPS:
Domain đã kiểm tra:
Migration mới và project đã áp dụng:
Tên biến môi trường thay đổi (không ghi giá trị secret):
Kết quả kiểm tra trước và sau deploy:
Deployment/SHA tốt trước đó:
Vấn đề còn lại và người xử lý:
```

### Tài liệu trong repo cần xem cùng

- [Cấu hình Docker và GHCR](deployment.md).
- [Supabase, tài khoản admin và phân quyền](supabase.md).
- [Email đặt bàn và kiểm tra Resend](booking-email.md).
- [Giờ nhận đặt bàn theo chi nhánh](booking-hours.md).
- [Workflow thực tế](../.github/workflows/ci-cd.yml) và [các script npm](../package.json).

Tài liệu mô tả cấu hình tại thời điểm cập nhật, không tự thay đổi quyền GitHub, bật quy tắc bảo vệ nhánh, cấu hình hosting hoặc chạy migration/deploy.
