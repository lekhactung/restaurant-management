import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import AdminLogin from "@/components/booking/AdminLogin";
import { getAdminBranch } from "@/lib/admin-session";
import { bookingStatuses, displayDate, type Booking, type BookingStatus } from "@/lib/booking";
import { getDatabase } from "@/lib/db";
import { reviewBooking, signOut } from "./actions";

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

type AdminProps = { searchParams: Promise<{ status?: string }> };

async function AdminContent({ searchParams }: AdminProps) {
  await connection();
  const branch = await getAdminBranch();
  if (!branch) return <AdminLogin />;

  const { status } = await searchParams;
  const active = filters.find((filter) => filter.value === status)?.value ?? "";
  const db = getDatabase();
  const counts = db.prepare("SELECT status, COUNT(*) AS count FROM bookings WHERE branch_id = ? GROUP BY status").all(branch.id);
  const total = counts.reduce((sum, row) => sum + Number(row.count), 0);
  const bookings = db.prepare(`
    SELECT id, name, phone, date, time, guests, notes, status
    FROM bookings
    WHERE branch_id = ? ${active ? "AND status = ?" : ""}
    ORDER BY (status = 'pending') DESC, created_at DESC
  `).all(branch.id, ...(active ? [active] : [])) as Booking[];

  return (
    <>
      <p className="admin-branch"><strong>Chi nhánh {branch.name}</strong>{branch.address}</p>
      <div className="admin-toolbar">
        <nav className="filter-list" aria-label="Trạng thái yêu cầu">
          {filters.map(({ label, value }) => (
            <Link key={value} href={value ? `/admin?status=${value}` : "/admin"} prefetch={false}
              className="filter-button" aria-current={active === value ? "page" : undefined}>
              {label} <span>{value ? counts.find((row) => row.status === value)?.count ?? 0 : total}</span>
            </Link>
          ))}
        </nav>
        <form action={signOut}><button className="btn-border" type="submit">Đăng xuất</button></form>
      </div>

      {bookings.length ? (
        <ul className="request-list" aria-label="Danh sách yêu cầu">
          {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
        </ul>
      ) : (
        <div className="summary-card admin-empty">
          <h2>Chưa có yêu cầu {active ? bookingStatuses[active as BookingStatus].toLowerCase() : "đặt bàn"}</h2>
          <p>Yêu cầu từ trang đặt bàn sẽ xuất hiện tại đây.</p>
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
        <div><dt>Ngày và giờ</dt><dd>{displayDate(booking.date)} · {booking.time}</dd></div>
        <div><dt>Số khách</dt><dd>{booking.guests} người</dd></div>
        <div><dt>Điện thoại</dt><dd><a href={`tel:${booking.phone}`}>{booking.phone}</a></dd></div>
      </dl>
      {booking.notes && <p className="request-note"><strong>Ghi chú</strong> {booking.notes}</p>}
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
    <main className="admin-page">
      <div className="site-wrap admin-header">
        <span>Liu Shan Men</span>
        <Link href="/">Về trang chủ <span aria-hidden="true">↗</span></Link>
      </div>
      <PageBanner eyebrow="Khu vực quản trị" title="Tiếp nhận đặt bàn">
        <p>Xem yêu cầu, liên hệ khách và cập nhật trạng thái đặt bàn.</p>
      </PageBanner>
      <section className="site-wrap admin-content" aria-label="Quản lý yêu cầu đặt bàn">
        <Suspense fallback={<p className="loading-text">Đang tải trang quản trị…</p>}>
          <AdminContent searchParams={props.searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
