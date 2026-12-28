import { useEffect, useRef, type ReactNode } from "react";
import { t, useI18n } from "../lib/i18n";

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      <div className="page-header-right">
        {badge}
        {actions}
      </div>
    </header>
  );
}

export function LoadingCard({ text }: { text?: string }) {
  const { t: tr } = useI18n();
  return (
    <div className="page">
      <div className="card state-card">{text ?? tr("Đang tải dữ liệu…", "Loading data…")}</div>
    </div>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t: tr } = useI18n();
  return (
    <div className="page">
      <div className="card state-card">
        <h1 className="page-title">{tr("Không tải được dữ liệu", "Unable to load data")}</h1>
        <p className="page-subtitle">{message}</p>
        {onRetry && (
          <button type="button" className="btn btn-outline" onClick={onRetry}>
            {tr("Thử lại", "Retry")}
          </button>
        )}
      </div>
    </div>
  );
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : t("Lỗi không xác định.", "Unknown error.");
}

export function LanguageToggle() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang-toggle" role="group" aria-label={t("Ngôn ngữ giao diện", "Interface language")}>
      {(["vi", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          className={`btn btn-sm ${lang === code ? "btn-primary" : "btn-outline"}`}
          aria-pressed={lang === code}
          title={code === "vi" ? "Tiếng Việt" : "English"}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t: tr } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus trap: đưa focus vào modal khi mở, giữ Tab trong modal, Esc đóng, trả focus về nơi mở.
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const FOCUSABLE =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const box = boxRef.current;
    const focusables = () =>
      box
        ? Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement)
        : [];
    const timer = window.setTimeout(() => {
      const items = focusables();
      (items[0] ?? box)?.focus();
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !box) return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        box.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !box.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !box.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey, true);
      const prev = prevFocusRef.current;
      if (prev && document.contains(prev)) prev.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="modal-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" role="dialog" aria-modal="true" aria-label={title} ref={boxRef} tabIndex={-1}>
        <header className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button type="button" className="close-btn" aria-label={tr("Đóng hộp thoại", "Close dialog")} onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ""}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export function Banner({ kind = "info", children }: { kind?: "info" | "error" | "success"; children: ReactNode }) {
  return (
    <div className={`banner banner-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}
