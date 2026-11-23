import "server-only";
import type { Booking, BookingHour, BookingStatus } from "@/lib/booking";
import type { BranchId } from "@/data/company";

type DatabaseResource = "bookings" | "admins" | "admin_sessions" | "branch_booking_hours" | "rpc/booking_dashboard";

export async function databaseRequest<T = void>(resource: DatabaseResource, query: Record<string, string> = {}, options: RequestInit = {}): Promise<T> {
  const projectUrl = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!projectUrl || !secretKey?.startsWith("sb_secret_")) {
    throw new Error("Configure SUPABASE_URL and SUPABASE_SECRET_KEY on the server before using the database.");
  }
  const url = new URL(`/rest/v1/${resource}`, projectUrl);
  if (url.protocol !== "https:") throw new Error("SUPABASE_URL must use HTTPS.");
  url.search = new URLSearchParams(query).toString();
  const headers = new Headers(options.headers);
  headers.set("apikey", secretKey);
  headers.set("Content-Type", "application/json");

  const response = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null;
    const code = typeof failure?.code === "string" && /^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(failure.code) ? failure.code : "";
    const constraint = (code === "23514" || code === "23505") && typeof failure?.message === "string"
      ? failure.message.match(/constraint "(bookings_[a-z_]{1,60})"/)?.[1] : undefined;
    // Log only error codes and constraint identifiers, never upstream messages or row details.
    throw new Error(`Supabase ${resource} request failed (HTTP ${response.status}${code ? `, code ${code}` : ""}${constraint ? `, constraint ${constraint}` : ""}).`);
  }
  if (options.method === "HEAD") {
    const total = response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
    if (total === undefined) throw new Error(`Supabase ${resource} count response is missing an exact total.`);
    return Number(total) as T;
  }
  const body = await response.text();
  return body ? JSON.parse(body) as T : undefined as T;
}

export function getBookingHours(branchId?: BranchId) {
  const query: Record<string, string> = { select: "branch_id,weekday,last_booking_time", order: "branch_id,weekday" };
  if (branchId) query.branch_id = `eq.${branchId}`;
  return databaseRequest<BookingHour[]>("branch_booking_hours", query);
}

export function getBookingDashboard(branchId: BranchId | null, status: BookingStatus | "", date = "") {
  return databaseRequest<{ counts: Record<BookingStatus, number>; bookings: Booking[] }>("rpc/booking_dashboard", {}, {
    method: "POST",
    body: JSON.stringify({ p_branch_id: branchId, p_status: status || null, p_date: date || null }),
  });
}

export async function getBookingDayCounts(branchId: BranchId | null, dates: string[]) {
  // ponytail: seven HEAD requests per week; group counts in the RPC if traffic grows.
  const counts = await Promise.all(dates.map(async (date) => {
    const query: Record<string, string> = { select: "id", date: `eq.${date}` };
    if (branchId) query.branch_id = `eq.${branchId}`;
    const count = await databaseRequest<number>("bookings", query, {
      method: "HEAD", headers: { Prefer: "count=exact" },
    });
    return [date, count] as const;
  }));
  return Object.fromEntries(counts);
}
