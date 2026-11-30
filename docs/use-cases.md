# Use case hiện có của hệ thống Liu Shan Men

Hệ thống hiện có **29 use case trên website và 2 use case vận hành bằng dòng lệnh**. Khách hàng sử dụng website không cần tài khoản. Quản trị viên chi nhánh làm việc trong chi nhánh được gán; master admin sử dụng các chức năng quản trị trên cả ba chi nhánh Quận 7, Bình Tân và Tân Bình.

Phạm vi đối chiếu là mã trong working tree ngày **30/11/2026**, gồm cả thay đổi chưa commit trên nền commit `a314b49`. Các use case bên dưới mô tả chức năng có đường gọi trong ứng dụng hoặc script vận hành. Nội dung chính sách trong FAQ/chatbot không được tính thành chức năng giao dịch nếu chưa có form/action tương ứng.

## Tác nhân và phạm vi hệ thống

| Tác nhân | Vai trò |
| --- | --- |
| Khách hàng | Xem thông tin, menu, ưu đãi; hỏi đáp; gửi đặt bàn và phản hồi. Không có đăng ký hoặc đăng nhập khách hàng. |
| Quản trị viên chi nhánh | Đăng nhập, xử lý đặt bàn và phản hồi, quản lý ưu đãi riêng, giờ nhận bàn và báo cáo trong chi nhánh được gán. |
| Master admin | Có các chức năng quản trị với phạm vi cả ba chi nhánh; có thể quản lý ưu đãi áp dụng cho nhiều chi nhánh. |
| Người vận hành hệ thống | Chạy script tạo tài khoản và dọn banner. Vai trò này cần quyền môi trường server/database; không tự phát sinh từ tài khoản master admin trên website. |
| Google Maps | Hiển thị bản đồ nhúng và mở chỉ đường. |
| Gemini | Dịch vụ hỗ trợ soạn câu trả lời chatbot khi có nguồn, có cấu hình và dịch vụ khả dụng. |
| Resend | Dịch vụ gửi thông báo đặt bàn đến email chi nhánh. |

Ranh giới website gồm giao diện Next.js, server actions và nghiệp vụ phía server. Supabase Postgres/Storage là hạ tầng lưu trữ của hệ thống nên không được vẽ thành người dùng hoặc mục tiêu nghiệp vụ. Facebook, Zalo và ứng dụng gọi điện được mở bằng liên kết; ứng dụng không tự đọc tin nhắn hoặc đồng bộ đặt bàn từ các kênh đó.

## Danh sách use case khách hàng

