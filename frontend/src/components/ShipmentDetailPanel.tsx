import { useRef, useState } from "react";
import { apiDownload } from "../api/client";
import {
  useAddPayment,
  useCreateApproval,
  useCreateTask,
  useDecideApproval,
  useDeleteDocument,
  useDeleteTask,
  useRunDocumentOcr,
  useShipmentDetail,
  useUpdateTask,
  useUploadDocument,
} from "../api/hooks";
import type { Approval, ApprovalStatus, Shipment, ShipmentDocument } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { formatMoneyM, formatVnd } from "../lib/format";
import { STAGE_OPTIONS, stageBadgeClass, stageIndex, stageLabel } from "../lib/shipment";
import { HsCodeCard } from "./HsCodeCard";
import { RagAskCard } from "./RagAskCard";
import { Banner, errorText } from "./ui";

type TabId = "overview" | "booking" | "quote" | "customs" | "invoice" | "tasks" | "documents" | "history";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Tổng quan" },
  { id: "booking", label: "Booking" },
  { id: "quote", label: "Báo giá" },
  { id: "customs", label: "Hải quan" },
  { id: "invoice", label: "Hoá đơn & thanh toán" },
  { id: "tasks", label: "Công việc & Duyệt" },
  { id: "documents", label: "Tài liệu" },
  { id: "history", label: "Lịch sử" },
];

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

function todayVi(): string {
  return new Date().toLocaleDateString("vi-VN");
}

function ocrProviderLabel(provider: string, confidence: number | null): string {
  const pct = Math.round((confidence ?? 0) * 100);
  if (provider === "tesseract") return `OCR Tesseract (local) · ${pct}%`;
  if (provider === "pdf-text") return `OCR PDF text (local) · ${pct}%`;
  if (provider === "text") return `OCR văn bản (text) · ${pct}%`;
  return `OCR mô phỏng · ${pct}%`;
}

function approvalStatus(s: ApprovalStatus): { cls: string; label: string } {
  switch (s) {
    case "approved":
      return { cls: "badge-success", label: "Đã duyệt" };
    case "rejected":
      return { cls: "badge-danger", label: "Từ chối" };
    case "withdrawn":
      return { cls: "badge-neutral", label: "Đã thu hồi" };
    default:
      return { cls: "badge-warning", label: "Chờ duyệt" };
  }
}

function docKindLabel(kind: string): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "img":
      return "Ảnh";
    case "xls":
      return "Excel/CSV";
    case "doc":
      return "Word";
    default:
      return "Tệp";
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

