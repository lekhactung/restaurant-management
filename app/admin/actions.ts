"use server";

import { getI18n } from "@/lib/locale";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authenticateAdmin, endAdminSession, startAdminSession } from "@/lib/admin-session";
import { getAdminActionAccess } from "@/lib/admin-action-access";
import { checkRateLimit } from "@/lib/rate-limit";
import { getBranch } from "@/data/company";
import { bookingSources, bookingWeekdays, timeSlots, type Booking, type BookingHoursResult, type BookingResult, type BookingSource } from "@/lib/booking";
import { notifyBooking } from "@/lib/booking-email";
import { createBooking } from "@/lib/create-booking";
import { databaseRequest } from "@/lib/db";

export async function signIn(_previous: string, form: FormData) {
  const { t, locale } = await getI18n();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!/^[a-z0-9][a-z0-9._@-]{1,63}$/.test(username) || password.length < 24 || password.length > 128) {
    return t("Tên đăng nhập hoặc mật khẩu không đúng.");
  }
  try {
    const blocked = await checkRateLimit("login", { locale, username });
    if (blocked) return blocked;
    const account = await authenticateAdmin(username, password);
    if (!account) return t("Tên đăng nhập hoặc mật khẩu không đúng.");
    await startAdminSession(account);
  } catch (error) {
    console.error("Admin session storage error", error);
    return t("Chưa thể đăng nhập. Vui lòng thử lại sau.");
  }
  redirect("/admin");
}

export async function signOut() {
  await endAdminSession();
  redirect("/admin");
}

export async function createAdminBooking(_previous: BookingResult, form: FormData): Promise<BookingResult> {
  const { t, locale } = await getI18n();
  try {
    const { access, error } = await getAdminActionAccess(locale);
    if (!access) return { error };
    const branch = access.isMaster ? getBranch(form.get("branchId")) : access.branch;
    if (!branch) return { error: t("Vui lòng chọn chi nhánh đặt bàn.") };
    const source = String(form.get("source") ?? "");
    if (source === "website" || !Object.hasOwn(bookingSources, source)) {
      return { error: t("Vui lòng chọn nguồn nhận đặt bàn.") };
    }
    const result = await createBooking(form, branch, source as BookingSource, locale);
    if (result.confirmation) revalidatePath("/admin");
    return result;
  } catch {
    return { error: t("Chưa tạo được đặt bàn. Vui lòng thử lại sau.") };
  }
}

export async function retryBookingEmail(_previous: string, form: FormData): Promise<string> {
  const { t, locale } = await getI18n();
  try {
    const { access, error } = await getAdminActionAccess(locale);
    if (!access) return error;
    const id = String(form.get("id") ?? "");
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return t("Mã yêu cầu không hợp lệ.");
    const query: Record<string, string> = { id: `eq.${id}`, select: "*", limit: "1" };
    if (!access.isMaster) query.branch_id = `eq.${access.branch.id}`;
    const [booking] = await databaseRequest<Booking[]>("bookings", query);
    if (!booking) return t("Không tìm thấy yêu cầu của chi nhánh.");
    const sent = await notifyBooking(booking);
    revalidatePath("/admin");
    return sent ? "" : t("Chưa gửi được email. Vui lòng kiểm tra cấu hình email hoặc thử lại sau.");
  } catch {
    return t("Chưa gửi được email. Vui lòng thử lại sau.");
  }
}

export async function saveBookingHours(_previous: BookingHoursResult, form: FormData): Promise<BookingHoursResult> {
  const { t, locale } = await getI18n();
  try {
    const { access, error } = await getAdminActionAccess(locale);
    if (!access) return { error };
    const branch = getBranch(form.get("branchId"));
    if (!branch || (!access.isMaster && branch.id !== access.branch.id)) {
      return { error: t("Bạn không có quyền chỉnh giờ nhận đặt bàn của chi nhánh này.") };
    }
    const hours = bookingWeekdays.map(({ value }) => ({
      branch_id: branch.id, weekday: value, last_booking_time: String(form.get(`cutoff.${value}`) ?? ""),
    }));
    if (hours.some((hour) => !timeSlots.includes(hour.last_booking_time))) {
      return { error: t("Vui lòng nhập đủ giờ cho 7 ngày, từ {first} đến {last}, cách nhau 30 phút.", { first: timeSlots[0], last: timeSlots.at(-1)! }) };
    }
    await databaseRequest("branch_booking_hours", { on_conflict: "branch_id,weekday" }, {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(hours),
    });
    revalidatePath("/admin/settings");
    revalidatePath("/admin");
    revalidatePath("/booking");
    return { success: t("Đã lưu giờ nhận đặt bàn cho chi nhánh {branch}.", { branch: branch.name }) };
  } catch {
    return { error: t("Chưa lưu được giờ nhận đặt bàn. Vui lòng thử lại sau.") };
  }
}

export async function reviewBooking(form: FormData) {
  const { locale } = await getI18n();
  const { access } = await getAdminActionAccess(locale);
  if (!access) redirect("/admin?notice=limited");
  const id = String(form.get("id") ?? "");
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return;
  const status = form.get("status");
  if (status !== "confirmed" && status !== "declined") return;

  const query: Record<string, string> = { id: `eq.${id}`, status: "eq.pending" };
  if (!access.isMaster) query.branch_id = `eq.${access.branch.id}`;
  await databaseRequest("bookings", query, {
    method: "PATCH", body: JSON.stringify({ status }),
  });
  revalidatePath("/admin");
  revalidatePath("/admin/reports");
}
