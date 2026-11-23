import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import MenuViewer from "@/components/menu/MenuViewer";
import { menuBranch } from "@/data/company";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Menu Bình Tân") };
}

export default async function MenuPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageBanner eyebrow={t("Thực đơn · {branch}", { branch: menuBranch.name })} title={t("Menu Liu Shan Men")}>
        <p>{t("Khám phá các vị lẩu Đài Loan, combo và món gọi thêm.")}</p>
      </PageBanner>
      <Suspense fallback={<p className="site-wrap loading-text">{t("Đang tải thực đơn…")}</p>}>
        <MenuViewer />
      </Suspense>
    </>
  );
}
