

## Chạy tại máy

1. Cài Node.js 24 và chạy `npm ci`.
2. Cấu hình mật khẩu riêng cho từng tài khoản trong `.env.local` theo bảng bên dưới. Bản production yêu cầu mật khẩu ít nhất 24 ký tự. Có thể tạo mật khẩu ngẫu nhiên bằng lệnh `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"`.
3. Tạo project Supabase, chạy schema và thêm `SUPABASE_URL`, `SUPABASE_SECRET_KEY` vào `.env.local` theo [hướng dẫn Supabase](docs/supabase.md). Có thể cấu hình sau; build và giao diện không yêu cầu kết nối database.
4. Chạy `npm run dev` và mở [trang chủ](http://localhost:3000).

| Đường dẫn | Chức năng |
| --- | --- |
| `/` | Giới thiệu nhà hàng và menu nổi bật |
| `/menu` | Xem, lọc và phóng to 17 trang thực đơn Bình Tân |
| `/booking` | Chọn chi nhánh và gửi yêu cầu đặt bàn |
| `/admin` | Truy cập trực tiếp để đăng nhập và xử lý yêu cầu của chi nhánh |

| Chi nhánh | Tên đăng nhập | Biến mật khẩu |
| --- | --- | --- |
| Quận 7 | `quan7` | `ADMIN_QUAN7_PASSWORD` |
| Bình Tân | `binhtan` | `ADMIN_BINHTAN_PASSWORD` |

Có thể đặt mật khẩu thử trong `.env.development.local` khi chạy `npm run dev`.

Yêu cầu mới có trạng thái **Chờ xác nhận**. Quản trị viên liên hệ khách theo số điện thoại trong yêu cầu và cập nhật trạng thái sau khi xử lý.

## Lưu trữ

Yêu cầu đặt bàn và phiên đăng nhập được lưu trong Supabase Postgres. Ứng dụng gọi Data API từ server bằng `SUPABASE_SECRET_KEY`; không đưa key này vào mã phía trình duyệt. Schema bật RLS và chỉ cấp quyền truy cập cho server.

File SQLite từ phiên bản cũ vẫn được giữ tại máy; không tự động nhập lên Supabase.

Thực đơn hiển thị 17 ảnh trong `public/menu`. Khi thay thực đơn, cập nhật ảnh và tên trang tương ứng trong `data/menu.ts`. Địa chỉ các chi nhánh và khung giờ đặt bàn nằm trong `data/company.ts`.

## CI/CD

GitHub Actions chạy lint, kiểm tra luồng dữ liệu, schema PostgreSQL và build/smoke test production trên pull request. Sau khi push `main` và kiểm tra thành công, pipeline phát hành Docker image lên GHCR. Xem [cấu hình và triển khai](docs/deployment.md).
