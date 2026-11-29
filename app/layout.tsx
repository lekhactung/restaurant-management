import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import { Suspense } from "react";
import LanguageProvider from "@/components/LanguageProvider";
import { getI18n } from "@/lib/locale";
import "./globals.css";

const beVietnam = localFont({
  src: [
    { path: "./fonts/BeVietnamPro-Regular.ttf", weight: "400" },
    { path: "./fonts/BeVietnamPro-SemiBold.ttf", weight: "600" },
  ],
  variable: "--font-be-vietnam",
  display: "swap",
});

const playfair = localFont({
  src: "./fonts/PlayfairDisplay.ttf",
  weight: "400 900",
  variable: "--font-playfair",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: "Liu Shan Men | Taiwan Hotpot", template: "%s | Liu Shan Men" },
    description: t("Khám phá lẩu Đài Loan, xem menu từng chi nhánh và gửi yêu cầu đặt bàn tại Liu Shan Men."),
  };
}

async function LocalizedApp({ children }: { children: React.ReactNode }) {
  const { locale } = await getI18n();
  return <LanguageProvider locale={locale}>{children}</LanguageProvider>;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnam.variable} ${playfair.variable}`} suppressHydrationWarning>
      <head>
        {/* Keep the static root shell; apply the saved language before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var m=document.cookie.match(/(?:^|;\\s*)lsm-language=([^;]*)/);var l=m&&m[1];document.documentElement.lang=l==='en'||l==='zh-TW'?l:'vi'})()` }} />
      </head>
      <body><Suspense fallback={<p className="page-loading" role="status">Đang tải… / Loading… / 載入中…</p>}>
        <LocalizedApp>{children}</LocalizedApp>
        <Analytics />
      </Suspense></body>
    </html>
  );
}
