# CI/CD

Workflow: [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml).

Pull request vào `main`: cài dependency từ lockfile, kiểm tra ESLint không có warning, chạy test dữ liệu và phiên đăng nhập, kiểm tra schema/quyền truy cập trên PostgreSQL tạm, build production bằng Node.js 24 và chạy smoke test các trang cùng ảnh được tối ưu. Không cần Supabase project hoặc secret thật để chạy CI.

Push vào `main`: sau khi kiểm tra thành công, build Docker image, chạy smoke test chính image đó và phát hành lên GitHub Container Registry:

- `ghcr.io/lekhactung/restaurant-management:sha-<commit-sha>`: phiên bản theo commit.
- `ghcr.io/lekhactung/restaurant-management:latest`: bản mới nhất đã kiểm tra.

Có thể chạy lại bằng **Actions → CI / CD → Run workflow**, chọn `main`. Phát hành dùng `GITHUB_TOKEN` do GitHub cấp cho workflow, không cần tạo token ghi package riêng. Repo/organization phải cho phép GitHub Actions tạo package.

Hiện workflow tự động kiểm tra và phát hành image. Bước tự động cập nhật một máy chủ production cần cấu hình theo nơi hosting thực tế; chưa có máy chủ hoặc thông tin kết nối được khai báo trong repo.

## Kiểm tra tại máy

```sh
npm ci
npm run lint -- --max-warnings=0
npm test
npm run build
```

Kiểm tra container với Docker Desktop đang chạy ở chế độ Linux containers:

```sh
docker build -t restaurant-management:local .
docker run --detach --name restaurant-smoke --publish 127.0.0.1:3000:3000 restaurant-management:local
npm run test:smoke
docker rm --force restaurant-smoke
```

Smoke test chỉ đọc trang; không tạo yêu cầu đặt bàn hoặc sửa dữ liệu. Đặt `SMOKE_BASE_URL` nếu dùng cổng khác.

## Chạy trên máy chủ Docker

Cần máy chủ Linux có Docker Engine và Compose. Dữ liệu được lưu tại Supabase theo [hướng dẫn cấu hình](supabase.md); container không cần volume database.

1. Đưa `compose.yml` vào thư mục triển khai, ví dụ `/opt/restaurant-management`.
2. Tạo `.env.production` trong cùng thư mục. Điền URL/key Supabase; tài khoản admin được tạo riêng trong DB theo hướng dẫn Supabase:

   ```dotenv
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_<key-cua-project>
   RESEND_API_KEY=<api-key-resend>
   BOOKING_EMAIL_FROM=<dia-chi-gui-tren-domain-da-xac-minh>
   BOOKING_EMAIL_QUAN_7=<email-nhan-cua-quan-7>
   BOOKING_EMAIL_BINH_TAN=<email-nhan-cua-binh-tan>
   BOOKING_EMAIL_TAN_BINH=<email-nhan-cua-tan-binh>
   APP_IMAGE=ghcr.io/lekhactung/restaurant-management:sha-<commit-sha>
   APP_PORT=3000
   ```

3. Giới hạn quyền đọc tệp cấu hình bằng `chmod 600 .env.production`.
4. Nếu package private, đăng nhập `docker login ghcr.io` trên máy chủ bằng tài khoản có quyền đọc package và token `read:packages`; nhập token qua stdin hoặc lời nhắc, không ghi token vào repo.
5. Chạy:

   ```sh
   docker compose --env-file .env.production pull
   docker compose --env-file .env.production up -d --wait --wait-timeout 90
   docker compose --env-file .env.production ps
   ```

Ứng dụng chỉ lắng nghe trên `127.0.0.1:3000` của máy chủ. Đặt reverse proxy có HTTPS phía trước và chuyển tiếp `Host`, `X-Forwarded-Host`, `X-Forwarded-Proto`. HTTPS cần thiết cho cookie đăng nhập admin trong production.

Chạy các migration mới theo thứ tự, bao gồm [migration giờ nhận đặt bàn](../supabase/migrations/20261123040000_branch_booking_hours.sql), trước khi dùng image mới. Xem [cấu hình và kiểm tra gửi email](booking-email.md); các biến email chỉ được đọc ở runtime, không truyền vào Docker build.

## Dữ liệu và cập nhật

Dữ liệu đặt bàn và phiên đăng nhập nằm trong Supabase. Thay image hoặc tạo lại container không thay đổi database. Quản lý sao lưu trong project Supabase.

Để cập nhật, thay `APP_IMAGE` bằng tag `sha-...` của commit đã kiểm tra rồi chạy lại `pull` và `up`. Để quay lại bản trước, đặt lại tag commit cũ và chạy hai lệnh đó. Sao lưu dữ liệu trước khi cập nhật có thay đổi schema; rollback image không hoàn tác schema hoặc dữ liệu.

`.gitignore` loại tài liệu nguồn PDF/RAG và key thật. `.env.example` chỉ chứa tên biến và giá trị trống. `.dockerignore` chỉ cho mã ứng dụng và ảnh giao diện vào build context; tệp cấu hình môi trường, dữ liệu cũ, tài liệu RAG, thư mục tạm và đầu ra xử lý không được đưa vào image.

Tham khảo: [GitHub Packages trong Actions](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images), [kiểm tra image trước khi push](https://docs.docker.com/build/ci/github-actions/test-before-push/), [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).
