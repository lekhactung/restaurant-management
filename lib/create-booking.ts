import "server-only";
import { revalidatePath } from "next/cache";
import { getBranch, type Branch } from "@/data/company";
import { isBookingDate, lastBookingTime, maxGuests, restaurantClock, timeSlots, type Booking, type BookingResult, type BookingSource } from "@/lib/booking";
import { notifyBooking } from "@/lib/booking-email";
import { databaseRequest, getBookingHours } from "@/lib/db";
import { createTranslator, type Locale } from "@/lib/i18n";
import { checkRateLimit } from "@/lib/rate-limit";

export async function createBooking(form: FormData, branch: Branch | undefined, source: BookingSource, locale: Locale = "vi"): Promise<BookingResult> {
  const t = createTranslator(locale);
  const id = String(form.get("requestId") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim().replace(/[\s().-]/g, "");
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const guests = Number(form.get("guests"));
  const notes = String(form.get("notes") ?? "").trim();
  const now = restaurantClock();

  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    return { error: t("Vui lòng tải lại trang rồi gửi yêu cầu.") };
  }
  if (!branch) return { error: t("Vui lòng chọn chi nhánh đặt bàn.") };
  if (name.length < 2 || name.length > 100 || !/^\+?\d{9,15}$/.test(phone)) {
    return { error: t("Vui lòng kiểm tra lại họ tên và số điện thoại.") };
  }
  if (!isBookingDate(date)) {
    return { error: t("Vui lòng chọn ngày hợp lệ.") };
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > maxGuests || notes.length > 500) {
    return { error: t("Vui lòng chọn từ 1–{max} khách và nhập ghi chú tối đa 500 ký tự.", { max: maxGuests }) };
  }

  try {
    if (source === "website") {
      const blocked = await checkRateLimit("booking", { locale });
      if (blocked) return { error: blocked };
    }
    const findBooking = async () => {
      const query: Record<string, string> = { id: `eq.${id}`, select: "*", limit: "1" };
      if (source !== "website") query.branch_id = `eq.${branch.id}`;
      const [booking] = await databaseRequest<Booking[]>("bookings", query);
      return booking;
    };
    let saved = await findBooking();
    if (!saved) {
      if (date < now.date || !timeSlots.includes(time) || (date === now.date && time <= now.time)) {
        return { error: t("Vui lòng chọn ngày và khung giờ đặt bàn còn ở tương lai.") };
      }
      const cutoff = lastBookingTime(await getBookingHours(branch.id), branch.id, date);
      if (!cutoff) return { error: t("Chưa tải được giờ nhận đặt bàn của chi nhánh. Vui lòng thử lại sau.") };
      if (time > cutoff) {
        return { error: t("Chi nhánh {branch} chỉ nhận đặt bàn đến {time} vào ngày đã chọn. Vui lòng chọn giờ sớm hơn.", { branch: branch.name, time: cutoff }) };
      }
      await databaseRequest("bookings", { on_conflict: "id" }, {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({ id, branch_id: branch.id, name, phone, date, time, guests, notes, source, created_at: Date.now() }),
      });
      saved = await findBooking();
    }
    const savedBranch = getBranch(saved?.branch_id);
    if (!saved || !savedBranch) throw new Error("Booking could not be read after submission.");
    revalidatePath("/admin/reports");
    const sent = await notifyBooking(saved);
    return {
      confirmation: { reference: saved.id, branch: savedBranch },
      ...(!sent && { warning: t("Đã lưu đặt bàn nhưng chưa gửi được email cho chi nhánh. Vui lòng thử gửi lại trong danh sách yêu cầu.") }),
    };
  } catch (error) {
    console.error("Booking storage error", error);
    return { error: t("Chưa gửi được yêu cầu. Vui lòng thử lại sau.") };
  }
}
