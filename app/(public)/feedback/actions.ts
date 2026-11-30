"use server";

import { revalidatePath } from "next/cache";
import { getBranch } from "@/data/company";
import { isBookingDate, restaurantClock } from "@/lib/booking";
import { databaseRequest } from "@/lib/db";
import type { FeedbackResult } from "@/lib/feedback";
import { getI18n } from "@/lib/locale";
import { checkRateLimit } from "@/lib/rate-limit";

export async function submitFeedback(_previous: FeedbackResult, form: FormData): Promise<FeedbackResult> {
  const { t, locale } = await getI18n();
  const id = String(form.get("requestId") ?? "");
  const branch = getBranch(form.get("branchId"));
  const diningAt = String(form.get("diningAt") ?? "");
  const phoneInput = String(form.get("customerPhone") ?? "").trim();
  const customerPhone = phoneInput.replace(/[\s().-]/g, "");
  const staffName = String(form.get("staffName") ?? "").trim();
  const content = String(form.get("content") ?? "").trim();
  const now = restaurantClock();

  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return { error: t("Vui lòng tải lại trang rồi gửi yêu cầu.") };
  if (!branch) return { error: t("Vui lòng chọn chi nhánh dùng bữa.") };
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(diningAt)
    || !isBookingDate(diningAt.slice(0, 10)) || diningAt > `${now.date}T${now.time}`) {
    return { error: t("Vui lòng chọn thời gian dùng bữa hợp lệ, không ở tương lai.") };
  }
  if (phoneInput && !/^\+?\d{9,15}$/.test(customerPhone)) return { error: t("Vui lòng nhập số điện thoại hợp lệ.") };
  if (staffName.length > 100) return { error: t("Tên nhân viên tối đa 100 ký tự.") };
  if (!content || content.length > 5000) return { error: t("Vui lòng nhập nội dung từ 1 đến 5.000 ký tự.") };

  try {
    const blocked = await checkRateLimit("feedback", { locale });
    if (blocked) return { error: blocked };
    const [created] = await databaseRequest<{ ticket_number: number }[]>("feedback_tickets", { on_conflict: "id", select: "ticket_number" }, {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ id, branch_id: branch.id, dining_at: `${diningAt}:00+07:00`, customer_phone: customerPhone, staff_name: staffName, content }),
    });
    // A retry after a lost response returns the same ticket without overwriting it.
    const saved = created ?? (await databaseRequest<{ ticket_number: number }[]>("feedback_tickets", {
      id: `eq.${id}`, branch_id: `eq.${branch.id}`, select: "ticket_number", limit: "1",
    }))[0];
    if (!saved) throw new Error("Feedback ticket could not be read after submission.");
    revalidatePath("/admin/feedback");
    revalidatePath("/admin/reports");
    return { ticketNumber: saved.ticket_number };
  } catch (error) {
    console.error("Feedback storage error", error);
    return { error: t("Chưa gửi được phản hồi. Vui lòng thử lại sau.") };
  }
}
