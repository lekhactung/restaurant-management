import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminLogin from "@/components/booking/AdminLogin";
import FeedbackStatusForm from "@/components/feedback/FeedbackStatusForm";
import PageBanner from "@/components/layout/PageBanner";
import { branches, getBranch } from "@/data/company";
import { getAdminAccess } from "@/lib/admin-session";
import { getFeedbackTickets } from "@/lib/db";
import { feedbackReference, feedbackStatuses, type FeedbackStatus } from "@/lib/feedback";
import { intlLocales } from "@/lib/i18n";
import { getI18n } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Phản hồi khách hàng"), robots: { index: false, follow: false } };
}

type AdminFeedbackProps = { searchParams: Promise<{ branch?: string | string[]; status?: string | string[]; page?: string | string[] }> };

async function FeedbackContent({ searchParams }: AdminFeedbackProps) {
  const { t, locale } = await getI18n();
  await connection();
  const access = await getAdminAccess();
  if (!access) return <AdminLogin />;
  const params = await searchParams;
  const branch = access.isMaster ? getBranch(params.branch) : access.branch;
  const active = typeof params.status === "string" && Object.hasOwn(feedbackStatuses, params.status) ? params.status as FeedbackStatus : "";
  const page = typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
  const branchQuery = access.isMaster ? { branch: branch?.id ?? "all" } : {};
  const { tickets, hasNext } = await getFeedbackTickets(branch?.id ?? null, active, page);
  const formatTime = (value: string) => new Date(value).toLocaleString(intlLocales[locale], {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  });

  return <>
    <p className="admin-branch"><strong>{access.isMaster ? "Master admin · " : ""}{branch ? t("Chi nhánh {branch}", { branch: branch.name }) : t("Tất cả chi nhánh")}</strong>{branch?.address}</p>
    {access.isMaster && <nav className="filter-list admin-branch-filter" aria-label={t("Chi nhánh")}>
      {[{ id: "all", name: t("Tất cả chi nhánh") }, ...branches].map(({ id, name }) => <Link key={id}
        href={{ pathname: "/admin/feedback", query: { branch: id, ...(active ? { status: active } : {}) } }}
        className="filter-button" aria-current={(branch?.id ?? "all") === id ? "page" : undefined} prefetch={false}>{name}</Link>)}
    </nav>}
    <div className="admin-toolbar">
      <nav className="filter-list" aria-label={t("Trạng thái xử lý")}>
        {[["", "Tất cả"], ...Object.entries(feedbackStatuses)].map(([value, label]) => <Link key={value}
          href={{ pathname: "/admin/feedback", query: { ...branchQuery, ...(value ? { status: value } : {}) } }}
          className="filter-button" aria-current={active === value ? "page" : undefined} prefetch={false}>{t(label)}</Link>)}
      </nav>
    </div>
    {tickets.length ? <ul className="request-list" aria-label={t("Danh sách phản hồi")}>
      {tickets.map(ticket => <li className="request-card" key={ticket.id}>
        <div className="request-top">
          <h2>{feedbackReference(ticket.ticket_number)}</h2>
          <span className={`status-tag ${ticket.status}`}>{t(feedbackStatuses[ticket.status])}</span>
        </div>
        <dl className="request-details">
          <div><dt>{t("Chi nhánh")}</dt><dd>{getBranch(ticket.branch_id)?.name}</dd></div>
          <div><dt>{t("Thời gian dùng bữa")}</dt><dd><time dateTime={ticket.dining_at}>{formatTime(ticket.dining_at)}</time></dd></div>
          <div><dt>{t("Số điện thoại")}</dt><dd>{ticket.customer_phone ? <a href={`tel:${ticket.customer_phone}`}>{ticket.customer_phone}</a> : t("Không cung cấp")}</dd></div>
          <div><dt>{t("Tên nhân viên phụ trách")}</dt><dd>{ticket.staff_name || t("Không cung cấp")}</dd></div>
          <div><dt>{t("Ngày tiếp nhận")}</dt><dd><time dateTime={ticket.created_at}>{formatTime(ticket.created_at)}</time></dd></div>
        </dl>
        <p className="request-note feedback-content"><strong>{t("Nội dung")}</strong>{"\n"}{ticket.content}</p>
        <div className="request-bottom"><FeedbackStatusForm id={ticket.id} status={ticket.status} ticketNumber={ticket.ticket_number} /></div>
      </li>)}
    </ul> : <div className="summary-card admin-empty"><h2>{t("Chưa có phản hồi phù hợp")}</h2></div>}
    {(page > 1 || hasNext) && <nav className="button-row feedback-pagination" aria-label={t("Phân trang phản hồi")}>
      {page > 1 && <Link className="btn-border" href={{ pathname: "/admin/feedback", query: { ...branchQuery, status: active, page: page - 1 } }} prefetch={false}>{t("Trước")}</Link>}
      <span>{t("Trang {page}", { page })}</span>
      {hasNext && <Link className="btn-border" href={{ pathname: "/admin/feedback", query: { ...branchQuery, status: active, page: page + 1 } }} prefetch={false}>{t("Tiếp")}</Link>}
    </nav>}
  </>;
}

export default async function AdminFeedbackPage(props: AdminFeedbackProps) {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Khu vực quản trị")} title={t("Phản hồi khách hàng")}>
      <p>{t("Xem phản hồi, mã ticket và cập nhật trạng thái xử lý.")}</p>
    </PageBanner>
    <section className="site-wrap admin-content" aria-label={t("Quản lý phản hồi khách hàng")}>
      <Suspense fallback={<p className="loading-text">{t("Đang tải trang quản trị…")}</p>}><FeedbackContent searchParams={props.searchParams} /></Suspense>
    </section>
  </>;
}
