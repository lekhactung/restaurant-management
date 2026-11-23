import "server-only";
import { cookies } from "next/headers";
import { createTranslator, localeCookie, parseLocale } from "@/lib/i18n";

export async function getI18n() {
  const locale = parseLocale((await cookies()).get(localeCookie)?.value);
  return { locale, t: createTranslator(locale) };
}
