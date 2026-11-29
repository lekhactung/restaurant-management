import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { RagResult, searchKnowledge } from "./rag";
import { normalizeVietnamese } from "./vietnamese-search";
import { SYSTEM_INSTRUCTION } from "./system-instruction";
import { detectRagLanguage, hasUntranslatedAnswerText, ragMissingAnswer, ragTranslationUnavailable, type RagLanguage } from "./rag-language";

type Sources = ReturnType<typeof searchKnowledge>;
function formatFallback(branchName: string, sources: Sources, branches: { id: string; name: string }[], language: RagLanguage) {
  const scope = branches.length ? branches : [{ id: sources[0].primaryBranchIds[0] ?? sources[0].branchIds[0], name: branchName }];
  const menuSources = sources.filter(source => source.answerFacts && source.answerLanguage === language);
  const titles = [...new Set(menuSources.map(source => source.answerTitle ?? source.title))];
  const facts = new Map<string, Set<string>>();
  const addFact = (text: string, branch: string) => {
    if (!facts.has(text)) facts.set(text, new Set());
    facts.get(text)!.add(branch);
  };
  for (const branch of scope) {
    const menu = menuSources.filter(source => source.branchIds.includes(branch.id));
    if (menu.length) {
      for (const source of menu) {
        for (const fact of source.answerFacts!) {
          const labelDish = titles.length > 1 && !/^(Giá chưa gồm VAT|Prices exclude)/.test(fact);
          addFact(labelDish ? `${source.answerTitle ?? source.title}: ${fact}` : fact, branch.name);
        }
      }
    } else {
      const primary = sources.find(source => source.primaryBranchIds.includes(branch.id));
      addFact(primary ? language === "vi" ? primary.content : primary.translatedContent ?? ragTranslationUnavailable[language] : ragMissingAnswer[language], branch.name);
    }
  }
  const groups = new Map<string, string[]>();
  for (const [fact, names] of facts) {
    const label = [...names].join(", ");
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(fact);
  }
  const allNames = scope.map(branch => branch.name).join(", ");
  const paragraphs = [...groups].sort(([a], [b]) => Number(a === allNames) - Number(b === allNames)).map(([label, texts]) => {
    const common = label === allNames && groups.size > 1;
    const text = texts.join(" ");
    const namesInText = label.split(", ").every(name => normalizeVietnamese(text).includes(normalizeVietnamese(name)));
    return `${scope.length > 1 && !common && !namesInText ? `${label}: ` : ""}${text}`;
  });
  return [titles.length === 1 ? titles[0] : "", ...paragraphs].filter(Boolean).join(menuSources.length ? "\n" : "\n\n");
}

export async function generateRagAnswer(question: string, branchName: string, sources: Sources, branches: { id: string; name: string }[] = [], language = detectRagLanguage(question)): Promise<RagResult> {
  if (!sources.length) return { answer: ragMissingAnswer[language], sources: [], mode: "no-source" };
  const fallbackAnswer = formatFallback(branchName, sources, branches, language);
  const fallback = (notice: string): RagResult => ({ answer: fallbackAnswer, sources, mode: "retrieval", notice });
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fallback("Chưa cấu hình GEMINI_API_KEY. Đang trả lời từ dữ liệu đã xác nhận.");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (!/^gemini-[a-z0-9.-]{1,80}$/.test(model)) return fallback("GEMINI_MODEL chưa hợp lệ. Đang trả lời từ dữ liệu đã xác nhận.");
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.interactions.create({
      model,
      store: false,
      system_instruction: SYSTEM_INSTRUCTION,
      input: JSON.stringify({ branch: branchName, branches, question, response_language: language, sources: sources.map(({ id, branchIds, primaryBranchIds, title, content, translatedContent, answerFacts, answerTitle }) => ({ id, branch_ids: branchIds, primary_for_branch_ids: primaryBranchIds, title, content: translatedContent ?? content, answer_title: answerTitle, answer_facts: answerFacts })) }),
      generation_config: { max_output_tokens: 2000 },
      response_format: {
        type: "text", mime_type: "application/json",
        schema: {
          type: "object", additionalProperties: false,
          properties: {
            answer: { type: "string" },
            source_ids: { type: "array", items: { type: "string", enum: sources.map(source => source.id) } },
          },
          required: ["answer", "source_ids"],
        },
      },
    }, { timeout: 30000, maxRetries: 0 });
    if (response.status !== "completed" || !response.output_text) return fallback("Gemini chưa trả lời hoàn chỉnh. Đang trả lời từ dữ liệu đã xác nhận.");
    const result: unknown = JSON.parse(response.output_text);
    if (!result || typeof result !== "object" || !("answer" in result) || !("source_ids" in result)
      || typeof result.answer !== "string" || !result.answer.trim() || result.answer.length > 6000
      || !Array.isArray(result.source_ids) || !result.source_ids.every(id => typeof id === "string" && sources.some(source => source.id === id))) {
      return fallback("Phản hồi Gemini chưa có nguồn hợp lệ. Đang trả lời từ dữ liệu đã xác nhận.");
    }
    if (!result.source_ids.length) return { answer: ragMissingAnswer[language], sources: [], mode: "no-source" };
    const ids = result.source_ids;
    const answer = result.answer.trim();
    // Proper names may stay Vietnamese; explanations must use the requested language.
    const untranslatedText = hasUntranslatedAnswerText(answer, sources.map(source => source.title));
    if (detectRagLanguage(answer, language) !== language || (language !== "vi" && untranslatedText)
      || (language === "zh-TW" && !/\p{Script=Han}/u.test(answer))) return fallback("Gemini chưa trả lời đúng ngôn ngữ. Đang trả lời từ dữ liệu đã xác nhận.");
    const citedSources = sources.filter(source => ids.includes(source.id));
    const missingBranch = branches.some(branch => {
      const hasSource = sources.some(source => source.branchIds.includes(branch.id));
      return !normalizeVietnamese(answer).includes(normalizeVietnamese(branch.name))
        || (hasSource && !citedSources.some(source => source.branchIds.includes(branch.id)));
    });
    if (branches.length > 1 && missingBranch) return fallback("Gemini chưa trả lời đủ các chi nhánh. Đang hiển thị nội dung theo từng nguồn.");
    return { answer, sources: citedSources, mode: "gemini", model };
  } catch (error) {
    // Never expose upstream messages, request objects or headers containing credentials.
    const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : undefined;
    const notice = status === 429 ? "Gemini đã chạm hạn mức. Vui lòng thử lại sau."
      : status === 401 || status === 403 ? "Gemini từ chối xác thực. Kiểm tra API key và quyền của project."
      : status === 404 ? "Model Gemini chưa khả dụng cho project. Kiểm tra GEMINI_MODEL."
      : "Chưa kết nối được Gemini hoặc phản hồi chưa hợp lệ.";
    return fallback(`${notice} Đang trả lời từ dữ liệu đã xác nhận.`);
  }
}
