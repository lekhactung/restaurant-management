# Giải thích code rate limiting trong dự án Restaurant Management

Cập nhật theo mã nguồn ngày **30/11/2026**. Tài liệu mô tả cơ chế đã được viết trong repository, không xác nhận rằng migration, biến môi trường hoặc bản deploy production đã được cấu hình.

Các khối code bên dưới được trích từ mã nguồn hiện tại và chỉ bổ sung chú thích tiếng Việt. Ký hiệu `[L37]` chỉ **dòng 37 trong file gốc**, không phải dòng 37 của tài liệu này. Số dòng là mốc tại thời điểm viết; khi thay đổi mã cần kiểm tra lại. Các đoạn trích dùng để đọc và đối chiếu, không phải các migration mới cần chạy.

## Mục lục

1. [Mục đích và phạm vi](#1-mục-đích-và-phạm-vi)
2. [Hạn mức đang áp dụng](#2-hạn-mức-đang-áp-dụng)
3. [Bản đồ các file](#3-bản-đồ-các-file)
4. [Khai báo policy trong TypeScript](#4-khai-báo-policy-trong-typescript)
5. [Lấy IP đáng tin cậy](#5-lấy-ip-đáng-tin-cậy)
6. [Chuẩn bị và gửi yêu cầu kiểm tra](#6-chuẩn-bị-và-gửi-yêu-cầu-kiểm-tra)
7. [Bộ đếm và hàm SQL](#7-bộ-đếm-và-hàm-sql)
8. [Các điểm tích hợp trong ứng dụng](#8-các-điểm-tích-hợp-trong-ứng-dụng)
9. [Quy trình cho admin](#9-quy-trình-cho-admin)
10. [Ví dụ theo từng nhóm người dùng](#10-ví-dụ-theo-từng-nhóm-người-dùng)
11. [Cách tính lượt và lỗi](#11-cách-tính-lượt-và-lỗi)
12. [Cấu hình, bảo trì và kiểm thử](#12-cấu-hình-bảo-trì-và-kiểm-thử)

## 1. Mục đích và phạm vi

Rate limiting hạn chế số lượt xử lý trong một khoảng thời gian, nhằm giảm spam đặt bàn/phản hồi, dò mật khẩu và lạm dụng chatbot. Các Vercel Functions dùng chung bảng bộ đếm trong Supabase nên tạo thêm instance không tạo thêm hạn mức riêng.

Luồng công khai:

```mermaid
flowchart TD
    A[Request tới ứng dụng] --> B[Firewall Vercel theo cấu hình riêng]
    B --> C[Kiểm tra dữ liệu đầu vào]
    C --> D[checkRateLimit chọn các policy]
    D --> E[RPC Supabase kiểm tra bộ đếm]
    E -->|Còn lượt| F[Xử lý dữ liệu nghiệp vụ hoặc gọi AI]
    E -->|Hết lượt| G[Trả thông báo thời gian chờ]
    E -->|Lỗi cấu hình hoặc kết nối| H[Trả lỗi tạm thời và dừng]
```

Rate limiting khác với xác thực và phân quyền:

| Cơ chế | Câu hỏi được kiểm tra |
| --- | --- |
| Rate limiting | Người gửi còn được xử lý thêm lượt nào trong cửa sổ hiện tại không? |
| Xác thực | Phiên đăng nhập này thuộc tài khoản hợp lệ nào? |
| Phân quyền | Tài khoản đó có quyền thao tác trên chi nhánh/bản ghi này không? |
| Kiểm tra dữ liệu | Nội dung đầu vào có đúng định dạng và quy tắc nghiệp vụ không? |

**Hành vi hiện tại của admin:** giữ giới hạn đăng nhập và kiểm tra IP trước khi tra phiên. Sau khi phiên đã được xác thực, không có bộ đếm theo tài khoản, bộ đếm tải banner, bộ đếm đọc báo cáo hoặc bộ đếm gửi lại email. Trần IP trước xác thực vẫn áp dụng khi admin có cookie thật sự hợp lệ.

Các GET công khai như xem menu/ảnh không gọi bảng bộ đếm trên mỗi lượt tải. Chúng vẫn có thể truy vấn dữ liệu nghiệp vụ, ví dụ đọc ưu đãi hoặc giờ đặt bàn. Đăng xuất và đổi ngôn ngữ không phụ thuộc kho rate limit.

## 2. Hạn mức đang áp dụng

| Policy gọi từ backend | Scope trong database | Hạn mức | Định danh |
| --- | --- | --- | --- |
| Dùng chung | `request_ip` | 120 lượt/60 giây | IP |
| `booking` | `booking_ip` | 3 lượt/300 giây | IP |
| `booking` | `booking_daily` | 20 lượt/86.400 giây | IP |
| `feedback` | `feedback_ip` | 3 lượt/300 giây | IP |
| `feedback` | `feedback_daily` | 50 lượt/86.400 giây | IP |
| `chat` | `chat_ip` | 6 lượt/60 giây | IP |
| `chat` | `chat_daily` | 100 lượt/86.400 giây | IP |
| `chat` | `chat_global` | 30 lượt/60 giây | Chung toàn môi trường |
| `chat` | `chat_global_daily` | 1.000 lượt/86.400 giây | Chung toàn môi trường |
| `login` | `login_ip` | 5 lượt/900 giây | IP |
| `login` | `login_username` | 10 lượt/900 giây | Username |
| `admin_entry` | Chỉ dùng `request_ip` | 120 lượt/60 giây trước tra phiên | IP |

`booking`, `feedback`, `chat` và `login` đều bao gồm `request_ip`. `admin_entry` cũng dùng đúng scope đó, không tạo một trần 120 riêng cho mỗi loại thao tác. Mỗi policy chỉ được chấp nhận khi **tất cả** các hạn mức liên quan còn lượt.

Cửa sổ được tính từ lượt đầu được chấp nhận của từng bộ đếm, không phải phút/ngày lịch. Scope `booking_daily` có nghĩa là cửa sổ 24 giờ, không phải tự đặt lại lúc 00:00 theo giờ Việt Nam.

## 3. Bản đồ các file

| File | Vai trò |
| --- | --- |
| [lib/rate-limit.ts](../lib/rate-limit.ts) | Policy, nhận diện IP/username, HMAC, gọi RPC và trả lỗi đã dịch |
| [lib/db.ts](../lib/db.ts) | Gửi HTTP tới Supabase bằng khóa phía server |
| [Migration bộ đếm](../supabase/migrations/20261130090000_server_rate_limits.sql) | Bảng, quyền truy cập và hàm `consume_rate_limits` |
| [lib/create-booking.ts](../lib/create-booking.ts) | Chặn đặt bàn website trước khi đọc/ghi dữ liệu đặt bàn |
| [Feedback action](../app/(public)/feedback/actions.ts) | Chặn phản hồi trước khi ghi ticket |
| [Chat action](../app/(public)/chat-actions.ts) | Chặn trước truy xuất nguồn và gọi Gemini |
| [Admin actions](../app/admin/actions.ts) | Chặn đăng nhập trước xác thực mật khẩu; gọi kiểm tra truy cập cho tác vụ admin |
| [lib/admin-action-access.ts](../lib/admin-action-access.ts) | Cookie định dạng → giới hạn IP → xác thực phiên |
| [lib/admin-session.ts](../lib/admin-session.ts) | Đối chiếu token phiên, thời hạn và trạng thái tài khoản |
| [docs/rate-limiting.md](rate-limiting.md) | Hướng dẫn kích hoạt, cấu hình và vận hành |

## 4. Khai báo policy trong TypeScript

`Budget` mô tả một bộ đếm; một policy có thể chứa nhiều budget. Backend chọn policy trong mã, không nhận tên policy hoặc số lượt từ biểu mẫu khách.

Nguồn: [lib/rate-limit.ts](../lib/rate-limit.ts#L1), dòng 1–29.

<!-- annotated-source: {"path": "lib/rate-limit.ts", "start": 1, "end": 29, "sha256": "0345799f905fb76167a7ecd29cbd1ef5347d9bc3d3f6e8b8d97f7e391b7cebdb"} -->
```ts
// [L1] Ngăn module này được import vào mã chạy phía trình duyệt.
import "server-only";
// [L2] HMAC tạo định danh ổn định có khóa bí mật; không gửi IP gốc vào bảng bộ đếm.
import { createHmac } from "node:crypto";
// [L3] Kiểm tra chuỗi IP có định dạng IPv4/IPv6 hợp lệ.
import { isIP } from "node:net";
// [L4] Đọc header của request hiện tại bằng API bất đồng bộ của Next.js.
import { headers } from "next/headers";
// [L5] Tái sử dụng kết nối HTTP server → Supabase đã có trong dự án.
import { databaseRequest } from "@/lib/db";
// [L6] Tạo thông báo theo ngôn ngữ giao diện; Locale là kiểu TypeScript.
import { createTranslator, type Locale } from "@/lib/i18n";

// [L8] scope: tên bộ đếm; max: số lượt; seconds: cửa sổ; identity: cách nhóm người gửi.
type Budget = { scope: string; max: number; seconds: number; identity: "ip" | "username" | "global" };
// [L9] Cùng IP dùng chung trần 120 lượt/phút cho mọi policy tham chiếu ipBudget.
const ipBudget: Budget = { scope: "request_ip", max: 120, seconds: 60, identity: "ip" };
const policies = {
  // [L11] Đặt bàn phải qua cả trần IP chung và hai trần dành riêng cho đặt bàn.
  booking: [ipBudget,
    // [L12] 300 giây = 5 phút, đếm riêng theo IP.
    { scope: "booking_ip", max: 3, seconds: 300, identity: "ip" },
    // [L13] 86.400 giây = 24 giờ, hạn chế gửi rải rác kéo dài.
    { scope: "booking_daily", max: 20, seconds: 86400, identity: "ip" }],
  // [L14] Phản hồi có bộ đếm riêng; không dùng hết lượt đặt bàn của cùng IP.
  feedback: [ipBudget,
    { scope: "feedback_ip", max: 3, seconds: 300, identity: "ip" },
    { scope: "feedback_daily", max: 50, seconds: 86400, identity: "ip" }],
  // [L17] Chat kiểm tra cả IP và tổng số lượt của môi trường dùng chung kho/secret.
  chat: [ipBudget,
    { scope: "chat_ip", max: 6, seconds: 60, identity: "ip" },
    { scope: "chat_daily", max: 100, seconds: 86400, identity: "ip" },
    // [L20] Mọi IP dùng chung bộ đếm này vì identity là global.
    { scope: "chat_global", max: 30, seconds: 60, identity: "global" },
    { scope: "chat_global_daily", max: 1000, seconds: 86400, identity: "global" }],
  // [L22] Đăng nhập kiểm tra cả IP và username; tính cả lần thành công lẫn thất bại sau khi qua kiểm tra định dạng.
  login: [ipBudget,
    { scope: "login_ip", max: 5, seconds: 900, identity: "ip" },
    // [L24] Username dùng chung bộ đếm ngay cả khi người gửi đổi IP.
    { scope: "login_username", max: 10, seconds: 900, identity: "username" }],
  // [L25] Admin chỉ kiểm tra IP trước xác thực; không có budget theo tài khoản sau xác thực.
  admin_entry: [ipBudget],
// [L26] as const giữ kiểu literal; satisfies kiểm tra cấu trúc cấu hình lúc biên dịch.
} as const satisfies Record<string, readonly Budget[]>;

// [L28] Chỉ cho lập trình viên gọi những tên policy đã khai báo; đây không phải kiểm tra quyền runtime.
type Policy = keyof typeof policies;
// [L29] locale chọn ngôn ngữ; username chỉ cần cho policy đăng nhập.
type Options = { locale?: Locale; username?: string };
```

`scope` khác nhau sẽ tách bộ đếm, kể cả khi định danh giống nhau. Chuyển chi nhánh, thay số điện thoại, đổi ngôn ngữ hoặc mở tab mới không tạo bộ đếm IP mới vì các thông tin đó không tham gia khóa.

## 5. Lấy IP đáng tin cậy

Nguồn: [lib/rate-limit.ts](../lib/rate-limit.ts#L31), dòng 31–45.

<!-- annotated-source: {"path": "lib/rate-limit.ts", "start": 31, "end": 45, "sha256": "4c18c730cdeb731ddf763817fb3f8c3227239dc0ad5470581888fc156c305ed9"} -->
```ts
// [L31] Hàm nội bộ lấy định danh IP cho các budget cần IP.
async function clientIp() {
  // [L32] Vercel đặt biến môi trường này; không lấy cờ môi trường từ request của khách.
  const onVercel = process.env.VERCEL === "1";
  // [L33] Khi phát triển ngoài Vercel, mọi request dùng nhóm local để dễ thử nghiệm.
  if (!onVercel && process.env.NODE_ENV !== "production") return "local";
  // [L34] Production ngoài Vercel phải có cấu hình proxy đáng tin cậy một cách rõ ràng.
  if (!onVercel && process.env.RATE_LIMIT_TRUST_PROXY !== "1") {
    // [L35] Không biết nguồn IP đáng tin cậy thì dừng; lỗi được chuyển thành thông báo trong checkRateLimit.
    throw new Error("A trusted proxy is required");
  }
  // [L37] await vì headers() là API bất đồng bộ.
  const requestHeaders = await headers();
  const forwarded = onVercel
    // [L39] Ưu tiên header IP của Vercel; toán tử ?? chỉ dùng giá trị sau khi giá trị trước là null/undefined.
    ? requestHeaders.get("x-vercel-forwarded-for") ?? requestHeaders.get("x-forwarded-for")
    // [L40] Ngoài Vercel, chỉ đọc X-Forwarded-For khi đã bật chế độ tin proxy.
    : requestHeaders.get("x-forwarded-for");
  // [L41] Tách danh sách proxy, lấy IP đầu tiên và bỏ khoảng trắng.
  const ip = forwarded?.split(",")[0]?.trim();
  // [L42] Loại header rỗng hoặc không phải IP.
  if (!ip || !isIP(ip)) throw new Error("Client IP is unavailable");
  // Equivalent IPv6 spellings must share a counter.
  // [L44] Chuẩn hóa cách viết IPv6 tương đương để chúng không tạo nhiều bộ đếm khác nhau.
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname.slice(1, -1) : ip;
}
```

`RATE_LIMIT_TRUST_PROXY=1` chỉ phù hợp khi proxy do bạn kiểm soát ghi đè header IP và client không truy cập trực tiếp ứng dụng. Vercel không cần bật biến này. Trong local, header IP khách tự gửi không tạo các nhóm thử nghiệm riêng: code chủ động dùng chuỗi `local`.

## 6. Chuẩn bị và gửi yêu cầu kiểm tra

### 6.1. Quy ước đầu ra và tạo danh sách kiểm tra

`checkRateLimit()` trả `null` khi được phép, hoặc một chuỗi lỗi để bên gọi dừng tác vụ. Hàm không tự ghi đặt bàn, gửi email hay gọi AI.

Nguồn: [lib/rate-limit.ts](../lib/rate-limit.ts#L48), dòng 48–65.

<!-- annotated-source: {"path": "lib/rate-limit.ts", "start": 48, "end": 65, "sha256": "0f5d5e55dce094992723c81b7a37f1ca28089e00a37c8dc1f2c172e9714c0b75"} -->
```ts
// [L48] Promise<string | null>: kết quả bất đồng bộ là thông báo chặn hoặc null.
export async function checkRateLimit(policy: Policy, options: Options = {}): Promise<string | null> {
  // [L49] Mặc định tiếng Việt nếu bên gọi không truyền locale.
  const t = createTranslator(options.locale ?? "vi");
  try {
    // [L51] Secret lấy từ môi trường server, không từ biểu mẫu hoặc query string.
    const secret = process.env.RATE_LIMIT_SECRET?.trim();
    // [L52] Chấp nhận 64–128 ký tự hex; quy trình vận hành khuyến nghị sinh 64 ký tự.
    if (!secret || !/^[0-9a-f]{64,128}$/i.test(secret)) throw new Error("Missing rate limit secret");
    // [L53] Lấy toàn bộ budget của policy do backend chọn.
    const budgets: readonly Budget[] = policies[policy];
    // [L54] Chỉ cần lấy IP nếu ít nhất một budget sử dụng IP.
    const ip = budgets.some(budget => budget.identity === "ip") ? await clientIp() : "";
    // [L55] Chuẩn hóa username; mọi người cùng dùng định danh all cho budget global.
    const identities = { ip, username: options.username?.trim().toLowerCase(), global: "all" };
    // [L56] Biến mỗi budget thành một phần tử JSON mà hàm SQL hiểu được.
    const checks = budgets.map(budget => {
      // [L57] Chọn ip, username hoặc all theo identity đã cấu hình.
      const identity = identities[budget.identity];
      // [L58] Định danh phải tồn tại và có độ dài giới hạn; tránh tự tạo nhóm dự phòng sai.
      if (!identity || identity.length > 128) throw new Error("Missing rate limit identity");
      return {
        // [L60] Giữ tên phạm vi để tách các hạn mức ngắn hạn/ngày/chức năng.
        scope: budget.scope,
        // [L61] HMAC-SHA256 của [scope, identity]; cùng dữ liệu và secret tạo cùng khóa trên mọi instance.
        subject_hash: createHmac("sha256", secret).update(JSON.stringify([budget.scope, identity])).digest("hex"),
        // [L62] Đổi tên trường max của TypeScript thành max_requests của SQL.
        max_requests: budget.max,
        // [L63] Đổi tên seconds thành window_seconds; mọi giá trị là thời lượng, không phải thời điểm.
        window_seconds: budget.seconds,
      };
    });
```

Ví dụ với cùng IP `192.0.2.7`, hai đầu vào HMAC `['booking_ip', '192.0.2.7']` và `['feedback_ip', '192.0.2.7']` tạo hai mã khác nhau. IP gốc không được lưu trong bảng bộ đếm. Đây là băm có khóa, không phải mã hóa để giải mã lại IP.

Định danh không bao gồm hostname, chi nhánh hoặc ngôn ngữ. Các domain trỏ vào cùng ứng dụng vẫn chia sẻ hạn mức backend khi IP, database và secret giống nhau. Preview nên tách kho/secret khỏi production để tránh dùng chung lượt.

### 6.2. Gọi RPC, kiểm tra phản hồi và xử lý lỗi

Nguồn: [lib/rate-limit.ts](../lib/rate-limit.ts#L66), dòng 66–80.

<!-- annotated-source: {"path": "lib/rate-limit.ts", "start": 66, "end": 80, "sha256": "1946f8e475111b27ba848242d960fb8b186fc8be605878ec1327b46ab358f9ec"} -->
```ts
    // [L66] Gửi một RPC chứa tất cả budget; generic TypeScript không thay thế kiểm tra dữ liệu runtime.
    const result = await databaseRequest<{ allowed: boolean; retry_after: number }>("rpc/consume_rate_limits", {}, {
      // [L67] POST JSON p_checks là tham số của hàm consume_rate_limits.
      method: "POST", body: JSON.stringify({ p_checks: checks }),
    });
    // [L69] Kiểm tra allowed thật sự là boolean và retry_after là số nguyên.
    if (typeof result?.allowed !== "boolean" || !Number.isInteger(result.retry_after)
      // [L70] Thời gian chờ phải nằm trong phạm vi mà cấu hình SQL cho phép.
      || result.retry_after < 0 || result.retry_after > 86400
      // [L71] Được phép thì thời gian chờ bằng 0; bị chặn thì thời gian chờ phải lớn hơn 0.
      || (result.allowed && result.retry_after !== 0) || (!result.allowed && result.retry_after === 0)) {
      // [L72] Phản hồi sai cấu trúc cũng dừng thao tác thay vì mặc định cho qua.
      throw new Error("Invalid rate limit response");
    }
    // [L74] null cho phép; chuỗi đã dịch yêu cầu chờ số giây SQL tính được.
    return result.allowed ? null : t("Bạn thao tác quá nhanh. Vui lòng thử lại sau {seconds} giây.", { seconds: result.retry_after });
  // [L75] Bắt lỗi secret, IP, kết nối, HTTP hoặc dữ liệu RPC.
  } catch {
    // Never log IPs, account names, secrets or database responses.
    // [L77] Chỉ log thông báo chung; không log IP, username, secret hoặc nội dung trả về từ DB.
    console.error("Rate limit check unavailable");
    // [L78] Fail closed: không kiểm tra được thì báo lỗi tạm thời và dừng tác vụ.
    return t("Tạm thời chưa kiểm tra được giới hạn. Vui lòng thử lại sau.");
  }
}
```

### 6.3. databaseRequest gửi request như thế nào?

Hàm dùng cấu hình Supabase phía server. Với resource `rpc/consume_rate_limits`, URL được ghép thành đường dẫn `/rest/v1/rpc/consume_rate_limits` trên project Supabase.

Nguồn: [lib/db.ts](../lib/db.ts#L19), dòng 19–33.

<!-- annotated-source: {"path": "lib/db.ts", "start": 19, "end": 33, "sha256": "11bdb292a2a9588f2aa8ef0c22a4e8e92e81ea8cad27186ec3ee01d62c4e56cd"} -->
```ts
// [L19] Hàm HTTP dùng chung; kiểu generic T mô tả kết quả mong đợi cho TypeScript.
export async function databaseRequest<T = void>(resource: DatabaseResource, query: Record<string, string> = {}, options: RequestInit = {}): Promise<T> {
  // [L20] getDatabaseConfig kiểm tra URL HTTPS và secret key có cấu hình.
  const { projectUrl, secretKey } = getDatabaseConfig();
  // [L21] Ghép resource vào Data API của Supabase.
  const url = new URL(`/rest/v1/${resource}`, projectUrl);
  // [L22] Tiếp tục kiểm tra HTTPS trên URL cuối cùng.
  if (url.protocol !== "https:") throw new Error("SUPABASE_URL must use HTTPS.");
  url.search = new URLSearchParams(query).toString();
  const headers = new Headers(options.headers);
  // [L25] Khóa Supabase chỉ gửi từ server trong header apikey.
  headers.set("apikey", secretKey);
  // [L26] Nội dung request là JSON.
  headers.set("Content-Type", "application/json");

  const response = await fetch(url, {
    // [L29] Nhận method/body từ bên gọi checkRateLimit.
    ...options,
    headers,
    // [L31] Không cache quyết định cho phép/từ chối của request trước.
    cache: "no-store",
    // [L32] Giới hạn thời gian chờ HTTP 10 giây.
    signal: AbortSignal.timeout(10_000),
  });
```

Phần còn lại của `databaseRequest` kiểm tra HTTP thành công rồi đọc JSON. Khi Supabase báo lỗi HTTP, hàm ném lỗi đã lược bỏ dữ liệu nhạy cảm; `checkRateLimit` chuyển nó thành thông báo tạm thời.

## 7. Bộ đếm và hàm SQL

### 7.1. Bảng lưu và quyền truy cập

Nguồn: [supabase/migrations/20261130090000_server_rate_limits.sql](../supabase/migrations/20261130090000_server_rate_limits.sql#L1), dòng 1–15.

<!-- annotated-source: {"path": "supabase/migrations/20261130090000_server_rate_limits.sql", "start": 1, "end": 15, "sha256": "71334090bec49933c977187efb2b3ef7ed19dcaeb7f0fa68bf812c06e71e6841"} -->
```sql
-- Shared admission counters for server actions. No client can read or consume them.
-- [L2] Tạo bảng dùng chung; migration có thể chạy lại mà không tạo bảng trùng.
create table if not exists public.rate_limit_counters (
  -- [L3] scope là tên bộ đếm, giới hạn định dạng và chiều dài.
  scope text not null check (scope ~ '^[a-z_]{1,48}$'),
  -- [L4] Mã HMAC-SHA256 có đúng 64 ký tự hex thường; không phải IP hoặc username gốc.
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),
  -- [L5] Số lượt hữu hạn; cho phép thêm 1 để nhận diện lần vượt trần trước khi rollback.
  hits integer not null check (hits between 1 and 100001),
  -- [L6] Thời điểm cửa sổ hiện tại kết thúc, có thông tin múi giờ.
  resets_at timestamptz not null,
  -- [L7] Mỗi cặp phạm vi/định danh chỉ có một hàng, được tái sử dụng qua các cửa sổ.
  primary key (scope, subject_hash)
);

-- [L10] Index hỗ trợ truy vấn dọn những bộ đếm hết hạn.
create index if not exists rate_limit_counters_by_expiry
  on public.rate_limit_counters (resets_at);

-- [L13] Bật Row Level Security cho bảng.
alter table public.rate_limit_counters enable row level security;
-- [L14] Thu hồi quyền mặc định trước khi cấp đúng quyền cần dùng.
revoke all on public.rate_limit_counters from public, anon, authenticated, service_role;
-- [L15] Backend được đọc/tạo/cập nhật; không được DELETE trực tiếp bằng service_role.
grant select, insert, update on public.rate_limit_counters to service_role;
```

Một người có thể có nhiều hàng do có nhiều scope, nhưng bảng không lưu một dòng lịch sử cho từng request. RLS và quyền SQL chặn `anon`/`authenticated`; backend dùng khóa bí mật tương ứng với `service_role` để gọi RPC.

### 7.2. Khai báo hàm, biến và kiểm tra dữ liệu

Nguồn: [supabase/migrations/20261130090000_server_rate_limits.sql](../supabase/migrations/20261130090000_server_rate_limits.sql#L17), dòng 17–53.

<!-- annotated-source: {"path": "supabase/migrations/20261130090000_server_rate_limits.sql", "start": 17, "end": 53, "sha256": "f5e3630df6cfadc213f36132a389cd332d56c8c969e25895b44fcc5ea6001559"} -->
```sql
-- [L17] Nhận một mảng JSON chứa các budget của đúng một lần kiểm tra.
create or replace function public.consume_rate_limits(p_checks jsonb)
-- [L18] Trả JSON gồm allowed và retry_after.
returns jsonb
language plpgsql
-- [L20] Chạy bằng quyền của bên gọi; không tự nâng lên quyền chủ sở hữu hàm.
security invoker
-- [L21] Đường tìm kiếm schema rỗng; tên bảng trong hàm được ghi rõ public.
set search_path = ''
as $$
declare
  -- [L24] Biến chứa budget đang duyệt trong vòng lặp.
  check_row record;
  -- [L25] Lấy thời gian từ database, không nhận đồng hồ do client cung cấp.
  checked_at timestamptz := clock_timestamp();
  -- [L26] Nhận số lượt sau UPSERT.
  current_hits integer;
  -- [L27] Nhận thời điểm hết hạn sau UPSERT.
  current_reset timestamptz;
  -- [L28] Ban đầu NULL; có giá trị khi ít nhất một budget đã hết.
  retry_after integer;
begin
  -- [L30] Chỉ nhận JSON dạng mảng, không nhận null/object đơn.
  if p_checks is null or jsonb_typeof(p_checks) <> 'array' then
    raise invalid_parameter_value using message = 'Invalid rate limit checks';
  end if;
  -- [L33] Mỗi lần kiểm tra chỉ có 1–8 budget.
  if jsonb_array_length(p_checks) not between 1 and 8 then
    raise invalid_parameter_value using message = 'Invalid rate limit checks';
  end if;

  for check_row in
    -- [L38] Chuyển từng phần tử JSON thành record với các kiểu SQL rõ ràng.
    select * from jsonb_to_recordset(p_checks)
      as c(scope text, subject_hash text, max_requests integer, window_seconds integer)
  loop
    -- [L41] Kiểm tra scope, mã băm, số lượt và thời lượng trước khi ghi counter.
    if check_row.scope is null or check_row.scope !~ '^[a-z_]{1,48}$'
      or check_row.subject_hash is null or check_row.subject_hash !~ '^[0-9a-f]{64}$'
      -- [L43] Trần tối đa SQL là 100.000 lượt cho một budget.
      or check_row.max_requests is null or check_row.max_requests not between 1 and 100000
      -- [L44] Cửa sổ tối đa SQL là 86.400 giây.
      or check_row.window_seconds is null or check_row.window_seconds not between 1 and 86400 then
      raise invalid_parameter_value using message = 'Invalid rate limit checks';
    end if;
  end loop;
  -- [L48] Không cho truyền lặp cùng một cặp scope/subject_hash trong một RPC.
  if exists (
    select 1 from jsonb_to_recordset(p_checks) as c(scope text, subject_hash text)
    group by scope, subject_hash having count(*) > 1
  ) then
    -- [L52] Báo lỗi cấu hình đầu vào; TypeScript sẽ dừng thao tác.
    raise invalid_parameter_value using message = 'Duplicate rate limit checks';
  end if;
```

Các kiểm tra SQL bảo vệ trước lỗi cấu hình hoặc payload RPC sai. Trình duyệt không được quyền tự gọi RPC này để chọn số lượt tùy ý.

### 7.3. Tăng lượt, tính thời gian chờ và rollback

Nguồn: [supabase/migrations/20261130090000_server_rate_limits.sql](../supabase/migrations/20261130090000_server_rate_limits.sql#L55), dòng 55–87.

<!-- annotated-source: {"path": "supabase/migrations/20261130090000_server_rate_limits.sql", "start": 55, "end": 87, "sha256": "8e81b3ec34a16506937fa18b554e9f8e50452e268fb662c01041e05f2352b375"} -->
```sql
  -- The exception block rolls back every counter if any budget is exhausted.
  -- Stable lock ordering avoids deadlocks between requests sharing several budgets.
  -- [L57] Khối con có EXCEPTION tạo ranh giới để hoàn tác các thay đổi bộ đếm khi từ chối.
  begin
    for check_row in
      -- [L59] Duyệt các budget đã được kiểm tra định dạng ở phía trên.
      select * from jsonb_to_recordset(p_checks)
        as c(scope text, subject_hash text, max_requests integer, window_seconds integer)
      -- [L61] Khóa các hàng theo thứ tự nhất quán để tránh deadlock giữa các RPC có chung nhiều bộ đếm.
      order by scope, subject_hash
    loop
      -- [L63] UPSERT một hàng định danh; các request đồng thời phải cập nhật qua khóa của PostgreSQL.
      insert into public.rate_limit_counters as counter (scope, subject_hash, hits, resets_at)
      -- [L64] Bộ đếm mới bắt đầu ở 1.
      values (check_row.scope, check_row.subject_hash, 1,
        -- [L65] Đặt thời điểm kết thúc bằng thời gian DB cộng thời lượng của budget.
        checked_at + make_interval(secs => check_row.window_seconds))
      -- [L66] Nếu cặp scope/subject_hash đã tồn tại thì cập nhật hàng đó.
      on conflict (scope, subject_hash) do update set
        -- [L67] Hết cửa sổ cũ thì bắt đầu lại ở 1.
        hits = case when counter.resets_at <= checked_at then 1
          -- [L68] Còn cửa sổ thì tăng 1; least giới hạn giá trị trung gian ở max + 1.
          else least(counter.hits + 1, check_row.max_requests + 1) end,
        -- [L69] Chỉ đổi thời điểm kết thúc khi cửa sổ cũ đã hết.
        resets_at = case when counter.resets_at <= checked_at then excluded.resets_at
          -- [L70] Lượt mới không kéo dài cửa sổ đang hoạt động.
          else counter.resets_at end
      -- [L71] Lấy số lượt và thời điểm hết hạn từ chính hàng vừa được cập nhật.
      returning hits, resets_at into current_hits, current_reset;

      -- [L73] Lượt bằng max vẫn được chấp nhận; lớn hơn max mới bị từ chối.
      if current_hits > check_row.max_requests then
        -- [L74] Giữ thời gian chờ lớn nhất giữa các budget bị vượt.
        retry_after := greatest(coalesce(retry_after, 0), 1,
          -- [L75] Đổi chênh lệch thời gian thành giây, làm tròn lên; tối thiểu 1 giây.
          ceil(extract(epoch from (current_reset - checked_at)))::integer);
      end if;
    end loop;
    -- [L78] Sau khi duyệt hết, biết request có vượt ít nhất một hạn mức hay không.
    if retry_after is not null then
      -- [L79] Mã P0429 chỉ dùng nội bộ PostgreSQL để kích hoạt rollback khối con, không phải HTTP 429.
      raise sqlstate 'P0429' using message = 'Rate limit reached';
    end if;
  -- [L81] Bắt đúng lỗi hạn mức; các lỗi DB khác tiếp tục lan ra để backend xử lý an toàn.
  exception when sqlstate 'P0429' then
    -- [L82] Các thay đổi trong khối con đã bị rollback; trả quyết định từ chối và số giây cần chờ.
    return jsonb_build_object('allowed', false, 'retry_after', retry_after);
  end;

  -- [L85] Tất cả budget còn lượt: trả được phép, giữ lại thay đổi counters khi RPC hoàn tất thành công.
  return jsonb_build_object('allowed', true, 'retry_after', 0);
end;
$$;
```

Ví dụ IP đã dùng đủ 3 lượt đặt bàn/5 phút nhưng mới dùng 3/20 lượt ngày. Lần thứ tư có thể tạm tăng các counter trong khối con; sau khi phát hiện vượt trần, **mọi cập nhật của lượt kiểm tra đó được rollback**. Bộ đếm ngày và trần IP chung không bị tiêu tốn thêm bởi lần bị từ chối.

Nếu cả cửa sổ ngắn và cửa sổ ngày đều đã hết lượt, UI nhận thời gian chờ dài hơn, để người dùng không bị yêu cầu thử lại trước khi tất cả điều kiện có thể được đáp ứng.

Đây là cửa sổ cố định tính từ lượt đầu, không phải sliding window. Các lượt gửi sát hai phía của ranh giới cửa sổ có thể tạo thành một đợt dồn request dù mỗi cửa sổ riêng vẫn không vượt max.

### 7.4. Quyền gọi RPC

Nguồn: [supabase/migrations/20261130090000_server_rate_limits.sql](../supabase/migrations/20261130090000_server_rate_limits.sql#L89), dòng 89–91.

<!-- annotated-source: {"path": "supabase/migrations/20261130090000_server_rate_limits.sql", "start": 89, "end": 91, "sha256": "2f5696b43b55344aa409528266ef715d731b1b380a0bbf667640befe50125dad"} -->
```sql
-- [L89] Không cho người gọi công khai hoặc Supabase Auth user tự gọi hàm đếm.
revoke all on function public.consume_rate_limits(jsonb) from public, anon, authenticated;
-- [L90] Chỉ backend với vai trò service_role được thực thi RPC.
grant execute on function public.consume_rate_limits(jsonb) to service_role;
-- [L91] Yêu cầu PostgREST tải lại metadata để nhận diện hàm RPC.
notify pgrst, 'reload schema';
```

## 8. Các điểm tích hợp trong ứng dụng

### 8.1. Đặt bàn công khai

Server Action chọn cố định nguồn `website`; không đọc trường source do khách tự gửi.

Nguồn: [app/(public)/booking/actions.ts](../app/(public)/booking/actions.ts#L8), dòng 8–11.

<!-- annotated-source: {"path": "app/(public)/booking/actions.ts", "start": 8, "end": 11, "sha256": "d9c4dafcc01086db5326b49a3d7d2d7d46184b579120165597a23e1108eb669e"} -->
```ts
export async function submitBooking(_previous: BookingResult, form: FormData): Promise<BookingResult> {
  // [L9] Lấy ngôn ngữ giao diện của request.
  const { locale } = await getI18n();
  // [L10] Nguồn website được backend quyết định; khách không đổi thành phone/facebook để né policy.
  return createBooking(form, getBranch(form.get("branchId")), "website", locale);
}
```

Nguồn: [lib/create-booking.ts](../lib/create-booking.ts#L35), dòng 35–39.

<!-- annotated-source: {"path": "lib/create-booking.ts", "start": 35, "end": 39, "sha256": "9a0a1ae7e236a53f85ad53dee246d5033fd10f4822f05de7db0fbcf468e49859"} -->
```ts
  // [L35] Đoạn này nằm sau các kiểm tra định dạng nhẹ của dữ liệu đặt bàn.
  try {
    // [L36] Chỉ luồng website dùng hạn mức khách; luồng admin có kiểm tra truy cập riêng.
    if (source === "website") {
      // [L37] Kiểm tra các budget booking trong một RPC.
      const blocked = await checkRateLimit("booking", { locale });
      // [L38] Return sớm: chưa đọc bản ghi đặt bàn, chưa ghi đặt bàn và chưa gửi email.
      if (blocked) return { error: blocked };
    }
```

`createAdminBooking` chỉ cho nguồn ngoài website sau khi đã xác thực admin, kiểm tra chi nhánh và kiểm tra giá trị nguồn. Điều kiện `source === 'website'` không phải một cơ chế tin giá trị do khách công khai tự khai.

### 8.2. Phản hồi khách hàng

Nguồn: [app/(public)/feedback/actions.ts](../app/(public)/feedback/actions.ts#L32), dòng 32–38.

<!-- annotated-source: {"path": "app/(public)/feedback/actions.ts", "start": 32, "end": 38, "sha256": "b2474f9443e057bc710fe8a541dcf6edf5ba03afd616117cbc1c91c2d1b7a40a"} -->
```ts
  // [L32] Bắt đầu phần có truy cập dịch vụ, sau kiểm tra nội dung/chi nhánh/thời gian/số điện thoại.
  try {
    // [L33] Dùng policy feedback, tách khỏi bộ đếm đặt bàn.
    const blocked = await checkRateLimit("feedback", { locale });
    // [L34] Bị chặn thì không chạy POST tạo feedback_tickets ở phía dưới.
    if (blocked) return { error: blocked };
    // [L35] Chỉ request đã được chấp nhận mới đi tới bước lưu ticket.
    const [created] = await databaseRequest<{ ticket_number: number }[]>("feedback_tickets", { on_conflict: "id", select: "ticket_number" }, {
      // [L36] Chống tạo trùng cùng mã yêu cầu vẫn được giữ; rate limit không thay thế idempotency.
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      // [L37] Dữ liệu nghiệp vụ được lưu riêng, không nằm trong bảng rate_limit_counters.
      body: JSON.stringify({ id, branch_id: branch.id, dining_at: `${diningAt}:00+07:00`, customer_phone: customerPhone, staff_name: staffName, content }),
    });
```

### 8.3. Chatbot

Nguồn: [app/(public)/chat-actions.ts](../app/(public)/chat-actions.ts#L14), dòng 14–22.

<!-- annotated-source: {"path": "app/(public)/chat-actions.ts", "start": 14, "end": 22, "sha256": "15c067aff6eb6ffd6cc353a3c53a93a07f57f983e7dc51e831641758158a591f"} -->
```ts
  try {
    // [L15] Ngôn ngữ của thông báo giới hạn lấy từ giao diện.
    const { locale } = await getI18n();
    // [L16] Áp cả hạn mức IP, hạn mức ngày và hạn mức chat toàn môi trường.
    const blocked = await checkRateLimit("chat", { locale });
    // [L17] Bị chặn thì không truy xuất nguồn và không gọi Gemini.
    if (blocked) return { error: blocked };

    // Only the server selects branches and sources for this public question.
    // [L20] Chỉ xử lý câu hỏi sau khi được phép.
    const question = input.trim();
    // [L21] Backend tự chọn nguồn và chi nhánh; không tin mã nguồn/chi nhánh do client tự khai.
    const { branches, sources, language } = retrieveQuestionSources(question, locale);
    // [L22] Gọi tạo câu trả lời sau khi đã qua cổng giới hạn.
    const result = await generateRagAnswer(question, branches.map(branch => branch.name).join(", "), sources, branches, language);
```

Chat đã được chấp nhận vẫn tính lượt nếu không có nguồn phù hợp hoặc Gemini dùng câu trả lời dự phòng. Hạn mức này đếm lượt hỏi được cho xử lý, không phải số request Gemini đã thành công hoặc số token AI đã dùng.

### 8.4. Đăng nhập admin

Nguồn: [app/admin/actions.ts](../app/admin/actions.ts#L15), dòng 15–27.

<!-- annotated-source: {"path": "app/admin/actions.ts", "start": 15, "end": 27, "sha256": "fb30ef57e0073722153c1c569cbc26221ff33340fd9a988bbd2c53162ad8d4f7"} -->
```ts
export async function signIn(_previous: string, form: FormData) {
  const { t, locale } = await getI18n();
  // [L17] Chuẩn hóa username trước khi tạo khóa giới hạn và tra tài khoản.
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  // [L18] Mật khẩu không được gửi vào bộ đếm hoặc log.
  const password = String(form.get("password") ?? "");
  // [L19] Định dạng sai được từ chối bằng kiểm tra nhẹ, trước khi gọi RPC hoặc scrypt.
  if (!/^[a-z0-9][a-z0-9._@-]{1,63}$/.test(username) || password.length < 24 || password.length > 128) {
    return t("Tên đăng nhập hoặc mật khẩu không đúng.");
  }
  try {
    // [L23] Kiểm tra trần IP chung, 5 lần/15 phút/IP và 10 lần/15 phút/username.
    const blocked = await checkRateLimit("login", { locale, username });
    // [L24] Bị chặn thì không tra tài khoản và không tính hash mật khẩu.
    if (blocked) return blocked;
    // [L25] Sau khi qua hạn mức mới xác thực mật khẩu và trạng thái tài khoản.
    const account = await authenticateAdmin(username, password);
    // [L26] Mật khẩu sai vẫn đã tiêu tốn lượt đăng nhập được chấp nhận ở dòng 23.
    if (!account) return t("Tên đăng nhập hoặc mật khẩu không đúng.");
    // [L27] Đúng thông tin thì tạo phiên; lần đăng nhập thành công cũng được tính lượt.
    await startAdminSession(account);
```

## 9. Quy trình cho admin

### 9.1. Kiểm tra IP trước khi xác thực phiên

Thứ tự này giữ giới hạn IP trước xác thực, đồng thời bỏ các hạn mức tài khoản/tác vụ sau xác thực theo yêu cầu hiện tại.

```mermaid
flowchart TD
    A[Request trang hoặc tác vụ admin] --> B{Cookie đúng định dạng?}
    B -->|Không| C[Từ chối hoặc hiển thị đăng nhập]
    B -->|Có| D[Kiểm tra request_ip: 120 lượt/phút]
    D -->|Bị chặn hoặc lỗi| E[Dừng trước truy vấn phiên]
    D -->|Được phép| F[Xác thực phiên trong database]
    F -->|Không hợp lệ| C
    F -->|Hợp lệ| G[Kiểm tra quyền và xử lý tác vụ]
```

Nguồn: [lib/admin-action-access.ts](../lib/admin-action-access.ts#L1), dòng 1–27.

<!-- annotated-source: {"path": "lib/admin-action-access.ts", "start": 1, "end": 27, "sha256": "97aa834fb2f63521b830dba491942c90713d153db7645fb8dc005b4ca8a6e0ea"} -->
```ts
// [L1] Module kiểm tra truy cập chỉ chạy phía server.
import "server-only";
import { cookies } from "next/headers";
// [L3] React cache dùng để dùng lại kết quả trong phạm vi render server.
import { cache } from "react";
import { getAdminAccess } from "@/lib/admin-session";
import { checkRateLimit } from "@/lib/rate-limit";
import { createTranslator, type Locale } from "@/lib/i18n";

// [L8] Hàm dùng chung cho trang đọc và Server Action admin.
async function getVerifiedAccess(locale: Locale) {
  const t = createTranslator(locale);
  // [L10] Thông báo thiếu/hết phiên được dịch theo locale.
  const unauthenticated = t("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  // Reject absent or malformed cookies without spending a database request.
  // [L12] Đọc token từ cookie HttpOnly, không đọc accountId hoặc quyền do biểu mẫu khai.
  const token = (await cookies()).get("lsm_admin")?.value;
  // [L13] Đúng 43 ký tự base64url chỉ là kiểm tra định dạng, chưa chứng minh đã đăng nhập.
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return { access: null, error: unauthenticated, limited: false };
  // [L14] Chỉ kiểm tra trần IP chung trước khi biết cookie thuộc tài khoản thật hay không.
  const entryError = await checkRateLimit("admin_entry", { locale });
  // [L15] limited=true còn dùng cho lỗi không kiểm tra được kho bộ đếm; giữ nguyên cookie.
  if (entryError) return { access: null, error: entryError, limited: true };
  // [L16] Tra và xác thực phiên bằng database ở bước tiếp theo.
  const access = await getAdminAccess();
  // [L17] Cookie giả, hết hạn, tài khoản bị khóa hoặc phiên bị thu hồi không được cấp access.
  if (!access) return { access: null, error: unauthenticated, limited: false };
  // Once authenticated, business actions and page reads have no account quota.
  // [L19] Phiên hợp lệ đi tiếp; không gọi thêm policy admin/upload/email theo tài khoản.
  return { access, error: "", limited: false };
}

// [L22] Các tác vụ quản trị gọi hàm này trước phần dữ liệu nghiệp vụ.
export async function getAdminActionAccess(locale: Locale) {
  return getVerifiedAccess(locale);
}

// Layout and page share admission once within a server render, never across users.
// [L27] Layout/page cùng locale dùng lại kết quả trong một lần render; không cache chung giữa người dùng.
export const getAdminPageAccess = cache((locale: Locale) => getVerifiedAccess(locale));
```

`getAdminPageAccess` được các trang dashboard, báo cáo, phản hồi, ưu đãi và cài đặt sử dụng trước khi đọc dữ liệu. `getAdminActionAccess` được các action tạo/cập nhật đặt bàn, chỉnh giờ, đổi trạng thái phản hồi và quản lý ưu đãi sử dụng trước phần nghiệp vụ.

Không có hạn mức tài khoản sau xác thực **không đồng nghĩa miễn trần IP**. Mỗi lần kiểm tra đầu vào admin vẫn gọi `admin_entry`. Bộ đếm tăng theo số lần kiểm tra được chấp nhận, không chỉ số click; render hoặc request bổ sung có thể phát sinh kiểm tra. Cache ở trên giảm trùng lặp giữa layout và page trong cùng lần render.

### 9.2. getAdminAccess xác thực điều gì?

Nguồn: [lib/admin-session.ts](../lib/admin-session.ts#L31), dòng 31–45.

<!-- annotated-source: {"path": "lib/admin-session.ts", "start": 31, "end": 45, "sha256": "d419b7b80c875c5c99bb7b86ade2b357202e4b8abcfbd6db48f6acc332116096"} -->
```ts
// [L31] Dùng lại kết quả tra phiên trong phạm vi React server request/render phù hợp.
export const getAdminAccess = cache(async () => {
  // [L32] Lấy token cookie đang được trình duyệt gửi.
  const token = (await cookies()).get(cookieName)?.value;
  // [L33] Phòng vệ thêm với cookie thiếu/sai định dạng.
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  // [L34] Tra bảng phiên và tài khoản liên quan.
  const [session] = await databaseRequest<{
    auth_version: string | null;
    admin: { id: string; branch_id: string; is_active: boolean; is_master: boolean; auth_version: string } | null;
  }[]>("admin_sessions", {
    // [L38] Băm SHA-256 token rồi so với token_hash; chỉ lấy phiên chưa hết hạn theo thời gian server.
    token_hash: `eq.${sessionHash(token)}`, expires_at: `gt.${Date.now()}`,
    // [L39] Lấy ID, chi nhánh, trạng thái và quyền từ database; inner join yêu cầu có tài khoản liên quan.
    select: "auth_version,admin:admins!inner(id,branch_id,is_active,is_master,auth_version)", limit: "1",
  });
  const admin = session?.admin;
  // [L42] Chi nhánh cũng phải là một chi nhánh mà ứng dụng nhận diện được.
  const branch = getBranch(admin?.branch_id);
  // [L43] Tài khoản phải hoạt động và phiên bản xác thực phải khớp, để thay đổi tài khoản có thể thu hồi phiên cũ.
  return admin?.is_active && session.auth_version === admin.auth_version && branch
    // [L44] Chỉ trả thông tin quyền tối thiểu; không trả token hoặc hash mật khẩu cho client.
    ? { id: admin.id, branch, isMaster: admin.is_master === true } : null;
});
```

Token phiên được sinh ngẫu nhiên khi đăng nhập và có thời hạn 8 giờ. `sessionHash` dùng SHA-256 cho token ngẫu nhiên; nó khác với HMAC dùng `RATE_LIMIT_SECRET` để định danh bộ đếm. Xoay `RATE_LIMIT_SECRET` làm thay đổi khóa rate limit, không tự thu hồi phiên admin.

Sau khi có `access`, các tác vụ vẫn áp điều kiện quyền chi nhánh/master khi đọc hoặc cập nhật bản ghi. Người gọi không thể tự thêm `isMaster=true` hoặc một ID tài khoản khác trong FormData để được nâng quyền. Một script có phiên hợp lệ được xử lý theo quyền của phiên đó, giống giao diện quản trị.

## 10. Ví dụ theo từng nhóm người dùng

| Trường hợp | Cách xử lý |
| --- | --- |
| Khách chỉ xem menu/ảnh | Không gọi rate limiter backend cho mỗi GET; WAF vẫn có thể áp dụng |
| Khách đặt bàn lần 1–3 trong cửa sổ 5 phút | Đi tiếp nếu cả trần 24 giờ và trần IP chung còn lượt |
| Cùng IP đặt bàn lần 4 trong cửa sổ đó | Bị chặn trước đọc/ghi đặt bàn và gửi email |
| Ba khách chung Wi-Fi, mỗi người đặt 1 lần | Cộng thành 3 lượt của cùng IP; khách thứ tư có thể bị chặn |
| Một khách đổi chi nhánh hoặc ngôn ngữ | Vẫn cùng bộ đếm IP |
| Khách mới hỏi chat khi môi trường đã đủ 30 câu/phút | Bị giới hạn chung dù IP mới còn lượt |
| Một IP thử nhiều username | Cùng dùng trần 5 lần đăng nhập/15 phút/IP |
| Một username được thử từ nhiều IP | Cùng dùng trần 10 lần/15 phút/username |
| Admin chi nhánh có phiên hợp lệ | Qua trần IP trước xác thực; sau đó thao tác trong phạm vi chi nhánh, không có trần theo tài khoản |
| Master admin | Cùng quy trình IP/phiên; được thao tác nhiều chi nhánh theo quyền DB |
| Admin dùng biểu mẫu công khai | Vẫn áp policy khách của biểu mẫu công khai |
| Bot gọi action admin không có cookie | Bị từ chối trước truy vấn phiên và không tạo lượt RPC admin_entry |
| Bot dùng cookie giả đúng định dạng | Qua giới hạn IP rồi bị từ chối khi không có phiên hợp lệ |
| Bot gửi dữ liệu công khai hợp lệ | Có thể được chấp nhận trong hạn mức; rate limiter không đánh giá nội dung rác |
| Production lỗi kết nối Supabase | Các bước cần kiểm tra limiter dừng với thông báo tạm thời |

IP không đồng nghĩa một người. NAT của nhà mạng và Wi-Fi chung có thể khiến nhiều người chia sẻ hạn mức. Đổi mạng có thể đổi bộ đếm IP; bộ đếm username và global vẫn áp dụng.

## 11. Cách tính lượt và lỗi

### 11.1. Một ví dụ cụ thể

Giả sử không có hạn mức nào hết từ trước:

| Thời điểm | Thao tác | Quyết định | Counter booking_ip | Counter booking_daily |
| --- | --- | --- | --- | --- |
| 10:00:00 | Đặt bàn | Cho xử lý | 1, hết hạn 10:05 | 1, hết hạn sau 24 giờ |
| 10:01:00 | Đặt bàn | Cho xử lý | 2 | 2 |
| 10:02:00 | Đặt bàn | Cho xử lý | 3 | 3 |
| 10:03:00 | Đặt bàn | Từ chối, chờ khoảng 120 giây | Vẫn 3 | Vẫn 3 |
| 10:05:01 | Đặt bàn | Cho xử lý nếu các trần khác còn lượt | 1 ở cửa sổ mới | 4 trong cửa sổ ngày cũ |

Đây là số lượt được limiter cho đi tiếp. Đặt bàn trùng mã yêu cầu, gửi email lỗi hoặc lỗi nghiệp vụ xảy ra sau đó không tự hoàn lại lượt. Dữ liệu bị kiểm tra định dạng từ chối trước khi gọi limiter không tiêu tốn counter backend, nhưng request đó vẫn tới hạ tầng và có thể được WAF tính.

### 11.2. Kết quả trả về

Hàm SQL trả dạng sau khi được phép:

```json
{"allowed": true, "retry_after": 0}
```

Hoặc khi bị giới hạn, ví dụ:

```json
{"allowed": false, "retry_after": 57}
```

`checkRateLimit` đổi kết quả từ chối thành thông báo đã dịch. Phần lớn Server Actions trả `{ error: ... }` để biểu mẫu hiển thị. Các trang admin hiển thị thông báo khi bị giới hạn IP. Riêng `reviewBooking` chuyển về `/admin?notice=limited` khi kiểm tra truy cập không cấp access; nếu người dùng chưa đăng nhập thì trang admin hiển thị form đăng nhập.

Backend hiện không tự chuyển mọi trường hợp thành HTTP 429. Mã SQL `P0429`, JSON `allowed=false` và HTTP 429 từ WAF là ba khái niệm khác nhau. WAF có thể chặn trước khi Server Action chạy, nên giao diện có thể nhận lỗi khác với thông báo chờ do backend tạo.

### 11.3. Những gì cơ chế này không bảo đảm

Rate limiting kiểm soát tần suất, không xác minh số điện thoại hay phân loại nội dung spam. Bot đổi nhiều IP hoặc gửi nội dung giả trong hạn mức vẫn có thể tạo yêu cầu hợp lệ về định dạng. Các request bị backend từ chối vẫn phải chạy tới Function và gọi RPC; giữ WAF để xử lý lưu lượng lớn trước server. Không thể suy ra tổng thời gian chịu tải hay mức chống DDoS chỉ từ các con số policy.

## 12. Cấu hình, bảo trì và kiểm thử

### 12.1. Kích hoạt

Thực hiện theo [hướng dẫn vận hành](rate-limiting.md): áp dụng migration, tạo `RATE_LIMIT_SECRET` riêng phía server và deploy lại. Không đưa secret vào biến `NEXT_PUBLIC_`, Git, tài liệu hoặc log. Không tạo lại secret sau mỗi lần deploy vì sẽ đổi toàn bộ khóa bộ đếm.

Lần thay đổi bỏ hạn mức tài khoản admin không yêu cầu migration bổ sung. Các counter admin cũ không được gọi nữa; để tác vụ dọn dữ liệu xử lý sau khi chúng hết hạn. Việc miễn hạn mức sau xác thực diễn ra ở backend, không phải rule Bypass theo đường dẫn hoặc theo sự tồn tại của cookie.

### 12.2. Điều chỉnh ngưỡng

Sửa `max` và `seconds` trong `policies` rồi kiểm thử/deploy lại. Các giá trị phải nằm trong giới hạn SQL: max từ 1 đến 100.000, seconds từ 1 đến 86.400. Không nhận số lượt hoặc thời lượng từ request công khai.

Một hàng đã có và chưa hết hạn vẫn giữ `resets_at` cũ. Vì vậy thay đổi `seconds` không lập tức đổi thời điểm kết thúc mọi cửa sổ đang hoạt động; thời lượng mới áp dụng khi hàng được tạo mới hoặc cửa sổ được mở lại. Thay đổi max được so sánh ngay trong lần RPC tiếp theo. Chỉ thêm/bớt policy có cấu trúc tương tự không cần đổi schema bảng.

### 12.3. Dọn dữ liệu

Bảng tái sử dụng hàng cho cùng cặp scope/định danh nhưng vẫn tăng khi xuất hiện định danh mới. Hướng dẫn vận hành có SQL dọn counter đã hết hạn hơn một ngày, chạy bằng tác vụ quản trị database. Migration không tự tạo lịch Cron. Bộ đếm active không cần bị xóa để tiếp tục hoạt động; hàm tự mở lại cửa sổ khi hết thời gian.

### 12.4. Các kiểm thử liên quan

| Nguồn kiểm thử | Nội dung |
| --- | --- |
| [tests/rate-limit.test.mjs](../tests/rate-limit.test.mjs) | Payload RPC, HMAC, IP, phản hồi lỗi, chặn trước nghiệp vụ, giữ trần IP admin và bỏ trần tài khoản |
| [tests/database.test.mjs](../tests/database.test.mjs) | Luồng đặt bàn/phản hồi/admin, quyền chi nhánh, phiên và email; các test nghiệp vụ này cô lập admission bằng mock |
| [tests/rag.test.mjs](../tests/rag.test.mjs) | Chat dừng khi admission từ chối và giữ xử lý nguồn/câu trả lời |
| [supabase/tests/rate-limits.sql](../supabase/tests/rate-limits.sql) | Quyền SQL, cửa sổ, số lượt, định danh độc lập và rollback nhiều budget |
| [supabase/tests/rate-limits-concurrency.sh](../supabase/tests/rate-limits-concurrency.sh) | CI gửi 24 kết nối tới Postgres thử, yêu cầu chỉ 5 lượt được chấp nhận khi trần là 5 |

Các file SQL kiểm thử chỉ chạy trên database tạm, không chạy trên project thật. Lệnh `npm test` kiểm tra TypeScript qua mock HTTP và không tự thay thế kiểm thử SQL hoặc xác minh cấu hình production.

Khi thay đổi code, đối chiếu lại các đoạn trích và số dòng trong tài liệu này, chạy kiểm thử phù hợp, rồi kiểm tra hành vi thực tế trên Preview có database thử riêng.
