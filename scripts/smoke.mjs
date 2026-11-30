import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { ragQuestionGroups } from "../data/rag-questions.ts";
import { customerFaqQuestions } from "../data/chat-faq.ts";
import { createTranslator } from "../lib/i18n.ts";
import { faqAnswers } from "../data/faq-answers.ts";
import { faqAnswerTranslations } from "../data/faq-answer-translations.ts";

const baseUrl = new URL(process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000");
// Local CI intentionally has no database credentials; configured or remote servers must render the form.
const requireBookingForm = Boolean(process.env.SUPABASE_URL || process.env.SUPABASE_SECRET_KEY)
  || !["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname);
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

const disabledRag = await fetch(new URL("/admin/rag", baseUrl), { redirect: "manual", signal: AbortSignal.timeout(30_000) });
if (disabledRag.status === 307) {
  assert.equal(new URL(disabledRag.headers.get("location"), baseUrl).pathname, "/admin", "The disabled admin playground must redirect to admin");
} else {
  // Next.js uses an HTML redirect once the parent layout has started streaming.
  assert.equal(disabledRag.status, 200);
  assert.match(await disabledRag.text(), /<meta\b[^>]*http-equiv="refresh"[^>]*content="\d+;url=\/admin"/, "The streamed admin playground must redirect to admin");
}
console.log("OK /admin/rag redirects to /admin");

for (const path of ["/", "/promotions", "/menu", "/menu?branch=tan-binh", "/menu?branch=tan-binh&page=16", "/faq", "/booking", "/booking?branch=tan-binh", "/feedback", "/feedback?branch=tan-binh", "/admin", "/admin/promotions", "/admin/settings", "/admin/feedback", "/admin/reports", "/admin/rag", "/logo.svg", "/menu/01.webp", "/menu/tan-binh/01.webp", "/menu/tan-binh/16.webp", "/_next/image?url=%2Fhotpot.webp&w=640&q=75", "/_next/image?url=%2Fmenu%2Ftan-binh%2F08.webp&w=1080&q=75"]) {
  const response = await fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, `${path} must return HTTP 200`);
  if (["/", "/promotions", "/menu", "/faq", "/booking", "/feedback", "/admin", "/admin/promotions", "/admin/settings", "/admin/feedback", "/admin/reports", "/admin/rag"].includes(new URL(path, baseUrl).pathname)) {
    const html = await response.text();
    if (path.startsWith("/admin")) {
      assert.doesNotMatch(html, /id="customer-chat"/, "The customer chat must not appear in admin");
      assert.doesNotMatch(html, /href="\/admin\/rag"/, "Admin navigation must not link to the disabled playground");
      assert.doesNotMatch(html, /Thử hỏi đáp|Thử câu hỏi/, "The disabled playground must not render");
    } else {
      assert.match(html, /<a\b[^>]*href="\/faq"/, "Public navigation must link to FAQ");
      assert.match(html, /aria-controls="customer-chat"/, `${path} must include the Q&A launcher`);
      assert.match(html, /<dialog\b[^>]*id="customer-chat"/, `${path} must include the chat dialog`);
      assert.match(html, /FAQ – Câu hỏi thường gặp/, "Public chat must include the FAQ section");
      assert.match(html, /<input\b(?=[^>]*id="customer-chat-question")(?=[^>]*maxLength="1000")[^>]*>/, "Chat must accept bounded customer questions");
      assert.doesNotMatch(html, /<input\b(?=[^>]*id="customer-chat-question")(?=[^>]*\bdisabled)[^>]*>/, "The connected chat input must be enabled");
    }
    if (path === "/faq") {
      assert.match(html, /<a\b(?=[^>]*href="\/faq")(?=[^>]*aria-current="page")[^>]*>/, "FAQ navigation must be marked as the current page");
      assert.match(html, /id="faq-search"/, "FAQ must include question search");
      assert.match(html, /id="faq-topic"/, "FAQ must include topic filtering");
      for (const group of ragQuestionGroups) {
        assert.ok(html.includes(`id="faq-${group.id}"`), `FAQ must include topic ${group.id}`);
        for (const { question } of group.questions) {
          assert.ok(html.includes(question), `FAQ must include ${question}`);
          const answer = faqAnswers[question].replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[character]);
          assert.ok(html.includes(`<p>${answer}</p>`), `FAQ must preload the static answer for ${question}`);
        }
      }
    }
    if (path === "/") {
      assert.match(html, /<a\b[^>]*href="\/promotions"/, "The homepage must link to the offers page");
      assert.match(html, /id="ban-do"/, "The homepage must include the map section");
      assert.equal((html.match(/<iframe\b/g) || []).length, 3, "All three branch maps must render");
      assert.match(html, /Tân Bình/, "The new branch must appear on the homepage");
    }
    if (path === "/promotions") {
      assert.match(html, /Ưu đãi tại cửa hàng/);
      assert.match(html, /<a\b(?=[^>]*href="\/promotions")(?=[^>]*aria-current="page")[^>]*>/, "Offers navigation must be current");
    }
    if (path === "/menu?branch=tan-binh") {
      assert.match(html.replace(/<!--[\s\S]*?-->/g, ""), /Thực đơn Tân Bình/, "The branch-specific menu must render");
      assert.ok(html.includes(encodeURIComponent("/menu/tan-binh/01.webp")), "Tân Bình must render pages from its supplied PDF");
      assert.match(html, /Phóng to trang/, "PDF menu pages must support zooming");
      assert.match(html, /class="menu-swipe-controls"/, "Mobile menus must include page controls");
      assert.match(html, /Vuốt ngang để xem trang khác/, "Mobile menus must explain swipe navigation");
      assert.doesNotMatch(html, /menu-price-grid/, "The sample price list must be replaced");
    }
    if (path === "/menu?branch=tan-binh&page=16") assert.ok(html.includes(encodeURIComponent("/menu/tan-binh/16.webp")), "The final PDF page must be reachable");
    if (path === "/booking?branch=tan-binh" && requireBookingForm) assert.match(html, /value="tan-binh" selected=""/, "The menu booking link must preselect Tân Bình");
    if (path.startsWith("/feedback")) {
      assert.match(html, /<input\b(?=[^>]*name="diningAt")(?=[^>]*\brequired)[^>]*>/, "Feedback must require the dining date and time");
      assert.match(html, /<textarea\b(?=[^>]*name="content")(?=[^>]*\brequired)[^>]*>/, "Feedback must require a message");
      assert.doesNotMatch(html, /<input\b(?=[^>]*name="staffName")(?=[^>]*\brequired)[^>]*>/, "The staff name must remain optional");
      if (path.includes("branch=tan-binh")) assert.match(html, /value="tan-binh" selected=""/, "Feedback must preserve the selected branch");
    }
  } else {
    const body = await response.arrayBuffer();
    assert.ok(body.byteLength > 0, `${path} must return a nonempty response`);
  }
  console.log(`OK ${path}`);
}

