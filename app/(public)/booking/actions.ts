"use server";

import { getBranch } from "@/data/company";
import type { BookingResult } from "@/lib/booking";
import { createBooking } from "@/lib/create-booking";

export async function submitBooking(_previous: BookingResult, form: FormData): Promise<BookingResult> {
  return createBooking(form, getBranch(form.get("branchId")), "website");
}
