"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authenticateAdmin, endAdminSession, getAdminBranch, startAdminSession } from "@/lib/admin-session";
import { databaseRequest } from "@/lib/db";

export async function signIn(_previous: string, form: FormData) {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  try {
    const account = await authenticateAdmin(username, String(form.get("password") ?? ""));
    if (!account) return "Tên đăng nhập hoặc mật khẩu không đúng.";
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
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return;
  const status = form.get("status");
  if (status !== "confirmed" && status !== "declined") return;

  await databaseRequest("bookings", { id: `eq.${id}`, branch_id: `eq.${branch.id}`, status: "eq.pending" }, {
    method: "PATCH", body: JSON.stringify({ status }),
  });
  revalidatePath("/admin");
}
