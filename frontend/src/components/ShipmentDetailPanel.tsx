import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { apiDownload } from "../api/client";
import {
  useAddPayment,
  useCreateApproval,
  useCreateTask,
  useDecideApproval,
  useDeleteDocument,
  useDeleteTask,
  useCarriers,
  useRunDocumentOcr,
  useShipmentDetail,
  useCreatePublicLink,
  useShipmentDocumentSuggestions,
  useUpdateShipment,
  useUpdateTask,
  useUploadDocument,
  useVerifyPod,
  useApproveDocumentOcr,
} from "../api/hooks";
import type { Approval, ApprovalStatus, QuoteItem, Shipment, ShipmentDocument, ShipmentInput } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { formatVnd } from "../lib/format";
import { t as globalT, useI18n } from "../lib/i18n";
import { STAGE_OPTIONS, stageBadgeClass, stageIndex, stageLabel } from "../lib/shipment";
import { HsCodeCard } from "./HsCodeCard";
import { ShipmentDeadlineCard } from "./ShipmentDeadlineCard";
import { RagAskCard } from "./RagAskCard";
import { Banner, errorText } from "./ui";

type TabId = "overview" | "booking" | "quote" | "customs" | "invoice" | "tasks" | "documents" | "history";

const TABS: { id: TabId; label: string; labelEn: string }[] = [
  { id: "overview", label: "Tổng quan", labelEn: "Overview" },
  { id: "booking", label: "Booking", labelEn: "Booking" },
  { id: "quote", label: "Báo giá", labelEn: "Quotation" },
  { id: "customs", label: "Hải quan", labelEn: "Customs" },
  { id: "invoice", label: "Hoá đơn & thanh toán", labelEn: "Invoice & payments" },
  { id: "tasks", label: "Công việc & Duyệt", labelEn: "Tasks & approvals" },
  { id: "documents", label: "Tài liệu", labelEn: "Documents" },
  { id: "history", label: "Lịch sử", labelEn: "History" },
];

function quoteStatusLabel(status: string): string {
  switch ((status || "").trim().toLowerCase()) {
    case "draft":
      return globalT("Nháp", "Draft");
    case "sent":
      return globalT("Đã gửi khách", "Sent");
    case "accepted":
      return globalT("Đã chấp nhận", "Accepted");
    case "rejected":
      return globalT("Từ chối", "Rejected");
    default:
      return status || "—";
  }
}

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

function todayVi(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function ocrProviderLabel(provider: string, confidence: number | null): string {
  const pct = Math.round((confidence ?? 0) * 100);
  if (provider === "tesseract") return `OCR Tesseract (local) · ${pct}%`;
  if (provider === "pdf-text") return `OCR PDF text (local) · ${pct}%`;
  if (provider === "text") return `${globalT("OCR văn bản (text)", "OCR text")} · ${pct}%`;
  return `${globalT("OCR mô phỏng", "Simulated OCR")} · ${pct}%`;
}

function approvalStatus(s: ApprovalStatus): { cls: string; label: string } {
  switch (s) {
    case "approved":
      return { cls: "badge-success", label: globalT("Đã duyệt", "Approved") };
    case "rejected":
      return { cls: "badge-danger", label: globalT("Từ chối", "Rejected") };
    case "withdrawn":
      return { cls: "badge-neutral", label: globalT("Đã thu hồi", "Withdrawn") };
    default:
      return { cls: "badge-warning", label: globalT("Chờ duyệt", "Pending approval") };
  }
}

function docKindLabel(kind: string): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "img":
      return globalT("Ảnh", "Image");
    case "xls":
      return "Excel/CSV";
    case "doc":
      return "Word";
    default:
      return globalT("Tệp", "File");
  }
}

function formatBytes(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function formatNumberValue(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: maxFractionDigits }).format(value);
}

/** Parse số người dùng nhập kiểu VN (46.000.000 / 12,5) hoặc quốc tế (46000000 / 12.5). */
function parseNumberInput(raw: string): number {
  const cleaned = (raw || "").replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned === "-") return NaN;
  let text = cleaned;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    text = lastComma > lastDot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  } else if (lastComma >= 0) {
    text = text.replace(",", ".");
  } else if (lastDot >= 0) {
    const parts = text.split(".");
    if (parts.length > 2 || parts[parts.length - 1].length === 3) text = text.replace(/\./g, "");
  }
  const n = Number(text);
  return Number.isFinite(n) ? n : NaN;
}

function FormattedNumberInput({
  value,
  onChange,
  ariaLabel,
  disabled,
  maxFractionDigits = 2,
}: {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  maxFractionDigits?: number;
}) {
  const [text, setText] = useState(formatNumberValue(value, maxFractionDigits));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(formatNumberValue(value, maxFractionDigits));
  }, [value, maxFractionDigits]);
  return (
    <input
      className="input tabular quote-number-input"
      type="text"
      inputMode="decimal"
      value={text}
      aria-label={ariaLabel}
      disabled={disabled}
      onFocus={() => { focused.current = true; }}
      onBlur={() => {
        focused.current = false;
        const parsed = parseNumberInput(text);
        const safe = Number.isFinite(parsed) ? parsed : 0;
        setText(formatNumberValue(safe, maxFractionDigits));
        onChange(safe);
      }}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        const parsed = parseNumberInput(next);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
    />
  );
}

