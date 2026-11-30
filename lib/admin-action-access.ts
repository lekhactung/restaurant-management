import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getAdminAccess } from "@/lib/admin-session";
import { checkRateLimit } from "@/lib/rate-limit";
import { createTranslator, type Locale } from "@/lib/i18n";

async function getVerifiedAccess(locale: Locale) {
  const t = createTranslator(locale);
  const unauthenticated = t("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  // Reject absent or malformed cookies without spending a database request.
  const token = (await cookies()).get("lsm_admin")?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return { access: null, error: unauthenticated, limited: false };
  const entryError = await checkRateLimit("admin_entry", { locale });
  if (entryError) return { access: null, error: entryError, limited: true };
  const access = await getAdminAccess();
  if (!access) return { access: null, error: unauthenticated, limited: false };
  // Once authenticated, business actions and page reads have no account quota.
  return { access, error: "", limited: false };
}

export async function getAdminActionAccess(locale: Locale) {
  return getVerifiedAccess(locale);
}

// Layout and page share admission once within a server render, never across users.
export const getAdminPageAccess = cache((locale: Locale) => getVerifiedAccess(locale));
