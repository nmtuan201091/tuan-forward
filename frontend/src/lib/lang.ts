import { useEffect, useState, useCallback } from "react";

export type Lang = "vi" | "en";

const LANG_KEY = "logiai-frontend-lang";
const LANG_EVENT = "logiai-lang-change";

export function readLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

/** Ngôn ngữ nội dung HS/chứng từ (VI/EN) — lưu localStorage; sẵn sàng dùng cho i18n toàn app sau này. */
export function useLang(): [Lang, (lang: Lang) => void] {
  const [lang, setLangState] = useState<Lang>(readLang);

  useEffect(() => {
    document.documentElement.lang = readLang();
    const handler = () => setLangState(readLang());
    window.addEventListener(LANG_EVENT, handler);
    return () => window.removeEventListener(LANG_EVENT, handler);
  }, []);

  const setLang = useCallback((next: Lang) => {
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // bỏ qua nếu trình duyệt chặn storage
    }
    document.documentElement.lang = next;
    setLangState(next);
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);

  return [lang, setLang];
}
