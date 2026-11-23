import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import PageBanner from "@/components/layout/PageBanner";
import AdminLogin from "@/components/booking/AdminLogin";
import BookingForm from "@/components/booking/BookingForm";
import BookingEmailStatus from "@/components/booking/BookingEmailStatus";
import { getAdminAccess } from "@/lib/admin-session";
import { branches, getBranch } from "@/data/company";
import { bookingCalendarWeek, bookingSources, bookingStatuses, displayDate, isBookingDate, restaurantClock, type Booking, type BookingStatus } from "@/lib/booking";
import { getBookingDashboard, getBookingDayCounts, getBookingHours } from "@/lib/db";
import { reviewBooking } from "./actions";

export const metadata: Metadata = {
  title: "Quản trị đặt bàn",
  robots: { index: false, follow: false },
};

const filters = [
  { label: "Tất cả", value: "" },
  { label: bookingStatuses.pending, value: "pending" },
  { label: bookingStatuses.confirmed, value: "confirmed" },
  { label: bookingStatuses.declined, value: "declined" },
];

type AdminProps = { searchParams: Promise<{ status?: string | string[]; date?: string | string[]; branch?: string | string[] }> };

async function AdminContent({ searchParams }: AdminProps) {
  await connection();
  const access = await getAdminAccess();
  if (!access) return <AdminLogin />;

  const { status, date, branch: branchId } = await searchParams;
  const branch = access.isMaster ? getBranch(branchId) : access.branch;
  const branchQuery = access.isMaster ? { branch: branch?.id ?? "all" } : {};
  const active = filters.find((filter) => filter.value === status)?.value ?? "";
  const today = restaurantClock().date;
  const selectedDate = isBookingDate(date) ? date : today;
  const week = bookingCalendarWeek(selectedDate);
  const [{ counts, bookings }, dayCounts, hours] = await Promise.all([
    getBookingDashboard(branch?.id ?? null, active as BookingStatus | "", selectedDate),
    getBookingDayCounts(branch?.id ?? null, week.days),
    getBookingHours(access.isMaster ? undefined : access.branch.id),
  ]);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <>
      <p className="admin-branch"><strong>{access.isMaster ? "Master admin · " : ""}{branch ? `Chi nhánh ${branch.name}` : "Tất cả chi nhánh"}</strong>{branch?.address}</p>
      {access.isMaster && <nav className="filter-list admin-branch-filter" aria-label="Chi nhánh">
        {[{ id: "all", name: "Tất cả chi nhánh" }, ...branches].map(({ id, name }) => (
          <Link key={id} href={{ pathname: "/admin", query: { branch: id, date: selectedDate, ...(active ? { status: active } : {}) } }}
            className="filter-button" aria-current={(branch?.id ?? "all") === id ? "page" : undefined} prefetch={false}>{name}</Link>
        ))}
      </nav>}
      <details className="admin-create summary-card">
        <summary>Tạo đặt bàn từ nguồn khác</summary>
        <BookingForm clock={restaurantClock()} requestId={randomUUID()} hours={hours} adminBranch={branch ?? access.branch} canChooseBranch={access.isMaster} />
      </details>
      <section className="admin-calendar" aria-labelledby="booking-date-title">
        <div className="admin-calendar-heading">
          <h2 id="booking-date-title">Lịch đặt bàn <span>{selectedDate.slice(5, 7)}/{selectedDate.slice(0, 4)}</span></h2>
          <nav className="button-row" aria-label="Chuyển tuần">
            {[
              { label: "Tuần trước", date: week.previous },
              { label: "Hôm nay", date: today },
              { label: "Tuần sau", date: week.next },
            ].filter((item) => isBookingDate(item.date)).map((item) => (
              <Link key={item.label} href={{ pathname: "/admin", query: { ...branchQuery, date: item.date, ...(active ? { status: active } : {}) } }}
                className="btn-border" prefetch={false} scroll={false}>{item.label}</Link>
            ))}
          </nav>
        </div>
        <nav className="admin-day-list" aria-label="Ngày đặt bàn">
          {week.days.map((day) => (
            <Link key={day} href={{ pathname: "/admin", query: { ...branchQuery, date: day, ...(active ? { status: active } : {}) } }}
              className="admin-day" aria-current={day === selectedDate ? "date" : undefined}
              data-has-bookings={dayCounts[day] > 0 || undefined}
              aria-label={`${displayDate(day)}${day === today ? ", hôm nay" : ""}, ${dayCounts[day]} yêu cầu đặt bàn`} prefetch={false} scroll={false}>
              <span>{new Date(`${day}T00:00:00Z`).toLocaleDateString("vi-VN", { weekday: "short", timeZone: "UTC" })}</span>
              <time dateTime={day}>{day.slice(8)}</time>
              <span>Th. {Number(day.slice(5, 7))}</span>
              <span className="admin-day-count" title={`${dayCounts[day]} yêu cầu đặt bàn`}>{dayCounts[day]}</span>
            </Link>
          ))}
        </nav>
        <p className="admin-calendar-summary">{total} yêu cầu đặt bàn ngày {displayDate(selectedDate)}.</p>
      </section>
      <div className="admin-toolbar">
        <nav className="filter-list" aria-label="Trạng thái yêu cầu">
          {filters.map(({ label, value }) => (
            <Link key={value} href={{ pathname: "/admin", query: { ...branchQuery, date: selectedDate, ...(value ? { status: value } : {}) } }} prefetch={false}
              className="filter-button" aria-current={active === value ? "page" : undefined}>
              {label} <span>{value ? counts[value as BookingStatus] ?? 0 : total}</span>
            </Link>
          ))}
        </nav>
      </div>

      {bookings.length ? (
        <ul className="request-list" aria-label="Danh sách yêu cầu">
          {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
        </ul>
      ) : (
        <div className="summary-card admin-empty">
          <h2>Chưa có yêu cầu {active ? bookingStatuses[active as BookingStatus].toLowerCase() : "đặt bàn"}</h2>
          <p>Không có yêu cầu phù hợp cho ngày {displayDate(selectedDate)}. Chọn ngày khác trong lịch để xem đặt bàn.</p>
        </div>
      )}
    </>
  );
}