| Mã | Use case | Thao tác và kết quả hiện có | Mã nguồn chính |
| --- | --- | --- | --- |
| UC01 | Xem giới thiệu nhà hàng | Xem trang chủ, hình ảnh, menu nổi bật và liên kết đến đặt bàn/menu. | [Trang chủ](../app/(public)/page.tsx) |
| UC02 | Xem thông tin và liên hệ chi nhánh | Xem địa chỉ, hotline; mở gọi điện, Facebook theo chi nhánh hoặc Zalo OA. Việc trao đổi tiếp theo diễn ra ở dịch vụ ngoài. | [Footer](../components/layout/Footer.tsx), [dữ liệu chi nhánh](../data/company.ts) |
| UC03 | Xem bản đồ và chỉ đường | Xem bản đồ nhúng của ba chi nhánh, mở Google Maps để chỉ đường theo địa chỉ. | [Trang chủ](../app/(public)/page.tsx), [Footer](../components/layout/Footer.tsx) |
| UC04 | Xem thực đơn theo chi nhánh | Chọn chi nhánh; nhảy đến nhóm món; chuyển trang hoặc vuốt ngang trên điện thoại; mở ảnh phóng to. Quận 7/Bình Tân dùng chung 17 trang, Tân Bình có 16 trang riêng. Nhóm món điều hướng đến trang, không loại bỏ các trang thuộc nhóm khác. | [Trang menu](../app/(public)/menu/page.tsx), [MenuViewer](../components/menu/MenuViewer.tsx), [dữ liệu menu](../data/menu.ts) |
| UC05 | Xem tin ưu đãi | Xem các tin đang hiển thị tại `/promotions`, 12 tin/trang; xem banner, nội dung và chi nhánh áp dụng. Với tin nhiều chi nhánh, chọn một chi nhánh hợp lệ để mở form đặt bàn tương ứng. | [Trang ưu đãi](../app/(public)/promotions/page.tsx), [PromotionBoard](../components/promotions/PromotionBoard.tsx), [PromotionCard](../components/promotions/PromotionCard.tsx) |
| UC06 | Tải banner ưu đãi | Mở liên kết tải ảnh banner từ một tin ưu đãi. | [PromotionCard](../components/promotions/PromotionCard.tsx) |
| UC07 | Tra cứu câu hỏi thường gặp | Tìm câu hỏi có/không dấu, lọc 14 chủ đề, mở/đóng câu trả lời có sẵn; bỏ lọc khi không có kết quả. Dữ liệu hiện có 115 câu hỏi. FAQ hoạt động tại trình duyệt và không gọi Gemini. | [FaqBrowser](../components/faq/FaqBrowser.tsx), [câu hỏi](../data/rag-questions.ts), [câu trả lời](../data/faq-answers.ts), [bản dịch](../data/faq-answer-translations.ts) |
| UC08 | Hỏi đáp với chatbot | Mở hộp chat; tự nhập hoặc chọn câu gợi ý rồi gửi câu hỏi 1–1.000 ký tự. Server nhận diện chi nhánh/ngôn ngữ, truy xuất tri thức và tạo câu trả lời; không nêu chi nhánh thì tra cả ba. Có trả lời dự phòng từ nguồn khi Gemini không khả dụng. | [CustomerChat](../components/chat/CustomerChat.tsx), [chat action](../app/(public)/chat-actions.ts), [truy xuất](../lib/rag.ts), [Gemini và dự phòng](../lib/gemini-rag.ts) |
| UC09 | Gửi yêu cầu đặt bàn trực tuyến | Chọn chi nhánh, họ tên, điện thoại, ngày, giờ, số khách và ghi chú tùy chọn; xem tóm tắt; gửi yêu cầu nguồn `website`. Hệ thống lưu `pending`, trả mã yêu cầu và thử gửi email cho chi nhánh. Gửi thành công vẫn chờ nhân viên xác nhận. | [BookingForm](../components/booking/BookingForm.tsx), [action công khai](../app/(public)/booking/actions.ts), [createBooking](../lib/create-booking.ts), [email](../lib/booking-email.ts) |
| UC10 | Gửi phản ánh, đánh giá và góp ý | Chọn chi nhánh, thời gian dùng bữa không ở tương lai, nội dung; tùy chọn điện thoại/tên nhân viên. Nhận mã `FB-xxxxxx`, ticket ban đầu là `new`. Không có chấm sao hoặc đính kèm ảnh. | [FeedbackForm](../components/feedback/FeedbackForm.tsx), [submitFeedback](../app/(public)/feedback/actions.ts), [kiểu ticket](../lib/feedback.ts) |
| UC11 | Đổi ngôn ngữ website | Chọn tiếng Việt, English hoặc Hoa phồn thể; lưu lựa chọn bằng cookie, áp dụng qua các trang công khai và quản trị. Chữ trong ảnh menu giữ nguyên ngôn ngữ ảnh. | [LanguageSwitcher](../components/LanguageSwitcher.tsx), [changeLanguage](../app/language.ts), [i18n](../lib/i18n.ts) |

## Danh sách use case quản trị

UC12–UC29 áp dụng cho cả quản trị viên chi nhánh và master admin, với phạm vi dữ liệu khác nhau như bảng quyền bên dưới. UC11 cũng dùng được trong khu vực quản trị.

