import { ragKnowledge } from "../data/rag-knowledge";
import { ragMenuAliases, ragMenuItems } from "../data/rag-menu";
import { ragTanBinhMenuItems } from "../data/rag-menu-tan-binh";
import { ragQuestionGroups } from "../data/rag-questions";
import { customerFaqQuestions } from "../data/chat-faq";
import { createTranslator } from "./i18n";
import { normalizeVietnamese as normalize, vietnameseSearchTokens as tokens } from "./vietnamese-search";
import { detectRagLanguage, englishIngredientList, englishMenuName, englishMenuVariant, ragSearchText, type RagLanguage } from "./rag-language";

const branchNames = [
  { id: "quan-7", name: "Quận 7", pattern: /\b(?:quan\s*7|q\s*7|district\s*7|d\s*7)\b/ },
  { id: "binh-tan", name: "Bình Tân", pattern: /\bbinh\s+tan\b/ },
  { id: "tan-binh", name: "Tân Bình", pattern: /\btan\s+binh\b/ },
];

const menuCatalog = [...ragMenuItems, ...ragTanBinhMenuItems];
const faqQuestions = [...new Set([...ragQuestionGroups.flatMap(group => group.questions.map(item => item.question)), ...customerFaqQuestions])];
const menuText = (text: string) => normalize(text).replace(/[^a-z0-9]+/g, " ").trim();

export type RagSource = {
  id: string; branchIds: string[]; title: string; content: string; source: string;
  score: number; matchingTerms: string[]; topicMatches: number; primaryBranchIds: string[];
  answerFacts?: string[];
  answerLanguage?: RagLanguage; answerTitle?: string;
  translatedContent?: string;
};

export function detectBranches(question: string) {
  const text = normalize(question).replace(/[.-]/g, " ");
  return branchNames.filter(branch => branch.pattern.test(text));
}

