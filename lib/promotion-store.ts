import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { BranchId } from "@/data/company";
import { databaseRequest, getDatabaseConfig } from "@/lib/db";
import { bannerCacheSeconds, bannerTypes, maxBannerBytes, type Promotion } from "@/lib/promotions";

const bucket = "promotion-banners";

export function promotionBannerUrl(path: string) {
  const { projectUrl } = getDatabaseConfig();
  return new URL(`/storage/v1/object/public/${bucket}/${path}`, projectUrl).href;
}

export async function getPromotions(branchId: BranchId | null = null, includeHidden = false, page = 1, pageSize = 12, singleBranchOnly = false) {
  const query: Record<string, string> = {
    select: "id,branch_ids,title,description,description_en,description_zh_tw,banner_path,is_visible,revision,created_at",
    order: "created_at.desc,id.desc", limit: String(pageSize + 1), offset: String((page - 1) * pageSize),
  };
  if (branchId) query.branch_ids = `${singleBranchOnly ? "eq" : "cs"}.{${branchId}}`;
  if (!includeHidden) query.is_visible = "eq.true";
  const rows = await databaseRequest<Omit<Promotion, "banner_url">[]>("promotions", query);
  return { promotions: rows.slice(0, pageSize).map(row => ({ ...row, banner_url: promotionBannerUrl(row.banner_path) })), hasNext: rows.length > pageSize };
}

export async function uploadPromotionBanner(id: string, file: File) {
  if (!file.size || file.size > maxBannerBytes || !bannerTypes.includes(file.type)) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid = file.type === "image/jpeg" ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    : file.type === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid) return null;
  let optimized: Buffer;
  try {
    // Decode the image as well as checking its signature. Bound work even for highly compressed input.
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    if ((metadata.pages ?? 1) > 1) return null;
    optimized = await image.autoOrient()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85, effort: 4 })
      .timeout({ seconds: 10 })
      .toBuffer();
  } catch {
    return null;
  }
  if (optimized.length > maxBannerBytes) return null;
  const path = `${id}/${randomUUID()}.webp`;
  const { projectUrl, secretKey } = getDatabaseConfig();
  const response = await fetch(new URL(`/storage/v1/object/${bucket}/${path}`, projectUrl), {
    method: "POST", headers: { apikey: secretKey, "Content-Type": "image/webp", "Cache-Control": `max-age=${bannerCacheSeconds}`, "x-upsert": "false" },
    body: new Uint8Array(optimized), cache: "no-store", signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Promotion banner upload failed (HTTP ${response.status}).`);
  return path;
}
