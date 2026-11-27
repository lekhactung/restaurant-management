## Chạy tại máy

1. Cài Node.js 24 và chạy `npm ci`.
2. Tạo project Supabase, chạy các migration trong `supabase/migrations` theo thứ tự và thêm `SUPABASE_URL`, `SUPABASE_SECRET_KEY` vào `.env.local` theo [hướng dẫn Supabase](docs/supabase.md).
3. Chạy `npm run admin:create` để nhập username, chi nhánh và mật khẩu ẩn. Thông tin tài khoản chỉ lưu trong bảng `admins`; mật khẩu được hash bằng scrypt.
4. Chạy `npm run dev` và mở [trang chủ](http://localhost:3000).

| Đường dẫn  | Chức năng                                                      |
| ---------- | -------------------------------------------------------------- |
| `/`        | Giới thiệu nhà hàng và menu nổi bật                            |
| `/menu`    | Chọn menu theo chi nhánh; menu Tân Bình có món và giá riêng    |
| `/booking` | Chọn chi nhánh và gửi yêu cầu đặt bàn                          |
| `/feedback` | Gửi phản ánh, đánh giá hoặc góp ý sau bữa ăn                  |
| `/admin`   | Truy cập trực tiếp để đăng nhập và xử lý yêu cầu của chi nhánh |
| `/admin/feedback` | Xem mã ticket, lọc và cập nhật trạng thái phản hồi       |
| `/admin/settings` | Chỉnh giờ nhận đặt bàn cuối cùng theo từng ngày của chi nhánh |

Bộ chọn **Tiếng Việt / English / 繁體中文** trên header trang khách và admin đổi ngôn ngữ hiển thị, mặc định tiếng Việt. Lựa chọn lưu trong cookie `lsm-language` trong một năm, dùng chung giữa các trang; chuyển ngôn ngữ giữ dữ liệu biểu mẫu đang nhập. Bản dịch giao diện, thông báo và tên trang menu nằm trong `lib/i18n.ts`; ngày và giá tiền định dạng theo ngôn ngữ, đơn vị tiền vẫn là VND. Tên chi nhánh, địa chỉ, dữ liệu khách nhập và email vận hành giữ nguyên. Menu dạng ảnh giữ chữ trong ảnh gốc; phần điều hướng và tên trang menu được dịch.

Nút **Hỏi đáp** ở góc dưới các trang khách mở khung hỗ trợ với lối tắt đến menu, đặt bàn và chi nhánh. Giao diện nằm trong `components/chat/CustomerChat.tsx`, dùng chung qua `app/(public)/layout.tsx`. Ô nhập và nút gửi tạm khóa, hiển thị thông báo chat sắp ra mắt; chưa gửi hoặc lưu câu hỏi. Khi triển khai chatbot RAG, kết nối API phía server tại component này rồi bật luồng gửi và nhận câu trả lời.

Admin chi nhánh chỉ đọc/ghi đặt bàn của chi nhánh được gán trong database. Master admin đọc/ghi đặt bàn của tất cả chi nhánh, xem chung hoặc lọc từng chi nhánh, tạo yêu cầu và cập nhật trạng thái. Chạy `npm run admin:create-master` để tạo tài khoản master với username riêng và mật khẩu nhập ẩn. Ứng dụng không đọc username hoặc mật khẩu admin từ source code hay env.

Yêu cầu mới có trạng thái **Chờ xác nhận**. Quản trị viên liên hệ khách theo số điện thoại trong yêu cầu và cập nhật trạng thái sau khi xử lý.

Khách mở **Góp ý** trên thanh điều hướng để gửi phản hồi, gồm chi nhánh, thời gian dùng bữa (giờ Việt Nam), tên nhân viên phụ trách (không bắt buộc) và nội dung tối đa 5.000 ký tự. Không yêu cầu tên hoặc số điện thoại khách. Mỗi phản hồi được lưu với mã ticket tự sinh như `FB-000001` và trạng thái **Mới tiếp nhận**. Admin vào **Phản hồi khách hàng** để xem, lọc trạng thái và chuyển sang **Đang xử lý** hoặc **Đã xử lý**, hoặc mở lại ticket khi cần. Admin chi nhánh chỉ xem/sửa ticket của chi nhánh mình; master admin quản lý tất cả chi nhánh. Danh sách hiển thị 25 ticket mỗi trang, mới nhất trước. Chạy [migration phản hồi](supabase/migrations/20261124150608_customer_feedback.sql) trước khi sử dụng; không cần biến môi trường mới.

Mặc định thứ Sáu, thứ Bảy và Chủ nhật nhận đặt bàn đến **18:00**, bao gồm đúng 18:00; thứ Hai đến thứ Năm đến 20:30. Admin mở **Giờ nhận đặt bàn** trên header để chỉnh giờ cuối theo từng ngày. Giờ được hiểu là giờ khách đến, theo múi giờ Việt Nam. Áp dụng cho cả website và admin nhập; yêu cầu đã lưu được giữ nguyên. Xem [cấu hình giờ nhận đặt bàn](docs/booking-hours.md).

Trang `/admin` mặc định hiển thị đặt bàn hôm nay theo giờ Việt Nam. Bấm vào ô ngày trong lịch ngang để tải đặt bàn của ngày đó; dùng **Tuần trước**, **Hôm nay** và **Tuần sau** để chuyển tuần. Mỗi ô hiển thị tổng số yêu cầu của ngày tại chi nhánh đang xem, gồm mọi trạng thái; ngày trống hiện `0`, ngày có đặt bàn được làm nổi bật. Bộ lọc trạng thái áp dụng cho danh sách của ngày đang chọn; danh sách trong ngày sắp xếp theo giờ khách đến.

Trong `/admin`, mở **Tạo đặt bàn từ nguồn khác** để nhập yêu cầu từ Facebook, Zalo, điện thoại hoặc nguồn khác. Admin chi nhánh tạo cho chi nhánh được gán; master admin chọn chi nhánh cần tạo. Nguồn được hiển thị trong danh sách và email thông báo.

Mỗi yêu cầu mới từ website hoặc admin đều gửi email đến đúng chi nhánh qua Resend. Chạy migration mới và cấu hình email theo [hướng dẫn thông báo đặt bàn](docs/booking-email.md). Nếu gửi lỗi, yêu cầu vẫn được lưu; admin thấy trạng thái email và có thể **Thử gửi email**.

Chi nhánh **Tân Bình** sử dụng thông tin liên hệ mẫu trong `data/company.ts`. Menu hiển thị đủ 16 trang từ tài liệu `public/Tân Bình Menu.pdf`, đã chuyển thành ảnh WebP 1600×2400 trong `public/menu/tan-binh/`; thứ tự và tên trang nằm trong `tanBinhMenuPages` của `data/menu.ts`. Có phân nhóm ưu đãi, các vị lẩu, món gọi thêm; hỗ trợ phân trang và phóng to. Xem tại `/menu?branch=tan-binh`; nút đặt bàn chọn sẵn Tân Bình. Menu ảnh 17 trang tiếp tục dùng cho Quận 7 và Bình Tân. Khi cập nhật PDF, xuất lại ảnh và kiểm tra tên/thứ tự trang; PDF nguồn được giữ tại máy, không đưa vào Git hoặc Docker image.

Trên mobile, vuốt ngang để xem từng trang menu của mọi chi nhánh. Chỉ báo số trang và nút mũi tên nằm ngay trên ảnh; chạm ảnh để phóng to. Bộ lọc món vẫn hoạt động và trang đang đọc được giữ khi đổi kích thước màn hình. Desktop tiếp tục hiển thị hai trang cùng lúc với nút Trước/Tiếp.

Chạy [migration thêm Tân Bình](supabase/migrations/20261123052544_add_tan_binh_branch.sql) để cho phép lưu đặt bàn, tài khoản admin và bảy ngày nhận bàn của chi nhánh mới. Master admin hiện có tự quản lý được cả ba chi nhánh. Có thể tạo admin riêng bằng `npm run admin:create`, chọn Tân Bình. Email nhận được cấu hình riêng qua `BOOKING_EMAIL_TAN_BINH`; khi test không có domain, dùng cùng email đăng ký Resend như các chi nhánh còn lại.

## Lưu trữ

Yêu cầu đặt bàn và phiên đăng nhập được lưu trong Supabase Postgres. Ứng dụng gọi Data API từ server bằng `SUPABASE_SECRET_KEY`; không đưa key này vào mã phía trình duyệt. Schema bật RLS và chỉ cấp quyền truy cập cho server.

File SQLite từ phiên bản cũ vẫn được giữ tại máy; không tự động nhập lên Supabase.

Thực đơn hiển thị 17 ảnh trong `public/menu`. Khi thay thực đơn, cập nhật ảnh và tên trang tương ứng trong `data/menu.ts`. Địa chỉ các chi nhánh và khung giờ đặt bàn nằm trong `data/company.ts`.

## CI/CD

Trang admin dùng [RPC gộp dashboard](supabase/migrations/20261124154509_admin_dashboard_performance.sql) để lấy đặt bàn trong ngày, tổng của bảy ngày và giờ nhận bàn trong một request sau khi kiểm tra phiên. Tổng cộng giảm từ 10 xuống 2 request Supabase mỗi lần tải `/admin`. Cả phiên và dữ liệu admin tiếp tục đọc mới, không cache giữa các request. Bộ ba tab admin tải trước phần khung giao diện và có trạng thái đang tải khi chuyển trang.

File `vercel.json` đặt Vercel Functions ở Sydney (`syd1`), cùng vùng với Supabase hiện tại (`ap-southeast-2`), nhằm giảm độ trễ server–database. Cấu hình có hiệu lực sau deploy, không làm kết nối Supabase từ máy local nhanh hơn. Nếu chuyển database sang vùng khác, cập nhật vùng Vercel tương ứng. Đo ngày 24/11/2026 từ máy local, trung vị 5 lượt sau khi làm nóng kết nối: phần xác thực và lấy dữ liệu trang đặt bàn giảm từ 801 ms xuống 425 ms; đây là thời gian truy vấn, không phải toàn bộ thời gian hiển thị trang.

GitHub Actions chạy lint, kiểm tra luồng dữ liệu, schema PostgreSQL và build/smoke test production trên pull request. Sau khi push `main` và kiểm tra thành công, pipeline phát hành Docker image lên GHCR. Xem [cấu hình và triển khai](docs/deployment.md).
