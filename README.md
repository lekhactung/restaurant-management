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

Nút **Hỏi đáp** ở góc dưới các trang khách đã kết nối RAG. `components/chat/CustomerChat.tsx` gửi câu hỏi đến Server Action `app/(public)/chat-actions.ts`, sử dụng `retrieveQuestionSources` và `generateRagAnswer`. Khách không cần đăng nhập; server tự xác định chi nhánh và nguồn, chỉ trả lời bằng dữ liệu nhà hàng đã xác nhận. Không nêu chi nhánh thì trả lời cả ba nơi. API key, cấu hình Gemini và metadata nguồn không được gửi về giao diện khách. Khung chat hiển thị câu hỏi/câu trả lời, trạng thái chờ, lỗi có thể gửi lại và các lối tắt menu/đặt bàn/liên hệ. Lịch sử chỉ giữ trong bộ nhớ trình duyệt khi còn ở giao diện khách, không lưu database và chưa gửi các lượt trước làm ngữ cảnh cho model; mỗi câu hỏi được xử lý độc lập. Chat không tự tạo đặt bàn.

Mục **FAQ – Câu hỏi thường gặp** nằm ngay dưới tiêu đề chat, gồm 10 câu trong `data/chat-faq.ts` về cách đặt bàn, gửi góp ý, giờ nhận khách, hotline, giá lẩu, VAT, cọc, dùng chung lẩu, thành viên và hóa đơn. Bấm câu hỏi để điền vào ô nhập, thu gọn FAQ và sửa trước khi gửi; chọn câu không gọi API. FAQ chỉ chứa câu hỏi, dùng chung nguồn RAG hiện hành để trả lời. Câu trả lời phải gộp thông tin giống nhau giữa các chi nhánh và chỉ tách phần khác biệt. Khi Gemini không khả dụng, phần dự phòng gộp các dữ kiện trùng nhau; câu hỏi giá món chỉ nêu giá và VAT một lần, nguyên liệu/khẩu phần/định lượng/tình trạng món chỉ xuất hiện khi được hỏi.

Ngôn ngữ câu hỏi được nhận diện riêng với ngôn ngữ giao diện trong `lib/rag-language.ts`; ngôn ngữ giao diện chỉ là mặc định cho câu không có dấu hiệu rõ như tên món đơn lẻ. Server gửi `response_language` cùng câu hỏi gốc cho Gemini. Tìm kiếm nhận tên món tiếng Anh, District 7 và một số cụm nghiệp vụ tiếng Anh; các ý định nguyên liệu, giá, khẩu phần, định lượng và tình trạng món được tách riêng. Ví dụ “what's in the mala hotpot” hỏi nguyên liệu, không mặc định thành hỏi giá. Phần dự phòng menu tiếng Anh dùng bản dịch đối chiếu với nguyên liệu đã xác nhận, giữ tên chi nhánh và không suy thêm gia vị. Nếu Gemini trả sai ngôn ngữ, server dùng dự phòng; nếu chưa có bản dịch cho một chính sách ngoài menu và Gemini không khả dụng, khách nhận thông báo tiếng Anh thay vì nội dung tiếng Việt hoặc bản dịch đoán. Không tăng số request Gemini để dịch câu hỏi.

Server giới hạn 1.000 ký tự/câu, 6 câu/phút cho mỗi IP và tổng 30 câu/phút mỗi tiến trình, tự mở lại sau cửa sổ một phút. Proxy cần cung cấp `X-Forwarded-For` đáng tin cậy; nếu thiếu header, các lượt hỏi dùng chung một nhóm giới hạn. Bộ giới hạn lưu trong bộ nhớ, cần kho dùng chung khi chạy nhiều replica. Nếu thiếu key hoặc model lỗi, hệ thống dùng nội dung nguồn; chạm giới hạn lượt hỏi sẽ yêu cầu khách đợi một phút. Chi tiết cấu hình và lỗi nhà cung cấp không được gửi về giao diện khách. Docker Compose đã chuyển tiếp `GEMINI_API_KEY` và `GEMINI_MODEL`; đặt chúng trong môi trường Compose (hoặc `.env`/`--env-file .env.local`) và dựng/chạy lại image có mã mới khi triển khai.

