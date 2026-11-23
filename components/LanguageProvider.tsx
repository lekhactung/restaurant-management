"use client";

import { createContext, useContext, useLayoutEffect } from "react";
import { createTranslator, type Locale } from "@/lib/i18n";

const LanguageContext = createContext<Locale>("vi");

export default function LanguageProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  useLayoutEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return <LanguageContext value={locale}>{children}</LanguageContext>;
}

export function useI18n() {
  const locale = useContext(LanguageContext);
  return { locale, t: createTranslator(locale) };
}
