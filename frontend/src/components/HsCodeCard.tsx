import { useEffect, useState, type FormEvent } from "react";
import { useHsCatalog, useHsLookup } from "../api/hooks";
import { HS_SOURCE_URL } from "../data/hsCatalog";
import { useLang, type Lang } from "../lib/lang";
import { errorText } from "./ui";

const HS_RE = /^[0-9.\s-]+$/;

function isValidHs(raw: string): boolean {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  return (digits.length === 6 || digits.length === 8) && HS_RE.test(trimmed);
}

export function HsCodeCard({ initialCode }: { initialCode?: string }) {
  const [lang, setLang] = useLang();
  const [input, setInput] = useState((initialCode ?? "").trim());
  const [queryCode, setQueryCode] = useState((initialCode ?? "").trim());
  const [localError, setLocalError] = useState<string | null>(null);
  const catalogQuery = useHsCatalog();
  const lookupQuery = useHsLookup(queryCode);

  useEffect(() => {
    const next = (initialCode ?? "").trim();
    setInput(next);
    setQueryCode(next);
    setLocalError(null);
  }, [initialCode]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const raw = input.trim();
    if (!isValidHs(raw)) {
      setLocalError(
        lang === "en" ? "HS code must have 6–8 digits (e.g. 6201.92.00 or 62019200)." : "Mã HS phải gồm 6–8 chữ số (vd 6201.92.00 hoặc 62019200).",
      );
      return;
    }
    if (raw === queryCode.trim() && !lookupQuery.isError) {
      void lookupQuery.refetch();
    } else {
      setQueryCode(raw);
    }
  };

  const result = lookupQuery.data;
  const en = lang === "en";
  const shownError = localError || (lookupQuery.error ? errorText(lookupQuery.error) : null);

  return (
    <section className="card hs-card" aria-labelledby="hsTitle">
      <header className="card-header hs-head">
        <h2 className="card-title" id="hsTitle">
          {en ? "HS code — goods description & policy" : "Mô tả hàng hoá & chính sách theo mã HS"}
        </h2>
        <div className="hs-head-actions">
          <div className="hs-lang-toggle" role="group" aria-label="Ngôn ngữ nội dung HS / HS content language">
            {(["vi", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                className={`btn btn-sm ${lang === l ? "btn-primary" : "btn-outline"}`}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <a className="hs-source-link" href={result?.sourceUrl || HS_SOURCE_URL} target="_blank" rel="noopener noreferrer">
            {en ? "Look up on ECUS ↗" : "Tra cứu ECUS ↗"}
          </a>
        </div>
      </header>

      <form className="hs-form" onSubmit={submit} noValidate>
        <div className="field hs-input-field">
          <label htmlFor="hs-lookup-input">{en ? "HS code (6–8 digits)" : "Mã HS (6–8 chữ số)"}</label>
          <input
            id="hs-lookup-input"
            className="input mono"
            list="hs-catalog-options"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="6201.92.00"
            autoComplete="off"
            spellCheck={false}
            aria-label={en ? "HS code to look up" : "Mã HS cần tra cứu"}
          />
          <datalist id="hs-catalog-options">
            {(catalogQuery.data ?? []).map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.descriptionVi}
              </option>
            ))}
          </datalist>
        </div>
        <button type="submit" className="btn btn-primary hs-submit" disabled={lookupQuery.isFetching}>
          {lookupQuery.isFetching ? (en ? "Looking up…" : "Đang tra cứu…") : en ? "Look up HS" : "Tra cứu HS"}
        </button>
      </form>

      {shownError && (
        <p className="form-error" role="alert">
          {shownError}
        </p>
      )}

      {!queryCode && !shownError && (
        <p className="empty-note">
          {en
            ? "No HS code on this shipment yet. Enter an HS code to view goods description, policy and matching documents."
            : "Lô này chưa có mã HS. Nhập mã HS để xem mô tả hàng hoá, chính sách mặt hàng và danh mục chứng từ phù hợp."}
        </p>
      )}

      {result && (
        <div className="hs-result" aria-live="polite">
          <div className="hs-result-head">
            <span className="badge badge-info mono">HS {result.code}</span>
            <span className="badge badge-neutral">{en ? "Sample catalogue · ECUS 2026 reference" : "Danh mục mẫu · tham khảo Biểu thuế 2026"}</span>
            {!result.found && <span className="badge badge-warning">{en ? "No detailed data" : "Chưa có dữ liệu chi tiết"}</span>}
          </div>

          {result.found ? (
            <>
              <h3 className="hs-desc">{en ? result.descriptionEn : result.descriptionVi}</h3>
              <div className="hs-block">
                <span className="cell-sub">{en ? "Goods policy" : "Chính sách mặt hàng"}</span>
                <p>{en ? result.policyEn : result.policyVi}</p>
              </div>
              {(en ? result.notesEn : result.notesVi) && <p className="cell-sub hs-note">{en ? result.notesEn : result.notesVi}</p>}
            </>
          ) : (
            <p className="hs-note">{en ? result.policyEn : result.policyVi}</p>
          )}

          <div className="hs-docs-head">
            <h3 className="sub-title">
              {en ? "Required documents" : "Danh mục chứng từ phù hợp"} <span className="badge badge-neutral">{result.documents.length}</span>
            </h3>
            <span className="cell-sub">{en ? "Required / conditional (based on HS policy)" : "Bắt buộc / điều kiện (theo chính sách HS)"}</span>
          </div>
          <ul className="hs-docs">
            {result.documents.map((doc, idx) => {
              const note = en ? doc.noteEn : doc.noteVi;
              return (
                <li key={`${doc.code}-${idx}`} className="hs-doc-item">
                  <span className={`badge ${doc.required ? "badge-warning" : "badge-neutral"}`}>
                    {doc.required ? (en ? "Required" : "Bắt buộc") : en ? "Conditional" : "Khi cần"}
                  </span>
                  <div className="hs-doc-main">
                    <strong>{en ? doc.nameEn : doc.nameVi}</strong>
                    {note && <span className="cell-sub">{note}</span>}
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="page-footnote hs-source">
            {en
              ? "Reference: 2026 Import-Export Tariff (ECUS — help.ecus.net.vn); policies and documents follow current regulations — verify before customs declaration."
              : result.source}{" "}
            ·{" "}
            <a href={result.sourceUrl || HS_SOURCE_URL} target="_blank" rel="noopener noreferrer">
              {en ? "ECUS — 2026 Import-Export Tariff" : "ECUS — Biểu thuế XNK 2026"}
            </a>
          </p>
        </div>
      )}
    </section>
  );
}
