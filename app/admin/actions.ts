"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authenticateAdmin, endAdminSession, getAdminBranch, startAdminSession } from "@/lib/admin-session";
import { getDatabase } from "@/lib/db";

export async function signIn(_previous: string, form: FormData) {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const account = authenticateAdmin(username, String(form.get("password") ?? ""));
  if (!account) return "Tên đăng nhập hoặc mật khẩu không đúng.";

  try {
    await startAdminSession(account);
  } catch (error) {
    console.error("Admin session storage error", error);
    return "Chưa thể đăng nhập. Vui lòng thử lại sau.";
  }
  redirect("/admin");
}

export async function signOut() {
  await endAdminSession();
  redirect("/admin");
}

export async function reviewBooking(form: FormData) {
  const branch = await getAdminBranch();
  if (!branch) redirect("/admin");
  const id = String(form.get("id") ?? "");
  const status = form.get("status");
  if (status !== "confirmed" && status !== "declined") return;

  getDatabase().prepare("UPDATE bookings SET status = ? WHERE id = ? AND branch_id = ? AND status = 'pending'")
    .run(status, id, branch.id);
  revalidatePath("/admin");
}
