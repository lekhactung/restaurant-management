import type { Metadata } from "next";
import localFont from "next/font/local";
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

export const metadata: Metadata = {
  title: { default: "Liu Shan Men | Taiwan Hotpot", template: "%s | Liu Shan Men" },
  description: "Khám phá lẩu Đài Loan và gửi yêu cầu đặt bàn tại Liu Shan Men Quận 7 hoặc Bình Tân.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnam.variable} ${playfair.variable}`}>
      <body>{children}</body>
    </html>
  );
}
