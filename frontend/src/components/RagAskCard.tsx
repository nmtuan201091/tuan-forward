import { useEffect, useState, type FormEvent } from "react";
import { useRagAsk } from "../api/hooks";
import { useLang } from "../lib/lang";
import { errorText } from "./ui";

const SUGGESTIONS_VI = [
  "Áo jacket nam bằng bông cần chứng từ gì?",
  "Hàng đồ chơi trẻ em nhập khẩu cần giấy tờ gì?",
  "Xuất khẩu gỗ cần hồ sơ gì?",
  "Lô hàng nhập khẩu cần bộ chứng từ cơ bản nào?",
];
const SUGGESTIONS_EN = [
  "What documents are required to import children's toys?",
  "What documents are needed for cotton men's overcoat?",
  "What documents are required for exporting wood products?",
];

export function RagAskCard() {
  const [lang] = useLang();
  const en = lang === "en";
  const ask = useRagAsk();
  const [question, setQuestion] = useState(en ? SUGGESTIONS_EN[0] : SUGGESTIONS_VI[0]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [askedLang, setAskedLang] = useState<"vi" | "en">(lang);

  useEffect(() => {
    setQuestion((current) =>
      SUGGESTIONS_VI.includes(current) || SUGGESTIONS_EN.includes(current) ? (en ? SUGGESTIONS_EN[0] : SUGGESTIONS_VI[0]) : current,
    );
    setLocalError(null);
  }, [en]);

  const submit = (e?: FormEvent, preset?: string) => {
    e?.preventDefault();
    setLocalError(null);
    const q = (preset ?? question).trim();
    if (q.length < 2 || q.length > 500) {
      setLocalError(en ? "Question must be between 2 and 500 characters." : "Câu hỏi phải từ 2 đến 500 ký tự.");
      return;
    }
    if (preset) setQuestion(preset);
    setAskedLang(lang);
    ask.mutate({ question: q, lang });
  };

  const result = ask.data;
  const resultEn = askedLang === "en";
  const suggestions = en ? SUGGESTIONS_EN : SUGGESTIONS_VI;
  const shownError = localError || (ask.error ? errorText(ask.error) : null);

  return (
    <section className="card rag-card" aria-labelledby="ragTitle" lang={lang}>
      <header className="card-header hs-head">
        <h2 className="card-title" id="ragTitle">
          {en ? "Ask about documents & policy" : "Hỏi đáp chứng từ & chính sách"}{" "}
          <span className="badge badge-neutral">{en ? "POC RAG · internal KB" : "POC RAG · kho tri thức nội bộ"}</span>
        </h2>
        <span className="cell-sub">
          {en ? "BM25 retrieval over HS catalogue + policy documents · answers with citations" : "Tìm kiếm BM25 trên danh mục HS + tài liệu chính sách · trả lời kèm trích dẫn nguồn"}
        </span>
      </header>

      <div className="rag-suggestions" role="group" aria-label={en ? "Suggested questions" : "Câu hỏi gợi ý"}>
        {suggestions.map((s) => (
          <button key={s} type="button" className="btn btn-outline btn-sm rag-chip" disabled={ask.isPending} onClick={() => submit(undefined, s)}>
            {s}
          </button>
        ))}
      </div>

      <form className="rag-form" onSubmit={submit} noValidate>
        <div className="field rag-input-field">
          <label htmlFor="rag-question">{en ? "Your question" : "Câu hỏi của bạn"}</label>
          <textarea
            id="rag-question"
            className="input"
            rows={2}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={en ? "e.g. What documents are required for cotton men's overcoat?" : "VD: Áo jacket nam bằng bông cần chứng từ gì?"}
            aria-label={en ? "RAG question" : "Câu hỏi RAG"}
            maxLength={500}
          />
        </div>
        <button type="submit" className="btn btn-primary rag-submit" disabled={ask.isPending}>
          {ask.isPending ? (en ? "Searching knowledge base…" : "Đang tìm trong kho tri thức…") : en ? "Ask RAG" : "Hỏi RAG"}
        </button>
      </form>

      {shownError && (
        <p className="form-error" role="alert">
          {shownError}
        </p>
      )}

      {result && (
        <div className="rag-answer" aria-live="polite">
          <div className="rag-answer-head">
            <span className={`badge ${result.mode === "llm" ? "badge-success" : "badge-info"}`}>
              {result.mode === "llm" ? `LLM${result.model ? ` · ${result.model}` : ""}` : resultEn ? "Extractive · BM25" : "Trích xuất · BM25"}
            </span>
            <span className="badge badge-neutral">
              {resultEn ? `${result.citations.length} citation(s)` : `${result.citations.length} trích dẫn`}
            </span>
            {result.note && <span className="cell-sub">{result.note}</span>}
          </div>

          <p className="rag-text">{result.answer}</p>

          {result.citations.length > 0 && (
            <div className="rag-citations">
              <h3 className="sub-title">{resultEn ? "Sources / citations" : "Nguồn trích dẫn"}</h3>
              <ol className="rag-citation-list">
                {result.citations.map((c, idx) => (
                  <li key={c.id + idx} className="rag-citation">
                    <span className="badge badge-neutral">[{idx + 1}]</span>
                    <div className="rag-citation-main">
                      <strong>
                        {c.code ? `HS ${c.code} · ` : ""}
                        {c.title}
                      </strong>
                      <span className="cell-sub">
                        {c.source} · score {c.score.toFixed(2)}
                      </span>
                      <span className="cell-sub rag-snippet">{c.snippet}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <p className="page-footnote">
            {resultEn
              ? "POC RAG: internal knowledge base (12 HS sample codes + policy documents). For reference only — verify against the ECUS 2026 tariff and current regulations; human review required before customs declaration."
              : "POC RAG: kho tri thức nội bộ (danh mục mẫu 12 mã HS + tài liệu chính sách). Chỉ mang tính tham khảo — cần đối chiếu Biểu thuế XNK (ECUS) và quy định hiện hành; người có chuyên môn kiểm tra trước khi khai hải quan."}
          </p>
        </div>
      )}
    </section>
  );
}
