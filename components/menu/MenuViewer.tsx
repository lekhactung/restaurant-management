"use client";

import { useI18n } from "@/components/LanguageProvider";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { branches, type Branch } from "@/data/company";
import { menuImage, menuPages, tanBinhMenuPages } from "@/data/menu";

const groups = [
  { name: "Tất cả", from: 1, to: menuPages.length },
  { name: "Combo", from: 4, to: 5 },
  { name: "Các vị lẩu", from: 6, to: 11 },
  { name: "Món gọi thêm", from: 12, to: 16 },
];

const tanBinhGroups = [
  { name: "Tất cả", from: 1, to: tanBinhMenuPages.length },
  { name: "Ưu đãi", from: 3, to: 5 },
  { name: "Các vị lẩu", from: 6, to: 10 },
  { name: "Món gọi thêm", from: 11, to: 14 },
];

export default function MenuViewer({ branch, initialPage }: { branch: Branch; initialPage: number }) {
  const { t } = useI18n();
  return <section className="site-wrap menu-section" aria-label={t("Thực đơn chi nhánh {branch}", { branch: branch.name })}>
    <nav className="filter-list menu-filters" aria-label={t("Chọn chi nhánh xem menu")}>
      {branches.map(({ id, name }) => (
        <Link key={id} href={{ pathname: "/menu", query: { branch: id } }} className="filter-button"
          aria-current={branch.id === id ? "page" : undefined} prefetch={false}>{name}</Link>
      ))}
    </nav>
    <h2 className="menu-branch-title">{t("Thực đơn {branch}", { branch: branch.name })}</h2>
    <MenuPages key={`${branch.id}-${initialPage}`} initialPage={initialPage} branch={branch} />
    {branch.id === "tan-binh" && <Link href="/booking?branch=tan-binh" className="btn-primary menu-booking-link">{t("Đặt bàn tại Tân Bình")}</Link>}
  </section>;
}

