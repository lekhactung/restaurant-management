import { getI18n } from "@/lib/locale";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminNav from "@/components/booking/AdminNav";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { getAdminPageAccess } from "@/lib/admin-action-access";
import { signOut } from "./actions";

async function AdminControls() {
  const { t, locale } = await getI18n();
  await connection();
  const { access } = await getAdminPageAccess(locale);
  if (!access) return <Link href="/">{t("Về trang chủ")} <span aria-hidden="true">↗</span></Link>;
  return <AdminNav>
    <form action={signOut}><button type="submit">{t("Đăng xuất")}</button></form>
  </AdminNav>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main className="admin-page">
    <header className="site-wrap admin-header">
      <span>Liu Shan Men</span>
      <div className="button-row">
        <LanguageSwitcher />
        <Suspense fallback={null}><AdminControls /></Suspense>
      </div>
    </header>
    {children}
  </main>;
}
