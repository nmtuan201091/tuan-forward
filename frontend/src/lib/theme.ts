export type Theme = "light" | "dark";

const THEME_KEY = "logiai-frontend-theme";

export function readInitialTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // trình duyệt chặn localStorage — bỏ qua, theme vẫn đổi trong phiên
  }
}
