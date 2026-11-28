"use client";

import { useActionState, useRef, useState } from "react";
import { askRag } from "@/app/admin/rag/actions";
import { ragQuestionGroups } from "@/data/rag-questions";
import type { RagResult } from "@/lib/rag";
import { branches } from "@/data/company";
import styles from "./RagPlayground.module.css";

export default function RagPlayground() {
  const [state, action, pending] = useActionState<RagResult, FormData>(askRag, {});
  const [question, setQuestion] = useState("");
  const [groupId, setGroupId] = useState("popular");
  const questionInput = useRef<HTMLTextAreaElement>(null);
  const selectedGroup = ragQuestionGroups.find(group => group.id === groupId) ?? ragQuestionGroups[0];
  return <div className={styles.layout}>
    <div>
      <p className={styles.notice}>Không nêu chi nhánh thì câu trả lời bao gồm cả ba nơi. Nếu nêu tên, câu trả lời tập trung vào chi nhánh được hỏi. Đã có menu và giá riêng cho Tân Bình; món tương ứng dùng chung nguyên liệu nhưng khác định lượng. Có thể hỏi tên tắt như “lẩu tứ xuyên”, “lẩu laksa”. Bạn có thể mở nguồn để đối chiếu.</p>
      <form action={action} className="booking-form">
        <label className="field-label">Câu hỏi
          <textarea ref={questionInput} className="field-input" name="question" rows={4} maxLength={1000} required placeholder="Ví dụ: hotline Bình Tân" value={question} onChange={event => setQuestion(event.target.value)} disabled={pending} />
        </label>
        <button className="btn-primary" type="submit" disabled={pending}>{pending ? "Đang tra cứu…" : "Thử câu hỏi"}</button>
      </form>
      <div aria-live="polite" aria-busy={pending} className={styles.response}>
        {state.error && <p role="alert">{state.error}</p>}
        {state.answer && <>
          <p>{state.branchIds?.length ? <><strong>{branches.filter(branch => state.branchIds?.includes(branch.id)).map(branch => branch.name).join(", ")}</strong> · </> : null}{state.question}</p>
          {state.mode && <p><small>{state.mode === "gemini" ? `Gemini · ${state.model}` : state.mode === "retrieval" ? "Tra cứu trực tiếp từ nguồn" : "Chưa có nguồn phù hợp"}</small></p>}
          {state.notice && <p role="status" className={styles.notice}>{state.notice}</p>}
          <p className={styles.answer}>{state.answer}</p>
          <h2>Nguồn tìm được</h2>
          {state.sources?.length ? state.sources.map(source => <details key={source.id}>
            <summary>{source.title}</summary>
            <p>{source.content}</p>
            <p>{source.source}</p>
            <small>Từ khớp: {source.matchingTerms.join(", ")}</small>
          </details>) : <p>Chưa có nguồn phù hợp cho câu hỏi này.</p>}
        </>}
      </div>
    </div>
    <aside className={styles.examples}>
      <h2>Câu hỏi gợi ý</h2>
      <p>Chọn chủ đề và bấm một câu để điền vào ô hỏi. Bạn có thể sửa trước khi gửi.</p>
      <label className={`field-label ${styles.topic}`}>Chủ đề
        <select className="field-input" value={groupId} onChange={event => setGroupId(event.target.value)} disabled={pending}>
          {ragQuestionGroups.map(group => <option key={group.id} value={group.id}>{group.label} ({group.questions.length})</option>)}
        </select>
      </label>
      <div aria-live="polite" aria-label={selectedGroup.label}>
        {selectedGroup.questions.map(({ question: example }) => <button type="button" disabled={pending} key={example} onClick={() => {
          setQuestion(example);
          questionInput.current?.focus();
        }}>{example}</button>)}
      </div>
    </aside>
  </div>;
}
