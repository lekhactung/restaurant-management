import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import sharp from "sharp";

// Load the actual server modules with Node's TypeScript support and isolated Next.js APIs.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const stubs = {
      "server-only": "export {};",
      // Workflow tests isolate admission; rate-limit.test.mjs exercises the real guard.
      "@/lib/rate-limit": "export const checkRateLimit = async () => null;",
      "next/headers": "export const cookies = async () => globalThis.restaurantTestCookies;",
      "next/cache": "export const revalidatePath = () => {};",
      "next/navigation": "export const redirect = (url) => { throw new Error('redirect:' + url); };",
    };
    if (specifier in stubs) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

const { databaseRequest, getAdminBookingDashboard, getBookingHours, getFeedbackTickets, getAdminReport } = await import("../lib/db.ts");
const { reportDateRange } = await import("../lib/reports.ts");
const { submitFeedback } = await import("../app/(public)/feedback/actions.ts");
const { updateFeedbackStatus } = await import("../app/admin/feedback/actions.ts");
const { savePromotion, togglePromotion } = await import("../app/admin/promotions/actions.ts");
const { getPromotions, uploadPromotionBanner } = await import("../lib/promotion-store.ts");
const { GET: getPromotionBanner } = await import("../app/promotion-banners/[promotionId]/[filename]/route.ts");
const { countPromotionWords, getPromotionDescription } = await import("../lib/promotions.ts");
const { feedbackReference } = await import("../lib/feedback.ts");
const { submitBooking } = await import("../app/(public)/booking/actions.ts");
const { createAdminBooking, retryBookingEmail, reviewBooking, saveBookingHours } = await import("../app/admin/actions.ts");
const { authenticateAdmin, getAdminAccess, getAdminBranch, startAdminSession, endAdminSession } = await import("../lib/admin-session.ts");
const { hashAdminPassword, verifyAdminPassword } = await import("../lib/admin-password.ts");
const { branches } = await import("../data/company.ts");
const { bookingCalendarWeek, isBookingDate, lastBookingTime, maxGuests } = await import("../lib/booking.ts");
const { tanBinhMenuPages, menuPages, menuImage } = await import("../data/menu.ts");
const { changeLanguage } = await import("../app/language.ts");
const { getI18n } = await import("../lib/locale.ts");
const { createTranslator, formatDate, localeCookie, locales, messages, parseLocale } = await import("../lib/i18n.ts");
const branchRecipients = { "quan-7": "quan7@example.com", "binh-tan": "binhtan@example.com", "tan-binh": "tanbinh@example.com" };
const envNames = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "RESEND_API_KEY", "BOOKING_EMAIL_FROM", "BOOKING_EMAIL_QUAN_7", "BOOKING_EMAIL_BINH_TAN", "BOOKING_EMAIL_TAN_BINH"];
const savedEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
const testPassword = randomBytes(24).toString("base64url");
const testToken = randomBytes(32).toString("base64url");
const testAdmin = { id: randomUUID(), username: `test_${randomBytes(8).toString("hex")}`, branch_id: branches[0].id, auth_version: randomUUID(), is_active: true, is_master: false, password_hash: "" };
const activeSession = () => ({ auth_version: testAdmin.auth_version, admin: { id: testAdmin.id, branch_id: testAdmin.branch_id, is_active: true, is_master: testAdmin.is_master, auth_version: testAdmin.auth_version } });
before(async () => { testAdmin.password_hash = await hashAdminPassword(testPassword); });

beforeEach(() => {
  testAdmin.is_master = false;
  process.env.SUPABASE_URL = "https://test-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_only_not_a_real_key";
  process.env.RESEND_API_KEY = "re_test_only_not_a_real_key";
  process.env.BOOKING_EMAIL_FROM = "Restaurant <booking@example.com>";
  process.env.BOOKING_EMAIL_QUAN_7 = "quan7@example.com";
  process.env.BOOKING_EMAIL_BINH_TAN = "binhtan@example.com";
  process.env.BOOKING_EMAIL_TAN_BINH = "tanbinh@example.com";
  const cookies = new Map();
  globalThis.restaurantTestCookies = { get: (key) => cookies.get(key), set: (key, value, options) => cookies.set(key, { value, options }) };
});
after(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  delete globalThis.restaurantTestCookies;
});

function bookingForm(branchId = "quan-7") {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    requestId: "00000000-0000-4000-8000-000000000001", branchId,
    name: "Test Customer", phone: "0909000000", guests: "2", notes: "",
    date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10), time: "18:00",
  })) form.set(key, value);
  return form;
}

test("language preferences persist across routes and reject unsupported values", async () => {
  assert.equal((await getI18n()).locale, "vi");
  for (const locale of locales) {
    await changeLanguage(locale);
    const stored = globalThis.restaurantTestCookies.get(localeCookie);
    assert.equal(stored.value, locale);
    assert.equal(stored.options.path, "/");
    assert.equal(stored.options.maxAge, 365 * 24 * 60 * 60);
    assert.equal((await getI18n()).locale, locale);
  }
  await assert.rejects(changeLanguage("zh-CN"), /Unsupported language/);
  assert.equal(globalThis.restaurantTestCookies.get(localeCookie).value, "zh-TW");
  globalThis.restaurantTestCookies.set(localeCookie, "unsupported");
  assert.equal((await getI18n()).locale, "vi");
  assert.equal(parseLocale(["en"]), "vi");
});

test("English and Traditional Chinese cover menu page labels and preserve all interpolation values", () => {
  for (const text of [...menuPages, ...tanBinhMenuPages]) {
    assert.ok(messages[text], `Missing menu translation: ${text}`);
  }
  const parameters = (text) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();
  for (const [source, translations] of Object.entries(messages)) {
    for (const text of translations) {
      assert.ok(text.trim());
      assert.deepEqual(parameters(text), parameters(source), `Translation lost a value: ${source}`);
    }
  }
  assert.equal(createTranslator("en")("{count} người", { count: 12 }), "12 guests");
  assert.equal(createTranslator("zh-TW")("{count} người", { count: 12 }), "12 位");
  assert.equal(formatDate("2026-12-03", "en"), "03/12/2026");
  assert.equal(formatDate("2026-12-03", "zh-TW"), "2026/12/03");
});

test("booking and admin validation use the selected language without calling storage", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  for (const locale of ["en", "zh-TW"]) {
    await changeLanguage(locale);
    const translate = createTranslator(locale);
    const form = bookingForm();
    form.set("guests", "0");
    const result = await submitBooking({}, form);
    assert.equal(result.error, translate("Vui lòng chọn từ 1–{max} khách và nhập ghi chú tối đa 500 ký tự.", { max: maxGuests }));
    assert.equal((await createAdminBooking({}, form)).error, translate("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
    assert.equal((await saveBookingHours({}, form)).error, translate("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
  }
  assert.equal(network.mock.calls.length, 0);
});

// Exercise the real actions against isolated storage and mail HTTP boundaries.
function mockBookingServices(t) {
  const stored = new Map();
  const emails = [];
  const writes = [];
  const hours = branches.flatMap(branch => Array.from({ length: 7 }, (_, weekday) => ({
    branch_id: branch.id, weekday, last_booking_time: [0, 5, 6].includes(weekday) ? "18:00" : "20:30",
  })));
  const service = { stored, emails, writes, hours, hoursWrites: [], failHours: false, mailStatus: 200, emptyMailResponse: false, failInsert: false, failSentUpdate: false, failReads: false };
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.origin === "https://api.resend.com") {
      assert.equal(url.pathname, "/emails");
      assert.equal(options.headers.Authorization, `Bearer ${process.env.RESEND_API_KEY}`);
      assert.equal(options.cache, "no-store");
      const body = JSON.parse(options.body);
      emails.push({ body, key: options.headers["Idempotency-Key"] });
      return service.mailStatus === 200
        ? Response.json(service.emptyMailResponse ? {} : { id: "test-email-id" })
        : new Response("private upstream failure", { status: service.mailStatus });
    }
    assert.equal(url.origin, "https://test-project.supabase.co");
    if (url.pathname.endsWith("admin_sessions")) return Response.json([activeSession()]);
    if (url.pathname.endsWith("branch_booking_hours")) {
      if (service.failHours) return new Response(null, { status: 503 });
      if (options.method === "POST") {
        assert.equal(url.searchParams.get("on_conflict"), "branch_id,weekday");
        assert.match(options.headers.get("Prefer"), /resolution=merge-duplicates/);
        const changed = JSON.parse(options.body);
        service.hoursWrites.push(changed);
        for (const hour of changed) {
          const existing = hours.find(row => row.branch_id === hour.branch_id && row.weekday === hour.weekday);
          if (existing) Object.assign(existing, hour);
          else hours.push(hour);
        }
        return new Response(null, { status: 204 });
      }
      const branch = url.searchParams.get("branch_id");
      return Response.json(hours.filter(hour => !branch || branch === `eq.${hour.branch_id}`));
    }
    assert.equal(url.pathname, "/rest/v1/bookings");
    const id = url.searchParams.get("id")?.slice(3);
    if (options.method === "POST") {
      if (service.failInsert) return new Response(null, { status: 503 });
      const row = JSON.parse(options.body);
      assert.equal(url.searchParams.get("on_conflict"), "id");
      assert.match(options.headers.get("Prefer"), /resolution=ignore-duplicates/);
      writes.push(row);
      if (!stored.has(row.id)) stored.set(row.id, { status: "pending", email_status: "pending", ...row });
      return new Response(null, { status: 201 });
    }
    const row = stored.get(id);
    const matchesBranch = !url.searchParams.has("branch_id") || url.searchParams.get("branch_id") === `eq.${row?.branch_id}`;
    if (options.method === "PATCH") {
      const patch = JSON.parse(options.body);
      if (patch.email_status === "sent" && service.failSentUpdate) return new Response(null, { status: 503 });
      if (row && matchesBranch && !(url.searchParams.get("email_status") === "neq.sent" && row.email_status === "sent")) Object.assign(row, patch);
      return new Response(null, { status: 204 });
    }
    if (service.failReads) return new Response(null, { status: 503 });
    return Response.json(row && matchesBranch ? [row] : []);
  });
  return service;
}

