import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { cleanupPromotionBanners } from "../scripts/cleanup-promotion-banners.mjs";

const now = Date.parse("2026-11-30T00:00:00Z");
const old = "2026-09-01T00:00:00Z";
const folder = randomUUID();
const object = (overrides = {}) => ({ id: randomUUID(), name: `${randomUUID()}.webp`, created_at: old, updated_at: old, ...overrides });

function service(objects) {
  const state = { referenced: new Set(), deletes: [], reads: [], lists: [], fail: "", protectOnRecheck: "" };
  const options = {
    projectUrl: "https://test-project.supabase.co", secretKey: "sb_secret_test", now, report() {},
    async fetchImpl(input, options) {
      const url = new URL(input);
      assert.equal(url.origin, "https://test-project.supabase.co");
      assert.equal(options.headers.apikey, "sb_secret_test");
      if (url.pathname.endsWith("/list/promotion-banners")) {
        assert.equal(state.deletes.length, 0, "List all pages before deleting anything");
        if (state.fail === "list") return new Response(null, { status: 503 });
        const { prefix, offset, limit, sortBy } = JSON.parse(options.body);
        assert.deepEqual(sortBy, { column: "name", order: "asc" });
        state.lists.push({ prefix, offset });
        const rows = prefix === "" ? [{ id: null, name: folder }, { id: null, name: "unrelated-folder" }] : objects;
        return Response.json(rows.slice(offset, offset + limit));
      }
      if (url.pathname === "/rest/v1/promotions") {
        if (state.fail === "references") return new Response(null, { status: 503 });
        assert.equal(options.headers.Prefer, "count=exact");
        assert.equal(url.searchParams.get("is_visible"), null, "Hidden promotions must be preserved");
        const paths = url.searchParams.get("banner_path").slice(4, -1).split(",");
        state.reads.push(paths);
        if (state.protectOnRecheck && state.reads.length > 1) state.referenced.add(state.protectOnRecheck);
        const rows = paths.filter(path => state.referenced.has(path)).map(banner_path => ({ banner_path }));
        return Response.json(rows, { headers: { "Content-Range": `*/${state.fail === "incomplete" ? rows.length + 1 : rows.length}` } });
      }
      assert.equal(url.pathname, "/storage/v1/object/promotion-banners");
      assert.equal(options.method, "DELETE");
      const { prefixes } = JSON.parse(options.body);
      state.deletes.push(...prefixes);
      return Response.json(prefixes.map(name => ({ name })));
    },
  };
  return { state, options };
}

test("cleanup defaults to dry run and preserves referenced, recent and unrecognized files", async () => {
  const used = object();
  const orphan = object({ name: `${randomUUID()}.png` });
  const { state, options } = service([
    used, orphan,
    object({ created_at: "2026-11-29T00:00:00Z" }),
    object({ updated_at: "2026-11-29T00:00:00Z" }),
    object({ created_at: null }),
    object({ name: "keep.svg" }),
    object({ id: null }),
  ]);
  state.referenced.add(`${folder}/${used.name}`);
  const result = await cleanupPromotionBanners(options);
  assert.deepEqual(result.candidates, [`${folder}/${orphan.name}`]);
  assert.equal(result.deleted, 0);
  assert.deepEqual(state.deletes, []);
});

test("apply rechecks references before deleting and preserves a newly referenced image", async () => {
  const orphan = object();
  const protectedImage = object();
  const { state, options } = service([orphan, protectedImage]);
  state.protectOnRecheck = `${folder}/${protectedImage.name}`;
  const result = await cleanupPromotionBanners({ ...options, apply: true });
  assert.equal(state.reads.length, 2);
  assert.equal(result.deleted, 1);
  assert.deepEqual(state.deletes, [`${folder}/${orphan.name}`]);
});

test("cleanup lists every object page before deletion and checks references in bounded batches", async () => {
  const objects = Array.from({ length: 205 }, () => object());
  const { state, options } = service(objects);
  state.referenced.add(`${folder}/${objects[204].name}`);
  const result = await cleanupPromotionBanners({ ...options, apply: true });
  assert.equal(result.scanned, 205);
  assert.equal(result.deleted, 204);
  assert.equal(new Set(state.deletes).size, 204);
  assert.deepEqual(state.lists.filter(row => row.prefix === folder).map(row => row.offset), [0, 100, 200]);
  assert.ok(state.reads.every(paths => paths.length <= 100));
});

test("cleanup stops without deleting anything when listing or reference checks fail", async () => {
  for (const fail of ["list", "references", "incomplete"]) {
    const { state, options } = service([object()]);
    state.fail = fail;
    await assert.rejects(cleanupPromotionBanners({ ...options, apply: true }), /HTTP 503|không hợp lệ/);
    assert.deepEqual(state.deletes, []);
  }
});
