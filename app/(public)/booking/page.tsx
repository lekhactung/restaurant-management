import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import BookingForm from "@/components/booking/BookingForm";
import { restaurantClock } from "@/lib/booking";
import { getBookingHours } from "@/lib/db";
import { getBranch } from "@/data/company";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Đặt bàn") };
}

type BookingPageProps = { searchParams: Promise<{ branch?: string | string[] }> };

async function BookingRequest({ searchParams }: BookingPageProps) {
  await connection();
  const initialBranchId = getBranch((await searchParams).branch)?.id;
  const hours = await getBookingHours();
  return <BookingForm key={initialBranchId ?? "default"} clock={restaurantClock()} requestId={randomUUID()} hours={hours} initialBranchId={initialBranchId} />;
}

export default async function BookingPage({ searchParams }: BookingPageProps) {
  const { t } = await getI18n();
  return (
    <>
      <PageBanner eyebrow={t("Đặt bàn")} title={t("Giữ bàn trực tuyến")}>
        <p>{t("Chọn chi nhánh và giờ ghé quán để gửi yêu cầu cho đội ngũ Liu Shan Men.")}</p>
      </PageBanner>
      <Suspense fallback={<p className="site-wrap loading-text">{t("Đang tải biểu mẫu đặt bàn…")}</p>}>
        <BookingRequest searchParams={searchParams} />
      </Suspense>
    </>
  );
}