Chức năng **Thử hỏi đáp** trong admin đã được tắt: `/admin/rag` chuyển về `/admin`, menu admin không còn liên kết này và server action `askRag` từ chối mọi yêu cầu mà không gọi Gemini hay tra cứu phiên đăng nhập. Hỏi đáp công khai và trang `/faq` tiếp tục hoạt động.

Dữ liệu đã xác nhận nằm trong `data/rag-knowledge.ts`. Bộ 1.942 mục stopword người dùng cung cấp nằm trong `data/vietnamese-stopwords.ts`; xử lý cả cụm từ, chữ có/không dấu và giữ các từ có nghĩa trong nghiệp vụ nhà hàng như “đặt”, “bàn”, “chung”, “không”, “giờ”. Thư viện 115 câu hỏi trong `data/rag-questions.ts` chia thành 14 chủ đề, có các câu thử tên tắt và menu Tân Bình, được sử dụng tại trang FAQ. Kiểm thử tự động đối chiếu nguồn và nguồn ưu tiên của từng chi nhánh cho toàn bộ câu gợi ý. Tìm kiếm dùng từ khóa, tên món và các tên rút gọn trong `ragMenuAliases` ở `data/rag-menu.ts`, ví dụ “lẩu tứ xuyên”, “tứ xuyên”, “lẩu laksa”; chuẩn hóa dấu, khoảng trắng và dấu câu. Tên không xác định duy nhất một món như “lẩu thái” ở Quận 7 trả về các lựa chọn để làm rõ. Chưa có sửa lỗi chính tả tùy ý hoặc tìm kiếm bằng embeddings.

Menu chi tiết trong `data/rag-menu.ts` được nhập từ sheet Menu của Excel trong thư mục `outputs` theo xác nhận của chủ nhà hàng: 91 món/biến thể cho Quận 7 và Bình Tân, 89 có giá và 28 có nguyên liệu. Chỉ nhập giá ở cột G và nguyên liệu khai báo ở cột I, bỏ ghi chú suy luận dị ứng và nội dung nội bộ. `data/rag-menu-tan-binh.ts` chứa 53 món/biến thể và phụ thu có giá riêng được đối chiếu PDF Tân Bình trang 2 và 6–14. Theo xác nhận mới, 12 món lẩu tương ứng dùng chung danh sách nguyên liệu nhưng định lượng Tân Bình khác và chưa có số gram/số lát cụ thể. Ba biến thể lẩu mì cay chưa có công thức tương ứng nên để trống nguyên liệu; không suy từ ảnh. Không lấy giá Quận 7/Bình Tân áp cho Tân Bình, không nhập lại chính sách chia sẻ lẩu hoặc ưu đãi cũ trong PDF trái xác nhận mới. Giá combo nấm/rau, số người dùng combo Song Vũ/Thịnh Yến và nước dùng/gia vị chay còn chờ xác nhận. Một vài món thay đổi; dữ liệu không xác nhận món còn bán theo thời gian thực. Giá mua mang về tại quán giống ăn tại chỗ.

Hóa đơn được xuất trong ngày; bản gửi email đến sau 3–5 ngày do phụ thuộc nhà cung cấp dịch vụ. Khách yêu cầu trong ca làm việc và cung cấp email, mã số thuế, địa chỉ, tên công ty. Ưu đãi đặt bàn trên 10 người giảm 10% và tặng thịt mỗi bàn chỉ được xác nhận cho Quận 7/Bình Tân, được dùng cùng quà thành viên; cơ sở tính giảm và loại/lượng thịt tặng cần nhân viên xác nhận.

Thêm `GEMINI_API_KEY` vào `.env.local` hoặc môi trường server. `GEMINI_MODEL` mặc định là `gemini-3.5-flash-lite`; có thể đặt tên model khác mà project được phép dùng. Key chỉ dùng phía server. Mỗi câu có nguồn gửi một request qua Interactions API, kể cả câu hỏi cả ba chi nhánh, với `store: false`, giới hạn 2.000 output token, timeout 30 giây và không tự retry. Câu không có nguồn không gọi Gemini. Server kiểm tra JSON, đối chiếu mã nguồn với các nguồn đã gửi và yêu cầu câu trả lời nhiều chi nhánh nêu đủ tên cùng nguồn hỗ trợ từng nơi. Kiểm tra mã nguồn không đảm bảo mọi phát biểu đều đúng, cần đối chiếu nội dung với dữ liệu đã xác nhận. Khi lỗi key, model, hạn mức nhà cung cấp, timeout hoặc phản hồi chưa đủ nguồn/chi nhánh, hệ thống dùng câu trả lời dự phòng từ nguồn phù hợp của từng chi nhánh. `npm test` kiểm tra truy xuất, nhận chi nhánh, stopword, xác thực, phản hồi Gemini và các tình huống lỗi mà không gọi API thật.

