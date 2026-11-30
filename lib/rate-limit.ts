import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { databaseRequest } from "@/lib/db";
import { createTranslator, type Locale } from "@/lib/i18n";

type Budget = { scope: string; max: number; seconds: number; identity: "ip" | "username" | "global" };
const ipBudget: Budget = { scope: "request_ip", max: 120, seconds: 60, identity: "ip" };
const policies = {
  booking: [ipBudget,
    { scope: "booking_ip", max: 3, seconds: 300, identity: "ip" },
    { scope: "booking_daily", max: 20, seconds: 86400, identity: "ip" }],
  feedback: [ipBudget,
    { scope: "feedback_ip", max: 3, seconds: 300, identity: "ip" },
    { scope: "feedback_daily", max: 50, seconds: 86400, identity: "ip" }],
  chat: [ipBudget,
    { scope: "chat_ip", max: 6, seconds: 60, identity: "ip" },
    { scope: "chat_daily", max: 100, seconds: 86400, identity: "ip" },
    { scope: "chat_global", max: 30, seconds: 60, identity: "global" },
    { scope: "chat_global_daily", max: 1000, seconds: 86400, identity: "global" }],
  login: [ipBudget,
    { scope: "login_ip", max: 5, seconds: 900, identity: "ip" },
    { scope: "login_username", max: 10, seconds: 900, identity: "username" }],
  admin_entry: [ipBudget],
} as const satisfies Record<string, readonly Budget[]>;

type Policy = keyof typeof policies;
type Options = { locale?: Locale; username?: string };

async function clientIp() {
  const onVercel = process.env.VERCEL === "1";
  if (!onVercel && process.env.NODE_ENV !== "production") return "local";
  if (!onVercel && process.env.RATE_LIMIT_TRUST_PROXY !== "1") {
    throw new Error("A trusted proxy is required");
  }
  const requestHeaders = await headers();
  const forwarded = onVercel
    ? requestHeaders.get("x-vercel-forwarded-for") ?? requestHeaders.get("x-forwarded-for")
    : requestHeaders.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim();
  if (!ip || !isIP(ip)) throw new Error("Client IP is unavailable");
  // Equivalent IPv6 spellings must share a counter.
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname.slice(1, -1) : ip;
}

// Null admits the request. Errors stop work before writes, password hashing or AI calls.
export async function checkRateLimit(policy: Policy, options: Options = {}): Promise<string | null> {
  const t = createTranslator(options.locale ?? "vi");
  try {
    const secret = process.env.RATE_LIMIT_SECRET?.trim();
    if (!secret || !/^[0-9a-f]{64,128}$/i.test(secret)) throw new Error("Missing rate limit secret");
    const budgets: readonly Budget[] = policies[policy];
    const ip = budgets.some(budget => budget.identity === "ip") ? await clientIp() : "";
    const identities = { ip, username: options.username?.trim().toLowerCase(), global: "all" };
    const checks = budgets.map(budget => {
      const identity = identities[budget.identity];
      if (!identity || identity.length > 128) throw new Error("Missing rate limit identity");
      return {
        scope: budget.scope,
        subject_hash: createHmac("sha256", secret).update(JSON.stringify([budget.scope, identity])).digest("hex"),
        max_requests: budget.max,
        window_seconds: budget.seconds,
      };
    });
    const result = await databaseRequest<{ allowed: boolean; retry_after: number }>("rpc/consume_rate_limits", {}, {
      method: "POST", body: JSON.stringify({ p_checks: checks }),
    });
    if (typeof result?.allowed !== "boolean" || !Number.isInteger(result.retry_after)
      || result.retry_after < 0 || result.retry_after > 86400
      || (result.allowed && result.retry_after !== 0) || (!result.allowed && result.retry_after === 0)) {
      throw new Error("Invalid rate limit response");
    }
    return result.allowed ? null : t("Bạn thao tác quá nhanh. Vui lòng thử lại sau {seconds} giây.", { seconds: result.retry_after });
  } catch {
    // Never log IPs, account names, secrets or database responses.
    console.error("Rate limit check unavailable");
    return t("Tạm thời chưa kiểm tra được giới hạn. Vui lòng thử lại sau.");
  }
}
