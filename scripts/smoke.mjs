import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

const baseUrl = new URL(process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000");
const deadline = Date.now() + 60_000;
let ready = false;

while (Date.now() < deadline) {
  try {
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(2_000) });
    await response.arrayBuffer();
    if (response.ok) {
      ready = true;
      break;
    }
  } catch {
    // Allow the production server time to start.
  }
  await setTimeout(500);
}
assert.ok(ready, `Production server did not become ready at ${baseUrl.origin}`);

for (const path of ["/", "/menu", "/booking", "/admin", "/admin/settings", "/logo.svg", "/menu/01.webp", "/_next/image?url=%2Fhotpot.webp&w=640&q=75"]) {
  const response = await fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, `${path} must return HTTP 200`);
  if (["/", "/menu", "/booking", "/admin", "/admin/settings"].includes(path)) {
    const html = await response.text();
    if (path.startsWith("/admin")) {
      assert.doesNotMatch(html, /id="customer-chat"/, "The customer chat must not appear in admin");
    } else {
      assert.match(html, /aria-controls="customer-chat"/, `${path} must include the Q&A launcher`);
      assert.match(html, /<dialog\b[^>]*id="customer-chat"/, `${path} must include the chat dialog`);
      assert.match(html, /id="customer-chat-question"[^>]*disabled/, "Chat input must stay disabled until the backend is connected");
    }
    if (path === "/") {
      assert.match(html, /id="ban-do"/, "The homepage must include the map section");
      assert.equal((html.match(/<iframe\b/g) || []).length, 2, "Both branch maps must render");
    }
  } else {
    const body = await response.arrayBuffer();
    assert.ok(body.byteLength > 0, `${path} must return a nonempty response`);
  }
  console.log(`OK ${path}`);
}

// Exercise request-time localization, including reused URLs and invalid-cookie fallback.
for (const [language, expected] of [
  ["en", { home: "Taiwanese hotpot,", booking: "Request a table online", menu: "Liu Shan Men menu", admin: "Admin sign in", settings: "Booking hours" }],
  ["zh-TW", { home: "台灣火鍋，", booking: "線上訂位", menu: "六扇門菜單", admin: "管理員登入", settings: "訂位時間設定" }],
  ["invalid", { home: "Lẩu Đài Loan,", booking: "Giữ bàn trực tuyến", menu: "Menu Liu Shan Men", admin: "Đăng nhập quản trị", settings: "Giờ nhận đặt bàn" }],
]) {
  for (const [path, key] of [["/", "home"], ["/booking", "booking"], ["/menu", "menu"], ["/admin", "admin"], ["/admin/settings", "settings"]]) {
    const response = await fetch(new URL(path, baseUrl), { headers: { Cookie: `lsm-language=${language}` }, signal: AbortSignal.timeout(30_000) });
    assert.equal(response.status, 200);
    const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, "");
    assert.ok(html.includes(expected[key]), `${language} ${path} must render translated content`);
    assert.match(html, /<select[^>]*name="language"/, "Every header must include the language picker");
    const selected = language === "invalid" ? "vi" : language;
    assert.ok(new RegExp(`value="${selected}"[^>]*selected=""`).test(html), "The picker must reflect the saved language");
    console.log(`OK ${language} ${path}`);
  }
}
