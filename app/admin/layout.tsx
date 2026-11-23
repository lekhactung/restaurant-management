import { getI18n } from "@/lib/locale";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminNav from "@/components/booking/AdminNav";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { getAdminAccess } from "@/lib/admin-session";
import { signOut } from "./actions";

async function AdminControls() {
  const { t } = await getI18n();
  await connection();
  const access = await getAdminAccess();
  if (!access) return null;
  return <>
    <AdminNav />
    <form action={signOut}><button className="btn-border" type="submit">{t("Đăng xuất")}</button></form>
  </>;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getI18n();
  return <main className="admin-page">
    <header className="site-wrap admin-header">
      <span>Liu Shan Men</span>
      <div className="button-row">
        <LanguageSwitcher />
        <Suspense fallback={null}><AdminControls /></Suspense>
        <Link href="/">{t("Về trang chủ")} <span aria-hidden="true">↗</span></Link>
      </div>
    </header>
    {children}
  </main>;
}
