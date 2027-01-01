import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  useCreateQuote, useDeleteQuote, useDuplicateQuote, useEmailQuote, useFxRates, usePriceLibrary, useQuote,
  useQuoteDocumentSuggestions, useQuoteVersions, useSendQuote, useShipmentDetail, useUpdateQuote, useCreatePublicLink,
} from "../api/hooks";
import type { DocumentSuggestions, Quote, QuoteInput, QuoteLineInput, RateCard } from "../api/types";
import { QuoteIncotermMatrix } from "../components/QuoteIncotermMatrix";
import { InquiryPasteCard } from "../components/quote/InquiryPasteCard";
import { LoadCalculatorCard } from "../components/quote/LoadCalculatorCard";
import { QuoteHeaderCard } from "../components/quote/QuoteHeaderCard";
import { QuoteCargoCard } from "../components/quote/QuoteCargoCard";
import { QuoteRouteCard } from "../components/quote/QuoteRouteCard";
import { QuoteChargeTable } from "../components/quote/QuoteChargeTable";
import { QuoteDiscountTaxCard } from "../components/quote/QuoteDiscountTaxCard";
import { QuoteFxCard } from "../components/quote/QuoteFxCard";
import { QuoteRemarksCard } from "../components/quote/QuoteRemarksCard";
import { QuotePreviewSheet } from "../components/quote/QuotePreviewSheet";
import { errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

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

const blankLine = (): QuoteLineInput => ({ segment: "freight", description: "", qty: 1, unit: "Cont", currency: "USD", unitPrice: 0, responsibility: "seller", optional: false, incoterm: "", sortOrder: 0 });

const blankForm = (): QuoteInput => ({
  customer: "", salesName: "", salesInitials: "", incoterm: "FOB", mode: "FCL", origin: "", originPortCode: "", destination: "", destinationPortCode: "",
  carrier: "", etd: "", transitTime: "", schedule: "", freeTime: "", paymentTerms: "", validUntil: "", currency: "VND", fxRates: {},
  discountType: "percent", discountValue: 0, vatRate: 0, vatScope: "all", remarks: "", remarksManual: false, grossWeight: 0, cbm: 0, truck: "", lines: [],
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
  const createPublicLink = useCreatePublicLink();
  const versionsQuery = useQuoteVersions(isNew ? null : quoteId);
  const documentSuggestionsQuery = useQuoteDocumentSuggestions(isNew ? null : quoteId);
  const fxQuery = useFxRates();
  const priceLibraryQuery = usePriceLibrary();
  const [form, setForm] = useState<QuoteInput>(blankForm);
  const [lines, setLines] = useState<QuoteLineInput[]>([]);
  const [undoStack, setUndoStack] = useState<QuoteLineInput[][]>([]);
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
    setUndoStack([]);
    setPrefilled(true);
  }, [quote]);

  useEffect(() => {
    if (!isNew || !shipmentId || !shipmentQuery.data || prefilled) return;
    const d = shipmentQuery.data;
    setForm((f) => ({
      ...f, shipmentId: d.id, customer: f.customer || d.customer, incoterm: d.incoterm || f.incoterm, mode: d.mode || f.mode,
      origin: f.origin || d.origin || "", originPortCode: f.originPortCode || d.originPortCode || "",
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

  const pushUndo = () => setUndoStack((h) => [...h.slice(-19), lines]);
  const setLine = (idx: number, patch: Partial<QuoteLineInput>) => setLines((rows) => rows.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const moveLine = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= lines.length) return;
    pushUndo();
    const next = [...lines];
    [next[idx], next[target]] = [next[target], next[idx]];
    setLines(next);
  };
  const removeLine = (idx: number) => { pushUndo(); setLines((rows) => rows.filter((_, i) => i !== idx)); };
  const addLine = () => { pushUndo(); setLines((rows) => [...rows, { ...blankLine(), currency: form.currency, sortOrder: rows.length }]); };
  const undoLines = () => setUndoStack((h) => { if (!h.length) return h; setLines(h[h.length - 1]); return h.slice(0, -1); });
  const addFromLibrary = (cardId: string) => {
    const card = (priceLibraryQuery.data ?? []).find((c: RateCard) => c.id === cardId);
    if (!card) return;
    const price = Number(card.oceanUnitPrice ?? 0) + Number(card.thcUnitPrice ?? 0) + Number(card.cfsUnitPrice ?? 0);
    pushUndo();
    setLines((rows) => [...rows, { segment: "freight", description: `${card.mode} — ${card.note || "Giá thư viện"}`, qty: 1, unit: card.unit || "Cont", currency: "VND", unitPrice: price, responsibility: "seller", optional: false, incoterm: "", sortOrder: rows.length }]);
  };

  const applyInquiry = (fields: Record<string, unknown>) => {
    const text = (k: string) => (typeof fields[k] === "string" ? String(fields[k]) : "");
    setForm((f) => ({
      ...f,
      customer: text("company") || f.customer,
      origin: text("origin") || f.origin,
      destination: text("destination") || f.destination,
      mode: text("mode") || f.mode,
      incoterm: text("incoterm") || f.incoterm,
      grossWeight: typeof fields.grossWeight === "number" ? fields.grossWeight : f.grossWeight,
      cbm: typeof fields.cbm === "number" ? fields.cbm : f.cbm,
      remarks: [text("cargo"), text("message")].filter(Boolean).join("\n") || f.remarks,
      remarksManual: Boolean(text("cargo") || text("message")) || f.remarksManual,
    }));
  };

  const payload = (): QuoteInput => ({ ...form, lines, ...(quote ? { expectedVersion: quote.version } : {}) });
  const save = async () => {
    setError(null); setNotice(null);
    const parsed = quoteSchema.safeParse({ customer: form.customer, validUntil: form.validUntil, lines });
    if (!parsed.success) { setError(parsed.error.issues.map((i) => i.message).join("; ")); return; }
    setBusy(true);
    try {
      if (isNew) {
        const created = await createQuote.mutateAsync(payload());
        navigate(`/quotes/${created.id}`, { replace: true });
      } else {
        const updated = await updateQuote.mutateAsync(payload());
        setForm(toForm(updated)); setLines(toForm(updated).lines); setUndoStack([]); loadedQuoteId.current = updated.id;
      }
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const doAction = async (fn: () => Promise<unknown>, after?: () => void) => {
    setError(null); setBusy(true);
    try { await fn(); after?.(); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const sendEmail = async () => {
    if (!quote) return;
    const to = window.prompt(t("Email người nhận (khách hàng):", "Recipient email:"), "");
    if (!to || !to.trim()) return;
    setError(null); setNotice(null); setBusy(true);
    try {
      await emailQuote.mutateAsync({ quoteId: quote.id, to: to.trim() });
      setNotice(t("Đã gửi email báo giá tới {to}.", "Quote email sent to {to}.", { to: to.trim() }));
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };

  const shareQuote = async () => {
    if (!quote) return;
    setError(null); setNotice(null); setBusy(true);
    try {
      const link = await createPublicLink.mutateAsync({ kind: "quote", targetId: quote.id, expiresHours: 72 });
      const url = `${window.location.origin}${link.url}`;
      try { await navigator.clipboard.writeText(url); setNotice(t("Đã tạo link khách (hết hạn sau 72h) và copy: {url}", "Customer link created (expires in 72h) and copied: {url}", { url })); }
      catch { setNotice(t("Đã tạo link khách (hết hạn sau 72h): {url}", "Customer link created (expires in 72h): {url}", { url })); }
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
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
      <QuoteHeaderCard form={form} setField={setField} quote={quote} />
      <InquiryPasteCard onApply={applyInquiry} />
      <QuoteCargoCard form={form} setField={setField} />
      <LoadCalculatorCard setField={setField} />
      <QuoteRouteCard form={form} setField={setField} />
      {quote && <QuoteIncotermMatrix matrix={quote.incotermMatrix} />}
      <QuoteChargeTable lines={lines} form={form} priceLibrary={priceLibraryQuery.data ?? []} onSetLine={setLine} onMoveLine={moveLine} onRemoveLine={removeLine} onAddLine={addLine} onAddFromLibrary={addFromLibrary} onUndo={undoLines} canUndo={undoStack.length > 0} />
      <QuoteDiscountTaxCard form={form} setField={setField} />
      <QuoteFxCard form={form} setField={setField} fxRates={fxQuery.data} quote={quote} />
      <QuoteRemarksCard form={form} setForm={setForm} />
      <div className="card no-print">
        <div className="page-actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t("Đang lưu…", "Saving…") : t("Lưu", "Save")}</button>
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void doAction(() => sendQuote.mutateAsync(quote.id))}>{t("Gửi khách", "Send")}</button>}
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void sendEmail()}>{t("Gửi email", "Email")}</button>}
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void shareQuote()}>{t("Chia sẻ khách", "Share")}</button>}
          {quote && <button type="button" className="btn" disabled={busy} onClick={() => void doAction(() => duplicateQuote.mutateAsync(quote.id), () => navigate(`/quotes/${duplicateQuote.data?.id ?? ""}`))}>{t("Nhân bản", "Duplicate")}</button>}
          {quote && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void doAction(() => deleteQuote.mutateAsync(quote.id), () => navigate("/quotes"))}>{t("Xoá", "Delete")}</button>}
        </div>
      </div>
      <div className="card no-print">
        <h2 className="sub-title">{t("Tổng từ server", "Server totals")}</h2>
        {!totals ? <p className="empty-note">{t("Lưu báo giá để tính tổng.", "Save the quote to calculate totals.")}</p> : (
          <div className="mini-stats">
            <div><span>{t("Tạm tính", "Subtotal")}</span><strong>{formatVnd(totals.subtotalVnd)}</strong></div>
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
      <QuotePreviewSheet quote={quote} form={form} />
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
