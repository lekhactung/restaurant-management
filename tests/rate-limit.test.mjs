import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import sharp from "sharp";

registerHooks({ resolve(specifier, context, nextResolve) {
  const stubs = {
    "server-only": "export {};",
    "next/headers": "export const headers = async () => globalThis.rateTestHeaders; export const cookies = async () => globalThis.rateTestCookies;",
    "next/cache": "export const revalidatePath = () => {};",
    "next/navigation": "export const redirect = url => { throw new Error('redirect:' + url); };",
    "@google/genai": "export class GoogleGenAI { constructor() { throw new Error('Unexpected AI call'); } }",
  };
  if (specifier in stubs) return { url: `data:text/javascript,${encodeURIComponent(stubs[specifier])}`, shortCircuit: true };
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if (["/data/rag-knowledge", "/data/rag-questions", "/data/chat-faq", "/rag-menu", "/rag-menu-tan-binh", "/i18n", "/vietnamese-search", "/data/vietnamese-stopwords", "/system-instruction", "/rag-language"].some(path => specifier.endsWith(path))) return nextResolve(`${specifier}.ts`, context);
  return nextResolve(specifier, context);
} });

const { checkRateLimit } = await import("../lib/rate-limit.ts");
const { checkRateLimit: anotherInstance } = await import("../lib/rate-limit.ts?another-instance");
const { getAdminPageAccess } = await import("../lib/admin-action-access.ts");
const { submitBooking } = await import("../app/(public)/booking/actions.ts");
const { submitFeedback } = await import("../app/(public)/feedback/actions.ts");
const { askCustomerChat } = await import("../app/(public)/chat-actions.ts");
const { signIn, createAdminBooking, retryBookingEmail, saveBookingHours, reviewBooking } = await import("../app/admin/actions.ts");
const { updateFeedbackStatus } = await import("../app/admin/feedback/actions.ts");
const { savePromotion, togglePromotion } = await import("../app/admin/promotions/actions.ts");
const envNames = ["RATE_LIMIT_SECRET", "RATE_LIMIT_TRUST_PROXY", "VERCEL", "NODE_ENV", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "GEMINI_API_KEY", "RESEND_API_KEY", "BOOKING_EMAIL_FROM", "BOOKING_EMAIL_QUAN_7"];
const originalEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
const adminId = randomUUID();
const authVersion = randomUUID();

beforeEach(() => {
  process.env.RATE_LIMIT_SECRET = randomBytes(32).toString("hex");
  process.env.VERCEL = "1";
  process.env.NODE_ENV = "production";
  process.env.SUPABASE_URL = "https://rate-test.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_only";
  process.env.GEMINI_API_KEY = "test-not-a-real-key";
  process.env.RESEND_API_KEY = "test-not-a-real-mail-key";
  process.env.BOOKING_EMAIL_FROM = "booking@example.com";
  process.env.BOOKING_EMAIL_QUAN_7 = "branch@example.com";
  delete process.env.RATE_LIMIT_TRUST_PROXY;
  globalThis.rateTestHeaders = new Headers({ "x-vercel-forwarded-for": "192.0.2.7" });
  const cookies = new Map();
  globalThis.rateTestCookies = { get: key => cookies.get(key), set: (key, value) => cookies.set(key, { value }) };
});
afterEach(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  delete globalThis.rateTestHeaders;
  delete globalThis.rateTestCookies;
});

