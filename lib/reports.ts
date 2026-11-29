import { bookingCalendarWeek, isBookingDate, restaurantClock, type BookingStatus } from "@/lib/booking";
import type { FeedbackStatus, FeedbackTicket } from "@/lib/feedback";

export type BookingTotals = Record<BookingStatus | "total" | "guests", number>;
export type AdminReport = {
  bookings: BookingTotals;
  days: (BookingTotals & { date: string })[];
  feedback: Record<FeedbackStatus | "total", number>;
  tickets: FeedbackTicket[];
};

export function reportDateRange(start: unknown, end: unknown, today = restaurantClock().date) {
  const week = bookingCalendarWeek(today).days;
  const from = start === undefined || start === "" ? week[0] : start;
  const to = end === undefined || end === "" ? week[6] : end;
  return { start: typeof from === "string" ? from : "", end: typeof to === "string" ? to : "",
    valid: isBookingDate(from) && isBookingDate(to) && from <= to };
}
