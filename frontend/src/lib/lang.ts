import { useEffect, useState, useCallback } from "react";

export type Lang = "vi" | "en";

const LANG_KEY = "logiai-frontend-lang";
const LANG_EVENT = "logiai-lang-change";

function readStored(): Lang {
  try {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (param === "en" || param === "vi") return param;
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

// Giữ lựa chọn trong bộ nhớ để toggle vẫn hoạt động khi trình duyệt chặn localStorage
let memoryLang: Lang = readStored();

export function readLang(): Lang {
  return memoryLang;
}

/** Ngôn ngữ nội dung HS/chứng từ (VI/EN) — lưu localStorage; <html lang="vi"> giữ nguyên vì phần lớn UI vẫn tiếng Việt. */
export function useLang(): [Lang, (lang: Lang) => void] {
  const [lang, setLangState] = useState<Lang>(readLang);

  useEffect(() => {
    // Chỉ thẻ nội dung song ngữ đặt lang riêng; không đổi ngôn ngữ toàn document (screen reader đọc đúng phần tiếng Việt)
    const handler = () => setLangState(readLang());
    window.addEventListener(LANG_EVENT, handler);
    return () => window.removeEventListener(LANG_EVENT, handler);
  }, []);

  const setLang = useCallback((next: Lang) => {
    memoryLang = next;
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // vẫn đổi ngôn ngữ trong phiên nhờ memoryLang
    }
    setLangState(next);
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);

  return [lang, setLang];
}