const hash = (scope, identity) => createHmac("sha256", process.env.RATE_LIMIT_SECRET).update(JSON.stringify([scope, identity])).digest("hex");
const allow = { allowed: true, retry_after: 0 };
const deny = { allowed: false, retry_after: 57 };
function mockAdmission(t, result = deny) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    assert.equal(url.href, "https://rate-test.supabase.co/rest/v1/rpc/consume_rate_limits");
    assert.equal(options.method, "POST");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.get("apikey"), process.env.SUPABASE_SECRET_KEY);
    requests.push(JSON.parse(options.body).p_checks);
    return Response.json(result);
  });
  return requests;
}
function bookingForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ requestId: randomUUID(), branchId: "quan-7", name: "Customer", phone: "0909000000", guests: "2", notes: "", date: "2099-01-01", time: "18:00" })) form.set(key, value);
  return form;
}
function feedbackForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ requestId: randomUUID(), branchId: "quan-7", diningAt: "2026-01-01T12:00", content: "Feedback" })) form.set(key, value);
  return form;
}
function authenticated() {
  globalThis.rateTestCookies.set("lsm_admin", randomBytes(32).toString("base64url"));
}
function mockAdmin(t, {
  decision = allow,
  session = [{ auth_version: authVersion, admin: { id: adminId, auth_version: authVersion, branch_id: "quan-7", is_active: true, is_master: false } }],
  onBusiness,
} = {}) {
  const scopes = [];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    requests.push(url.pathname);
    if (url.pathname === "/rest/v1/rpc/consume_rate_limits") {
      const checks = JSON.parse(options.body).p_checks;
      scopes.push(checks);
      assert.deepEqual(checks.map(check => check.scope), ["request_ip"], "Admin must only consume the pre-authentication IP budget");
      return Response.json(decision);
    }
    if (url.pathname === "/rest/v1/admin_sessions") {
      assert.equal(options.method, undefined);
      return Response.json(session);
    }
    assert.ok(onBusiness, "Unauthenticated or blocked admin action must not reach business services");
    return onBusiness(url, options);
  });
  return { scopes, requests };
}

test("admission uses one shared RPC with scoped HMAC identities and short/day budgets", async t => {
  const requests = mockAdmission(t, allow);
  assert.equal(await checkRateLimit("booking"), null);
  assert.equal(await anotherInstance("booking"), null);
  assert.deepEqual(requests[0], requests[1], "Independent server instances must use identical keys");
  assert.deepEqual(requests[0].map(({ scope, max_requests, window_seconds }) => [scope, max_requests, window_seconds]), [
    ["request_ip", 120, 60], ["booking_ip", 3, 300], ["booking_daily", 20, 86400],
  ]);
  assert.equal(requests[0][1].subject_hash, hash("booking_ip", "192.0.2.7"));
  assert.ok(!JSON.stringify(requests).includes("192.0.2.7"));
  assert.ok(!JSON.stringify(requests).includes(process.env.RATE_LIMIT_SECRET));
});

test("Vercel IP wins over spoofed forwarding headers and IPv6 spellings normalize", async t => {
  const requests = mockAdmission(t, allow);
  globalThis.rateTestHeaders = new Headers({ "x-vercel-forwarded-for": "2001:db8:0:0:0:0:0:1", "x-forwarded-for": "198.51.100.4", "x-real-ip": "203.0.113.5" });
  await checkRateLimit("feedback");
  globalThis.rateTestHeaders.set("x-vercel-forwarded-for", "2001:db8::1");
  await checkRateLimit("feedback");
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[0][1].subject_hash, hash("feedback_ip", "2001:db8::1"));
});

test("missing secrets, untrusted production headers and malformed replies fail closed", async t => {
  const log = t.mock.method(console, "error", () => {});
  const requests = mockAdmission(t, allow);
  delete process.env.RATE_LIMIT_SECRET;
  assert.match(await checkRateLimit("booking"), /Tạm thời/);
  assert.equal(requests.length, 0);
  process.env.RATE_LIMIT_SECRET = randomBytes(32).toString("hex");
  delete process.env.VERCEL;
  assert.match(await checkRateLimit("booking"), /Tạm thời/);
  assert.equal(requests.length, 0);
  process.env.RATE_LIMIT_TRUST_PROXY = "1";
  globalThis.rateTestHeaders = new Headers({ "x-forwarded-for": "192.0.2.8" });
  assert.equal(await checkRateLimit("booking"), null);
  process.env.VERCEL = "1";
  globalThis.rateTestHeaders = new Headers();
  assert.match(await checkRateLimit("booking"), /Tạm thời/);
  globalThis.rateTestHeaders = new Headers({ "x-forwarded-for": "not-an-ip" });
  assert.match(await checkRateLimit("booking"), /Tạm thời/);
  assert.ok(log.mock.calls.every(call => call.arguments.join(" ") === "Rate limit check unavailable"));
});