test("missing configuration fails before any network request", async (t) => {
  delete process.env.SUPABASE_SECRET_KEY;
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected network request"));
  await assert.rejects(databaseRequest("bookings"), /Configure SUPABASE_URL/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("secret keys use the apikey header, HTTPS and uncached server requests", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, "https://test-project.supabase.co");
    assert.equal(url.searchParams.get("branch_id"), "eq.quan-7");
    assert.equal(options.headers.get("apikey"), process.env.SUPABASE_SECRET_KEY);
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.cache, "no-store");
    assert.equal(url.href.includes(process.env.SUPABASE_SECRET_KEY), false);
    return Response.json([]);
  });
  await databaseRequest("bookings", { branch_id: "eq.quan-7" });
  process.env.SUPABASE_URL = "http://insecure.example";
  await assert.rejects(databaseRequest("bookings"), /HTTPS/);
});

test("database failures do not include upstream data or credentials in errors", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("private customer details", { status: 503 }));
  await assert.rejects(databaseRequest("bookings"), { message: "Supabase bookings request failed (HTTP 503)." });
});

test("booking errors identify the database code and constraint without exposing customer rows", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    code: "23514", message: 'new row violates check constraint "bookings_phone_check"',
    details: "private customer details " + process.env.SUPABASE_SECRET_KEY,
  }, { status: 400 }));
  await assert.rejects(databaseRequest("bookings"), {
    message: "Supabase bookings request failed (HTTP 400, code 23514, constraint bookings_phone_check).",
  });
  fetch.mock.mockImplementation(async () => Response.json({
    code: "22P02", message: "invalid input containing private customer details",
    details: process.env.SUPABASE_SECRET_KEY,
  }, { status: 400 }));
  await assert.rejects(databaseRequest("bookings"), {
    message: "Supabase bookings request failed (HTTP 400, code 22P02).",
  });
});

test("booking retries preserve the original branch and never overwrite a request", async (t) => {
  const { writes, emails } = mockBookingServices(t);
  const first = await submitBooking({}, bookingForm());
  const retry = await submitBooking({}, bookingForm("binh-tan"));
  assert.equal(first.confirmation.branch.id, "quan-7");
  assert.equal(retry.confirmation.branch.id, "quan-7");
  assert.equal(writes.length, 1);
  assert.equal(emails.length, 1);
  assert.deepEqual(emails[0].body.to, ["quan7@example.com"]);
});

test("website bookings notify exactly their selected branch using stored details and a fixed website source", async (t) => {
  const { stored, emails } = mockBookingServices(t);
  for (const branch of branches) {
    const form = bookingForm(branch.id);
    form.set("requestId", randomUUID());
    form.set("source", "facebook");
    form.set("email", "forged@example.com");
    form.set("notes", "Ghế trẻ em <script>text only</script>");
    const result = await submitBooking({}, form);
    assert.equal(result.warning, undefined);
    assert.equal(stored.get(result.confirmation.reference).email_status, "sent");
    assert.equal(stored.get(result.confirmation.reference).source, "website");
    const email = emails.at(-1);
    assert.deepEqual(email.body.to, [branchRecipients[branch.id]]);
    assert.equal(email.key, `booking/${result.confirmation.reference}`);
    for (const text of [branch.name, "Website", "Test Customer", "0909000000", "18:00", "Số khách: 2", "Ghế trẻ em"]) assert.ok(email.body.text.includes(text));
    assert.equal(email.body.html, undefined);
  }
});

test("domain-free testing can route both branches to the same mailbox while preserving branch details", async (t) => {
  process.env.BOOKING_EMAIL_FROM = "onboarding@resend.dev";
  process.env.BOOKING_EMAIL_QUAN_7 = "resend-account@example.com";
  process.env.BOOKING_EMAIL_BINH_TAN = "resend-account@example.com";
  process.env.BOOKING_EMAIL_TAN_BINH = "resend-account@example.com";
  const { emails } = mockBookingServices(t);
  for (const branch of branches) {
    const form = bookingForm(branch.id);
    form.set("requestId", randomUUID());
    assert.ok((await submitBooking({}, form)).confirmation);
    const email = emails.at(-1).body;
    assert.equal(email.from, "onboarding@resend.dev");
    assert.deepEqual(email.to, ["resend-account@example.com"]);
    assert.ok(email.subject.includes(branch.name));
    assert.ok(email.text.includes(`Chi nhánh: ${branch.name}`));
  }
  assert.equal(emails.length, branches.length);
});

test("admin creates external bookings only for the authenticated branch", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const { stored, emails } = mockBookingServices(t);
  for (const source of ["facebook", "zalo", "phone", "other"]) {
    const form = bookingForm("binh-tan");
    form.set("requestId", randomUUID());
    form.set("source", source);
    form.set("status", "confirmed");
    const result = await createAdminBooking({}, form);
    assert.equal(result.confirmation.branch.id, "quan-7");
    const saved = stored.get(result.confirmation.reference);
    assert.equal(saved.source, source);
    assert.equal(saved.status, "pending");
    assert.equal(saved.branch_id, "quan-7");
    assert.deepEqual(emails.at(-1).body.to, ["quan7@example.com"]);
  }
});

test("external creation requires authentication, validates source and reuses server validation", async (t) => {
  const { stored, emails } = mockBookingServices(t);
  const form = bookingForm();
  form.set("source", "facebook");
  assert.ok((await createAdminBooking({}, form)).error);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  for (const source of ["", "website", "unknown", "__proto__", "constructor"]) {
    form.set("source", source);
    assert.ok((await createAdminBooking({}, form)).error);
  }
  form.set("source", "zalo");
  form.set("guests", String(maxGuests + 1));
  assert.ok((await createAdminBooking({}, form)).error);
  assert.equal(stored.size, 0);
  assert.equal(emails.length, 0);
});

test("master admins create bookings for either branch and mail follows the chosen branch", async (t) => {
  testAdmin.is_master = true;
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const { stored, emails } = mockBookingServices(t);
  for (const branch of branches) {
    const form = bookingForm(branch.id);
    form.set("requestId", randomUUID());
    form.set("source", "zalo");
    const result = await createAdminBooking({}, form);
    assert.equal(result.confirmation.branch.id, branch.id);
    assert.equal(stored.get(result.confirmation.reference).branch_id, branch.id);
    assert.deepEqual(emails.at(-1).body.to, [branchRecipients[branch.id]]);
  }
  const invalid = bookingForm("all");
  invalid.set("source", "facebook");
  assert.ok((await createAdminBooking({}, invalid)).error);
  assert.equal(stored.size, branches.length);
});

