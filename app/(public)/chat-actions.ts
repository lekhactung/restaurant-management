"use server";

import { headers } from "next/headers";
import { retrieveQuestionSources } from "@/lib/rag";
import { generateRagAnswer } from "@/lib/gemini-rag";
import { getI18n } from "@/lib/locale";

export type CustomerChatResult = { answer?: string; error?: string };

// ponytail: limits live in this server process; use a shared store for multiple replicas.
let windowEnds = 0;
let requests = 0;
const visitors = new Map<string, number>();

export async function askCustomerChat(input: unknown): Promise<CustomerChatResult> {
  if (typeof input !== "string" || !input.trim() || input.trim().length > 1000) {
    return { error: "Nhập câu hỏi từ 1 đến 1.000 ký tự." };
  }
  try {
    const requestHeaders = await headers();
    const visitor = requestHeaders.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 128) || "unknown";
    if (Date.now() >= windowEnds) {
      windowEnds = Date.now() + 60_000;
      requests = 0;
      visitors.clear();
    }
    const count = visitors.get(visitor) ?? 0;
    if (requests >= 30 || count >= 6) return { error: "Bạn vui lòng đợi một phút rồi gửi thêm câu hỏi nhé." };
    requests++;
    visitors.set(visitor, count + 1);

    // Only the server selects branches and sources for this public question.
    const question = input.trim();
    const { locale } = await getI18n();
    const { branches, sources, language } = retrieveQuestionSources(question, locale);
    const result = await generateRagAnswer(question, branches.map(branch => branch.name).join(", "), sources, branches, language);
    // Provider notices, source metadata and server configuration stay in the admin playground.
    if (result.answer) return { answer: result.answer };
  } catch {
    // Never return provider errors or request details to the customer.
  }
  return { error: "Chưa gửi được câu hỏi. Vui lòng thử lại sau." };
}