function MenuPages({ initialPage, branch }: { initialPage: number; branch: Branch }) {
  const { t, locale } = useI18n();
  const isTanBinh = branch.id === "tan-binh";
  const pages = isTanBinh ? tanBinhMenuPages : menuPages;
  const menuGroups = isTanBinh ? tanBinhGroups : groups;
  const dimensions = isTanBinh ? { width: 1600, height: 2400 } : { width: 1273, height: 1800 };
  const [groupIndex, setGroupIndex] = useState(0);
  const [start, setStart] = useState(initialPage % 2 === 0 ? initialPage - 1 : initialPage);
  const [mobilePage, setMobilePage] = useState(initialPage);
  const currentPage = useRef(initialPage);
  const layout = useRef({ width: 0, mobile: false });
  const carousel = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(initialPage);
  const dialog = useRef<HTMLDialogElement>(null);
  const group = menuGroups[groupIndex];
  const end = Math.min(start + 1, group.to);

  useLayoutEffect(() => {
    const strip = carousel.current;
    if (!strip) return;
    const mobile = window.matchMedia("(max-width: 760px)");
    const alignPage = () => {
      layout.current = { width: strip.clientWidth, mobile: mobile.matches };
      if (mobile.matches) {
        const first = strip.firstElementChild as HTMLElement | null;
        const target = strip.querySelector<HTMLElement>(`[data-page="${currentPage.current}"]`);
        if (first && target) strip.scrollTo({ left: target.offsetLeft - first.offsetLeft, behavior: "auto" });
      } else {
        strip.scrollTo({ left: 0, behavior: "auto" });
        setStart(group.from + Math.floor((currentPage.current - group.from) / 2) * 2);
      }
    };
    alignPage();
    const observer = new ResizeObserver(alignPage);
    observer.observe(strip);
    let touchStart: { x: number; y: number } | null = null;
    const rememberTouch = (event: TouchEvent) => {
      touchStart = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    };
    const containEdgeSwipe = (event: TouchEvent) => {
      if (!mobile.matches || !touchStart || event.touches.length !== 1 || !event.cancelable) return;
      const dx = event.touches[0].clientX - touchStart.x;
      const dy = event.touches[0].clientY - touchStart.y;
      const atFirst = strip.scrollLeft <= 1;
      const atLast = strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 1;
      // Keep an outward swipe from becoming browser Back/Forward; leave vertical scrolling and pinch zoom native.
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) && ((dx > 0 && atFirst) || (dx < 0 && atLast))) event.preventDefault();
    };
    strip.addEventListener("touchstart", rememberTouch, { passive: true });
    strip.addEventListener("touchmove", containEdgeSwipe, { passive: false });
    return () => {
      observer.disconnect();
      strip.removeEventListener("touchstart", rememberTouch);
      strip.removeEventListener("touchmove", containEdgeSwipe);
    };
  }, [group.from]);

  function updatePage(page: number) {
    currentPage.current = page;
    setMobilePage(page);
  }

  function scrollToPage(page: number) {
    const strip = carousel.current;
    const first = strip?.firstElementChild as HTMLElement | null;
    const target = strip?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (strip && first && target) strip.scrollTo({
      left: target.offsetLeft - first.offsetLeft,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  return (
    <>
      {locale !== "vi" && <p className="menu-sample-note">{t("Các trang menu dạng ảnh giữ nguyên ngôn ngữ trong bản gốc.")}</p>}
      <div className="filter-list menu-filters" role="group" aria-label={t("Nhóm món")}>
        {menuGroups.map(({ name, from }, index) => (
          <button className="filter-button" key={name} type="button" aria-pressed={groupIndex === index}
            onClick={() => {
              updatePage(from);
              setGroupIndex(index);
              setStart(from);
              carousel.current?.scrollTo({ left: 0, behavior: "auto" });
            }}>
            {t(name)}
          </button>
        ))}
      </div>

      <nav className="menu-swipe-controls" aria-label={t("Phân trang thực đơn")}>
        <button className="btn-border" type="button" aria-label={t("Trước")} disabled={mobilePage === group.from} onClick={() => scrollToPage(mobilePage - 1)}>
          <span aria-hidden="true">←</span>
        </button>
        <p role="status" aria-live="polite" aria-atomic="true">{t("Trang {page}", { page: mobilePage })} / {pages.length}</p>
        <button className="btn-border" type="button" aria-label={t("Tiếp")} disabled={mobilePage === group.to} onClick={() => scrollToPage(mobilePage + 1)}>
          <span aria-hidden="true">→</span>
        </button>
      </nav>
      <p className="menu-swipe-hint">{t("Vuốt ngang để xem trang khác")}</p>
      <div className="menu-grid" ref={carousel} onScroll={(event) => {
        const strip = event.currentTarget;
        // Ignore layout-driven scroll events until ResizeObserver restores the reading position.
        if (!window.matchMedia("(max-width: 760px)").matches || !layout.current.mobile || strip.clientWidth !== layout.current.width) return;
        const first = strip.firstElementChild as HTMLElement | null;
        const second = first?.nextElementSibling as HTMLElement | null;
        const step = first && second ? second.offsetLeft - first.offsetLeft : first?.offsetWidth;
        if (step) updatePage(Math.max(group.from, Math.min(group.to, group.from + Math.round(strip.scrollLeft / step))));
      }}>
        {Array.from({ length: group.to - group.from + 1 }, (_, index) => group.from + index).map((number) => (
          <button key={number} data-page={number} className={`menu-sheet${number < start || number > end ? " menu-sheet-extra" : ""}`} type="button" aria-label={t("Phóng to trang {page} · {title}", { page: number, title: t(pages[number - 1]) })}
            onClick={() => { setZoom(number); dialog.current?.showModal(); }}>
            <Image src={menuImage(number, branch.id)} alt="" {...dimensions} draggable={false}
              sizes="(max-width: 760px) 92vw, (max-width: 1260px) 45vw, 560px" />
            <span><span>{String(number).padStart(2, "0")} · {t(pages[number - 1])}</span><span aria-hidden="true">⤢</span></span>
          </button>
        ))}
      </div>

      <nav className="menu-pagination" aria-label={t("Phân trang thực đơn")}>
        <button className="btn-border" type="button" disabled={start === group.from} onClick={() => { updatePage(start - 2); setStart(start - 2); }}>
          <span aria-hidden="true">← </span>{t("Trước")}
        </button>
        <p aria-live="polite">{t("Trang {page}", { page: `${start}${end > start ? `–${end}` : ""}` })} / {pages.length}</p>
        <button className="btn-border" type="button" disabled={end === group.to} onClick={() => { updatePage(end + 1); setStart(end + 1); }}>
          {t("Tiếp")}<span aria-hidden="true"> →</span>
        </button>
      </nav>

      <dialog className="menu-dialog" ref={dialog} aria-labelledby="menu-dialog-title"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="dialog-bar">
          <p id="menu-dialog-title">{t("Trang {page}", { page: zoom })} · {t(pages[zoom - 1])}</p>
          <button className="btn-border" type="button" onClick={() => dialog.current?.close()}>{t("Đóng")} <span aria-hidden="true">×</span></button>
        </div>
        <Image src={menuImage(zoom, branch.id)} alt={t("Trang {page} của menu {branch} · {title}", { page: zoom, branch: branch.name, title: t(pages[zoom - 1]) })}
          {...dimensions} unoptimized />
      </dialog>
    </>
  );
}
