import type { Metadata } from "next";
import { Suspense } from "react";
import PageBanner from "@/components/layout/PageBanner";
import MenuViewer from "@/components/menu/MenuViewer";
import { menuBranch } from "@/data/company";

export const metadata: Metadata = { title: "Menu Bình Tân" };

export default function MenuPage() {
  return (
    <>
      <PageBanner eyebrow={`Thực đơn · ${menuBranch.name}`} title="Menu Liu Shan Men">
        <p>Khám phá các vị lẩu Đài Loan, combo và món gọi thêm.</p>
      </PageBanner>
      <Suspense fallback={<p className="site-wrap loading-text">Đang tải thực đơn…</p>}>
        <MenuViewer />
      </Suspense>
    </>
  );
}
