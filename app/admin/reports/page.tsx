import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminLogin from "@/components/booking/AdminLogin";
import PageBanner from "@/components/layout/PageBanner";
import { branches, getBranch } from "@/data/company";
import { getAdminPageAccess } from "@/lib/admin-action-access";
import { bookingStatuses } from "@/lib/booking";
import { getAdminReport } from "@/lib/db";
import { feedbackReference, feedbackStatuses } from "@/lib/feedback";
import { formatDate, intlLocales } from "@/lib/i18n";
import { getI18n } from "@/lib/locale";
import { reportDateRange } from "@/lib/reports";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Báo cáo"), robots: { index: false, follow: false } };
}

type ReportsProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function ReportsContent({ searchParams }: ReportsProps) {
  const { t, locale } = await getI18n();
  await connection();
  const { access, error, limited } = await getAdminPageAccess(locale);
  if (limited) return <p className="form-error" role="alert">{error}</p>;
  if (!access) return <AdminLogin />;
  const params = await searchParams;
  const branch = access.isMaster ? getBranch(params.branch) : access.branch;
  const range = reportDateRange(params.start, params.end);
  const page = typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
  const query = { start: range.start, end: range.end, ...(access.isMaster ? { branch: branch?.id ?? "all" } : {}) };
  const report = range.valid ? await getAdminReport(branch?.id ?? null, range.start, range.end, page) : null;

  return <>
    <p className="admin-branch"><strong>{access.isMaster ? "Master admin · " : ""}{branch ? t("Chi nhánh {branch}", { branch: branch.name }) : t("Tất cả chi nhánh")}</strong>{branch?.address}</p>
    <form key={`${range.start}:${range.end}:${branch?.id}`} className="summary-card booking-form report-filters" action="/admin/reports" aria-label={t("Bộ lọc báo cáo")}>
      <div className="field-grid">
        <label className="field-label">{t("Từ ngày")}<input className="field-input" type="date" name="start" required defaultValue={range.start} /></label>
        <label className="field-label">{t("Đến ngày")}<input className="field-input" type="date" name="end" required defaultValue={range.end} /></label>
      </div>
      {access.isMaster && <label className="field-label">{t("Chi nhánh")}<select className="field-input" name="branch" defaultValue={branch?.id ?? "all"}>
        <option value="all">{t("Tất cả chi nhánh")}</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <div className="button-row"><button className="btn-primary" type="submit">{t("Xem báo cáo")}</button>
        <Link className="btn-border" href={{ pathname: "/admin/reports", query: access.isMaster ? { branch: branch?.id ?? "all" } : {} }} prefetch={false}>{t("Tuần hiện tại")}</Link></div>
      <p className="field-hint">{t("Đặt bàn tính theo ngày khách đến; phản hồi tính theo ngày tiếp nhận. Bao gồm cả ngày bắt đầu và kết thúc, theo giờ Việt Nam.")}</p>
    </form>
    {!report ? <p className="form-error" role="alert">{t("Vui lòng chọn khoảng ngày hợp lệ, ngày bắt đầu không sau ngày kết thúc.")}</p> : <>
      <p className="report-period">{formatDate(range.start, locale)} – {formatDate(range.end, locale)}</p>
      <section className="report-section" aria-labelledby="booking-report-title">
        <h2 id="booking-report-title">{t("Báo cáo đặt bàn")}</h2>
        <dl className="report-totals">
          {[["Tổng số đặt bàn", report.bookings.total], ["Tổng số khách", report.bookings.guests], ...Object.entries(bookingStatuses).map(([status, label]) => [label, report.bookings[status as keyof typeof bookingStatuses]])].map(([label, count]) =>
            <div className="summary-card" key={label}><dt>{t(String(label))}</dt><dd>{count}</dd></div>)}
        </dl>
        <p className="field-hint">{t("Tổng số khách gồm mọi trạng thái đặt bàn.")}</p>
        {report.days.length ? <div className="report-table-wrap" role="region" aria-label={t("Đặt bàn theo ngày")} tabIndex={0}><table className="report-table">
          <caption>{t("Đặt bàn theo ngày")}</caption>
          <thead><tr>{["Ngày", "Tổng số đặt bàn", "Số khách", ...Object.values(bookingStatuses)].map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
          <tbody>{report.days.map(day => <tr key={day.date}><th scope="row"><Link href={{ pathname: "/admin", query: { date: day.date, ...(branch ? { branch: branch.id } : { branch: "all" }) } }} prefetch={false}>{formatDate(day.date, locale)}</Link></th>
            {[day.total, day.guests, day.pending, day.confirmed, day.declined].map((count, index) => <td key={index}>{count}</td>)}</tr>)}</tbody>
        </table></div> : <p>{t("Chưa có yêu cầu đặt bàn")}</p>}
      </section>
      <section className="report-section" aria-labelledby="feedback-report-title">
        <h2 id="feedback-report-title">{t("Báo cáo phản hồi")}</h2>
        <dl className="report-totals">
          {[["Tổng số phản hồi", report.feedback.total], ...Object.entries(feedbackStatuses).map(([status, label]) => [label, report.feedback[status as keyof typeof feedbackStatuses]])].map(([label, count]) =>
            <div className="summary-card" key={label}><dt>{t(String(label))}</dt><dd>{count}</dd></div>)}
        </dl>
        <p className="report-feedback-link"><Link className="btn-border" href={{ pathname: "/admin/feedback", query }} prefetch={false}>{t("Xem danh sách phản hồi")}</Link></p>
        {report.tickets.length ? <ul className="request-list" aria-label={t("Danh sách phản hồi")}>
          {report.tickets.map(ticket => <li className="request-card" key={ticket.id}>
            <div className="request-top"><h3><Link href={{ pathname: "/admin/feedback", query: { ticket: ticket.id } }} prefetch={false}>{feedbackReference(ticket.ticket_number)} · {t("Xem phản hồi gốc")}</Link></h3>
              <span className={`status-tag ${ticket.status}`}>{t(feedbackStatuses[ticket.status])}</span></div>
            <dl className="request-details"><div><dt>{t("Chi nhánh")}</dt><dd>{getBranch(ticket.branch_id)?.name}</dd></div>
              <div><dt>{t("Ngày tiếp nhận")}</dt><dd><time dateTime={ticket.created_at}>{new Date(ticket.created_at).toLocaleString(intlLocales[locale], { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })}</time></dd></div></dl>
            <p className="request-note feedback-content">{ticket.content}</p>
          </li>)}
        </ul> : <p>{t("Chưa có phản hồi phù hợp")}</p>}
        {(page > 1 || report.feedback.total > page * 25) && <nav className="button-row feedback-pagination" aria-label={t("Phân trang phản hồi")}>
          {page > 1 && <Link className="btn-border" href={{ pathname: "/admin/reports", query: { ...query, page: page - 1 } }} prefetch={false}>{t("Trước")}</Link>}
          <span>{t("Trang {page}", { page })}</span>
          {report.feedback.total > page * 25 && <Link className="btn-border" href={{ pathname: "/admin/reports", query: { ...query, page: page + 1 } }} prefetch={false}>{t("Tiếp")}</Link>}
        </nav>}
      </section>
    </>}
  </>;
}

export default async function ReportsPage(props: ReportsProps) {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Khu vực quản trị")} title={t("Báo cáo")}><p>{t("Tổng hợp đặt bàn và phản hồi khách hàng theo khoảng ngày.")}</p></PageBanner>
    <section className="site-wrap admin-content" aria-label={t("Báo cáo quản trị")}>
      <Suspense fallback={<p className="loading-text">{t("Đang tải trang quản trị…")}</p>}><ReportsContent searchParams={props.searchParams} /></Suspense>
    </section>
  </>;
}
