"use server";

import { retrieveQuestionSources } from "@/lib/rag";
import { generateRagAnswer } from "@/lib/gemini-rag";
import { getI18n } from "@/lib/locale";
import { checkRateLimit } from "@/lib/rate-limit";

export type CustomerChatResult = { answer?: string; error?: string };

export async function askCustomerChat(input: unknown): Promise<CustomerChatResult> {
  if (typeof input !== "string" || !input.trim() || input.trim().length > 1000) {
    return { error: "Nhập câu hỏi từ 1 đến 1.000 ký tự." };
  }
  try {
    const { locale } = await getI18n();
    const blocked = await checkRateLimit("chat", { locale });
    if (blocked) return { error: blocked };

    // Only the server selects branches and sources for this public question.
    const question = input.trim();
    const { branches, sources, language } = retrieveQuestionSources(question, locale);
    const result = await generateRagAnswer(question, branches.map(branch => branch.name).join(", "), sources, branches, language);
    // Provider notices, source metadata and server configuration stay in the admin playground.
    if (result.answer) return { answer: result.answer };
  } catch {
    // Never return provider errors or request details to the customer.
  }
  return { error: "Chưa gửi được câu hỏi. Vui lòng thử lại sau." };
}
