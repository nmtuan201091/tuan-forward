import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useAllCutoffs, useOperations, useUpdateCutoff } from "../api/hooks";
import type { CutOffDeadline } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import type { AppOutletContext } from "../layout/AppLayout";
import { useI18n } from "../lib/i18n";

export function DocsPage() {
  const { t } = useI18n();
  const { opsId } = useOutletContext<AppOutletContext>();
  const cutoffsQuery = useAllCutoffs();
  const opsQuery = useOperations();
  const updateCutoff = useUpdateCutoff();
  const [scopeAll, setScopeAll] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = cutoffsQuery.data ?? [];
  const items = all.filter((c) => scopeAll || c.opsId === opsId);
  const itemCfsDone = (c: CutOffDeadline) => Boolean(c.cfsDone ?? c.docsUpdated);
  const itemSiDone = (c: CutOffDeadline) => Boolean(c.siDone ?? c.docsUpdated);
  const missing = items.filter((c) => !itemCfsDone(c) || !itemSiDone(c)).length;
  const updated = items.filter((c) => itemCfsDone(c) && itemSiDone(c)).length;
  const opName = (id: string) => opsQuery.data?.find((o) => o.id === id)?.shortName ?? id;

  const toggleMilestone = async (c: CutOffDeadline, kind: "cfs" | "si") => {
    setError(null);
    setBanner(null);
    const current = kind === "cfs" ? itemCfsDone(c) : itemSiDone(c);
    try {
      await updateCutoff.mutateAsync(kind === "cfs" ? { id: c.id, cfsDone: !current } : { id: c.id, siDone: !current });
      setBanner(
        t("Đã đánh dấu {id}: {kind} {status}.", "Marked {id}: {kind} {status}.", {
          id: c.shipmentId,
          kind: kind.toUpperCase(),
          status: !current ? t("chứng từ đã cập nhật", "documents updated") : t("chứng từ chưa cập nhật", "documents not updated"),
        }),
      );
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (cutoffsQuery.isLoading) return <LoadingCard text={t("Đang tải mốc cut-off và trạng thái chứng từ…", "Loading cut-off milestones and document status…")} />;
  if (cutoffsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(cutoffsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void cutoffsQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title={t("Chứng từ XNK & Tracking", "Trade Docs & Tracking")}
        subtitle={t("Mốc cut-off CFS/SI theo mảng vận hành; đánh dấu nhanh tình trạng chứng từ trước giờ cut-off.", "CFS/SI cut-off milestones by operating area; quickly mark document status before cut-off.")}
        actions={
          <label className="check-inline">
            <input type="checkbox" checked={scopeAll} onChange={(e) => setScopeAll(e.target.checked)} /> {t("Hiện tất cả mảng", "Show all operating areas")}
          </label>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="kpi-grid kpi-grid-3">
        <div className="kpi-card">
          <span className="kpi-label">{t("Mốc cut-off đang xem", "Cut-off milestones in view")}</span>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">{scopeAll ? t("Tất cả mảng vận hành", "All operating areas") : opName(opsId)}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t("Chứng từ chưa cập nhật", "Documents not updated")}</span>
          <div className={`kpi-value tabular${missing > 0 ? " kpi-danger" : ""}`}>{missing}</div>
          <div className="kpi-meta">{t("Cần bổ sung trước CFS/SI cut-off", "Complete before CFS/SI cut-off")}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t("Đã cập nhật", "Updated")}</span>
          <div className="kpi-value tabular">{updated}</div>
          <div className="kpi-meta">{t("Sẵn sàng truyền hải quan / gửi hãng tàu", "Ready for customs declaration / carrier submission")}</div>
        </div>
      </div>

      <section className="card" aria-labelledby="cutoffsTitle">
        <header className="card-header">
          <h2 className="card-title" id="cutoffsTitle">
            {t("Mốc cut-off & chứng từ", "Cut-off milestones & documents")} <span className="badge badge-neutral">{items.length}</span>
          </h2>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>{t("Lô / Khách hàng", "Shipment / Customer")}</th>
                <th>{t("Mảng", "Operating area")}</th>
                <th>CFS cut-off</th>
                <th>SI cut-off</th>
                <th>{t("Trạng thái chứng từ", "Document status")}</th>
                <th>{t("Ghi chú", "Notes")}</th>
                <th>{t("Thao tác", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    {t("Chưa có mốc cut-off cho mảng này.", "No cut-off milestones for this operating area.")}
                  </td>
                </tr>
              )}
              {items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="mono fw-600">{c.shipmentId}</div>
                    <div className="cell-sub">
                      {c.customer} · {c.mode}
                    </div>
                  </td>
                  <td className="cell-sub">{opName(c.opsId)}</td>
                  <td className="tabular">{c.cfsCutoff}</td>
                  <td className="tabular">{c.siCutoff}</td>
                  <td>
                    <span className={`badge ${itemCfsDone(c) ? "badge-success" : "badge-danger"}`}>CFS: {itemCfsDone(c) ? t("Đã cập nhật", "Updated") : t("Chưa cập nhật", "Not updated")}</span>{" "}
                    <span className={`badge ${itemSiDone(c) ? "badge-success" : "badge-danger"}`}>SI: {itemSiDone(c) ? t("Đã cập nhật", "Updated") : t("Chưa cập nhật", "Not updated")}</span>
                  </td>
                  <td className="cell-sub">{c.docsNote || "—"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={updateCutoff.isPending}
                      onClick={() => void toggleMilestone(c, "cfs")}
                    >
                      {itemCfsDone(c) ? t("CFS chưa xong", "CFS not done") : t("CFS xong", "CFS done")}
                    </button>{" "}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={updateCutoff.isPending}
                      onClick={() => void toggleMilestone(c, "si")}
                    >
                      {itemSiDone(c) ? t("SI chưa xong", "SI not done") : t("SI xong", "SI done")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="page-footnote">
        <code>GET /cutoffs</code> + <code>PATCH /cutoffs/:id</code> — {t("trạng thái chứng từ được lưu ở backend (mock lưu trong phiên trình duyệt).", "document status is stored in the backend (mock stores it in the browser session).")}
      </p>
    </div>
  );
}
