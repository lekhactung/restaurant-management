"use server";

import { cookies } from "next/headers";
import { localeCookie, locales, type Locale } from "@/lib/i18n";

export async function changeLanguage(locale: Locale) {
  if (!locales.includes(locale)) throw new Error("Unsupported language");
  (await cookies()).set(localeCookie, locale, {
    path: "/", maxAge: 365 * 24 * 60 * 60, sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
