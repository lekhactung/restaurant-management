import type { Metadata } from "next";
import FaqBrowser from "@/components/faq/FaqBrowser";
import PageBanner from "@/components/layout/PageBanner";
import { getI18n } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Câu hỏi thường gặp") };
}

export default async function FaqPage() {
  const { locale, t } = await getI18n();
  return <>
    <PageBanner eyebrow={t("FAQ")} title={t("Câu hỏi thường gặp")}>
      <p>{t("Tìm thông tin về menu, đặt bàn và các chính sách tại Liu Shan Men. Chọn câu hỏi để xem câu trả lời.")}</p>
    </PageBanner>
    <FaqBrowser key={locale} />
  </>;
}
