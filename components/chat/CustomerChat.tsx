"use client";

import { useI18n } from "@/components/LanguageProvider";
import { askCustomerChat } from "@/app/(public)/chat-actions";
import { customerFaqQuestions } from "@/data/chat-faq";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import styles from "./CustomerChat.module.css";

const shortcuts = [
  { href: "/menu", label: "Khám phá thực đơn", description: "Chọn vị lẩu và món yêu thích" },
  { href: "/booking", label: "Đặt bàn", description: "Chọn chi nhánh, ngày và giờ" },
  { href: "/#lien-he", label: "Địa chỉ chi nhánh", description: "Thông tin liên hệ và chỉ đường" },
];

type Message = { role: "user" | "assistant"; text: string };

export default function CustomerChat() {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  const faq = useRef<HTMLDetailsElement>(null);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (dialog.current?.open && content.current) content.current.scrollTop = content.current.scrollHeight;
  }, [messages, pending, error]);

  function closeChat() {
    dialog.current?.close();
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (pending || !submitted) return;
    setError("");
    setQuestion("");
    setMessages(previous => [...previous, { role: "user", text: submitted }]);
    startTransition(async () => {
      try {
        const result = await askCustomerChat(submitted);
        const answer = result.answer;
        if (answer) {
          setMessages(previous => [...previous, { role: "assistant", text: answer }]);
          return;
        }
        setError(result.error || "Chưa gửi được câu hỏi. Vui lòng thử lại sau.");
      } catch {
        setError("Chưa gửi được câu hỏi. Vui lòng thử lại sau.");
      }
      setMessages(previous => previous.slice(0, -1));
      setQuestion(submitted);
    });
  }

  return (
    <>
      <button
        className={styles.launcher}
        type="button"
        aria-haspopup="dialog"
        aria-controls="customer-chat"
        onClick={() => { dialog.current?.showModal(); questionInput.current?.focus(); }}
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
            <p>{t("Trợ lý AI")} · Liu Shan Men</p>
          </div>
          <button className={styles.close} type="button" aria-label={t("Đóng hỏi đáp")} onClick={closeChat}>
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <details className={styles.faq} ref={faq}>
          <summary>{t("FAQ – Câu hỏi thường gặp")}</summary>
          <div className={styles.faqQuestions}>
            <p>{t("Bấm câu hỏi để điền vào ô nhập. Bạn có thể sửa trước khi gửi.")}</p>
            {customerFaqQuestions.map(question => <button key={question} type="button" disabled={pending} onClick={() => {
              setQuestion(t(question));
              if (faq.current) faq.current.open = false;
              questionInput.current?.focus();
            }}>{t(question)}</button>)}
          </div>
        </details>

        <div className={styles.content} ref={content}>
          <div className={styles.greeting}>
            <p><strong>{t("Chào bạn, Liu Shan Men đây!")}</strong></p>
            <p>{t("Bạn có thể hỏi về menu, giá, giờ phục vụ, chính sách và cách sử dụng website.")}</p>
          </div>
          <nav className={styles.shortcuts} aria-label={t("Hỗ trợ nhanh")}>
            {shortcuts.map(({ href, label, description }) => (
              <Link key={href} href={href} className={styles.shortcut} onClick={closeChat}>
                <span><strong>{t(label)}</strong><small>{t(description)}</small></span>
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </nav>
          <div className={styles.messages} role="log" aria-label={t("Nội dung hỏi đáp")} aria-live="polite" aria-relevant="additions">
            {messages.map((message, index) => <div key={index} className={`${styles.message} ${message.role === "user" ? styles.user : styles.assistant}`}>
              <strong className={styles.sender}>{t(message.role === "user" ? "Bạn" : "Trợ lý AI")}</strong>
              <p>{message.text.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) => part.startsWith("**") && part.endsWith("**") ? <strong key={partIndex}>{part.slice(2, -2)}</strong> : part)}</p>
            </div>)}
            {pending && <p className={styles.typing} role="status">{t("Đang trả lời…")}</p>}
          </div>
        </div>

        <form className={styles.composer} onSubmit={submitQuestion} aria-busy={pending}>
          <p id="customer-chat-notice" className={styles.notice}>{t("Không nêu chi nhánh, em sẽ trả lời cho cả ba nơi. Để đặt bàn, bạn vui lòng dùng trang Đặt bàn.")}</p>
          {error && <p className={styles.error} role="alert">{t(error)}</p>}
          <label htmlFor="customer-chat-question" className={styles.label}>{t("Câu hỏi của bạn")}</label>
          <div className={styles.inputRow}>
            <input ref={questionInput} id="customer-chat-question" name="question" type="text" placeholder={t("Ví dụ: lẩu tứ xuyên giá bao nhiêu?")} aria-describedby="customer-chat-notice" value={question} onChange={event => setQuestion(event.target.value)} maxLength={1000} required disabled={pending} />
            <button type="submit" aria-label={t("Gửi câu hỏi")} disabled={pending || !question.trim()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />
              </svg>
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