// Deep links must select the current topic while keeping every menu page available.
for (const [branch, page, group, total] of [
  ["quan-7", 4, "Combo", 17],
  ["quan-7", 12, "Món gọi thêm", 17],
  ["tan-binh", 3, "Ưu đãi", 16],
  ["tan-binh", 10, "Các vị lẩu", 16],
]) {
  const response = await fetch(new URL(`/menu?branch=${branch}&page=${page}`, baseUrl), { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200);
  const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, "");
  assert.equal(html.match(/<button\b[^>]*aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1], group, "The selected topic must follow the requested page");
  assert.deepEqual([...html.matchAll(/data-page="(\d+)"/g)].map(match => Number(match[1])), Array.from({ length: total }, (_, index) => index + 1), "Topic selection must keep every menu page available");
  console.log(`OK menu topic ${branch} page ${page}`);
}

// Exercise request-time localization, including reused URLs and invalid-cookie fallback.
for (const [language, expected] of [
  ["en", { home: "Taiwanese hotpot,", booking: "Request a table online", menu: "Tân Bình menu", faq: "Frequently asked questions", admin: "Admin sign in", settings: "Booking hours", feedback: "Complaints, reviews and suggestions" }],
  ["zh-TW", { home: "台灣火鍋，", booking: "線上訂位", menu: "Tân Bình 菜單", faq: "常見問題", admin: "管理員登入", settings: "訂位時間設定", feedback: "反映問題、評價與建議" }],
  ["invalid", { home: "Lẩu Đài Loan,", booking: "Giữ bàn trực tuyến", menu: "Thực đơn Tân Bình", faq: "Câu hỏi thường gặp", admin: "Đăng nhập quản trị", settings: "Giờ nhận đặt bàn", feedback: "Phản ánh, đánh giá và góp ý" }],
]) {
  for (const [path, key] of [["/", "home"], ["/booking?branch=tan-binh", "booking"], ["/menu?branch=tan-binh", "menu"], ["/faq", "faq"], ["/admin", "admin"], ["/admin/settings", "settings"], ["/feedback?branch=tan-binh", "feedback"], ["/admin/feedback", "admin"]]) {
    const response = await fetch(new URL(path, baseUrl), { headers: { Cookie: `lsm-language=${language}` }, signal: AbortSignal.timeout(30_000) });
    assert.equal(response.status, 200);
    const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, "");
    assert.ok(html.includes(expected[key]), `${language} ${path} must render translated content`);
    assert.match(html, /<select[^>]*name="language"/, "Every header must include the language picker");
    const selected = language === "invalid" ? "vi" : language;
    assert.ok(new RegExp(`value="${selected}"[^>]*selected=""`).test(html), "The picker must reflect the saved language");
    if (key === "booking" && requireBookingForm) assert.match(html, /value="tan-binh" selected=""/, "Localization must retain the selected branch");
    if (key === "faq") {
      const t = createTranslator(selected);
      const decoded = html.replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
      const questions = [...decoded.matchAll(/<summary><span lang="([^"]+)">([\s\S]*?)<\/span>/g)];
      const expected = ragQuestionGroups.flatMap(group => group.questions.map(item => t(item.question)));
      assert.deepEqual(questions.map(([, , text]) => text).sort(), expected.sort(), `${language}: all visible FAQ questions must be translated`);
      assert.ok(questions.every(([, lang]) => lang === selected), "FAQ language attributes must follow the selected language");
      const answers = [...decoded.matchAll(/<div class="[^"]*" lang="([^"]+)"><p>([\s\S]*?)<\/p><\/div>/g)];
      const expectedAnswers = Object.entries(faqAnswers).map(([question, answer]) => selected === "vi" ? answer : faqAnswerTranslations[question][selected === "en" ? 0 : 1]);
      assert.deepEqual(answers.map(([, , text]) => text).sort(), expectedAnswers.sort(), `${language}: all FAQ answers must be translated`);
      assert.ok(answers.every(([, lang]) => lang === selected), "FAQ answer language attributes must follow the selected language");
      assert.ok(decoded.includes(`placeholder="${t("Ví dụ: hóa đơn, đặt cọc, trẻ em…")}"`), "FAQ search examples must be translated");
      const dialog = decoded.match(/<dialog\b[\s\S]*?<\/dialog>/)?.[0] ?? "";
      for (const question of customerFaqQuestions) assert.ok(dialog.includes(t(question)), `${language}: chat FAQ must translate ${question}`);
    }
    console.log(`OK ${language} ${path}`);
  }
}
