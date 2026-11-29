import { branches, fanpages, zaloOaUrl } from "@/data/company";
import { getI18n } from "@/lib/locale";
import Link from "next/link";

export default async function Footer() {
  const { t } = await getI18n();
  return (
    <footer className="site-footer" id="lien-he">
      <div className="site-wrap footer-inner">
        <nav aria-labelledby="footer-fanpages-title">
          <h2 id="footer-fanpages-title">{t("Fanpage")}</h2>
          <ul className="footer-links">
            {fanpages.map((fanpage) => (
              <li key={fanpage.url}>
                <a href={fanpage.url} target="_blank" rel="noopener noreferrer"
                  aria-label={t("Fanpage {branch} (mở trong tab mới)", { branch: fanpage.name })}>
                  Liu Shan Men · {fanpage.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-labelledby="footer-connect-title">
          <h2 id="footer-connect-title">{t("Kết nối")}</h2>
          <ul className="footer-links">
            <li><a href={zaloOaUrl} target="_blank" rel="noopener noreferrer" aria-label={t("Zalo OA (mở trong tab mới)")}>Zalo OA</a></li>
            <li><Link href="/career">{t("Tuyển dụng")} <span className="footer-note">({t("Sắp ra mắt")})</span></Link></li>
          </ul>
        </nav>
        <section className="footer-branches" aria-labelledby="footer-branches-title">
          <h2 id="footer-branches-title">{t("Địa chỉ chi nhánh")}</h2>
          <ul className="footer-links">
            {branches.map((branch) => (
              <li key={branch.id}>
                <address>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(branch.address)}`}
                    target="_blank" rel="noopener noreferrer"
                    aria-label={t("Chỉ đường đến chi nhánh {branch} trên Google Maps (mở trong tab mới)", { branch: branch.name })}>
                    <strong>{t("Chi nhánh {branch}", { branch: branch.name })}</strong>
                    <span>{branch.address}</span>
                  </a>
                  <a href={`tel:${branch.hotline}`}>{t("Hotline")}: {branch.hotline}</a>
                </address>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="site-wrap footer-bottom"><p>© Liu Shan Men Taiwan Hotpot</p></div>
    </footer>
  );
}
