# Thông báo đặt bàn cho chi nhánh

## Test khi chưa có domain

Có thể dùng địa chỉ gửi `onboarding@resend.dev` và nhận thư tại **đúng email đăng ký tài khoản Resend**, theo [giới hạn gửi thử của Resend](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain). Chưa cần mua hoặc xác minh domain cho bước này.

Trong `.env.local`, giữ API key của bạn và cấu hình:

```dotenv
RESEND_API_KEY=<api-key-cua-ban>
BOOKING_EMAIL_FROM=onboarding@resend.dev
BOOKING_EMAIL_QUAN_7=email-dang-ky-resend@example.com
BOOKING_EMAIL_BINH_TAN=email-dang-ky-resend@example.com
BOOKING_EMAIL_TAN_BINH=email-dang-ky-resend@example.com
```

Thay email nhận của cả ba chi nhánh bằng email đăng ký Resend. Khởi động lại app, tạo yêu cầu thử tại từng chi nhánh rồi kiểm tra hộp thư này. Tiêu đề và nội dung vẫn ghi rõ Quận 7, Bình Tân hoặc Tân Bình để phân biệt. Có thể dùng **Thử gửi email** cho yêu cầu đang báo lỗi. Cấu hình chỉ cho biết nơi gửi thử; ứng dụng không tự gửi email khi khởi động.

Khi cần gửi đến các email chi nhánh khác email đăng ký, xác minh domain rồi thay `BOOKING_EMAIL_FROM` và các email nhận theo phần dưới. Với hosting hoặc Docker, cập nhật các biến ở môi trường runtime tương ứng; `.env.local` chỉ cấu hình cho máy đang chạy dự án.

## Cấu hình

1. Chạy [migration nguồn đặt bàn và email](../supabase/migrations/20261123010000_booking_sources_email.sql) trong Supabase SQL Editor sau các migration cũ.
2. Tạo API key gửi email trong Resend và xác minh domain gửi theo [hướng dẫn Resend](https://resend.com/docs/dashboard/domains/introduction).
3. Điền các biến sau trong `.env.local` hoặc môi trường runtime trên hosting. Với Docker Compose, điền trong `.env.production` rồi tạo lại container.

   | Biến | Nội dung |
   | --- | --- |
   | `RESEND_API_KEY` | API key của Resend, chỉ dùng ở server |
   | `BOOKING_EMAIL_FROM` | Địa chỉ gửi thuộc domain đã xác minh; có thể dùng dạng `Tên nhà hàng <email@domain>` |
   | `BOOKING_EMAIL_QUAN_7` | Một địa chỉ email nhận đặt bàn của Quận 7 |
   | `BOOKING_EMAIL_BINH_TAN` | Một địa chỉ email nhận đặt bàn của Bình Tân |
   | `BOOKING_EMAIL_TAN_BINH` | Một địa chỉ email nhận đặt bàn của Tân Bình |

4. Khởi động lại app. Không dùng tiền tố `NEXT_PUBLIC_` hoặc commit key thật vào Git.

Email đích luôn lấy từ chi nhánh của bản ghi đã lưu. Thiếu cấu hình của một chi nhánh sẽ báo gửi lỗi; ứng dụng không chuyển sang email của chi nhánh khác. Địa chỉ gửi và nhận không được nhận từ biểu mẫu khách hàng.

## Sử dụng và xử lý lỗi

Admin mở **Tạo đặt bàn từ nguồn khác** trong `/admin`, chọn Facebook, Zalo, điện thoại hoặc nguồn khác, rồi nhập thông tin khách. Admin chi nhánh tạo cho chi nhánh trong phiên đăng nhập; master admin chọn chi nhánh trong biểu mẫu. Yêu cầu mới luôn **Chờ xác nhận**. Đặt bàn trên website luôn có nguồn Website. Đây là nhập thủ công, không tự đọc tin nhắn Facebook/Zalo.

Cả hai luồng đều lưu yêu cầu trước, sau đó gửi email chứa chi nhánh, nguồn, tên khách, số điện thoại, ngày giờ, số khách, ghi chú và mã yêu cầu. `sent` nghĩa là dịch vụ gửi mail đã chấp nhận, không xác nhận thư đã vào inbox; theo dõi bounce hoặc lỗi giao thư trong Resend.

Nếu thiếu cấu hình, dịch vụ lỗi hoặc hết thời gian chờ, đặt bàn vẫn được lưu. Trạng thái email trong `/admin` là **Chưa gửi** hoặc **Gửi thất bại**. Sau khi xử lý nguyên nhân, nhấn **Thử gửi email**. Admin của chi nhánh đó hoặc master admin có quyền thử gửi. Email vẫn gửi theo chi nhánh của bản ghi đã lưu. Gửi lại biểu mẫu cùng mã yêu cầu không tạo đặt bàn mới và chỉ thử email nếu chưa ghi nhận gửi thành công. Không có lịch tự động thử lại; admin xử lý các thông báo chưa gửi trong danh sách.

Mỗi email dùng mã đặt bàn làm [idempotency key của Resend](https://resend.com/docs/dashboard/emails/idempotency-keys) để tránh gửi trùng khi có yêu cầu đồng thời hoặc kết quả gửi bị gián đoạn. Resend giữ key trong 24 giờ. Nếu dịch vụ đã chấp nhận email nhưng app không lưu được trạng thái, thử lại sau thời hạn này có thể gửi trùng. Giữ nguyên cấu hình gửi/nhận khi thử lại trong 24 giờ để payload khớp key cũ.

Các đặt bàn cũ được gán nguồn Website và trạng thái email Chưa gửi khi chạy migration. Migration không tự gửi mail cho lịch sử đặt bàn.

## Kiểm tra

`npm test` mô phỏng Supabase và Resend, không gửi email thật. Các kiểm tra bao gồm chọn đúng chi nhánh, chống giả mạo chi nhánh/nguồn, gửi lại, cấu hình thiếu và lỗi dịch vụ. Để xác nhận môi trường triển khai, tạo một yêu cầu thử cho từng chi nhánh rồi kiểm tra hộp thư tương ứng và trạng thái trong `/admin`.

API sử dụng: [Resend Send Email](https://resend.com/docs/api-reference/emails/send-email).