| Mã | Use case | Thao tác và kết quả hiện có | Mã nguồn chính |
| --- | --- | --- | --- |
| UC12 | Đăng nhập quản trị | Nhập username/mật khẩu, kiểm tra tài khoản còn hoạt động và tạo phiên 8 giờ. Quyền/chi nhánh được lấy từ database. | [AdminLogin](../components/booking/AdminLogin.tsx), [signIn](../app/admin/actions.ts), [admin-session](../lib/admin-session.ts) |
| UC13 | Đăng xuất quản trị | Xóa phiên hiện tại trong database và cookie đăng nhập. | [Admin layout](../app/admin/layout.tsx), [signOut](../app/admin/actions.ts), [endAdminSession](../lib/admin-session.ts) |
| UC14 | Xem lịch và danh sách đặt bàn | Xem lịch tuần, chuyển tuần/ngày/hôm nay; xem số yêu cầu từng ngày và số lượng theo trạng thái; lọc chờ xác nhận/đã xác nhận/đã từ chối; xem thông tin khách, nguồn, ghi chú, mã và liên kết gọi khách. Master chọn một hoặc tất cả chi nhánh. | [Trang quản trị đặt bàn](../app/admin/page.tsx), [dashboard RPC client](../lib/db.ts) |
| UC15 | Tạo đặt bàn từ nguồn khác | Nhập đặt bàn nhận từ Facebook, Zalo, điện thoại hoặc nguồn khác. Chi nhánh được cố định theo tài khoản thường; master được chọn. Yêu cầu mới vẫn `pending` và thử gửi email. Đây là nhập thủ công, không phải tích hợp API Facebook/Zalo. | [BookingForm](../components/booking/BookingForm.tsx), [createAdminBooking](../app/admin/actions.ts), [createBooking](../lib/create-booking.ts) |
| UC16 | Xác nhận yêu cầu đặt bàn | Chuyển yêu cầu thuộc quyền quản lý từ `pending` sang `confirmed`. Chỉ hiện nút khi yêu cầu đang chờ; server cũng kiểm tra trạng thái này. | [BookingCard](../app/admin/page.tsx), [reviewBooking](../app/admin/actions.ts) |
| UC17 | Từ chối yêu cầu đặt bàn | Chuyển yêu cầu thuộc quyền quản lý từ `pending` sang `declined`. | [BookingCard](../app/admin/page.tsx), [reviewBooking](../app/admin/actions.ts) |
| UC18 | Theo dõi trạng thái email đặt bàn | Xem chưa gửi/đã gửi/gửi thất bại trên từng yêu cầu. Email này thông báo cho chi nhánh, không phải email xác nhận gửi khách. | [BookingEmailStatus](../components/booking/BookingEmailStatus.tsx) |
| UC19 | Gửi lại email thông báo đặt bàn | Khi email chưa gửi hoặc thất bại, admin bấm thử gửi; dữ liệu và địa chỉ chi nhánh lấy từ yêu cầu đã lưu. Không gửi lại nếu trạng thái đã `sent`. | [BookingEmailStatus](../components/booking/BookingEmailStatus.tsx), [retryBookingEmail](../app/admin/actions.ts), [notifyBooking](../lib/booking-email.ts) |
| UC20 | Xem và tra cứu phản hồi khách hàng | Xem danh sách/chi tiết nội dung, thời gian dùng bữa, điện thoại tùy chọn, tên nhân viên và ngày tiếp nhận. Lọc trạng thái/khoảng ngày tiếp nhận, xem 25 ticket/trang, mở trực tiếp ticket qua UUID trong URL. Master có thêm lọc chi nhánh. | [Trang quản trị phản hồi](../app/admin/feedback/page.tsx), [getFeedbackTickets](../lib/db.ts) |
| UC21 | Cập nhật trạng thái xử lý phản hồi | Chọn `new`, `in_progress` hoặc `resolved`. Cho phép đổi giữa mọi trạng thái, kể cả mở lại ticket; phát hiện xung đột nếu ticket đã đổi từ lúc tải trang. Không có ô trả lời khách hay ghi chú xử lý. | [FeedbackStatusForm](../components/feedback/FeedbackStatusForm.tsx), [updateFeedbackStatus](../app/admin/feedback/actions.ts) |
| UC22 | Xem danh sách ưu đãi quản trị | Xem tin ẩn/hiện, phạm vi áp dụng, 12 tin/trang; master có bộ lọc chi nhánh/tất cả. Admin thường chỉ xem được tin có tập chi nhánh đúng bằng chi nhánh của mình. | [Trang quản trị ưu đãi](../app/admin/promotions/page.tsx), [getPromotions](../lib/promotion-store.ts) |
| UC23 | Đăng tin ưu đãi | Nhập tiêu đề, mô tả Việt bắt buộc, Anh/Hoa phồn thể tùy chọn, banner và trạng thái ẩn/hiện. Tin mới mặc định ẩn nhưng có thể chọn hiện khi lưu. Master chọn một hoặc nhiều chi nhánh; admin thường chỉ chi nhánh mình. | [PromotionForm](../components/promotions/PromotionForm.tsx), [savePromotion](../app/admin/promotions/actions.ts), [upload banner](../lib/promotion-store.ts) |
| UC24 | Sửa tin ưu đãi | Sửa nội dung, mô tả/ngôn ngữ, trạng thái và thay banner tùy chọn; master có thể đổi các chi nhánh áp dụng. Kiểm tra `revision` để tránh ghi đè thay đổi mới hơn. | [PromotionForm](../components/promotions/PromotionForm.tsx), [savePromotion](../app/admin/promotions/actions.ts) |
| UC25 | Xem trước tin ưu đãi | Form tạo/sửa hiển thị bản xem trước theo nội dung đang nhập; có thể đổi ngôn ngữ xem trước. Bản xem trước không thực hiện đặt bàn. | [PromotionForm](../components/promotions/PromotionForm.tsx), [PromotionCard](../components/promotions/PromotionCard.tsx) |
| UC26 | Ẩn hoặc hiện tin ưu đãi | Đổi `is_visible` qua nút Ẩn tin/Hiện tin, có kiểm tra `revision` và quyền chi nhánh. | [PromotionVisibilityForm](../components/promotions/PromotionForm.tsx), [togglePromotion](../app/admin/promotions/actions.ts) |
| UC27 | Cấu hình giờ nhận đặt bàn | Lưu giờ khách đến muộn nhất cho đủ 7 ngày trong tuần, mỗi chi nhánh. Chọn từ 10:00 đến 20:30, bước 30 phút; áp dụng cho yêu cầu mới, không sửa các đặt bàn đã lưu. | [Trang settings](../app/admin/settings/page.tsx), [BookingHoursForm](../components/booking/BookingHoursForm.tsx), [saveBookingHours](../app/admin/actions.ts) |
| UC28 | Xem báo cáo đặt bàn | Chọn khoảng ngày, mặc định tuần thứ Hai–Chủ nhật hiện tại; xem tổng yêu cầu, tổng số khách, số theo trạng thái và bảng từng ngày; mở lịch đặt bàn của ngày tương ứng. Tổng số khách tính mọi trạng thái. | [Trang báo cáo](../app/admin/reports/page.tsx), [reportDateRange](../lib/reports.ts), [SQL báo cáo](../supabase/migrations/20261129145026_admin_reports.sql) |
| UC29 | Xem báo cáo phản hồi | Cùng bộ lọc ngày với báo cáo đặt bàn; xem tổng phản hồi, số theo trạng thái, nội dung ticket phân trang và liên kết phản hồi gốc/danh sách đã lọc. Tính theo ngày tiếp nhận, không phải ngày dùng bữa. | [Trang báo cáo](../app/admin/reports/page.tsx), [getAdminReport](../lib/db.ts), [SQL báo cáo](../supabase/migrations/20261129145026_admin_reports.sql) |

