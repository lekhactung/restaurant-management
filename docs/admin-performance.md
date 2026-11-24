# Giải thích đợt tối ưu thời gian tải trang admin

Ngày thực hiện: **24/11/2026**.

Tài liệu ghi lại nguyên nhân tải chậm, các thay đổi trong mã nguồn, kết quả đo và trạng thái triển khai của đợt tối ưu sau khi bổ sung chức năng phản hồi khách hàng.

## 1. Vì sao tải trang mất 450–900 ms?

Trong log được cung cấp, Next.js chỉ ghi nhận khoảng **1–2 ms** ở phần xử lý của framework. Phần `application-code` chiếm gần hết thời gian còn lại. Phần này bao gồm cả thời gian ứng dụng chờ Supabase trả dữ liệu, không chỉ thời gian chạy JavaScript.

Phép đo từ máy local cho thấy:

- Một lượt gọi Supabase khi kết nối đã được làm nóng mất khoảng **200–215 ms**.
- Một lần `EXPLAIN ANALYZE` cho RPC `booking_dashboard` ghi nhận thời gian thực thi SQL khoảng **2,7 ms**.
- Vì vậy, trong phép đo này, độ trễ kết nối và số lượt gọi API ảnh hưởng nhiều hơn thời gian thực thi SQL.

Đây là kết quả của dữ liệu và kết nối tại thời điểm đo. Khi số lượng đặt bàn tăng, vẫn cần theo dõi kế hoạch truy vấn và hiệu năng database.

### Trang `/admin` trước khi tối ưu

Mỗi lần tải trang cần tổng cộng **10 request Supabase**:

| Công việc | Số request |
| --- | ---: |
| Kiểm tra phiên đăng nhập và quyền admin | 1 |
| Lấy danh sách đặt bàn và thống kê ngày đang chọn | 1 |
| Đếm đặt bàn cho từng ngày trong tuần | 7 |
| Lấy giờ nhận đặt bàn cho biểu mẫu | 1 |
| **Tổng** | **10** |

Sau khi xác thực, chín request dữ liệu được khởi chạy song song bằng `Promise.all`. Chúng không cộng dồn thành chín lần độ trễ, nhưng trang vẫn phải chờ request chậm nhất. Nhiều request đồng thời cũng làm tăng số kết nối và công việc xử lý phía API.

### Trang `/admin/feedback`

Trang phản hồi cần hai lượt gọi nối tiếp: kiểm tra phiên đăng nhập, sau đó tải danh sách ticket theo quyền của admin. Với khoảng 200 ms mỗi lượt gọi, phần truy vấn có thể mất khoảng 400 ms ngay cả khi bảng có ít dữ liệu.

## 2. Đã gộp dữ liệu trang đặt bàn vào một RPC

Migration [admin_dashboard_performance](../supabase/migrations/20261124154509_admin_dashboard_performance.sql) bổ sung hàm `public.admin_booking_dashboard`.

RPC là một hàm trong Postgres được server gọi qua Supabase Data API. Hàm mới trả về một đối tượng JSON gồm:

| Trường | Nội dung |
| --- | --- |
| `counts` | Số lượng đặt bàn theo trạng thái của ngày đang xem |
| `bookings` | Danh sách đặt bàn theo ngày, chi nhánh và bộ lọc trạng thái |
| `day_counts` | Tổng đặt bàn của đủ bảy ngày trong tuần chứa ngày đang xem |
| `hours` | Giờ nhận đặt bàn dùng cho biểu mẫu tạo yêu cầu |

Hàm mới tái sử dụng `booking_dashboard` hiện có để giữ cách lọc và sắp xếp danh sách. Tổng của bảy ngày được tính trong database bằng `GROUP BY`, thay cho bảy request `HEAD` riêng lẻ.

Các đặc điểm được giữ lại:

