import type { BranchId } from "@/data/company";
import type { Locale } from "@/lib/i18n";

export const maxBannerBytes = 3 * 1024 * 1024;
export const bannerTypes = ["image/jpeg", "image/png", "image/webp"];
export const bannerCacheSeconds = 30 * 24 * 60 * 60;
export const promotionBannerPathPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(jpg|png|webp)$/;
export const maxPromotionWords = 5000;

export function countPromotionWords(value: string) {
  return value.match(/\S+/gu)?.length ?? 0;
}

export type Promotion = {
  id: string;
  branch_ids: BranchId[];
  title: string;
  description: string;
  description_en: string;
  description_zh_tw: string;
  banner_path: string;
  is_visible: boolean;
  revision: string;
  created_at: string;
  banner_url: string;
};

export type PromotionResult = { error?: string; success?: string };

export function getPromotionDescription(promotion: Pick<Promotion, "description" | "description_en" | "description_zh_tw">, locale: Locale) {
  const descriptions = { vi: promotion.description, en: promotion.description_en, "zh-TW": promotion.description_zh_tw };
  const language = descriptions[locale]?.trim() ? locale : descriptions.en?.trim() ? "en" : "vi";
  return { text: descriptions[language], language };
}
