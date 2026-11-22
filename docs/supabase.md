# Cấu hình Supabase khi có project

Ứng dụng đã dùng Supabase Postgres cho yêu cầu đặt bàn và phiên đăng nhập. Hiện chưa có URL/key thật; không cần cung cấp chúng để chạy CI hoặc build giao diện.

## Các bước cấu hình

1. Tạo project Supabase và lưu mật khẩu database của project.
2. Mở **SQL Editor**, tạo query mới rồi chạy toàn bộ nội dung [migration khởi tạo](../supabase/migrations/20261122000000_create_restaurant.sql).
3. Lấy **Project URL** và **secret API key** (`sb_secret_...`) trong phần Connect/API Keys của project. App dùng Data API, nên không cần đưa mật khẩu PostgreSQL hoặc connection string vào ứng dụng.
4. Thêm các biến sau vào `.env.local` hiện có khi chạy local, hoặc vào biến môi trường runtime của hosting:

   ```dotenv
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_<key-cua-project>
   ADMIN_QUAN7_PASSWORD=<mat-khau-rieng-it-nhat-24-ky-tu>
   ADMIN_BINHTAN_PASSWORD=<mat-khau-rieng-it-nhat-24-ky-tu>
   ```

   Có thể dùng [`.env.example`](../.env.example) làm mẫu nếu chưa có tệp cấu hình. Giữ các mật khẩu cũ khi bổ sung hai biến Supabase.

5. Khởi động lại app. Thử đặt bàn, đăng nhập `/admin` bằng `quan7` hoặc `binhtan`, rồi xác nhận yêu cầu của đúng chi nhánh.

Không đặt secret key trong biến có tiền tố `NEXT_PUBLIC_`, source code hoặc GitHub. App chỉ gửi secret key trong header `apikey` từ server, theo [hướng dẫn API key của Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).

## Schema và quyền truy cập

- `public.bookings`: thông tin đặt bàn, chi nhánh, trạng thái và thời điểm tạo. UUID chống tạo trùng khi gửi lại cùng yêu cầu.
- `public.admin_sessions`: hash của token phiên và thời hạn; không lưu token cookie hoặc mật khẩu thô.
- `public.booking_dashboard`: RPC trả thống kê và danh sách của một chi nhánh, có lọc trạng thái. Trả một đối tượng JSON để không bị giới hạn mặc định số hàng của Data API cắt mất dữ liệu.

Hai bảng bật RLS; `anon` và `authenticated` không có quyền đọc/ghi. Chỉ server với secret key truy cập dữ liệu. Server vẫn xác thực phiên quản trị và áp điều kiện chi nhánh khi đọc hoặc cập nhật đặt bàn. Đăng nhập hiện tại sử dụng hai tài khoản chi nhánh của ứng dụng, chưa sử dụng Supabase Auth.

Migration có thể chạy lại mà không xóa dữ liệu. Các file trong `supabase/tests/` chỉ dành cho database thử của CI; không chạy chúng trên project thật.

Khi chưa cấu hình hoặc Supabase không kết nối được, yêu cầu ghi trả thông báo thất bại, không báo đặt bàn thành công. Không tự động chuyển về SQLite. File SQLite cũ được giữ nguyên trên máy và không tự động import vào Supabase.

## CI và production

CI dùng mock HTTP và PostgreSQL tạm, không kết nối project thật hoặc yêu cầu Supabase secret trong GitHub Actions. Schema production được thiết lập thủ công ở bước 2; pipeline không tự chạy migration lên database thật.

Build Docker image không nhận Supabase key. Khi triển khai, cấu hình URL/key vào runtime. Với Compose, thêm bốn biến ở trên vào `.env.production`, rồi chạy các lệnh trong [hướng dẫn triển khai](deployment.md).
