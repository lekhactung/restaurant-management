import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";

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

const { databaseRequest, getBookingDashboard } = await import("../lib/db.ts");
const { submitBooking } = await import("../app/(public)/booking/actions.ts");
const { reviewBooking } = await import("../app/admin/actions.ts");
const { getAdminBranch, startAdminSession } = await import("../lib/admin-session.ts");
const { branches } = await import("../data/company.ts");
const envNames = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "ADMIN_QUAN7_PASSWORD", "ADMIN_BINHTAN_PASSWORD"];
const savedEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));

beforeEach(() => {
  process.env.SUPABASE_URL = "https://test-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_only_not_a_real_key";
  process.env.ADMIN_QUAN7_PASSWORD = "test-quan7-password-at-least-24-characters";
  process.env.ADMIN_BINHTAN_PASSWORD = "test-binhtan-password-at-least-24-characters";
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

test("booking retries preserve the original branch and never overwrite a request", async (t) => {
  let stored;
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      writes++;
      assert.equal(url.searchParams.get("on_conflict"), "id");
      assert.match(options.headers.get("Prefer"), /resolution=ignore-duplicates/);
      stored ??= JSON.parse(options.body);
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get("id"), "eq.00000000-0000-4000-8000-000000000001");
    return Response.json(stored ? [{ branch_id: stored.branch_id }] : []);
  });
  const first = await submitBooking({}, bookingForm());
  const retry = await submitBooking({}, bookingForm("binh-tan"));
  assert.equal(first.confirmation.branch.id, "quan-7");
  assert.equal(retry.confirmation.branch.id, "quan-7");
  assert.equal(writes, 1);
});

test("invalid booking input is rejected without contacting Supabase", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected database access"));
  const form = bookingForm();
  form.set("guests", "21");
  assert.ok((await submitBooking({}, form)).error);
});

test("dashboard queries scope both counts and filtered records to the signed-in branch", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/rest/v1/rpc/booking_dashboard");
    assert.deepEqual(JSON.parse(options.body), { p_branch_id: "binh-tan", p_status: "pending" });
    return Response.json({ counts: { pending: 0, confirmed: 0, declined: 0 }, bookings: [] });
  });
  assert.equal((await getBookingDashboard("binh-tan", "pending")).bookings.length, 0);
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
  await startAdminSession({ branch: branches[0], password: process.env.ADMIN_QUAN7_PASSWORD });
  const cookie = globalThis.restaurantTestCookies.get("lsm_admin");
  assert.match(inserted.token_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(inserted.token_hash, cookie.value);
  assert.ok(inserted.expires_at >= before + 8 * 60 * 60 * 1000);
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.sameSite, "strict");
  assert.equal(cookie.options.path, "/admin");
});

test("expired sessions cannot authorize an admin branch", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", "quan-7.test-token");
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(url.searchParams.get("expires_at"), /^gt\.\d+$/);
    assert.match(url.searchParams.get("token_hash"), /^eq\.[a-f0-9]{64}$/);
    return Response.json([]);
  });
  assert.equal(await getAdminBranch(), null);
});

test("reviewing a booking ignores a forged branch and only updates pending records", async (t) => {
  globalThis.restaurantTestCookies.set("lsm_admin", "quan-7.test-token");
  let patched = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname.endsWith("admin_sessions")) return Response.json([{ token_hash: "active" }]);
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