export function ShipmentDetailPanel({
  shipmentId,
  onClose,
  onEdit,
}: {
  shipmentId: string;
  onClose: () => void;
  onEdit: (shipment: Shipment) => void;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const detailQuery = useShipmentDetail(shipmentId);
  const documentSuggestionsQuery = useShipmentDocumentSuggestions(shipmentId);
  const approveOcr = useApproveDocumentOcr(shipmentId);
  const createPublicLink = useCreatePublicLink();
  const addPayment = useAddPayment(shipmentId);
  const createTask = useCreateTask(shipmentId);
  const updateTask = useUpdateTask(shipmentId);
  const deleteTask = useDeleteTask(shipmentId);
  const createApproval = useCreateApproval(shipmentId);
  const decideApproval = useDecideApproval(shipmentId);
  const uploadDoc = useUploadDocument(shipmentId);
  const verifyPod = useVerifyPod(shipmentId);
  const deleteDoc = useDeleteDocument(shipmentId);
  const runOcr = useRunDocumentOcr(shipmentId);
  const updateShipment = useUpdateShipment();
  const carriersQuery = useCarriers();
  const carriers = carriersQuery.data ?? [];
  const [ocrBusyId, setOcrBusyId] = useState<string | null>(null);

  const [tab, setTab] = useState<TabId>("overview");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form ghi thanh toán
  const [payDate, setPayDate] = useState(todayVi);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Chuyển khoản");
  const [payRef, setPayRef] = useState("");
  // Form công việc
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDue, setTaskDue] = useState("");
  // Form yêu cầu duyệt
  const [apTitle, setApTitle] = useState("");
  const [apLevel, setApLevel] = useState("1");
  const [apNote, setApNote] = useState("");
  // Form tài liệu
  const [file, setFile] = useState<File | null>(null);
  const [docCategory, setDocCategory] = useState("other");
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Form nghiệp vụ lô: booking / báo giá / hải quan / hoá đơn
  const [bookingNo, setBookingNo] = useState("");
  const [carrier, setCarrier] = useState("");
  const [vessel, setVessel] = useState("");
  const [voyage, setVoyage] = useState("");
  const [quoteStatus, setQuoteStatus] = useState("draft");
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([]);
  const [customsStatus, setCustomsStatus] = useState("pending");
  const [customsDecl, setCustomsDecl] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("0");
  const payIdemRef = useRef<{ key: string; sig: string }>({ key: "", sig: "" });
  const approvalIdemRef = useRef<{ key: string; sig: string }>({ key: "", sig: "" });
  const idemKey = (prefix: string) => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? `${prefix}-${crypto.randomUUID()}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  useEffect(() => {
    const s = detailQuery.data;
    if (!s) return;
    setBookingNo(s.bookingNo || "");
    setCarrier(s.carrier || "");
    setVessel(s.vessel || "");
    setVoyage(s.voyage || "");
    setQuoteStatus(s.quoteStatus || "draft");
    setQuoteItems(s.quoteItems || []);
    setCustomsStatus(s.customsStatus || "pending");
    setCustomsDecl(s.customsDecl || "");
    setInvoiceNo(s.invoiceNo || "");
    setInvoiceAmount(String(s.invoiceAmount ?? 0));
  }, [detailQuery.data]);

  // Modal: Esc đóng + khoá cuộn danh sách phía sau khi hồ sơ lô đang mở
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const shell = (content: ReactNode) => (
    <div
      className="modal-overlay shipment-detail-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {content}
    </div>
  );

  const clearMsg = () => {
    setMessage(null);
    setError(null);
  };

  const switchTab = (id: TabId) => {
    setTab(id);
    clearMsg();
  };

  const run = async (fn: () => Promise<unknown>, successMessage: string) => {
    clearMsg();
    setBusy(true);
    try {
      await fn();
      setMessage(successMessage);
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveShipmentPatch = async (patch: Partial<ShipmentInput>, successMessage: string) => {
    await run(() => updateShipment.mutateAsync({ id: shipmentId, patch }), successMessage);
  };

  const d = detailQuery.data;

  if (detailQuery.isLoading && !d) {
    return shell(
      <section className="card ship-detail-modal" id="shipDetailCard" aria-label={t("Hồ sơ lô hàng", "Shipment profile")}>
        <div className="card-body state-card">{t("Đang tải hồ sơ lô {id}…", "Loading shipment profile {id}…", { id: shipmentId })}</div>
      </section>,
    );
  }
  if (!d) {
    return shell(
      <section className="card ship-detail-modal" id="shipDetailCard" aria-label={t("Hồ sơ lô hàng", "Shipment profile")}>
        <div className="card-body state-card">
          <Banner kind="error">{errorText(detailQuery.error)}</Banner>
          <div className="row-actions">
            <button type="button" className="btn btn-outline" onClick={() => void detailQuery.refetch()}>
              {t("Thử lại", "Retry")}
            </button>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              {t("Đóng", "Close")}
            </button>
          </div>
        </div>
      </section>,
    );
  }

  const outstanding = Math.max(0, d.invoiceAmount - d.paidAmount);
  const quoteTotal = quoteItems.reduce((sum, it) => sum + (Number.isFinite(it.qty) ? it.qty : 0) * (Number.isFinite(it.unitPrice) ? it.unitPrice : 0), 0);

  const handleAddPayment = async () => {
    clearMsg();
    const amount = Number(payAmount);
    const date = payDate.trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(t("Số tiền thanh toán phải lớn hơn 0.", "Payment amount must be greater than 0."));
      return;
    }
    if (!payMethod.trim()) {
      setError(t("Chọn phương thức thanh toán.", "Select a payment method."));
      return;
    }
    if (date && !DATE_RE.test(date)) {
      setError(t("Ngày thanh toán phải theo định dạng dd/mm/yyyy.", "Payment date must use dd/mm/yyyy format."));
      return;
    }
    const payload = { amount, method: payMethod.trim(), ref: payRef.trim(), date: date || undefined };
    const sig = JSON.stringify(payload);
    if (!payIdemRef.current.key || payIdemRef.current.sig !== sig) {
      payIdemRef.current = { key: idemKey("pay"), sig };
    }
    const ok = await run(
      () => addPayment.mutateAsync({ ...payload, idempotencyKey: payIdemRef.current.key }),
      t("Đã ghi nhận thanh toán {amount}.", "Recorded payment {amount}.", { amount: formatVnd(amount) }),
    );
    if (ok) {
      payIdemRef.current = { key: "", sig: "" };
      setPayAmount("");
      setPayRef("");
    }
  };

  const handleAddTask = async () => {
    const title = taskTitle.trim();
    if (!title) {
      setError(t("Nhập tiêu đề công việc.", "Enter a task title."));
      return;
    }
    const due = taskDue.trim();
    if (due && !DATE_RE.test(due)) {
      setError(t("Hạn công việc phải theo định dạng dd/mm/yyyy.", "Task due date must use dd/mm/yyyy format."));
      return;
    }
    const ok = await run(
      () => createTask.mutateAsync({ title, assignee: taskAssignee.trim(), due }),
      t("Đã thêm công việc \"{title}\".", "Task \"{title}\" added.", { title }),
    );
    if (ok) {
      setTaskTitle("");
      setTaskAssignee("");
      setTaskDue("");
    }
  };

  const handleCreateApproval = async () => {
    const title = apTitle.trim();
    if (!title) {
      setError(t("Nhập tiêu đề yêu cầu duyệt.", "Enter an approval request title."));
      return;
    }
    const ok = await run(
      () => createApproval.mutateAsync({ title, level: Number(apLevel) || 1, note: apNote.trim() }),
      t("Đã gửi yêu cầu duyệt \"{title}\".", "Approval request \"{title}\" submitted.", { title }),
    );
    if (ok) {
      setApTitle("");
      setApNote("");
    }
  };

  const handleDecide = async (a: Approval, status: "approved" | "rejected" | "withdrawn") => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const expectedLevel = status === "withdrawn" ? undefined : (a.approvedLevel ?? 0) + 1;
      const sig = `${a.id}:${status}:${expectedLevel ?? ""}`;
      if (!approvalIdemRef.current.key || approvalIdemRef.current.sig !== sig) {
        approvalIdemRef.current = { key: idemKey("appr"), sig };
      }
      const res = await decideApproval.mutateAsync({
        approvalId: a.id,
        status,
        expectedLevel,
        idempotencyKey: approvalIdemRef.current.key,
      });
      approvalIdemRef.current = { key: "", sig: "" };
      if (status === "withdrawn") setMessage(t("Đã thu hồi yêu cầu \"{title}\".", "Request \"{title}\" withdrawn.", { title: a.title }));
      else if (res.status === "approved") setMessage(t("Đã duyệt yêu cầu \"{title}\" (đủ {level} cấp).", "Request \"{title}\" approved ({level} level(s)).", { title: a.title, level: res.level }));
      else if (res.status === "rejected") setMessage(t("Đã từ chối yêu cầu \"{title}\".", "Request \"{title}\" rejected.", { title: a.title }));
      else setMessage(t("Đã duyệt cấp {approved}/{level} cho \"{title}\" — chờ cấp tiếp theo.", "Approved level {approved}/{level} for \"{title}\" — awaiting next level.", { approved: res.approvedLevel, level: res.level, title: a.title }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunOcr = async (doc: ShipmentDocument) => {
    setError(null);
    setMessage(null);
    setOcrBusyId(doc.id);
    try {
      await runOcr.mutateAsync(doc.id);
      setMessage(t("Đã chạy lại OCR cho \"{name}\".", "Re-ran OCR for \"{name}\".", { name: doc.name }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setOcrBusyId(null);
    }
  };

  const handleShareShipment = async () => {
    setError(null); setMessage(null);
    try {
      const link = await createPublicLink.mutateAsync({ kind: "shipment", targetId: shipmentId, expiresHours: 72 });
      const url = `${window.location.origin}${link.url}`;
      try { await navigator.clipboard.writeText(url); setMessage(t("Đã tạo link khách (72h) và copy: {url}", "Customer link created (72h) and copied: {url}", { url })); }
      catch { setMessage(t("Đã tạo link khách (72h): {url}", "Customer link created (72h): {url}", { url })); }
    } catch (err) { setError(errorText(err)); }
  };

  const handleApproveOcr = async (doc: ShipmentDocument) => {
    setError(null); setMessage(null); setOcrBusyId(doc.id);
    try {
      await approveOcr.mutateAsync({ docId: doc.id, fields: doc.ocrFields, applyToShipment: true });
      setMessage(t("Đã duyệt OCR tài liệu \"{name}\" và điền thông tin vào lô.", "Approved OCR for \"{name}\" and applied fields to the shipment.", { name: doc.name }));
    } catch (err) { setError(errorText(err)); } finally { setOcrBusyId(null); }
  };

  const handleUpload = async () => {
    if (!file) {
      setError(t("Chọn tệp trước khi tải lên.", "Choose a file before uploading."));
      return;
    }
    const ok = await run(() => uploadDoc.mutateAsync({ file, category: docCategory }), t("Đã tải lên tài liệu \"{name}\".", "Document \"{name}\" uploaded.", { name: file.name }));
    if (ok) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleVerifyPod = async (doc: ShipmentDocument) => {
    await run(
      () => verifyPod.mutateAsync({ docId: doc.id, signerName: user?.name || "Người xác minh", signedAt: todayVi() }),
      t("Đã xác minh POD \"{name}\".", "POD \"{name}\" verified.", { name: doc.name }),
    );
  };

  const handleDownload = async (doc: ShipmentDocument) => {
    clearMsg();
    try {
      const { blob, filename } = await apiDownload(doc.downloadUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || doc.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return shell(
    <section className="card ship-detail-modal" id="shipDetailCard" role="dialog" aria-modal="true" aria-labelledby="shipDetailTitle">
      <header className="card-header">
        <h2 className="card-title" id="shipDetailTitle">
          <span className="mono">{d.id}</span> — {d.customer}{" "}
          <span className={`badge ${stageBadgeClass(d.stage)}`}>{stageLabel(d.stage)}</span>
        </h2>
        <div className="row-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(d)}>
            {t("Sửa lô", "Edit shipment")}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            {t("Đóng", "Close")}
          </button>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label={t("Hồ sơ lô hàng", "Shipment profile")}>
        {TABS.map((tabDef) => (
          <button
            key={tabDef.id}
            type="button"
            role="tab"
            id={`tab-${tabDef.id}`}
            aria-selected={tab === tabDef.id}
            aria-controls="shipTabPanel"
            className={`tab-btn${tab === tabDef.id ? " is-active" : ""}`}
            onClick={() => switchTab(tabDef.id)}
          >
            {t(tabDef.label, tabDef.labelEn)}
          </button>
        ))}
      </div>

      <div className="card-body tab-panel" role="tabpanel" id="shipTabPanel" aria-labelledby={`tab-${tab}`}>
        {message && <Banner kind="success">{message}</Banner>}
        {error && <Banner kind="error">{error}</Banner>}

        {tab === "overview" && (
          <>
            <div className="page-actions" style={{ marginBottom: 10 }}>
              <button type="button" className="btn btn-sm" onClick={() => void handleShareShipment()}>{t("Chia sẻ khách", "Share with customer")}</button>
            </div>
            <div className="stepper" aria-label={t("Chặng của lô", "Shipment stage")}>
              {STAGE_OPTIONS.map((s, i) => {
                const idx = stageIndex(d.stage);
                return (
                  <span
                    key={s.id}
                    className={`step${idx > i ? " done" : idx === i ? " current" : ""}`}
                    aria-current={idx === i ? "step" : undefined}
                  >
                    {stageLabel(s.id)}
                  </span>
                );
              })}
            </div>
            <div className="detail-grid">
              <Info label={t("Tuyến", "Route")}>{d.route}</Info>
              <Info label={t("Phương thức / Dịch vụ", "Mode / Service")}>{d.modeSummary || d.mode}{d.service ? ` · ${d.service}` : ""}</Info>
              <Info label="Incoterm">{d.incoterm || "—"}</Info>
              <Info label="ETD / ETA">{d.etd} → {d.eta}</Info>
              <Info label={t("Phụ trách", "Owner")}>{d.owner}</Info>
              <Info label={t("Mặt hàng / HS Code", "Cargo / HS Code")}>{d.cargo || "—"}{d.hsCode ? ` · ${d.hsCode}` : ""}</Info>
              <Info label={t("Kiện / Trọng lượng / CBM", "Packages / Weight / CBM")}>{t("{n} kiện", "{n} package(s)", { n: d.cartons })} · {d.grossKg} kg · {d.cbm} CBM</Info>
              <Info label={t("Booking / Hãng tàu", "Booking / Carrier")}>{d.bookingNo || "—"}{d.carrier ? ` · ${d.carrier}` : ""}</Info>
              <Info label={t("Báo giá", "Quote")}>{formatVnd(d.quoteAmount)} · {quoteStatusLabel(d.quoteStatus)}</Info>
              <Info label={t("Hải quan", "Customs")}>{d.customsStatus || "—"}{d.customsDecl ? ` · ${d.customsDecl}` : ""}</Info>
              <Info label={t("Hoá đơn", "Invoice")}>{d.invoiceNo || "—"} · {formatVnd(d.invoiceAmount)}</Info>
              <Info label={t("Đã thu", "Paid")}>{formatVnd(d.paidAmount)}</Info>
              <Info label={t("Ngày tạo / cập nhật", "Created / updated")}>{d.createdAt} · {d.updatedAt}</Info>
            </div>
            {d.note && <p className="detail-note">{t("Ghi chú:", "Notes:")} {d.note}</p>}
            <ShipmentDeadlineCard shipmentId={d.id} />
          </>
        )}

        {tab === "booking" && (
          <>
            {!d.bookingNo && <p className="empty-note">{t("Lô chưa có thông tin booking.", "This shipment has no booking information yet.")}</p>}
            <div className="detail-grid">
              <Info label={t("Số booking", "Booking number")}>{d.bookingNo || "—"}</Info>
              <Info label={t("Hãng tàu / Đại lý", "Carrier / Agent")}>{d.carrier || "—"}</Info>
              <Info label={t("Tàu / Chuyến", "Vessel / Voyage")}>{d.vessel || "—"}{d.voyage ? ` · ${d.voyage}` : ""}</Info>
              <Info label="ETD / ETA">{d.etd} → {d.eta}</Info>
              <Info label={t("Phương thức", "Mode")}>{d.modeSummary || d.mode}</Info>
              <Info label={t("Dịch vụ", "Service")}>{d.service || "—"}</Info>
              <Info label="Incoterm">{d.incoterm || "—"}</Info>
              <Info label={t("Phụ trách", "Owner")}>{d.owner}</Info>
              <Info label={t("Mặt hàng", "Cargo")}>{d.cargo || "—"}</Info>
              <Info label="HS Code">{d.hsCode || "—"}</Info>
              <Info label={t("Số kiện / Trọng lượng", "Packages / Weight")}>{t("{n} kiện", "{n} package(s)", { n: d.cartons })} · {d.grossKg} kg</Info>
              <Info label={t("Thể tích (CBM)", "Volume (CBM)")}>{d.cbm}</Info>
            </div>
            <h3 className="sub-title">{t("Cập nhật booking", "Update booking")}</h3>
            <div className="inline-form" role="group" aria-label={t("Cập nhật booking", "Update booking")}>
              <label className="field"><span>{t("Số booking", "Booking no")}</span><input id="booking-no" className="input" value={bookingNo} onChange={(e) => setBookingNo(e.target.value)} disabled={d.stage === "closed"} /></label>
              <label className="field"><span>{t("Hãng tàu (mã)", "Carrier code")}</span><input id="booking-carrier" className="input" list="booking-carrier-codes" value={carrier} onChange={(e) => setCarrier(e.target.value)} disabled={d.stage === "closed"} placeholder="MAEU" /><datalist id="booking-carrier-codes">{carriers.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}</datalist></label>
              <label className="field"><span>{t("Tàu", "Vessel")}</span><input id="booking-vessel" className="input" value={vessel} onChange={(e) => setVessel(e.target.value)} disabled={d.stage === "closed"} /></label>
              <label className="field"><span>{t("Chuyến", "Voyage")}</span><input id="booking-voyage" className="input" value={voyage} onChange={(e) => setVoyage(e.target.value)} disabled={d.stage === "closed"} /></label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy || d.stage === "closed"} onClick={() => void saveShipmentPatch({ bookingNo, carrier, vessel, voyage }, t("Đã cập nhật booking.", "Booking updated."))}>{t("Lưu booking", "Save booking")}</button>
            </div>
            {d.note && <p className="detail-note">{t("Ghi chú:", "Notes:")} {d.note}</p>}
          </>
        )}

        {tab === "quote" && (
          <>
            <div className="page-actions" style={{ marginBottom: 10 }}>
              <Link className="btn btn-primary btn-sm" to={`/quotes/new?shipmentId=${encodeURIComponent(shipmentId)}`}>{t("Mở Quote Workbench", "Open Quote Workbench")}</Link>
            </div>
            <div className="mini-stats">
              <div><span>{t("Trạng thái báo giá", "Quote status")}</span><strong>{quoteStatusLabel(d.quoteStatus)}</strong></div>
              <div><span>{t("Tổng giá trị", "Total value")}</span><strong>{formatVnd(d.quoteAmount)}</strong></div>
              <div><span>{t("Số dòng phí", "Charge lines")}</span><strong>{d.quoteItems.length}</strong></div>
            </div>
            {d.quoteItems.length === 0 ? (
              <p className="empty-note">{t("Lô chưa có báo giá / bảng phí.", "This shipment has no quotation / charge schedule yet.")}</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("Hạng mục phí", "Charge item")}</th>
                      <th>{t("SL", "Qty")}</th>
                      <th>{t("Đơn vị", "Unit")}</th>
                      <th>{t("Đơn giá", "Unit price")}</th>
                      <th>{t("Thành tiền", "Amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.quoteItems.map((it, idx) => (
                      <tr key={idx}>
                        <td>{it.desc}</td>
                        <td className="tabular">{it.qty}</td>
                        <td>{it.unit}</td>
                        <td className="tabular">{formatVnd(it.unitPrice)}</td>
                        <td className="tabular fw-600">{formatVnd(it.qty * it.unitPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <h3 className="sub-title">{t("Sửa báo giá", "Edit quotation")}</h3>
            <div className="quote-editor">
              {quoteItems.length === 0 && (
                <p className="empty-note">{t("Chưa có dòng phí. Bấm “Thêm dòng phí” để nhập báo giá.", "No charge lines yet. Click “Add charge line” to start.")}</p>
              )}
              {quoteItems.length > 0 && (
                <div className="quote-editor-head" aria-hidden="true">
                  <span>{t("Hạng mục phí", "Charge item")}</span>
                  <span>{t("Số lượng", "Qty")}</span>
                  <span>{t("Đơn vị", "Unit")}</span>
                  <span>{t("Đơn giá (VNĐ)", "Unit price (VND)")}</span>
                  <span>{t("Thành tiền", "Amount")}</span>
                  <span />
                </div>
              )}
              {quoteItems.map((it, idx) => (
                <div key={idx} className="quote-editor-row">
                  <label className="quote-field">
                    <span>{t("Hạng mục phí", "Charge item")}</span>
                    <input className="input" value={it.desc} onChange={(e) => setQuoteItems(quoteItems.map((x, i) => i === idx ? { ...x, desc: e.target.value } : x))} disabled={d.stage === "closed"} aria-label={t("Hạng mục phí", "Charge item")} placeholder={t("Ví dụ: Cước biển", "e.g. Ocean freight")} />
                  </label>
                  <label className="quote-field">
                    <span>{t("Số lượng", "Qty")}</span>
                    <FormattedNumberInput value={it.qty} onChange={(n) => setQuoteItems(quoteItems.map((x, i) => i === idx ? { ...x, qty: n } : x))} disabled={d.stage === "closed"} ariaLabel={t("Số lượng", "Quantity")} />
                  </label>
                  <label className="quote-field">
                    <span>{t("Đơn vị", "Unit")}</span>
                    <input className="input" value={it.unit} onChange={(e) => setQuoteItems(quoteItems.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))} disabled={d.stage === "closed"} aria-label={t("Đơn vị", "Unit")} placeholder="CBM / Cont" />
                  </label>
                  <label className="quote-field">
                    <span>{t("Đơn giá (VNĐ)", "Unit price (VND)")}</span>
                    <FormattedNumberInput value={it.unitPrice} onChange={(n) => setQuoteItems(quoteItems.map((x, i) => i === idx ? { ...x, unitPrice: n } : x))} disabled={d.stage === "closed"} ariaLabel={t("Đơn giá", "Unit price")} />
                  </label>
                  <div className="quote-field quote-line-total">
                    <span>{t("Thành tiền", "Amount")}</span>
                    <strong className="tabular">{formatVnd((Number.isFinite(it.qty) ? it.qty : 0) * (Number.isFinite(it.unitPrice) ? it.unitPrice : 0))}</strong>
                  </div>
                  <button type="button" className="btn btn-soft-danger btn-sm quote-remove-btn" disabled={d.stage === "closed"} onClick={() => setQuoteItems(quoteItems.filter((_, i) => i !== idx))} aria-label={t("Xoá dòng báo giá", "Remove quote line")}>{t("Xoá", "Remove")}</button>
                </div>
              ))}
              <div className="quote-editor-footer">
                <button type="button" className="btn btn-outline btn-sm" disabled={d.stage === "closed"} onClick={() => setQuoteItems([...quoteItems, { desc: "", qty: 1, unit: "Cont", unitPrice: 0 }])}>+ {t("Thêm dòng phí", "Add charge line")}</button>
                <div className="quote-total"><span>{t("Tổng báo giá", "Quote total")}</span><strong className="tabular">{formatVnd(quoteTotal)}</strong></div>
              </div>
              <div className="inline-form quote-settings" role="group" aria-label={t("Thiết lập báo giá", "Quotation settings")}>
                <label className="field"><span>{t("Trạng thái báo giá", "Quote status")}</span><select className="input" value={quoteStatus} onChange={(e) => setQuoteStatus(e.target.value)} disabled={d.stage === "closed"}><option value="draft">{quoteStatusLabel("draft")}</option><option value="sent">{quoteStatusLabel("sent")}</option><option value="accepted">{quoteStatusLabel("accepted")}</option><option value="rejected">{quoteStatusLabel("rejected")}</option></select></label>
                <button type="button" className="btn btn-primary inline-form-btn" disabled={busy || d.stage === "closed"} onClick={() => void saveShipmentPatch({ quoteStatus, quoteItems: quoteItems.map((it) => ({ ...it, desc: it.desc.trim(), unit: it.unit.trim() })) }, t("Đã cập nhật báo giá.", "Quotation updated."))}>{t("Lưu báo giá", "Save quotation")}</button>
              </div>
            </div>
          </>
        )}

        {tab === "customs" && (
          <>
            <div className="detail-grid">
              <Info label={t("Trạng thái hải quan", "Customs status")}><span className={`badge ${d.customsStatus === "cleared" ? "badge-success" : d.customsStatus === "pending" ? "badge-warning" : "badge-info"}`}>{d.customsStatus || "—"}</span></Info>
              <Info label={t("Số tờ khai", "Declaration number")}>{d.customsDecl || "—"}</Info>
              <Info label={t("Phụ trách", "Owner")}>{d.owner}</Info>
              <Info label={t("Cập nhật gần nhất", "Last updated")}>{d.updatedAt}</Info>
            </div>
            {!d.customsDecl && <p className="empty-note">{t("Chưa có tờ khai hải quan cho lô này.", "No customs declaration for this shipment yet.")}</p>}
            <h3 className="sub-title">{t("Cập nhật hải quan", "Update customs")}</h3>
            <div className="inline-form" role="group" aria-label={t("Cập nhật hải quan", "Update customs")}>
              <label className="field"><span>{t("Trạng thái", "Status")}</span><select id="customs-status" className="input" value={customsStatus} onChange={(e) => setCustomsStatus(e.target.value)} disabled={d.stage === "closed"}><option value="pending">pending</option><option value="processing">processing</option><option value="cleared">cleared</option><option value="rejected">rejected</option></select></label>
              <label className="field"><span>{t("Số tờ khai", "Declaration no")}</span><input id="customs-decl" className="input" value={customsDecl} onChange={(e) => setCustomsDecl(e.target.value)} disabled={d.stage === "closed"} /></label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy || d.stage === "closed"} onClick={() => void saveShipmentPatch({ customsStatus, customsDecl }, t("Đã cập nhật hải quan.", "Customs updated."))}>{t("Lưu hải quan", "Save customs")}</button>
            </div>
            <HsCodeCard initialCode={d.hsCode} />
            <RagAskCard />
          </>
        )}

        {tab === "invoice" && (
          <>
            <div className="mini-stats">
              <div><span>{t("Số hoá đơn", "Invoice number")}</span><strong>{d.invoiceNo || t("Chưa xuất", "Not issued")}</strong></div>
              <div><span>{t("Giá trị hoá đơn", "Invoice value")}</span><strong>{formatVnd(d.invoiceAmount)}</strong></div>
              <div><span>{t("Đã thu", "Paid")}</span><strong>{formatVnd(d.paidAmount)}</strong></div>
              <div><span>{t("Còn lại", "Remaining")}</span><strong className={outstanding > 0 ? "text-danger" : ""}>{formatVnd(outstanding)}</strong></div>
            </div>
            {d.invoiceAmount === 0 && <p className="empty-note">{t("Lô chưa xuất hoá đơn — thanh toán vẫn được ghi nhận vào “Đã thu”.", "This shipment has no invoice yet — payments are still recorded under “Paid”.")}</p>}
            <h3 className="sub-title">{t("Cập nhật hoá đơn", "Update invoice")}</h3>
            <div className="inline-form" role="group" aria-label={t("Cập nhật hoá đơn", "Update invoice")}>
              <label className="field"><span>{t("Số hoá đơn", "Invoice no")}</span><input id="invoice-no" className="input" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} disabled={d.stage === "closed"} /></label>
              <label className="field"><span>{t("Giá trị (VNĐ)", "Amount (VND)")}</span><input id="invoice-amount" className="input" type="number" min={0} step="any" value={invoiceAmount} onChange={(e) => setInvoiceAmount(e.target.value)} disabled={d.stage === "closed"} /></label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy || d.stage === "closed"} onClick={() => void saveShipmentPatch({ invoiceNo, invoiceAmount: Math.max(0, Number(invoiceAmount) || 0) }, t("Đã cập nhật hoá đơn.", "Invoice updated."))}>{t("Lưu hoá đơn", "Save invoice")}</button>
            </div>

            <h3 className="sub-title">{t("Lịch sử thanh toán", "Payment history")}</h3>
            {d.payments.length === 0 ? (
              <p className="empty-note">{t("Chưa có thanh toán nào được ghi nhận.", "No payments recorded yet.")}</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("Ngày", "Date")}</th>
                      <th>{t("Số tiền", "Amount")}</th>
                      <th>{t("Phương thức", "Method")}</th>
                      <th>{t("Tham chiếu", "Reference")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="tabular">{p.date}</td>
                        <td className="tabular fw-600">{formatVnd(p.amount)}</td>
                        <td>{p.method}</td>
                        <td className="mono">{p.ref || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 className="sub-title">{t("Ghi nhận thanh toán", "Record payment")}</h3>
            <div className="inline-form" role="group" aria-label={t("Ghi nhận thanh toán", "Record payment")}>
              <label className="field">
                <span>{t("Ngày (dd/mm/yyyy)", "Date (dd/mm/yyyy)")}</span>
                <input className="input" type="text" value={payDate} onChange={(e) => setPayDate(e.target.value)} aria-label={t("Ngày thanh toán", "Payment date")} />
              </label>
              <label className="field">
                <span>{t("Số tiền (VNĐ)", "Amount (VND)")}</span>
                <input className="input" type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="50000000" aria-label={t("Số tiền thanh toán", "Payment amount")} />
              </label>
              <label className="field">
                <span>{t("Phương thức", "Method")}</span>
                <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} aria-label={t("Phương thức thanh toán", "Payment method")}>
                  <option value="Chuyển khoản">{t("Chuyển khoản", "Bank transfer")}</option>
                  <option value="Tiền mặt">{t("Tiền mặt", "Cash")}</option>
                  <option value="Bù trừ">{t("Bù trừ", "Offset")}</option>
                </select>
              </label>
              <label className="field">
                <span>{t("Tham chiếu", "Reference")}</span>
                <input className="input" type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="FT-2612-001" aria-label={t("Tham chiếu thanh toán", "Payment reference")} />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleAddPayment()}>
                {busy ? t("Đang lưu…", "Saving…") : t("Ghi nhận thanh toán", "Record payment")}
              </button>
            </div>
          </>
        )}

        {tab === "tasks" && (
          <>
            <h3 className="sub-title">{t("Công việc ({n})", "Tasks ({n})", { n: d.tasks.length })}</h3>
            {d.tasks.length === 0 ? (
              <p className="empty-note">{t("Chưa có công việc nào.", "No tasks yet.")}</p>
            ) : (
              <ul className="task-list">
                {d.tasks.map((task) => (
                  <li key={task.id} className={`task-row${task.done ? " is-done" : ""}`}>
                    <input
                      type="checkbox"
                      checked={task.done}
                      disabled={busy}
                      aria-label={
                        task.done
                          ? t("Đánh dấu chưa xong cho {title}", "Mark {title} as not done", { title: task.title })
                          : t("Đánh dấu xong cho {title}", "Mark {title} as done", { title: task.title })
                      }
                      onChange={() =>
                        void run(
                          () => updateTask.mutateAsync({ taskId: task.id, patch: { done: !task.done } }),
                          task.done ? t("Đã mở lại công việc.", "Task reopened.") : t("Đã hoàn thành công việc.", "Task completed."),
                        )
                      }
                    />
                    <div className="task-main">
                      <strong>{task.title}</strong>
                      <span className="cell-sub">
                        {task.assignee || t("Chưa giao", "Unassigned")} · {task.due ? t("hạn {date}", "due {date}", { date: task.due }) : t("không hạn", "no due date")} · {t("tạo bởi", "created by")} {task.createdBy || "—"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-soft-danger btn-sm"
                      disabled={busy}
                      onClick={() => void run(() => deleteTask.mutateAsync(task.id), t("Đã xoá công việc \"{title}\".", "Task \"{title}\" deleted.", { title: task.title }))}
                    >
                      {t("Xoá", "Delete")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="inline-form" role="group" aria-label={t("Thêm công việc", "Add task")}>
              <label className="field">
                <span>{t("Tiêu đề công việc", "Task title")}</span>
                <input className="input" type="text" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder={t("Xác nhận booking với hãng tàu", "Confirm booking with the shipping line")} aria-label={t("Tiêu đề công việc", "Task title")} />
              </label>
              <label className="field">
                <span>{t("Người làm", "Assignee")}</span>
                <input className="input" type="text" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} placeholder="Nguyễn Thu Hà" aria-label={t("Người làm công việc", "Task assignee")} />
              </label>
              <label className="field">
                <span>{t("Hạn (dd/mm/yyyy)", "Due (dd/mm/yyyy)")}</span>
                <input className="input" type="text" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} placeholder="22/12/2026" aria-label={t("Hạn công việc", "Task due date")} />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleAddTask()}>
                {t("Thêm công việc", "Add task")}
              </button>
            </div>

            <h3 className="sub-title">{t("Yêu cầu duyệt ({n})", "Approval requests ({n})", { n: d.approvals.length })}</h3>
            {d.approvals.length === 0 ? (
              <p className="empty-note">{t("Chưa có yêu cầu duyệt nào.", "No approval requests yet.")}</p>
            ) : (
              <ul className="approval-list">
                {d.approvals.map((a) => {
                  const st = approvalStatus(a.status);
                  const requesterSelf = (a.requestedBy || "").trim() === (user?.name || "").trim();
                  const alreadyApproved = (a.decisions || []).some((dec) => dec.status === "approved" && (dec.by || "").trim() === (user?.name || "").trim());
                  const canApprove = isAdmin && !requesterSelf && !alreadyApproved;
                  const canWithdraw = isAdmin || requesterSelf;
                  return (
                    <li key={a.id} className="approval-row">
                      <div className="approval-head">
                        <strong>{a.title}</strong>
                        <span className="badge badge-neutral">{t("Cần {level} cấp", "Requires {level} level(s)", { level: a.level })}</span>
                        <span className="badge badge-info">{t("Đã duyệt {approved}/{level}", "Approved {approved}/{level}", { approved: a.approvedLevel, level: a.level })}</span>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="cell-sub">
                        {t("Yêu cầu bởi {by} · {created}", "Requested by {by} · {created}", { by: a.requestedBy || "—", created: a.createdAt || "—" })}
                        {a.decidedBy ? ` · ${t("xử lý bởi {by} lúc {at}", "handled by {by} at {at}", { by: a.decidedBy, at: a.decidedAt })}` : ""}
                      </div>
                      {a.note && <p className="approval-note">{a.note}</p>}
                      {a.decisionNote && <p className="approval-note">{t("Ý kiến xử lý:", "Decision note:")} {a.decisionNote}</p>}
                      {a.decisions && a.decisions.length > 0 && (
                        <ul className="decision-list">
                          {a.decisions.map((dec, idx) => (
                            <li key={idx} className="cell-sub">
                              {t("Cấp {level}:", "Level {level}:", { level: dec.level })}{" "}
                              {dec.status === "approved" ? t("Đã duyệt", "Approved") : dec.status === "rejected" ? t("Từ chối", "Rejected") : t("Thu hồi", "Withdrawn")} {t("bởi {by} lúc {at}", "by {by} at {at}", { by: dec.by, at: dec.at })}
                              {dec.note ? ` — ${dec.note}` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                      {a.status === "pending" && (
                        <div className="row-actions approval-actions">
                          {canApprove && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleDecide(a, "approved")}>
                                {a.level > 1 ? t("Duyệt cấp {next}/{level}", "Approve level {next}/{level}", { next: (a.approvedLevel ?? 0) + 1, level: a.level }) : t("Duyệt", "Approve")}
                              </button>
                              <button type="button" className="btn btn-soft-danger btn-sm" disabled={busy} onClick={() => void handleDecide(a, "rejected")}>
                                {t("Từ chối", "Reject")}
                              </button>
                            </>
                          )}
                          {canWithdraw && (
                            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void handleDecide(a, "withdrawn")}>
                              {t("Thu hồi", "Withdraw")}
                            </button>
                          )}
                          {!isAdmin && <span className="cell-sub">{t("Chỉ Quản trị được duyệt/từ chối; chỉ người yêu cầu/admin được thu hồi.", "Only Admins can approve/reject; only the requester/admin can withdraw.")}</span>}
                          {isAdmin && requesterSelf && <span className="cell-sub">{t("Không thể tự duyệt yêu cầu của chính mình.", "You cannot approve your own request.")}</span>}
                          {isAdmin && alreadyApproved && !requesterSelf && <span className="cell-sub">{t("Bạn đã duyệt cấp trước; cấp tiếp theo cần người duyệt khác.", "You already approved a previous level; another approver is required.")}</span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="inline-form" role="group" aria-label={t("Tạo yêu cầu duyệt", "Create approval request")}>
              <label className="field">
                <span>{t("Tiêu đề yêu cầu", "Request title")}</span>
                <input className="input" type="text" value={apTitle} onChange={(e) => setApTitle(e.target.value)} placeholder={t("Duyệt báo giá gửi khách", "Approve quotation to customer")} aria-label={t("Tiêu đề yêu cầu duyệt", "Approval request title")} />
              </label>
              <label className="field">
                <span>{t("Cấp duyệt", "Approval level")}</span>
                <select className="input" value={apLevel} onChange={(e) => setApLevel(e.target.value)} aria-label={t("Cấp duyệt", "Approval level")}>
                  <option value="1">{t("Cấp 1", "Level 1")}</option>
                  <option value="2">{t("Cấp 2", "Level 2")}</option>
                  <option value="3">{t("Cấp 3", "Level 3")}</option>
                </select>
              </label>
              <label className="field">
                <span>{t("Ghi chú", "Notes")}</span>
                <input className="input" type="text" value={apNote} onChange={(e) => setApNote(e.target.value)} placeholder={t("Lý do / căn cứ duyệt", "Reason / approval basis")} aria-label={t("Ghi chú yêu cầu duyệt", "Approval request note")} />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleCreateApproval()}>
                {t("Gửi yêu cầu duyệt", "Submit approval request")}
              </button>
            </div>
          </>
        )}

        {tab === "documents" && (
          <>
            {documentSuggestionsQuery.data && (
              <div className="doc-suggestions" aria-label={t("Chứng từ gợi ý theo tuyến", "Route document suggestions")}>
                <div className="doc-suggestions-head">
                  <strong>{t("Chứng từ gợi ý theo tuyến", "Suggested documents by route")}</strong>
                  <span className="cell-sub">
                    {t("Đi: {o} · Đến: {d}", "From: {o} · To: {d}", { o: documentSuggestionsQuery.data.originCountry || "—", d: documentSuggestionsQuery.data.destinationCountry || "—" })}
                  </span>
                </div>
                <ul className="doc-suggestion-list">
                  {documentSuggestionsQuery.data.suggested.map((item) => (
                    <li key={item.code}>
                      <span className={item.code.startsWith("CO_") ? "badge badge-warn" : "badge badge-info"}>{item.name}</span>
                      <span className="cell-sub">{item.reason}</span>
                    </li>
                  ))}
                </ul>
                {documentSuggestionsQuery.data.warnings.length > 0 && (
                  <div className="banner banner-warn" role="status">
                    {documentSuggestionsQuery.data.warnings.join(" ")}
                  </div>
                )}
              </div>
            )}
            <div className="doc-upload">
              <input
                ref={fileInputRef}
                type="file"
                aria-label={t("Chọn tệp tài liệu để tải lên", "Choose document file to upload")}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <select className="input" aria-label={t("Loại chứng từ", "Document category")} value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                <option value="other">{t("Khác", "Other")}</option>
                <option value="invoice">{t("Hoá đơn", "Invoice")}</option>
                <option value="packing_list">{t("Packing list", "Packing list")}</option>
                <option value="bl">B/L</option>
                <option value="booking">Booking</option>
                <option value="co">C/O</option>
                <option value="pod">POD</option>
                <option value="pod_discrepancy">{t("POD sai lệch", "POD discrepancy")}</option>
                <option value="customs">{t("Hải quan", "Customs")}</option>
              </select>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !file} onClick={() => void handleUpload()}>
                {busy ? t("Đang tải lên…", "Uploading…") : t("Tải lên tài liệu", "Upload document")}
              </button>
              <span className="cell-sub">{file ? `${file.name} (${formatBytes(file.size)})` : t("Tối đa 10 MB · PDF, ảnh, Excel, Word…", "Max 10 MB · PDF, images, Excel, Word…")}</span>
            </div>
            {d.documents.length === 0 ? (
              <p className="empty-note">{t("Lô chưa có tài liệu đính kèm.", "This shipment has no attached documents yet.")}</p>
            ) : (
              <ul className="doc-list">
                {d.documents.map((doc) => (
                  <li key={doc.id} className="doc-row">
                    <span className="badge badge-info">{docKindLabel(doc.kind)}</span>
                    <div className="doc-main">
                      <strong>{doc.name}</strong>
                      <span className="cell-sub">
                        {t("{size} · tải lên {at} bởi {by}", "{size} · uploaded {at} by {by}", { size: formatBytes(doc.size), at: doc.uploadedAt, by: doc.uploadedBy || "—" })}
                      </span>
                      {doc.ocrStatus === "done" && doc.ocrFields.length > 0 && (
                        <div className="ocr-box">
                          <div className="ocr-head">
                            <span className="badge badge-info">{ocrProviderLabel(doc.ocrProvider ?? "mock", doc.ocrConfidence)}</span>
                            <span className="cell-sub">{t("Cần người kiểm tra trước khi dùng", "Requires human review before use")}</span>
                            {doc.ocrApproved ? <span className="badge badge-ok">{t("Đã duyệt OCR", "OCR approved")} · {doc.ocrApprovedBy}</span> : <button type="button" className="btn btn-sm" disabled={busy || ocrBusyId === doc.id} onClick={() => void handleApproveOcr(doc)}>{t("Duyệt OCR & điền lô", "Approve OCR & apply")}</button>}
                          </div>
                          <ul className="ocr-fields">
                            {doc.ocrFields.map((f, idx) => (
                              <li key={idx}>
                                <span>{f.label}:</span> <strong>{f.value}</strong>{" "}
                                <span className="cell-sub">({Math.round(f.confidence * 100)}%)</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                    <div className="row-actions">
                      {(doc.category || "other") === "pod" && (
                        doc.podVerified ? (
                          <span className="badge badge-success" title={doc.podSignatureHash || ""}>
                            {t("POD đã xác minh", "POD verified")}{doc.podSignedBy ? ` · ${doc.podSignedBy}` : ""}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={busy}
                            onClick={() => void handleVerifyPod(doc)}
                          >
                            {t("Xác minh POD", "Verify POD")}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy || ocrBusyId === doc.id}
                        onClick={() => void handleRunOcr(doc)}
                      >
                        {ocrBusyId === doc.id ? t("Đang OCR…", "OCR running…") : t("Chạy lại OCR", "Re-run OCR")}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleDownload(doc)}>
                        {t("Tải xuống", "Download")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft-danger btn-sm"
                        disabled={busy}
                        onClick={() => void run(() => deleteDoc.mutateAsync(doc.id), t("Đã xoá tài liệu \"{name}\".", "Document \"{name}\" deleted.", { name: doc.name }))}
                      >
                        {t("Xoá", "Delete")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {tab === "history" && (
          <>
            {d.history.length === 0 ? (
              <p className="empty-note">{t("Chưa có lịch sử thao tác.", "No activity history yet.")}</p>
            ) : (
              <ol className="history-list">
                {d.history.map((h) => (
                  <li key={h.id} className="history-row">
                    <span className="history-time mono">{h.time}</span>
                    <div className="history-main">
                      <strong>{h.action}</strong>
                      <span className="cell-sub">
                        {h.userName} <span className={`badge ${h.userRole === "admin" ? "badge-warning" : "badge-neutral"}`}>{h.userRole}</span>
                        {Object.keys(h.detail ?? {}).length > 0
                          ? ` · ${Object.entries(h.detail).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}`
                          : ""}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </section>,
  );
}