Admin chi nhánh chỉ đọc/ghi đặt bàn của chi nhánh được gán trong database. Master admin đọc/ghi đặt bàn của tất cả chi nhánh, xem chung hoặc lọc từng chi nhánh, tạo yêu cầu và cập nhật trạng thái. Chạy `npm run admin:create-master` để tạo tài khoản master với username riêng và mật khẩu nhập ẩn. Ứng dụng không đọc username hoặc mật khẩu admin từ source code hay env.

Yêu cầu mới có trạng thái **Chờ xác nhận**. Quản trị viên liên hệ khách theo số điện thoại trong yêu cầu và cập nhật trạng thái sau khi xử lý.

Khách mở **Góp ý** trên thanh điều hướng để gửi phản hồi, gồm chi nhánh, thời gian dùng bữa (giờ Việt Nam), số điện thoại khách và tên nhân viên phụ trách (đều không bắt buộc), cùng nội dung tối đa 5.000 ký tự. Không yêu cầu tên khách. Số điện thoại nếu cung cấp sẽ hiển thị trong chi tiết ticket của admin. Mỗi phản hồi được lưu với mã ticket tự sinh như `FB-000001` và trạng thái **Mới tiếp nhận**. Admin vào **Phản hồi khách hàng** để xem, lọc trạng thái và chuyển sang **Đang xử lý** hoặc **Đã xử lý**, hoặc mở lại ticket khi cần. Admin chi nhánh chỉ xem/sửa ticket của chi nhánh mình; master admin quản lý tất cả chi nhánh. Danh sách hiển thị 25 ticket mỗi trang, mới nhất trước. Chạy [migration phản hồi](supabase/migrations/20261124150608_customer_feedback.sql) rồi [migration số điện thoại tùy chọn](supabase/migrations/20261128164253_feedback_customer_phone.sql) trước khi sử dụng; không cần biến môi trường mới.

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

Khách mở **FAQ** trên thanh điều hướng để xem `/faq`, sử dụng toàn bộ 115 câu hỏi và 14 chủ đề từ `data/rag-questions.ts`. Câu trả lời soạn sẵn được lưu riêng trong `data/faq-answers.ts`, tra bằng nguyên văn câu hỏi; dùng chung thư viện câu hỏi với RAG chatbot. FAQ nạp sẵn cả câu hỏi và câu trả lời, hỗ trợ tìm kiếm có/không dấu và lọc chủ đề. Mở, đóng hoặc lọc câu hỏi chỉ thay đổi giao diện tại trình duyệt, không gọi Gemini, server action hay endpoint RAG chatbot, và không tiêu tốn hạn mức chat. Khi cập nhật chính sách hoặc menu, cập nhật câu trả lời tương ứng trong `data/faq-answers.ts`. Kiểm thử kiểm tra đủ câu trả lời cho toàn bộ thư viện và smoke test xác nhận các câu trả lời đã có trong HTML trang FAQ.

GitHub Actions chạy lint, kiểm tra luồng dữ liệu, schema PostgreSQL và build/smoke test production trên pull request. Sau khi push `main` và kiểm tra thành công, pipeline phát hành Docker image lên GHCR. Xem [cấu hình và triển khai](docs/deployment.md).

Hướng dẫn sử dụng website trong data/rag-knowledge.ts được đối chiếu với các trang công khai: đặt bàn, xử lý khi không chọn được giờ, gửi góp ý, mã ticket, xem menu, tìm FAQ, đổi ngôn ngữ và liên hệ. Các hướng dẫn có bản Việt, Anh và Hoa phồn thể; khi Gemini không khả dụng, chatbot vẫn trả lời từ nội dung hướng dẫn đã dịch. Ví dụ: how to send a booking và how to send feedback. FAQ có thêm chủ đề Hướng dẫn sử dụng website, còn chat có câu gợi ý đặt bàn và gửi góp ý.
