import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminLogin from "@/components/booking/AdminLogin";
import BookingHoursForm from "@/components/booking/BookingHoursForm";
import PageBanner from "@/components/layout/PageBanner";
import { branches } from "@/data/company";
import { getAdminPageAccess } from "@/lib/admin-action-access";
import { getBookingHours } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Giờ nhận đặt bàn"), robots: { index: false, follow: false } };
}

async function SettingsContent() {
  await connection();
  const { locale } = await getI18n();
  const { access, error, limited } = await getAdminPageAccess(locale);
  if (limited) return <p className="form-error" role="alert">{error}</p>;
  if (!access) return <AdminLogin />;
  const hours = await getBookingHours(access.isMaster ? undefined : access.branch.id);
  const managedBranches = access.isMaster ? branches : [access.branch];
  return <div className="admin-settings-grid">
    {managedBranches.map((branch) => <BookingHoursForm key={branch.id} branch={branch} hours={hours} />)}
  </div>;
}

export default async function BookingSettingsPage() {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Khu vực quản trị")} title={t("Giờ nhận đặt bàn")}>
      <p>{t("Chỉnh giờ nhận đặt bàn cuối cùng theo từng ngày cho chi nhánh của bạn.")}</p>
    </PageBanner>
    <section className="site-wrap admin-content" aria-label={t("Cài đặt giờ nhận đặt bàn")}>
      <Suspense fallback={<p className="loading-text">{t("Đang tải giờ nhận đặt bàn…")}</p>}><SettingsContent /></Suspense>
    </section>
  </>;
}
