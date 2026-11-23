"use client";

import { useActionState } from "react";
import { signIn } from "@/app/admin/actions";

export default function AdminLogin() {
  const [error, action, pending] = useActionState(signIn, "");

  return (
    <form action={action} className="summary-card login-card">
      <h2>Đăng nhập quản trị</h2>
      <label className="field-label">Tên đăng nhập
        <input className="field-input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <label className="field-label">Mật khẩu
        <input className="field-input" name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
    </form>
  );
}
