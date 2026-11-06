"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitBooking } from "@/app/(public)/booking/actions";
import { branches, getBranch } from "@/data/company";
import { displayDate, maxGuests, timeSlots, type restaurantClock } from "@/lib/booking";

export default function BookingForm({ clock, requestId }: {
  clock: ReturnType<typeof restaurantClock>;
  requestId: string;
}) {
  const [result, formAction, pending] = useActionState(submitBooking, {});
  const [details, setDetails] = useState({ branchId: "", name: "", phone: "", date: "", guests: "2", time: "", notes: "" });
  const branch = getBranch(details.branchId);
  const update = (field: keyof typeof details, value: string) => {
    setDetails((current) => ({ ...current, [field]: value }));
  };

  if (result.confirmation) {
    const { branch: bookedBranch, reference } = result.confirmation;
    return (
      <section className="site-wrap receipt-wrap" aria-labelledby="receipt-title" aria-live="polite">
        <div className="summary-card receipt">
          <p className="eyebrow">Chờ xác nhận</p>
          <h2 id="receipt-title" tabIndex={-1} ref={(heading) => { heading?.focus(); }}>Đã gửi yêu cầu đặt bàn</h2>
          <p>Chi nhánh {bookedBranch.name} sẽ liên hệ qua số điện thoại bạn đã cung cấp để xác nhận bàn.</p>
          <p>{bookedBranch.address}</p>
          <p className="receipt-code">Mã yêu cầu <strong>{reference}</strong></p>
          <Link href="/menu" className="btn-primary">Xem thực đơn <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    );
  }

  const slots = timeSlots.filter((slot) => details.date !== clock.date || slot > clock.time);

  return (
    <div className="site-wrap booking-grid">
      <form action={formAction} className="booking-form" aria-label="Yêu cầu đặt bàn">
        <input type="hidden" name="requestId" value={requestId} />
        <label className="field-label">Chi nhánh
          <select className="field-input" name="branchId" required value={details.branchId}
            onChange={(event) => update("branchId", event.target.value)}>
            <option value="">Chọn chi nhánh</option>
            {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <div className="field-grid">
          <label className="field-label">Họ tên
            <input className="field-input" name="name" autoComplete="name" placeholder="Nguyễn Văn A"
              required minLength={2} maxLength={100} value={details.name} onChange={(event) => update("name", event.target.value)} />
          </label>
          <label className="field-label">Số điện thoại
            <input className="field-input" type="tel" name="phone" autoComplete="tel" placeholder="09xx xxx xxx"
              required maxLength={30} value={details.phone} onChange={(event) => update("phone", event.target.value)} />
          </label>
          <label className="field-label">Ngày
            <input className="field-input" type="date" name="date" min={clock.date} required value={details.date}
              onChange={(event) => setDetails({ ...details, date: event.target.value, time: "" })} />
          </label>
          <label className="field-label">Số khách
            <select className="field-input" name="guests" value={details.guests} onChange={(event) => update("guests", event.target.value)}>
              {Array.from({ length: maxGuests }, (_, index) => index + 1).map((guests) => <option key={guests} value={guests}>{guests} người</option>)}
            </select>
          </label>
        </div>

        <fieldset className="slot-field">
          <legend className="field-label">Chọn giờ</legend>
          {!details.date ? <p className="field-hint">Chọn ngày để xem các khung giờ.</p>
            : slots.length === 0 ? <p className="field-hint">Hôm nay đã hết khung giờ đặt bàn. Vui lòng chọn ngày khác.</p>
            : <div className="slot-list">
              {slots.map((slot) => (
                <label className="slot" key={slot}>
                  <input type="radio" name="time" value={slot} required checked={details.time === slot}
                    onChange={() => update("time", slot)} />
                  <span>{slot}</span>
                </label>
              ))}
            </div>}
        </fieldset>

        <label className="field-label">Ghi chú <span className="field-optional">(không bắt buộc)</span>
          <textarea className="field-input" name="notes" rows={3} maxLength={500}
            placeholder="Dị ứng, sinh nhật, ghế trẻ em…" value={details.notes} onChange={(event) => update("notes", event.target.value)} />
        </label>
        {result.error && <p className="form-error" role="alert">{result.error}</p>}
        <button className="btn-primary submit-button" type="submit" disabled={pending || !branch || !details.time}>
          {pending ? "Đang gửi yêu cầu…" : "Gửi yêu cầu đặt bàn"}
        </button>
      </form>

      <aside className="summary-card" aria-labelledby="summary-title">
        <p className="eyebrow">Liu Shan Men</p>
        <h2 id="summary-title">Thông tin đặt bàn</h2>
        <dl>
          <div><dt>Chi nhánh</dt><dd>{branch ? <>{branch.name}<br />{branch.address}</> : "Chưa chọn"}</dd></div>
          <div><dt>Ngày</dt><dd>{details.date ? displayDate(details.date) : "Chưa chọn"}</dd></div>
          <div><dt>Giờ</dt><dd>{details.time || "Chưa chọn"}</dd></div>
          <div><dt>Số khách</dt><dd>{details.guests} người</dd></div>
        </dl>
        <p className="summary-note">Sau khi nhận yêu cầu, nhà hàng sẽ liên hệ qua số điện thoại bạn cung cấp để xác nhận bàn.</p>
      </aside>
    </div>
  );
}
