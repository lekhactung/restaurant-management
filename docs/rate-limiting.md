# Rate limiting khi vận hành

Để đọc luồng xử lý và các đoạn TypeScript/SQL có chú thích theo số dòng nguồn, xem [giải thích code rate limiting](rate-limiting-code-guide.md).

Backend dùng Supabase Postgres để chia sẻ bộ đếm giữa các Vercel Functions. Mỗi lượt kiểm tra gửi một RPC, gộp các hạn mức của thao tác đó. PostgreSQL cập nhật bằng UPSERT và khóa theo thứ tự cố định; nếu bất kỳ hạn mức nào hết, toàn bộ thay đổi bộ đếm trong lượt kiểm tra được hoàn tác. Request bị chặn không gọi Gemini, ghi đặt bàn/phản hồi, xử lý ảnh hay gửi email.

## Kích hoạt trước khi deploy mã mới

1. Chạy tất cả migration hiện có theo thứ tự, sau đó chạy [migration rate limiting](../supabase/migrations/20261130090000_server_rate_limits.sql) trong Supabase SQL Editor. Không chạy các file `supabase/tests` trên project thật.
2. Tạo secret mới bằng lệnh sau trong terminal. Không đưa kết quả vào Git hoặc log chia sẻ:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Thêm `RATE_LIMIT_SECRET=<kết quả 64 ký tự hex>` vào biến môi trường **Production** của Vercel, rồi deploy mã mới. Local dùng `.env.local`. Preview nên dùng database thử riêng và một secret riêng. Các instance của cùng môi trường phải dùng cùng secret.
4. Vercel tự đặt `VERCEL=1` và cung cấp IP qua các header của nền tảng; không cần khai báo `RATE_LIMIT_TRUST_PROXY` trên Vercel. Chỉ trỏ DNS về Vercel không yêu cầu thay đổi phần này.
5. Thử đặt bàn, phản hồi, chat và đăng nhập trên Preview trước khi chuyển khách thật sang phiên bản mới. Build không cần secret hay database thật; các thao tác được bảo vệ ở runtime mới yêu cầu cấu hình.

Thiếu secret, migration, IP đáng tin cậy hoặc lỗi Supabase sẽ **từ chối thao tác** và trả thông báo đã dịch. Không tự bỏ qua giới hạn hoặc chuyển sang bộ đếm trong bộ nhớ. Việc xoay secret làm thay đổi mã băm và khởi tạo lại hạn mức, nên chỉ xoay khi cần.

## Hạn mức mặc định

Các giá trị nằm trong `lib/rate-limit.ts`. Đây là cửa sổ tính từ lần được cho phép đầu tiên, không phải ngày lịch theo múi giờ Việt Nam.

| Luồng | Hạn mức |
| --- | --- |
| Yêu cầu được bảo vệ từ cùng IP | 120 lượt/phút, dùng chung giữa các luồng công khai, đăng nhập và đầu vào admin |
| Đặt bàn website | 3 lượt/5 phút và 20 lượt/24 giờ/IP |
| Phản hồi khách hàng | 3 lượt/5 phút và 50 lượt/24 giờ/IP |
| Chatbot | 6 câu/phút và 100 câu/24 giờ/IP; toàn môi trường 30 câu/phút và 1.000 câu/24 giờ |
| Đăng nhập | 5 lần thử/15 phút/IP và 10 lần thử/15 phút/username, kể cả đăng nhập thành công |
| Đọc trang và thao tác admin, gồm tải banner/gửi lại email | Kiểm tra IP chung 120 lượt/phút **trước khi xác thực phiên**; sau khi xác thực thành công không có hạn mức tài khoản hoặc hạn mức thao tác riêng |

Dữ liệu sai định dạng được từ chối bằng kiểm tra nhẹ trước các thao tác công khai có ghi DB. Request được cho phép đi tiếp vẫn tính vào hạn mức nếu bước xử lý sau đó lỗi hoặc trùng mã yêu cầu. Khi một hạn mức hết, RPC không tiêu tốn các hạn mức còn lại. UI hiển thị thời gian chờ dài nhất trong các hạn mức đang hết.

Cookie thiếu/sai định dạng không được truy vấn phiên admin. Với cookie hợp lệ về định dạng, backend kiểm tra hạn mức IP trước khi đọc phiên; chỉ sau khi xác thực phiên, trạng thái tài khoản và phiên bản xác thực mới cho thực hiện thao tác. Không còn đếm lượt theo tài khoản admin, lượt đọc báo cáo, lượt tải banner hoặc lượt gửi lại email. Các kiểm tra quyền master/chi nhánh, dữ liệu đầu vào, giới hạn kích thước ảnh và chống ghi đè hiện có vẫn áp dụng.

