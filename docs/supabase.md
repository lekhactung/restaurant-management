# Cấu hình Supabase khi có project

Ứng dụng dùng Supabase Postgres cho tài khoản admin, yêu cầu đặt bàn và phiên đăng nhập. CI và build giao diện không cần kết nối project thật.

## Các bước cấu hình

1. Tạo project Supabase và lưu mật khẩu database của project.
2. Mở **SQL Editor**, chạy [migration khởi tạo](../supabase/migrations/20261122000000_create_restaurant.sql), sau đó [migration tài khoản admin](../supabase/migrations/20261123000000_database_admins.sql). Nếu đã chạy file đầu thì chỉ cần chạy file mới.
3. Lấy **Project URL** và **secret API key** (`sb_secret_...`) trong phần Connect/API Keys của project. App dùng Data API, nên không cần đưa mật khẩu PostgreSQL hoặc connection string vào ứng dụng.
4. Thêm các biến sau vào `.env.local` hiện có khi chạy local, hoặc vào biến môi trường runtime của hosting:

   ```dotenv
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_<key-cua-project>
   ```

   Có thể dùng [`.env.example`](../.env.example) làm mẫu nếu chưa có tệp cấu hình. Không khai báo username hoặc mật khẩu admin trong env.

5. Chạy `npm run admin:create` trong terminal tại thư mục dự án. Nhập username do bạn chọn, chọn chi nhánh và nhập hai lần mật khẩu 24–128 ký tự. Mật khẩu không hiển thị, không lưu vào source/env và chỉ hash scrypt được gửi lên database. Lệnh không ghi đè username đã tồn tại. Chạy lại để tạo thêm admin cho chi nhánh khác.
6. Khởi động lại app, mở `/admin` và đăng nhập bằng tài khoản vừa tạo.

Không đặt secret key trong biến có tiền tố `NEXT_PUBLIC_`, source code hoặc GitHub. App chỉ gửi secret key trong header `apikey` từ server, theo [hướng dẫn API key của Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).

## Schema và quyền truy cập

- `public.bookings`: thông tin đặt bàn, chi nhánh, trạng thái và thời điểm tạo. UUID chống tạo trùng khi gửi lại cùng yêu cầu.
- `public.admins`: username riêng, hash mật khẩu scrypt, chi nhánh, trạng thái hoạt động và phiên bản xác thực; không có tài khoản mẫu.
- `public.admin_sessions`: hash của token ngẫu nhiên, thời hạn, ID admin và phiên bản xác thực; không lưu token cookie hoặc mật khẩu thô.
- `public.booking_dashboard`: RPC trả thống kê và danh sách của một chi nhánh, có lọc trạng thái. Trả một đối tượng JSON để không bị giới hạn mặc định số hàng của Data API cắt mất dữ liệu.

Các bảng bật RLS; `anon` và `authenticated` không có quyền đọc/ghi. Chỉ server với secret key truy cập dữ liệu. Server xác thực tài khoản trong `admins` và áp điều kiện chi nhánh từ DB khi đọc hoặc cập nhật đặt bàn. Không sử dụng Supabase Auth hoặc tài khoản cố định trong code.

Khóa tài khoản bằng cách đặt `admins.is_active` thành `false`. Thay đổi username, password_hash, chi nhánh hoặc trạng thái hoạt động sẽ đổi `auth_version`, khiến mọi phiên cũ mất hiệu lực ngay khi được kiểm tra lại. Phiên được tạo trước migration admin không còn đăng nhập được. Không tự nhập mật khẩu thô vào cột `password_hash`.

Migration có thể chạy lại mà không xóa dữ liệu. Các file trong `supabase/tests/` chỉ dành cho database thử của CI; không chạy chúng trên project thật.

Khi chưa cấu hình hoặc Supabase không kết nối được, yêu cầu ghi trả thông báo thất bại, không báo đặt bàn thành công. Không tự động chuyển về SQLite. File SQLite cũ được giữ nguyên trên máy và không tự động import vào Supabase.

## CI và production

CI dùng mock HTTP và PostgreSQL tạm, không kết nối project thật hoặc yêu cầu Supabase secret trong GitHub Actions. Schema production được thiết lập thủ công ở bước 2; pipeline không tự chạy migration lên database thật.

Build Docker image không nhận Supabase key. Khi triển khai, cấu hình URL/key vào runtime. Với Compose, thêm hai biến Supabase ở trên vào `.env.production`, rồi chạy các lệnh trong [hướng dẫn triển khai](deployment.md). Không đưa mật khẩu đăng nhập admin vào Compose hoặc GitHub Secrets.
