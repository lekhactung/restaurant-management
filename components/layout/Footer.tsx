import Link from "next/link";
import { branches } from "@/data/company";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-wrap footer-inner">
        <p>© Liu Shan Men Taiwan Hotpot</p>
        {/* <Link href="/#lien-he">{branches.map((branch) => branch.name).join(" · ")}</Link> */}
        <Link href="/#lien-he">Các chi nhánh cửa hàng</Link>
      </div>
    </footer>
  );
}
