import "server-only";
import type { Booking, BookingStatus } from "@/lib/booking";
import type { BranchId } from "@/data/company";

type DatabaseResource = "bookings" | "admins" | "admin_sessions" | "rpc/booking_dashboard";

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
    await response.body?.cancel();
    // Keep database responses, customer data and credentials out of error messages.
    throw new Error(`Supabase ${resource} request failed (HTTP ${response.status}).`);
  }
  const body = await response.text();
  return body ? JSON.parse(body) as T : undefined as T;
}

export function getBookingDashboard(branchId: BranchId, status: BookingStatus | "") {
  return databaseRequest<{ counts: Record<BookingStatus, number>; bookings: Booking[] }>("rpc/booking_dashboard", {}, {
    method: "POST",
    body: JSON.stringify({ p_branch_id: branchId, p_status: status || null }),
  });
}
