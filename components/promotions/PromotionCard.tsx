"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { useI18n } from "@/components/LanguageProvider";
import { branches, getBranch } from "@/data/company";
import type { Locale } from "@/lib/i18n";
import { getPromotionDescription, type Promotion } from "@/lib/promotions";

// Match .site-wrap, the 24px grid gap and the grid's 320px minimum card width.
const bannerSizes = {
  1: "(max-width: 760px) calc(100vw - 36px), (max-width: 1304px) calc(100vw - 80px), 1224px",
  2: "(max-width: 699px) calc(100vw - 36px), (max-width: 760px) calc(50vw - 30px), (max-width: 1304px) calc(50vw - 52px), 600px",
  3: "(max-width: 699px) calc(100vw - 36px), (max-width: 760px) calc(50vw - 30px), (max-width: 1087px) calc(50vw - 52px), (max-width: 1304px) calc((100vw - 128px) / 3), 392px",
};

export default function PromotionCard({ promotion, preview = false, descriptionLocale, columns = 3, eager = false }: {
  promotion: Pick<Promotion, "title" | "description" | "description_en" | "description_zh_tw" | "banner_url" | "branch_ids"> & Partial<Pick<Promotion, "banner_path">>;
  preview?: boolean; descriptionLocale?: Locale; columns?: number; eager?: boolean;
}) {
  const { t, locale } = useI18n();
  const branchInputId = useId();
  const [selectedBranch, setSelectedBranch] = useState(promotion.branch_ids[0]);
  const bookingBranch = promotion.branch_ids.includes(selectedBranch) ? selectedBranch : promotion.branch_ids[0];
  const description = getPromotionDescription(promotion, descriptionLocale ?? locale);
  const imageSizes = preview
    ? "(max-width: 760px) calc(100vw - 80px), (max-width: 1304px) 45vw, 540px"
    : bannerSizes[columns === 1 || columns === 2 ? columns : 3];
  return <article className="promotion-card">
    <div className="promotion-heading">
      <p className="eyebrow">{promotion.branch_ids.length === branches.length ? t("Tất cả chi nhánh") : promotion.branch_ids.map(id => getBranch(id)?.name).join(" · ") || t("Chưa chọn chi nhánh")}</p>
      <h3>{promotion.title}</h3>
    </div>
    {promotion.banner_url && <Image className="promotion-banner"
      src={promotion.banner_path ? `/promotion-banners/${promotion.banner_path}` : promotion.banner_url}
      alt={promotion.title} width={1600} height={900} sizes={imageSizes} quality={85}
      loading={eager ? "eager" : "lazy"} unoptimized={!promotion.banner_path} />}
    <div className="promotion-body">
      <p className="promotion-description" lang={description.language}>{description.text}</p>
      {promotion.branch_ids.length > 1 && <label className="field-label" htmlFor={branchInputId}>{t("Chi nhánh đặt bàn")}
        <select id={branchInputId} className="field-input" value={bookingBranch} onChange={event => setSelectedBranch(event.target.value as typeof selectedBranch)} disabled={preview}>
          {promotion.branch_ids.map(id => <option key={id} value={id}>{getBranch(id)?.name}</option>)}
        </select>
      </label>}
      {preview ? <span className="btn-primary">{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></span>
        : <Link className="btn-primary" href={`/booking?branch=${bookingBranch}`}>{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></Link>}
      {!preview && <a className="text-link" href={`${promotion.banner_url}?download`}>{t("Tải banner")}</a>}
    </div>
  </article>;
}
