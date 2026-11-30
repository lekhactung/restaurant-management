# Cấu hình Supabase khi có project

Ứng dụng dùng Supabase Postgres cho tài khoản admin, yêu cầu đặt bàn và phiên đăng nhập. CI và build giao diện không cần kết nối project thật.

## Các bước cấu hình

1. Tạo project Supabase và lưu mật khẩu database của project.
2. Mở **SQL Editor**, chạy [migration khởi tạo](../supabase/migrations/20261122000000_create_restaurant.sql), [migration tài khoản admin](../supabase/migrations/20261123000000_database_admins.sql), [migration nguồn đặt bàn và email](../supabase/migrations/20261123010000_booking_sources_email.sql), [migration lọc theo ngày](../supabase/migrations/20261123020000_booking_dashboard_date.sql), [migration master admin](../supabase/migrations/20261123030000_master_admin.sql), rồi [migration giờ nhận đặt bàn](../supabase/migrations/20261123040000_branch_booking_hours.sql) theo thứ tự. Nếu đã chạy các file trước thì chỉ cần chạy file mới.
3. Lấy **Project URL** và **secret API key** (`sb_secret_...`) trong phần Connect/API Keys của project. App dùng Data API, nên không cần đưa mật khẩu PostgreSQL hoặc connection string vào ứng dụng.
4. Thêm các biến sau vào `.env.local` hiện có khi chạy local, hoặc vào biến môi trường runtime của hosting:

   ```dotenv
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_<key-cua-project>
   ```

   Có thể dùng [`.env.example`](../.env.example) làm mẫu nếu chưa có tệp cấu hình. Không khai báo username hoặc mật khẩu admin trong env.

5. Chạy `npm run admin:create` trong terminal tại thư mục dự án. Nhập username do bạn chọn, chọn chi nhánh và nhập hai lần mật khẩu 24–128 ký tự. Mật khẩu không hiển thị, không lưu vào source/env và chỉ hash scrypt được gửi lên database. Lệnh không ghi đè username đã tồn tại. Chạy lại để tạo thêm admin cho chi nhánh khác.
6. Khởi động lại app, mở `/admin` và đăng nhập bằng tài khoản vừa tạo.

Với chi nhánh Tân Bình, chạy thêm [migration bổ sung chi nhánh](../supabase/migrations/20261123052544_add_tan_binh_branch.sql) sau các file trên. Migration mở rộng mã chi nhánh cho đặt bàn, tài khoản admin và giờ nhận bàn, đồng thời tạo bảy cấu hình giờ mặc định cho Tân Bình. Chạy lại không ghi đè giờ đã chỉnh của các chi nhánh.

Sau đó chạy [migration phản hồi khách hàng](../supabase/migrations/20261124150608_customer_feedback.sql) để bật `/feedback` và `/admin/feedback`. Mã ticket lấy từ identity sequence trong database nên không trùng khi nhiều khách cùng gửi; số có thể không liên tiếp khi gửi lại hoặc rollback. Thời gian dùng bữa lưu bằng `timestamptz`, nhập và hiển thị theo giờ Việt Nam. Không cần cấu hình env mới.

Chạy thêm [migration số điện thoại phản hồi](../supabase/migrations/20261128164253_feedback_customer_phone.sql) trước khi triển khai phiên bản có số điện thoại khách tùy chọn. Ticket cũ nhận giá trị rỗng; ticket mới có thể bỏ trống hoặc lưu số gồm 9–15 chữ số với dấu `+` ở đầu nếu cần. Server bỏ khoảng trắng, dấu ngoặc, dấu chấm và gạch nối trước khi lưu. Số điện thoại chỉ hiển thị cho admin có quyền xem ticket.

Chạy tiếp [migration tối ưu dashboard](../supabase/migrations/20261124154509_admin_dashboard_performance.sql) trước khi sử dụng phiên bản đã gộp truy vấn. RPC mới chỉ cho `service_role` gọi và sử dụng `SECURITY INVOKER`; server vẫn xác thực phiên, quyền master và chi nhánh trước khi yêu cầu dữ liệu. Migration chỉ thêm hàm đọc dữ liệu, không sửa dữ liệu đã lưu.

Để tạo master admin, chạy `npm run admin:create-master` trong terminal tương tác sau khi áp dụng migration master. Nhập username riêng và hai lần mật khẩu ẩn. Tài khoản có `is_master = true`; `branch_id` giữ giá trị Quận 7 làm lựa chọn ban đầu của biểu mẫu, không giới hạn quyền truy cập. Master xem tổng tất cả chi nhánh, lọc từng chi nhánh, tạo đặt bàn, cập nhật trạng thái và thử gửi email cho mọi chi nhánh. Không có tài khoản hay mật khẩu master mặc định.

Không đặt secret key trong biến có tiền tố `NEXT_PUBLIC_`, source code hoặc GitHub. App chỉ gửi secret key trong header `apikey` từ server, theo [hướng dẫn API key của Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys).

## Schema và quyền truy cập

