import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import BookingForm from "@/components/booking/BookingForm";
import { restaurantClock } from "@/lib/booking";
import { getBookingHours } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Đặt bàn") };
}

async function BookingRequest() {
  await connection();
  const hours = await getBookingHours();
  return <BookingForm clock={restaurantClock()} requestId={randomUUID()} hours={hours} />;
}

export default async function BookingPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageBanner eyebrow={t("Đặt bàn")} title={t("Giữ bàn trực tuyến")}>
        <p>{t("Chọn chi nhánh và giờ ghé quán để gửi yêu cầu cho đội ngũ Liu Shan Men.")}</p>
      </PageBanner>
      <Suspense fallback={<p className="site-wrap loading-text">{t("Đang tải biểu mẫu đặt bàn…")}</p>}>
        <BookingRequest />
      </Suspense>
    </>
  );
}
