import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { getBranch, type Branch } from "@/data/company";
import { hashAdminPassword, verifyAdminPassword } from "@/lib/admin-password";
import { databaseRequest } from "@/lib/db";

const cookieName = "lsm_admin";
const sessionSeconds = 60 * 60 * 8;
type AdminAccount = { id: string; auth_version: string; branch: Branch; isMaster: boolean };
type AdminRecord = { id: string; auth_version: string; branch_id: string; password_hash: string; is_active: boolean; is_master: boolean };
const sessionHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function authenticateAdmin(username: string, candidate: string): Promise<AdminAccount | null> {
  username = username.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{1,63}$/.test(username) || candidate.length < 24 || candidate.length > 128) return null;
  const [admin] = await databaseRequest<AdminRecord[]>("admins", {
    username: `eq.${username}`, select: "id,auth_version,branch_id,password_hash,is_active,is_master", limit: "1",
  });
  if (!admin) {
    // Spend the same password-hashing work for unknown accounts.
    await hashAdminPassword(candidate);
    return null;
  }
  const valid = await verifyAdminPassword(candidate, admin.password_hash);
  const branch = getBranch(admin.branch_id);
  return valid && admin.is_active && branch ? { id: admin.id, auth_version: admin.auth_version, branch, isMaster: admin.is_master === true } : null;
}

export const getAdminAccess = cache(async () => {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [session] = await databaseRequest<{
    auth_version: string | null;
    admin: { id: string; branch_id: string; is_active: boolean; is_master: boolean; auth_version: string } | null;
  }[]>("admin_sessions", {
    token_hash: `eq.${sessionHash(token)}`, expires_at: `gt.${Date.now()}`,
    select: "auth_version,admin:admins!inner(id,branch_id,is_active,is_master,auth_version)", limit: "1",
  });
  const admin = session?.admin;
  const branch = getBranch(admin?.branch_id);
  return admin?.is_active && session.auth_version === admin.auth_version && branch
    ? { id: admin.id, branch, isMaster: admin.is_master === true } : null;
});

export async function getAdminBranch(requestedId?: unknown) {
  const access = await getAdminAccess();
  if (!access) return null;
  return access.isMaster && requestedId !== undefined ? getBranch(requestedId) ?? null : access.branch;
}

export async function startAdminSession(account: AdminAccount) {
  const token = randomBytes(32).toString("base64url");
  await databaseRequest("admin_sessions", { expires_at: `lte.${Date.now()}` }, { method: "DELETE" });
  await databaseRequest("admin_sessions", {}, {
    method: "POST",
    body: JSON.stringify({ token_hash: sessionHash(token), admin_id: account.id, auth_version: account.auth_version, expires_at: Date.now() + sessionSeconds * 1000 }),
  });

  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: sessionSeconds,
    path: "/admin",
  });
}

export async function endAdminSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    await databaseRequest("admin_sessions", { token_hash: `eq.${sessionHash(token)}` }, { method: "DELETE" });
  }
  jar.set(cookieName, "", { maxAge: 0, path: "/admin" });
}
