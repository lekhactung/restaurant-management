"use client";

import { useI18n } from "@/components/LanguageProvider";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { branches, type Branch } from "@/data/company";
import { menuImage, menuPages, tanBinhMenu } from "@/data/menu";
import { intlLocales } from "@/lib/i18n";

const groups = [
  { name: "Tất cả", from: 1, to: menuPages.length },
  { name: "Combo", from: 4, to: 5 },
  { name: "Các vị lẩu", from: 6, to: 11 },
  { name: "Món gọi thêm", from: 12, to: 16 },
];

export default function MenuViewer({ branch, initialPage }: { branch: Branch; initialPage: number }) {
  const { t, locale } = useI18n();
  return <section className="site-wrap menu-section" aria-label={t("Thực đơn chi nhánh {branch}", { branch: branch.name })}>
    <nav className="filter-list menu-filters" aria-label={t("Chọn chi nhánh xem menu")}>
      {branches.map(({ id, name }) => (
        <Link key={id} href={{ pathname: "/menu", query: { branch: id } }} className="filter-button"
          aria-current={branch.id === id ? "page" : undefined} prefetch={false}>{name}</Link>
      ))}
    </nav>
    <h2 className="menu-branch-title">{t("Thực đơn {branch}", { branch: branch.name })}</h2>
    {branch.id === "tan-binh" ? <>
      {branch.isPlaceholder && <p className="menu-sample-note">{t("Menu và giá tham khảo đang dùng dữ liệu mẫu. Vui lòng xác nhận với nhà hàng trước khi đặt bàn.")}</p>}
      <div className="menu-price-grid">
        {tanBinhMenu.map(({ name, items }) => (
          <article className="summary-card" key={name}>
            <h3>{t(name)}</h3>
            <ul className="menu-price-list">
              {items.map((item) => (
                <li key={item.name}>
                  <div><h4>{t(item.name)}</h4><p>{t(item.description)}</p></div>
                  <strong>{new Intl.NumberFormat(intlLocales[locale], { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(item.price)}</strong>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <Link href="/booking?branch=tan-binh" className="btn-primary">{t("Đặt bàn tại Tân Bình")}</Link>
    </> : <MenuPages key={`${branch.id}-${initialPage}`} initialPage={initialPage} branchName={branch.name} />}
  </section>;
}

function MenuPages({ initialPage, branchName }: { initialPage: number; branchName: string }) {
  const { t, locale } = useI18n();
  const [groupIndex, setGroupIndex] = useState(0);
  const [start, setStart] = useState(initialPage % 2 === 0 ? initialPage - 1 : initialPage);
  const [zoom, setZoom] = useState(initialPage);
  const dialog = useRef<HTMLDialogElement>(null);
  const group = groups[groupIndex];
  const end = Math.min(start + 1, group.to);

  return (
    <>
      {locale !== "vi" && <p className="menu-sample-note">{t("Các trang menu dạng ảnh giữ nguyên ngôn ngữ trong bản gốc.")}</p>}
      <div className="filter-list menu-filters" role="group" aria-label={t("Nhóm món")}>
        {groups.map(({ name, from }, index) => (
          <button className="filter-button" key={name} type="button" aria-pressed={groupIndex === index}
            onClick={() => { setGroupIndex(index); setStart(from); }}>
            {t(name)}
          </button>
        ))}
      </div>

      <div className="menu-grid">
        {Array.from({ length: end - start + 1 }, (_, index) => start + index).map((number) => (
          <button key={number} className="menu-sheet" type="button" aria-label={t("Phóng to trang {page} · {title}", { page: number, title: t(menuPages[number - 1]) })}
            onClick={() => { setZoom(number); dialog.current?.showModal(); }}>
            <Image src={menuImage(number)} alt="" width={1273} height={1800}
              sizes="(max-width: 600px) 92vw, (max-width: 1260px) 45vw, 560px" />
            <span><span>{String(number).padStart(2, "0")} · {t(menuPages[number - 1])}</span><span aria-hidden="true">⤢</span></span>
          </button>
        ))}
      </div>

      <nav className="menu-pagination" aria-label={t("Phân trang thực đơn")}>
        <button className="btn-border" type="button" disabled={start === group.from} onClick={() => setStart(start - 2)}>
          <span aria-hidden="true">← </span>{t("Trước")}
        </button>
        <p aria-live="polite">{t("Trang {page}", { page: `${start}${end > start ? `–${end}` : ""}` })} / {menuPages.length}</p>
        <button className="btn-border" type="button" disabled={end === group.to} onClick={() => setStart(end + 1)}>
          {t("Tiếp")}<span aria-hidden="true"> →</span>
        </button>
      </nav>

      <dialog className="menu-dialog" ref={dialog} aria-labelledby="menu-dialog-title"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="dialog-bar">
          <p id="menu-dialog-title">{t("Trang {page}", { page: zoom })} · {t(menuPages[zoom - 1])}</p>
          <button className="btn-border" type="button" onClick={() => dialog.current?.close()}>{t("Đóng")} <span aria-hidden="true">×</span></button>
        </div>
        <Image src={menuImage(zoom)} alt={t("Trang {page} của menu {branch} · {title}", { page: zoom, branch: branchName, title: t(menuPages[zoom - 1]) })}
          width={1273} height={1800} unoptimized />
      </dialog>
    </>
  );
}
