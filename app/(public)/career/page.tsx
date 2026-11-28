import type { Metadata } from "next";
import PageBanner from "@/components/layout/PageBanner";
import { getI18n } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Tuyển dụng") };
}

export default async function CareerPage() {
  const { t } = await getI18n();
  return (
    <PageBanner eyebrow={t("Sắp ra mắt")} title={t("Tuyển dụng")}>
      <p>{t("Thông tin tuyển dụng sẽ sớm được cập nhật.")}</p>
    </PageBanner>
  );
}
