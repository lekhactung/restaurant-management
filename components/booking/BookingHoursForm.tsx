"use client";

import { useI18n } from "@/components/LanguageProvider";

import { useActionState } from "react";
import { saveBookingHours } from "@/app/admin/actions";
import type { Branch } from "@/data/company";
import { bookingWeekdays, timeSlots, type BookingHour } from "@/lib/booking";

export default function BookingHoursForm({ branch, hours }: { branch: Branch; hours: BookingHour[] }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(saveBookingHours, {});
  return (
    <form action={action} className="summary-card booking-form" aria-label={t("Giờ nhận đặt bàn chi nhánh {branch}", { branch: branch.name })}>
      <input type="hidden" name="branchId" value={branch.id} />
      <div>
        <h2>{t("Chi nhánh {branch}", { branch: branch.name })}</h2>
        <p className="field-hint">{branch.address}</p>
      </div>
      <div className="field-grid">
        {bookingWeekdays.map(({ value, label }) => (
          <label className="field-label" key={value}>{t(label)}
            <input className="field-input" type="time" name={`cutoff.${value}`} required min={timeSlots[0]} max={timeSlots.at(-1)} step={1800}
              defaultValue={hours.find((hour) => hour.branch_id === branch.id && hour.weekday === value)?.last_booking_time ?? ""} />
          </label>
        ))}
      </div>
      <p className="field-hint">{t("Giờ khách đến muộn nhất được nhận đặt bàn. Bao gồm đúng giờ đã nhập; áp dụng theo giờ Việt Nam, theo khung 30 phút. Thay đổi áp dụng cho yêu cầu mới.")}</p>
      {result.error && <p className="form-error" role="alert">{result.error}</p>}
      {result.success && <p className="form-success" role="status">{result.success}</p>}
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? t("Đang lưu…") : t("Lưu giờ nhận đặt bàn")}</button>
    </form>
  );
}