- Tuần chạy từ **Thứ Hai đến Chủ nhật**, kể cả khi đi qua tháng hoặc năm mới.
- Ngày không có đặt bàn vẫn trả về số `0`.
- Tổng của tuần bao gồm mọi trạng thái; bộ lọc trạng thái chỉ áp dụng cho danh sách cần xem.
- Database tự đếm toàn bộ bản ghi, tránh cách tải danh sách về rồi đếm bị giới hạn số hàng của Data API.
- Master admin vẫn nhận đủ giờ của các chi nhánh để tạo đặt bàn ở chi nhánh khác khi đang lọc danh sách.

[lib/db.ts](../lib/db.ts) có hàm `getAdminBookingDashboard` để gọi RPC mới. [Trang admin](../app/admin/page.tsx) dùng kết quả này thay cho ba nhóm gọi dữ liệu trước đây. Các hàm lấy dashboard và đếm ngày cũ ở tầng ứng dụng đã được loại bỏ.

Luồng mới là: **kiểm tra phiên đăng nhập → gọi một RPC lấy dữ liệu trang**. Tổng cộng còn **2 request Supabase**, giảm từ 10 request.

## 3. Đã cải thiện phản hồi khi chuyển trang

[app/admin/loading.tsx](../app/admin/loading.tsx) bổ sung thông báo đang tải theo ngôn ngữ hiện tại. Khi cần chờ dữ liệu, người dùng nhận được trạng thái phản hồi thay vì chỉ chờ nội dung trang đổi.

Trong [AdminNav.tsx](../components/booking/AdminNav.tsx), ba tab quản trị đã bỏ `prefetch={false}` để dùng cơ chế tải trước mặc định của Next.js. Dự án bật Partial Prefetching, nên thay đổi này cho phép tải trước phần khung giao diện; không có nghĩa dữ liệu admin luôn được tải sẵn.

Tải trước hoạt động ở bản production. Thông báo đang tải và tải trước khung trang giúp chuyển trang có phản hồi sớm hơn, nhưng không tự làm truy vấn Supabase nhanh hơn.

## 4. Đã cấu hình Vercel gần database

