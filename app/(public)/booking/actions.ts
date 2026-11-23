"use server";

import { getBranch } from "@/data/company";
import type { BookingResult } from "@/lib/booking";
import { createBooking } from "@/lib/create-booking";
import { getI18n } from "@/lib/locale";

export async function submitBooking(_previous: BookingResult, form: FormData): Promise<BookingResult> {
  const { locale } = await getI18n();
  return createBooking(form, getBranch(form.get("branchId")), "website", locale);
}