test("master admins may retry another branch's email, still using that booking's recipient", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.mailStatus = 503;
  const result = await submitBooking({}, bookingForm("binh-tan"));
  service.mailStatus = 200;
  testAdmin.is_master = true;
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const retry = new FormData();
  retry.set("id", result.confirmation.reference);
  assert.equal(await retryBookingEmail("", retry), "");
  assert.equal(service.stored.get(result.confirmation.reference).email_status, "sent");
  assert.deepEqual(service.emails.at(-1).body.to, ["binhtan@example.com"]);
});

test("email failures preserve bookings and authenticated retries use persisted branch, source and customer data", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.mailStatus = 503;
  const form = bookingForm();
  const result = await submitBooking({}, form);
  assert.ok(result.confirmation);
  assert.ok(result.warning);
  assert.equal(service.stored.get(result.confirmation.reference).email_status, "failed");
  service.mailStatus = 200;
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const retry = new FormData();
  retry.set("id", result.confirmation.reference);
  retry.set("branch_id", "binh-tan");
  retry.set("name", "Forged Customer");
  assert.equal(await retryBookingEmail("", retry), "");
  assert.equal(service.stored.get(result.confirmation.reference).email_status, "sent");
  assert.deepEqual(service.emails[0], service.emails[1]);
  await retryBookingEmail("", retry);
  assert.equal(service.emails.length, 2);
  assert.equal(service.writes.length, 1);
});

test("a lost email status update retries with the same provider idempotency key", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.failSentUpdate = true;
  assert.ok((await submitBooking({}, bookingForm())).confirmation);
  service.failSentUpdate = false;
  const retry = bookingForm("binh-tan");
  retry.set("name", "Changed Customer");
  await submitBooking({}, retry);
  assert.deepEqual(service.emails[0], service.emails[1]);
  assert.equal(service.writes.length, 1);
});

test("missing branch mail configuration never falls back to another recipient", async (t) => {
  const { stored, emails } = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  delete process.env.BOOKING_EMAIL_BINH_TAN;
  const result = await submitBooking({}, bookingForm("binh-tan"));
  assert.ok(result.confirmation);
  assert.ok(result.warning);
  assert.equal(stored.get(result.confirmation.reference).email_status, "failed");
  assert.equal(emails.length, 0);
});

test("mail requests without a provider message ID remain retryable", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.emptyMailResponse = true;
  const result = await submitBooking({}, bookingForm());
  assert.ok(result.confirmation);
  assert.equal(service.stored.get(result.confirmation.reference).email_status, "failed");
});

test("email retries and external creation cannot access another branch's booking", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  const result = await submitBooking({}, bookingForm("binh-tan"));
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const retry = new FormData();
  retry.set("id", result.confirmation.reference);
  assert.ok(await retryBookingEmail("", retry));
  const form = bookingForm();
  form.set("source", "facebook");
  assert.ok((await createAdminBooking({}, form)).error);
  assert.equal(service.stored.get(result.confirmation.reference).branch_id, "binh-tan");
  assert.equal(service.emails.length, 1);
});

test("unauthenticated email retries cannot reach storage or mail", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unauthenticated request reached a service"));
  const form = new FormData();
  form.set("id", randomUUID());
  assert.ok(await retryBookingEmail("", form));
});

test("storage failures never report success or send an email", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.failInsert = true;
  assert.ok((await submitBooking({}, bookingForm())).error);
  service.failReads = true;
  assert.ok((await submitBooking({}, bookingForm())).error);
  assert.equal(service.emails.length, 0);
});

test("invalid booking input is rejected without contacting Supabase", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected database access"));
  const form = bookingForm();
  form.set("guests", String(maxGuests + 1));
  assert.ok((await submitBooking({}, form)).error);
});

function hoursForm(branchId = "quan-7", cutoff = "18:00") {
  const form = new FormData();
  form.set("branchId", branchId);
  for (let day = 0; day < 7; day++) form.set(`cutoff.${day}`, cutoff);
  return form;
}

