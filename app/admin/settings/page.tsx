import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminLogin from "@/components/booking/AdminLogin";
import BookingHoursForm from "@/components/booking/BookingHoursForm";
import PageBanner from "@/components/layout/PageBanner";
import { branches } from "@/data/company";
import { getAdminAccess } from "@/lib/admin-session";
import { getBookingHours } from "@/lib/db";

export const metadata: Metadata = { title: "Giờ nhận đặt bàn", robots: { index: false, follow: false } };

async function SettingsContent() {
  await connection();
  const access = await getAdminAccess();
  if (!access) return <AdminLogin />;
  const hours = await getBookingHours(access.isMaster ? undefined : access.branch.id);
  const managedBranches = access.isMaster ? branches : [access.branch];
  return <div className="admin-settings-grid">
    {managedBranches.map((branch) => <BookingHoursForm key={branch.id} branch={branch} hours={hours} />)}
  </div>;
}

export default function BookingSettingsPage() {
  return <>
    <PageBanner eyebrow="Khu vực quản trị" title="Giờ nhận đặt bàn">
      <p>Chỉnh giờ nhận đặt bàn cuối cùng theo từng ngày cho chi nhánh của bạn.</p>
    </PageBanner>
    <section className="site-wrap admin-content" aria-label="Cài đặt giờ nhận đặt bàn">
      <Suspense fallback={<p className="loading-text">Đang tải giờ nhận đặt bàn…</p>}><SettingsContent /></Suspense>
    </section>
  </>;
}
