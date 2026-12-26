import { useState } from "react";
import { useClaims, useUpdateClaim, useVisionFeeds } from "../api/hooks";
import type { Claim } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { CLAIM_STATUS_LABELS, claimBadgeClass, riskBadgeClass } from "../lib/shipment";

function feedStatusBadge(status: string): { cls: string; label: string } {
  if (status === "alert") return { cls: "badge-danger", label: "Có cảnh báo" };
  return { cls: "badge-success", label: "Đạt kiểm tra" };
}

export function VisionPage() {
  const feedsQuery = useVisionFeeds();
  const claimsQuery = useClaims();
  const updateClaim = useUpdateClaim();
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const closeClaim = async (c: Claim) => {
    setError(null);
    setBanner(null);
    try {
      await updateClaim.mutateAsync({ id: c.id, status: "closed" });
      setBanner(`Đã đóng claim ${c.id}.`);
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (feedsQuery.isLoading || claimsQuery.isLoading) {
    return <LoadingCard text="Đang tải dữ liệu POD / Claims…" />;
  }
  if (feedsQuery.error || claimsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(feedsQuery.error ?? claimsQuery.error)}</Banner>
      </div>
    );
  }
  const feeds = feedsQuery.data ?? [];
  const claims = claimsQuery.data ?? [];

  return (
    <div className="page">
      <PageHeader
        title="POD, Container & Claims"
        subtitle="Kết quả kiểm tra POD / container-seal (mô phỏng OCR) và danh sách khiếu nại phát sinh theo lô."
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="feed-grid">
        {feeds.map((f) => {
          const badge = feedStatusBadge(f.status);
          return (
            <section key={f.id} className="card vision-card" aria-label={f.name}>
              <header className="card-header">
                <h2 className="card-title">{f.name}</h2>
                <span className={`badge ${badge.cls}`}>{badge.label}</span>
              </header>
              <div className="card-body">
                <div className="vision-frame" aria-hidden="true">
                  {f.zones.map((z, i) => (
                    <span
                      key={i}
                      className={`vision-zone${z.ok ? "" : " bad"}`}
                      style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }}
                    >
                      {z.label}
                    </span>
                  ))}
                </div>
                <div className="vision-metrics">
                  <span>{f.metricLeft}</span>
                  <span>{f.metricRight}</span>
                </div>
                {f.lastAlert && <p className="cell-sub">{f.lastAlert}</p>}
              </div>
            </section>
          );
        })}
      </div>

      <section className="card" aria-labelledby="claimsTitle">
        <header className="card-header">
          <h2 className="card-title" id="claimsTitle">
            Phiếu sự cố &amp; Khiếu nại (Claims / POD Discrepancy){" "}
            <span className="badge badge-neutral">{claims.length}</span>
          </h2>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Mã claim</th>
                <th>Lô / Chuyến xe</th>
                <th>Đối tác chịu trách nhiệm</th>
                <th>Phân loại</th>
                <th>Mô tả sự cố</th>
                <th>Giá trị ảnh hưởng</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="mono fw-600">{c.id}</div>
                    <div className="cell-sub">{c.date}</div>
                  </td>
                  <td>{c.shipment}</td>
                  <td>{c.vendor}</td>
                  <td>
                    <span className={`badge ${riskBadgeClass(c.severity)}`}>{c.type}</span>
                  </td>
                  <td className="cell-wrap">{c.desc}</td>
                  <td className="fw-600">{c.valueM}</td>
                  <td>
                    <span className={`badge ${claimBadgeClass(c.status)}`}>
                      {CLAIM_STATUS_LABELS[c.status] ?? c.status}
                    </span>
                  </td>
                  <td>
                    {c.status !== "closed" ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={updateClaim.isPending}
                        onClick={() => void closeClaim(c)}
                      >
                        Đóng claim
                      </button>
                    ) : (
                      <span className="cell-sub">Đã kết thúc</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="page-footnote">
        <code>GET /vision-feeds</code>, <code>GET /claims</code>, <code>PATCH /claims/:id</code> (đóng claim).
      </p>
    </div>
  );
}