function futureWeekday(weekday) {
  const date = new Date(Date.now() + 7 * 86400000);
  while (date.getUTCDay() !== weekday) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

test("cutoffs use the selected booking date, including Sunday and month boundaries", () => {
  const hours = [
    { branch_id: "quan-7", weekday: 5, last_booking_time: "18:00" },
    { branch_id: "quan-7", weekday: 6, last_booking_time: "17:30" },
    { branch_id: "quan-7", weekday: 0, last_booking_time: "18:00" },
    { branch_id: "binh-tan", weekday: 5, last_booking_time: "19:00" },
  ];
  assert.equal(lastBookingTime(hours, "quan-7", "2026-11-27"), "18:00");
  assert.equal(lastBookingTime(hours, "quan-7", "2026-11-28"), "17:30");
  assert.equal(lastBookingTime(hours, "quan-7", "2026-11-29"), "18:00");
  assert.equal(lastBookingTime(hours, "quan-7", "2027-01-01"), "18:00");
  assert.equal(lastBookingTime(hours, "binh-tan", "2026-11-27"), "19:00");
  assert.equal(lastBookingTime(hours, "binh-tan", "2026-11-28"), undefined);
  assert.equal(lastBookingTime(hours, "quan-7", "invalid"), undefined);
});

test("Friday through Sunday accept 18:00 and reject later arrivals in website and admin actions", async (t) => {
  const { writes, emails } = mockBookingServices(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  testAdmin.is_master = true;
  for (const action of [submitBooking, createAdminBooking]) {
    for (const branch of branches) {
      for (const weekday of [0, 5, 6]) {
        const form = bookingForm(branch.id);
        form.set("requestId", randomUUID());
        form.set("date", futureWeekday(weekday));
        form.set("source", "facebook");
        assert.ok((await action({}, form)).confirmation);
        form.set("requestId", randomUUID());
        form.set("time", "18:30");
        form.set("cutoff", "20:30");
        assert.match((await action({}, form)).error, /18:00/);
      }
    }
  }
  assert.equal(writes.length, 2 * branches.length * 3);
  assert.equal(emails.length, 2 * branches.length * 3);
});

test("Monday through Thursday retain their final 20:30 slot", async (t) => {
  const { writes } = mockBookingServices(t);
  for (const weekday of [1, 2, 3, 4]) {
    const form = bookingForm();
    form.set("requestId", randomUUID());
    form.set("date", futureWeekday(weekday));
    form.set("time", "20:30");
    assert.ok((await submitBooking({}, form)).confirmation);
  }
  assert.equal(writes.length, 4);
});

test("branch admins save seven daily cutoffs only for their own branch", async (t) => {
  const service = mockBookingServices(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  assert.ok((await saveBookingHours({}, hoursForm("binh-tan"))).error);
  assert.equal(service.hoursWrites.length, 0);
  assert.ok((await saveBookingHours({}, hoursForm("quan-7", "17:30"))).success);
  assert.equal(service.hoursWrites.length, 1);
  assert.equal(service.hoursWrites[0].length, 7);
  assert.ok(service.hours.filter(hour => hour.branch_id === "quan-7").every(hour => hour.last_booking_time === "17:30"));
  assert.equal(service.hours.find(hour => hour.branch_id === "binh-tan" && hour.weekday === 5).last_booking_time, "18:00");
  assert.equal((await getBookingHours("quan-7")).length, 7);
});

test("master admins save either branch and new submissions honor the latest cutoff", async (t) => {
  const service = mockBookingServices(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  testAdmin.is_master = true;
  const original = bookingForm();
  original.set("date", futureWeekday(5));
  assert.ok((await submitBooking({}, original)).confirmation);
  assert.ok((await saveBookingHours({}, hoursForm("quan-7", "17:00"))).success);
  assert.ok((await saveBookingHours({}, hoursForm("binh-tan", "19:00"))).success);
  const retry = await submitBooking({}, original);
  assert.ok(retry.confirmation, "Previously accepted bookings must remain retriable");
  original.set("requestId", randomUUID());
  assert.match((await submitBooking({}, original)).error, /17:00/);
  original.set("branchId", "binh-tan");
  original.set("time", "19:00");
  assert.ok((await submitBooking({}, original)).confirmation);
  assert.equal(service.writes.length, 2);
});

test("editing hours requires authentication and rejects incomplete, malformed or out-of-range times", async (t) => {
  const service = mockBookingServices(t);
  assert.ok((await saveBookingHours({}, hoursForm())).error);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  for (const cutoff of ["", "09:30", "18:15", "21:00", "18:00:00", "invalid"]) {
    assert.ok((await saveBookingHours({}, hoursForm("quan-7", cutoff))).error);
  }
  const incomplete = hoursForm();
  incomplete.delete("cutoff.0");
  assert.ok((await saveBookingHours({}, incomplete)).error);
  assert.equal(service.hoursWrites.length, 0);
});

test("unavailable hours fail without saving a booking or resetting the existing configuration", async (t) => {
  const service = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  service.failHours = true;
  assert.ok((await submitBooking({}, bookingForm())).error);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  assert.ok((await saveBookingHours({}, hoursForm())).error);
  assert.equal(service.hoursWrites.length, 0);
  assert.equal(service.writes.length, 0);
  service.failHours = false;
  service.hours.splice(0, service.hours.length);
  assert.ok((await submitBooking({}, bookingForm())).error);
  assert.equal(service.emails.length, 0);
});

test("Tân Bình is confirmed, uses all 16 PDF pages and keeps the other branches' menu assets", () => {
  const branch = branches.find(row => row.id === "tan-binh");
  assert.ok(branch, "The confirmed Tân Bình branch must be configured");
  assert.equal(branch.name, "Tân Bình");
  assert.equal(branch.isPlaceholder, false, "Tân Bình is confirmed and must not be marked as placeholder data");
  assert.ok(branch.address && branch.hotline);
  assert.equal(menuPages.length, 17);
  assert.equal(menuImage(4), "/menu/04.webp");
  assert.equal(menuImage(4, "quan-7"), "/menu/04.webp");
  assert.equal(menuImage(4, "binh-tan"), "/menu/04.webp");
  assert.equal(tanBinhMenuPages.length, 16);
  assert.equal(tanBinhMenuPages[5], "Lẩu mì cay");
  assert.equal(tanBinhMenuPages.at(-1), "Bìa sau");
  for (let page = 1; page <= tanBinhMenuPages.length; page++) {
    const imagePath = menuImage(page, "tan-binh");
    assert.equal(imagePath, `/menu/tan-binh/${String(page).padStart(2, "0")}.webp`);
    const image = readFileSync(new URL(`../public${imagePath}`, import.meta.url));
    assert.ok(image.length > 1000, `Missing menu page ${page}`);
    assert.equal(image.toString("ascii", 0, 4), "RIFF");
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
  }
});

test("Tân Bình notification does not fall back to another branch's recipient", async (t) => {
  const { emails, stored } = mockBookingServices(t);
  t.mock.method(console, "error", () => {});
  delete process.env.BOOKING_EMAIL_TAN_BINH;
  const result = await submitBooking({}, bookingForm("tan-binh"));
  assert.equal(result.confirmation.branch.id, "tan-binh");
  assert.ok(result.warning);
  assert.equal(stored.get(result.confirmation.reference).email_status, "failed");
  assert.equal(emails.length, 0);
});

test("a Tân Bình branch admin receives only its assigned branch and may edit its hours", async (t) => {
  const { hoursWrites } = mockBookingServices(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const originalBranch = testAdmin.branch_id;
  testAdmin.branch_id = "tan-binh";
  try {
    assert.equal((await getAdminBranch("quan-7")).id, "tan-binh");
    assert.ok((await saveBookingHours({}, hoursForm("quan-7"))).error);
    assert.ok((await saveBookingHours({}, hoursForm("tan-binh", "17:30"))).success);
    const form = bookingForm("binh-tan");
    form.set("time", "17:00");
    form.set("source", "zalo");
    assert.equal((await createAdminBooking({}, form)).confirmation.branch.id, "tan-binh");
    assert.ok(hoursWrites[0].every(hour => hour.branch_id === "tan-binh"));
  } finally {
    testAdmin.branch_id = originalBranch;
  }
});

test("the admin dashboard loads bookings, all calendar totals and scoped hours in one uncached request", async (t) => {
  const result = { counts: { pending: 2, confirmed: 0, declined: 0 }, bookings: [], day_counts: { "2026-11-23": 0, "2026-11-24": 3, "2026-11-25": 1501 }, hours: [] };
  const network = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/rpc/admin_booking_dashboard");
    assert.deepEqual(JSON.parse(options.body), { p_branch_id: "binh-tan", p_status: "pending", p_date: "2026-11-23", p_hours_branch_id: "binh-tan" });
    assert.equal(options.method, "POST");
    assert.equal(options.cache, "no-store");
    return Response.json(result);
  });
  assert.deepEqual(await getAdminBookingDashboard("binh-tan", "pending", "2026-11-23", "binh-tan"), result);
  assert.equal(network.mock.callCount(), 1);
});

test("master dashboard filters bookings independently from the hours needed to create at any branch", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => Response.json({ counts: {}, bookings: [], day_counts: {}, hours: [] }));
  await getAdminBookingDashboard(null, "", "2026-11-23", null);
  assert.deepEqual(JSON.parse(network.mock.calls[0].arguments[1].body), { p_branch_id: null, p_status: null, p_date: "2026-11-23", p_hours_branch_id: null });
  await getAdminBookingDashboard("tan-binh", "confirmed", "2026-11-24", null);
  assert.deepEqual(JSON.parse(network.mock.calls[1].arguments[1].body), { p_branch_id: "tan-binh", p_status: "confirmed", p_date: "2026-11-24", p_hours_branch_id: null });
});

test("failed dashboard reads do not become empty calendars", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  await assert.rejects(getAdminBookingDashboard("quan-7", "", "2026-11-23", "quan-7"), /HTTP 503/);
});

test("booking dates accept calendar dates and reject malformed or repeated query parameters", () => {
  for (const date of ["2026-11-23", "2024-02-29", "2020-01-01"]) assert.equal(isBookingDate(date), true);
  for (const date of [undefined, ["2026-11-23"], "", "all", "2026-02-29", "2026-02-31", "2026-13-01", "2026-1-01", "0000-01-01", "2026-11-23T00:00:00Z"]) {
    assert.equal(isBookingDate(date), false);
  }
});

test("the horizontal calendar keeps the selected week and crosses month and year boundaries", () => {
  const week = bookingCalendarWeek("2026-11-23");
  assert.deepEqual(week.days, ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
  assert.equal(week.previous, "2026-11-16");
  assert.equal(week.next, "2026-11-30");
  assert.deepEqual(bookingCalendarWeek("2026-11-29"), week);
  assert.deepEqual(bookingCalendarWeek("2026-12-31").days, ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  assert.ok(bookingCalendarWeek("2024-02-29").days.includes("2024-02-29"));
  assert.ok(bookingCalendarWeek("9999-12-31").days.every(isBookingDate));
});

test("sessions store only hashed tokens and retain secure cookie flags", async (t) => {
  let inserted;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/admin_sessions");
    if (options.method === "POST") inserted = JSON.parse(options.body);
    else {
      assert.equal(options.method, "DELETE");
      assert.match(url.searchParams.get("expires_at"), /^lte\.\d+$/);
    }
    return new Response(null, { status: 204 });
  });
  const before = Date.now();
  await startAdminSession({ id: testAdmin.id, auth_version: testAdmin.auth_version, branch: branches[0] });
  const cookie = globalThis.restaurantTestCookies.get("lsm_admin");
  assert.match(inserted.token_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(inserted.token_hash, cookie.value);
  assert.equal(inserted.admin_id, testAdmin.id);
  assert.equal(inserted.auth_version, testAdmin.auth_version);
  assert.equal(inserted.token_hash, createHash("sha256").update(cookie.value).digest("hex"));
  assert.ok(inserted.expires_at >= before + 8 * 60 * 60 * 1000);
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.sameSite, "strict");
  assert.equal(cookie.options.path, "/admin");
  assert.equal(cookie.options.secure, process.env.NODE_ENV === "production");
});

test("expired sessions cannot authorize an admin branch", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(url.searchParams.get("expires_at"), /^gt\.\d+$/);
    assert.match(url.searchParams.get("token_hash"), /^eq\.[a-f0-9]{64}$/);
    return Response.json([]);
  });
  assert.equal(await getAdminBranch(), null);
});

