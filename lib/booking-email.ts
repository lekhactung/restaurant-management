import "server-only";
import { getBranch } from "@/data/company";
import { bookingSources, displayDate, type Booking } from "@/lib/booking";
import { databaseRequest } from "@/lib/db";

const recipientVariables = {
  "quan-7": "BOOKING_EMAIL_QUAN_7",
  "binh-tan": "BOOKING_EMAIL_BINH_TAN",
  "tan-binh": "BOOKING_EMAIL_TAN_BINH",
} as const;

export async function notifyBooking(booking: Booking): Promise<boolean> {
  if (booking.email_status === "sent") return true;
  try {
    const branch = getBranch(booking.branch_id);
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.BOOKING_EMAIL_FROM?.trim();
    const to = branch && process.env[recipientVariables[branch.id]]?.trim();
    if (!branch || !apiKey || !from || !to || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) {
      throw new Error("Booking email configuration is missing or invalid.");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `booking/${booking.id}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Đặt bàn mới · Chi nhánh ${branch.name} · ${displayDate(booking.date)} ${booking.time}`,
        text: [
          `Chi nhánh: ${branch.name}`,
          `Địa chỉ: ${branch.address}`,
          `Nguồn: ${bookingSources[booking.source]}`,
          `Khách hàng: ${booking.name}`,
          `Điện thoại: ${booking.phone}`,
          `Ngày: ${displayDate(booking.date)}`,
          `Giờ: ${booking.time}`,
          `Số khách: ${booking.guests}`,
          `Ghi chú: ${booking.notes || "Không có"}`,
          `Mã yêu cầu: ${booking.id}`,
          "Vui lòng vào trang quản trị để liên hệ khách và xử lý yêu cầu.",
        ].join("\n"),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Booking email request failed (HTTP ${response.status}).`);
    }
    const result = await response.json() as { id?: string };
    if (!result.id) throw new Error("Booking email response did not contain a message ID.");
    await databaseRequest("bookings", { id: `eq.${booking.id}`, branch_id: `eq.${booking.branch_id}` }, {
      method: "PATCH", body: JSON.stringify({ email_status: "sent" }),
    });
    return true;
  } catch {
    // Never log upstream responses, customer details or mail credentials.
    console.error("Booking email notification failed; retry from the admin dashboard.");
    try {
      await databaseRequest("bookings", {
        id: `eq.${booking.id}`, branch_id: `eq.${booking.branch_id}`, email_status: "neq.sent",
      }, { method: "PATCH", body: JSON.stringify({ email_status: "failed" }) });
    } catch {
      console.error("Booking email failure status could not be saved.");
    }
    return false;
  }
}
