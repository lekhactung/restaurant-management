"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { useI18n } from "@/components/LanguageProvider";
import { branches, getBranch } from "@/data/company";
import type { Locale } from "@/lib/i18n";
import { getPromotionDescription, type Promotion } from "@/lib/promotions";

export default function PromotionCard({ promotion, preview = false, descriptionLocale }: {
  promotion: Pick<Promotion, "title" | "description" | "description_en" | "description_zh_tw" | "banner_url" | "branch_ids">;
  preview?: boolean; descriptionLocale?: Locale;
}) {
  const { t, locale } = useI18n();
  const branchInputId = useId();
  const [selectedBranch, setSelectedBranch] = useState(promotion.branch_ids[0]);
  const bookingBranch = promotion.branch_ids.includes(selectedBranch) ? selectedBranch : promotion.branch_ids[0];
  const description = getPromotionDescription(promotion, descriptionLocale ?? locale);
  return <article className="promotion-card">
    <div className="promotion-heading">
      <p className="eyebrow">{promotion.branch_ids.length === branches.length ? t("Tất cả chi nhánh") : promotion.branch_ids.map(id => getBranch(id)?.name).join(" · ") || t("Chưa chọn chi nhánh")}</p>
      <h3>{promotion.title}</h3>
    </div>
    {promotion.banner_url && <Image className="promotion-banner" src={promotion.banner_url} alt={promotion.title} width={1600} height={900} unoptimized />}
    <div className="promotion-body">
      <p className="promotion-description" lang={description.language}>{description.text}</p>
      {promotion.branch_ids.length > 1 && <label className="field-label" htmlFor={branchInputId}>{t("Chi nhánh đặt bàn")}
        <select id={branchInputId} className="field-input" value={bookingBranch} onChange={event => setSelectedBranch(event.target.value as typeof selectedBranch)} disabled={preview}>
          {promotion.branch_ids.map(id => <option key={id} value={id}>{getBranch(id)?.name}</option>)}
        </select>
      </label>}
      {preview ? <span className="btn-primary">{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></span>
        : <Link className="btn-primary" href={`/booking?branch=${bookingBranch}`}>{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></Link>}
    </div>
  </article>;
}
