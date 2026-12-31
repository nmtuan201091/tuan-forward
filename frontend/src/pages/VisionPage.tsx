import { useState } from "react";
import { useClaims, useCreateClaim, useUpdateClaim, useVisionFeeds } from "../api/hooks";
import type { Claim } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { claimBadgeClass, claimStatusLabel, riskBadgeClass } from "../lib/shipment";

export function VisionPage() {
  const { t } = useI18n();
  const feedsQuery = useVisionFeeds();
  const claimsQuery = useClaims();
  const updateClaim = useUpdateClaim();
  const createClaim = useCreateClaim();
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claimReasons, setClaimReasons] = useState<Record<string, string>>({});
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [newClaim, setNewClaim] = useState({ shipmentId: "", vendor: "", type: "", severity: "medium" as "low" | "medium" | "high", desc: "", valueM: "" });

  const transitionClaim = async (c: Claim, status: "in_progress" | "closed") => {
    setError(null);
    setBanner(null);
    const reason = (claimReasons[c.id] || "").trim();
    if (status === "closed" && !reason) {
      setError(t("Nhập lý do xử lý trước khi đóng claim.", "Enter a reason before closing the claim."));
      return;
    }
    setClaimBusyId(c.id);
    try {
      await updateClaim.mutateAsync({ id: c.id, status, reason, expectedVersion: c.version });
      setBanner(
        status === "closed"
          ? t("Đã đóng claim {id}.", "Claim {id} closed.", { id: c.id })
          : t("Đã nhận xử lý claim {id}.", "Claim {id} moved to in progress.", { id: c.id }),
      );
      setClaimReasons((prev) => ({ ...prev, [c.id]: "" }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setClaimBusyId(null);
    }
  };

  const submitClaim = async () => {
    setError(null);
    setBanner(null);
    if (!newClaim.shipmentId.trim() || newClaim.type.trim().length < 2 || newClaim.desc.trim().length < 5) {
      setError(t("Nhập mã lô, loại sự cố và mô tả (≥ 5 ký tự).", "Enter shipment ID, incident type and description (≥ 5 chars)."));
      return;
    }
    try {
      const created = await createClaim.mutateAsync({
        shipmentId: newClaim.shipmentId.trim(),
        vendor: newClaim.vendor.trim(),
        type: newClaim.type.trim(),
        severity: newClaim.severity,
        desc: newClaim.desc.trim(),
        valueM: newClaim.valueM.trim(),
      });
      setBanner(t("Đã tạo claim {id}.", "Claim {id} created.", { id: created.id }));
      setNewClaim({ shipmentId: "", vendor: "", type: "", severity: "medium", desc: "", valueM: "" });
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

      <section className="card" aria-labelledby="createClaimTitle" style={{ marginBottom: 16 }}>
        <header className="card-header">
          <h2 className="card-title" id="createClaimTitle">{t("Tạo claim từ lô", "Create claim from shipment")}</h2>
          <span className="cell-sub">{t("Claim gắn với lô; chỉ người có quyền trên lô mới thấy/cập nhật.", "Claims link to a shipment; only users with scope can view/update.")}</span>
        </header>
        <div className="card-body inline-form" role="group" aria-label={t("Tạo claim từ lô", "Create claim from shipment")}>
          <label className="field"><span>{t("Mã lô", "Shipment ID")}</span><input id="claim-shipment" className="input" value={newClaim.shipmentId} onChange={(e) => setNewClaim({ ...newClaim, shipmentId: e.target.value.toUpperCase() })} placeholder="SHP-261201" /></label>
          <label className="field"><span>{t("Nhà cung cấp / đối tác", "Vendor / partner")}</span><input id="claim-vendor" className="input" value={newClaim.vendor} onChange={(e) => setNewClaim({ ...newClaim, vendor: e.target.value })} placeholder="Maersk Line Vietnam" /></label>
          <label className="field"><span>{t("Loại sự cố", "Incident type")}</span><input id="claim-type" className="input" value={newClaim.type} onChange={(e) => setNewClaim({ ...newClaim, type: e.target.value })} placeholder="Hư hỏng hàng (POD)" /></label>
          <label className="field"><span>{t("Mức độ", "Severity")}</span><select id="claim-severity" className="input" value={newClaim.severity} onChange={(e) => setNewClaim({ ...newClaim, severity: e.target.value as "low" | "medium" | "high" })}><option value="low">{t("Thấp", "Low")}</option><option value="medium">{t("Trung bình", "Medium")}</option><option value="high">{t("Cao", "High")}</option></select></label>
          <label className="field"><span>{t("Giá trị ảnh hưởng", "Impact value")}</span><input id="claim-value" className="input" value={newClaim.valueM} onChange={(e) => setNewClaim({ ...newClaim, valueM: e.target.value })} placeholder="8,0 Triệu" /></label>
          <label className="field form-grid-full"><span>{t("Mô tả sự cố", "Incident description")}</span><input id="claim-desc" className="input" value={newClaim.desc} onChange={(e) => setNewClaim({ ...newClaim, desc: e.target.value })} placeholder={t("Mô tả thiệt hại / sai lệch POD", "Describe POD discrepancy/damage")} /></label>
          <button type="button" className="btn btn-primary inline-form-btn" disabled={createClaim.isPending} onClick={() => void submitClaim()}>{createClaim.isPending ? t("Đang lưu…", "Saving…") : t("Tạo claim", "Create claim")}</button>
        </div>
      </section>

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
                      <div className="inline-form" style={{ alignItems: "center" }}>
                        <input
                          className="input"
                          aria-label={t("Lý do xử lý claim", "Claim decision reason")}
                          placeholder={t("Lý do xử lý…", "Reason…")}
                          value={claimReasons[c.id] || ""}
                          onChange={(e) => setClaimReasons({ ...claimReasons, [c.id]: e.target.value })}
                        />
                        {c.status === "open" && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={updateClaim.isPending && claimBusyId === c.id}
                            onClick={() => void transitionClaim(c, "in_progress")}
                          >
                            {t("Nhận xử lý", "Start progress")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={updateClaim.isPending && claimBusyId === c.id}
                          onClick={() => void transitionClaim(c, "closed")}
                        >
                          {t("Đóng claim", "Close claim")}
                        </button>
                      </div>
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
