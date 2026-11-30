import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { Suspense } from "react";
import AdminLogin from "@/components/booking/AdminLogin";
import PageBanner from "@/components/layout/PageBanner";
import PromotionForm, { PromotionVisibilityForm } from "@/components/promotions/PromotionForm";
import { branches, getBranch } from "@/data/company";
import { getAdminPageAccess } from "@/lib/admin-action-access";
import { getI18n } from "@/lib/locale";
import { getPromotions } from "@/lib/promotion-store";

type Props = { searchParams: Promise<{ branch?: string | string[]; page?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Quản lý ưu đãi"), robots: { index: false, follow: false } };
}

async function PromotionAdmin({ searchParams }: Props) {
  await connection();
  const { t, locale } = await getI18n();
  const { access, error, limited } = await getAdminPageAccess(locale);
  if (limited) return <p className="form-error" role="alert">{error}</p>;
  if (!access) return <AdminLogin />;
  const params = await searchParams;
  const branch = access.isMaster ? getBranch(params.branch) : access.branch;
  const page = typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
  let data;
  try {
    data = await getPromotions(branch?.id ?? null, true, page, 12, !access.isMaster);
  } catch {
    return <p className="form-error" role="alert">{t("Chưa tải được ưu đãi. Vui lòng thử lại sau.")}</p>;
  }
  return <>
    <p className="admin-branch"><strong>{access.isMaster ? "Master admin · " : ""}{branch ? t("Chi nhánh {branch}", { branch: branch.name }) : t("Tất cả chi nhánh")}</strong></p>
    <details className="summary-card admin-create" open={!data.promotions.length}>
      <summary>{t("Đăng tin ưu đãi")}</summary>
      <PromotionForm requestId={randomUUID()} branchId={branch?.id ?? access.branch.id} isMaster={access.isMaster} />
    </details>
    {access.isMaster && <nav className="filter-list admin-branch-filter" aria-label={t("Chi nhánh")}>
      {[{ id: "all", name: t("Tất cả chi nhánh") }, ...branches].map(({ id, name }) => <Link className="filter-button" key={id}
        href={{ pathname: "/admin/promotions", query: { branch: id } }} aria-current={(branch?.id ?? "all") === id ? "page" : undefined} prefetch={false}>{name}</Link>)}
    </nav>}
    {data.promotions.length ? <ul className="request-list" aria-label={t("Bảng tin ưu đãi")}>
      {data.promotions.map(promotion => <li className="request-card" key={promotion.id}>
        <div className="request-top"><h2>{promotion.title}</h2><span className={`status-tag ${promotion.is_visible ? "confirmed" : ""}`}>{promotion.is_visible ? t("Đang hiển thị") : t("Đang ẩn")}</span></div>
        <p className="field-hint">{promotion.branch_ids.length === branches.length ? t("Tất cả chi nhánh") : promotion.branch_ids.map(id => getBranch(id)?.name).join(" · ")}</p>
        <div className="request-bottom"><PromotionVisibilityForm promotion={promotion} /></div>
        <details className="promotion-edit"><summary>{t("Sửa tin ưu đãi")}</summary>
          <PromotionForm key={promotion.revision} promotion={promotion} requestId={promotion.id} branchId={access.branch.id} isMaster={access.isMaster} />
        </details>
      </li>)}
    </ul> : <div className="summary-card admin-empty"><h2>{t("Chưa có tin ưu đãi")}</h2></div>}
    {(page > 1 || data.hasNext) && <nav className="button-row feedback-pagination" aria-label={t("Phân trang ưu đãi")}>
      {page > 1 && <Link className="btn-border" href={{ pathname: "/admin/promotions", query: { branch: branch?.id ?? "all", page: page - 1 } }} prefetch={false}>{t("Trước")}</Link>}
      <span>{t("Trang {page}", { page })}</span>
      {data.hasNext && <Link className="btn-border" href={{ pathname: "/admin/promotions", query: { branch: branch?.id ?? "all", page: page + 1 } }} prefetch={false}>{t("Tiếp")}</Link>}
    </nav>}
  </>;
}

export default async function AdminPromotionsPage(props: Props) {
  const { t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("Khu vực quản trị")} title={t("Quản lý ưu đãi")}><p>{t("Đăng nội dung, tải banner và ẩn hoặc hiện tin ưu đãi.")}</p></PageBanner>
    <section className="site-wrap admin-content" aria-label={t("Quản lý ưu đãi")}>
      <Suspense fallback={<p className="loading-text">{t("Đang tải trang quản trị…")}</p>}><PromotionAdmin {...props} /></Suspense>
    </section>
  </>;
}