File [vercel.json](../vercel.json) được thêm với cấu hình:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "regions": ["syd1"]
}
```

Supabase hiện ở vùng `ap-southeast-2`, tức Sydney. `syd1` đặt Vercel Functions tại Sydney để giảm khoảng cách giữa server ứng dụng và database.

Cấu hình này **chỉ có hiệu lực sau khi deploy lên Vercel**. Nó không làm kết nối từ máy local đến Supabase nhanh hơn. Mức cải thiện thực tế trên production cần được đo lại sau deploy; đợt này chưa đo mức cải thiện đó.

Nếu chuyển database sang vùng khác, cần xem lại vùng của Vercel. Tham khảo [hướng dẫn cấu hình vùng của Vercel Functions](https://vercel.com/docs/functions/configuring-functions/region).

## 5. Quyền truy cập và độ mới của dữ liệu

Việc gộp request không thay thế bước xác thực:

- Server vẫn gọi `getAdminAccess` để kiểm tra phiên, trạng thái tài khoản, phiên bản xác thực và quyền master trước khi lấy dữ liệu.
- Chi nhánh được phép truy cập vẫn lấy từ quyền admin phía server.
- RPC mới dùng `SECURITY INVOKER`, đặt `search_path` rỗng và chỉ cấp quyền gọi cho `service_role`.
- `anon` và `authenticated` không được gọi trực tiếp RPC này.
- Các request vẫn dùng `cache: "no-store"`. Không thêm cache phiên hoặc dữ liệu admin dùng chung giữa các request.

Giữ bước kiểm tra phiên mới giúp việc khóa tài khoản hoặc thu hồi quyền có hiệu lực ngay khi server kiểm tra lại. Migration mới chỉ thêm hàm đọc dữ liệu, không chỉnh sửa đặt bàn đã lưu.

## 6. Kết quả đo trước và sau

Đo ngày **24/11/2026**, từ cùng máy local đến cùng project Supabase. Mỗi phương án chạy sáu lượt, bỏ lượt đầu để giảm ảnh hưởng khởi tạo kết nối, rồi lấy trung vị của năm lượt còn lại.

| Chỉ số | Trước | Sau |
| --- | ---: | ---: |
| Request Supabase cho luồng tải `/admin` | 10 | 2 |
| Thời gian truy vấn kiểm tra phiên | 214 ms | 216 ms |
| Thời gian lấy dữ liệu trang đặt bàn sau bước kiểm tra phiên | 591 ms | 209 ms |
| Tổng thời gian hai pha của luồng đặt bàn | **801 ms** | **425 ms** |
| Tổng thời gian hai pha của luồng phản hồi | 410 ms | 427 ms |

Luồng đặt bàn giảm **376 ms**, tương đương khoảng **47%**. Luồng phản hồi chưa thay đổi cách lấy dữ liệu; chênh lệch nhỏ giữa hai lần đo không đủ để kết luận có cải thiện hay suy giảm.

### Giới hạn của phép đo

- Đây là phép đo các request dữ liệu mô phỏng hai pha của trang, **không phải đo toàn bộ HTTP của trang admin đã đăng nhập**, thời gian render trong trình duyệt hoặc Lighthouse.
- Truy vấn kiểm tra phiên dùng một hash thử không khớp phiên thật, nhằm đo kết nối mà không sử dụng token đăng nhập thật.
- Các trung vị được tính riêng, nên tổng hai trung vị thành phần có thể khác trung vị của tổng thời gian từng lượt.
- Chỉ có năm mẫu sau khi làm nóng kết nối; mạng và tải dịch vụ có thể làm kết quả thay đổi.
- Lượt đầu có thể chậm hơn đáng kể. Con số 425 ms không phải cam kết cho mọi lần tải trang.

## 7. Đã kiểm tra những gì?

| Kiểm tra | Kết quả |
| --- | --- |
| `npm test` | 56 ca kiểm tra đạt |
| Lint mã nguồn, bỏ qua thư mục thử nghiệm local `tmp` | Đạt, không có cảnh báo |
| `npm run build` | Đạt, gồm TypeScript và build production |
| Smoke test HTTP bản production tại máy | Đạt cho các trang khách, admin và ba ngôn ngữ |
| Kiểm tra RPC trực tiếp trên Supabase | Đạt: kết quả đặt bàn giữ nguyên, tổng tuần chính xác, đủ bảy ngày và đúng phạm vi giờ nhận bàn |
| Kiểm tra quyền gọi RPC | `anon` và `authenticated` bị từ chối |

[supabase/tests/schema.sql](../supabase/tests/schema.sql) được bổ sung kiểm tra cho RPC mới, gồm tổng vượt 1.000 bản ghi, phạm vi chi nhánh, quyền master và tuần đi qua năm mới. Bộ kiểm tra schema đầy đủ dành cho PostgreSQL thử của CI; đợt này không chạy toàn bộ file đó trên production. Kiểm tra trực tiếp trên Supabase dùng các truy vấn chỉ đọc trong transaction rồi rollback.

## 8. Trạng thái triển khai và bước tiếp theo

Tại thời điểm viết tài liệu:

- Migration RPC tối ưu đã được áp dụng lên project Supabase của ứng dụng.
- Mã nguồn và cấu hình Vercel đã được sửa tại máy local.
- **Chưa push GitHub và chưa deploy phiên bản website mới lên Vercel.**

Để phát hành, làm theo [hướng dẫn phát triển và triển khai](development-and-release.md). Với môi trường Supabase khác, cần chạy migration tối ưu trước khi deploy mã nguồn sử dụng RPC mới.

Sau deploy, cần kiểm tra vùng chạy của Functions và đo lại `/admin`, `/admin/feedback` qua nhiều lượt truy cập. So sánh riêng lượt đầu và các lượt tiếp theo. Nếu vẫn chậm, dùng thời gian từng request để xác định phần chờ mạng, xác thực, truy vấn hay render trước khi bổ sung tối ưu khác.
