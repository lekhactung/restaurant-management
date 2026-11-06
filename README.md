# Liu Shan Men · Quận 7 và Bình Tân

Website Next.js giới thiệu nhà hàng, hiển thị thực đơn và nhận yêu cầu đặt bàn.

## Chạy tại máy

1. Cài Node.js 24 và chạy `npm ci`.
2. Cấu hình mật khẩu riêng cho từng tài khoản trong `.env.local` theo bảng bên dưới. Mỗi mật khẩu cần ít nhất 24 ký tự. Có thể tạo mật khẩu ngẫu nhiên bằng lệnh `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"`.
3. Chạy `npm run dev` và mở [trang chủ](http://localhost:3000).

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

Yêu cầu mới có trạng thái **Chờ xác nhận**. Quản trị viên liên hệ khách theo số điện thoại trong yêu cầu và cập nhật trạng thái sau khi xử lý.

## Lưu trữ

SQLite lưu dữ liệu trong `.restaurant-data/bookings.sqlite` theo mặc định. Có thể đặt `BOOKING_DB_PATH` thành đường dẫn tệp trên ổ đĩa lưu trữ bền vững. Khi chạy bản production, dùng một máy chủ Node.js 24 có HTTPS và ổ đĩa ghi được.

Yêu cầu từ phiên bản trước tự động được gán cho Bình Tân khi cơ sở dữ liệu được mở.

Thực đơn hiển thị 17 ảnh trong `public/menu`. Khi thay thực đơn, cập nhật ảnh và tên trang tương ứng trong `data/menu.ts`. Địa chỉ các chi nhánh và khung giờ đặt bàn nằm trong `data/company.ts`.
