import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import PageBanner from "@/components/layout/PageBanner";
import AdminLogin from "@/components/booking/AdminLogin";
import BookingForm from "@/components/booking/BookingForm";
import BookingEmailStatus from "@/components/booking/BookingEmailStatus";
import { getAdminPageAccess } from "@/lib/admin-action-access";
import { branches, getBranch } from "@/data/company";
import { bookingCalendarWeek, bookingSources, bookingStatuses, isBookingDate, restaurantClock, type Booking, type BookingStatus } from "@/lib/booking";
import { formatDate, intlLocales } from "@/lib/i18n";
import { getAdminBookingDashboard } from "@/lib/db";
import { reviewBooking } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Quản trị đặt bàn"), robots: { index: false, follow: false } };
}

const filters = [
  { label: "Tất cả", value: "" },
  { label: bookingStatuses.pending, value: "pending" },
  { label: bookingStatuses.confirmed, value: "confirmed" },
  { label: bookingStatuses.declined, value: "declined" },
];

type AdminProps = { searchParams: Promise<{ status?: string | string[]; date?: string | string[]; branch?: string | string[]; notice?: string | string[] }> };

async function AdminContent({ searchParams }: AdminProps) {
  const { t, locale } = await getI18n();
  await connection();
  const { access, error, limited } = await getAdminPageAccess(locale);
  if (limited) return <p className="form-error" role="alert">{error}</p>;
  if (!access) return <AdminLogin />;

  const { status, date, branch: branchId, notice } = await searchParams;
  const branch = access.isMaster ? getBranch(branchId) : access.branch;
  const branchQuery = access.isMaster ? { branch: branch?.id ?? "all" } : {};
  const active = filters.find((filter) => filter.value === status)?.value ?? "";
  const today = restaurantClock().date;
  const selectedDate = isBookingDate(date) ? date : today;
  const week = bookingCalendarWeek(selectedDate);
  const { counts, bookings, day_counts: dayCounts, hours } = await getAdminBookingDashboard(
    branch?.id ?? null, active as BookingStatus | "", selectedDate, access.isMaster ? null : access.branch.id,
  );
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <>
      {notice === "limited" && <p className="form-error" role="alert">{t("Chưa cập nhật đặt bàn. Vui lòng đợi ít phút rồi thử lại.")}</p>}
      <p className="admin-branch"><strong>{access.isMaster ? "Master admin · " : ""}{branch ? t("Chi nhánh {branch}", { branch: branch.name }) : t("Tất cả chi nhánh")}</strong>{branch?.address}</p>
      {access.isMaster && <nav className="filter-list admin-branch-filter" aria-label={t("Chi nhánh")}>
        {[{ id: "all", name: t("Tất cả chi nhánh") }, ...branches].map(({ id, name }) => (
          <Link key={id} href={{ pathname: "/admin", query: { branch: id, date: selectedDate, ...(active ? { status: active } : {}) } }}
            className="filter-button" aria-current={(branch?.id ?? "all") === id ? "page" : undefined} prefetch={false}>{name}</Link>
        ))}
      </nav>}
      <details className="admin-create summary-card">
        <summary>{t("Tạo đặt bàn từ nguồn khác")}</summary>
        <BookingForm clock={restaurantClock()} requestId={randomUUID()} hours={hours} adminBranch={branch ?? access.branch} canChooseBranch={access.isMaster} />
      </details>
      <section className="admin-calendar" aria-labelledby="booking-date-title">
        <div className="admin-calendar-heading">
          <h2 id="booking-date-title">{t("Lịch đặt bàn")} <span>{new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString(intlLocales[locale], { month: "long", year: "numeric", timeZone: "UTC" })}</span></h2>
          <nav className="button-row" aria-label={t("Chuyển tuần")}>
            {[
              { label: t("Tuần trước"), date: week.previous },
              { label: t("Hôm nay"), date: today },
              { label: t("Tuần sau"), date: week.next },
            ].filter((item) => isBookingDate(item.date)).map((item) => (
              <Link key={item.label} href={{ pathname: "/admin", query: { ...branchQuery, date: item.date, ...(active ? { status: active } : {}) } }}
                className="btn-border" prefetch={false} scroll={false}>{item.label}</Link>
            ))}
          </nav>
        </div>
        <nav className="admin-day-list" aria-label={t("Ngày đặt bàn")}>
          {week.days.map((day) => (
            <Link key={day} href={{ pathname: "/admin", query: { ...branchQuery, date: day, ...(active ? { status: active } : {}) } }}
              className="admin-day" aria-current={day === selectedDate ? "date" : undefined}
              data-has-bookings={dayCounts[day] > 0 || undefined}
              aria-label={`${t("{date}, {count} yêu cầu đặt bàn", { date: formatDate(day, locale), count: dayCounts[day] })}${day === today ? `, ${t("Hôm nay")}` : ""}`} prefetch={false} scroll={false}>
              <span>{new Date(`${day}T00:00:00Z`).toLocaleDateString(intlLocales[locale], { weekday: "short", timeZone: "UTC" })}</span>
              <time dateTime={day}>{day.slice(8)}</time>
              <span>{new Date(`${day}T00:00:00Z`).toLocaleDateString(intlLocales[locale], { month: "short", timeZone: "UTC" })}</span>
              <span className="admin-day-count" title={t("{count} yêu cầu đặt bàn", { count: dayCounts[day] })}>{dayCounts[day]}</span>
            </Link>
          ))}
        </nav>
        <p className="admin-calendar-summary">{t("{count} yêu cầu đặt bàn ngày {date}.", { count: total, date: formatDate(selectedDate, locale) })}</p>
      </section>
      <div className="admin-toolbar">
        <nav className="filter-list" aria-label={t("Trạng thái yêu cầu")}>
          {filters.map(({ label, value }) => (
            <Link key={value} href={{ pathname: "/admin", query: { ...branchQuery, date: selectedDate, ...(value ? { status: value } : {}) } }} prefetch={false}
              className="filter-button" aria-current={active === value ? "page" : undefined}>
              {t(label)} <span>{value ? counts[value as BookingStatus] ?? 0 : total}</span>
            </Link>
          ))}
        </nav>
      </div>

      {bookings.length ? (
        <ul className="request-list" aria-label={t("Danh sách yêu cầu")}>
          {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
        </ul>
      ) : (
        <div className="summary-card admin-empty">
          <h2>{t(active ? "Chưa có yêu cầu với trạng thái đã chọn" : "Chưa có yêu cầu đặt bàn")}</h2>
          <p>{t("Không có yêu cầu phù hợp cho ngày {date}. Chọn ngày khác trong lịch để xem đặt bàn.", { date: formatDate(selectedDate, locale) })}</p>
        </div>
      )}
    </>
  );
}

