"use client";

import { useI18n } from "@/components/LanguageProvider";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { navLinks } from "@/data/nav";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function Header() {
  const { t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [hash, setHash] = useState("");

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    window.addEventListener("popstate", updateHash);
    return () => {
      window.removeEventListener("hashchange", updateHash);
      window.removeEventListener("popstate", updateHash);
    };
  }, [pathname]);

  const activeHref = pathname === "/" && navLinks.some(({ href }) => href === `/${hash}`) ? `/${hash}` : pathname;

  return (
    <header className="site-header">
      <a className="skip-link" href="#noi-dung">{t("Đến nội dung")}</a>
      <div className="site-wrap header-inner">
        <Link href="/" aria-label={t("Liu Shan Men · Trang chủ")} onClick={() => setOpen(false)} onNavigate={() => setHash("")}>
          <Image src="/logo.svg" alt="Liu Shan Men Taiwan Hotpot" width={90} height={64} className="header-logo" priority />
        </Link>
        <button className="menu-toggle" type="button" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            {open ? <path d="m5 5 14 14M19 5 5 19" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
          </svg>
          {t("Menu")}
        </button>
        <nav id="site-nav" className={open ? "site-nav is-open" : "site-nav"} aria-label={t("Điều hướng chính")}>
          <div className="site-nav-links">
            {navLinks.map(({ label, href }) => (
              <Link key={href} href={href} aria-current={activeHref === href ? (href.includes("#") ? "location" : "page") : undefined}
                onClick={() => setOpen(false)} onNavigate={() => setHash(new URL(href, window.location.href).hash)}>
                {t(label)}
              </Link>
            ))}
          </div>
          <div className="header-actions">
            <LanguageSwitcher />
            <Link href="/booking" className="btn-primary header-booking" onClick={() => setOpen(false)}>{t("Đặt bàn")}</Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
