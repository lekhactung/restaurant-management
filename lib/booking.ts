import { bookingHours, type Branch } from "@/data/company";

export const maxGuests = 20;
export const timeSlots = Array.from({ length: (bookingHours.closes - bookingHours.opens) * 2 }, (_, index) => {
  const hour = bookingHours.opens + Math.floor(index / 2);
  return `${String(hour).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}`;
});

export const bookingStatuses = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  declined: "Đã từ chối",
} as const;

export type BookingStatus = keyof typeof bookingStatuses;
export type Booking = {
  id: string;
  name: string;
  phone: string;
  date: string;
  time: string;
  guests: number;
  notes: string;
  status: BookingStatus;
};

export type BookingResult = { error?: string; confirmation?: { reference: string; branch: Branch } };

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
