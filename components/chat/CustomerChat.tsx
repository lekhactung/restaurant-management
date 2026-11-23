"use client";

import { useI18n } from "@/components/LanguageProvider";

import Link from "next/link";
import { useRef } from "react";
import styles from "./CustomerChat.module.css";

const shortcuts = [
  { href: "/menu", label: "Khám phá thực đơn", description: "Chọn vị lẩu và món yêu thích" },
  { href: "/booking", label: "Đặt bàn", description: "Chọn chi nhánh, ngày và giờ" },
  { href: "/#lien-he", label: "Địa chỉ chi nhánh", description: "Thông tin liên hệ và chỉ đường" },
];

export default function CustomerChat() {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);

  function closeChat() {
    dialog.current?.close();
  }

  return (
    <>
      <button
        className={styles.launcher}
        type="button"
        aria-haspopup="dialog"
        aria-controls="customer-chat"
        onClick={() => dialog.current?.showModal()}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 3V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z" transform="translate(1 -1) scale(.95)" />
          <path d="M7 10h10M7 14h6" />
        </svg>
        {t("Hỏi đáp")}
      </button>

      <dialog
        id="customer-chat"
        className={styles.dialog}
        ref={dialog}
        aria-labelledby="customer-chat-title"
        aria-describedby="customer-chat-notice"
        onClick={(event) => { if (event.target === event.currentTarget) closeChat(); }}
      >
        <header className={styles.header}>
          <div>
            <h2 id="customer-chat-title">{t("Hỏi đáp")}</h2>
            <p>Liu Shan Men · Taiwan Hotpot</p>
          </div>
          <button className={styles.close} type="button" aria-label={t("Đóng hỏi đáp")} onClick={closeChat}>
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div className={styles.content}>
          <div className={styles.greeting}>
            <p><strong>{t("Chào bạn, Liu Shan Men đây!")}</strong></p>
            <p>{t("Bạn cần hỗ trợ gì cho bữa lẩu sắp tới? Khám phá nhanh các thông tin bên dưới nhé.")}</p>
          </div>
          <nav className={styles.shortcuts} aria-label={t("Hỗ trợ nhanh")}>
            {shortcuts.map(({ href, label, description }) => (
              <Link key={href} href={href} className={styles.shortcut} onClick={closeChat}>
                <span><strong>{t(label)}</strong><small>{t(description)}</small></span>
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </nav>
        </div>

        <div className={styles.composer}>
          <p id="customer-chat-notice" className={styles.notice}>{t("Chat trực tuyến sắp ra mắt. Trong lúc chờ, bạn có thể dùng các lối tắt bên trên.")}</p>
          <label htmlFor="customer-chat-question" className={styles.label}>{t("Câu hỏi của bạn")}</label>
          <div className={styles.inputRow}>
            <input id="customer-chat-question" type="text" placeholder={t("Chat sẽ sớm sẵn sàng…")} aria-describedby="customer-chat-notice" disabled />
            <button type="button" aria-label={t("Gửi câu hỏi (sắp ra mắt)")} disabled>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />
              </svg>
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
