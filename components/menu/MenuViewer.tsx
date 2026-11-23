"use client";

import { useI18n } from "@/components/LanguageProvider";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { menuImage, menuPages } from "@/data/menu";

const groups = [
  { name: "Tất cả", from: 1, to: menuPages.length },
  { name: "Combo", from: 4, to: 5 },
  { name: "Các vị lẩu", from: 6, to: 11 },
  { name: "Món gọi thêm", from: 12, to: 16 },
];

export default function MenuViewer() {
  const page = Number(useSearchParams().get("page"));
  const initialPage = Number.isInteger(page) && page >= 1 && page <= menuPages.length ? page : 1;
  return <MenuPages key={initialPage} initialPage={initialPage} />;
}

function MenuPages({ initialPage }: { initialPage: number }) {
  const { t, locale } = useI18n();
  const [groupIndex, setGroupIndex] = useState(0);
  const [start, setStart] = useState(initialPage % 2 === 0 ? initialPage - 1 : initialPage);
  const [zoom, setZoom] = useState(initialPage);
  const dialog = useRef<HTMLDialogElement>(null);
  const group = groups[groupIndex];
  const end = Math.min(start + 1, group.to);

  return (
    <section className="site-wrap menu-section" aria-label={t("Các trang thực đơn")}>
      {locale !== "vi" && <p className="menu-language-note">{t("Các trang menu dạng ảnh giữ nguyên ngôn ngữ trong bản gốc.")}</p>}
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
        <Image src={menuImage(zoom)} alt={t("Trang {page} của menu {branch} · {title}", { page: zoom, branch: "Bình Tân", title: t(menuPages[zoom - 1]) })}
          width={1273} height={1800} unoptimized />
      </dialog>
    </section>
  );
}
