"use client";

import { useI18n } from "@/components/LanguageProvider";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNav() {
  const { t } = useI18n();
  const pathname = usePathname();
  return <nav className="button-row admin-nav" aria-label={t("Điều hướng quản trị")}>
    {[
      { href: "/admin", label: t("Đặt bàn") },
      { href: "/admin/feedback", label: t("Phản hồi khách hàng") },
      { href: "/admin/settings", label: t("Giờ nhận đặt bàn") },
      { href: "/admin/rag", label: "Thử hỏi đáp" },
    ].map(({ href, label }) => (
      <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
    ))}
  </nav>;
}