## Danh sách use case vận hành

| Mã | Use case | Thao tác và kết quả hiện có | Mã nguồn chính |
| --- | --- | --- | --- |
| UC30 | Tạo tài khoản quản trị bằng CLI | `npm run admin:create` tạo admin chi nhánh; `npm run admin:create-master` tạo master. Nhập thông tin trong terminal tương tác, mật khẩu nhập ẩn và được băm. Username đã tồn tại sẽ bị từ chối, không ghi đè tài khoản. | [create-admin.mjs](../scripts/create-admin.mjs), [admin-password](../lib/admin-password.ts), [package.json](../package.json) |
| UC31 | Rà soát và dọn banner không còn được dùng | `npm run banners:cleanup` mặc định chỉ xem trước; thêm `-- --apply` mới xóa. Chỉ chọn ảnh đúng mẫu, cũ hơn 30 ngày và không được bất kỳ tin nào tham chiếu, kể cả tin ẩn; kiểm tra lại tham chiếu trước khi xóa. | [cleanup-promotion-banners.mjs](../scripts/cleanup-promotion-banners.mjs), [package.json](../package.json) |

Các script smoke test, kiểm thử SQL và CI/CD là công cụ kiểm tra/phát hành, không được cộng thành use case nghiệp vụ của website.

## Ma trận quyền quản trị

