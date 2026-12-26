import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useAllCutoffs, useOperations, useUpdateCutoff } from "../api/hooks";
import type { CutOffDeadline } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import type { AppOutletContext } from "../layout/AppLayout";

export function DocsPage() {
  const { opsId } = useOutletContext<AppOutletContext>();
  const cutoffsQuery = useAllCutoffs();
  const opsQuery = useOperations();
  const updateCutoff = useUpdateCutoff();
  const [scopeAll, setScopeAll] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = cutoffsQuery.data ?? [];
  const items = all.filter((c) => scopeAll || c.opsId === opsId);
  const missing = items.filter((c) => !c.docsUpdated).length;
  const updated = items.length - missing;
  const opName = (id: string) => opsQuery.data?.find((o) => o.id === id)?.shortName ?? id;

  const toggle = async (c: CutOffDeadline) => {
    setError(null);
    setBanner(null);
    try {
      await updateCutoff.mutateAsync({ id: c.id, docsUpdated: !c.docsUpdated });
      setBanner(
        `Đã đánh dấu ${c.shipmentId}: ${!c.docsUpdated ? "chứng từ đã cập nhật" : "chứng từ chưa cập nhật"}.`,
      );
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (cutoffsQuery.isLoading) return <LoadingCard text="Đang tải mốc cut-off và trạng thái chứng từ…" />;
  if (cutoffsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(cutoffsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void cutoffsQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="Chứng từ XNK & Tracking"
        subtitle="Mốc cut-off CFS/SI theo mảng vận hành; đánh dấu nhanh tình trạng chứng từ trước giờ cut-off."
        actions={
          <label className="check-inline">
            <input type="checkbox" checked={scopeAll} onChange={(e) => setScopeAll(e.target.checked)} /> Hiện tất cả mảng
          </label>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="kpi-grid kpi-grid-3">
        <div className="kpi-card">
          <span className="kpi-label">Mốc cut-off đang xem</span>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">{scopeAll ? "Tất cả mảng vận hành" : opName(opsId)}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Chứng từ chưa cập nhật</span>
          <div className={`kpi-value tabular${missing > 0 ? " kpi-danger" : ""}`}>{missing}</div>
          <div className="kpi-meta">Cần bổ sung trước CFS/SI cut-off</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Đã cập nhật</span>
          <div className="kpi-value tabular">{updated}</div>
          <div className="kpi-meta">Sẵn sàng truyền hải quan / gửi hãng tàu</div>
        </div>
      </div>

      <section className="card" aria-labelledby="cutoffsTitle">
        <header className="card-header">
          <h2 className="card-title" id="cutoffsTitle">
            Mốc cut-off &amp; chứng từ <span className="badge badge-neutral">{items.length}</span>
          </h2>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Lô / Khách hàng</th>
                <th>Mảng</th>
                <th>CFS cut-off</th>
                <th>SI cut-off</th>
                <th>Trạng thái chứng từ</th>
                <th>Ghi chú</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    Chưa có mốc cut-off cho mảng này.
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
                    <span className={`badge ${c.docsUpdated ? "badge-success" : "badge-danger"}`}>
                      {c.docsUpdated ? "Đã cập nhật" : "Chưa cập nhật"}
                    </span>
                  </td>
                  <td className="cell-sub">{c.docsNote || "—"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={updateCutoff.isPending}
                      onClick={() => void toggle(c)}
                    >
                      {c.docsUpdated ? "Đặt chưa cập nhật" : "Đánh dấu đã cập nhật"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="page-footnote">
        <code>GET /cutoffs</code> + <code>PATCH /cutoffs/:id</code> — trạng thái chứng từ được lưu ở backend (mock lưu
        trong phiên trình duyệt).
      </p>
    </div>
  );
}
