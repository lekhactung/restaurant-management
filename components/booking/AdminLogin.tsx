"use client";

import { useI18n } from "@/components/LanguageProvider";

import { useActionState } from "react";
import { signIn } from "@/app/admin/actions";

export default function AdminLogin() {
  const { t } = useI18n();
  const [error, action, pending] = useActionState(signIn, "");

  return (
    <form action={action} className="summary-card login-card">
      <h2>{t("Đăng nhập quản trị")}</h2>
      <label className="field-label">{t("Tên đăng nhập")}
        <input className="field-input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <label className="field-label">{t("Mật khẩu")}
        <input className="field-input" name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? t("Đang đăng nhập…") : t("Đăng nhập")}</button>
    </form>
  );
}
