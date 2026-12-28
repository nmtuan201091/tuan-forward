import { useCallback, useMemo } from "react";
import { readLang, useLang, type Lang } from "./lang";

export type I18nVars = Record<string, string | number | undefined>;

export function formatMessage(template: string, vars?: I18nVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    vars[key] === undefined ? match : String(vars[key]),
  );
}

export function phrase(lang: Lang, vi: string, en: string, vars?: I18nVars): string {
  return formatMessage(lang === "en" ? en : vi, vars);
}

/**
 * Dùng trong helper ngoài React (component gọi useI18n để re-render khi đổi ngôn ngữ).
 * Mặc định tiếng Việt; chỉ trả tiếng Anh khi người dùng chọn EN.
 */
export function t(vi: string, en: string, vars?: I18nVars): string {
  return phrase(readLang(), vi, en, vars);
}

export function useI18n() {
  const [lang, setLang] = useLang();
  const translate = useCallback(
    (vi: string, en: string, vars?: I18nVars) => phrase(lang, vi, en, vars),
    [lang],
  );
  return useMemo(() => ({ lang, setLang, t: translate }), [lang, setLang, translate]);
}
