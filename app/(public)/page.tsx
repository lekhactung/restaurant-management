import { getI18n } from "@/lib/locale";
import Image from "next/image";
import Link from "next/link";
import { branches } from "@/data/company";
import { menuImage, menuPages } from "@/data/menu";
import { Suspense } from "react";
import PromotionBoard from "@/components/promotions/PromotionBoard";

const highlights = [4, 7, 12];

export default async function Home() {
  const { t, locale } = await getI18n();
  return (
    <>
      <section className="home-hero" id="gioi-thieu" aria-labelledby="home-title">
        <div className="site-wrap hero-grid">
          <div>
            <p className="eyebrow">Taiwan Hotpot <span aria-hidden="true">·</span> 六扇門</p>
            <h1 id="home-title">{t("Lẩu Đài Loan,")}<br />{t("đậm vị sum vầy")}</h1>
            <p className="hero-copy">{t("Từ nước lẩu thanh dịu đến vị cay Tứ Xuyên, chọn nồi lẩu hợp khẩu vị và quây quần cùng những người bạn yêu quý tại Liu Shan Men.")}</p>
            <div className="button-row">
              <Link href="/booking" className="btn-light">{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></Link>
              <Link href="/menu" className="btn-outline">{t("Xem menu")}</Link>
            </div>
          </div>
          <figure className="hero-image">
            <Image src="/hotpot.webp" alt={t("Các nồi lẩu Đài Loan cùng thịt, rau và nấm tại Liu Shan Men")}
              width={1260} height={920} sizes="(max-width: 760px) 92vw, 45vw" preload />
            <figcaption><span aria-hidden="true">◇</span> Liu Shan Men <span aria-hidden="true">·</span> Taiwan Hotpot</figcaption>
          </figure>
        </div>
      </section>

      {/* <section className="site-wrap visit-section" id="lien-he" aria-labelledby="contact-title">
        <h2 id="contact-title">{t("Địa chỉ chi nhánh")}</h2>
        <div className="visit-grid">
          {branches.map((branch) => (
            <div key={branch.id}>
              <p className="eyebrow">{branch.name}</p>
              <p>{branch.address}</p>
              {branch.isPlaceholder && <p className="field-hint">{t("Địa chỉ và hotline mẫu, đang chờ cập nhật.")}</p>}
              <p className="branch-hotline">
                {t("Hotline")} <a href={`tel:${branch.hotline}`}>{branch.hotline}</a>
              </p>
              <Link className="text-link" href={`/menu?branch=${branch.id}`}>{t("Xem menu chi nhánh")} <span aria-hidden="true">→</span></Link>
            </div>
          ))}
          <div>
            <p className="eyebrow">{t("Đặt bàn")} · {bookingHours.opens}:00–{bookingHours.closes}:00</p>
            <Link href="/booking">{t("Gửi yêu cầu trực tuyến")} <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section> */}

      {/* <section className="site-wrap promotions-section" aria-labelledby="promotions-title">
        <div className="section-heading">
          <div><p className="eyebrow">Liu Shan Men</p><h2 id="promotions-title">{t("Ưu đãi tại cửa hàng")}</h2></div>
          <Link className="text-link" href="/promotions">{t("Xem tất cả ưu đãi")} <span aria-hidden="true">→</span></Link>
        </div>
        <Suspense fallback={<p className="loading-text">{t("Đang tải ưu đãi…")}</p>}><PromotionBoard home /></Suspense>
      </section> */}

      <section className="site-wrap home-menu" aria-labelledby="menu-title">
        <div className="section-heading">
          <div><p className="eyebrow">{t("Chọn vị lẩu của bạn")}</p><h2 id="menu-title">{t("Menu nổi bật")}</h2></div>
          <Link className="text-link" href="/menu">{t("Xem toàn bộ menu")} <span aria-hidden="true">→</span></Link>
        </div>
        <div className="highlight-grid">
          {highlights.map((page) => (
            <Link href={`/menu?page=${page}`} key={page} className="highlight-card">
              <Image src={menuImage(page)} alt="" width={1273} height={1800} sizes="(max-width: 600px) 90vw, 31vw" />
              <span>{t(menuPages[page - 1])} <span aria-hidden="true">↗</span></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="map-section" id="ban-do" aria-labelledby="map-title">
        <div className="site-wrap">
          <div className="section-heading">
            <div><p className="eyebrow">{t("Hẹn gặp bạn tại nhà hàng")}</p><h2 id="map-title">{t("Tìm đường đến Liu Shan Men")}</h2></div>
          </div>
          <div className="map-grid">
            {branches.map((branch) => (
              <article key={branch.id} className="map-card" aria-labelledby={`map-${branch.id}`}>
                <div className="map-card-info">
                  <h3 id={`map-${branch.id}`}>{t("Chi nhánh {branch}", { branch: branch.name })}</h3>
                  <p>{branch.address}</p>
                  {branch.isPlaceholder && <p className="field-hint">{t("Thông tin vị trí mẫu, đang chờ cập nhật.")}</p>}
                  <a
                    className="btn-border"
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(branch.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("Chỉ đường đến chi nhánh {branch} trên Google Maps (mở trong tab mới)", { branch: branch.name })}
                  >
                    {t("Chỉ đường trên Google Maps")}
                  </a>
                </div>
                <iframe
                  title={t("Bản đồ nhà hàng Liu Shan Men chi nhánh {branch}", { branch: branch.name })}
                  src={`https://www.google.com/maps?q=${encodeURIComponent(branch.address)}&z=16&hl=${locale}&output=embed`}
                  width="600"
                  height="320"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="booking-band">
        <div className="site-wrap booking-band-inner">
          <div><h2>{t("Giữ bàn cho bữa lẩu của bạn")}</h2><p>{t("Chọn chi nhánh, ngày, giờ và số khách để gửi yêu cầu đặt bàn.")}</p></div>
          <Link href="/booking" className="btn-primary">{t("Đặt bàn ngay")} <span aria-hidden="true">↗</span></Link>
        </div>
      </section>
    </>
  );
}