| Chức năng | Admin chi nhánh | Master admin |
| --- | --- | --- |
| Xem đặt bàn, xác nhận, từ chối, theo dõi/gửi lại email | Chi nhánh được gán | Một hoặc tất cả chi nhánh khi xem; xử lý yêu cầu ở cả ba chi nhánh |
| Tạo đặt bàn nguồn khác | Cố định chi nhánh được gán | Chọn một trong ba chi nhánh |
| Xem phản hồi và cập nhật trạng thái | Chi nhánh được gán | Cả ba chi nhánh |
| Xem, tạo, sửa, ẩn/hiện ưu đãi riêng | Chỉ tập `branch_ids` đúng bằng `[chi_nhánh_được_gán]` | Mọi tin |
| Quản lý ưu đãi nhiều chi nhánh | Không được xem/sửa trong khu vực quản trị, kể cả tin có chứa chi nhánh mình | Được chọn một, hai hoặc ba chi nhánh |
| Cấu hình giờ nhận bàn | Đủ 7 ngày của chi nhánh được gán | Đủ 7 ngày của từng chi nhánh |
| Báo cáo đặt bàn và phản hồi | Chi nhánh được gán | Chọn một hoặc tất cả chi nhánh |
| Tạo tài khoản trên website | Không có | Không có; phải dùng script vận hành |

Quyền được kiểm tra phía server bằng [admin-action-access](../lib/admin-action-access.ts), [admin-session](../lib/admin-session.ts) và điều kiện lọc trong từng action. Tham số chi nhánh từ trình duyệt không quyết định quyền của admin thường.

## Sơ đồ use case

Các sơ đồ SVG bên dưới dùng tác nhân hình người, use case hình elip và khung ranh giới hệ thống. Đường liền nối tác nhân với use case; mũi tên tam giác rỗng thể hiện kế thừa vai trò; mũi tên nét đứt `<<include>>` trỏ đến hành vi dùng chung bắt buộc. Đăng nhập hợp lệ là tiền điều kiện cho các nghiệp vụ quản trị, không được vẽ như bước đăng nhập lặp lại trong mọi thao tác.

UC01–UC31 là danh mục mục tiêu người dùng. H01 và H02 chỉ là hành vi hỗ trợ dùng chung, không được cộng thêm vào số 31: H01 thử gửi thông báo email cho chi nhánh; H02 truy xuất tri thức theo chi nhánh. Tác nhân Gemini hỗ trợ UC08 khi có thể; UC08 vẫn có nhánh dự phòng khi dịch vụ không khả dụng.

### Khách hàng và dịch vụ ngoài

![Use case khách hàng](use-cases/01-khach-hang.svg)

[Ảnh PNG](use-cases/01-khach-hang.png) · [Nguồn PlantUML](use-cases/01-khach-hang.puml)

### Đăng nhập và quản lý đặt bàn

![Use case đăng nhập và quản lý đặt bàn](use-cases/02-quan-tri-dat-ban.svg)

[Ảnh PNG](use-cases/02-quan-tri-dat-ban.png) · [Nguồn PlantUML](use-cases/02-quan-tri-dat-ban.puml)

### Phản hồi ưu đãi và báo cáo

![Use case phản hồi ưu đãi và báo cáo](use-cases/03-quan-tri-noi-dung.svg)

[Ảnh PNG](use-cases/03-quan-tri-noi-dung.png) · [Nguồn PlantUML](use-cases/03-quan-tri-noi-dung.puml)

### Vận hành bằng dòng lệnh

![Use case vận hành bằng dòng lệnh](use-cases/04-van-hanh.svg)

[Ảnh PNG](use-cases/04-van-hanh.png) · [Nguồn PlantUML](use-cases/04-van-hanh.puml)

## Các luồng nghiệp vụ chính

### Gửi và xử lý đặt bàn

