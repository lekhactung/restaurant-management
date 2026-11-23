import { bookingHours, type Branch, type BranchId } from "@/data/company";

export const maxGuests = 60;
export const timeSlots = Array.from({ length: (bookingHours.closes - bookingHours.opens) * 2 }, (_, index) => {
  const hour = bookingHours.opens + Math.floor(index / 2);
  return `${String(hour).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}`;
});

export const bookingWeekdays = [
  { value: 1, label: "Thứ Hai" },
  { value: 2, label: "Thứ Ba" },
  { value: 3, label: "Thứ Tư" },
  { value: 4, label: "Thứ Năm" },
  { value: 5, label: "Thứ Sáu" },
  { value: 6, label: "Thứ Bảy" },
  { value: 0, label: "Chủ nhật" },
] as const;

export type BookingHour = { branch_id: BranchId; weekday: number; last_booking_time: string };
export type BookingHoursResult = { error?: string; success?: string };

export function lastBookingTime(hours: BookingHour[], branchId: BranchId, date: string) {
  if (!isBookingDate(date)) return undefined;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return hours.find((hour) => hour.branch_id === branchId && hour.weekday === weekday)?.last_booking_time;
}

export const bookingStatuses = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  declined: "Đã từ chối",
} as const;

export type BookingStatus = keyof typeof bookingStatuses;
export const bookingSources = {
  website: "Website",
  facebook: "Facebook",
  zalo: "Zalo",
  phone: "Điện thoại",
  other: "Nguồn khác",
} as const;
export type BookingSource = keyof typeof bookingSources;
export type EmailStatus = "pending" | "sent" | "failed";
export type Booking = {
  id: string;
  branch_id: BranchId;
  name: string;
  phone: string;
  date: string;
  time: string;
  guests: number;
  notes: string;
  status: BookingStatus;
  source: BookingSource;
  email_status: EmailStatus;
};

export type BookingResult = { error?: string; warning?: string; confirmation?: { reference: string; branch: Branch } };

export function restaurantClock() {
  const timeZone = "Asia/Ho_Chi_Minh";
  const now = new Date();
  return {
    date: now.toLocaleDateString("en-CA", { timeZone }),
    time: now.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }),
  };
}

export function displayDate(date: string) {
  return date.split("-").reverse().join("/");
}

export function isBookingDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "0001-01-01") return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === date;
}

export function bookingCalendarWeek(date: string) {
  const start = new Date(`${date}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const dayAt = (offset: number) => new Date(+start + offset * 86_400_000).toISOString().slice(0, 10);
  return {
    days: Array.from({ length: 7 }, (_, index) => dayAt(index)).filter(isBookingDate),
    previous: dayAt(-7),
    next: dayAt(7),
  };
}
