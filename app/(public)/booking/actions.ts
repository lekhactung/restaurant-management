"use server";

import { getBranch } from "@/data/company";
import { maxGuests, restaurantClock, timeSlots, type BookingResult } from "@/lib/booking";
import { databaseRequest } from "@/lib/db";

export async function submitBooking(_previous: BookingResult, form: FormData): Promise<BookingResult> {
  const id = String(form.get("requestId") ?? "");
  const branch = getBranch(form.get("branchId"));
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim().replace(/[\s().-]/g, "");
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const guests = Number(form.get("guests"));
  const notes = String(form.get("notes") ?? "").trim();
  const now = restaurantClock();

  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    return { error: "Vui lòng tải lại trang rồi gửi yêu cầu." };
  }
  if (!branch) return { error: "Vui lòng chọn chi nhánh đặt bàn." };
  if (name.length < 2 || name.length > 100 || !/^\+?\d{9,15}$/.test(phone)) {
    return { error: "Vui lòng kiểm tra lại họ tên và số điện thoại." };
  }
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(+parsedDate) || parsedDate.toISOString().slice(0, 10) !== date) {
    return { error: "Vui lòng chọn ngày hợp lệ." };
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > maxGuests || notes.length > 500) {
    return { error: `Vui lòng chọn từ 1–${maxGuests} khách và nhập ghi chú tối đa 500 ký tự.` };
  }

  try {
    const findBranch = async () => {
      const rows = await databaseRequest<{ branch_id: string }[]>("bookings", { id: `eq.${id}`, select: "branch_id", limit: "1" });
      return getBranch(rows[0]?.branch_id);
    };
    const existingBranch = await findBranch();
    if (existingBranch) return { confirmation: { reference: id, branch: existingBranch } };
    if (date < now.date || !timeSlots.includes(time) || (date === now.date && time <= now.time)) {
      return { error: "Vui lòng chọn ngày và khung giờ đặt bàn còn ở tương lai." };
    }

    await databaseRequest("bookings", { on_conflict: "id" }, {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ id, branch_id: branch.id, name, phone, date, time, guests, notes, created_at: Date.now() }),
    });
    const savedBranch = await findBranch();
    if (!savedBranch) throw new Error("Booking branch could not be read after submission.");
    return { confirmation: { reference: id, branch: savedBranch } };
  } catch (error) {
    console.error("Booking storage error", error);
    return { error: "Chưa gửi được yêu cầu. Vui lòng thử lại sau." };
  }
}
