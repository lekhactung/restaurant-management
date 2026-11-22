import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { branches, getBranch, type Branch, type BranchId } from "@/data/company";
import { databaseRequest } from "@/lib/db";

const cookieName = "lsm_admin";
const sessionSeconds = 60 * 60 * 8;
const accounts = {
  "quan-7": { username: "quan7", passwordKey: "ADMIN_QUAN7_PASSWORD" },
  "binh-tan": { username: "binhtan", passwordKey: "ADMIN_BINHTAN_PASSWORD" },
} satisfies Record<BranchId, { username: string; passwordKey: string }>;

function adminPassword(branchId: BranchId) {
  const password = process.env[accounts[branchId].passwordKey];
  const minimumLength = process.env.NODE_ENV === "development" ? 6 : 24;
  return password && password.length >= minimumLength ? password : null;
}

export function authenticateAdmin(username: string, candidate: string) {
  const branch = branches.find(({ id }) => accounts[id].username === username);
  if (!branch) return null;
  const password = adminPassword(branch.id);
  if (!password) return null;

  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(candidate), hash(password)) ? { branch, password } : null;
}

function sessionHash(token: string, password: string) {
  return createHmac("sha256", password).update(token).digest("hex");
}

function readSession(token: string | undefined) {
  if (!token) return null;
  const branch = getBranch(token.split(".", 1)[0]);
  const password = branch && adminPassword(branch.id);
  return branch && password ? { branch, hash: sessionHash(token, password) } : null;
}

export async function getAdminBranch() {
  const session = readSession((await cookies()).get(cookieName)?.value);
  if (!session) return null;
  const active = await databaseRequest<{ token_hash: string }[]>("admin_sessions", {
    token_hash: `eq.${session.hash}`, expires_at: `gt.${Date.now()}`, select: "token_hash", limit: "1",
  });
  return active.length ? session.branch : null;
}

export async function startAdminSession({ branch, password }: { branch: Branch; password: string }) {
  const token = `${branch.id}.${randomBytes(32).toString("base64url")}`;
  await databaseRequest("admin_sessions", { expires_at: `lte.${Date.now()}` }, { method: "DELETE" });
  await databaseRequest("admin_sessions", {}, {
    method: "POST",
    body: JSON.stringify({ token_hash: sessionHash(token, password), expires_at: Date.now() + sessionSeconds * 1000 }),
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
  const session = readSession(jar.get(cookieName)?.value);
  if (session) {
    await databaseRequest("admin_sessions", { token_hash: `eq.${session.hash}` }, { method: "DELETE" });
  }
  jar.set(cookieName, "", { maxAge: 0, path: "/admin" });
}
