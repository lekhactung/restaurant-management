import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";

// Load the actual server modules with Node's TypeScript support and isolated Next.js APIs.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const stubs = {
      "server-only": "export {};",
      "next/headers": "export const cookies = async () => globalThis.restaurantTestCookies;",
      "next/cache": "export const revalidatePath = () => {};",
      "next/navigation": "export const redirect = (url) => { throw new Error('redirect:' + url); };",
    };
    if (specifier in stubs) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

const { databaseRequest, getBookingDashboard, getBookingDayCounts, getBookingHours } = await import("../lib/db.ts");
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
const activeSession = () => ({ auth_version: testAdmin.auth_version, admin: { branch_id: testAdmin.branch_id, is_active: true, is_master: testAdmin.is_master, auth_version: testAdmin.auth_version } });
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

test("Tân Bình uses all 16 PDF pages and keeps the other branches' menu assets", () => {
  const branch = branches.find(row => row.id === "tan-binh");
  assert.equal(branch.name, "Tân Bình");
  assert.ok(branch.isPlaceholder);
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

test("dashboard queries scope both counts and filtered records to the signed-in branch", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/rpc/booking_dashboard");
    assert.deepEqual(JSON.parse(options.body), { p_branch_id: "binh-tan", p_status: "pending", p_date: null });
    return Response.json({ counts: { pending: 0, confirmed: 0, declined: 0 }, bookings: [] });
  });
  assert.equal((await getBookingDashboard("binh-tan", "pending")).bookings.length, 0);
});

test("dashboard sends the selected booking date together with branch and status filters", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/rpc/booking_dashboard");
    assert.deepEqual(JSON.parse(options.body), { p_branch_id: "quan-7", p_status: "confirmed", p_date: "2026-11-23" });
    return Response.json({ counts: { pending: 0, confirmed: 0, declined: 0 }, bookings: [] });
  });
  await getBookingDashboard("quan-7", "confirmed", "2026-11-23");
});

test("the master dashboard can request totals and records across both branches", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.deepEqual(JSON.parse(options.body), { p_branch_id: null, p_status: null, p_date: null });
    return Response.json({ counts: { pending: 2, confirmed: 0, declined: 0 }, bookings: [] });
  });
  assert.equal((await getBookingDashboard(null, "")).counts.pending, 2);
});

test("calendar counts stay within the selected branch and date, including empty and busy days", async (t) => {
  const counts = { "2026-11-23": 0, "2026-11-24": 3, "2026-11-25": 1501 };
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/bookings");
    assert.equal(url.searchParams.get("branch_id"), "eq.quan-7");
    assert.equal(url.searchParams.get("select"), "id");
    assert.equal(url.searchParams.has("status"), false);
    assert.equal(options.method, "HEAD");
    assert.equal(options.headers.get("Prefer"), "count=exact");
    const date = url.searchParams.get("date").slice(3);
    assert.ok(Object.hasOwn(counts, date));
    return new Response(null, { headers: { "Content-Range": `*/${counts[date]}` } });
  });
  assert.deepEqual(await getBookingDayCounts("quan-7", Object.keys(counts)), counts);
  assert.equal(fetch.mock.callCount(), 3);
});

test("master calendar counts may include both branches without returning booking details", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.searchParams.has("branch_id"), false);
    assert.equal(url.searchParams.get("date"), "eq.2026-11-23");
    assert.equal(options.method, "HEAD");
    return new Response(null, { headers: { "Content-Range": "0-999/1234" } });
  });
  assert.deepEqual(await getBookingDayCounts(null, ["2026-11-23"]), { "2026-11-23": 1234 });
});

test("missing calendar totals and failed requests must not appear as zero bookings", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { headers: { "Content-Range": "*/*" } }));
  await assert.rejects(getBookingDayCounts("quan-7", ["2026-11-23"]), /missing an exact total/);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(getBookingDayCounts("quan-7", ["2026-11-23"]), /HTTP 503/);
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
