"use client";

import { useI18n } from "@/components/LanguageProvider";

export default function AdminLoading() {
  const { t } = useI18n();
  return <p className="site-wrap loading-text" role="status">{t("Đang tải trang quản trị…")}</p>;
}
