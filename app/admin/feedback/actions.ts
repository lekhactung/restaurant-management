"use server";

import { revalidatePath } from "next/cache";
import { getAdminActionAccess } from "@/lib/admin-action-access";
import { databaseRequest } from "@/lib/db";
import { feedbackStatuses, type FeedbackUpdateResult } from "@/lib/feedback";
import { getI18n } from "@/lib/locale";

export async function updateFeedbackStatus(_previous: FeedbackUpdateResult, form: FormData): Promise<FeedbackUpdateResult> {
  const { t, locale } = await getI18n();
  try {
    const { access, error } = await getAdminActionAccess(locale);
    if (!access) return { error };
    const id = String(form.get("id") ?? "");
    const status = String(form.get("status") ?? "");
    const previousStatus = String(form.get("previousStatus") ?? "");
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
      || !Object.hasOwn(feedbackStatuses, status) || !Object.hasOwn(feedbackStatuses, previousStatus)) {
      return { error: t("Mã ticket hoặc trạng thái không hợp lệ.") };
    }
    const query: Record<string, string> = { id: `eq.${id}`, status: `eq.${previousStatus}`, select: "id" };
    if (!access.isMaster) query.branch_id = `eq.${access.branch.id}`;
    const changed = await databaseRequest<{ id: string }[]>("feedback_tickets", query, {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status }),
    });
    revalidatePath("/admin/feedback");
    revalidatePath("/admin/reports");
    if (!changed.length) return { error: t("Ticket đã thay đổi hoặc không thuộc chi nhánh của bạn. Vui lòng tải lại trang.") };
    return { success: t("Đã cập nhật trạng thái ticket.") };
  } catch {
    return { error: t("Chưa cập nhật được trạng thái. Vui lòng thử lại sau.") };
  }
}
