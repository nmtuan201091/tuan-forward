import { useOutletContext } from "react-router-dom";
import { useCutoffs, useOperations, useQueue, useRisks } from "../api/hooks";
import { ContainerTrackingCard } from "../components/ContainerTrackingCard";
import { CutoffTimeline } from "../components/CutoffTimeline";
import type { AppOutletContext } from "../layout/AppLayout";
import { formatMoneyM } from "../lib/format";

function queueBadgeClass(status: string): string {
  switch (status) {
    case "critical":
      return "badge-danger";
    case "warning":
      return "badge-warning";
    case "on_track":
      return "badge-success";
    case "done":
      return "badge-neutral";
    default:
      return "badge-neutral";
  }
}

function riskBadgeClass(severity: string): string {
  if (severity === "high") return "badge-danger";
  if (severity === "medium") return "badge-warning";
  return "badge-neutral";
}

function num(value: number, digits = 1): string {
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function DashboardPage() {
  const { opsId } = useOutletContext<AppOutletContext>();
  const opsQuery = useOperations();
  const op = opsQuery.data?.find((o) => o.id === opsId) ?? null;
  const cutoffs = useCutoffs(opsId);
  const queue = useQueue(opsId);
  const risks = useRisks(opsId);
  const error = opsQuery.error ?? cutoffs.error ?? queue.error ?? risks.error;

  const retry = () => {
    void opsQuery.refetch();
    void cutoffs.refetch();
    void queue.refetch();
    void risks.refetch();
  };

  if (error) {
    return (
      <div className="page">
        <div className="card state-card">
          <h1 className="page-title">Không tải được dữ liệu</h1>
          <p className="page-subtitle">
            {error instanceof Error ? error.message : "Lỗi không xác định khi gọi API."}
          </p>
          <button type="button" className="btn btn-outline" onClick={retry}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const loading = opsQuery.isLoading || cutoffs.isLoading || queue.isLoading || risks.isLoading;
  if (loading || !op) {
    return (
      <div className="page">
        <div className="card state-card">Đang tải dữ liệu mảng vận hành…</div>
      </div>
    );
  }

  const gap = op.otifRate - op.otifTarget;
  const gapText = `${gap >= 0 ? "+" : ""}${gap.toFixed(1).replace(".", ",")}%`;
  const queueRows = queue.data ?? [];
  const riskRows = risks.data ?? [];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">{op.name}</h1>
          <p className="page-subtitle">
            <strong>{op.code}</strong> · {op.manager} · Tuyến chính: {op.hub}
          </p>
        </div>
        <span className="badge badge-warning">{op.statusLabel}</span>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Lô hàng đang vận hành</span>
          <div className="kpi-value tabular">
            {op.activeShipments} <span className="kpi-unit">lô hàng</span>
          </div>
          <div className="kpi-meta">Kế hoạch tháng: {op.plannedShipments} lô</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Tỷ lệ giao đúng hẹn (OTIF)</span>
          <div className="kpi-value tabular">
            {num(op.otifRate)}% <span className="kpi-unit">/ {op.otifTarget}%</span>
          </div>
          <div className="kpi-meta">
            <span className={`kpi-trend ${gap >= 0 ? "is-up" : "is-down"}`}>{gapText}</span> vs KPI mục tiêu
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Chi phí cước &amp; rủi ro DEM/DET</span>
          <div className="kpi-value tabular">{formatMoneyM(op.freightCostM)}</div>
          <div className="kpi-meta">Rủi ro DEM/DET: {formatMoneyM(op.demDetRiskM)}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Tiết kiệm nhờ tự động hóa</span>
          <div className="kpi-value tabular">{formatMoneyM(op.aiSavedMoneyM)}</div>
          <div className="kpi-meta">
            +{op.aiSavedHours} giờ rà soát chứng từ &amp; chặn lỗi debit note
          </div>
        </div>
      </div>

      <ContainerTrackingCard />

      <CutoffTimeline entries={cutoffs.data ?? []} />

      <div className="dash-grid">
        <section className="card" aria-labelledby="queueTitle">
          <header className="card-header">
            <h2 className="card-title" id="queueTitle">
              Lô hàng cần xử lý hôm nay <span className="badge badge-neutral">{queueRows.length}</span>
            </h2>
          </header>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã lô</th>
                  <th>Khách hàng</th>
                  <th>Tuyến / Loại hàng</th>
                  <th>ETD / ETA</th>
                  <th>Trạng thái</th>
                  <th>Việc cần làm</th>
                  <th>Phụ trách</th>
                </tr>
              </thead>
              <tbody>
                {queueRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      Chưa có lô trong hàng chờ.
                    </td>
                  </tr>
                )}
                {queueRows.map((s) => (
                  <tr key={s.id}>
                    <td className="mono fw-600">{s.id}</td>
                    <td>{s.customer}</td>
                    <td>
                      {s.route}
                      <div className="cell-sub">{s.mode}</div>
                    </td>
                    <td className="tabular">
                      {s.etd} → {s.eta}
                    </td>
                    <td>
                      <span className={`badge ${queueBadgeClass(s.status)}`}>{s.statusLabel}</span>
                    </td>
                    <td>{s.nextAction}</td>
                    <td className="cell-sub">{s.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card" aria-labelledby="riskTitle">
          <header className="card-header">
            <h2 className="card-title" id="riskTitle">
              Việc cần xử lý <span className="badge badge-neutral">{riskRows.length}</span>
            </h2>
          </header>
          <div className="risk-list">
            {riskRows.length === 0 && <p className="empty-cell">Không có cảnh báo cho mảng này.</p>}
            {riskRows.map((r) => (
              <article key={r.id} className={`risk-item${r.severity === "high" ? " high" : ""}`}>
                <div className="risk-head">
                  <span className={`badge ${riskBadgeClass(r.severity)}`}>{r.category}</span>
                  <span className="risk-time">{r.timestamp}</span>
                </div>
                <h3 className="risk-title">{r.title}</h3>
                <p className="risk-desc">{r.detail}</p>
                <p className="risk-impact">{r.impact}</p>
                <span className="risk-action">{r.actionLabel}</span>
              </article>
            ))}
          </div>
        </section>
      </div>

      <p className="page-footnote">
        Dữ liệu mẫu từ mock API (VITE_USE_MOCK=true). Khi nối backend thật, đặt VITE_USE_MOCK=false
        và VITE_API_BASE_URL; các màn còn lại đang chờ chuyển sang React.
      </p>
    </div>
  );
}
