import type { Metadata } from "next";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import PromotionBoard from "@/components/promotions/PromotionBoard";
import { getI18n } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Ưu đãi tại cửa hàng") };
}

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Ưu đãi")} title={t("Ưu đãi tại cửa hàng")}><p>{t("Khám phá các chương trình đang có và đặt bàn cho buổi hẹn của bạn.")}</p></PageBanner>
    <section className="site-wrap promotions-section" aria-label={t("Bảng tin ưu đãi")}>
      <Suspense fallback={<p className="loading-text">{t("Đang tải ưu đãi…")}</p>}><PromotionsContent searchParams={searchParams} /></Suspense>
    </section>
  </>;
}

async function PromotionsContent({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  return <PromotionBoard page={typeof page === "string" && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1} />;
}
