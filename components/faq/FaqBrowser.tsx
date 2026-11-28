"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { askCustomerChat, type CustomerChatResult } from "@/app/(public)/chat-actions";
import { useI18n } from "@/components/LanguageProvider";
import { ragQuestionGroups } from "@/data/rag-questions";
import styles from "./FaqBrowser.module.css";

const groups = [...ragQuestionGroups].sort((a, b) => Number(b.id === "popular") - Number(a.id === "popular"));
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
type FaqAnswer = CustomerChatResult & { pending?: boolean };

export default function FaqBrowser() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [answers, setAnswers] = useState<Record<string, FaqAnswer>>({});
  const pending = useRef(new Set<string>());
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const visibleGroups = groups
    .filter(group => !topic || group.id === topic)
    .map(group => ({ ...group, questions: group.questions.filter(({ question }) => {
      const text = normalize(`${group.label} ${t(group.label)} ${question}`);
      return terms.every(term => text.includes(term));
    }) }))
    .filter(group => group.questions.length);
  const count = visibleGroups.reduce((total, group) => total + group.questions.length, 0);

  async function loadAnswer(question: string) {
    if (answers[question]?.answer || pending.current.has(question)) return;
    pending.current.add(question);
    setAnswers(previous => ({ ...previous, [question]: { pending: true } }));
    try {
      const result = await askCustomerChat(question);
      setAnswers(previous => ({ ...previous, [question]: result }));
    } catch {
      setAnswers(previous => ({ ...previous, [question]: { error: "Chưa gửi được câu hỏi. Vui lòng thử lại sau." } }));
    } finally {
      pending.current.delete(question);
    }
  }

  return <div className={`site-wrap ${styles.layout}`}>
    <div className={styles.filters}>
      <label className="field-label" htmlFor="faq-search">{t("Tìm câu hỏi")}
        <input className="field-input" id="faq-search" type="search" placeholder={t("Ví dụ: hóa đơn, đặt cọc, trẻ em…")} value={query} onChange={event => setQuery(event.target.value)} aria-controls="faq-results" />
      </label>
      <label className="field-label" htmlFor="faq-topic">{t("Chủ đề")}
        <select className="field-input" id="faq-topic" value={topic} onChange={event => setTopic(event.target.value)} aria-controls="faq-results">
          <option value="">{t("Tất cả chủ đề")}</option>
          {groups.map(group => <option key={group.id} value={group.id}>{t(group.label)} ({group.questions.length})</option>)}
        </select>
      </label>
    </div>
    <p className={styles.count} role="status">{t("{count} câu hỏi", { count })}</p>
    <div id="faq-results" className={styles.groups}>
      {visibleGroups.map(group => <section key={group.id} aria-labelledby={`faq-${group.id}`}>
        <div className={styles.groupHeading}>
          <h2 id={`faq-${group.id}`}>{t(group.label)}</h2>
          <span>{t("{count} câu hỏi", { count: group.questions.length })}</span>
        </div>
        <div className={styles.questions}>
          {group.questions.map(({ question }) => {
            const result = answers[question];
            return <details key={question} className={styles.question} onToggle={event => {
              if (event.currentTarget.open) void loadAnswer(question);
            }}>
              <summary><span lang="vi">{question}</span><span className={styles.indicator} aria-hidden="true">+</span></summary>
              <div className={styles.answer} aria-live="polite" aria-busy={result?.pending ?? false}>
                {result?.pending && <p role="status">{t("Đang trả lời…")}</p>}
                {result?.answer && <p>{result.answer.split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : part)}</p>}
                {result?.error && <>
                  <p role="alert">{t(result.error)}</p>
                  <button type="button" className="btn-border" onClick={() => void loadAnswer(question)}>{t("Thử lại")}</button>
                </>}
              </div>
            </details>;
          })}
        </div>
      </section>)}
      {!count && <div className={styles.empty}>
        <h2>{t("Chưa tìm thấy câu hỏi phù hợp")}</h2>
        <p>{t("Thử từ khóa khác hoặc xem tất cả chủ đề.")}</p>
        <button type="button" className="btn-border" onClick={() => { setQuery(""); setTopic(""); }}>{t("Xem tất cả câu hỏi")}</button>
      </div>}
    </div>
    <aside className={styles.support}>
      <div>
        <h2>{t("Bạn cần hỗ trợ thêm?")}</h2>
        <p>{t("Liên hệ chi nhánh để được tư vấn hoặc gửi yêu cầu đặt bàn cho bữa lẩu sắp tới.")}</p>
      </div>
      <div className="button-row">
        <Link className="btn-border" href="/#lien-he">{t("Liên hệ")}</Link>
        <Link className="btn-primary" href="/booking">{t("Đặt bàn")}</Link>
      </div>
    </aside>
  </div>;
}
