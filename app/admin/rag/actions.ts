"use server";

import type { RagResult } from "@/lib/rag";

export async function askRag(): Promise<RagResult> {
  return { error: "Chức năng thử hỏi đáp đã được tắt." };
}
