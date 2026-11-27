import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { Suspense } from "react";
import FeedbackForm from "@/components/feedback/FeedbackForm";
import PageBanner from "@/components/layout/PageBanner";
import { getBranch } from "@/data/company";
import { restaurantClock } from "@/lib/booking";
import { getI18n } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Phản ánh, đánh giá và góp ý") };
}

type FeedbackPageProps = { searchParams: Promise<{ branch?: string | string[] }> };

async function FeedbackRequest({ searchParams }: FeedbackPageProps) {
  await connection();
  const branchId = getBranch((await searchParams).branch)?.id;
  const clock = restaurantClock();
  return <FeedbackForm key={branchId ?? "default"} requestId={randomUUID()} latestDiningAt={`${clock.date}T${clock.time}`} initialBranchId={branchId} />;
}

export default async function FeedbackPage(props: FeedbackPageProps) {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Phản hồi khách hàng")} title={t("Phản ánh, đánh giá và góp ý")}>
      <p>{t("Chia sẻ trải nghiệm dùng bữa để Liu Shan Men phục vụ bạn tốt hơn.")}</p>
    </PageBanner>
    <Suspense fallback={<p className="site-wrap loading-text">{t("Đang tải biểu mẫu phản hồi…")}</p>}>
      <FeedbackRequest searchParams={props.searchParams} />
    </Suspense>
  </>;
}
