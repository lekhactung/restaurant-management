import { vietnameseStopwords } from "../data/vietnamese-stopwords";

export function normalizeVietnamese(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

// Keep meaning-bearing restaurant terms, including negation and height/time boundaries.
// Accent folding makes bạn/bán/bản collide with bàn; the domain terms take precedence.
const domainTerms = new Set("ban dat gio ngay thu cuoi truoc sau den nhan khach nguoi nhom lon cao dung duoi tren hon khong chua chung rieng dung an mang ve nuoc giam giu so phan mo gia phi tien le xe dau do gui to may bai cay quay".split(" "));
const stopPhrases = [...new Set([...vietnameseStopwords, "tôi", "mình", "xin", "nhé", "ạ", "chi nhánh", "nhà hàng"]
  .map(word => normalizeVietnamese(word).trim().replace(/\s+/g, " ")))]
  .filter(word => !word.split(" ").some(part => domainTerms.has(part)))
  .sort((a, b) => b.length - a.length)
  .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const stopPattern = new RegExp(`(?:^|\\s)(?:${stopPhrases.join("|")})(?=\\s|$)`, "g");

export function vietnameseSearchTokens(text: string) {
  const words = (normalizeVietnamese(text).match(/[a-z0-9%]+/g) ?? []).join(" ");
  return [...new Set(words.replace(stopPattern, " ").split(/\s+/).filter(Boolean))];
}