Trần IP chung vẫn được kiểm tra trên **mỗi request admin**, kể cả khi cookie thực sự hợp lệ, vì cần bảo vệ truy vấn xác thực phiên trước khi biết người gửi là ai. Admin vẫn có thể bị chặn khi IP vượt 120 lượt/phút; việc bỏ hạn mức sau xác thực không bỏ trần IP này. Bộ đếm admin theo tài khoản cũ không được gọi nữa và có thể được job dọn bộ đếm xóa sau khi hết hạn; không cần migration bổ sung.

Đăng xuất và đổi ngôn ngữ tiếp tục hoạt động mà không phụ thuộc kho rate limit. Các trang công khai, ảnh và file tĩnh không truy vấn bảng bộ đếm trên mỗi GET, để tránh biến tải trang/ảnh thành lưu lượng ghi DB. Layout và page admin dùng chung kiểm tra truy cập trong mỗi lần render; nếu kiểm tra IP trước xác thực từ chối thì hiển thị thông báo và giữ nguyên cookie phiên.

## Kết hợp với Firewall Vercel

Rate limit trong backend hạn chế spam từng chức năng; request vẫn phải chạy vào Vercel Function và thực hiện RPC để kiểm tra. Nó không thay thế lớp chống DDoS/WAF ở phía trước và không xác định được mọi nội dung rác hoặc bot đổi nhiều IP.

Giữ rule Firewall cho lưu lượng lớn. Sau khi backend đã kiểm thử thành công, có thể nới rule POST tổng hiện tại từ 10/phút/IP lên mức phù hợp với lưu lượng thật, ví dụ bắt đầu theo dõi ở 60/phút/IP. Nếu giữ 10/phút thì mọi POST vẫn chia sẻ trần đó trước khi đến backend, bao gồm chat và admin. Giới hạn tổng trên WAF có thể chặt hơn hạn mức riêng trong ứng dụng.

Không tạo rule Bypass chỉ vì đường dẫn bắt đầu `/admin` hoặc có cookie `lsm_admin`: người chưa đăng nhập cũng gửi được request tới các đường dẫn đó và tự tạo cookie giả. Việc miễn hạn mức thao tác admin chỉ xảy ra trong backend **sau khi phiên đã được xác thực**; không tự thay đổi cấu hình Firewall trên Vercel.

Theo dõi Firewall, lỗi runtime, dung lượng DB, egress và hạn mức Gemini. Với spam phân tán nhiều IP, cân nhắc challenge/CAPTCHA cho các biểu mẫu công khai. Nhiều khách dùng Wi-Fi chung hoặc nhà mạng dùng NAT có thể chia sẻ IP; điều chỉnh các mức IP dựa trên số liệu thực tế, không bỏ qua xác thực admin.

## Lưu trữ và dọn bộ đếm

Bảng có RLS và không cấp quyền cho `anon`/`authenticated`; RPC chỉ dành cho `service_role`. IP và username đăng nhập được HMAC-SHA256 bằng secret riêng trước khi lưu. Không lưu IP hoặc username gốc trong bảng và không ghi chúng vào log. Mỗi cặp phạm vi/định danh tái sử dụng một hàng qua các cửa sổ.

Trong Supabase Cron, tạo job chạy mỗi ngày với SQL sau, bằng vai trò quản trị database:

```sql
delete from public.rate_limit_counters
where resets_at < now() - interval '1 day';
```

Đây là bước cấu hình vận hành riêng; migration không tự bật extension hoặc tạo lịch. Chỉ xóa bộ đếm đã hết hạn hơn một ngày. Không xóa/reset bộ đếm đang hoạt động để giải quyết lỗi cấu hình.

## Chạy Docker hoặc hosting khác

Compose đã chuyển tiếp hai biến rate limit. Ứng dụng production ngoài Vercel cần reverse proxy do bạn kiểm soát, ghi đè `X-Forwarded-For` bằng IP đáng tin cậy và chặn truy cập trực tiếp vào cổng ứng dụng. Chỉ sau khi có cấu hình đó mới đặt `RATE_LIMIT_TRUST_PROXY=1`; không bật khi client có thể tự đặt header này.

## Kiểm tra

- `npm test` kiểm tra hàm giới hạn thực tế và xác nhận các luồng bị chặn trước khi đụng dữ liệu nghiệp vụ/AI/email/ảnh.
- `supabase/tests/rate-limits.sql` chỉ dùng cho database thử: quyền, hết hạn, định danh độc lập, dữ liệu không hợp lệ và hoàn tác nhiều hạn mức.
- CI chạy thêm 24 kết nối đồng thời trên PostgreSQL tạm; với trần 5 chỉ được có đúng 5 lượt được cho phép.
- Trên Preview, thử 7 câu chat/phút và xác nhận câu thứ 7 bị chặn, kiểm tra thông báo Tiếng Việt/English/繁體中文, rồi thử lại sau cửa sổ một phút. Không thực hiện kiểm thử tải lớn lên production.

Tham khảo: [Vercel request headers](https://vercel.com/docs/headers/request-headers), [Supabase database functions](https://supabase.com/docs/guides/database/functions), [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart).
