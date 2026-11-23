"use client";

import { useActionState } from "react";
import { retryBookingEmail } from "@/app/admin/actions";
import type { EmailStatus } from "@/lib/booking";

export default function BookingEmailStatus({ id, status }: { id: string; status: EmailStatus }) {
  const [error, action, pending] = useActionState(retryBookingEmail, "");
  return (
    <div className="request-email">
      <p>{status === "sent" ? "Email: Đã gửi thông báo cho chi nhánh" : status === "failed" ? "Email: Gửi thất bại" : "Email: Chưa gửi"}</p>
      {status !== "sent" && <form action={action}>
        <input type="hidden" name="id" value={id} />
        <button className="btn-border" type="submit" disabled={pending}>{pending ? "Đang gửi email…" : "Thử gửi email"}</button>
      </form>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
