import { useState } from "react";
import { useCarriers } from "../api/hooks";
import type { Carrier } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { formatMoneyM } from "../lib/format";
import { useI18n } from "../lib/i18n";

function carrierStatusBadge(status: string): string {
  if (status === "warning") return "badge-warning";
  if (status === "critical" || status === "danger") return "badge-danger";
  return "badge-success";
}

function scoreClass(score: number): string {
  if (score >= 85) return "bar-ok";
  if (score >= 70) return "bar-warn";
  return "bar-bad";
}

function ScoreBar({ label, score }: { label: string; score: number }) {
  return (
    <div className="score-row">
      <span className="score-label">{label}</span>
      <div className="score-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
        <span className={`score-fill ${scoreClass(score)}`} style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
      </div>
      <span className="score-val tabular">{score}</span>
    </div>
  );
}

export function CarriersPage() {
  const { t } = useI18n();
  const carriersQuery = useCarriers();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (carriersQuery.isLoading) return <LoadingCard text={t("Đang tải đánh giá nhà vận chuyển…", "Loading carrier scorecards…")} />;
  if (carriersQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(carriersQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void carriersQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const carriers = carriersQuery.data ?? [];
  const selected: Carrier | null = carriers.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="page">
      <PageHeader
        title={t("Đánh giá Nhà vận chuyển", "Carrier Scorecards")}
        subtitle={t("Điểm chất lượng dịch vụ theo OTIF, khiếu nại, giá và chứng từ; chẩn đoán rủi ro theo hãng tàu/đại lý.", "Service quality scores across OTIF, claims, price, and documents; risk diagnosis by carrier/agent.")}
      />

      <section className="card" aria-labelledby="carriersTitle">
        <header className="card-header">
          <h2 className="card-title" id="carriersTitle">
            {t("Nhà vận chuyển", "Carriers")} <span className="badge badge-neutral">{carriers.length}</span>
          </h2>
          <span className="cell-sub">{t("Bấm “Xem chẩn đoán” để xem điểm chi tiết và nhận định AI", "Click “View diagnosis” to see detailed scores and AI insights")}</span>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>{t("Hãng / Đại lý", "Carrier / Agent")}</th>
                <th>{t("Tuyến phụ trách", "Assigned routes")}</th>
                <th>{t("Lô tháng", "Shipments this month")}</th>
                <th>{t("Chi tiêu tháng", "Monthly spend")}</th>
                <th>{t("Điểm AI", "AI score")}</th>
                <th>OTIF</th>
                <th>{t("Khiếu nại mở", "Open claims")}</th>
                <th>{t("Trạng thái", "Status")}</th>
                <th>{t("Thao tác", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {carriers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="fw-600">{c.name}</div>
                    <div className="cell-sub">
                      {c.code} · {c.category}
                    </div>
                  </td>
                  <td className="cell-sub">{c.routes}</td>
                  <td className="tabular">{c.shipmentsMonth}</td>
                  <td className="tabular">{formatMoneyM(c.monthlySpendM)}</td>
                  <td>
                    <span className={`badge ${scoreClass(c.aiScore) === "bar-ok" ? "badge-success" : scoreClass(c.aiScore) === "bar-warn" ? "badge-warning" : "badge-danger"}`}>
                      {c.aiScore}/100
                    </span>
                  </td>
                  <td className="tabular">
                    {c.otifScore}% <span className="cell-sub">({c.onTimeTrips}/{c.totalTrips} {t("chuyến", "trips")})</span>
                  </td>
                  <td className="tabular">{c.openClaims}</td>
                  <td>
                    <span className={`badge ${carrierStatusBadge(c.status)}`}>{c.statusText}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      aria-pressed={selectedId === c.id}
                      onClick={() => setSelectedId(selectedId === c.id ? null : c.id)}
                    >
                      {selectedId === c.id ? t("Ẩn chẩn đoán", "Hide diagnosis") : t("Xem chẩn đoán", "View diagnosis")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <section className="card" aria-labelledby="carrierDetailTitle">
          <header className="card-header">
            <h2 className="card-title" id="carrierDetailTitle">
              {selected.name} — {t("chẩn đoán chất lượng", "quality diagnosis")}
            </h2>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedId(null)}>
              {t("Đóng", "Close")}
            </button>
          </header>
          <div className="card-body carrier-detail">
            <div className="score-list">
              <ScoreBar label="OTIF" score={selected.otifScore} />
              <ScoreBar label={t("Không khiếu nại", "Claim-free")} score={selected.claimFreeScore} />
              <ScoreBar label={t("Giá cước", "Freight pricing")} score={selected.priceScore} />
              <ScoreBar label={t("Chứng từ", "Documents")} score={selected.docsScore} />
            </div>
            <div className="carrier-info">
              <div><span>{t("Liên hệ", "Contact")}</span><strong>{selected.contactName || "—"}</strong></div>
              <div><span>{t("Điện thoại", "Phone")}</span><strong>{selected.phone || "—"}</strong></div>
              <div><span>Email</span><strong>{selected.email || "—"}</strong></div>
              <div><span>{t("Chuyến đúng hẹn", "On-time trips")}</span><strong>{selected.onTimeTrips}/{selected.totalTrips}</strong></div>
            </div>
            {selected.aiDiagnosis && <p className="carrier-diagnosis">{selected.aiDiagnosis}</p>}
          </div>
        </section>
      )}

      <p className="page-footnote">
        <code>GET /carriers</code> — {t("điểm và chẩn đoán là dữ liệu mẫu, không phải kết quả AI thật.", "scores and diagnoses are sample data, not real AI results.")}
      </p>
    </div>
  );
}
