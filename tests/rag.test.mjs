import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {};", shortCircuit: true };
  if (specifier === "@/lib/rate-limit") return {
    url: `data:text/javascript,${encodeURIComponent('export const checkRateLimit = async () => { if (globalThis.ragRateLimitFailure) throw new Error("SECRET_HEADER_DETAIL"); return globalThis.ragRateLimitError ?? null; };')}`,
    shortCircuit: true,
  };
  if (specifier === "@google/genai") return {
    url: `data:text/javascript,${encodeURIComponent('export class GoogleGenAI { constructor(options) { this.interactions = { create: (params, requestOptions) => globalThis.ragGeminiMock(options, params, requestOptions) }; } }')}`,
    shortCircuit: true,
  };
  if (specifier === "next/headers") return { url: "data:text/javascript,export const cookies = async () => globalThis.ragCookies ?? { get: () => undefined }; export const headers = async () => globalThis.ragHeaders ?? new Headers();", shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if (["/data/rag-knowledge", "/rag-menu", "/rag-menu-tan-binh", "/data/rag-questions", "/data/chat-faq", "/i18n", "/vietnamese-search", "/data/vietnamese-stopwords", "/system-instruction", "/rag-language"].some(path => specifier.endsWith(path))) return nextResolve(`${specifier}.ts`, context);
  return nextResolve(specifier, context);
} });

