"use client";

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
  const [groupIndex, setGroupIndex] = useState(0);
  const [start, setStart] = useState(initialPage % 2 === 0 ? initialPage - 1 : initialPage);
  const [zoom, setZoom] = useState(initialPage);
  const dialog = useRef<HTMLDialogElement>(null);
  const group = groups[groupIndex];
  const end = Math.min(start + 1, group.to);

  return (
    <section className="site-wrap menu-section" aria-label="Các trang thực đơn">
      <div className="filter-list menu-filters" role="group" aria-label="Nhóm món">
        {groups.map(({ name, from }, index) => (
          <button className="filter-button" key={name} type="button" aria-pressed={groupIndex === index}
            onClick={() => { setGroupIndex(index); setStart(from); }}>
            {name}
          </button>
        ))}
      </div>

      <div className="menu-grid">
        {Array.from({ length: end - start + 1 }, (_, index) => start + index).map((number) => (
          <button key={number} className="menu-sheet" type="button" aria-label={`Phóng to trang ${number} · ${menuPages[number - 1]}`}
            onClick={() => { setZoom(number); dialog.current?.showModal(); }}>
            <Image src={menuImage(number)} alt="" width={1273} height={1800}
              sizes="(max-width: 600px) 92vw, (max-width: 1260px) 45vw, 560px" />
            <span><span>{String(number).padStart(2, "0")} · {menuPages[number - 1]}</span><span aria-hidden="true">⤢</span></span>
          </button>
        ))}
      </div>

      <nav className="menu-pagination" aria-label="Phân trang thực đơn">
        <button className="btn-border" type="button" disabled={start === group.from} onClick={() => setStart(start - 2)}>
          <span aria-hidden="true">← </span>Trước
        </button>
        <p aria-live="polite">Trang {start}{end > start && `–${end}`} / {menuPages.length}</p>
        <button className="btn-border" type="button" disabled={end === group.to} onClick={() => setStart(end + 1)}>
          Tiếp<span aria-hidden="true"> →</span>
        </button>
      </nav>

      <dialog className="menu-dialog" ref={dialog} aria-labelledby="menu-dialog-title"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="dialog-bar">
          <p id="menu-dialog-title">Trang {zoom} · {menuPages[zoom - 1]}</p>
          <button className="btn-border" type="button" onClick={() => dialog.current?.close()}>Đóng <span aria-hidden="true">×</span></button>
        </div>
        <Image src={menuImage(zoom)} alt={`Trang ${zoom} của menu Bình Tân · ${menuPages[zoom - 1]}`}
          width={1273} height={1800} unoptimized />
      </dialog>
    </section>
  );
}
