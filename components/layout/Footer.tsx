import Link from "next/link";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-wrap footer-inner">
        <p>© Liu Shan Men Taiwan Hotpot</p>
        <Link href="/#lien-he">Các chi nhánh cửa hàng</Link>
      </div>
    </footer>
  );
}
