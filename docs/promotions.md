# Bảng tin ưu đãi

## Chuẩn bị

Chạy [migration ưu đãi](../supabase/migrations/20261129084954_promotions_board.sql) trong đúng project Supabase trước khi triển khai mã mới. Migration tạo bảng `promotions` bật RLS, chỉ cấp quyền đọc/ghi cho server và tạo bucket `promotion-banners`. Dùng lại `SUPABASE_URL` và `SUPABASE_SECRET_KEY` hiện có, không thêm key cho trình duyệt.

Sau đó chạy [migration mô tả và nhiều chi nhánh](../supabase/migrations/20261129095318_promotion_descriptions_and_branches.sql). Migration giữ nguyên nội dung, ảnh và trạng thái tin cũ; chuyển chi nhánh cũ sang danh sách `branch_ids` và thêm hai cột mô tả tiếng Anh/Hoa phồn thể. Tin chung cũ áp dụng đủ ba chi nhánh. Cột `branch_id` được giữ để tương thích với các migration trước; server đồng bộ cột này khi lưu, còn giao diện và phân quyền dùng `branch_ids`.

Bucket công khai phục vụ banner; upload chỉ thực hiện phía server sau khi xác thực và kiểm tra quyền. Bucket giới hạn JPG, PNG, WebP và 3 MB; server kiểm tra thêm loại file, chữ ký đầu file và dung lượng. Next.js cho phép body Server Action tối đa 4 MB để đủ phần đính kèm biểu mẫu; giới hạn ảnh thực tế vẫn là 3 MB. Tham khảo [Supabase Storage](https://supabase.com/docs/guides/storage/buckets/creating-buckets).

## Sử dụng

1. Đăng nhập admin, mở **Quản lý ưu đãi** → **Đăng tin ưu đãi**.
2. Điền tiêu đề (tối đa 120 ký tự) và mô tả tiếng Việt. Có thêm ô mô tả English và 繁體中文 tùy chọn. Mỗi ô tối đa **5.000 từ**, đếm bằng các cụm ký tự ngăn bởi khoảng trắng; không phải giới hạn ký tự. Có thể nhập xuống dòng, dòng trống, emoji và dấu đầu dòng; bản xem trước và trang khách giữ các định dạng này dưới dạng văn bản.
3. Chọn banner JPG/PNG/WebP tối đa 3 MB. Nên dùng ảnh ngang 1600 × 900 px; ảnh được giữ nguyên tỉ lệ trong khung, không cắt chữ trên banner. Master admin tích checkbox của một hoặc nhiều chi nhánh. Admin chi nhánh chỉ tạo/sửa/ẩn tin riêng của chi nhánh mình; tin dùng chung do master admin quản lý.
4. Chọn ngôn ngữ xem trước để đối chiếu từng bản mô tả. Chọn **Đang hiển thị** để đăng, hoặc **Đang ẩn** để lưu nháp; bấm **Lưu tin ưu đãi**.
5. Dùng **Ẩn tin** / **Hiện tin** ngay trong danh sách. Mở **Sửa tin ưu đãi** để đổi nội dung hoặc ảnh; không chọn ảnh mới sẽ giữ banner cũ.

Trang chủ lấy ba tin mới nhất đang hiển thị. `/promotions` và danh sách admin có 12 tin mỗi trang. Tin nhiều chi nhánh có bộ chọn chỉ chứa các chi nhánh áp dụng; nút đặt bàn đi đến chi nhánh đã chọn. Mô tả ưu tiên bản theo ngôn ngữ giao diện, sau đó bản English nếu có, cuối cùng là tiếng Việt. Ví dụ khách chọn Hoa phồn thể, chưa nhập bản Hoa nhưng có bản Anh thì thấy tiếng Anh; chỉ có bản Việt thì mọi ngôn ngữ thấy tiếng Việt. Tiêu đề giữ nguyên nội dung admin nhập, không tự dịch. Khi hai người cùng sửa, phiên bản cũ bị từ chối và yêu cầu tải lại để tránh ghi đè.

Ẩn tin gỡ tin khỏi bảng tin khách; URL banner đã chia sẻ vẫn truy cập được vì bucket công khai. Ảnh cũ được giữ khi thay banner hoặc khi request lưu lỗi, tránh mất ảnh nếu kết quả ghi database chưa rõ; có thể dọn các object không còn được `promotions.banner_path` tham chiếu trong đợt bảo trì. Chưa có lịch tự hết hạn; admin chủ động ẩn ưu đãi đã kết thúc.

## Kiểm tra

`npm test` kiểm tra quyền, ẩn/hiện, sửa và thay ảnh, lỗi upload/lưu, chống ghi đè và phân trang bằng dịch vụ giả lập. `supabase/tests/schema.sql` kiểm tra RLS, quyền cột, dữ liệu và cấu hình bucket trong PostgreSQL CI; bootstrap Storage chỉ mô phỏng bảng metadata bucket. Smoke test kiểm tra hai route mới và bảng tin trang chủ. Khi triển khai, kiểm tra thêm một lần tải ảnh thật và đăng/ẩn tin trong project thử.
