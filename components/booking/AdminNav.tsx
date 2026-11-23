"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNav() {
  const pathname = usePathname();
  return <nav className="button-row admin-nav" aria-label="Điều hướng quản trị">
    {[
      { href: "/admin", label: "Đặt bàn" },
      { href: "/admin/settings", label: "Giờ nhận đặt bàn" },
    ].map(({ href, label }) => (
      <Link key={href} href={href} prefetch={false} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
    ))}
  </nav>;
}
