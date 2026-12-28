import { useOutletContext } from "react-router-dom";
import { useCutoffs, useOperations, useQueue, useRisks } from "../api/hooks";
import { ContainerTrackingCard } from "../components/ContainerTrackingCard";
import { CutoffTimeline } from "../components/CutoffTimeline";
import type { AppOutletContext } from "../layout/AppLayout";
import { formatMoneyM } from "../lib/format";
import { useI18n } from "../lib/i18n";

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

function num(value: number, digits = 1, locale = "vi-VN"): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function DashboardPage() {
  const { lang, t } = useI18n();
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
          <h1 className="page-title">{t("Không tải được dữ liệu", "Unable to load data")}</h1>
          <p className="page-subtitle">
            {error instanceof Error ? error.message : t("Lỗi không xác định khi gọi API.", "Unknown error while calling the API.")}
          </p>
          <button type="button" className="btn btn-outline" onClick={retry}>
            {t("Thử lại", "Retry")}
          </button>
        </div>
      </div>
    );
  }

  const loading = opsQuery.isLoading || cutoffs.isLoading || queue.isLoading || risks.isLoading;
  if (loading || !op) {
    return (
      <div className="page">
        <div className="card state-card">{t("Đang tải dữ liệu mảng vận hành…", "Loading operating area data…")}</div>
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
            <strong>{op.code}</strong> · {op.manager} · {t("Tuyến chính:", "Main route:")} {op.hub}
          </p>
        </div>
        <span className="badge badge-warning">{op.statusLabel}</span>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">{t("Lô hàng đang vận hành", "Active shipments")}</span>
          <div className="kpi-value tabular">
            {op.activeShipments} <span className="kpi-unit">{t("lô hàng", "shipments")}</span>
          </div>
          <div className="kpi-meta">{t("Kế hoạch tháng:", "Monthly plan:")} {op.plannedShipments} {t("lô", "shipments")}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t("Tỷ lệ giao đúng hẹn (OTIF)", "On-time delivery (OTIF)")}</span>
          <div className="kpi-value tabular">
            {num(op.otifRate, 1, lang === "en" ? "en-US" : "vi-VN")}% <span className="kpi-unit">/ {op.otifTarget}%</span>
          </div>
          <div className="kpi-meta">
            <span className={`kpi-trend ${gap >= 0 ? "is-up" : "is-down"}`}>{gapText}</span> {t("vs KPI mục tiêu", "vs target")}
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t("Chi phí cước & rủi ro DEM/DET", "Freight cost & DEM/DET risk")}</span>
          <div className="kpi-value tabular">{formatMoneyM(op.freightCostM)}</div>
          <div className="kpi-meta">{t("Rủi ro DEM/DET:", "DEM/DET risk:")} {formatMoneyM(op.demDetRiskM)}</div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t("Tiết kiệm nhờ tự động hóa", "Automation savings")}</span>
          <div className="kpi-value tabular">{formatMoneyM(op.aiSavedMoneyM)}</div>
          <div className="kpi-meta">
            {t("+{hours} giờ rà soát chứng từ & chặn lỗi debit note", "+{hours} hours reviewing documents & catching debit note errors", { hours: op.aiSavedHours })}
          </div>
        </div>
      </div>

      <ContainerTrackingCard />

      <CutoffTimeline entries={cutoffs.data ?? []} />

      <div className="dash-grid">
        <section className="card" aria-labelledby="queueTitle">
          <header className="card-header">
            <h2 className="card-title" id="queueTitle">
              {t("Lô hàng cần xử lý hôm nay", "Shipments needing attention today")} <span className="badge badge-neutral">{queueRows.length}</span>
            </h2>
          </header>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Mã lô", "Shipment ID")}</th>
                  <th>{t("Khách hàng", "Customer")}</th>
                  <th>{t("Tuyến / Loại hàng", "Route / Cargo")}</th>
                  <th>ETD / ETA</th>
                  <th>{t("Trạng thái", "Status")}</th>
                  <th>{t("Việc cần làm", "Next action")}</th>
                  <th>{t("Phụ trách", "Owner")}</th>
                </tr>
              </thead>
              <tbody>
                {queueRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      {t("Chưa có lô trong hàng chờ.", "No shipments in the queue.")}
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
              {t("Việc cần xử lý", "Action items")} <span className="badge badge-neutral">{riskRows.length}</span>
            </h2>
          </header>
          <div className="risk-list">
            {riskRows.length === 0 && <p className="empty-cell">{t("Không có cảnh báo cho mảng này.", "No alerts for this operating area.")}</p>}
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
        {t(
          "Dữ liệu mẫu từ mock API (VITE_USE_MOCK=true). Khi nối backend thật, đặt VITE_USE_MOCK=false và VITE_API_BASE_URL; các màn còn lại đang chờ chuyển sang React.",
          "Sample data comes from the mock API (VITE_USE_MOCK=true). To connect the real backend, set VITE_USE_MOCK=false and VITE_API_BASE_URL; the remaining screens are awaiting migration to React.",
        )}
      </p>
    </div>
  );
}