test("reviewing a booking ignores a forged branch and only updates pending records", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  let patched = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname.endsWith("admin_sessions")) return Response.json([activeSession()]);
    assert.equal(options.method, "PATCH");
    assert.equal(url.searchParams.get("branch_id"), "eq.quan-7");
    assert.equal(url.searchParams.get("status"), "eq.pending");
    assert.deepEqual(JSON.parse(options.body), { status: "confirmed" });
    patched = true;
    return new Response(null, { status: 204 });
  });
  const form = new FormData();
  form.set("id", "00000000-0000-4000-8000-000000000001");
  form.set("branch_id", "binh-tan");
  form.set("status", "confirmed");
  await reviewBooking(form);
  assert.equal(patched, true);
});

test("master access comes from the database and allows reviewing either branch", async (t) => {
  testAdmin.is_master = true;
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  let patched = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname.endsWith("admin_sessions")) return Response.json([activeSession()]);
    assert.equal(options.method, "PATCH");
    assert.equal(url.searchParams.has("branch_id"), false);
    assert.equal(url.searchParams.get("status"), "eq.pending");
    patched = true;
    return new Response(null, { status: 204 });
  });
  assert.equal((await getAdminAccess()).isMaster, true);
  const form = new FormData();
  form.set("id", randomUUID());
  form.set("status", "confirmed");
  await reviewBooking(form);
  assert.equal(patched, true);
});

test("branch admins cannot forge master access or select another branch", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  mockBookingServices(t);
  assert.equal((await getAdminAccess()).isMaster, false);
  assert.equal((await getAdminBranch("binh-tan")).id, "quan-7");
  const form = bookingForm("binh-tan");
  form.set("is_master", "true");
  form.set("source", "facebook");
  assert.equal((await createAdminBooking({}, form)).confirmation.branch.id, "quan-7");
});

test("password hashes use independent salts and reject wrong or malformed credentials", async () => {
  const another = await hashAdminPassword(testPassword);
  assert.notEqual(another, testAdmin.password_hash);
  assert.ok(!another.includes(testPassword));
  assert.equal(await verifyAdminPassword(testPassword, another), true);
  assert.equal(await verifyAdminPassword(testPassword + "x", another), false);
  assert.equal(await verifyAdminPassword(testPassword, "malformed"), false);
  await assert.rejects(hashAdminPassword("short"), /24/);
});

test("authentication reads custom account names from the database without returning password hashes", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.pathname, "/rest/v1/admins");
    assert.equal(url.searchParams.get("username"), `eq.${testAdmin.username}`);
    return Response.json([testAdmin]);
  });
  assert.deepEqual(await authenticateAdmin(` ${testAdmin.username.toUpperCase()} `, testPassword), {
    id: testAdmin.id, auth_version: testAdmin.auth_version, branch: branches[0], isMaster: false,
  });
  assert.equal(await authenticateAdmin(testAdmin.username, testPassword + "x"), null);
});

test("master authentication returns database-backed privileges without password hashes", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(url.searchParams.get("select").includes("is_master"));
    assert.equal(url.searchParams.get("username"), "eq.gm");
    return Response.json([{ ...testAdmin, username: "gm", is_master: true }]);
  });
  const account = await authenticateAdmin("gm", testPassword);
  assert.equal(account.isMaster, true);
  assert.equal(account.password_hash, undefined);
});

test("revoking master access invalidates its existing session", async (t) => {
  testAdmin.is_master = true;
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const session = activeSession();
  t.mock.method(globalThis, "fetch", async () => Response.json([session]));
  assert.equal((await getAdminAccess()).isMaster, true);
  session.admin.is_master = false;
  session.admin.auth_version = randomUUID();
  assert.equal(await getAdminAccess(), null);
});

test("unknown and disabled accounts cannot authenticate", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  assert.equal(await authenticateAdmin(testAdmin.username, testPassword), null);
  fetch.mock.mockImplementation(async () => Response.json([{ ...testAdmin, is_active: false }]));
  assert.equal(await authenticateAdmin(testAdmin.username, testPassword), null);
});

test("password, branch or activation changes revoke existing sessions", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const session = activeSession();
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(url.searchParams.get("select"), /admin:admins!inner/);
    return Response.json([session]);
  });
  assert.equal((await getAdminBranch()).id, branches[0].id);
  session.admin.auth_version = randomUUID();
  assert.equal(await getAdminBranch(), null);
  session.admin.auth_version = session.auth_version;
  session.admin.is_active = false;
  assert.equal(await getAdminBranch(), null);
});

test("old branch-bearing cookies are rejected without database access", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", `${branches[0].id}.${testToken}`);
  t.mock.method(globalThis, "fetch", () => assert.fail("Old cookie must not reach the database"));
  assert.equal(await getAdminBranch(), null);
});

test("logout deletes the token hash and clears the cookie", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "DELETE");
    assert.equal(url.searchParams.get("token_hash"), `eq.${createHash("sha256").update(testToken).digest("hex")}`);
    return new Response(null, { status: 204 });
  });
  await endAdminSession();
  assert.equal(globalThis.restaurantTestCookies.get("lsm_admin").value, "");
});

function feedbackForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ requestId: randomUUID(), branchId: "tan-binh", diningAt: "2026-01-02T18:30", staffName: "", content: "  Món ăn ngon, phục vụ tốt.  " })) form.set(key, value);
  return form;
}

function mockFeedbackStorage(t) {
  const service = { rows: new Map(), writes: [], fail: false };
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.pathname.endsWith("admin_sessions")) return Response.json([activeSession()]);
    assert.equal(url.pathname, "/rest/v1/feedback_tickets");
    assert.equal(options.headers.get("apikey"), process.env.SUPABASE_SECRET_KEY);
    if (service.fail) return new Response(null, { status: 503 });
    if (options.method === "POST") {
      assert.equal(url.searchParams.get("on_conflict"), "id");
      assert.equal(url.searchParams.get("select"), "ticket_number");
      assert.match(options.headers.get("Prefer"), /resolution=ignore-duplicates,return=representation/);
      const data = JSON.parse(options.body);
      service.writes.push(data);
      if (service.rows.has(data.id)) return Response.json([]);
      const row = { ...data, ticket_number: service.rows.size + 1, status: "new", created_at: new Date().toISOString() };
      service.rows.set(row.id, row);
      return Response.json([{ ticket_number: row.ticket_number }]);
    }
    let rows = [...service.rows.values()].filter(row => ["id", "branch_id", "status"].every(key => !url.searchParams.has(key) || url.searchParams.get(key) === `eq.${row[key]}`));
    if (options.method === "PATCH") {
      assert.equal(url.searchParams.get("select"), "id");
      assert.equal(options.headers.get("Prefer"), "return=representation");
      const patch = JSON.parse(options.body);
      assert.deepEqual(Object.keys(patch), ["status"]);
      rows.forEach(row => { row.status = patch.status; });
      return Response.json(rows.map(row => ({ id: row.id })));
    }
    if (url.searchParams.get("select") === "ticket_number") return Response.json(rows.map(row => ({ ticket_number: row.ticket_number })));
    assert.match(url.searchParams.get("select"), /(?:^|,)customer_phone(?:,|$)/);
    rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return Response.json(rows.slice(offset, offset + Number(url.searchParams.get("limit"))));
  });
  return service;
}

test("feedback saves Vietnam dining time, optional phone and staff, and an immutable ticket across retries", async (t) => {
  const service = mockFeedbackStorage(t);
  const form = feedbackForm();
  form.set("status", "resolved");
  form.set("ticket_number", "999");
  assert.deepEqual(await submitFeedback({}, form), { ticketNumber: 1 });
  const saved = service.rows.get(form.get("requestId"));
  assert.equal(saved.status, "new");
  assert.equal(saved.content, "Món ăn ngon, phục vụ tốt.");
  assert.equal(saved.staff_name, "");
  assert.equal(saved.customer_phone, "");
  assert.equal(new Date(saved.dining_at).toISOString(), "2026-01-02T11:30:00.000Z");
  form.set("content", "Do not overwrite");
  assert.deepEqual(await submitFeedback({}, form), { ticketNumber: 1 });
  assert.equal(service.rows.size, 1);
  assert.equal(saved.content, "Món ăn ngon, phục vụ tốt.");
  assert.equal(feedbackReference(saved.ticket_number), "FB-000001");
  assert.equal(feedbackReference(1234567), "FB-1234567");
  const second = feedbackForm();
  second.set("staffName", "  Nhân viên A  ");
  second.set("customerPhone", "  +84 (909) 000-000  ");
  assert.deepEqual(await submitFeedback({}, second), { ticketNumber: 2 });
  assert.equal(service.rows.get(second.get("requestId")).staff_name, "Nhân viên A");
  assert.equal(service.rows.get(second.get("requestId")).customer_phone, "+84909000000");
  second.set("customerPhone", "0909000001");
  assert.deepEqual(await submitFeedback({}, second), { ticketNumber: 2 });
  assert.equal(service.rows.get(second.get("requestId")).customer_phone, "+84909000000");
  assert.equal((await getFeedbackTickets("tan-binh", "", 1)).tickets.find(ticket => ticket.id === second.get("requestId")).customer_phone, "+84909000000");
  const third = feedbackForm();
  third.set("customerPhone", "   ");
  assert.deepEqual(await submitFeedback({}, third), { ticketNumber: 3 });
  assert.equal(service.rows.get(third.get("requestId")).customer_phone, "");
});

