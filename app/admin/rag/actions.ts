"use server";

import { getAdminAccess } from "@/lib/admin-session";
import { retrieveQuestionSources, type RagResult } from "@/lib/rag";
import { generateRagAnswer } from "@/lib/gemini-rag";

export async function askRag(_previous: RagResult, form: FormData): Promise<RagResult> {
  try {
    const access = await getAdminAccess();
    if (!access) return { error: "Vui lòng đăng nhập quản trị để thử hỏi đáp." };
    const question = String(form.get("question") ?? "").trim();
    if (!question || question.length > 1000) return { error: "Nhập câu hỏi từ 1 đến 1.000 ký tự." };
    // This playground exposes only curated public restaurant information.
    // All authenticated admins can test the same branch detection customers will use.
    const { branches, sources, language } = retrieveQuestionSources(question);
    return {
      question, branchId: branches.length === 1 ? branches[0].id : undefined, branchIds: branches.map(branch => branch.id),
      ...await generateRagAnswer(question, branches.map(branch => branch.name).join(", "), sources, branches, language),
    };
  } catch {
    return { error: "Chưa thể xử lý câu hỏi. Vui lòng thử lại hoặc đăng nhập lại." };
  }
}
