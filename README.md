## Chạy tại máy

1. Cài Node.js 24 và chạy `npm ci`.
2. Tạo project Supabase, chạy các migration trong `supabase/migrations` theo thứ tự và thêm `SUPABASE_URL`, `SUPABASE_SECRET_KEY` vào `.env.local` theo [hướng dẫn Supabase](docs/supabase.md).
3. Chạy `npm run admin:create` để nhập username, chi nhánh và mật khẩu ẩn. Thông tin tài khoản chỉ lưu trong bảng `admins`; mật khẩu được hash bằng scrypt.
4. Chạy `npm run dev` và mở [trang chủ](http://localhost:3000).

| Đường dẫn  | Chức năng                                                      |
| ---------- | -------------------------------------------------------------- |
| `/`        | Giới thiệu nhà hàng và menu nổi bật                            |
| `/menu`    | Xem, lọc và phóng to 17 trang thực đơn Bình Tân                |
| `/booking` | Chọn chi nhánh và gửi yêu cầu đặt bàn                          |
| `/admin`   | Truy cập trực tiếp để đăng nhập và xử lý yêu cầu của chi nhánh |

Mỗi admin được gán một chi nhánh trong database. Ứng dụng không đọc username hoặc mật khẩu admin từ source code hay env.

Yêu cầu mới có trạng thái **Chờ xác nhận**. Quản trị viên liên hệ khách theo số điện thoại trong yêu cầu và cập nhật trạng thái sau khi xử lý.

## Lưu trữ

Yêu cầu đặt bàn và phiên đăng nhập được lưu trong Supabase Postgres. Ứng dụng gọi Data API từ server bằng `SUPABASE_SECRET_KEY`; không đưa key này vào mã phía trình duyệt. Schema bật RLS và chỉ cấp quyền truy cập cho server.

File SQLite từ phiên bản cũ vẫn được giữ tại máy; không tự động nhập lên Supabase.

Thực đơn hiển thị 17 ảnh trong `public/menu`. Khi thay thực đơn, cập nhật ảnh và tên trang tương ứng trong `data/menu.ts`. Địa chỉ các chi nhánh và khung giờ đặt bàn nằm trong `data/company.ts`.

## CI/CD

GitHub Actions chạy lint, kiểm tra luồng dữ liệu, schema PostgreSQL và build/smoke test production trên pull request. Sau khi push `main` và kiểm tra thành công, pipeline phát hành Docker image lên GHCR. Xem [cấu hình và triển khai](docs/deployment.md).