test("feedback rejects invalid, blank, oversized and future input before storage, with localized errors", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => assert.fail("Invalid feedback must not reach storage"));
  for (const locale of locales) {
    await changeLanguage(locale);
    for (const [key, value, message] of [
      ["requestId", "bad-id", "Vui lòng tải lại trang rồi gửi yêu cầu."],
      ["branchId", "unknown", "Vui lòng chọn chi nhánh dùng bữa."],
      ["diningAt", "2026-02-30T18:30", "Vui lòng chọn thời gian dùng bữa hợp lệ, không ở tương lai."],
      ["diningAt", "2026-01-02T24:00", "Vui lòng chọn thời gian dùng bữa hợp lệ, không ở tương lai."],
      ["diningAt", "2026-01-02T18:30Z", "Vui lòng chọn thời gian dùng bữa hợp lệ, không ở tương lai."],
      ["diningAt", "9999-12-31T18:30", "Vui lòng chọn thời gian dùng bữa hợp lệ, không ở tương lai."],
      ["staffName", "a".repeat(101), "Tên nhân viên tối đa 100 ký tự."],
      ["customerPhone", "12345678", "Vui lòng nhập số điện thoại hợp lệ."],
      ["customerPhone", "1".repeat(16), "Vui lòng nhập số điện thoại hợp lệ."],
      ["customerPhone", "0909abc000", "Vui lòng nhập số điện thoại hợp lệ."],
      ["customerPhone", "++84909000000", "Vui lòng nhập số điện thoại hợp lệ."],
      ["customerPhone", "---", "Vui lòng nhập số điện thoại hợp lệ."],
      ["content", " \n ", "Vui lòng nhập nội dung từ 1 đến 5.000 ký tự."],
      ["content", "a".repeat(5001), "Vui lòng nhập nội dung từ 1 đến 5.000 ký tự."],
    ]) {
      const form = feedbackForm();
      form.set(key, value);
      assert.deepEqual(await submitFeedback({}, form), { error: createTranslator(locale)(message) });
    }
  }
  assert.equal(network.mock.calls.length, 0);
});

test("feedback storage failures never report successful submission", async (t) => {
  const service = mockFeedbackStorage(t);
  service.fail = true;
  t.mock.method(console, "error", () => {});
  const result = await submitFeedback({}, feedbackForm());
  assert.ok(result.error);
  assert.equal(result.ticketNumber, undefined);
  assert.equal(service.rows.size, 0);
});

test("feedback updates require authentication and branch admins cannot forge access", async (t) => {
  const service = mockFeedbackStorage(t);
  const own = feedbackForm();
  own.set("branchId", testAdmin.branch_id);
  await submitFeedback({}, own);
  const other = feedbackForm();
  await submitFeedback({}, other);
  const patch = new FormData();
  patch.set("id", own.get("requestId"));
  patch.set("previousStatus", "new");
  patch.set("status", "in_progress");
  assert.ok((await updateFeedbackStatus({}, patch)).error);
  assert.equal(service.rows.get(own.get("requestId")).status, "new");
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  patch.set("branchId", "tan-binh");
  patch.set("isMaster", "true");
  patch.set("id", other.get("requestId"));
  assert.ok((await updateFeedbackStatus({}, patch)).error);
  assert.equal(service.rows.get(other.get("requestId")).status, "new");
  patch.set("id", own.get("requestId"));
  assert.ok((await updateFeedbackStatus({}, patch)).success);
  assert.equal(service.rows.get(own.get("requestId")).status, "in_progress");
  assert.ok((await updateFeedbackStatus({}, patch)).error, "A stale status must not overwrite another update");
  patch.set("previousStatus", "in_progress");
  patch.set("status", "unknown");
  assert.ok((await updateFeedbackStatus({}, patch)).error);
  service.fail = true;
  patch.set("status", "resolved");
  assert.ok((await updateFeedbackStatus({}, patch)).error);
});

test("master admins may resolve and reopen tickets at any branch", async (t) => {
  const service = mockFeedbackStorage(t);
  const form = feedbackForm();
  await submitFeedback({}, form);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  testAdmin.is_master = true;
  const patch = new FormData();
  patch.set("id", form.get("requestId"));
  patch.set("previousStatus", "new");
  patch.set("status", "resolved");
  assert.ok((await updateFeedbackStatus({}, patch)).success);
  patch.set("previousStatus", "resolved");
  patch.set("status", "new");
  assert.ok((await updateFeedbackStatus({}, patch)).success);
  assert.equal(service.rows.get(form.get("requestId")).status, "new");
});

test("report dates default to the current Monday–Sunday week and reject invalid ranges", () => {
  assert.deepEqual(reportDateRange(undefined, undefined, "2027-01-03"), { start: "2026-12-28", end: "2027-01-03", valid: true });
  assert.deepEqual(reportDateRange("", "", "2026-11-25"), { start: "2026-11-23", end: "2026-11-29", valid: true });
  assert.equal(reportDateRange("2026-02-28", "2026-02-28").valid, true);
  for (const [start, end] of [["2026-02-30", "2026-03-01"], ["2026-03-02", "2026-03-01"], [["2026-03-01"], "2026-03-02"], ["2026-03-01", ["2026-03-02"]]]) {
    assert.equal(reportDateRange(start, end).valid, false);
  }
});

test("reports and feedback date filters retain branch, time zone, pagination and direct ticket lookup", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    requests.push({ url: new URL(input), options });
    return Response.json([]);
  });
  await getAdminReport("quan-7", "2026-11-23", "2026-11-29", 2);
  assert.equal(requests[0].url.pathname, "/rest/v1/rpc/admin_reports");
  assert.deepEqual(JSON.parse(requests[0].options.body), { p_branch_id: "quan-7", p_start_date: "2026-11-23", p_end_date: "2026-11-29", p_page: 2 });
  await getFeedbackTickets("quan-7", "resolved", 2, { start: "2026-11-23", end: "2026-11-29" });
  const query = requests[1].url.searchParams;
  assert.equal(query.get("branch_id"), "eq.quan-7");
  assert.equal(query.get("status"), "eq.resolved");
  assert.equal(query.get("offset"), "25");
  assert.equal(query.get("and"), "(created_at.gte.2026-11-23T00:00:00+07:00,created_at.lte.2026-11-29T23:59:59.999999+07:00)");
  const id = randomUUID();
  await getFeedbackTickets("quan-7", "", 1, { id, end: "2026-11-29" });
  assert.equal(requests[2].url.searchParams.get("id"), `eq.${id}`);
  assert.equal(requests[2].url.searchParams.get("branch_id"), "eq.quan-7");
  assert.equal(requests[2].url.searchParams.get("and"), "(created_at.lte.2026-11-29T23:59:59.999999+07:00)");
});

