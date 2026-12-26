import { useState } from "react";
import { useCarriers } from "../api/hooks";
import type { Carrier } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { formatMoneyM } from "../lib/format";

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
  const carriersQuery = useCarriers();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (carriersQuery.isLoading) return <LoadingCard text="Đang tải đánh giá nhà vận chuyển…" />;
  if (carriersQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(carriersQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void carriersQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const carriers = carriersQuery.data ?? [];
  const selected: Carrier | null = carriers.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="page">
      <PageHeader
        title="Đánh giá Nhà vận chuyển"
        subtitle="Điểm chất lượng dịch vụ theo OTIF, khiếu nại, giá và chứng từ; chẩn đoán rủi ro theo hãng tàu/đại lý."
      />

      <section className="card" aria-labelledby="carriersTitle">
        <header className="card-header">
          <h2 className="card-title" id="carriersTitle">
            Nhà vận chuyển <span className="badge badge-neutral">{carriers.length}</span>
          </h2>
          <span className="cell-sub">Bấm “Xem chẩn đoán” để xem điểm chi tiết và nhận định AI</span>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Hãng / Đại lý</th>
                <th>Tuyến phụ trách</th>
                <th>Lô tháng</th>
                <th>Chi tiêu tháng</th>
                <th>Điểm AI</th>
                <th>OTIF</th>
                <th>Khiếu nại mở</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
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
                    {c.otifScore}% <span className="cell-sub">({c.onTimeTrips}/{c.totalTrips} chuyến)</span>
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
                      {selectedId === c.id ? "Ẩn chẩn đoán" : "Xem chẩn đoán"}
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
              {selected.name} — chẩn đoán chất lượng
            </h2>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedId(null)}>
              Đóng
            </button>
          </header>
          <div className="card-body carrier-detail">
            <div className="score-list">
              <ScoreBar label="OTIF" score={selected.otifScore} />
              <ScoreBar label="Không khiếu nại" score={selected.claimFreeScore} />
              <ScoreBar label="Giá cước" score={selected.priceScore} />
              <ScoreBar label="Chứng từ" score={selected.docsScore} />
            </div>
            <div className="carrier-info">
              <div><span>Liên hệ</span><strong>{selected.contactName || "—"}</strong></div>
              <div><span>Điện thoại</span><strong>{selected.phone || "—"}</strong></div>
              <div><span>Email</span><strong>{selected.email || "—"}</strong></div>
              <div><span>Chuyến đúng hẹn</span><strong>{selected.onTimeTrips}/{selected.totalTrips}</strong></div>
            </div>
            {selected.aiDiagnosis && <p className="carrier-diagnosis">{selected.aiDiagnosis}</p>}
          </div>
        </section>
      )}

      <p className="page-footnote">
        <code>GET /carriers</code> — điểm và chẩn đoán là dữ liệu mẫu, không phải kết quả AI thật.
      </p>
    </div>
  );
}
