import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  useCreateQuote, useDeleteQuote, useDuplicateQuote, useFxRates, useQuote, useQuoteDocumentSuggestions, useQuoteVersions,
  useSendQuote, useShipmentDetail, useUpdateQuote, useEmailQuote, usePriceLibrary,
} from "../api/hooks";
import type { DocumentSuggestions, Quote, QuoteInput, QuoteLineInput, RateCard } from "../api/types";
import { QuoteIncotermMatrix } from "../components/QuoteIncotermMatrix";
import { errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const CURRENCIES = ["VND", "USD", "CNY", "THB"];
const quoteLineSchema = z.object({
  segment: z.enum(["origin", "freight", "destination"]),
  description: z.string().trim().min(1, "Thiếu mô tả dòng phí"),
  qty: z.number().positive("Số lượng phải > 0"),
  unit: z.string().trim().min(1, "Thiếu đơn vị"),
  currency: z.string().trim().min(1),
  unitPrice: z.number().min(0, "Đơn giá không âm"),
  responsibility: z.enum(["seller", "buyer"]),
  optional: z.boolean(),
  incoterm: z.string(),
  sortOrder: z.number(),
});
const quoteSchema = z.object({
  customer: z.string().trim().min(1, "Thiếu tên khách hàng"),
  validUntil: z.string().trim().refine((v) => !v || /^\d{2}\/\d{2}\/\d{4}$/.test(v), "Hiệu lực phải dd/mm/yyyy"),
  lines: z.array(quoteLineSchema).min(1, "Cần ít nhất một dòng chi phí"),
});
const SEGMENTS = [
  { id: "origin", label: "① Origin" },
  { id: "freight", label: "② Freight" },
  { id: "destination", label: "③ Destination" },
] as const;

const blankLine = (): QuoteLineInput => ({ segment: "freight", description: "", qty: 1, unit: "Cont", currency: "USD", unitPrice: 0, responsibility: "seller", optional: false, incoterm: "", sortOrder: 0 });

const blankForm = (): QuoteInput => ({
  customer: "", salesName: "", salesInitials: "", incoterm: "FOB", mode: "FCL", origin: "", originPortCode: "", destination: "", destinationPortCode: "",
  carrier: "", etd: "", transitTime: "", schedule: "", freeTime: "", paymentTerms: "", validUntil: "", currency: "VND", fxRates: {},
  discountType: "percent", discountValue: 0, vatRate: 0, vatScope: "all", remarks: "", remarksManual: false, grossWeight: 0, cbm: 0, lines: [],
});

function toForm(q: Quote): QuoteInput {
  return {
    shipmentId: q.shipmentId, customer: q.customer, contactId: q.contactId, salesName: q.salesName, salesInitials: q.salesInitials, incoterm: q.incoterm,
    mode: q.mode, containers: q.containers, truck: q.truck, grossWeight: q.grossWeight, cbm: q.cbm, origin: q.origin, originPortCode: q.originPortCode,
    destination: q.destination, destinationPortCode: q.destinationPortCode, carrier: q.carrier, etd: q.etd, transitTime: q.transitTime,
    schedule: q.schedule, freeTime: q.freeTime, paymentTerms: q.paymentTerms, validUntil: q.validUntil, currency: q.currency, fxRates: q.fxRates,
    discountType: q.discountType, discountValue: q.discountValue, vatRate: q.vatRate, vatScope: q.vatScope, remarks: q.remarks, remarksManual: q.remarksManual,
    lines: q.lines.map((l) => ({ segment: l.segment, description: l.description, qty: l.qty, unit: l.unit, currency: l.currency, unitPrice: l.unitPrice, responsibility: l.responsibility, optional: l.optional, incoterm: l.incoterm, sortOrder: l.sortOrder })),
  };
}

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function QuoteWorkbenchPage() {
  const { quoteId = "new" } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const isNew = quoteId === "new";
  const shipmentId = searchParams.get("shipmentId");
  const quoteQuery = useQuote(isNew ? null : quoteId);
  const shipmentQuery = useShipmentDetail(isNew ? shipmentId : null);
  const createQuote = useCreateQuote();
  const updateQuote = useUpdateQuote(isNew ? "" : quoteId);
  const duplicateQuote = useDuplicateQuote();
  const sendQuote = useSendQuote();
  const deleteQuote = useDeleteQuote();
  const emailQuote = useEmailQuote();
  const versionsQuery = useQuoteVersions(isNew ? null : quoteId);
  const documentSuggestionsQuery = useQuoteDocumentSuggestions(isNew ? null : quoteId);
  const fxQuery = useFxRates();
  const priceLibraryQuery = usePriceLibrary();
  const [form, setForm] = useState<QuoteInput>(blankForm);
  const [lines, setLines] = useState<QuoteLineInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const loadedQuoteId = useRef<string | null>(null);
  const quote = !isNew ? quoteQuery.data : undefined;

  useEffect(() => {
    if (!quote || loadedQuoteId.current === quote.id) return;
    loadedQuoteId.current = quote.id;
    setForm(toForm(quote));
    setLines(toForm(quote).lines);
    setPrefilled(true);
  }, [quote]);

  useEffect(() => {
    if (!isNew || !shipmentId || !shipmentQuery.data || prefilled) return;
    const d = shipmentQuery.data;
    setForm((f) => ({
      ...f, shipmentId: d.id, customer: f.customer || d.customer, salesName: f.salesName, salesInitials: f.salesInitials,
      incoterm: d.incoterm || f.incoterm, mode: d.mode || f.mode, origin: f.origin || d.origin || "", originPortCode: f.originPortCode || d.originPortCode || "",
      destination: f.destination || d.destination || "", destinationPortCode: f.destinationPortCode || d.destinationPortCode || "",
      carrier: f.carrier || d.carrier || "", etd: f.etd || d.etd || "", grossWeight: f.grossWeight || d.grossKg, cbm: f.cbm || d.cbm,
    }));
    setPrefilled(true);
  }, [isNew, shipmentId, shipmentQuery.data, prefilled]);

  const setField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const generatedRemarks = () => {
    const fx = form.fxRates ?? {};
    return [
      `- Incoterm ${form.incoterm}: giá theo điều kiện ${form.incoterm}.`,
      `- Hiệu lực báo giá đến ${form.validUntil || "—"}; hiệu lực theo điều kiện báo giá.`,
      form.paymentTerms ? `- Điều khoản thanh toán: ${form.paymentTerms}.` : "",
      form.transitTime ? `- Transit time: ${form.transitTime}; free time: ${form.freeTime || "—"}.` : "",
      Object.keys(fx).length ? `- Tỷ giá tham khảo: ${Object.entries(fx).map(([k, v]) => `${k}=${v.toLocaleString("vi-VN")}`).join(", ")}.` : "",
      form.grossWeight || form.cbm ? `- Hàng: ${form.grossWeight ?? 0} kg / ${form.cbm ?? 0} CBM.` : "",
    ].filter(Boolean).join("\n");
  };

  useEffect(() => {
    if (form.remarksManual) return;
    const next = generatedRemarks();
    if (next && next !== form.remarks) setForm((f) => ({ ...f, remarks: next }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.incoterm, form.paymentTerms, form.validUntil, form.transitTime, form.freeTime, form.grossWeight, form.cbm, form.remarksManual]);
  const setLine = (idx: number, patch: Partial<QuoteLineInput>) => setLines((rows) => rows.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const moveLine = (idx: number, dir: -1 | 1) => {
    const next = [...lines];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setLines(next);
  };
  const addFromLibrary = (cardId: string) => {
    const card = (priceLibraryQuery.data ?? []).find((c: RateCard) => c.id === cardId);
    if (!card) return;
    const price = Number(card.oceanUnitPrice ?? 0) + Number(card.thcUnitPrice ?? 0) + Number(card.cfsUnitPrice ?? 0);
    setLines((rows) => [...rows, { segment: "freight", description: `${card.mode} — ${card.note || "Giá thư viện"}`, qty: 1, unit: card.unit || "Cont", currency: "VND", unitPrice: price, responsibility: "seller", optional: false, incoterm: "", sortOrder: rows.length }]);
  };
  const payload = (): QuoteInput => ({ ...form, lines, ...(quote ? { expectedVersion: quote.version } : {}) });

  const save = async () => {
    setError(null);
    setNotice(null);
    const parsed = quoteSchema.safeParse({ customer: form.customer, validUntil: form.validUntil, lines });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join("; "));
      return;
    }
    setBusy(true);
    try {
      if (isNew) {
        const created = await createQuote.mutateAsync(payload());
        navigate(`/quotes/${created.id}`, { replace: true });
      } else {
        const updated = await updateQuote.mutateAsync(payload());
        setForm(toForm(updated));
        setLines(toForm(updated).lines);
        loadedQuoteId.current = updated.id;
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const doAction = async (fn: () => Promise<unknown>, after?: () => void) => {
    setError(null);
    setBusy(true);
    try { await fn(); after?.(); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };

  const sendEmail = async () => {
    if (!quote) return;
    const to = window.prompt(t("Email người nhận (khách hàng):", "Recipient email:"), "");
    if (!to || !to.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await emailQuote.mutateAsync({ quoteId: quote.id, to: to.trim() });
      setNotice(t("Đã gửi email báo giá tới {to}.", "Quote email sent to {to}.", { to: to.trim() }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const suggestions: DocumentSuggestions | undefined = documentSuggestionsQuery.data;
  const totals = quote;

  return (
    <div className="page quote-page">
      <div className="page-head no-print">
        <div>
          <h1 className="page-title">{isNew ? t("Tạo báo giá", "New quote") : (quote?.id ?? t("Báo giá", "Quote"))}</h1>
          <p className="page-sub">{t("Workbench báo giá — server tính tổng, lưu phiên bản.", "Quote workbench — server totals, versioned.")}</p>
        </div>
        <div className="page-actions">
          <Link to="/quotes" className="btn">{t("Danh sách", "List")}</Link>
          <button type="button" className="btn" disabled={busy} onClick={() => window.print()}>{t("In / PDF", "Print / PDF")}</button>
        </div>
      </div>
      {error && <div className="banner banner-danger" role="alert">{error}</div>}
      {notice && <div className="banner banner-success" role="status">{notice}</div>}
      <div className="card no-print">
        <h2 className="sub-title">{t("Thông tin báo giá", "Quote header")}</h2>
        <div className="form-grid">
          <label className="field"><span>{t("Khách hàng", "Customer")} *</span><input className="input" value={form.customer} onChange={(e) => setField("customer", e.target.value)} /></label>
          <label className="field"><span>{t("Sales", "Sales")}</span><input className="input" value={form.salesName ?? ""} onChange={(e) => setField("salesName", e.target.value)} /></label>
          <label className="field"><span>Initials</span><input className="input" maxLength={8} value={form.salesInitials ?? ""} onChange={(e) => setField("salesInitials", e.target.value.toUpperCase())} /></label>
          <label className="field"><span>Incoterm</span><select className="input" value={form.incoterm} onChange={(e) => setField("incoterm", e.target.value)}>{INCOTERMS.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="field"><span>{t("Phương thức", "Mode")}</span><input className="input" value={form.mode} onChange={(e) => setField("mode", e.target.value)} /></label>
          <label className="field"><span>{t("Tiền tệ hiển thị", "Display currency")}</span><select className="input" value={form.currency} onChange={(e) => setField("currency", e.target.value)}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="field"><span>Origin</span><input className="input" value={form.origin} onChange={(e) => setField("origin", e.target.value)} /></label>
          <label className="field"><span>Origin port code</span><input className="input" value={form.originPortCode} onChange={(e) => setField("originPortCode", e.target.value.toUpperCase())} /></label>
          <label className="field"><span>Destination</span><input className="input" value={form.destination} onChange={(e) => setField("destination", e.target.value)} /></label>
          <label className="field"><span>Destination port code</span><input className="input" value={form.destinationPortCode} onChange={(e) => setField("destinationPortCode", e.target.value.toUpperCase())} /></label>
          <label className="field"><span>Carrier</span><input className="input" value={form.carrier} onChange={(e) => setField("carrier", e.target.value)} /></label>
          <label className="field"><span>ETD</span><input className="input" placeholder="dd/mm/yyyy" value={form.etd} onChange={(e) => setField("etd", e.target.value)} /></label>
          <label className="field"><span>Transit</span><input className="input" value={form.transitTime} onChange={(e) => setField("transitTime", e.target.value)} /></label>
          <label className="field"><span>Free time</span><input className="input" value={form.freeTime} onChange={(e) => setField("freeTime", e.target.value)} /></label>
          <label className="field"><span>Payment terms</span><input className="input" value={form.paymentTerms} onChange={(e) => setField("paymentTerms", e.target.value)} /></label>
          <label className="field"><span>{t("Hiệu lực", "Valid until")}</span><input className="input" placeholder="dd/mm/yyyy" value={form.validUntil} onChange={(e) => setField("validUntil", e.target.value)} />
            <span className="quick-inline">{[3, 7, 15].map((d) => <button key={d} type="button" className="btn btn-sm" onClick={() => setField("validUntil", addDays(d))}>{d}d</button>)}</span>
          </label>
          <label className="field"><span>Gross weight (kg)</span><input className="input" type="number" min={0} value={form.grossWeight ?? 0} onChange={(e) => setField("grossWeight", Number(e.target.value))} /></label>
          <label className="field"><span>CBM</span><input className="input" type="number" min={0} value={form.cbm ?? 0} onChange={(e) => setField("cbm", Number(e.target.value))} /></label>
        </div>
        {quote && quote.warnings.length > 0 && <div className="banner banner-warn">{quote.warnings.join(" ")}</div>}
      </div>
      {quote && <QuoteIncotermMatrix matrix={quote.incotermMatrix} />}
      <div className="card no-print">
        <div className="card-head-row">
          <h2 className="sub-title">{t("Chi phí theo chặng", "Charge lines")}</h2>
          <div className="row-actions">
            <select className="input" aria-label={t("Thêm phí từ thư viện", "Add from price library")} value="" onChange={(e) => addFromLibrary(e.target.value)}>
              <option value="">{t("Thêm phí từ thư viện…", "Add from price library…")}</option>
              {(priceLibraryQuery.data ?? []).map((card) => <option key={card.id} value={card.id}>{card.mode} — {card.unit}</option>)}
            </select>
          </div><button type="button" className="btn btn-sm" onClick={() => setLines((r) => [...r, { ...blankLine(), currency: form.currency, sortOrder: r.length }])}>{t("Thêm dòng", "Add line")}</button></div>
        <div className="table-wrap">
          <table className="data-table quote-lines-table">
            <thead><tr><th>{t("Chặng", "Segment")}</th><th>{t("Mô tả", "Description")}</th><th>Qty</th><th>Unit</th><th>Currency</th><th>Unit price</th><th>{t("Trách nhiệm", "Responsibility")}</th><th>Opt.</th><th /></tr></thead>
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td><select className="input" value={line.segment} onChange={(e) => setLine(idx, { segment: e.target.value as QuoteLineInput["segment"] })}>{SEGMENTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></td>
                  <td><input className="input" list="quote-price-options" value={line.description} onChange={(e) => setLine(idx, { description: e.target.value })} /></td>
                  <td><input className="input qty" type="number" min={0} value={line.qty} onChange={(e) => setLine(idx, { qty: Number(e.target.value) })} /></td>
                  <td><input className="input" value={line.unit} onChange={(e) => setLine(idx, { unit: e.target.value })} /></td>
                  <td><select className="input" value={line.currency} onChange={(e) => setLine(idx, { currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></td>
                  <td><input className="input" type="number" min={0} value={line.unitPrice} onChange={(e) => setLine(idx, { unitPrice: Number(e.target.value) })} /></td>
                  <td><select className="input" value={line.responsibility} onChange={(e) => setLine(idx, { responsibility: e.target.value as QuoteLineInput["responsibility"] })}><option value="seller">Seller</option><option value="buyer">Buyer</option></select></td>
                  <td><input type="checkbox" checked={line.optional} onChange={(e) => setLine(idx, { optional: e.target.checked })} aria-label={t("Tuỳ chọn", "Optional")} /></td>
                  <td><div className="row-actions"><button type="button" className="btn btn-sm" onClick={() => moveLine(idx, -1)} aria-label="up">↑</button><button type="button" className="btn btn-sm" onClick={() => moveLine(idx, 1)} aria-label="down">↓</button><button type="button" className="btn btn-sm btn-danger" onClick={() => setLines((r) => r.filter((_, i) => i !== idx))}>{t("Xoá", "Remove")}</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <datalist id="quote-price-options">{(priceLibraryQuery.data ?? []).map((card) => <option key={card.id} value={card.mode} />)}</datalist>
        {lines.length === 0 && <p className="empty-note">{t("Chưa có dòng chi phí.", "No charge lines yet.")}</p>}
      </div>
      <div className="card no-print">
        <h2 className="sub-title">{t("Chiết khấu, VAT, tỷ giá, ghi chú", "Discount, VAT, FX, remarks")}</h2>
        <div className="form-grid">
          <label className="field"><span>{t("Loại chiết khấu", "Discount type")}</span><select className="input" value={form.discountType} onChange={(e) => setField("discountType", e.target.value as QuoteInput["discountType"])}><option value="percent">%</option><option value="amount">VND</option></select></label>
          <label className="field"><span>{t("Chiết khấu", "Discount")}</span><input className="input" type="number" min={0} value={form.discountValue} onChange={(e) => setField("discountValue", Number(e.target.value))} /></label>
          <label className="field"><span>VAT %</span><input className="input" type="number" min={0} max={100} value={form.vatRate} onChange={(e) => setField("vatRate", Number(e.target.value))} /><span className="quick-inline">{[0, 8, 10].map((v) => <button key={v} type="button" className="btn btn-sm" onClick={() => setField("vatRate", v)}>{v}%</button>)}</span></label>
          <label className="field"><span>{t("Phạm vi VAT", "VAT scope")}</span><select className="input" value={form.vatScope} onChange={(e) => setField("vatScope", e.target.value as QuoteInput["vatScope"])}><option value="all">Tất cả</option><option value="vnd">Chỉ VND</option></select></label>
          <label className="field"><span>USD → VND</span><input className="input" type="number" min={1} value={form.fxRates?.USD ?? 25500} onChange={(e) => setField("fxRates", { ...(form.fxRates ?? {}), USD: Number(e.target.value) })} /></label>
          <label className="field"><span>CNY → VND</span><input className="input" type="number" min={1} value={form.fxRates?.CNY ?? 3500} onChange={(e) => setField("fxRates", { ...(form.fxRates ?? {}), CNY: Number(e.target.value) })} /></label>
          <label className="field"><span>THB → VND</span><input className="input" type="number" min={1} value={form.fxRates?.THB ?? 700} onChange={(e) => setField("fxRates", { ...(form.fxRates ?? {}), THB: Number(e.target.value) })} /></label>
        </div>
        <label className="field"><span>Remarks {form.remarksManual ? t("(đã sửa tay)", "(manual)") : t("(tự sinh)", "(auto)")}</span><textarea className="input" rows={4} value={form.remarks} onChange={(e) => { setForm((f) => ({ ...f, remarks: e.target.value, remarksManual: true })); }} /></label>
        <div className="page-actions"><button type="button" className="btn btn-sm" onClick={() => setForm((f) => ({ ...f, remarks: "", remarksManual: false }))}>{t("Tạo lại remarks", "Regenerate remarks")}</button></div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t("Đang lưu…", "Saving…") : t("Lưu", "Save")}</button>
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void doAction(() => sendQuote.mutateAsync(quote.id))}>{t("Gửi khách", "Send")}</button>}
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void sendEmail()}>{t("Gửi email", "Email")}</button>}
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void doAction(() => duplicateQuote.mutateAsync(quote.id), () => navigate(`/quotes/${duplicateQuote.data?.id ?? ""}`))}>{t("Nhân bản", "Duplicate")}</button>}
          {quote && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void doAction(() => deleteQuote.mutateAsync(quote.id), () => navigate("/quotes"))}>{t("Xoá", "Delete")}</button>}
        </div>
      </div>
      <div className="card no-print">
        <h2 className="sub-title">{t("Tổng từ server", "Server totals")}</h2>
        {!totals ? <p className="empty-note">{t("Lưu báo giá để tính tổng.", "Save the quote to calculate totals.")}</p> : (
          <div className="mini-stats">
            <div><span>Subtotal</span><strong>{formatVnd(totals.subtotalVnd)}</strong></div>
            <div><span>{t("Chiết khấu", "Discount")}</span><strong>-{formatVnd(totals.discountAmountVnd)}</strong></div>
            <div><span>VAT</span><strong>{formatVnd(totals.vatAmountVnd)}</strong></div>
            <div><span>{t("Tổng", "Total")}</span><strong>{formatVnd(totals.totalVnd)}</strong></div>
          </div>
        )}
        {totals && <p className="cell-sub">{Object.entries(totals.subtotalByCurrency).map(([k, v]) => `${k} ${v.toLocaleString("vi-VN")}`).join(" · ")}</p>}
      </div>
      {suggestions && (
        <div className="card no-print">
          <h2 className="sub-title">{t("Chứng từ gợi ý theo tuyến", "Route document suggestions")}</h2>
          <ul className="doc-suggestion-list">{suggestions.suggested.map((s) => <li key={s.code}><span className="badge badge-info">{s.name}</span><span className="cell-sub">{s.reason}</span></li>)}</ul>
        </div>
      )}
      <div className="card quote-print">
        <div className="quote-print-head"><h2>BÁO GIÁ / QUOTATION</h2><div><strong>Ref:</strong> {quote?.id ?? "(chưa lưu)"}<br /><strong>Ngày / Date:</strong> {quote?.createdAt ?? "—"}<br /><strong>Hiệu lực / Valid until:</strong> {quote?.validUntil ?? form.validUntil ?? "—"}</div></div>
        <p><strong>Khách hàng / Customer:</strong> {quote?.customer ?? form.customer}<br /><strong>Sales:</strong> {quote?.salesName ?? form.salesName}<br /><strong>Tuyến / Route:</strong> {quote?.origin ?? form.origin} → {quote?.destination ?? form.destination}<br /><strong>Incoterm:</strong> {quote?.incoterm ?? form.incoterm} · <strong>Mode:</strong> {quote?.mode ?? form.mode} · <strong>Carrier:</strong> {quote?.carrier ?? form.carrier}</p>
        <table className="data-table"><thead><tr><th>#</th><th>{t("Hạng mục", "Description")}</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>{t("Thành tiền", "Amount")}</th></tr></thead>
          <tbody>{(quote?.lines ?? []).map((line, i) => <tr key={line.id}><td>{i + 1}</td><td>{line.description}</td><td>{line.qty}</td><td>{line.unit}</td><td>{line.unitPrice.toLocaleString("vi-VN")} {line.currency}</td><td>{line.amount.toLocaleString("vi-VN")} {line.currency}</td></tr>)}</tbody></table>
        {quote && <p><strong>Subtotal:</strong> {formatVnd(quote.subtotalVnd)} · <strong>Discount:</strong> {formatVnd(quote.discountAmountVnd)} · <strong>VAT:</strong> {formatVnd(quote.vatAmountVnd)} · <strong>TỔNG / TOTAL:</strong> {formatVnd(quote.totalVnd)}</p>}
        <p><strong>Điều khoản / Terms:</strong> {quote?.paymentTerms || form.paymentTerms}<br /><strong>Ghi chú / Remarks:</strong> {quote?.remarks || form.remarks}</p>
        <p className="cell-sub">{t("Hiệu lực theo điều kiện báo giá; tỷ giá có thể thay đổi theo thời điểm.", "Subject to quote conditions; FX may change.")}</p>
      </div>
      {quote && versionsQuery.data && versionsQuery.data.length > 0 && (
        <div className="card no-print">
          <h2 className="sub-title">{t("Phiên bản", "Versions")}</h2>
          <ul>{versionsQuery.data.map((v) => <li key={v.id}>v{v.version} · {v.note} · {v.createdAt} · {v.createdBy}</li>)}</ul>
        </div>
      )}
      {fxQuery.data && <p className="cell-sub no-print">{t("Tỷ giá hiện tại", "Current FX")}: {fxQuery.data.map((r) => `${r.code}=${r.rateToVnd.toLocaleString("vi-VN")}`).join(" · ")}</p>}
    </div>
  );
}
