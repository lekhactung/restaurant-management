"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { savePromotion, togglePromotion } from "@/app/admin/promotions/actions";
import { useI18n } from "@/components/LanguageProvider";
import PromotionCard from "@/components/promotions/PromotionCard";
import { branches, type BranchId } from "@/data/company";
import { intlLocales, localeNames, locales, type Locale } from "@/lib/i18n";
import { bannerTypes, countPromotionWords, maxBannerBytes, maxPromotionWords, type Promotion, type PromotionResult } from "@/lib/promotions";

const descriptionFields = [
  { name: "description", language: "vi" },
  { name: "description_en", language: "en" },
  { name: "description_zh_tw", language: "zh-TW" },
] as const;

export default function PromotionForm({ promotion, requestId, branchId, isMaster }: { promotion?: Promotion; requestId: string; branchId: BranchId; isMaster: boolean }) {
  const { t, locale } = useI18n();
  const hintId = useId();
  const [newId, setNewId] = useState(requestId);
  const [title, setTitle] = useState(promotion?.title ?? "");
  const [descriptions, setDescriptions] = useState({ description: promotion?.description ?? "", description_en: promotion?.description_en ?? "", description_zh_tw: promotion?.description_zh_tw ?? "" });
  const [selectedBranches, setSelectedBranches] = useState<BranchId[]>(promotion?.branch_ids ?? [branchId]);
  const [previewLanguage, setPreviewLanguage] = useState<Locale | null>(null);
  const [visibility, setVisibility] = useState(promotion?.is_visible ? "visible" : "hidden");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [result, action, pending] = useActionState(async (previous: PromotionResult, form: FormData) => {
    // Keep the selected file available after a failed save, even when React resets the input.
    if (file) form.set("banner", file);
    const response = await savePromotion(previous, form);
    if (response.success && !promotion) {
      setNewId(crypto.randomUUID());
      setTitle("");
      setDescriptions({ description: "", description_en: "", description_zh_tw: "" });
      setFile(null);
      setPreview("");
      setVisibility("hidden");
    }
    return response;
  }, {});

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return <form action={action} className="promotion-editor" aria-label={promotion ? t("Sửa tin ưu đãi") : t("Đăng tin ưu đãi")}>
    <input type="hidden" name="id" value={promotion?.id ?? newId} />
    <input type="hidden" name="revision" value={promotion?.revision ?? ""} />
    <fieldset className="booking-form" disabled={pending}>
      <legend className="sr-only">{t("Nội dung ưu đãi")}</legend>
      <label className="field-label">{t("Tiêu đề ưu đãi")}
        <input className="field-input" name="title" value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required />
      </label>
      <fieldset className="promotion-descriptions">
        <legend className="field-label">{t("Mô tả ưu đãi")}</legend>
        <p className="field-hint">{t("Tối đa 5.000 từ cho mỗi ngôn ngữ. Có thể xuống dòng, để dòng trống và dùng emoji.")}</p>
        {descriptionFields.map(({ name, language }) => {
          const words = countPromotionWords(descriptions[name]);
          return <label key={name} className="field-label">{localeNames[language]}{language !== "vi" && <span className="field-optional"> · {t("Không bắt buộc")}</span>}
            <textarea className="field-input" name={name} lang={language} rows={language === "vi" ? 8 : 6} required={language === "vi"}
              value={descriptions[name]} aria-invalid={words > maxPromotionWords} aria-describedby={`${hintId}-${name}`}
              onChange={event => setDescriptions(current => ({ ...current, [name]: event.target.value }))} />
            <span id={`${hintId}-${name}`} className={words > maxPromotionWords ? "field-hint promotion-word-error" : "field-hint"}>
              {t("{count} / {limit} từ", { count: words.toLocaleString(intlLocales[locale]), limit: maxPromotionWords.toLocaleString(intlLocales[locale]) })}
            </span>
          </label>;
        })}
        <p className="field-hint">{t("Nếu chưa có mô tả đúng ngôn ngữ khách chọn, ưu tiên English, sau đó tiếng Việt.")}</p>
      </fieldset>
      <label className="field-label">{t("Ảnh banner")}
        <input className="field-input" type="file" name="banner" accept={bannerTypes.join(",")} required={!promotion && !file} aria-describedby={hintId}
          onChange={event => {
            const selected = event.target.files?.[0];
            if (!selected) return;
            if (selected.size > maxBannerBytes || !selected.size || !bannerTypes.includes(selected.type)) {
              setUploadError(t("Chọn ảnh JPG, PNG hoặc WebP tĩnh hợp lệ, tối đa 3 MB và 25 triệu pixel."));
              event.target.value = "";
              return;
            }
            setUploadError("");
            setFile(selected);
            setPreview(URL.createObjectURL(selected));
          }} />
        <span id={hintId} className="field-hint">{t("JPG, PNG hoặc WebP, tối đa 3 MB. Nên dùng ảnh ngang 1600 × 900 px.")}{promotion && ` ${t("Không chọn ảnh mới để giữ banner hiện tại.")}`}</span>
        <span className="field-hint">{t("Ảnh tĩnh, tối đa 25 triệu pixel. Hệ thống tự giảm dung lượng và giữ nguyên tỷ lệ.")}</span>
        {file && <span className="field-hint">{file.name}</span>}
      </label>
      {uploadError && <p className="form-error" role="alert">{uploadError}</p>}
      <fieldset className="promotion-branches">
        <legend className="field-label">{t("Chi nhánh áp dụng")}</legend>
        <div className="promotion-branch-list">
          {branches.map(branch => <label key={branch.id}>
            <input type="checkbox" name="branchIds" value={branch.id} checked={selectedBranches.includes(branch.id)} disabled={!isMaster}
              onChange={event => setSelectedBranches(current => event.target.checked ? [...current, branch.id] : current.filter(id => id !== branch.id))} />
            {branch.name}
          </label>)}
        </div>
        {!isMaster && <input type="hidden" name="branchIds" value={branchId} />}
        <p className="field-hint">{isMaster ? t("Chọn một hoặc nhiều chi nhánh áp dụng ưu đãi.") : t("Bạn chỉ có quyền quản lý ưu đãi riêng của chi nhánh mình.")}</p>
      </fieldset>
      <div className="field-grid">
        <label className="field-label">{t("Hiển thị")}
          <select className="field-input" name="visibility" value={visibility} onChange={event => setVisibility(event.target.value)}>
            <option value="hidden">{t("Đang ẩn")}</option><option value="visible">{t("Đang hiển thị")}</option>
          </select>
        </label>
      </div>
      <button type="submit" className="btn-primary" disabled={Boolean(uploadError) || Object.values(descriptions).some(value => countPromotionWords(value) > maxPromotionWords)}>{pending ? t("Đang lưu…") : promotion ? t("Lưu thay đổi") : t("Lưu tin ưu đãi")}</button>
    </fieldset>
    <aside className="promotion-preview" aria-label={t("Xem trước tin ưu đãi")}>
      <p className="eyebrow">{t("Xem trước tin ưu đãi")}</p>
      <div className="filter-list promotion-preview-languages" role="group" aria-label={t("Ngôn ngữ xem trước")}>
        {locales.map(language => <button key={language} className="filter-button" type="button" aria-pressed={(previewLanguage ?? locale) === language} onClick={() => setPreviewLanguage(language)}>{localeNames[language]}</button>)}
      </div>
      <PromotionCard preview descriptionLocale={previewLanguage ?? locale} promotion={{ title: title || t("Tiêu đề ưu đãi"), ...descriptions, banner_url: preview || promotion?.banner_url || "", banner_path: preview ? undefined : promotion?.banner_path, branch_ids: selectedBranches }} />
    </aside>
    {result.error && <p className="form-error" role="alert">{result.error}</p>}
    {result.success && <p className="form-success" role="status">{result.success}</p>}
  </form>;
}

export function PromotionVisibilityForm({ promotion }: { promotion: Promotion }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(togglePromotion, {});
  return <form action={action} className="promotion-visibility" aria-label={`${t("Hiển thị")} ${promotion.title}`}>
    <input type="hidden" name="id" value={promotion.id} />
    <input type="hidden" name="revision" value={promotion.revision} />
    <input type="hidden" name="visible" value={String(!promotion.is_visible)} />
    <button className="btn-border" type="submit" disabled={pending}>{pending ? t("Đang lưu…") : promotion.is_visible ? t("Ẩn tin") : t("Hiện tin")}</button>
    {result.error && <p className="form-error" role="alert">{result.error}</p>}
    {result.success && <p className="form-success" role="status">{result.success}</p>}
  </form>;
}
