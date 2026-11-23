"use client";

import { useState, useTransition } from "react";
import { changeLanguage } from "@/app/language";
import { localeNames, locales, type Locale } from "@/lib/i18n";
import { useI18n } from "./LanguageProvider";

export default function LanguageSwitcher() {
  const { locale, t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  return <div className="language-control">
    <label className="language-picker">
      <span className="sr-only">{t("Ngôn ngữ")}</span>
      <select name="language" value={locale} disabled={pending} aria-busy={pending}
        onChange={(event) => {
          const next = event.target.value as Locale;
          setError(false);
          startTransition(async () => {
            try { await changeLanguage(next); } catch { setError(true); }
          });
        }}>
        {locales.map((value) => <option key={value} value={value} lang={value}>{localeNames[value]}</option>)}
      </select>
    </label>
    <span className="sr-only" role="status">{pending ? t("Đang thay đổi ngôn ngữ…") : ""}</span>
    {error && <p className="language-error" role="alert">{t("Chưa đổi được ngôn ngữ. Vui lòng thử lại.")}</p>}
  </div>;
}
