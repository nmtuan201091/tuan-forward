import { useState } from "react";
import { useClaims, useUpdateClaim, useVisionFeeds } from "../api/hooks";
import type { Claim } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { claimBadgeClass, claimStatusLabel, riskBadgeClass } from "../lib/shipment";

export function VisionPage() {
  const { t } = useI18n();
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
      setBanner(t("Đã đóng claim {id}.", "Claim {id} closed.", { id: c.id }));
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (feedsQuery.isLoading || claimsQuery.isLoading) {
    return <LoadingCard text={t("Đang tải dữ liệu POD / Claims…", "Loading POD / Claims data…")} />;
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
        subtitle={t("Kết quả kiểm tra POD / container-seal (mô phỏng OCR) và danh sách khiếu nại phát sinh theo lô.", "POD / container-seal check results (OCR simulation) and claims raised by shipment.")}
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="feed-grid">
        {feeds.map((f) => {
          const badge =
            f.status === "alert"
              ? { cls: "badge-danger", label: t("Có cảnh báo", "Alert") }
              : { cls: "badge-success", label: t("Đạt kiểm tra", "Passed check") };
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
            {t("Phiếu sự cố & Khiếu nại (Claims / POD Discrepancy)", "Incidents & Claims (Claims / POD Discrepancy)")}{" "}
            <span className="badge badge-neutral">{claims.length}</span>
          </h2>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>{t("Mã claim", "Claim ID")}</th>
                <th>{t("Lô / Chuyến xe", "Shipment / Trip")}</th>
                <th>{t("Đối tác chịu trách nhiệm", "Responsible partner")}</th>
                <th>{t("Phân loại", "Category")}</th>
                <th>{t("Mô tả sự cố", "Incident description")}</th>
                <th>{t("Giá trị ảnh hưởng", "Impact value")}</th>
                <th>{t("Trạng thái", "Status")}</th>
                <th>{t("Thao tác", "Action")}</th>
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
                      {claimStatusLabel(c.status)}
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
                        {t("Đóng claim", "Close claim")}
                      </button>
                    ) : (
                      <span className="cell-sub">{t("Đã kết thúc", "Closed")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="page-footnote">
        <code>GET /vision-feeds</code>, <code>GET /claims</code>, <code>PATCH /claims/:id</code> ({t("đóng claim", "close claim")}).
      </p>
    </div>
  );
}