function BookingCard({ booking }: { booking: Booking }) {
  return (
    <li className="request-card">
      <div className="request-top">
        <h2>{booking.name}</h2>
        <span className={`status-tag ${booking.status}`}>{bookingStatuses[booking.status]}</span>
      </div>
      <dl className="request-details">
        <div><dt>Chi nhánh</dt><dd>{getBranch(booking.branch_id)?.name}</dd></div>
        <div><dt>Ngày và giờ</dt><dd>{displayDate(booking.date)} · {booking.time}</dd></div>
        <div><dt>Số khách</dt><dd>{booking.guests} người</dd></div>
        <div><dt>Điện thoại</dt><dd><a href={`tel:${booking.phone}`}>{booking.phone}</a></dd></div>
        <div><dt>Nguồn</dt><dd>{bookingSources[booking.source]}</dd></div>
      </dl>
      {booking.notes && <p className="request-note"><strong>Ghi chú</strong> {booking.notes}</p>}
      <BookingEmailStatus id={booking.id} status={booking.email_status} />
      <div className="request-bottom">
        <p>Mã yêu cầu <span>{booking.id}</span></p>
        {booking.status === "pending" && (
          <form action={reviewBooking} className="button-row">
            <input type="hidden" name="id" value={booking.id} />
            <button className="btn-border" name="status" value="declined" type="submit">Từ chối</button>
            <button className="btn-primary" name="status" value="confirmed" type="submit">Xác nhận</button>
          </form>
        )}
      </div>
    </li>
  );
}

export default function AdminPage(props: AdminProps) {
  return (
    <>
      <PageBanner eyebrow="Khu vực quản trị" title="Tiếp nhận đặt bàn">
        <p>Xem yêu cầu, liên hệ khách và cập nhật trạng thái đặt bàn.</p>
      </PageBanner>
      <section className="site-wrap admin-content" aria-label="Quản lý yêu cầu đặt bàn">
        <Suspense fallback={<p className="loading-text">Đang tải trang quản trị…</p>}>
          <AdminContent searchParams={props.searchParams} />
        </Suspense>
      </section>
    </>
  );
}