test("only well-formed database decisions admit requests, and errors stay private", async t => {
  t.mock.method(console, "error", () => {});
  let reply = allow;
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  for (reply of [{}, null, { allowed: true, retry_after: 5 }, { allowed: false, retry_after: 0 }, { allowed: false, retry_after: 999999 }, { allowed: "true", retry_after: 0 }]) {
    assert.match(await checkRateLimit("booking"), /Tạm thời/);
  }
  fetch.mock.mockImplementation(async () => new Response("SECRET_CUSTOMER_ROW", { status: 503 }));
  const error = await checkRateLimit("booking");
  assert.match(error, /Tạm thời/);
  assert.doesNotMatch(error, /SECRET|supabase|503/i);
});

test("denial is localized, and login cannot omit the username budget", async t => {
  const requests = mockAdmission(t);
  assert.equal(await checkRateLimit("chat", { locale: "en" }), "Too many requests. Please try again in 57 seconds.");
  assert.ok(requests[0].some(check => check.scope === "chat_global" && check.max_requests === 30));
  assert.ok(requests[0].some(check => check.scope === "chat_global_daily" && check.max_requests === 1000));
  t.mock.method(console, "error", () => {});
  assert.match(await checkRateLimit("login"), /Tạm thời/);
  assert.equal(requests.length, 1);
});

test("public bookings, feedback and login stop before business storage, mail or password verification", async t => {
  const requests = mockAdmission(t);
  assert.match((await submitBooking({}, bookingForm())).error, /57 giây/);
  assert.match((await submitFeedback({}, feedbackForm())).error, /57 giây/);
  const login = new FormData();
  login.set("username", "  Admin.Test  "); login.set("password", "x".repeat(24));
  assert.match(await signIn("", login), /57 giây/);
  const loginChecks = requests[2];
  assert.equal(loginChecks.find(check => check.scope === "login_username").subject_hash, hash("login_username", "admin.test"));
  assert.equal(requests.length, 3);
});

test("chat denial stops AI requests and a limiter outage never bypasses the gate", async t => {
  const requests = mockAdmission(t);
  assert.match((await askCustomerChat("hotline Tân Bình")).error, /57 giây/);
  assert.equal(requests.length, 1);
  t.mock.method(console, "error", () => {});
  delete process.env.RATE_LIMIT_SECRET;
  assert.match((await askCustomerChat("hotline Tân Bình")).error, /Tạm thời/);
  assert.equal(requests.length, 1);
});

test("admin entry denial stops before session lookups and unauthenticated callers spend no DB work", async t => {
  const requests = mockAdmission(t);
  assert.match((await createAdminBooking({}, bookingForm())).error, /Phiên đăng nhập/);
  assert.equal(requests.length, 0);
  authenticated();
  assert.match((await createAdminBooking({}, bookingForm())).error, /57 giây/);
  assert.equal(requests.length, 1);
});

test("every admin mutation still enforces the IP budget before looking up its session", async t => {
  authenticated();
  const { scopes, requests } = mockAdmin(t, { decision: deny });
  const form = bookingForm();
  form.set("accountId", "attacker-controlled");
  for (const action of [createAdminBooking, saveBookingHours, updateFeedbackStatus, savePromotion, togglePromotion]) {
    assert.match((await action({}, form)).error, /57 giây/);
  }
  assert.match(await retryBookingEmail("", form), /57 giây/);
  await assert.rejects(reviewBooking(form), /redirect:\/admin\?notice=limited/);
  assert.equal(scopes.length, 7);
  assert.ok(requests.every(path => path === "/rest/v1/rpc/consume_rate_limits"));
});

test("authenticated admin mutations can exceed the former account quota without another rate check", async t => {
  authenticated();
  let writes = 0;
  const { scopes } = mockAdmin(t, { onBusiness: (url, options) => {
    assert.equal(url.pathname, "/rest/v1/bookings");
    assert.equal(options.method, "PATCH");
    assert.equal(url.searchParams.get("branch_id"), "eq.quan-7");
    writes++;
    return new Response(null, { status: 204 });
  } });
  const form = new FormData();
  form.set("id", randomUUID()); form.set("status", "confirmed");
  for (let attempt = 0; attempt < 70; attempt++) await reviewBooking(form);
  assert.equal(writes, 70);
  assert.equal(scopes.length, 70);
  assert.ok(scopes.every(checks => checks.length === 1 && checks[0].max_requests === 120));
});