test("feedback lists keep branch and status filters across pages without truncating tickets", async (t) => {
  const service = mockFeedbackStorage(t);
  for (let index = 0; index < 28; index++) {
    const form = feedbackForm();
    if (index === 27) form.set("branchId", "quan-7");
    await submitFeedback({}, form);
  }
  const first = await getFeedbackTickets("tan-binh", "new", 1);
  const second = await getFeedbackTickets("tan-binh", "new", 2);
  assert.equal(first.tickets.length, 25);
  assert.equal(first.hasNext, true);
  assert.equal(second.tickets.length, 2);
  assert.equal(second.hasNext, false);
  assert.equal(new Set([...first.tickets, ...second.tickets].map(row => row.id)).size, 27);
  assert.ok(first.tickets.every(row => row.branch_id === "tan-binh"));
  assert.equal((await getFeedbackTickets("quan-7", "", 1)).tickets.length, 1);
  assert.equal((await getFeedbackTickets(null, "resolved", 1)).tickets.length, 0);
  assert.equal((await getFeedbackTickets(null, "", 2)).tickets.length, 3);
  assert.equal(service.rows.size, 28);
});

const bannerPng = await sharp({ create: { width: 1, height: 1, channels: 3, background: "red" } }).png().toBuffer();

function promotionForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ id: randomUUID(), revision: "", branchIds: "quan-7", title: "  Ưu đãi mới  ", description: "  Mô tả một dòng.  ", description_en: "", description_zh_tw: "", visibility: "visible" })) form.set(key, value);
  form.set("banner", new File([bannerPng], "banner.png", { type: "image/png" }));
  return form;
}

function mockPromotions(t) {
  const service = { rows: new Map(), uploads: [], failUpload: false, failSave: false };
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.pathname.endsWith("admin_sessions")) return Response.json([activeSession()]);
    assert.equal(new Headers(options.headers).get("apikey"), process.env.SUPABASE_SECRET_KEY);
    if (url.pathname.startsWith("/storage/v1/object/")) {
      assert.equal(options.method, "POST");
      assert.equal(new Headers(options.headers).get("Content-Type"), "image/webp");
      assert.equal(new Headers(options.headers).get("Cache-Control"), "max-age=2592000");
      assert.equal(new Headers(options.headers).get("x-upsert"), "false");
      assert.equal((await sharp(options.body).metadata()).format, "webp");
      assert.match(url.pathname, /promotion-banners\/[\da-f-]{36}\/[\da-f-]{36}\.webp$/);
      if (service.failUpload) return new Response(null, { status: 503 });
      service.uploads.push(url.pathname);
      return Response.json({ Key: url.pathname });
    }
    assert.equal(url.pathname, "/rest/v1/promotions");
    if (options.method === "POST") {
      if (service.failSave) return new Response(null, { status: 503 });
      const row = { ...JSON.parse(options.body), created_at: new Date().toISOString() };
      if (service.rows.has(row.id)) return Response.json({ code: "23505" }, { status: 409 });
      service.rows.set(row.id, row);
      return Response.json([{ id: row.id }]);
    }
    let rows = [...service.rows.values()].filter(row => ["id", "is_visible", "revision"].every(key => !url.searchParams.has(key) || url.searchParams.get(key) === `eq.${row[key]}`));
    if (url.searchParams.has("branch_ids")) {
      const filter = url.searchParams.get("branch_ids");
      const ids = filter.slice(4, -1).split(",");
      rows = rows.filter(row => filter.startsWith("eq.") ? JSON.stringify(row.branch_ids) === JSON.stringify(ids) : ids.every(id => row.branch_ids.includes(id)));
    }
    if (options.method === "PATCH") {
      if (service.failSave) return new Response(null, { status: 503 });
      const patch = JSON.parse(options.body);
      assert.equal(patch.id, undefined, "Updates must respect immutable database identifiers");
      rows.forEach(row => Object.assign(row, patch));
      return Response.json(rows.map(row => ({ id: row.id })));
    }
    if (url.searchParams.get("select") === "banner_path") return Response.json(rows.map(row => ({ banner_path: row.banner_path })));
    rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return Response.json(rows.slice(offset, offset + Number(url.searchParams.get("limit"))));
  });
  return service;
}

test("banner uploads resize and orient real images, strip metadata and preserve small dimensions", async (t) => {
  const uploaded = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    uploaded.push({ url: new URL(url), options });
    return Response.json({});
  });
  for (const [format, width, height, orientation, expectedWidth, expectedHeight] of [
    ["png", 2400, 1200, 1, 1600, 800],
    ["jpeg", 2400, 1200, 6, 800, 1600],
    ["webp", 320, 180, 1, 320, 180],
  ]) {
    const bytes = await sharp({ create: { width, height, channels: 3, background: "red" } })
      .withMetadata({ orientation }).toFormat(format).toBuffer();
    const path = await uploadPromotionBanner(randomUUID(), new File([bytes], `banner.${format}`, { type: `image/${format}` }));
    assert.match(path, /\.webp$/);
    const { url, options } = uploaded.at(-1);
    assert.equal(url.pathname, `/storage/v1/object/promotion-banners/${path}`);
    assert.equal(options.headers["Cache-Control"], "max-age=2592000");
    const image = await sharp(options.body).metadata();
    assert.equal(image.format, "webp");
    assert.equal(image.width, expectedWidth);
    assert.equal(image.height, expectedHeight);
    assert.equal(image.orientation, undefined);
    assert.equal(image.exif, undefined);
    if (format === "png") assert.ok(options.body.length < bytes.length, "Large PNG banners must use less storage after processing");
  }
});

test("corrupt, truncated and excessive pixel images never reach Storage", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected upload"); });
  const tooManyPixels = await sharp({ create: { width: 5001, height: 5000, channels: 3, background: "white" } }).png().toBuffer();
  for (const [bytes, type] of [
    [bannerPng.subarray(0, 20), "image/png"],
    [Buffer.from([0xff, 0xd8, 0xff]), "image/jpeg"],
    [Buffer.from("RIFFxxxxWEBPbroken"), "image/webp"],
    [tooManyPixels, "image/png"],
  ]) assert.equal(await uploadPromotionBanner(randomUUID(), new File([bytes], "banner", { type })), null);
  assert.equal(network.mock.calls.length, 0);
});

