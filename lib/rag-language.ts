import { normalizeVietnamese } from "./vietnamese-search";
import type { Locale } from "./i18n";

export type RagLanguage = Locale;

export function detectRagLanguage(question: string, preferred: RagLanguage = "vi"): RagLanguage {
  const text = normalizeVietnamese(question).replace(/[’‘]/g, "'");
  if (/\b(?:answer|reply|respond|speak)\b.{0,25}\b(?:in )?vietnamese\b|tra loi bang tieng viet/.test(text)) return "vi";
  if (/\b(?:answer|reply|respond|speak)\b.{0,25}\b(?:in )?english\b|tra loi bang tieng anh/.test(text)) return "en";
  if (/[\u3400-\u9fff]/.test(question)) return "zh-TW";
  if (/\b(what(?:'s)?|whats|how|where|when|which|why|tell me|can you|could you|can i|could i)\b/.test(text)) return "en";
  if (/\b(nguyen lieu|thanh phan|bao nhieu|gom|co gi|dat ban|may gio|gia|hoa don|dung chung|tieng viet|huong dan|gop y|phan hoi|trang web|lam sao|lam the nao|su dung|ma ticket|chuc nang|nhu the nao|the nao|can dien|toi muon|gui yeu cau)\b/.test(text)) return "vi";
  if (/\b(ingredients?|contain[sd]?|include[sd]?|hot\s?pot|prices?|costs?|hours?|branches|reservation|booking|feedback|website|deposit|invoice|allerg(?:y|ies)|servings?|available)\b/.test(text)) return "en";
  return preferred;
}

// Domain phrases improve retrieval without an extra translation request or changing the original question.
export function ragSearchText(question: string) {
  let text = normalizeVietnamese(question).replace(/[’‘]/g, "'").replace(/\bwhat's\b|\bwhats\b/g, "what is");
  const phrases: [RegExp, string][] = [
    [/\b(?:district\s*7|d\s*7)\b/g, "quan 7"],
    [/\b(?:opening hours|open|closing time|close|hours)\b/g, "gio mo cua dong cua"],
    [/\b(?:walk[ -]?in|admit guests|welcome guests)\b/g, "nhan khach truc tiep"],
    [/\b(?:phone(?: number)?|contact number|hotline)\b/g, "hotline"],
    [/\b(?:address|location|directions)\b/g, "dia chi"],
    [/\b(?:deposit|advance payment)\b/g, "dat coc"],
    [/\b(?:membership|member|register)\b/g, "dang ky thanh vien"],
    [/\b(?:gift|reward)\b/g, "qua"],
    [/\b(?:invoice|receipt)\b/g, "xuat hoa don"],
    [/\b(?:tax|vat)\b/g, "vat thue"],
    [/\b(?:sharing|share a hotpot|share hotpot)\b/g, "dung chung lau"],
    [/\b(?:children|kids|child)\b/g, "tre em"],
    [/\b(?:allergies|allergy|allergic|safe to eat)\b/g, "di ung"],
    [/\b(?:spicy|spiciness|less spicy)\b/g, "do cay dieu chinh"],
    [/\b(?:reservation|booking|book a table|reserve a table)\b/g, "dat ban"],
    [/\b(?:guests|people|persons)\b/g, "nguoi khach"],
    [/\b(?:maximum|max)\b/g, "toi da"],
    [/\b(?:free|complimentary)\b/g, "mien phi"],
    [/\b(?:parking|car park)\b/g, "dau xe"],
    [/\b(?:delivery|takeaway|takeout)\b/g, "mang ve giao hang"],
    [/\b(?:price|cost|how much)\b/g, "gia bao nhieu"],
    [/\b(?:restaurant|restaurants|branch|branches|what|is|are|do|does|the|a|an|for|of|to|my|your|please|can|i|we|you|our|get|tell|me|all|three|and|or|at|in|when|where|how|many)\b/g, " "],
  ];
  for (const [pattern, replacement] of phrases) text = text.replace(pattern, replacement);
  return text;
}

export const ragMissingAnswer: Record<RagLanguage, string> = {
  vi: "Mình chưa tìm thấy thông tin đã xác nhận phù hợp. Bạn vui lòng gọi hotline của chi nhánh hoặc nhắn cho fanpage để được tư vấn.",
  en: "I don't have confirmed information for that question. Please contact the branch hotline or fanpage for assistance.",
  "zh-TW": "目前沒有已確認的相關資訊，請聯絡分店專線或粉絲專頁諮詢。",
};

export const ragTranslationUnavailable: Record<RagLanguage, string> = {
  vi: ragMissingAnswer.vi,
  en: "An English answer is temporarily unavailable. Please contact the branch hotline or fanpage for assistance.",
  "zh-TW": "目前暫時無法提供中文回覆，請聯絡分店專線或粉絲專頁諮詢。",
};

export function hasUntranslatedAnswerText(answer: string, properNames: string[]) {
  let text = answer.normalize("NFC");
  for (const name of [...properNames, "Quận 7", "Bình Tân", "Tân Bình", "Song Vũ", "Thịnh Yến", "Liu Shan Men"]) {
    text = text.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  }
  return (text.match(/\p{Script=Latin}+/gu) ?? []).some(word => normalizeVietnamese(word) !== word.toLowerCase());
}

const englishMenuNames: Record<string, string> = {
  "Lẩu cay Tứ Xuyên": "Sichuan mala hotpot", "Lẩu truyền thống": "Traditional hotpot",
  "Lẩu thảo dược": "Herbal hotpot", "Lẩu Sacha": "Sacha hotpot", "Lẩu nấm": "Mushroom hotpot",
  "Lẩu Laksa thơm nồng": "Laksa hotpot", "Lẩu cà ri thơm nồng": "Curry hotpot",
  "Lẩu Thái chua cay": "Thai sour and spicy hotpot", "Lẩu Thái Liu Shan Men": "Liu Shan Men Thai hotpot",
  "Lẩu sữa bí ngô": "Pumpkin milk hotpot", "Lẩu sữa phô mai": "Cheese milk hotpot",
  "Lẩu sữa cay": "Spicy milk hotpot", "Lẩu sữa thơm": "Milk hotpot",
  "Lẩu kim chi": "Kimchi hotpot", "Lẩu cà chua": "Tomato hotpot", "Lẩu rượu dầu mè": "Sesame oil and wine hotpot",
  "Lẩu hải sản": "Seafood hotpot", "Lẩu nghêu": "Clam hotpot", "Lẩu thịt rau tươi": "Meat and vegetable hotpot",
  "Lẩu cá": "Fish hotpot", "Lẩu chay": "Vegetarian hotpot", "Lẩu mì cay": "Spicy noodle hotpot",
  "Combo Song Vũ": "Song Vũ combo", "Combo Thịnh Yến": "Thịnh Yến combo", "Combo nấm": "Mushroom combo", "Combo rau": "Vegetable combo",
};

const englishIngredients: Record<string, string> = {
  "bap cai": "cabbage", "cai thao": "napa cabbage", "cai thia": "bok choy", "nam kim cham": "enoki mushrooms",
  "nam huong": "shiitake mushrooms", "bap my": "sweet corn", "nam bach tuyet": "white beech mushrooms",
  "dau hu ky cuon": "tofu skin rolls", "thanh cua": "crab sticks", "bo vien": "beef balls", "dau hu pho mai": "cheese-filled tofu",
  "tom": "shrimp", "muc": "squid", "gu bo": "beef hump", "bap hoa bo": "beef shank",
  "nam bao ngu": "oyster mushrooms", "nam dui ga bap my": "king oyster mushrooms and sweet corn", "tan o": "chrysanthemum greens",
  "ca chua": "tomatoes", "ca vien pho mai": "cheese-filled fish balls", "bao ngu": "abalone", "ngheu": "clams",
  "ba chi bo": "beef belly", "ba chi heo": "pork belly", "topping tha lau": "hotpot toppings", "thit tu chon": "a choice of meat",
  "tao do": "red dates", "ky tu": "goji berries", "nam dui ga": "king oyster mushrooms", "huyet vit om": "braised duck blood",
  "hanh tay": "onions", "rau muong": "water spinach", "sa": "lemongrass", "ot": "chili", "rieng": "galangal",
  "la chanh": "lime leaves", "ngo gai": "culantro", "bi ngo": "pumpkin", "pho mai lat": "cheese slices",
  "kim chi": "kimchi", "ruou": "wine", "gung": "ginger", "ca": "fish", "so diep": "scallops",
  "khoai mon": "taro", "dau hu ky": "tofu skin", "ca ba sa": "basa fish", "ca basa": "basa fish", "ca dieu hong": "red tilapia", "bap": "corn",
};

export function englishIngredientList(ingredients: string) {
  const translated = ingredients.split(",").map(word => normalizeVietnamese(word.trim())).filter(Boolean).map(word => englishIngredients[word]);
  return translated.length && translated.every(Boolean) ? translated.join(", ") : null;
}

export function englishMenuVariant(variant: string) {
  return englishIngredients[normalizeVietnamese(variant)] ?? ({ "Hải sản": "Seafood", "Thập cẩm": "Mixed", "Truyền thống": "Traditional", "Tại chỗ": "Dine-in", "Mang về": "Takeaway", "Sate chay": "Vegetarian satay", "Thái chay": "Vegetarian Thai" } as Record<string, string>)[variant] ?? variant.replace(/(\d+) cái/, "$1 pieces");
}

export function englishMenuName(name: string, variant?: string | null) {
  const translated = englishMenuNames[name] ?? englishIngredients[normalizeVietnamese(name)] ?? name;
  const variantName = variant ? englishMenuVariant(variant) : "";
  return variantName ? `${translated} – ${variantName}` : translated;
}
