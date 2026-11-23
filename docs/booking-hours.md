# Giờ nhận đặt bàn

Chạy [migration giờ nhận đặt bàn](../supabase/migrations/20261123040000_branch_booking_hours.sql) trong Supabase SQL Editor sau các migration hiện có, trước khi chạy bản ứng dụng mới. Migration tạo bảy cấu hình cho mỗi chi nhánh; chạy lại không ghi đè giờ admin đã chỉnh.

Mặc định cả ba chi nhánh nhận khách đặt bàn đến 18:00 vào thứ Sáu, thứ Bảy và Chủ nhật; từ thứ Hai đến thứ Năm đến 20:30. Mốc cuối được tính bao gồm đúng giờ đó: 18:00 được nhận, 18:30 bị từ chối khi giờ chốt là 18:00. Tân Bình được bổ sung bằng [migration riêng](../supabase/migrations/20261123052544_add_tan_binh_branch.sql).

Đây là **giờ khách đến trong ngày đặt bàn**, theo giờ Việt Nam, không phải giờ khách gửi biểu mẫu. Ví dụ khách có thể gửi yêu cầu sau 18:00 hôm nay để đặt bàn lúc 17:00 ngày mai.

Trong `/admin`, chọn **Giờ nhận đặt bàn** trên header. Nhập giờ cuối cho từng ngày trong tuần rồi bấm **Lưu giờ nhận đặt bàn**. Khung giờ cách nhau 30 phút, từ 10:00 đến 20:30 theo giờ hoạt động hiện tại. Admin chi nhánh chỉnh cửa hàng được gán; master admin chỉnh được tất cả cửa hàng bằng biểu mẫu riêng cho từng chi nhánh.

Trang khách và biểu mẫu admin chỉ hiển thị các giờ đến trước hoặc đúng giờ chốt. Server đọc lại cấu hình khi nhận yêu cầu mới, nên biểu mẫu mở từ trước vẫn không gửi được giờ đã bị admin khóa. Đổi chi nhánh hoặc ngày sẽ xóa lựa chọn giờ cũ. Yêu cầu đã lưu không bị thay đổi khi admin chỉnh giờ chốt; gửi lại cùng mã yêu cầu vẫn trả về bản ghi đã lưu.

Cấu hình lưu trong `public.branch_booking_hours`, bật RLS và chỉ cho server đọc/ghi. Khách chỉ nhận dữ liệu giờ mở để chọn bàn. Nếu không đọc được cấu hình hoặc thiếu giờ của ngày đã chọn, server không tạo yêu cầu mới. Không cần thêm biến môi trường.

Kiểm tra bằng `npm test`, `npm run lint -- --max-warnings=0` và `npm run build`. Bộ kiểm tra PostgreSQL của CI xác nhận giá trị mặc định, quyền truy cập và ràng buộc giờ hợp lệ.