test("the banner source serves legacy and new images with long caching and no credentials", async (t) => {
  const id = randomUUID();
  const fileId = randomUUID();
  const network = t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, process.env.SUPABASE_URL);
    assert.ok(url.pathname.startsWith(`/storage/v1/object/public/promotion-banners/${id}/${fileId}.`));
    assert.equal(options.headers, undefined, "Public image fetches must not forward credentials");
    assert.equal(options.redirect, "error");
    return new Response(bannerPng, { headers: { "Content-Type": "image/png" } });
  });
  for (const extension of ["jpg", "png", "webp"]) {
    const response = await getPromotionBanner(new Request("http://localhost"), { params: Promise.resolve({ promotionId: id, filename: `${fileId}.${extension}` }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=2592000, immutable");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bannerPng);
  }
  for (const filename of ["image.svg", `../${fileId}.webp`, `${fileId}.webp?url=https://other.example`]) {
    const response = await getPromotionBanner(new Request("http://localhost"), { params: Promise.resolve({ promotionId: id, filename }) });
    assert.equal(response.status, 404);
  }
  assert.equal(network.mock.calls.length, 3);
});

test("missing or failed banner fetches are not cached and do not expose upstream errors", async (t) => {
  let result;
  t.mock.method(globalThis, "fetch", async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  for (const [upstream, status] of [
    [new Response("private upstream details", { status: 404 }), 404],
    [new Response("private upstream details", { status: 503 }), 502],
    [new Response("<html/>", { headers: { "Content-Type": "text/html" } }), 502],
    [new Error("private upstream details"), 502],
  ]) {
    result = upstream;
    const response = await getPromotionBanner(new Request("http://localhost"), { params: Promise.resolve({ promotionId: randomUUID(), filename: `${randomUUID()}.webp` }) });
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(await response.text(), "");
  }
});

test("offer creation requires a current admin session, valid text and an actual supported image", async (t) => {
  const service = mockPromotions(t);
  assert.ok((await savePromotion({}, promotionForm())).error);
  assert.equal(service.uploads.length, 0);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  for (const [key, value] of [["title", " "], ["title", "x".repeat(121)], ["title", "two\nlines"], ["description", " "], ["description", "word ".repeat(5001)], ["description_en", "word ".repeat(5001)], ["description_zh_tw", "字 ".repeat(5001)], ["branchIds", "invalid"], ["visibility", "anything"], ["id", "invalid"]]) {
    const form = promotionForm();
    form.set(key, value);
    assert.ok((await savePromotion({}, form)).error, key);
  }
  for (const file of [new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }), new File(["<html/>"], "fake.png", { type: "image/png" }), new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.png", { type: "image/png" })]) {
    const form = promotionForm();
    form.set("banner", file);
    assert.ok((await savePromotion({}, form)).error);
  }
  const form = promotionForm();
  form.delete("banner");
  assert.ok((await savePromotion({}, form)).error);
  const noBranches = promotionForm();
  noBranches.delete("branchIds");
  assert.ok((await savePromotion({}, noBranches)).error);
  assert.equal(service.uploads.length, 0);
  assert.equal(service.rows.size, 0);
});

test("branch offer edits preserve banners, replace images and reject stale updates", async (t) => {
  const service = mockPromotions(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const form = promotionForm();
  form.set("branchIds", "tan-binh");
  form.set("isMaster", "true");
  assert.ok((await savePromotion({}, form)).error, "A forged master flag must not grant another branch");
  form.set("branchIds", "quan-7");
  assert.ok((await savePromotion({}, form)).success);
  const saved = service.rows.get(form.get("id"));
  assert.deepEqual(saved.branch_ids, ["quan-7"], "Branch scope comes from the database session");
  assert.equal(saved.title, "Ưu đãi mới");
  assert.equal(saved.description, "Mô tả một dòng.");
  const originalBanner = saved.banner_path;
  form.delete("banner");
  form.set("revision", saved.revision);
  form.set("title", "Updated title");
  assert.ok((await savePromotion({}, form)).success);
  assert.equal(saved.banner_path, originalBanner);
  assert.equal(service.uploads.length, 1);
  assert.ok((await savePromotion({}, form)).error, "Stale edits must not overwrite newer content");
  form.set("revision", saved.revision);
  form.set("banner", new File([bannerPng], "replacement.png", { type: "image/png" }));
  assert.ok((await savePromotion({}, form)).success);
  assert.notEqual(saved.banner_path, originalBanner);
  const toggle = new FormData();
  toggle.set("id", saved.id);
  toggle.set("revision", saved.revision);
  toggle.set("visible", "false");
  assert.ok((await togglePromotion({}, toggle)).success);
  assert.equal((await getPromotions()).promotions.length, 0, "Hidden offers must not enter public data");
  assert.equal((await getPromotions("quan-7", true)).promotions.length, 1);
  assert.ok((await togglePromotion({}, toggle)).error, "Stale toggles must fail");
  toggle.set("revision", saved.revision);
  toggle.set("visible", "true");
  assert.ok((await togglePromotion({}, toggle)).success);
  const [visible] = (await getPromotions()).promotions;
  assert.match(visible.banner_url, /^https:\/\/test-project.supabase.co\/storage\/v1\/object\/public\/promotion-banners\//);
  assert.equal(visible.id, saved.id);
});

test("master admins may select several branches and branch admins cannot change shared offers", async (t) => {
  const service = mockPromotions(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  testAdmin.is_master = true;
  for (const branchIds of [["quan-7", "tan-binh"], ["quan-7", "binh-tan", "tan-binh"], ["tan-binh"]]) {
    const form = promotionForm();
    form.delete("branchIds");
    branchIds.forEach(id => form.append("branchIds", id));
    assert.ok((await savePromotion({}, form)).success);
    const row = service.rows.get(form.get("id"));
    assert.deepEqual(row.branch_ids, branchIds);
    assert.equal(row.branch_id, branchIds.length === 1 ? branchIds[0] : null);
    form.set("revision", row.revision);
    testAdmin.is_master = false;
    form.set("branchIds", "quan-7");
    const uploads = service.uploads.length;
    assert.ok((await savePromotion({}, form)).error);
    assert.equal(service.uploads.length, uploads, "Unauthorized edits must not upload files");
    const toggle = new FormData();
    toggle.set("id", row.id);
    toggle.set("revision", row.revision);
    toggle.set("visible", "false");
    assert.ok((await togglePromotion({}, toggle)).error);
    assert.equal(row.is_visible, true);
    testAdmin.is_master = true;
    assert.ok((await togglePromotion({}, toggle)).success);
  }
  assert.equal((await getPromotions("quan-7", true, 1, 12, true)).promotions.length, 0, "A branch admin must not list shared offers as editable");
  assert.equal((await getPromotions("quan-7", true)).promotions.length, 2, "Master branch filters include shared offers");
});

test("offer upload and database failures preserve saved content and return a safe error", async (t) => {
  const service = mockPromotions(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const form = promotionForm();
  service.failUpload = true;
  assert.ok((await savePromotion({}, form)).error);
  assert.equal(service.rows.size, 0);
  service.failUpload = false;
  assert.ok((await savePromotion({}, form)).success);
  const saved = service.rows.get(form.get("id"));
  const snapshot = structuredClone(saved);
  form.set("revision", saved.revision);
  form.set("title", "Should not be saved");
  service.failSave = true;
  const result = await savePromotion({}, form);
  assert.ok(result.error);
  assert.doesNotMatch(result.error, /sb_secret|Supabase|HTTP/);
  assert.deepEqual(saved, snapshot);
});

test("offer pagination excludes hidden content while retaining every visible offer", async (t) => {
  const service = mockPromotions(t);
  for (let index = 0; index < 16; index++) {
    const id = randomUUID();
    service.rows.set(id, { id, branch_ids: index % 2 ? ["tan-binh"] : ["quan-7", "binh-tan", "tan-binh"], title: `Offer ${index}`, description: "Description", description_en: "", description_zh_tw: "", banner_path: `${id}/${randomUUID()}.png`, is_visible: index < 14, revision: randomUUID(), created_at: new Date().toISOString() });
  }
  const first = await getPromotions();
  const second = await getPromotions(null, false, 2);
  assert.equal(first.promotions.length, 12);
  assert.equal(first.hasNext, true);
  assert.equal(second.promotions.length, 2);
  assert.equal(second.hasNext, false);
  assert.equal(new Set([...first.promotions, ...second.promotions].map(row => row.id)).size, 14);
  assert.ok([...first.promotions, ...second.promotions].every(row => row.is_visible));
});

test("offer descriptions retain paragraphs, emoji and 5,000 words in each language", async (t) => {
  const service = mockPromotions(t);
  globalThis.restaurantTestCookies.set("lsm_admin", testToken);
  const form = promotionForm();
  const description = "🎉 ƯU ĐÃI NHÓM\n\n✔ Từ 8–15 khách: giảm 10%\n✔ Từ 16 khách: giảm 15%\n\nNhớ đặt bàn trước nhé!";
  form.set("description", description);
  form.set("description_en", "🎉 GROUP OFFERS\n\n✔ Book your table in advance!");
  form.set("description_zh_tw", "🎉 團體優惠\n\n✔ 請提前訂位！");
  assert.ok((await savePromotion({}, form)).success);
  const row = service.rows.get(form.get("id"));
  for (const key of ["description", "description_en", "description_zh_tw"]) assert.equal(row[key], form.get(key));
  assert.equal(countPromotionWords("\n\t \u00a0\u3000"), 0);
  assert.equal(countPromotionWords("một\n\n hai\tba\u00a0bốn\u3000năm"), 5);
  for (const key of ["description", "description_en", "description_zh_tw"]) {
    form.set("revision", row.revision);
    form.delete("banner");
    form.set(key, Array(5000).fill("từ").join("\u00a0"));
    assert.ok((await savePromotion({}, form)).success, `${key}: exactly 5,000 words are allowed`);
    assert.equal(countPromotionWords(row[key]), 5000);
  }
});

test("offer localization prefers the selected language, then English, then Vietnamese", () => {
  const promotion = { description: "Nội dung tiếng Việt", description_en: "English description", description_zh_tw: "繁體中文內容" };
  assert.deepEqual(getPromotionDescription(promotion, "vi"), { text: promotion.description, language: "vi" });
  assert.deepEqual(getPromotionDescription(promotion, "en"), { text: promotion.description_en, language: "en" });
  assert.deepEqual(getPromotionDescription(promotion, "zh-TW"), { text: promotion.description_zh_tw, language: "zh-TW" });
  promotion.description_zh_tw = "\n ";
  assert.deepEqual(getPromotionDescription(promotion, "zh-TW"), { text: promotion.description_en, language: "en" });
  promotion.description_en = "";
  for (const locale of ["vi", "en", "zh-TW"]) assert.deepEqual(getPromotionDescription(promotion, locale), { text: promotion.description, language: "vi" });
});