1. Khách mở `/booking`, chọn chi nhánh, ngày và khung giờ còn ở tương lai theo giờ Việt Nam. Form lấy giờ nhận bàn từ database.
2. Khách nhập họ tên, điện thoại, số người và ghi chú tùy chọn rồi gửi.
3. Server kiểm tra dữ liệu, hạn mức gửi và giờ nhận bàn hiện hành. Với ID yêu cầu đã lưu, hệ thống đọc lại bản cũ thay vì tạo trùng hoặc ghi đè.
4. Hệ thống lưu yêu cầu `pending`, nguồn `website`, rồi thử gửi email đến địa chỉ đúng chi nhánh qua Resend.
5. Khách nhận mã yêu cầu trên màn hình. Lỗi gửi email không xóa yêu cầu đã lưu. Không có bước tự xác nhận còn bàn.
6. Admin xem yêu cầu, có thể mở gọi khách; bấm Xác nhận hoặc Từ chối khi yêu cầu còn `pending`.

UC15 dùng cùng nghiệp vụ lưu và gửi email, nhưng admin nhập thủ công nguồn Facebook/Zalo/điện thoại/khác và phải có phiên quản trị hợp lệ. Hạn mức gửi công khai của UC09 không áp cho UC15 sau xác thực.

```mermaid
stateDiagram-v2
  [*] --> pending: Lưu yêu cầu mới
  pending --> confirmed: Admin xác nhận
  pending --> declined: Admin từ chối
  confirmed --> [*]
  declined --> [*]
```

Không có action mở lại, hủy hoặc sửa thông tin yêu cầu đã xác nhận/từ chối. Thao tác xác nhận/từ chối chỉ cập nhật trạng thái, không gửi email/SMS kết quả cho khách.

### Gửi và xử lý phản hồi

1. Khách chọn chi nhánh, thời gian dùng bữa và nội dung; điện thoại/tên nhân viên là tùy chọn.
2. Server kiểm tra dữ liệu và hạn mức gửi, lưu ticket `new`, cấp số ticket rồi hiển thị mã đối chiếu.
3. Admin mở danh sách, lọc trạng thái/ngày tiếp nhận hoặc mở liên kết ticket cụ thể.
4. Admin chọn một trong ba trạng thái. Action chỉ cập nhật nếu trạng thái cũ vẫn khớp; nếu người khác đã sửa, yêu cầu tải lại trang.

Ba trạng thái là `new` → `in_progress` → `resolved` theo cách xử lý thường gặp, nhưng code không bắt buộc thứ tự này: có thể chuyển trực tiếp hoặc mở lại. Không có trang khách tự tra cứu tiến độ bằng mã FB; mã dùng để đối chiếu khi liên hệ nhà hàng.

### Hỏi chatbot

1. Khách nhập câu hỏi hoặc chọn gợi ý để điền vào ô rồi tự gửi.
2. Server kiểm tra độ dài và hạn mức, tự xác định chi nhánh cần tra cứu; không truyền lịch sử hội thoại lên backend.
3. Truy xuất dữ kiện từ các file `data/rag-*`, dựa trên câu hỏi, tên món, từ khóa và phạm vi chi nhánh.
4. Khi có nguồn và cấu hình phù hợp, Gemini soạn câu trả lời. Server kiểm tra cấu trúc, mã nguồn trích dẫn, ngôn ngữ và phạm vi chi nhánh.
5. Khi không gọi được Gemini hoặc câu trả lời không hợp lệ, dùng dữ kiện dự phòng; khi không tìm được nguồn, hướng khách liên hệ nhà hàng.

Hội thoại hiển thị trong state của component, không có lưu lịch sử chat vào database. Chatbot chỉ tư vấn: không tạo đặt bàn, gửi phản hồi, kiểm tra bàn trống, thanh toán hoặc xuất hóa đơn. Kho tri thức hiện đọc từ file, chưa tự nạp các tin ưu đãi trong bảng `promotions`.

### Đăng và sửa ưu đãi

