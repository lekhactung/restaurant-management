"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { branches, getBranch } from "@/data/company";
import { getAdminAccess } from "@/lib/admin-session";
import { databaseRequest } from "@/lib/db";
import { getI18n } from "@/lib/locale";
import { uploadPromotionBanner } from "@/lib/promotion-store";
import { countPromotionWords, maxPromotionWords, type Promotion, type PromotionResult } from "@/lib/promotions";

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function refreshPromotions() {
  revalidatePath("/admin/promotions");
  revalidatePath("/promotions");
  revalidatePath("/");
}

export async function savePromotion(_previous: PromotionResult, form: FormData): Promise<PromotionResult> {
  const { t } = await getI18n();
  try {
    const access = await getAdminAccess();
    if (!access) return { error: t("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.") };
    const id = String(form.get("id") ?? "");
    const revision = String(form.get("revision") ?? "");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const description_en = String(form.get("description_en") ?? "").trim();
    const description_zh_tw = String(form.get("description_zh_tw") ?? "").trim();
    const visibility = form.get("visibility");
    if (!uuid.test(id) || (revision && !uuid.test(revision)) || !title || title.length > 120
      || /[\r\n]/.test(title)
      || (visibility !== "visible" && visibility !== "hidden")) {
      return { error: t("Nhập tiêu đề một dòng, tối đa 120 ký tự và chọn trạng thái hợp lệ.") };
    }
    if (!description || [description, description_en, description_zh_tw].some(value => countPromotionWords(value) > maxPromotionWords)) {
      return { error: t("Nhập mô tả tiếng Việt. Mỗi bản mô tả tối đa 5.000 từ.") };
    }
    const requestedBranches = form.getAll("branchIds");
    if (!requestedBranches.length || requestedBranches.some(value => !getBranch(value))) return { error: t("Vui lòng chọn ít nhất một chi nhánh hợp lệ.") };
    const branchIds = branches.filter(branch => requestedBranches.includes(branch.id)).map(branch => branch.id);
    if (!access.isMaster && (branchIds.length !== 1 || branchIds[0] !== access.branch.id)) {
      return { error: t("Bạn chỉ có quyền quản lý ưu đãi riêng của chi nhánh mình.") };
    }
    const query: Record<string, string> = { id: `eq.${id}`, revision: `eq.${revision}`, select: "id" };
    if (!access.isMaster) query.branch_ids = `eq.{${access.branch.id}}`;
    let existing: Pick<Promotion, "banner_path"> | undefined;
    if (revision) {
      [existing] = await databaseRequest<Pick<Promotion, "banner_path">[]>("promotions", { ...query, select: "banner_path" });
      if (!existing) return { error: t("Tin đã thay đổi hoặc bạn không có quyền sửa. Vui lòng tải lại trang.") };
    }
    const file = form.get("banner");
    let bannerPath = existing?.banner_path;
    if (file instanceof File && file.size > 0) {
      const uploaded = await uploadPromotionBanner(id, file);
      if (!uploaded) return { error: t("Chọn ảnh JPG, PNG hoặc WebP hợp lệ, tối đa 3 MB.") };
      bannerPath = uploaded;
    }
    if (!bannerPath) return { error: t("Vui lòng tải ảnh banner lên.") };
    const data = { ...(!revision ? { id } : {}), branch_ids: branchIds, branch_id: branchIds.length === 1 ? branchIds[0] : null,
      title, description, description_en, description_zh_tw, banner_path: bannerPath, is_visible: visibility === "visible", revision: randomUUID() };
    const changed = await databaseRequest<{ id: string }[]>("promotions", revision ? query : { select: "id" }, {
      method: revision ? "PATCH" : "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(data),
    });
    if (!changed.length) return { error: t("Tin đã thay đổi hoặc bạn không có quyền sửa. Vui lòng tải lại trang.") };
    refreshPromotions();
    return { success: t("Đã lưu tin ưu đãi.") };
  } catch {
    return { error: t("Chưa lưu được tin ưu đãi. Vui lòng thử lại sau.") };
  }
}

export async function togglePromotion(_previous: PromotionResult, form: FormData): Promise<PromotionResult> {
  const { t } = await getI18n();
  try {
    const access = await getAdminAccess();
    if (!access) return { error: t("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.") };
    const id = String(form.get("id") ?? "");
    const revision = String(form.get("revision") ?? "");
    const visible = form.get("visible");
    if (!uuid.test(id) || !uuid.test(revision) || (visible !== "true" && visible !== "false")) return { error: t("Thông tin ưu đãi không hợp lệ.") };
    const query: Record<string, string> = { id: `eq.${id}`, revision: `eq.${revision}`, select: "id" };
    if (!access.isMaster) query.branch_ids = `eq.{${access.branch.id}}`;
    const changed = await databaseRequest<{ id: string }[]>("promotions", query, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ is_visible: visible === "true", revision: randomUUID() }),
    });
    if (!changed.length) return { error: t("Tin đã thay đổi hoặc bạn không có quyền sửa. Vui lòng tải lại trang.") };
    refreshPromotions();
    return { success: t("Đã cập nhật hiển thị ưu đãi.") };
  } catch {
    return { error: t("Chưa cập nhật được ưu đãi. Vui lòng thử lại sau.") };
  }
}