const { searchKnowledge } = await import("../lib/rag.ts");
const { askRag } = await import("../app/admin/rag/actions.ts");
const { askCustomerChat } = await import("../app/(public)/chat-actions.ts");
const { vietnameseSearchTokens } = await import("../lib/vietnamese-search.ts");
const { detectBranches } = await import("../lib/rag.ts");
const { retrieveQuestionSources } = await import("../lib/rag.ts");
const { generateRagAnswer } = await import("../lib/gemini-rag.ts");
const { ragQuestionGroups } = await import("../data/rag-questions.ts");
const { ragKnowledge } = await import("../data/rag-knowledge.ts");
const { faqAnswers } = await import("../data/faq-answers.ts");
const { faqAnswerTranslations } = await import("../data/faq-answer-translations.ts");
const { ragMenuItems } = await import("../data/rag-menu.ts");
const { ragTanBinhMenuItems } = await import("../data/rag-menu-tan-binh.ts");
const { customerFaqQuestions } = await import("../data/chat-faq.ts");
const { createTranslator, locales, messages } = await import("../lib/i18n.ts");
const { detectRagLanguage, englishIngredientList, englishMenuName } = await import("../lib/rag-language.ts");
const originalGeminiEnv = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL };
beforeEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete globalThis.ragRateLimitError;
  delete globalThis.ragRateLimitFailure;
  globalThis.ragGeminiMock = () => assert.fail("Unexpected Gemini call");
});
afterEach(() => {
  for (const [key, value] of Object.entries(originalGeminiEnv)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  delete globalThis.ragGeminiMock;
});

test("static FAQ answers cover every question and preserve confirmed prices and policy boundaries", () => {
  const questions = ragQuestionGroups.flatMap(group => group.questions.map(({ question }) => question));
  assert.equal(questions.length, 115);
  assert.deepEqual(Object.keys(faqAnswers).sort(), [...questions].sort());
  for (const question of questions) assert.ok(faqAnswers[question].trim().length >= 20, question);
  assert.match(faqAnswers["Lẩu Laksa Tân Bình giá bao nhiêu?"], /129\.000/);
  assert.doesNotMatch(faqAnswers["Lẩu Laksa Tân Bình giá bao nhiêu?"], /159\.000/);
  assert.match(faqAnswers["Hóa đơn được xuất trong ngày hay sau 3–5 ngày?"], /xuất trong ngày.*email.*3–5 ngày/);
  assert.match(faqAnswers["Đặt bàn đúng 20 người có phải đặt cọc không?"], /Không thuộc.*trên 20 người/);
  assert.match(faqAnswers["Đặt bàn 21 người phải cọc bao nhiêu?"], /500\.000.*24 giờ/);
  assert.match(faqAnswers["Bé cao đúng 110 cm dùng chung lẩu có mất phí không?"], /Không\. Trẻ cao đúng 110 cm.*miễn phí/);
  assert.match(faqAnswers["Trẻ cao 111 cm dùng chung lẩu tính phí thế nào?"], /39\.000.*VAT 8%/);
});

test("suggested questions retrieve the intended sources for each requested branch", () => {
  const failures = [];
  for (const group of ragQuestionGroups) {
    for (const { question, expectedSourceIds } of group.questions) {
      const result = retrieveQuestionSources(question);
      const missing = expectedSourceIds.filter(id => !result.sources.some(source => source.id === id));
      const incorrectPrimary = result.branches.filter(branch => !result.sources.some(source => source.primaryBranchIds.includes(branch.id) && expectedSourceIds.includes(source.id)));
      if (missing.length || incorrectPrimary.length) failures.push({ question, missing, incorrectPrimary: incorrectPrimary.map(branch => branch.name), found: result.sources.map(source => source.id) });
    }
  }
  assert.deepEqual(failures, []);
});

test("customer FAQ questions retrieve the intended public facts for every branch", () => {
  const expected = [
    ["website-booking"], ["website-feedback"],
    ["walk-in"], ["contact-quan-7", "contact-binh-tan", "contact-tan-binh"],
    ["menu-MON-007", "menu-TB-007"], ["vat"], ["deposit"], ["sharing"], ["membership"], ["invoice"],
  ];
  assert.equal(customerFaqQuestions.length, expected.length);
  for (const [index, question] of customerFaqQuestions.entries()) {
    const scope = retrieveQuestionSources(question);
    for (const id of expected[index]) assert.ok(scope.sources.some(source => source.id === id), `${question}: ${id}`);
    for (const branch of scope.branches) assert.ok(scope.sources.some(source => source.primaryBranchIds.includes(branch.id) && expected[index].includes(source.id)), `${question}: ${branch.name}`);
  }
});

test("website guidance answers booking, feedback and navigation questions in all supported languages without Gemini", async () => {
  const cases = [
    ["how to send a booking", "en", "website-booking", "/booking"],
    ["How do I book a table online?", "en", "website-booking", "phone number"],
    ["How can I make a reservation?", "en", "website-booking", "Pending confirmation"],
    ["Where can I reserve a table?", "en", "website-booking", "/booking"],
    ["Tôi muốn đặt bàn", "vi", "website-booking", "Gửi yêu cầu đặt bàn"],
    ["cach dat ban tren website", "vi", "website-booking", "Chờ xác nhận"],
    ["如何在網站訂位？", "zh-TW", "website-booking", "/booking"],
    ["Why can't I select a time slot?", "en", "website-booking-help", "choose another date"],
    ["how to send feedback", "en", "website-feedback", "/feedback"],
    ["How can I make a complaint?", "en", "website-feedback", "5,000 characters"],
    ["gui gop y nhu the nao", "vi", "website-feedback", "Gửi phản hồi"],
    ["如何在網站提交意見？", "zh-TW", "website-feedback", "/feedback"],
    ["How do I track my feedback ticket?", "en", "website-feedback-ticket", "no public ticket tracking page"],
    ["Mã ticket góp ý dùng để làm gì?", "vi", "website-feedback-ticket", "không tra cứu được"],
    ["如何查詢意見回饋進度？", "zh-TW", "website-feedback-ticket", "沒有公開"],
    ["How do I view the menu?", "en", "website-menu", "/menu"],
    ["如何查看菜單？", "zh-TW", "website-menu", "上一頁"],
    ["How do I search the FAQ?", "en", "website-faq", "/faq"],
    ["How do I change the website language?", "en", "website-language", "language selector"],
    ["如何切換網站語言？", "zh-TW", "website-language", "語言選單"],
    ["Where can I find contact details on the website?", "en", "website-contact", "Google Maps"],
    ["Website này có những chức năng nào?", "vi", "website-overview", "/feedback"],
    ["What can I do on this website?", "en", "website-overview", "/booking"],
  ];
  for (const [question, language, sourceId, expected] of cases) {
    const scope = retrieveQuestionSources(question, language === "vi" ? "en" : "vi");
    assert.equal(scope.language, language, question);
    assert.deepEqual(scope.sources.map(source => source.id), [sourceId], question);
    assert.equal(scope.branches.length, 3, question);
    const result = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
    assert.equal(result.mode, "retrieval", question);
    assert.ok(result.answer.includes(expected), `${question}: ${result.answer}`);
    assert.doesNotMatch(result.answer, /don't have confirmed information|temporarily unavailable|暫時無法提供/);
  }
  const scoped = retrieveQuestionSources("How do I book a table at District 7?");
  assert.deepEqual(scoped.branches.map(branch => branch.id), ["quan-7"]);
  assert.deepEqual(scoped.sources[0].primaryBranchIds, ["quan-7"]);
});

test("website help keeps grounded localized instructions when Gemini fails", async () => {
  const question = "how to send a booking";
  const scope = retrieveQuestionSources(question);
  process.env.GEMINI_API_KEY = "test-website-help-key";
  let calls = 0;
  globalThis.ragGeminiMock = (_options, params) => {
    calls++;
    const input = JSON.parse(params.input);
    assert.equal(input.question, question);
    assert.equal(input.response_language, "en");
    assert.equal(input.sources.length, 1);
    assert.ok(input.sources[0].content.includes("Send reservation request"));
    throw Object.assign(new Error("SECRET_PROVIDER_ERROR"), { status: 429 });
  };
  const result = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
  assert.equal(calls, 1);
  assert.equal(result.mode, "retrieval");
  assert.match(result.answer, /\/booking.*Send reservation request/);
  assert.doesNotMatch(result.answer, /SECRET_PROVIDER_ERROR|Gửi yêu cầu đặt bàn/);
  for (const guide of ragKnowledge.filter(document => document.questionPattern)) assert.equal(guide.translations.length, 2, guide.id);
});

test("every FAQ question is translated and retains its sources and branch scope in each language", () => {
  const questions = [...new Set([...ragQuestionGroups.flatMap(group => group.questions.map(item => item.question)), ...customerFaqQuestions])];
  for (const locale of locales.filter(locale => locale !== "vi")) {
    const t = createTranslator(locale);
    for (const group of ragQuestionGroups) assert.notEqual(t(group.label), group.label, `${locale}: ${group.label}`);
    for (const question of questions) {
      assert.ok(messages[question], `Missing FAQ translation: ${question}`);
      assert.notEqual(t(question), question, `${locale}: ${question}`);
      const original = retrieveQuestionSources(question);
      const translated = retrieveQuestionSources(t(question), locale);
      assert.equal(translated.language, locale, `${locale}: ${question}`);
      assert.deepEqual(translated.branches, original.branches, `${locale}: ${question}`);
      assert.deepEqual(translated.sources.map(source => source.id), original.sources.map(source => source.id), `${locale}: ${question}`);
      assert.deepEqual(translated.sources.map(source => source.primaryBranchIds), original.sources.map(source => source.primaryBranchIds), `${locale}: ${question}`);
    }
    const placeholder = t("Ví dụ: hóa đơn, đặt cọc, trẻ em…");
    assert.doesNotMatch(placeholder, /hóa đơn|đặt cọc|trẻ em/);
  }
  assert.equal(createTranslator("en")("1 câu hỏi"), "1 question");
  assert.equal(createTranslator("en")("{count} câu hỏi", { count: 2 }), "2 questions");
});

test("static FAQ answers are complete in English and Traditional Chinese", () => {
  assert.deepEqual(Object.keys(faqAnswerTranslations).sort(), Object.keys(faqAnswers).sort());
  for (const [question, original] of Object.entries(faqAnswers)) {
    for (const locale of ["en", "zh-TW"]) {
      const answer = faqAnswerTranslations[question][locale === "en" ? 0 : 1];
      assert.ok(answer.trim().length >= 20, `${locale}: ${question}`);
      assert.notEqual(answer, original, `${locale}: ${question}`);
      if (locale === "zh-TW") assert.match(answer, /\p{Script=Han}/u, question);
    }
  }
  assert.match(faqAnswerTranslations["Đặt bàn 21 người phải cọc bao nhiêu?"][0], /500,000 VND.*24 hours/);
  assert.match(faqAnswerTranslations["Bé cao đúng 110 cm dùng chung lẩu có mất phí không?"][0], /exactly 110 cm.*free/);
  assert.match(faqAnswerTranslations["Hóa đơn được xuất trong ngày hay sau 3–5 ngày?"][1], /當天.*3–5 天/);
});

test("localized FAQ requests use the selected response language and reject wrong-language provider replies", async t => {
  t.mock.method(Date, "now", () => 1_799_999_880_000);
  t.after(() => { delete globalThis.ragCookies; });
  process.env.GEMINI_API_KEY = "test-faq-language-key";
  const question = "Nhà hàng có xuất hóa đơn điện tử không?";
  for (const [locale, answer, incorrect] of [
    ["en", "Quận 7, Bình Tân and Tân Bình: Electronic invoices are issued on the dining day.", "Quận 7, Bình Tân and Tân Bình: Hóa đơn được xuất trong ngày."],
    ["zh-TW", "Quận 7、Bình Tân、Tân Bình：三家分店均可於用餐當天開立電子發票。", "Quận 7, Bình Tân and Tân Bình: Electronic invoices are issued on the dining day."],
  ]) {
    globalThis.ragCookies = { get: name => name === "lsm-language" ? { value: locale } : undefined };
    const localized = createTranslator(locale)(question);
    globalThis.ragGeminiMock = (_options, params) => {
      const input = JSON.parse(params.input);
      assert.equal(input.question, localized);
      assert.equal(input.response_language, locale);
      assert.ok(input.sources.some(source => source.id === "invoice"));
      return { status: "completed", output_text: JSON.stringify({ answer, source_ids: ["invoice"] }) };
    };
    assert.equal((await askCustomerChat(localized)).answer, answer);
    globalThis.ragGeminiMock = () => ({ status: "completed", output_text: JSON.stringify({ answer: incorrect, source_ids: ["invoice"] }) });
    const rejected = await askCustomerChat(localized);
    assert.notEqual(rejected.answer, incorrect);
    assert.doesNotMatch(rejected.answer, /Hóa đơn|xuất trong ngày/);
    if (locale === "zh-TW") assert.match(rejected.answer, /\p{Script=Han}/u);
  }
});

test("fallback answers group shared facts and keep menu replies focused even when Gemini fails", async () => {
  const ask = async question => {
    const scope = retrieveQuestionSources(question);
    return generateRagAnswer(question, scope.branches.map(branch => branch.name).join(", "), scope.sources, scope.branches);
  };
  const price = await ask("lẩu tứ xuyên giá bao nhiêu?");
  assert.equal(price.mode, "retrieval");
  assert.match(price.answer, /Quận 7, Bình Tân: 159.000/);
  assert.match(price.answer, /Tân Bình: 119.000/);
  assert.equal((price.answer.match(/VAT 8%/g) ?? []).length, 1);
  assert.doesNotMatch(price.answer, /Bắp cải|dị ứng|gram|còn bán/);
  assert.ok(price.answer.length < 230);
  const detailed = await ask("Lẩu tứ xuyên giá bao nhiêu, có nguyên liệu gì?");
  assert.equal((detailed.answer.match(/Bắp cải/g) ?? []).length, 1);
  assert.equal((detailed.answer.match(/VAT 8%/g) ?? []).length, 1);
  assert.match(detailed.answer, /159.000/);
  assert.match(detailed.answer, /119.000/);
  const ingredients = await ask("Lẩu tứ xuyên có nguyên liệu gì?");
  assert.match(ingredients.answer, /Bắp cải/);
  assert.doesNotMatch(ingredients.answer, /159.000|119.000/);
  const unknownQuantity = await ask("Lẩu tứ xuyên Tân Bình có bao nhiêu gram thịt?");
  assert.match(unknownQuantity.answer, /chưa có số gram/);
  assert.doesNotMatch(unknownQuantity.answer, /119.000|Bắp cải/);
  const vat = await ask("Giá lẩu thái ở Quận 7?");
  assert.equal((vat.answer.match(/VAT 8%/g) ?? []).length, 1);
  for (const question of ["Nhà hàng nhận khách vào những giờ nào?", "Đặt cọc cho đoàn đông được tính thế nào?"]) {
    const scope = retrieveQuestionSources(question);
    const source = scope.sources.find(source => source.primaryBranchIds.includes("quan-7"));
    const result = await ask(question);
    assert.equal(result.answer.split(source.content).length - 1, 1);
  }
  process.env.GEMINI_API_KEY = "test-key-not-real";
  globalThis.ragGeminiMock = () => { throw Object.assign(new Error("upstream"), { status: 429 }); };
  assert.equal((await ask("lẩu tứ xuyên giá bao nhiêu?")).answer, price.answer);
});

test("menu prices remain branch scoped while matching recipes can share ingredients", () => {
  const herbal = searchKnowledge("Giá Lẩu thảo dược và nguyên liệu", "quan-7")[0];
  assert.equal(herbal.id, "menu-MON-004");
  assert.match(herbal.content, /159.000/);
  assert.match(herbal.content, /táo đỏ, kỷ tử/);
  const tanBinhHerbal = searchKnowledge("Giá Lẩu thảo dược", "tan-binh")[0];
  assert.equal(tanBinhHerbal.id, "menu-TB-006");
  assert.match(tanBinhHerbal.content, /99.000/);
  assert.match(tanBinhHerbal.content, /táo đỏ, kỷ tử/);
  assert.match(tanBinhHerbal.content, /Định lượng Tân Bình khác/);
  assert.match(tanBinhHerbal.content, /chưa có số gram/);
  const mushrooms = searchKnowledge("Nguyên liệu Lẩu nấm", "binh-tan")[0];
  assert.match(mushrooms.content, /nấm bào ngư/);
  assert.doesNotMatch(mushrooms.content, /Thành phần bạn khai báo có bào ngư/);
  const combo = searchKnowledge("Giá Combo nấm", "quan-7")[0];
  assert.match(combo.content, /Giá bán chưa được bổ sung/);
  assert.match(combo.content, /Có bán riêng theo phần/);
  assert.equal(ragMenuItems.find(item => item.id === "MON-027").priceVnd, null);
  const fish = searchKnowledge("Giá lẩu cá basa", "binh-tan")[0];
  assert.equal(fish.id, "menu-MON-022");
  assert.match(fish.content, /149.000/);
  assert.equal(searchKnowledge("Giá Sủi cảo bắp 12 cái", "quan-7")[0].id, "menu-MON-030");
  const scope = retrieveQuestionSources("Giá Lẩu thảo dược");
  assert.equal(scope.branches.length, 3);
  assert.deepEqual(scope.sources.map(source => source.id), ["menu-MON-004", "menu-TB-006"]);
  assert.equal(searchKnowledge("Giá Lẩu nấm", "tan-binh").length, 0);
  assert.equal(searchKnowledge("Giá Lẩu mì cay", "quan-7").length, 0);
  assert.equal(searchKnowledge("Giá Lẩu Thái Liu Shan Men", "tan-binh").length, 0);
});

test("short dish names normalize accents and spacing without choosing an ambiguous recipe", () => {
  for (const branch of ["quan-7", "binh-tan", "tan-binh"]) {
    const expected = searchKnowledge("Lẩu cay Tứ Xuyên", branch)[0].id;
    for (const question of ["lẩu tứ xuyên", "lau tu xuyen", "Giá tứ xuyên?", "lẩu   tứ-xuyên có nguyên liệu gì?"]) {
      assert.equal(searchKnowledge(question, branch)[0].id, expected, `${branch}: ${question}`);
    }
    assert.equal(searchKnowledge("lẩu laksa", branch)[0].title, "Lẩu Laksa thơm nồng");
  }
  const thai = searchKnowledge("Giá lẩu thái", "quan-7");
  assert.deepEqual(thai.map(source => source.id), ["menu-MON-009", "menu-MON-010"]);
  assert.match(thai[0].content, /Tên gọi này có nhiều lựa chọn/);
  const twoDishes = searchKnowledge("Giá lẩu tứ xuyên và lẩu laksa", "quan-7");
  assert.equal(twoDishes.length, 2);
  assert.ok(twoDishes.every(source => !source.content.includes("Tên gọi này có nhiều lựa chọn")));
  assert.deepEqual(searchKnowledge("Giá Lẩu Thái chua cay", "quan-7").map(source => source.id), ["menu-MON-009"]);
  assert.equal(searchKnowledge("Giá nấm bào ngư", "quan-7")[0].id, "menu-MON-044");
  assert.equal(searchKnowledge("Giá bào ngư", "quan-7")[0].id, "menu-MON-078");
});

test("Tân Bình menu imports its own prices, variants and source pages without inventing recipes", () => {
  assert.equal(ragTanBinhMenuItems.length, 53);
  assert.equal(ragTanBinhMenuItems.filter(item => item.ingredients).length, 12);
  for (const item of ragTanBinhMenuItems) {
    const question = `${item.name} ${item.variant ?? ""}`;
    const sources = searchKnowledge(question, "tan-binh");
    assert.ok(sources.some(source => source.id === `menu-${item.id}`), question);
    assert.ok(sources.every(source => source.branchIds.length === 1 && source.branchIds[0] === "tan-binh"));
    assert.match(item.source, /PDF trang/);
    assert.equal(typeof item.priceVnd, "number");
  }
  const noodles = searchKnowledge("mì cay hải sản giá bao nhiêu?", "tan-binh")[0];
  assert.equal(noodles.id, "menu-TB-002");
  assert.match(noodles.content, /99.000/);
  assert.match(noodles.content, /Chưa có danh sách nguyên liệu riêng/);
  assert.deepEqual(searchKnowledge("Lẩu mì cay - hải sản", "tan-binh").map(source => source.id), ["menu-TB-002"]);
  assert.match(searchKnowledge("Đổi ba chỉ bò", "tan-binh")[0].content, /15.000/);
  assert.match(searchKnowledge("Ba chỉ bò", "tan-binh")[0].content, /35.000/);
  assert.match(searchKnowledge("Bún", "tan-binh")[0].content, /Chỉ bán mang về/);
});

test("invoices distinguish issue date from email delivery and group offers respect branch scope", () => {
  const invoice = searchKnowledge("Xuất hóa đơn điện tử", "tan-binh")[0];
  assert.equal(invoice.id, "invoice");
  assert.match(invoice.content, /xuất trong ngày/);
  assert.match(invoice.content, /3–5 ngày/);
  const offer = searchKnowledge("Đặt bàn trên 10 người giảm 10% tặng thịt", "quan-7");
  assert.ok(offer.some(source => source.id === "group-promotion"));
  assert.ok(!searchKnowledge("Đặt bàn trên 10 người giảm 10% tặng thịt", "tan-binh").some(source => source.id === "group-promotion"));
  const scope = retrieveQuestionSources("Đặt bàn trên 10 người được giảm giá và tặng thịt thế nào, dùng cùng quà thành viên được không?");
  assert.ok(scope.sources.some(source => source.id === "group-promotion-tan-binh" && source.primaryBranchIds.includes("tan-binh")));
});

test("Gemini receives only selected public sources and returns verified citations", async () => {
  process.env.GEMINI_API_KEY = "test-key-not-real";
  const sources = searchKnowledge("Hotline Bình Tân", "binh-tan");
  globalThis.ragGeminiMock = (options, params, requestOptions) => {
    assert.equal(options.apiKey, "test-key-not-real");
    assert.equal(params.store, false);
    assert.equal(params.model, "gemini-3.5-flash-lite");
    assert.equal(requestOptions.maxRetries, 0);
    assert.equal(requestOptions.timeout, 30000);
    const input = JSON.parse(params.input);
    assert.equal(input.branch, "Bình Tân");
    assert.deepEqual(input.sources.map(source => source.id), sources.map(source => source.id));
    assert.ok(!params.input.includes("test-key-not-real"));
    return { status: "completed", output_text: JSON.stringify({ answer: "Hotline Bình Tân là 0888376363.", source_ids: [sources[0].id] }) };
  };
  const result = await generateRagAnswer("Hotline Bình Tân", "Bình Tân", sources);
  assert.equal(result.mode, "gemini");
  assert.match(result.answer, /0888376363/);
  assert.equal(result.sources.length, 1);
});

test("unscoped questions retrieve all branches and preserve distinct limits without duplicate sources", () => {
  const contacts = retrieveQuestionSources("Cho tôi hotline của nhà hàng.");
  assert.equal(contacts.branches.length, 3);
  for (const id of ["contact-quan-7", "contact-binh-tan", "contact-tan-binh"]) assert.ok(contacts.sources.some(source => source.id === id));
  const limits = retrieveQuestionSources("Tối đa bao nhiêu khách cho một yêu cầu đặt bàn?");
  assert.ok(limits.sources.some(source => source.id === "booking-limit-shared"));
  assert.ok(limits.sources.some(source => source.id === "booking-limit-tan-binh"));
  assert.equal(new Set(limits.sources.map(source => source.id)).size, limits.sources.length);
  const pair = retrieveQuestionSources("hotline Bình Tân và Tân Bình");
  assert.deepEqual(pair.branches.map(branch => branch.id), ["binh-tan", "tan-binh"]);
  assert.ok(!pair.sources.some(source => source.id === "contact-quan-7"));
});

test("all-branch answers use one Gemini request with branch-scoped sources and require full coverage", async () => {
  const { branches, sources } = retrieveQuestionSources("hotline");
  const fallback = await generateRagAnswer("hotline", "Cả ba chi nhánh", sources, branches);
  for (const phone of ["0833276363", "0888376363", "0886146363"]) assert.ok(fallback.answer.includes(phone));
  process.env.GEMINI_API_KEY = "test-key-not-real";
  let calls = 0;
  globalThis.ragGeminiMock = (_options, params) => {
    calls++;
    const input = JSON.parse(params.input);
    assert.equal(input.branches.length, 3);
    assert.ok(input.sources.every(source => source.branch_ids.length > 0));
    return { status: "completed", output_text: JSON.stringify({ answer: "Quận 7: 0833276363. Bình Tân: 0888376363. Tân Bình: 0886146363.", source_ids: sources.map(source => source.id) }) };
  };
  assert.equal((await generateRagAnswer("hotline", "Cả ba chi nhánh", sources, branches)).mode, "gemini");
  assert.equal(calls, 1);
  globalThis.ragGeminiMock = () => ({ status: "completed", output_text: JSON.stringify({ answer: "Bình Tân: 0888376363.", source_ids: ["contact-binh-tan"] }) });
  const incomplete = await generateRagAnswer("hotline", "Cả ba chi nhánh", sources, branches);
  assert.equal(incomplete.mode, "retrieval");
  assert.ok(incomplete.answer.includes("0886146363"));
  const limits = retrieveQuestionSources("Tối đa bao nhiêu khách cho một yêu cầu đặt bàn?");
  const limitFallback = await generateRagAnswer("Tối đa bao nhiêu khách?", "Cả ba chi nhánh", limits.sources, limits.branches);
  assert.match(limitFallback.answer, /60 khách/);
  assert.match(limitFallback.answer, /25 khách/);
});

test("missing sources or configuration do not call Gemini", async () => {
  const sources = searchKnowledge("Hotline Bình Tân", "binh-tan");
  assert.equal((await generateRagAnswer("hotline", "Bình Tân", sources)).mode, "retrieval");
  process.env.GEMINI_API_KEY = "test-key-not-real";
  assert.equal((await generateRagAnswer("giá món chưa có", "Bình Tân", [])).mode, "no-source");
  process.env.GEMINI_MODEL = "invalid/model?key=secret";
  assert.equal((await generateRagAnswer("hotline", "Bình Tân", sources)).mode, "retrieval");
});

test("Gemini refusal, forged citations and malformed replies never become grounded answers", async () => {
  process.env.GEMINI_API_KEY = "test-key-not-real";
  const sources = searchKnowledge("Hotline Bình Tân", "binh-tan");
  for (const output of ["not JSON", JSON.stringify({ answer: "Invented", source_ids: ["contact-tan-binh"] }), JSON.stringify({ answer: "", source_ids: [sources[0].id] })]) {
    globalThis.ragGeminiMock = () => ({ status: "completed", output_text: output });
    const result = await generateRagAnswer("hotline", "Bình Tân", sources);
    assert.equal(result.mode, "retrieval");
    assert.equal(result.answer, sources[0].content);
  }
  globalThis.ragGeminiMock = () => ({ status: "completed", output_text: JSON.stringify({ answer: "Unsupported answer", source_ids: [] }) });
  assert.equal((await generateRagAnswer("hotline", "Bình Tân", sources)).mode, "no-source");
  globalThis.ragGeminiMock = () => ({ status: "incomplete", output_text: "partial answer" });
  assert.equal((await generateRagAnswer("hotline", "Bình Tân", sources)).mode, "retrieval");
});

test("Gemini service failures show a useful fallback without exposing provider errors", async () => {
  process.env.GEMINI_API_KEY = "test-key-not-real";
  const sources = searchKnowledge("Hotline Bình Tân", "binh-tan");
  for (const [status, expected] of [[429, /hạn mức/], [403, /xác thực/], [404, /Model/], [500, /kết nối/], [undefined, /kết nối/]]) {
    globalThis.ragGeminiMock = () => { throw Object.assign(new Error("test-key-not-real provider error"), { status }); };
    const result = await generateRagAnswer("hotline", "Bình Tân", sources);
    assert.equal(result.mode, "retrieval");
    assert.match(result.notice, expected);
    assert.ok(!JSON.stringify(result).includes("test-key-not-real"));
  }
});

test("Vietnamese stopword phrases respect boundaries and preserve restaurant meanings", () => {
  assert.deepEqual(vietnameseSearchTokens("A lô, cảm ơn, xin vâng, hotline"), ["hotline"]);
  assert.deepEqual(vietnameseSearchTokens("hotline CẢM ƠN".normalize("NFD")), ["hotline"]);
  const words = vietnameseSearchTokens("đặt bàn không dùng chung lẩu, trẻ cao đúng 110 cm, nước");
  for (const term of ["dat", "ban", "khong", "dung", "chung", "cao", "110", "nuoc"]) assert.ok(words.includes(term), term);
  assert.ok(vietnameseSearchTokens("hotlineamen").includes("hotlineamen"));
});

test("branch detection handles Vietnamese, unaccented names and Q7 abbreviation", () => {
  for (const [question, id, phone] of [["hotline bình tân", "binh-tan", "0888376363"], ["hotline tan binh", "tan-binh", "0886146363"], ["hotline Q7", "quan-7", "0833276363"]]) {
    assert.equal(detectBranches(question)[0].id, id);
    assert.match(searchKnowledge(question, id)[0].content, new RegExp(phone));
  }
  assert.equal(detectBranches("Xin chào").length, 0);
  assert.equal(detectBranches("Bình Tân và Tân Bình").length, 2);
});

test("branch filtering separates contacts and limits, shared data stays scoped", () => {
  for (const [branch, phone, limit] of [["quan-7", "0833276363", 60], ["binh-tan", "0888376363", 60], ["tan-binh", "0886146363", 25]]) {
    const contact = searchKnowledge("Cho tôi số điện thoại hotline", branch)[0];
    assert.ok(contact.content.includes(phone));
    const guests = searchKnowledge("Tối đa bao nhiêu khách cho một yêu cầu đặt bàn?", branch)[0];
    assert.ok(guests.content.includes(`${limit} khách`), guests.id);
    assert.ok(searchKnowledge("nhà hàng đậu xe ô tô", branch)[0].content.includes("miễn phí"));
  }
  assert.throws(() => searchKnowledge("hotline", "fake"));
});

test("guest admission questions select admission hours instead of booking cutoffs", () => {
  for (const question of ["Thời gian nhận khách ngày thường?", "Thời gian nhận khách cuối tuần?"]) {
    const result = retrieveQuestionSources(question);
    for (const branch of result.branches) {
      const primary = result.sources.find(source => source.primaryBranchIds.includes(branch.id));
      assert.equal(primary.id, "walk-in");
      assert.match(primary.content, /11:00 đến 21:00/);
      assert.match(primary.content, /11:00 đến 21:45/);
      assert.match(primary.content, /thứ Sáu, thứ Bảy và Chủ nhật/);
    }
  }
});

test("answers preserve boundary facts and fall back on unrelated questions", () => {
  assert.ok(searchKnowledge("bé cao đúng 110 cm dùng chung lẩu", "tan-binh")[0].content.includes("đúng hoặc dưới 110"));
  assert.ok(searchKnowledge("ngày lễ thuế VAT phụ thu hóa đơn", "quan-7")[0].content.includes("1.188.000"));
  assert.equal(searchKnowledge("thời tiết trên sao hỏa", "quan-7").length, 0);
  assert.equal(searchKnowledge("Giá lẩu bò bao nhiêu?", "quan-7").length, 0);
  assert.equal(searchKnowledge("Hotline Quận 7", "tan-binh").length, 0);
  assert.match(searchKnowledge("Hotline", "tan-binh")[0].content, /0886146363/);
});

test("disabled admin playground rejects stale submissions without reading sessions or calling providers", async t => {
  globalThis.ragCookies = { get: () => assert.fail("The disabled playground must not read sessions") };
  t.after(() => { delete globalThis.ragCookies; });
  process.env.GEMINI_API_KEY = "test-disabled-key";
  t.mock.method(globalThis, "fetch", () => assert.fail("The disabled playground must not make network requests"));
  const form = new FormData();
  form.set("branchId", "tan-binh");
  form.set("question", "hotline bình tân");
  assert.deepEqual(await askRag({}, form), { error: "Chức năng thử hỏi đáp đã được tắt." });
  assert.deepEqual(await askRag({}, new FormData()), { error: "Chức năng thử hỏi đáp đã được tắt." });
});

test("public chat accepts bounded questions without admin access and keeps branch scope on the server", async t => {
  t.mock.method(Date, "now", () => 1_800_000_000_000);
  for (const invalid of [null, {}, { question: "hotline", branchId: "quan-7" }, " ", "a".repeat(1001)]) {
    assert.match((await askCustomerChat(invalid)).error, /1.000/);
  }
  process.env.GEMINI_API_KEY = "test-public-key";
  let calls = 0;
  globalThis.ragGeminiMock = (_options, params) => {
    calls++;
    const input = JSON.parse(params.input);
    assert.deepEqual(input.branches.map(branch => branch.id), ["quan-7", "binh-tan", "tan-binh"]);
    assert.ok(input.sources.some(source => source.id === "menu-MON-007"));
    assert.ok(input.sources.some(source => source.id === "menu-TB-007"));
    return { status: "completed", output_text: JSON.stringify({ answer: "Quận 7 và Bình Tân: 159.000 đồng. Tân Bình: 119.000 đồng, chưa VAT.", source_ids: ["menu-MON-007", "menu-TB-007"] }) };
  };
  const response = await askCustomerChat("  lẩu tứ xuyên  ");
  assert.equal(calls, 1);
  assert.deepEqual(Object.keys(response), ["answer"]);
  assert.match(response.answer, /119.000/);
  assert.doesNotMatch(JSON.stringify(response), /test-public-key|menu-MON|source_ids|gemini|PDF/i);
});

test("public chat retains grounded fallbacks without exposing configuration or provider notices", async t => {
  t.mock.method(Date, "now", () => 1_800_000_060_000);
  const missing = await askCustomerChat("thời tiết trên sao hỏa");
  assert.match(missing.answer, /chưa tìm thấy/i);
  const unconfigured = await askCustomerChat("hotline Tân Bình");
  assert.match(unconfigured.answer, /0886146363/);
  process.env.GEMINI_API_KEY = "test-public-key";
  globalThis.ragGeminiMock = () => { throw Object.assign(new Error("SECRET_UPSTREAM test-public-key"), { status: 429 }); };
  const limited = await askCustomerChat("hotline Tân Bình");
  assert.match(limited.answer, /0886146363/);
  for (const response of [missing, unconfigured, limited]) {
    assert.deepEqual(Object.keys(response), ["answer"]);
    assert.doesNotMatch(JSON.stringify(response), /SECRET_UPSTREAM|test-public-key|GEMINI_API_KEY|429|notice|source_ids/);
  }
});

test("public chat respects shared admission before calling the provider", async () => {
  process.env.GEMINI_API_KEY = "test-public-key";
  globalThis.ragRateLimitError = "Bạn thao tác quá nhanh. Vui lòng thử lại sau 60 giây.";
  assert.deepEqual(await askCustomerChat("hotline Tân Bình"), { error: globalThis.ragRateLimitError });
  delete globalThis.ragRateLimitError;
  delete process.env.GEMINI_API_KEY;
  assert.match((await askCustomerChat("hotline Tân Bình")).answer, /0886146363/);
});

test("public chat does not leak request errors to customers", async t => {
  globalThis.ragRateLimitFailure = true;
  t.after(() => { delete globalThis.ragRateLimitFailure; });
  const response = await askCustomerChat("hotline");
  assert.match(response.error, /Chưa gửi được câu hỏi/);
  assert.doesNotMatch(JSON.stringify(response), /SECRET_HEADER_DETAIL/);
});

test("English ingredient questions keep their intent and language without Gemini", async () => {
  for (const question of ["what's in the mala hotpot", "What’s in the mala hot pot?", "What ingredients are in mala hotpot?", "What does the Sichuan hotpot contain?", "mala hotpot ingredients"]) {
    const scope = retrieveQuestionSources(question);
    assert.equal(scope.language, "en", question);
    assert.deepEqual(scope.sources.map(source => source.id), ["menu-MON-007", "menu-TB-007"]);
    const result = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
    assert.match(result.answer, /Confirmed ingredients: cabbage, napa cabbage, bok choy, enoki mushrooms, sweet corn, hotpot toppings, a choice of meat, braised duck blood/);
    assert.equal((result.answer.match(/Confirmed ingredients/g) ?? []).length, 1);
    assert.doesNotMatch(result.answer, /159|119|VAT|đồng|Bắp cải|Nguyên liệu|chili|peppercorn/i);
  }
  for (const item of ragMenuItems.filter(item => item.ingredients)) assert.ok(englishIngredientList(item.ingredients), item.id);
  assert.equal(englishIngredientList("Nấm bào ngư"), "oyster mushrooms");
  assert.equal(englishIngredientList("nguyên liệu chưa có bản dịch"), null);
  for (const [items, branch] of [[ragMenuItems, "quan-7"], [ragTanBinhMenuItems, "tan-binh"]]) {
    for (const item of items.filter(item => item.name.startsWith("Lẩu"))) {
      const question = `How much is ${englishMenuName(item.name, item.variant)}?`;
      assert.ok(searchKnowledge(question, branch).some(source => source.id === `menu-${item.id}`), question);
    }
  }
  assert.deepEqual(searchKnowledge("What's in the red tilapia fish hotpot?", "quan-7").map(source => source.id), ["menu-MON-023"]);
});

test("English menu questions distinguish prices, quantities, servings and unclear requests", async () => {
  const ask = async question => {
    const scope = retrieveQuestionSources(question);
    return generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
  };
  const price = await ask("How much is the mala hotpot?");
  assert.match(price.answer, /Quận 7, Bình Tân: 159,000 VND/);
  assert.match(price.answer, /Tân Bình: 119,000 VND/);
  assert.equal((price.answer.match(/VAT/g) ?? []).length, 1);
  assert.doesNotMatch(price.answer, /Confirmed ingredients/);
  const quantity = await ask("How many grams of meat are in mala hotpot at Tan Binh?");
  assert.match(quantity.answer, /exact weights and counts have not been confirmed/);
  assert.doesNotMatch(quantity.answer, /119|159|Confirmed ingredients/);
  const serving = await ask("How many people does mala hotpot serve?");
  assert.match(serving.answer, /serves one person/);
  assert.doesNotMatch(serving.answer, /VND|VAT/);
  const unclear = await ask("Is mala hotpot healthy?");
  assert.match(unclear.answer, /Which detail would you like to know/);
  assert.doesNotMatch(unclear.answer, /VND|VAT/);
  assert.equal(retrieveQuestionSources("What time do you open?").sources[0].id, "opening");
  assert.equal(retrieveQuestionSources("How can I get an invoice?").sources[0].id, "invoice");
  assert.equal(detectBranches("mala at District 7")[0].id, "quan-7");
  assert.equal(detectRagLanguage("Lẩu tứ xuyên có nguyên liệu gì?", "en"), "vi");
  assert.equal(detectRagLanguage("what's in lẩu tứ xuyên?", "vi"), "en");
  assert.equal(retrieveQuestionSources("mala", "en").language, "en");
  const missing = await ask("What's the weather on Mars?");
  assert.match(missing.answer, /I don't have confirmed information/);
});

test("Gemini receives the original English question and explicit response language, including failure paths", async () => {
  const question = "what's in the mala hotpot";
  const scope = retrieveQuestionSources(question);
  process.env.GEMINI_API_KEY = "test-language-key";
  globalThis.ragGeminiMock = (_options, params) => {
    const input = JSON.parse(params.input);
    assert.equal(input.question, question);
    assert.equal(input.response_language, "en");
    assert.ok(input.sources.every(source => source.answer_facts.some(fact => fact.startsWith("Confirmed ingredients:"))));
    return { status: "completed", output_text: JSON.stringify({ answer: "Quận 7, Bình Tân and Tân Bình: Confirmed ingredients include cabbage and braised duck blood.", source_ids: ["menu-MON-007", "menu-TB-007"] }) };
  };
  assert.equal((await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language)).mode, "gemini");
  globalThis.ragGeminiMock = () => ({ status: "completed", output_text: JSON.stringify({ answer: "Quận 7, Bình Tân và Tân Bình: Nguyên liệu gồm Bắp cải và huyết vịt om.", source_ids: ["menu-MON-007", "menu-TB-007"] }) });
  const wrongLanguage = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
  assert.equal(wrongLanguage.mode, "retrieval");
  assert.match(wrongLanguage.answer, /Confirmed ingredients/);
  globalThis.ragGeminiMock = () => ({ status: "completed", output_text: JSON.stringify({ answer: "Quận 7, Bình Tân and Tân Bình: Ingredients include cabbage (bắp cải) and braised duck blood (huyết vịt om).", source_ids: ["menu-MON-007", "menu-TB-007"] }) });
  const mixedLanguage = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
  assert.equal(mixedLanguage.mode, "retrieval");
  assert.doesNotMatch(mixedLanguage.answer, /bắp cải|huyết vịt/);
  globalThis.ragGeminiMock = () => { throw Object.assign(new Error("SECRET_PROVIDER"), { status: 429 }); };
  const limited = await generateRagAnswer(question, "All branches", scope.sources, scope.branches, scope.language);
  assert.equal(limited.answer, wrongLanguage.answer);
  assert.doesNotMatch(limited.answer, /SECRET_PROVIDER|Nguyên liệu|đồng/);
});

test("public chat uses the UI language only when the question has no explicit language", async t => {
  t.mock.method(Date, "now", () => 1_800_000_300_000);
  globalThis.ragCookies = { get: name => name === "lsm-language" ? { value: "en" } : undefined };
  t.after(() => { delete globalThis.ragCookies; });
  const bareName = await askCustomerChat("mala");
  assert.match(bareName.answer, /Prices exclude 8% VAT/);
  const english = await askCustomerChat("what's in the mala hotpot");
  assert.match(english.answer, /Confirmed ingredients/);
  assert.doesNotMatch(english.answer, /VND|VAT|Bắp cải/);
  const vietnamese = await askCustomerChat("Lẩu tứ xuyên có nguyên liệu gì?");
  assert.match(vietnamese.answer, /Nguyên liệu đã xác nhận/);
});

test("public chat provides booking and feedback instructions for the reported English questions", async t => {
  t.mock.method(Date, "now", () => 1_800_000_360_000);
  globalThis.ragCookies = { get: name => name === "lsm-language" ? { value: "vi" } : undefined };
  t.after(() => { delete globalThis.ragCookies; });
  const booking = await askCustomerChat("how to send a booking");
  assert.match(booking.answer, /\/booking.*Send reservation request/);
  assert.match(booking.answer, /Pending confirmation/);
  assert.doesNotMatch(booking.answer, /don't have confirmed information/);
  const feedback = await askCustomerChat("how to send feedback");
  assert.match(feedback.answer, /\/feedback.*Send feedback/);
  assert.match(feedback.answer, /phone number.*optional/);
  assert.doesNotMatch(feedback.answer, /Gửi phản hồi|don't have confirmed information/);
});
