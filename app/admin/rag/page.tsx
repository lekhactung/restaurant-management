import { Suspense } from "react";
import { connection } from "next/server";
import AdminLogin from "@/components/booking/AdminLogin";
import PageBanner from "@/components/layout/PageBanner";
import RagPlayground from "@/components/chat/RagPlayground";
import { getAdminAccess } from "@/lib/admin-session";

export const metadata = { title: "Thử hỏi đáp", robots: { index: false, follow: false } };

async function PlaygroundContent() {
  await connection();
  const access = await getAdminAccess();
  if (!access) return <AdminLogin />;
  return <RagPlayground />;
}

export default function RagPage() {
  return <>
    <PageBanner eyebrow="Khu vực quản trị" title="Thử hỏi đáp">
      <p>Kiểm tra thông tin trả về theo chi nhánh và nguồn nhà hàng đã xác nhận.</p>
    </PageBanner>
    <section className="site-wrap admin-content">
      <Suspense fallback={<p>Đang tải…</p>}><PlaygroundContent /></Suspense>
    </section>
  </>;
}
