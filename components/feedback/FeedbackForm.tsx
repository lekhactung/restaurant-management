"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { submitFeedback } from "@/app/(public)/feedback/actions";
import { useI18n } from "@/components/LanguageProvider";
import { branches, getBranch, type BranchId } from "@/data/company";
import { feedbackReference } from "@/lib/feedback";

export default function FeedbackForm({ requestId, latestDiningAt, initialBranchId }: {
  requestId: string;
  latestDiningAt: string;
  initialBranchId?: BranchId;
}) {
  const { t } = useI18n();
  const [result, formAction, pending] = useActionState(submitFeedback, {});
  const [details, setDetails] = useState({ branchId: initialBranchId ?? "", diningAt: "", customerPhone: "", staffName: "", content: "" });
  const branch = getBranch(details.branchId);
  const update = (field: keyof typeof details, value: string) => setDetails(current => ({ ...current, [field]: value }));

  if (result.ticketNumber !== undefined) return (
    <section className="site-wrap receipt-wrap" aria-labelledby="feedback-receipt-title" aria-live="polite">
      <div className="summary-card receipt">
        <p className="eyebrow">{t("Mới tiếp nhận")}</p>
        <h2 id="feedback-receipt-title" tabIndex={-1} ref={heading => { heading?.focus(); }}>{t("Đã tiếp nhận phản hồi")}</h2>
        <p>{t("Cảm ơn bạn đã chia sẻ trải nghiệm. Chi nhánh sẽ tiếp nhận và xử lý phản hồi của bạn.")}</p>
        <p className="receipt-code">{t("Mã ticket")} <strong>{feedbackReference(result.ticketNumber)}</strong></p>
        <Link href="/" className="btn-primary">{t("Về trang chủ")}</Link>
      </div>
    </section>
  );

  return <div className="site-wrap booking-grid feedback-grid">
    <form action={formAction} className="booking-form" aria-label={t("Gửi phản hồi")}>
      <input type="hidden" name="requestId" value={requestId} />
      <label className="field-label">{t("Chi nhánh")}
        <select className="field-input" name="branchId" required value={details.branchId} onChange={event => update("branchId", event.target.value)}>
          <option value="">{t("Chọn chi nhánh")}</option>
          {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="field-label">{t("Thời gian dùng bữa")}
        <input className="field-input" type="datetime-local" name="diningAt" required max={latestDiningAt}
          value={details.diningAt} onChange={event => update("diningAt", event.target.value)} aria-describedby="feedback-time-hint" />
        <span className="field-hint" id="feedback-time-hint">{t("Ngày và giờ dùng bữa theo giờ Việt Nam.")}</span>
      </label>
      <label className="field-label">{t("Số điện thoại")} <span className="field-optional">{t("(không bắt buộc)")}</span>
        <input className="field-input" type="tel" name="customerPhone" autoComplete="tel" maxLength={30}
          value={details.customerPhone} onChange={event => update("customerPhone", event.target.value)} />
      </label>
      <label className="field-label">{t("Tên nhân viên phụ trách")} <span className="field-optional">{t("(không bắt buộc)")}</span>
        <input className="field-input" name="staffName" maxLength={100} value={details.staffName} onChange={event => update("staffName", event.target.value)} />
      </label>
      <label className="field-label">{t("Nội dung")}
        <textarea className="field-input" name="content" required maxLength={5000} rows={7}
          placeholder={t("Chia sẻ phản ánh, đánh giá hoặc góp ý của bạn…")}
          value={details.content} onChange={event => update("content", event.target.value)} />
      </label>
      {result.error && <p className="form-error" role="alert">{result.error}</p>}
      <button className="btn-primary submit-button" type="submit" disabled={pending}>
        {pending ? t("Đang gửi phản hồi…") : t("Gửi phản hồi")}
      </button>
    </form>
    <aside className="summary-card" aria-labelledby="feedback-summary-title">
      <p className="eyebrow">Liu Shan Men</p>
      <h2 id="feedback-summary-title">{t("Lắng nghe trải nghiệm của bạn")}</h2>
      <p className="summary-note">{t("Mỗi phản hồi giúp nhà hàng cải thiện chất lượng món ăn và phục vụ.")}</p>
      {branch && <dl><div><dt>{t("Chi nhánh")}</dt><dd>{branch.name}<br />{branch.address}</dd></div></dl>}
      <p className="summary-note">{t("Sau khi gửi, bạn sẽ nhận được mã ticket để đối chiếu khi liên hệ nhà hàng.")}</p>
    </aside>
  </div>;
}