1. Admin mở danh sách thuộc phạm vi quyền và chọn tạo/sửa tin.
2. Nhập tiêu đề một dòng tối đa 120 ký tự; mô tả Việt bắt buộc, Anh/Hoa phồn thể tùy chọn, mỗi bản tối đa 5.000 từ.
3. Chọn phạm vi chi nhánh theo quyền. Xem trước nội dung, ảnh và ngôn ngữ trong form.
4. Khi tạo, banner bắt buộc; khi sửa, có thể giữ ảnh hiện tại. Ảnh phải là JPG/PNG/WebP tĩnh, tối đa 3 MiB và 25 triệu pixel; server giải mã và tối ưu ảnh trước khi upload Storage.
5. Lưu nội dung và trạng thái ẩn/hiện. Khi sửa hoặc đổi hiển thị, `revision` phải còn khớp.
6. Khách chỉ thấy tin đang hiện tại `/promotions`. Nếu thiếu mô tả đúng ngôn ngữ, ưu tiên English nếu có, sau đó tiếng Việt.

### Xem báo cáo

Admin chọn ngày bắt đầu/kết thúc hợp lệ, tính cả hai đầu theo giờ Việt Nam. Báo cáo đặt bàn tính theo **ngày khách đến**; báo cáo phản hồi tính theo **ngày tiếp nhận**. Master chọn một hoặc tất cả chi nhánh. Báo cáo có bảng/tổng số và liên kết đến bản ghi gốc; chưa có xuất Excel/PDF/CSV, báo cáo doanh thu hoặc biểu đồ doanh thu.

## Các hành vi hỗ trợ dùng chung

Xác thực phiên, phân quyền theo chi nhánh, kiểm tra dữ liệu, chống tạo trùng bằng ID, kiểm tra phiên bản khi cập nhật và giới hạn tần suất là điều kiện/hành vi hỗ trợ cho các use case; không được tính thành mục tiêu người dùng độc lập.

[Rate limit](../lib/rate-limit.ts) và [RPC lưu bộ đếm](../supabase/migrations/20261130090000_server_rate_limits.sql) áp dụng giới hạn chung 120 lần/phút/IP tại các điểm vào được bảo vệ. Đặt bàn công khai giới hạn 3 lần/5 phút và 20 lần/ngày/IP; góp ý 3 lần/5 phút và 50 lần/ngày/IP; chat 6 lần/phút và 100 lần/ngày/IP, thêm tổng toàn hệ thống 30 lần/phút và 1.000 lần/ngày. Đăng nhập giới hạn 5 lần/15 phút/IP và 10 lần/15 phút/username. Khi không kiểm tra được hạn mức, luồng được bảo vệ sẽ dừng trước nghiệp vụ. Admin đã xác thực không có hạn mức riêng theo tài khoản cho đọc dữ liệu hoặc thực hiện nghiệp vụ, nhưng các điểm vào vẫn kiểm tra hạn mức IP.

## Chức năng chưa hoạt động và giới hạn cần phân biệt

| Nội dung | Trạng thái trong mã hiện tại |
| --- | --- |
| Tuyển dụng `/career` | Chỉ có thông báo “Sắp ra mắt”; chưa có danh sách việc làm hoặc nộp hồ sơ. Không tính thành use case tuyển dụng hoàn chỉnh. |
| RAG playground của admin | `/admin/rag` chuyển về `/admin`; `askRag` luôn trả thông báo đã tắt. `RagPlayground.tsx` còn trong source nhưng không được gắn vào trang hoạt động. |
| Ưu đãi trên trang chủ | Khối `PromotionBoard home` trong trang chủ hiện nằm trong comment JSX. Trang `/promotions` vẫn hoạt động. README mô tả 3 tin trên trang chủ chưa phản ánh working tree này. |
| Quản lý menu, chi nhánh và kho tri thức | Dữ liệu/ảnh được sửa qua mã nguồn; chưa có CRUD trên website quản trị. |
| Quản lý người dùng trên website | Chỉ có đăng nhập/đăng xuất admin. Chưa có màn quản lý tài khoản, tự đăng ký, quên mật khẩu hoặc đổi mật khẩu. Database có cơ chế vô hiệu phiên khi thông tin/quyền tài khoản đổi, nhưng không có UI cho các thay đổi đó. |
| Sửa/xóa/hủy đặt bàn | Admin chỉ tạo, xem, xác nhận hoặc từ chối; khách muốn đổi/hủy được FAQ/chatbot hướng dẫn liên hệ ngoài. |
| Xóa ưu đãi, lập lịch thời gian ưu đãi | Chưa có action xóa hoặc ngày bắt đầu/kết thúc tự động; chỉ có trạng thái ẩn/hiện. UC31 dọn file ảnh mồ côi, không xóa tin ưu đãi. |
| Đặt món, giỏ hàng, POS, bàn trống, sơ đồ bàn, kho, nhân sự, tích điểm, thu tiền cọc, thanh toán, xuất hóa đơn | Chưa có module giao dịch tương ứng. Các nội dung chính sách hoặc liên kết ngoài không đồng nghĩa đã triển khai các chức năng này trong website. |

