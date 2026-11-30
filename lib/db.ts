import "server-only";
import type { Booking, BookingHour, BookingStatus } from "@/lib/booking";
import type { BranchId } from "@/data/company";
import type { FeedbackStatus, FeedbackTicket } from "@/lib/feedback";
import type { AdminReport } from "@/lib/reports";

type DatabaseResource = "bookings" | "admins" | "admin_sessions" | "branch_booking_hours" | "feedback_tickets" | "promotions" | "rpc/booking_dashboard" | "rpc/admin_booking_dashboard" | "rpc/admin_reports" | "rpc/consume_rate_limits";

export function getDatabaseConfig() {
  const projectUrl = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!projectUrl || !secretKey?.startsWith("sb_secret_")) {
    throw new Error("Configure SUPABASE_URL and SUPABASE_SECRET_KEY on the server before using the database.");
  }
  if (new URL(projectUrl).protocol !== "https:") throw new Error("SUPABASE_URL must use HTTPS.");
  return { projectUrl, secretKey };
}

export async function databaseRequest<T = void>(resource: DatabaseResource, query: Record<string, string> = {}, options: RequestInit = {}): Promise<T> {
  const { projectUrl, secretKey } = getDatabaseConfig();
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

export async function getFeedbackTickets(branchId: BranchId | null, status: FeedbackStatus | "", page: number, filters: { start?: string; end?: string; id?: string } = {}) {
  const pageSize = 25;
  const query: Record<string, string> = {
    select: "id,ticket_number,branch_id,dining_at,customer_phone,staff_name,content,status,created_at",
    order: "created_at.desc,id.desc", limit: String(pageSize + 1), offset: String((page - 1) * pageSize),
  };
  if (branchId) query.branch_id = `eq.${branchId}`;
  if (status) query.status = `eq.${status}`;
  if (filters.id) query.id = `eq.${filters.id}`;
  const dates = [filters.start && `created_at.gte.${filters.start}T00:00:00+07:00`, filters.end && `created_at.lte.${filters.end}T23:59:59.999999+07:00`].filter(Boolean);
  if (dates.length) query.and = `(${dates.join(",")})`;
  const tickets = await databaseRequest<FeedbackTicket[]>("feedback_tickets", query);
  return { tickets: tickets.slice(0, pageSize), hasNext: tickets.length > pageSize };
}

export function getAdminReport(branchId: BranchId | null, start: string, end: string, page: number) {
  return databaseRequest<AdminReport>("rpc/admin_reports", {}, {
    method: "POST", body: JSON.stringify({ p_branch_id: branchId, p_start_date: start, p_end_date: end, p_page: page }),
  });
}

export function getAdminBookingDashboard(branchId: BranchId | null, status: BookingStatus | "", date: string, hoursBranchId: BranchId | null) {
  return databaseRequest<{
    counts: Record<BookingStatus, number>;
    bookings: Booking[];
    day_counts: Record<string, number>;
    hours: BookingHour[];
  }>("rpc/admin_booking_dashboard", {}, {
    method: "POST",
    body: JSON.stringify({ p_branch_id: branchId, p_status: status || null, p_date: date, p_hours_branch_id: hoursBranchId }),
  });
}
