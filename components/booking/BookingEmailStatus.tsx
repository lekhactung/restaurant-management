"use client";

import { useI18n } from "@/components/LanguageProvider";

import { useActionState } from "react";
import { retryBookingEmail } from "@/app/admin/actions";
import type { EmailStatus } from "@/lib/booking";

export default function BookingEmailStatus({ id, status }: { id: string; status: EmailStatus }) {
  const { t } = useI18n();
  const [error, action, pending] = useActionState(retryBookingEmail, "");
  return (
    <div className="request-email">
      <p>{status === "sent" ? t("Email: Đã gửi thông báo cho chi nhánh") : status === "failed" ? t("Email: Gửi thất bại") : t("Email: Chưa gửi")}</p>
      {status !== "sent" && <form action={action}>
        <input type="hidden" name="id" value={id} />
        <button className="btn-border" type="submit" disabled={pending}>{pending ? t("Đang gửi email…") : t("Thử gửi email")}</button>
      </form>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