### Các quy tắc đặt bàn chưa đồng nhất

| Điểm cần đối chiếu | Bằng chứng và hệ quả |
| --- | --- |
| Giới hạn số khách giữa ứng dụng và schema | [lib/booking.ts](../lib/booking.ts) đặt `maxGuests = 60` cho cả ba chi nhánh; [migration tạo bookings](../supabase/migrations/20261122000000_create_restaurant.sql) đặt ràng buộc `guests between 1 and 20`, và không có migration tiếp theo đổi ràng buộc này. Nếu database được tạo đúng từ các migration hiện có, yêu cầu 21–60 khách vượt qua kiểm tra ứng dụng nhưng bị database từ chối. |
| Giới hạn Tân Bình trong tư vấn | [Tri thức](../data/rag-knowledge.ts) và [system instruction](../lib/system-instruction.ts) ghi Tân Bình tối đa 25 khách; form/server vẫn dùng chung giới hạn 60. |
| Khung giờ trong tư vấn và form | Tri thức/chatbot mô tả bắt đầu 11:00, bước 15 phút, ngày thứ Hai–thứ Năm đến 21:00. [booking.ts](../lib/booking.ts), [company.ts](../data/company.ts) và [schema giờ](../supabase/migrations/20261123040000_branch_booking_hours.sql) cho form dùng 10:00–20:30, bước 30 phút; giờ cuối thực tế lấy theo cấu hình từng ngày trong database. |

Các khác biệt này không tạo thêm use case; chúng ảnh hưởng điều kiện thành công của UC09, UC15 và nội dung tư vấn UC08. Chưa đối chiếu schema hoặc cấu hình giờ trực tiếp trên production.

## Phạm vi mã nguồn và kiểm tra

Đối chiếu mã ứng dụng, component, nghiệp vụ, dữ liệu, migration và công cụ kiểm thử/vận hành trong repository:

| Nhóm | Số file mã hoặc stylesheet | Nội dung đối chiếu |
| --- | --- | --- |
| `app/` | 27 | Tất cả trang/layout, server actions, route banner; phân biệt trang hoạt động với trang bị tắt/comment. |
| `components/` | 23 | Các form, bảng tin, menu viewer, FAQ, chat, điều hướng và stylesheet. |
| `lib/` | 20 | Phiên và quyền, đặt bàn, email, phản hồi, ưu đãi, báo cáo, RAG, ngôn ngữ, giới hạn gửi. |
| `data/` | 11 | Cấu trúc chi nhánh/menu, thư viện câu hỏi/đáp, tri thức, danh mục món và từ dừng. |
| `scripts/` | 3 | Tạo admin, dọn banner và smoke test. |
| `supabase/` | 18 | 14 migration và 4 file kiểm thử SQL/shell. |
| `tests/` | 4 | Kiểm thử database/nghiệp vụ, RAG, rate limit, dọn banner. |

Tổng cộng **106 file** trong các nhóm trên, cộng cấu hình ở gốc và pipeline CI/CD. Dependency, output build/cache, file nhị phân, bí mật trong env và script tạm/hồ sơ thiết kế ngoài ứng dụng không được xem là use case đang chạy.

Kiểm tra `npm test` ngày 30/11/2026: **121/121 test đạt**. Bộ test dùng dịch vụ mô phỏng; kết quả này không thay thế kiểm thử SQL trên database thật hoặc nghiệm thu production, và không loại bỏ các mâu thuẫn quy tắc đã nêu.
