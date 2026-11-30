import { promotionBannerUrl } from "@/lib/promotion-store";
import { bannerCacheSeconds, bannerTypes, promotionBannerPathPattern } from "@/lib/promotions";

// A same-origin source lets next/image use runtime Supabase configuration, including in standalone Docker builds.
export async function GET(_request: Request, { params }: {
  params: Promise<{ promotionId: string; filename: string }>;
}) {
  const { promotionId, filename } = await params;
  const path = `${promotionId}/${filename}`;
  const error = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (!promotionBannerPathPattern.test(path)) return error(404);
  try {
    const response = await fetch(promotionBannerUrl(path), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
    });
    const contentType = response.headers.get("Content-Type")?.split(";")[0].trim();
    if (!response.ok || !contentType || !bannerTypes.includes(contentType)) {
      await response.body?.cancel();
      return error(response.status === 404 ? 404 : 502);
    }
    return new Response(response.body, { headers: {
      "Content-Type": contentType,
      "Cache-Control": `public, max-age=${bannerCacheSeconds}, immutable`,
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return error(502);
  }
}