test("expired, revoked and disabled sessions cannot bypass authentication after the IP check", async t => {
  authenticated();
  for (const session of [
    [],
    [{ auth_version: authVersion, admin: { id: adminId, auth_version: authVersion, branch_id: "quan-7", is_active: false } }],
    [{ auth_version: randomUUID(), admin: { id: adminId, auth_version: authVersion, branch_id: "quan-7", is_active: true } }],
  ]) {
    const { scopes, requests } = mockAdmin(t, { session });
    assert.match((await createAdminBooking({}, bookingForm())).error, /Phiên đăng nhập/);
    assert.equal(scopes.length, 1);
    assert.deepEqual(requests, ["/rest/v1/rpc/consume_rate_limits", "/rest/v1/admin_sessions"]);
  }
});

test("authenticated uploads and email retries have no post-authentication quotas", async t => {
  authenticated();
  const writes = [];
  const service = mockAdmin(t, { onBusiness: (url, options) => {
    writes.push({ url, options });
    if (url.pathname.startsWith("/storage/v1/object/promotion-banners/")) {
      assert.equal(options.method, "POST");
      assert.equal(new Headers(options.headers).get("Content-Type"), "image/webp");
      return new Response(null, { status: 200 });
    }
    assert.equal(url.pathname, "/rest/v1/promotions");
    assert.equal(options.method, "POST");
    return Response.json([{ id: JSON.parse(options.body).id }]);
  } });
  const form = new FormData();
  form.set("id", randomUUID()); form.set("title", "Offer"); form.set("description", "Description");
  form.set("visibility", "hidden"); form.append("branchIds", "quan-7");
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
  form.set("banner", new File([png], "banner.png", { type: "image/png" }));
  assert.match((await savePromotion({}, form)).success, /Đã lưu/);
  assert.equal(service.scopes.length, 1);
  assert.equal(writes.length, 2);

  let sent = 0;
  const mailService = mockAdmin(t, { onBusiness: (url, options) => {
    if (url.origin === "https://api.resend.com") {
      sent++;
      return Response.json({ id: "test-email-id" });
    }
    assert.equal(url.pathname, "/rest/v1/bookings");
    if (options.method === "PATCH") return new Response(null, { status: 204 });
    return Response.json([{ id: randomUUID(), branch_id: "quan-7", source: "phone", email_status: "failed", name: "Customer", phone: "0909000000", date: "2099-01-01", time: "18:00", guests: 2, notes: "" }]);
  } });
  const retry = new FormData(); retry.set("id", randomUUID());
  assert.equal(await retryBookingEmail("", retry), "");
  assert.equal(sent, 1);
  assert.equal(mailService.scopes.length, 1);
});

test("admin reads retain pre-authentication IP protection and keep sessions intact when blocked", async t => {
  authenticated();
  const token = globalThis.rateTestCookies.get("lsm_admin").value;
  const { scopes, requests } = mockAdmin(t, { decision: deny });
  const result = await getAdminPageAccess("vi");
  assert.equal(result.access, null);
  assert.equal(result.limited, true);
  assert.match(result.error, /57 giây/);
  assert.equal(scopes.at(-1)[0].subject_hash, hash("request_ip", "192.0.2.7"));
  assert.deepEqual(requests, ["/rest/v1/rpc/consume_rate_limits"]);
  assert.equal(globalThis.rateTestCookies.get("lsm_admin").value, token);
});

test("authenticated admin reads have no account-specific limit after session verification", async t => {
  authenticated();
  const { scopes, requests } = mockAdmin(t);
  const result = await getAdminPageAccess("vi");
  assert.equal(result.access.id, adminId);
  assert.equal(result.error, "");
  assert.equal(result.limited, false);
  assert.equal(scopes.length, 1);
  assert.deepEqual(requests, ["/rest/v1/rpc/consume_rate_limits", "/rest/v1/admin_sessions"]);
});
