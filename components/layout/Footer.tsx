import { getI18n } from "@/lib/locale";
import Link from "next/link";

export default async function Footer() {
  const { t } = await getI18n();
  return (
    <footer className="site-footer">
      <div className="site-wrap footer-inner">
        <p>© Liu Shan Men Taiwan Hotpot</p>
        <Link href="/#lien-he">{t("Các chi nhánh cửa hàng")}</Link>
      </div>
    </footer>
  );
}
