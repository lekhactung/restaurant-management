"use client";

import { useActionState } from "react";
import { updateFeedbackStatus } from "@/app/admin/feedback/actions";
import { useI18n } from "@/components/LanguageProvider";
import { feedbackReference, feedbackStatuses, type FeedbackStatus } from "@/lib/feedback";

export default function FeedbackStatusForm({ id, status, ticketNumber }: { id: string; status: FeedbackStatus; ticketNumber: number }) {
  const { t } = useI18n();
  const [result, formAction, pending] = useActionState(updateFeedbackStatus, {});
  return <form action={formAction} className="feedback-status-form" aria-label={`${t("Cập nhật trạng thái")} ${feedbackReference(ticketNumber)}`}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="previousStatus" value={status} />
    <div className="button-row">
      <label className="field-label">{t("Trạng thái xử lý")}
        <select key={status} className="field-input" name="status" defaultValue={status} required disabled={pending}>
          {Object.entries(feedbackStatuses).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        </select>
      </label>
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? t("Đang lưu…") : t("Cập nhật trạng thái")}</button>
    </div>
    {result.error && <p className="form-error" role="alert">{result.error}</p>}
    {result.success && <p className="form-success" role="status">{result.success}</p>}
  </form>;
}