async function BookingCard({ booking }: { booking: Booking }) {
  const { t, locale } = await getI18n();
  return (
    <li className="request-card">
      <div className="request-top">
        <h2>{booking.name}</h2>
        <span className={`status-tag ${booking.status}`}>{t(bookingStatuses[booking.status])}</span>
      </div>
      <dl className="request-details">
        <div><dt>{t("Chi nhánh")}</dt><dd>{getBranch(booking.branch_id)?.name}</dd></div>
        <div><dt>{t("Ngày và giờ")}</dt><dd>{formatDate(booking.date, locale)} · {booking.time}</dd></div>
        <div><dt>{t("Số khách")}</dt><dd>{t("{count} người", { count: booking.guests })}</dd></div>
        <div><dt>{t("Điện thoại")}</dt><dd><a href={`tel:${booking.phone}`}>{booking.phone}</a></dd></div>
        <div><dt>{t("Nguồn")}</dt><dd>{t(bookingSources[booking.source])}</dd></div>
      </dl>
      {booking.notes && <p className="request-note"><strong>{t("Ghi chú")}</strong> {booking.notes}</p>}
      <BookingEmailStatus id={booking.id} status={booking.email_status} />
      <div className="request-bottom">
        <p>{t("Mã yêu cầu")} <span>{booking.id}</span></p>
        {booking.status === "pending" && (
          <form action={reviewBooking} className="button-row">
            <input type="hidden" name="id" value={booking.id} />
            <button className="btn-border" name="status" value="declined" type="submit">{t("Từ chối")}</button>
            <button className="btn-primary" name="status" value="confirmed" type="submit">{t("Xác nhận")}</button>
          </form>
        )}
      </div>
    </li>
  );
}

export default async function AdminPage(props: AdminProps) {
  const { t } = await getI18n();
  return (
    <>
      <PageBanner eyebrow={t("Khu vực quản trị")} title={t("Tiếp nhận đặt bàn")}>
        <p>{t("Xem yêu cầu, liên hệ khách và cập nhật trạng thái đặt bàn.")}</p>
      </PageBanner>
      <section className="site-wrap admin-content" aria-label={t("Quản lý yêu cầu đặt bàn")}>
        <Suspense fallback={<p className="loading-text">{t("Đang tải trang quản trị…")}</p>}>
          <AdminContent searchParams={props.searchParams} />
        </Suspense>
      </section>
    </>
  );
}
