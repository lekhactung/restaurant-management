import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminNav from "@/components/booking/AdminNav";
import { getAdminAccess } from "@/lib/admin-session";
import { signOut } from "./actions";

async function AdminControls() {
  await connection();
  const access = await getAdminAccess();
  if (!access) return null;
  return <>
    <AdminNav />
    <form action={signOut}><button className="btn-border" type="submit">Đăng xuất</button></form>
  </>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main className="admin-page">
    <header className="site-wrap admin-header">
      <span>Liu Shan Men</span>
      <div className="button-row">
        <Suspense fallback={null}><AdminControls /></Suspense>
        <Link href="/">Về trang chủ <span aria-hidden="true">↗</span></Link>
      </div>
    </header>
    {children}
  </main>;
}
