"use client";

import { useI18n } from "@/components/LanguageProvider";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitBooking } from "@/app/(public)/booking/actions";
import { createAdminBooking } from "@/app/admin/actions";
import { branches, getBranch, type Branch, type BranchId } from "@/data/company";
import { bookingSources, lastBookingTime, maxGuests, timeSlots, type BookingHour, type restaurantClock } from "@/lib/booking";
import { formatDate } from "@/lib/i18n";

export default function BookingForm({ clock, requestId, hours, adminBranch, initialBranchId, canChooseBranch = false }: {
  clock: ReturnType<typeof restaurantClock>;
  requestId: string;
  hours: BookingHour[];
  adminBranch?: Branch;
  initialBranchId?: BranchId;
  canChooseBranch?: boolean;
}) {
  const { t, locale } = useI18n();
  const [result, formAction, pending] = useActionState(adminBranch ? createAdminBooking : submitBooking, {});
  const [details, setDetails] = useState({ branchId: adminBranch?.id ?? initialBranchId ?? "", name: "", phone: "", date: "", guests: "2", time: "", notes: "" });
  const branch = getBranch(details.branchId);
  const update = (field: keyof typeof details, value: string) => {
    setDetails((current) => ({ ...current, [field]: value }));
  };

  if (result.confirmation) {
    const { branch: bookedBranch, reference } = result.confirmation;
    return (
      <section className={adminBranch ? "admin-receipt" : "site-wrap receipt-wrap"} aria-labelledby="receipt-title" aria-live="polite">
        <div className="summary-card receipt">
          <p className="eyebrow">{t("Chờ xác nhận")}</p>
          <h2 id="receipt-title" tabIndex={-1} ref={(heading) => { heading?.focus(); }}>{adminBranch ? t("Đã tạo đặt bàn") : t("Đã gửi yêu cầu đặt bàn")}</h2>
          <p>{t(adminBranch ? "Đã lưu yêu cầu cho chi nhánh {branch}. Vui lòng liên hệ khách để xác nhận bàn." : "Chi nhánh {branch} sẽ liên hệ qua số điện thoại bạn đã cung cấp để xác nhận bàn.", { branch: bookedBranch.name })}</p>
          <p>{bookedBranch.address}</p>
          <p className="receipt-code">{t("Mã yêu cầu")} <strong>{reference}</strong></p>
          {adminBranch ? <>
            {result.warning ? <p className="form-error" role="alert">{result.warning}</p> : <p>{t("Email thông báo đã được gửi cho chi nhánh.")}</p>}
            {/* A fresh page gives the next booking a new request ID and clears the receipt. */}
            <a href="/admin?date=all" className="btn-primary">{t("Tạo đặt bàn khác")}</a>
          </> : <Link href={`/menu?branch=${bookedBranch.id}`} className="btn-primary">{t("Xem thực đơn")} <span aria-hidden="true">→</span></Link>}
        </div>
      </section>
    );
  }

  const cutoff = branch ? lastBookingTime(hours, branch.id, details.date) : undefined;
  const slots = timeSlots.filter((slot) => cutoff && slot <= cutoff && (details.date !== clock.date || slot > clock.time));

  return (
    <div className={adminBranch ? "admin-booking-form" : "site-wrap booking-grid"}>
      <form action={formAction} className="booking-form" aria-label={t("Yêu cầu đặt bàn")}>
        <input type="hidden" name="requestId" value={requestId} />
        {adminBranch && <>
          <p className="field-hint">{canChooseBranch ? t("Chọn chi nhánh nhận đặt bàn bên dưới.") : t("Tạo yêu cầu cho chi nhánh {branch}.", { branch: adminBranch.name })} {t("Yêu cầu mới có trạng thái Chờ xác nhận.")}</p>
          <label className="field-label">{t("Nguồn nhận đặt bàn")}
            <select className="field-input" name="source" required defaultValue="">
              <option value="" disabled>{t("Chọn nguồn")}</option>
              {Object.entries(bookingSources).filter(([value]) => value !== "website").map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
        </>}
        {(!adminBranch || canChooseBranch) && <label className="field-label">{t("Chi nhánh")}
          <select className="field-input" name="branchId" required value={details.branchId}
            onChange={(event) => setDetails({ ...details, branchId: event.target.value, time: "" })}>
            <option value="">{t("Chọn chi nhánh")}</option>
            {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>}
        <div className="field-grid">
          <label className="field-label">{t("Họ tên")}
            <input className="field-input" name="name" autoComplete="name" placeholder={t("Nguyễn Văn A")}
              required minLength={2} maxLength={100} value={details.name} onChange={(event) => update("name", event.target.value)} />
          </label>
          <label className="field-label">{t("Số điện thoại")}
            <input className="field-input" type="tel" name="phone" autoComplete="tel" placeholder="09xx xxx xxx"
              required maxLength={30} value={details.phone} onChange={(event) => update("phone", event.target.value)} />
          </label>
          <label className="field-label">{t("Ngày")}
            <input className="field-input" type="date" name="date" min={clock.date} required value={details.date}
              onChange={(event) => setDetails({ ...details, date: event.target.value, time: "" })} />
          </label>
          <label className="field-label">{t("Số khách")}
            <input className="field-input" type="number" name="guests" inputMode="numeric" required min={1} max={maxGuests} step={1}
              value={details.guests} onChange={(event) => update("guests", event.target.value)} />
          </label>
        </div>

        <fieldset className="slot-field">
          <legend className="field-label">{t("Chọn giờ")}</legend>
          {!branch || !details.date ? <p className="field-hint">{t("Chọn chi nhánh và ngày để xem các khung giờ.")}</p>
            : !cutoff ? <p className="field-hint">{t("Chưa có giờ nhận đặt bàn cho ngày này. Vui lòng thử lại sau.")}</p>
            : slots.length === 0 ? <p className="field-hint">{t("Hôm nay đã hết khung giờ đặt bàn. Vui lòng chọn ngày khác.")}</p>
            : <div className="slot-list">
              {slots.map((slot) => (
                <label className="slot" key={slot}>
                  <input type="radio" name="time" value={slot} required checked={details.time === slot}
                    onChange={() => update("time", slot)} />
                  <span>{slot}</span>
                </label>
              ))}
            </div>}
          {cutoff && <p className="field-hint">{t("Chi nhánh nhận đặt bàn đến {time} vào ngày đã chọn.", { time: cutoff })}</p>}
        </fieldset>

        <label className="field-label">{t("Ghi chú")} <span className="field-optional">{t("(không bắt buộc)")}</span>
          <textarea className="field-input" name="notes" rows={3} maxLength={500}
            placeholder={t("Dị ứng, sinh nhật, ghế trẻ em…")} value={details.notes} onChange={(event) => update("notes", event.target.value)} />
        </label>
        {result.error && <p className="form-error" role="alert">{result.error}</p>}
        <button className="btn-primary submit-button" type="submit" disabled={pending || !branch || !slots.includes(details.time)}>
          {pending ? t("Đang gửi yêu cầu…") : adminBranch ? t("Tạo đặt bàn và gửi email") : t("Gửi yêu cầu đặt bàn")}
        </button>
      </form>

      {!adminBranch && <aside className="summary-card" aria-labelledby="summary-title">
        <p className="eyebrow">Liu Shan Men</p>
        <h2 id="summary-title">{t("Thông tin đặt bàn")}</h2>
        <dl>
          <div><dt>{t("Chi nhánh")}</dt><dd>{branch ? <>{branch.name}<br />{branch.address}</> : t("Chưa chọn")}</dd></div>
          <div><dt>{t("Ngày")}</dt><dd>{details.date ? formatDate(details.date, locale) : t("Chưa chọn")}</dd></div>
          <div><dt>{t("Giờ")}</dt><dd>{details.time || t("Chưa chọn")}</dd></div>
          <div><dt>{t("Số khách")}</dt><dd>{t("{count} người", { count: details.guests })}</dd></div>
        </dl>
        {branch && <Link href={`/menu?branch=${branch.id}`} className="text-link">{t("Xem menu {branch}", { branch: branch.name })} <span aria-hidden="true">→</span></Link>}
        <p className="summary-note">{t("Sau khi nhận yêu cầu, nhà hàng sẽ liên hệ qua số điện thoại bạn cung cấp để xác nhận bàn.")}</p>
      </aside>}
    </div>
  );
}
