import Link from "next/link";
import { connection } from "next/server";
import PromotionCard from "@/components/promotions/PromotionCard";
import { getI18n } from "@/lib/locale";
import { getPromotions } from "@/lib/promotion-store";

export default async function PromotionBoard({ home = false, page = 1 }: { home?: boolean; page?: number }) {
  await connection();
  const { t } = await getI18n();
  let data;
  try {
    data = await getPromotions(null, false, page, home ? 3 : 12);
  } catch {
    return <p className="field-hint" role="status">{t("Chưa tải được ưu đãi. Vui lòng thử lại sau.")}</p>;
  }
  return <>
    {data.promotions.length ? <div className="promotion-grid">{data.promotions.map((promotion, index) => <PromotionCard key={promotion.id} promotion={promotion} columns={Math.min(data.promotions.length, 3)} eager={!home && index === 0} />)}</div>
      : <div className="summary-card admin-empty"><h3>{t("Chưa có ưu đãi đang hiển thị")}</h3><p>{t("Các chương trình mới sẽ được cập nhật tại đây.")}</p></div>}
    {!home && (page > 1 || data.hasNext) && <nav className="button-row feedback-pagination" aria-label={t("Phân trang ưu đãi")}>
      {page > 1 && <Link className="btn-border" href={`/promotions?page=${page - 1}`}>{t("Trước")}</Link>}
      <span>{t("Trang {page}", { page })}</span>
      {data.hasNext && <Link className="btn-border" href={`/promotions?page=${page + 1}`}>{t("Tiếp")}</Link>}
    </nav>}
  </>;
}