export function ShipmentDetailPanel({
  shipmentId,
  onClose,
  onEdit,
}: {
  shipmentId: string;
  onClose: () => void;
  onEdit: (shipment: Shipment) => void;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const detailQuery = useShipmentDetail(shipmentId);
  const addPayment = useAddPayment(shipmentId);
  const createTask = useCreateTask(shipmentId);
  const updateTask = useUpdateTask(shipmentId);
  const deleteTask = useDeleteTask(shipmentId);
  const createApproval = useCreateApproval(shipmentId);
  const decideApproval = useDecideApproval(shipmentId);
  const uploadDoc = useUploadDocument(shipmentId);
  const deleteDoc = useDeleteDocument(shipmentId);
  const runOcr = useRunDocumentOcr(shipmentId);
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const d = detailQuery.data;

  if (detailQuery.isLoading && !d) {
    return (
      <section className="card" id="shipDetailCard" aria-label="Hồ sơ lô hàng">
        <div className="card-body state-card">Đang tải hồ sơ lô {shipmentId}…</div>
      </section>
    );
  }
  if (!d) {
    return (
      <section className="card" id="shipDetailCard" aria-label="Hồ sơ lô hàng">
        <div className="card-body state-card">
          <Banner kind="error">{errorText(detailQuery.error)}</Banner>
          <div className="row-actions">
            <button type="button" className="btn btn-outline" onClick={() => void detailQuery.refetch()}>
              Thử lại
            </button>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>
      </section>
    );
  }

  const outstanding = Math.max(0, d.invoiceAmount - d.paidAmount);

  const handleAddPayment = async () => {
    clearMsg();
    const amount = Number(payAmount);
    const date = payDate.trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Số tiền thanh toán phải lớn hơn 0.");
      return;
    }
    if (!payMethod.trim()) {
      setError("Chọn phương thức thanh toán.");
      return;
    }
    if (date && !DATE_RE.test(date)) {
      setError("Ngày thanh toán phải theo định dạng dd/mm/yyyy.");
      return;
    }
    const ok = await run(
      () => addPayment.mutateAsync({ amount, method: payMethod.trim(), ref: payRef.trim(), date: date || undefined }),
      `Đã ghi nhận thanh toán ${formatVnd(amount)}.`,
    );
    if (ok) {
      setPayAmount("");
      setPayRef("");
    }
  };

  const handleAddTask = async () => {
    const title = taskTitle.trim();
    if (!title) {
      setError("Nhập tiêu đề công việc.");
      return;
    }
    const due = taskDue.trim();
    if (due && !DATE_RE.test(due)) {
      setError("Hạn công việc phải theo định dạng dd/mm/yyyy.");
      return;
    }
    const ok = await run(
      () => createTask.mutateAsync({ title, assignee: taskAssignee.trim(), due }),
      `Đã thêm công việc "${title}".`,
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
      setError("Nhập tiêu đề yêu cầu duyệt.");
      return;
    }
    const ok = await run(
      () => createApproval.mutateAsync({ title, level: Number(apLevel) || 1, note: apNote.trim() }),
      `Đã gửi yêu cầu duyệt "${title}".`,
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
      const res = await decideApproval.mutateAsync({ approvalId: a.id, status });
      if (status === "withdrawn") setMessage(`Đã thu hồi yêu cầu "${a.title}".`);
      else if (res.status === "approved") setMessage(`Đã duyệt yêu cầu "${a.title}" (đủ ${res.level} cấp).`);
      else if (res.status === "rejected") setMessage(`Đã từ chối yêu cầu "${a.title}".`);
      else setMessage(`Đã duyệt cấp ${res.approvedLevel}/${res.level} cho "${a.title}" — chờ cấp tiếp theo.`);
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
      setMessage(`Đã chạy lại OCR cho "${doc.name}".`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setOcrBusyId(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Chọn tệp trước khi tải lên.");
      return;
    }
    const ok = await run(() => uploadDoc.mutateAsync(file), `Đã tải lên tài liệu "${file.name}".`);
    if (ok) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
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

  return (
    <section className="card" id="shipDetailCard" aria-labelledby="shipDetailTitle">
      <header className="card-header">
        <h2 className="card-title" id="shipDetailTitle">
          <span className="mono">{d.id}</span> — {d.customer}{" "}
          <span className={`badge ${stageBadgeClass(d.stage)}`}>{stageLabel(d.stage)}</span>
        </h2>
        <div className="row-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(d)}>
            Sửa lô
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Đóng
          </button>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Hồ sơ lô hàng">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="shipTabPanel"
            className={`tab-btn${tab === t.id ? " is-active" : ""}`}
            onClick={() => switchTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card-body tab-panel" role="tabpanel" id="shipTabPanel" aria-labelledby={`tab-${tab}`}>
        {message && <Banner kind="success">{message}</Banner>}
        {error && <Banner kind="error">{error}</Banner>}

        {tab === "overview" && (
          <>
            <div className="stepper" aria-label="Chặng của lô">
              {STAGE_OPTIONS.map((s, i) => {
                const idx = stageIndex(d.stage);
                return (
                  <span
                    key={s.id}
                    className={`step${idx > i ? " done" : idx === i ? " current" : ""}`}
                    aria-current={idx === i ? "step" : undefined}
                  >
                    {s.label}
                  </span>
                );
              })}
            </div>
            <div className="detail-grid">
              <Info label="Tuyến">{d.route}</Info>
              <Info label="Phương thức / Dịch vụ">{d.mode}{d.service ? ` · ${d.service}` : ""}</Info>
              <Info label="Incoterm">{d.incoterm || "—"}</Info>
              <Info label="ETD / ETA">{d.etd} → {d.eta}</Info>
              <Info label="Phụ trách">{d.owner}</Info>
              <Info label="Mặt hàng / HS Code">{d.cargo || "—"}{d.hsCode ? ` · ${d.hsCode}` : ""}</Info>
              <Info label="Kiện / Trọng lượng / CBM">{d.cartons} kiện · {d.grossKg} kg · {d.cbm} CBM</Info>
              <Info label="Booking / Hãng tàu">{d.bookingNo || "—"}{d.carrier ? ` · ${d.carrier}` : ""}</Info>
              <Info label="Báo giá">{formatMoneyM(d.quoteAmount)} · {d.quoteStatus || "—"}</Info>
              <Info label="Hải quan">{d.customsStatus || "—"}{d.customsDecl ? ` · ${d.customsDecl}` : ""}</Info>
              <Info label="Hoá đơn">{d.invoiceNo || "—"} · {formatVnd(d.invoiceAmount)}</Info>
              <Info label="Đã thu">{formatVnd(d.paidAmount)}</Info>
              <Info label="Ngày tạo / cập nhật">{d.createdAt} · {d.updatedAt}</Info>
            </div>
            {d.note && <p className="detail-note">Ghi chú: {d.note}</p>}
          </>
        )}

        {tab === "booking" && (
          <>
            {!d.bookingNo && <p className="empty-note">Lô chưa có thông tin booking.</p>}
            <div className="detail-grid">
              <Info label="Số booking">{d.bookingNo || "—"}</Info>
              <Info label="Hãng tàu / Đại lý">{d.carrier || "—"}</Info>
              <Info label="Tàu / Chuyến">{d.vessel || "—"}{d.voyage ? ` · ${d.voyage}` : ""}</Info>
              <Info label="ETD / ETA">{d.etd} → {d.eta}</Info>
              <Info label="Phương thức">{d.mode}</Info>
              <Info label="Dịch vụ">{d.service || "—"}</Info>
              <Info label="Incoterm">{d.incoterm || "—"}</Info>
              <Info label="Phụ trách">{d.owner}</Info>
              <Info label="Mặt hàng">{d.cargo || "—"}</Info>
              <Info label="HS Code">{d.hsCode || "—"}</Info>
              <Info label="Số kiện / Trọng lượng">{d.cartons} kiện · {d.grossKg} kg</Info>
              <Info label="Thể tích (CBM)">{d.cbm}</Info>
            </div>
            {d.note && <p className="detail-note">Ghi chú: {d.note}</p>}
          </>
        )}

        {tab === "quote" && (
          <>
            <div className="mini-stats">
              <div><span>Trạng thái báo giá</span><strong>{d.quoteStatus || "—"}</strong></div>
              <div><span>Tổng giá trị</span><strong>{formatMoneyM(d.quoteAmount)}</strong></div>
              <div><span>Số dòng phí</span><strong>{d.quoteItems.length}</strong></div>
            </div>
            {d.quoteItems.length === 0 ? (
              <p className="empty-note">Lô chưa có báo giá / bảng phí.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hạng mục phí</th>
                      <th>SL</th>
                      <th>Đơn vị</th>
                      <th>Đơn giá</th>
                      <th>Thành tiền</th>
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
          </>
        )}

        {tab === "customs" && (
          <>
            <div className="detail-grid">
              <Info label="Trạng thái hải quan"><span className={`badge ${d.customsStatus === "cleared" ? "badge-success" : d.customsStatus === "pending" ? "badge-warning" : "badge-info"}`}>{d.customsStatus || "—"}</span></Info>
              <Info label="Số tờ khai">{d.customsDecl || "—"}</Info>
              <Info label="Phụ trách">{d.owner}</Info>
              <Info label="Cập nhật gần nhất">{d.updatedAt}</Info>
            </div>
            {!d.customsDecl && <p className="empty-note">Chưa có tờ khai hải quan cho lô này.</p>}
            <HsCodeCard initialCode={d.hsCode} />
            <RagAskCard />
          </>
        )}

        {tab === "invoice" && (
          <>
            <div className="mini-stats">
              <div><span>Số hoá đơn</span><strong>{d.invoiceNo || "Chưa xuất"}</strong></div>
              <div><span>Giá trị hoá đơn</span><strong>{formatVnd(d.invoiceAmount)}</strong></div>
              <div><span>Đã thu</span><strong>{formatVnd(d.paidAmount)}</strong></div>
              <div><span>Còn lại</span><strong className={outstanding > 0 ? "text-danger" : ""}>{formatVnd(outstanding)}</strong></div>
            </div>
            {d.invoiceAmount === 0 && <p className="empty-note">Lô chưa xuất hoá đơn — thanh toán vẫn được ghi nhận vào “Đã thu”.</p>}

            <h3 className="sub-title">Lịch sử thanh toán</h3>
            {d.payments.length === 0 ? (
              <p className="empty-note">Chưa có thanh toán nào được ghi nhận.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Ngày</th>
                      <th>Số tiền</th>
                      <th>Phương thức</th>
                      <th>Tham chiếu</th>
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

            <h3 className="sub-title">Ghi nhận thanh toán</h3>
            <div className="inline-form" role="group" aria-label="Ghi nhận thanh toán">
              <label className="field">
                <span>Ngày (dd/mm/yyyy)</span>
                <input className="input" type="text" value={payDate} onChange={(e) => setPayDate(e.target.value)} aria-label="Ngày thanh toán" />
              </label>
              <label className="field">
                <span>Số tiền (VNĐ)</span>
                <input className="input" type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="50000000" aria-label="Số tiền thanh toán" />
              </label>
              <label className="field">
                <span>Phương thức</span>
                <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} aria-label="Phương thức thanh toán">
                  <option>Chuyển khoản</option>
                  <option>Tiền mặt</option>
                  <option>Bù trừ</option>
                </select>
              </label>
              <label className="field">
                <span>Tham chiếu</span>
                <input className="input" type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="FT-2612-001" aria-label="Tham chiếu thanh toán" />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleAddPayment()}>
                {busy ? "Đang lưu…" : "Ghi nhận thanh toán"}
              </button>
            </div>
          </>
        )}

        {tab === "tasks" && (
          <>
            <h3 className="sub-title">Công việc ({d.tasks.length})</h3>
            {d.tasks.length === 0 ? (
              <p className="empty-note">Chưa có công việc nào.</p>
            ) : (
              <ul className="task-list">
                {d.tasks.map((t) => (
                  <li key={t.id} className={`task-row${t.done ? " is-done" : ""}`}>
                    <input
                      type="checkbox"
                      checked={t.done}
                      disabled={busy}
                      aria-label={`Đánh dấu ${t.done ? "chưa xong" : "xong"} cho ${t.title}`}
                      onChange={() => void run(() => updateTask.mutateAsync({ taskId: t.id, patch: { done: !t.done } }), t.done ? "Đã mở lại công việc." : "Đã hoàn thành công việc.")}
                    />
                    <div className="task-main">
                      <strong>{t.title}</strong>
                      <span className="cell-sub">
                        {t.assignee || "Chưa giao"} · {t.due ? `hạn ${t.due}` : "không hạn"} · tạo bởi {t.createdBy || "—"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-soft-danger btn-sm"
                      disabled={busy}
                      onClick={() => void run(() => deleteTask.mutateAsync(t.id), `Đã xoá công việc "${t.title}".`)}
                    >
                      Xoá
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="inline-form" role="group" aria-label="Thêm công việc">
              <label className="field">
                <span>Tiêu đề công việc</span>
                <input className="input" type="text" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Xác nhận booking với hãng tàu" aria-label="Tiêu đề công việc" />
              </label>
              <label className="field">
                <span>Người làm</span>
                <input className="input" type="text" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} placeholder="Nguyễn Thu Hà" aria-label="Người làm công việc" />
              </label>
              <label className="field">
                <span>Hạn (dd/mm/yyyy)</span>
                <input className="input" type="text" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} placeholder="22/12/2026" aria-label="Hạn công việc" />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleAddTask()}>
                Thêm công việc
              </button>
            </div>

            <h3 className="sub-title">Yêu cầu duyệt ({d.approvals.length})</h3>
            {d.approvals.length === 0 ? (
              <p className="empty-note">Chưa có yêu cầu duyệt nào.</p>
            ) : (
              <ul className="approval-list">
                {d.approvals.map((a) => {
                  const st = approvalStatus(a.status);
                  return (
                    <li key={a.id} className="approval-row">
                      <div className="approval-head">
                        <strong>{a.title}</strong>
                        <span className="badge badge-neutral">Cần {a.level} cấp</span>
                        <span className="badge badge-info">Đã duyệt {a.approvedLevel}/{a.level}</span>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="cell-sub">
                        Yêu cầu bởi {a.requestedBy || "—"} · {a.createdAt || "—"}
                        {a.decidedBy ? ` · xử lý bởi ${a.decidedBy} lúc ${a.decidedAt}` : ""}
                      </div>
                      {a.note && <p className="approval-note">{a.note}</p>}
                      {a.decisionNote && <p className="approval-note">Ý kiến xử lý: {a.decisionNote}</p>}
                      {a.decisions && a.decisions.length > 0 && (
                        <ul className="decision-list">
                          {a.decisions.map((dec, idx) => (
                            <li key={idx} className="cell-sub">
                              Cấp {dec.level}:{" "}
                              {dec.status === "approved" ? "Đã duyệt" : dec.status === "rejected" ? "Từ chối" : "Thu hồi"} bởi {dec.by} lúc{" "}
                              {dec.at}
                              {dec.note ? ` — ${dec.note}` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                      {a.status === "pending" && (
                        <div className="row-actions approval-actions">
                          {isAdmin && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleDecide(a, "approved")}>
                                {a.level > 1 ? `Duyệt cấp ${(a.approvedLevel ?? 0) + 1}/${a.level}` : "Duyệt"}
                              </button>
                              <button type="button" className="btn btn-soft-danger btn-sm" disabled={busy} onClick={() => void handleDecide(a, "rejected")}>
                                Từ chối
                              </button>
                            </>
                          )}
                          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void handleDecide(a, "withdrawn")}>
                            Thu hồi
                          </button>
                          {!isAdmin && <span className="cell-sub">Chỉ Quản trị được duyệt/từ chối.</span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="inline-form" role="group" aria-label="Tạo yêu cầu duyệt">
              <label className="field">
                <span>Tiêu đề yêu cầu</span>
                <input className="input" type="text" value={apTitle} onChange={(e) => setApTitle(e.target.value)} placeholder="Duyệt báo giá gửi khách" aria-label="Tiêu đề yêu cầu duyệt" />
              </label>
              <label className="field">
                <span>Cấp duyệt</span>
                <select className="input" value={apLevel} onChange={(e) => setApLevel(e.target.value)} aria-label="Cấp duyệt">
                  <option value="1">Cấp 1</option>
                  <option value="2">Cấp 2</option>
                  <option value="3">Cấp 3</option>
                </select>
              </label>
              <label className="field">
                <span>Ghi chú</span>
                <input className="input" type="text" value={apNote} onChange={(e) => setApNote(e.target.value)} placeholder="Lý do / căn cứ duyệt" aria-label="Ghi chú yêu cầu duyệt" />
              </label>
              <button type="button" className="btn btn-primary inline-form-btn" disabled={busy} onClick={() => void handleCreateApproval()}>
                Gửi yêu cầu duyệt
              </button>
            </div>
          </>
        )}

        {tab === "documents" && (
          <>
            <div className="doc-upload">
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Chọn tệp tài liệu để tải lên"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !file} onClick={() => void handleUpload()}>
                {busy ? "Đang tải lên…" : "Tải lên tài liệu"}
              </button>
              <span className="cell-sub">{file ? `${file.name} (${formatBytes(file.size)})` : "Tối đa 10 MB · PDF, ảnh, Excel, Word…"}</span>
            </div>
            {d.documents.length === 0 ? (
              <p className="empty-note">Lô chưa có tài liệu đính kèm.</p>
            ) : (
              <ul className="doc-list">
                {d.documents.map((doc) => (
                  <li key={doc.id} className="doc-row">
                    <span className="badge badge-info">{docKindLabel(doc.kind)}</span>
                    <div className="doc-main">
                      <strong>{doc.name}</strong>
                      <span className="cell-sub">
                        {formatBytes(doc.size)} · tải lên {doc.uploadedAt} bởi {doc.uploadedBy || "—"}
                      </span>
                      {doc.ocrStatus === "done" && doc.ocrFields.length > 0 && (
                        <div className="ocr-box">
                          <div className="ocr-head">
                            <span className="badge badge-info">{ocrProviderLabel(doc.ocrProvider ?? "mock", doc.ocrConfidence)}</span>
                            <span className="cell-sub">Cần người kiểm tra trước khi dùng</span>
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
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy || ocrBusyId === doc.id}
                        onClick={() => void handleRunOcr(doc)}
                      >
                        {ocrBusyId === doc.id ? "Đang OCR…" : "Chạy lại OCR"}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleDownload(doc)}>
                        Tải xuống
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft-danger btn-sm"
                        disabled={busy}
                        onClick={() => void run(() => deleteDoc.mutateAsync(doc.id), `Đã xoá tài liệu "${doc.name}".`)}
                      >
                        Xoá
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
              <p className="empty-note">Chưa có lịch sử thao tác.</p>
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
    </section>
  );
}