export function searchKnowledge(question: string, branchId: string, language = detectRagLanguage(question), queryLanguage = language): RagSource[] {
  if (!["quan-7", "binh-tan", "tan-binh"].includes(branchId)) throw new Error("Invalid branch");
  const normalized = normalize(question).replace(/[’‘]/g, "'");
  if (detectBranches(question).some(branch => branch.id !== branchId)) return [];
  const guide = ragKnowledge.find(document => document.branchIds.includes(branchId) && document.questionPattern?.test(normalized));
  if (guide) return [{
    id: guide.id, branchIds: guide.branchIds, title: guide.title, content: guide.content, source: guide.source,
    translatedContent: language === "vi" ? undefined : guide.translations?.[language === "en" ? 0 : 1],
    score: 100, matchingTerms: tokens(question), topicMatches: 1, primaryBranchIds: [branchId],
  }];
  const policyQuestion = /quay|tu phuc vu|dung chung|di ung|thanh vien|sinh nhat|\ballerg|\bhow spicy\b|\bspiciness\b|\b(?:less|more|not|very|too) spicy\b|\bis\b.+\bspicy\s*[?.!]*$|\bshar(?:e|ing)\b|\bmembership\b/.test(normalized);
  const queryText = ` ${menuText(question)} `;
  let menuItems = policyQuestion ? [] : menuCatalog.flatMap(item => {
    const matches = [item.name, englishMenuName(item.name), englishMenuName(item.name, item.variant), ...(ragMenuAliases[item.name] ?? []), ...(item.aliases ?? [])]
      .map(menuText).filter(name => queryText.includes(` ${name} `)).sort((a, b) => b.length - a.length);
    return matches.length ? [{ ...item, matchedName: matches[0] }] : [];
  });
  if (/\b(?:doi|thay)\b/.test(normalized)) menuItems = menuItems.filter(item => item.group === "Phụ thu lựa chọn trong lẩu");
  if (menuItems.length) {
    // Resolve a full name before branch filtering so an unavailable dish cannot fall back to another dish's alias.
    menuItems = menuItems.filter(item => !menuItems.some(other => other.matchedName.length > item.matchedName.length && other.matchedName.includes(item.matchedName)));
    menuItems = menuItems.filter(item => (item.branchIds ?? ["quan-7", "binh-tan"]).includes(branchId));
    if (!menuItems.length) return [];
    const hotpots = menuItems.filter(item => item.name.startsWith("Lẩu"));
    const combos = menuItems.filter(item => item.name.startsWith("Combo"));
    if (hotpots.length) menuItems = hotpots;
    else if (combos.length) menuItems = combos;
    const variants = menuItems.filter(item => item.variant && [item.variant, englishMenuVariant(item.variant)].some(variant => queryText.includes(` ${menuText(variant)} `)));
    if (variants.length) menuItems = variants;
    menuItems.sort((a, b) => b.matchedName.length - a.matchedName.length);
    const choices = menuItems.map(item => item.variant ? `${item.name} – ${item.variant}` : item.name);
    const ambiguous = new Set(menuItems.map(item => item.matchedName)).size < choices.length;
    const clarification = ambiguous ? `Tên gọi này có nhiều lựa chọn: ${choices.join("; ")}. ` : "";
    const asksIngredients = /\b(nguyen lieu|thanh phan|gom|co gi|gia vi|ingredients?|contains?|includes?|included|made (?:of|with))\b|\bwhat(?:'s| is|s)?\s+(?:in|inside)\b|\b(?:is|are) there\b.+\bin\b|\bdoes\b.+\bhave\b|\b(?:is|are)\b.*\b(?:vegan|vegetarian)\s*[?.!]*$/.test(normalized);
    const asksQuantity = /\b(dinh luong|grams?|gr|kg|so lat|may lat|bao nhieu thit|bao nhieu g|quantity|weight|slices?|how much meat)\b/.test(normalized);
    const asksPortion = /\b(khau phan|may nguoi|bao nhieu nguoi|danh cho|suat an|how many (?:people|persons)|serves?|servings?|portion size)\b/.test(normalized);
    const asksAvailability = /\b(con ban|het mon|con mon|co ban|ban khong|available|in stock|sold out|do you (?:have|serve|sell))\b/.test(normalized);
    const asksPrice = /\bgia\b(?!\s+vi\b)|bao nhieu tien|bao nhieu dong|\b(prices?|costs?|how expensive|how much (?:is|does|for))\b/.test(normalized)
      || (!(asksIngredients || asksQuantity || asksPortion || asksAvailability) && (language !== "en" || !/\b(what|whats|how|why|is|are|can|does|do|could|would)\b/.test(normalized)));
    return menuItems.slice(0, 3).map((item, index) => {
      const title = item.variant ? `${item.name} – ${item.variant}` : item.name;
      const shortPrice = item.priceVnd === null ? "Giá bán chưa được bổ sung, hỏi nhân viên để xác nhận." : `${new Intl.NumberFormat("vi-VN").format(item.priceVnd)} đồng/${item.unit}.`;
      const price = item.priceVnd === null ? shortPrice : `Giá niêm yết ${shortPrice.slice(0, -1)}, chưa gồm VAT 8%.`;
      const ingredients = item.ingredients ? `Nguyên liệu đã xác nhận: ${item.ingredients}.` : "Chưa có danh sách nguyên liệu riêng được xác nhận.";
      const portion = ["MON-027", "MON-028"].includes(item.id) ? "Có bán riêng theo phần." : item.group === "Combo" ? "Số người tham khảo cho combo chưa được xác nhận." : item.name.startsWith("Lẩu") ? "Một phần lẩu thông thường dành cho 1 người." : "";
      const availability = "Một vài món có thay đổi, liên hệ nhà hàng/fanpage để xác nhận món còn bán.";
      const answerFacts = [
        ...(asksPrice ? [shortPrice, item.priceVnd === null ? "" : "Giá chưa gồm VAT 8%."] : []),
        ...(asksIngredients ? [ingredients] : []),
        ...(asksQuantity ? [item.quantityNote ?? "Chưa có định lượng từng nguyên liệu được xác nhận."] : []),
        ...(asksPortion ? [portion || "Chưa có khẩu phần cụ thể được xác nhận."] : []),
        ...(asksAvailability ? [availability] : []),
        item.note ?? "",
      ].filter(Boolean);
      const translatedIngredients = item.ingredients ? englishIngredientList(item.ingredients) : null;
      const englishUnit = ({ "lẩu": "hotpot", "phần": "portion", "combo": "combo", "cái": "item", "lựa chọn": "selection" } as Record<string, string>)[item.unit] ?? "unit";
      const englishFacts = [
        ...(asksPrice ? item.priceVnd === null ? ["The price has not been confirmed; please ask the restaurant."] : [`${new Intl.NumberFormat("en-GB").format(item.priceVnd)} VND/${englishUnit}.`, "Prices exclude 8% VAT."] : []),
        ...(asksIngredients ? [translatedIngredients ? `Confirmed ingredients: ${translatedIngredients}.` : item.ingredients ? "The full English ingredient list is not available; please check with the restaurant." : "The ingredient list has not been confirmed."] : []),
        ...(asksQuantity ? [item.quantityNote ? "Tân Bình uses different ingredient quantities from Quận 7/Bình Tân; exact weights and counts have not been confirmed." : "Exact ingredient weights and counts have not been confirmed."] : []),
        ...(asksPortion ? [["MON-027", "MON-028"].includes(item.id) ? "Sold separately by portion." : item.group === "Combo" ? "The recommended serving size for this combo has not been confirmed." : item.name.startsWith("Lẩu") ? "One standard hotpot serves one person." : "A specific serving size has not been confirmed."] : []),
        ...(asksAvailability ? ["Some dishes may have changed. Contact the restaurant or fanpage to confirm availability."] : []),
        ...(item.note?.includes("Chỉ bán mang về") ? ["Takeaway only."] : []),
      ];
      if (!englishFacts.length) englishFacts.push("Which detail would you like to know: ingredients, price, serving size, or availability?");
      return {
        id: `menu-${item.id}`, branchIds: item.branchIds ?? ["quan-7", "binh-tan"], title,
        content: `${clarification}${title} theo menu ${branchId === "tan-binh" ? "Tân Bình" : "Quận 7/Bình Tân"}. ${price} ${ingredients} ${portion} ${item.quantityNote ?? ""} ${item.note ?? ""} Thành phần này chưa xác nhận đầy đủ gia vị, nước dùng hoặc nguy cơ tiếp xúc chéo; khách có dị ứng cần hỏi nhân viên. ${availability}`,
        answerFacts: language === "en" ? englishFacts : answerFacts,
        answerLanguage: language === "en" ? "en" : "vi", answerTitle: language === "en" ? englishMenuName(item.name, item.variant) : title,
        source: item.source, score: 100 + item.name.length, matchingTerms: tokens(item.name), topicMatches: tokens(item.name).length,
        primaryBranchIds: index === 0 ? [branchId] : [],
      };
    });
  }
  // Do not invent prices when no known menu item matches.
  if (/\b(gia|bao nhieu tien|bao nhieu dong)\b/.test(normalized) && /(lau|mon|combo|thit|rau|hai san)/.test(normalized)
    && !/(chung|phu phi|vat|thue|ngay le|dat ban|giam gia|uu dai|khuyen mai)/.test(normalized)) return [];
  const queryTextForKnowledge = branchNames.reduce((text, branch) => text.replace(branch.pattern, " "), normalized);
  const query = tokens(queryLanguage === "en" ? ragSearchText(queryTextForKnowledge) : queryTextForKnowledge);
  const documents = ragKnowledge.filter(document => document.branchIds.includes(branchId) && !document.questionPattern);
  const indexed = documents.map(document => ({ document, words: tokens(`${document.title} ${document.keywords} ${document.content}`) }));
  // ponytail: lexical retrieval for the small approved corpus; add embeddings when paraphrase evaluation requires them.
  return indexed.map(({ document, words }) => {
    const matching = query.filter(word => words.includes(word));
    const titleWords = tokens(document.title);
    const topicWords = tokens(`${document.title} ${document.keywords}`);
    const topicMatches = query.filter(word => topicWords.includes(word)).length;
    const score = matching.reduce((total, word) => {
      const frequency = indexed.filter(item => item.words.includes(word)).length;
      return total + Math.log(1 + documents.length / frequency) * (titleWords.includes(word) ? 2 : 1);
    }, 0);
    return { id: document.id, branchIds: document.branchIds, title: document.title, content: document.content, source: document.source, score, matchingTerms: matching, topicMatches };
  }).filter(item => item.score >= 2 && item.matchingTerms.length / query.length >= 0.6
    && item.topicMatches >= Math.min(2, query.length))
    .sort((a, b) => b.score - a.score).slice(0, 3)
    .map((source, index) => ({ ...source, primaryBranchIds: index === 0 ? [branchId] : [] }));
}

export function retrieveQuestionSources(question: string, preferredLanguage: RagLanguage = "vi") {
  // Translated FAQ copy keeps the original retrieval intent and branch scope.
  const t = createTranslator(preferredLanguage);
  const sourceQuestion = faqQuestions.find(original => t(original) === question) ?? question;
  const language = sourceQuestion !== question ? preferredLanguage : detectRagLanguage(question, preferredLanguage);
  const detected = detectBranches(sourceQuestion);
  const branches = (detected.length ? detected : branchNames).map(({ id, name }) => ({ id, name }));
  const searchQuestion = branchNames.reduce((text, branch) => text.replace(branch.pattern, " "), normalize(sourceQuestion).replace(/[.-]/g, " "));
  const matches = branches.flatMap(branch => searchKnowledge(searchQuestion, branch.id, language, sourceQuestion !== question ? "vi" : language));
  const uniqueSources = new Map<string, typeof matches[number]>();
  for (const source of matches) {
    const existing = uniqueSources.get(source.id);
    if (existing) existing.primaryBranchIds.push(...source.primaryBranchIds);
    else uniqueSources.set(source.id, source);
  }
  const sources = [...uniqueSources.values()];
  return { branches, sources, language };
}

export type RagResult = {
  error?: string; answer?: string; sources?: ReturnType<typeof searchKnowledge>; question?: string; branchId?: string; branchIds?: string[];
  mode?: "gemini" | "retrieval" | "no-source"; model?: string; notice?: string;
};
