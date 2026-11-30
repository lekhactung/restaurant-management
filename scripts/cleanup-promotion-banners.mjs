import nextEnv from "@next/env";
import { pathToFileURL } from "node:url";
import { bannerCacheSeconds, promotionBannerPathPattern } from "../lib/promotions.ts";

const bucket = "promotion-banners";
const folderPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function cleanupPromotionBanners({ projectUrl, secretKey, apply = false, now = Date.now(), fetchImpl = fetch, report = console.log }) {
  if (!projectUrl || new URL(projectUrl).protocol !== "https:" || !secretKey?.startsWith("sb_secret_")) {
    throw new Error("Cần SUPABASE_URL dùng HTTPS và SUPABASE_SECRET_KEY hợp lệ.");
  }
  const headers = { apikey: secretKey, "Content-Type": "application/json" };
  const pageSize = 100;
  async function request(path, options = {}) {
    const response = await fetchImpl(new URL(path, projectUrl), {
      ...options, headers: { ...headers, ...options.headers }, redirect: "error", signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Dừng dọn banner: API trả HTTP ${response.status}.`);
    return response;
  }
  async function list(prefix) {
    const objects = [];
    for (let offset = 0; ; offset += pageSize) {
      const response = await request(`/storage/v1/object/list/${bucket}`, {
        method: "POST", body: JSON.stringify({ prefix, offset, limit: pageSize, sortBy: { column: "name", order: "asc" } }),
      });
      const page = await response.json();
      if (!Array.isArray(page)) throw new Error("Danh sách Storage không hợp lệ; dừng dọn banner.");
      objects.push(...page);
      if (page.length < pageSize) return objects;
    }
  }
  async function referenced(paths) {
    const query = new URLSearchParams({ select: "banner_path", banner_path: `in.(${paths.join(",")})`, limit: String(pageSize) });
    const response = await request(`/rest/v1/promotions?${query}`, { headers: { Prefer: "count=exact" } });
    const rows = await response.json();
    const total = response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
    if (!Array.isArray(rows) || total === undefined || Number(total) !== rows.length || rows.some(row => typeof row.banner_path !== "string")) {
      throw new Error("Danh sách ảnh được tham chiếu không hợp lệ; dừng dọn banner.");
    }
    return new Set(rows.map(row => row.banner_path));
  }
  const cutoff = now - bannerCacheSeconds * 1000;
  const candidates = [];
  let scanned = 0;
  // Finish listing before any deletion, so removing objects cannot shift pagination offsets.
  for (const folder of await list("")) {
    if (folder.id || !folderPattern.test(folder.name)) continue;
    for (const object of await list(folder.name)) {
      const path = `${folder.name}/${object.name}`;
      if (!object.id || !promotionBannerPathPattern.test(path)) continue;
      scanned++;
      const created = Date.parse(object.created_at);
      const updated = object.updated_at == null ? created : Date.parse(object.updated_at);
      if (Number.isFinite(created) && Number.isFinite(updated) && Math.max(created, updated) < cutoff) candidates.push(path);
    }
  }
  const orphans = [];
  for (let offset = 0; offset < candidates.length; offset += pageSize) {
    const paths = candidates.slice(offset, offset + pageSize);
    const inUse = await referenced(paths); // Includes hidden promotions; no visibility filter.
    orphans.push(...paths.filter(path => !inUse.has(path)));
  }
  for (const path of orphans) report(`${apply ? "Ứng viên xóa" : "Dry run"}: ${path}`);
  let deleted = 0;
  if (apply) {
    for (let offset = 0; offset < orphans.length; offset += pageSize) {
      const paths = orphans.slice(offset, offset + pageSize);
      const inUse = await referenced(paths); // Check again immediately before deletion.
      const prefixes = paths.filter(path => !inUse.has(path));
      if (!prefixes.length) continue;
      const response = await request(`/storage/v1/object/${bucket}`, { method: "DELETE", body: JSON.stringify({ prefixes }) });
      await response.body?.cancel();
      deleted += prefixes.length;
    }
  }
  report(`Đã kiểm tra ${scanned} ảnh; ${orphans.length} ảnh không còn được tham chiếu, cũ hơn 30 ngày; đã xóa ${deleted} ảnh.`);
  return { scanned, candidates: orphans, deleted };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log("npm run banners:cleanup — xem trước ảnh không còn được tham chiếu, cũ hơn 30 ngày. Thêm -- --apply để xóa.");
  } else {
    try {
      if (args.some(arg => arg !== "--apply")) throw new Error("Tham số không hợp lệ. Dùng --help để xem hướng dẫn.");
      nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", { info() {}, error() {} });
      await cleanupPromotionBanners({ projectUrl: process.env.SUPABASE_URL?.trim(), secretKey: process.env.SUPABASE_SECRET_KEY?.trim(), apply: args.includes("--apply") });
    } catch (error) {
      // Avoid printing fetch errors that may include private upstream URLs or credentials.
      console.error(error instanceof TypeError ? "Không kết nối được dịch vụ; đã dừng dọn banner." : error.message);
      process.exitCode = 1;
    }
  }
}
