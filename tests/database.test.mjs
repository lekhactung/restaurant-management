import assert from "node:assert/strict";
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

const { databaseRequest, getBookingDashboard } = await import("../lib/db.ts");
const { submitBooking } = await import("../app/(public)/booking/actions.ts");
const { reviewBooking } = await import("../app/admin/actions.ts");
const { authenticateAdmin, getAdminBranch, startAdminSession, endAdminSession } = await import("../lib/admin-session.ts");
const { hashAdminPassword, verifyAdminPassword } = await import("../lib/admin-password.ts");
const { branches } = await import("../data/company.ts");
const envNames = ["SUPABASE_URL", "SUPABASE_SECRET_KEY"];
const savedEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
const testPassword = randomBytes(24).toString("base64url");
const testToken = randomBytes(32).toString("base64url");
const testAdmin = { id: randomUUID(), username: `test_${randomBytes(8).toString("hex")}`, branch_id: branches[0].id, auth_version: randomUUID(), is_active: true, password_hash: "" };
const activeSession = () => ({ auth_version: testAdmin.auth_version, admin: { branch_id: testAdmin.branch_id, is_active: true, auth_version: testAdmin.auth_version } });
before(async () => { testAdmin.password_hash = await hashAdminPassword(testPassword); });

beforeEach(() => {
  process.env.SUPABASE_URL = "https://test-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_only_not_a_real_key";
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
    id: testAdmin.id, auth_version: testAdmin.auth_version, branch: branches[0],
  });
  assert.equal(await authenticateAdmin(testAdmin.username, testPassword + "x"), null);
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
