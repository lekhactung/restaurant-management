import { getI18n } from "@/lib/locale";
import type { Metadata } from "next";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import MenuViewer from "@/components/menu/MenuViewer";
import { getBranch, menuBranch } from "@/data/company";
import { menuPages, tanBinhMenuPages } from "@/data/menu";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Menu theo chi nhánh") };
}

type MenuPageProps = { searchParams: Promise<{ branch?: string | string[]; page?: string | string[] }> };

async function BranchMenu({ searchParams }: MenuPageProps) {
  const params = await searchParams;
  const branch = getBranch(params.branch) ?? menuBranch;
  const pages = branch.id === "tan-binh" ? tanBinhMenuPages : menuPages;
  const page = Number(params.page);
  const initialPage = Number.isInteger(page) && page >= 1 && page <= pages.length ? page : 1;
  return <MenuViewer key={`${branch.id}-${initialPage}`} branch={branch} initialPage={initialPage} />;
}

export default async function MenuPage({ searchParams }: MenuPageProps) {
  const { t } = await getI18n();
  return (
    <>
      <PageBanner eyebrow={t("Thực đơn theo chi nhánh")} title={t("Menu Liu Shan Men")}>
        <p>{t("Khám phá các vị lẩu Đài Loan, combo và món gọi thêm.")}</p>
      </PageBanner>
      <Suspense fallback={<p className="site-wrap loading-text">{t("Đang tải thực đơn…")}</p>}>
        <BranchMenu searchParams={searchParams} />
      </Suspense>
    </>
  );
}
