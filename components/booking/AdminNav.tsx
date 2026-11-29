"use client";

import { useI18n } from "@/components/LanguageProvider";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

export default function AdminNav({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { if (menuRef.current) menuRef.current.open = false; };

  useEffect(() => {
    const menu = menuRef.current;
    if (menu) menu.open = false;
    const onPointerDown = (event: PointerEvent) => {
      if (menu && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pathname]);

  return <details className="admin-menu" ref={menuRef} onSubmitCapture={closeMenu}>
    <summary className="btn-border" aria-label={t("Menu quản trị")}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
      {t("Menu")}
    </summary>
    <div className="admin-menu-panel">
      <nav className="admin-nav" aria-label={t("Điều hướng quản trị")}>
        {[
          { href: "/admin", label: t("Đặt bàn") },
          { href: "/admin/reports", label: t("Báo cáo") },
          { href: "/admin/feedback", label: t("Phản hồi khách hàng") },
          { href: "/admin/promotions", label: t("Quản lý ưu đãi") },
          { href: "/admin/settings", label: t("Giờ nhận đặt bàn") },
        ].map(({ href, label }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} onClick={closeMenu}>{label}</Link>
        ))}
      </nav>
      <div className="admin-menu-actions">
        <Link href="/" onClick={closeMenu}>{t("Về trang chủ")} <span aria-hidden="true">↗</span></Link>
        {children}
      </div>
    </div>
  </details>;
}