- `public.bookings`: thông tin đặt bàn, chi nhánh, nguồn (`website`, `facebook`, `zalo`, `phone`, `other`), trạng thái đặt bàn, trạng thái email (`pending`, `sent`, `failed`) và thời điểm tạo. UUID chống tạo trùng khi gửi lại cùng yêu cầu.
- `public.admins`: username riêng, hash mật khẩu scrypt, chi nhánh, cờ `is_master` mặc định `false`, trạng thái hoạt động và phiên bản xác thực; không có tài khoản mẫu.
- `public.admin_sessions`: hash của token ngẫu nhiên, thời hạn, ID admin và phiên bản xác thực; không lưu token cookie hoặc mật khẩu thô.
- `public.branch_booking_hours`: giờ nhận đặt bàn cuối cùng của từng ngày trong tuần tại mỗi chi nhánh; Chủ nhật là 0, thứ Hai đến thứ Bảy là 1–6. Bật RLS và chỉ server có quyền đọc/ghi.
- `public.feedback_tickets`: UUID chống trùng yêu cầu, mã ticket dạng số tự sinh, chi nhánh, thời gian dùng bữa, số điện thoại khách (`customer_phone`) và tên nhân viên tùy chọn, nội dung và thời điểm tiếp nhận. Trạng thái gồm `new`, `in_progress`, `resolved`. Chỉ server được đọc/tạo và cập nhật cột `status`; không cấp quyền xóa hoặc sửa nội dung, số điện thoại khách. Server kiểm tra phiên đăng nhập và giới hạn chi nhánh khi đọc/cập nhật. Cập nhật dùng trạng thái cũ để tránh ghi đè khi hai admin thao tác đồng thời.
- `public.booking_dashboard`: RPC trả thống kê và danh sách của một chi nhánh, có lọc ngày đặt bàn và trạng thái. Số đếm theo ngày được giữ nguyên khi chuyển trạng thái; danh sách trong ngày sắp xếp theo giờ khách đến. Trả một đối tượng JSON để không bị giới hạn mặc định số hàng của Data API cắt mất dữ liệu.
- `public.admin_booking_dashboard`: tái sử dụng `booking_dashboard` và trả thêm `day_counts` của tuần Thứ Hai–Chủ nhật chứa ngày đang xem, cùng `hours` cho biểu mẫu. Tổng tuần gồm mọi trạng thái và có đủ ngày không có đặt bàn; không tải từng bản ghi để đếm trong ứng dụng. Chi nhánh lọc đặt bàn và chi nhánh tải giờ được truyền riêng để master vẫn có thể tạo đặt bàn ở mọi chi nhánh khi đang lọc danh sách.

Các bảng bật RLS; `anon` và `authenticated` không có quyền đọc/ghi. Chỉ server với secret key truy cập dữ liệu. Server xác thực tài khoản trong `admins` và áp điều kiện chi nhánh từ DB khi đọc hoặc cập nhật đặt bàn. Không sử dụng Supabase Auth hoặc tài khoản cố định trong code.

Khóa tài khoản bằng cách đặt `admins.is_active` thành `false`. Thay đổi username, password_hash, chi nhánh, quyền master hoặc trạng thái hoạt động sẽ đổi `auth_version`, khiến mọi phiên cũ mất hiệu lực ngay khi được kiểm tra lại. Quyền master luôn lấy từ DB, không đọc từ cookie hay biểu mẫu. Phiên được tạo trước migration admin không còn đăng nhập được. Không tự nhập mật khẩu thô vào cột `password_hash`.

Migration có thể chạy lại mà không xóa dữ liệu. Các file trong `supabase/tests/` chỉ dành cho database thử của CI; không chạy chúng trên project thật.

Khi chưa cấu hình hoặc Supabase không kết nối được, yêu cầu ghi trả thông báo thất bại, không báo đặt bàn thành công. Không tự động chuyển về SQLite. File SQLite cũ được giữ nguyên trên máy và không tự động import vào Supabase.

## CI và production

Trước khi deploy phiên bản có chống spam, chạy [migration rate limiting](../supabase/migrations/20261130090000_server_rate_limits.sql) và cấu hình `RATE_LIMIT_SECRET`. RPC chỉ cho backend gọi và dùng chung bộ đếm giữa các instance. Xem [kích hoạt, hạn mức và dọn bộ đếm](rate-limiting.md); thiếu cấu hình sẽ từ chối các thao tác được bảo vệ.

CI dùng mock HTTP và PostgreSQL tạm, không kết nối project thật hoặc yêu cầu Supabase secret trong GitHub Actions. Schema production được thiết lập thủ công ở bước 2; pipeline không tự chạy migration lên database thật.

Build Docker image không nhận Supabase key. Khi triển khai, cấu hình URL/key vào runtime. Với Compose, thêm hai biến Supabase ở trên vào `.env.production`, rồi chạy các lệnh trong [hướng dẫn triển khai](deployment.md). Không đưa mật khẩu đăng nhập admin vào Compose hoặc GitHub Secrets.
