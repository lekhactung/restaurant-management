# Bảng tin ưu đãi

## Chuẩn bị

Chạy [migration ưu đãi](../supabase/migrations/20261129084954_promotions_board.sql) trong đúng project Supabase trước khi triển khai mã mới. Migration tạo bảng `promotions` bật RLS, chỉ cấp quyền đọc/ghi cho server và tạo bucket `promotion-banners`. Dùng lại `SUPABASE_URL` và `SUPABASE_SECRET_KEY` hiện có, không thêm key cho trình duyệt.

Sau đó chạy [migration mô tả và nhiều chi nhánh](../supabase/migrations/20261129095318_promotion_descriptions_and_branches.sql). Migration giữ nguyên nội dung, ảnh và trạng thái tin cũ; chuyển chi nhánh cũ sang danh sách `branch_ids` và thêm hai cột mô tả tiếng Anh/Hoa phồn thể. Tin chung cũ áp dụng đủ ba chi nhánh. Cột `branch_id` được giữ để tương thích với các migration trước; server đồng bộ cột này khi lưu, còn giao diện và phân quyền dùng `branch_ids`.

Bucket công khai phục vụ banner; upload chỉ thực hiện phía server sau khi xác thực và kiểm tra quyền. Bucket giới hạn JPG, PNG, WebP và 3 MB. Server kiểm tra loại file, chữ ký, dung lượng rồi giải mã bằng `sharp`; từ chối ảnh hỏng, ảnh động hoặc ảnh vượt 25 triệu pixel. Ảnh hợp lệ được xoay theo EXIF, thu gọn trong khung tối đa 1600 × 1600 px, giữ tỷ lệ, không phóng to, bỏ metadata và chuyển sang WebP chất lượng 85. Chỉ file WebP đã xử lý được upload; file đầu ra vẫn phải nằm trong giới hạn 3 MB. Dung lượng thực tế tùy nội dung, không cam kết một số KB cố định. Next.js cho phép body Server Action tối đa 4 MB để đủ phần đính kèm biểu mẫu; giới hạn ảnh đầu vào vẫn là 3 MB. Tham khảo [Supabase Storage](https://supabase.com/docs/guides/storage/buckets/creating-buckets).

Database tiếp tục chỉ lưu `banner_path`, không lưu dữ liệu ảnh; không cần migration hoặc biến môi trường mới. Thay banner tạo UUID mới và không ghi đè file cũ. File mới có cache 30 ngày. `next/image` lấy nguồn qua `/promotion-banners/<id>/<filename>`: route chỉ nhận đúng đường dẫn UUID và JPG/PNG/WebP trong bucket của project cấu hình lúc chạy. Cách này giữ Docker image độc lập với Supabase khi build, không cần cho phép tối ưu URL của project khác. Phản hồi nguồn có cache 30 ngày và `immutable`; Next.js sinh và lưu cache các kích thước theo `sizes`. Ảnh cũ vẫn được hiển thị và tối ưu theo màn hình, nhưng chỉ khi tải lại banner mới áp dụng nén WebP cho file trong Storage. Ảnh xem trước vừa chọn dùng URL `blob:` tại máy và không đi qua bộ tối ưu.

## Sử dụng

1. Đăng nhập admin, mở **Quản lý ưu đãi** → **Đăng tin ưu đãi**.
2. Điền tiêu đề (tối đa 120 ký tự) và mô tả tiếng Việt. Có thêm ô mô tả English và 繁體中文 tùy chọn. Mỗi ô tối đa **5.000 từ**, đếm bằng các cụm ký tự ngăn bởi khoảng trắng; không phải giới hạn ký tự. Có thể nhập xuống dòng, dòng trống, emoji và dấu đầu dòng; bản xem trước và trang khách giữ các định dạng này dưới dạng văn bản.
3. Chọn banner JPG/PNG/WebP tĩnh tối đa 3 MB, không quá 25 triệu pixel. Nên dùng ảnh ngang 1600 × 900 px; ảnh được tự động giảm dung lượng, giữ nguyên tỉ lệ trong khung, không cắt chữ trên banner. Master admin tích checkbox của một hoặc nhiều chi nhánh. Admin chi nhánh chỉ tạo/sửa/ẩn tin riêng của chi nhánh mình; tin dùng chung do master admin quản lý.
4. Chọn ngôn ngữ xem trước để đối chiếu từng bản mô tả. Chọn **Đang hiển thị** để đăng, hoặc **Đang ẩn** để lưu nháp; bấm **Lưu tin ưu đãi**.
5. Dùng **Ẩn tin** / **Hiện tin** ngay trong danh sách. Mở **Sửa tin ưu đãi** để đổi nội dung hoặc ảnh; không chọn ảnh mới sẽ giữ banner cũ.

`/promotions` và danh sách admin có 12 tin mỗi trang. Component bảng ưu đãi hỗ trợ chế độ trang chủ với ba tin mới nhất; section này hiện đang được comment trong `app/(public)/page.tsx`. Tin nhiều chi nhánh có bộ chọn chỉ chứa các chi nhánh áp dụng; nút đặt bàn đi đến chi nhánh đã chọn. Mô tả ưu tiên bản theo ngôn ngữ giao diện, sau đó bản English nếu có, cuối cùng là tiếng Việt. Ví dụ khách chọn Hoa phồn thể, chưa nhập bản Hoa nhưng có bản Anh thì thấy tiếng Anh; chỉ có bản Việt thì mọi ngôn ngữ thấy tiếng Việt. Tiêu đề giữ nguyên nội dung admin nhập, không tự dịch. Khi hai người cùng sửa, phiên bản cũ bị từ chối và yêu cầu tải lại để tránh ghi đè.

Mỗi thẻ ưu đãi có nút **Tải banner**, tải trực tiếp file trong Storage bằng `?download`. Với ảnh mới đây là bản WebP 1600 px đã tối ưu; ứng dụng không giữ thêm file gốc. Ảnh bên dưới màn hình dùng lazy loading; ảnh đầu tiên trên `/promotions` tải ngay, còn bảng ưu đãi nằm dưới trang chủ tải khi cuộn đến. `sizes` tính cả trường hợp danh sách chỉ có một hoặc hai tin.

Ẩn tin gỡ tin khỏi bảng tin khách; URL banner đã chia sẻ vẫn truy cập được vì bucket công khai. Ảnh cũ được giữ khi thay banner hoặc khi request lưu lỗi, tránh mất ảnh nếu kết quả ghi database chưa rõ. Chưa có lịch tự hết hạn tin; admin chủ động ẩn ưu đãi đã kết thúc.

## Dọn ảnh không còn sử dụng

Chạy từ checkout có Node.js 24 và đã `npm ci`, dùng `SUPABASE_URL` và `SUPABASE_SECRET_KEY` của môi trường cần dọn (hoặc `.env.local`; khi `NODE_ENV=production` dùng `.env.production.local`/`.env.production` theo cơ chế Next.js). Lệnh chỉ quản lý bucket `promotion-banners`; không sửa tin ưu đãi:

```sh
# Xem trước; không xóa file.
npm run banners:cleanup

# Xóa các file đủ điều kiện sau khi kiểm tra danh sách.
npm run banners:cleanup -- --apply
```

Script phân trang toàn bộ thư mục UUID, chỉ xét JPG/PNG/WebP có tên UUID, tạo và cập nhật lần cuối hơn 30 ngày trước. Nó tra `promotions.banner_path` của cả tin hiện và tin ẩn, kiểm tra lại tham chiếu ngay trước mỗi đợt xóa, và dừng nếu Storage hoặc DB trả lỗi. File mới, file không rõ ngày tạo/cập nhật và đường dẫn ngoài quy ước được giữ lại. Thời gian chờ giúp giữ file upload trong các lần lưu lỗi hoặc chưa rõ kết quả. Có thể đưa lệnh `--apply` vào lịch bảo trì hàng tuần trên máy chủ có checkout và các biến môi trường tương ứng; repo không tự bật lịch hay thực hiện xóa trên project thật. Docker image phục vụ web không chứa CLI bảo trì.

## Kiểm tra

`npm test` kiểm tra quyền, ẩn/hiện, sửa và thay ảnh, lỗi upload/lưu, chống ghi đè và phân trang bằng dịch vụ giả lập; dùng `sharp` thật để kiểm tra chuyển định dạng, thu nhỏ, xoay EXIF, bỏ metadata, ảnh hỏng và giới hạn pixel. Test nguồn ảnh kiểm tra cache, file cũ, giới hạn đường dẫn và lỗi upstream. Test bảo trì kiểm tra dry run, file còn tham chiếu, thời gian chờ, phân trang và kiểm tra lại trước xóa. `supabase/tests/schema.sql` kiểm tra RLS, quyền cột, dữ liệu và cấu hình bucket trong PostgreSQL CI; bootstrap Storage chỉ mô phỏng bảng metadata bucket. Smoke test kiểm tra các trang ưu đãi và bộ tối ưu ảnh. Khi triển khai, kiểm tra thêm một lần tải ảnh thật và đăng/ẩn tin trong project thử.
