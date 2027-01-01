import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useDeleteWorkflowRun, useWorkflowRuns, useWorkflows } from "../api/hooks";
import type { WorkflowRunDetail } from "../api/types";
import { errorText } from "../components/ui";
import { useI18n } from "../lib/i18n";

export function WorkflowHistoryPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const runsQuery = useWorkflowRuns(100);
  const workflowsQuery = useWorkflows();
  const remove = useDeleteWorkflowRun();
  const [workflowId, setWorkflowId] = useState("");
  const [risk, setRisk] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const riskByWorkflow = useMemo(() => new Map((workflowsQuery.data ?? []).map((w) => [w.id, w.riskLevel ?? "medium"])), [workflowsQuery.data]);
  const runs = useMemo(() => (runsQuery.data ?? []).filter((r) => (!workflowId || r.workflowId === workflowId) && (!risk || riskByWorkflow.get(r.workflowId) === risk)), [runsQuery.data, workflowId, risk, riskByWorkflow]);
  const selectedRun = runs.find((r) => r.id === selected) ?? null;
  const exportRun = (run: WorkflowRunDetail) => {
    const blob = new Blob([JSON.stringify(run, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${run.id}.json`; a.click();
    URL.revokeObjectURL(url);
  };
  const exportAll = () => {
    const blob = new Blob([JSON.stringify(runs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "workflow-runs.json"; a.click(); URL.revokeObjectURL(url);
  };
  const del = async (run: WorkflowRunDetail) => {
    setError(null);
    if (!window.confirm(t("Xoá lần chạy {id}?", "Delete run {id}?", { id: run.id }))) return;
    try { await remove.mutateAsync(run.id); if (selected === run.id) setSelected(null); } catch (err) { setError(errorText(err)); }
  };
  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="page-title">{t("Lịch sử & báo cáo workflow", "Workflow history & reports")}</h1><p className="page-sub">{t("Lọc theo workflow/risk, xem report, xuất JSON; admin được xoá.", "Filter by workflow/risk, view reports, export JSON; admins can delete.")}</p></div>
        <div className="page-actions"><Link to="/workflows" className="btn">{t("Quay lại workflow", "Back to workflows")}</Link><button type="button" className="btn" onClick={exportAll}>{t("Xuất JSON", "Export JSON")}</button></div>
      </div>
      {error && <div className="banner banner-danger">{error}</div>}
      <div className="card toolbar-card">
        <select className="input" aria-label="Workflow filter" value={workflowId} onChange={(e) => setWorkflowId(e.target.value)}><option value="">{t("Tất cả workflow", "All workflows")}</option>{(workflowsQuery.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        <select className="input" aria-label="Risk filter" value={risk} onChange={(e) => setRisk(e.target.value)}><option value="">{t("Tất cả risk", "All risk")}</option><option value="low">low</option><option value="medium">medium</option><option value="high">high</option></select>
      </div>
      {runsQuery.isLoading && <div className="card state-card">{t("Đang tải…", "Loading…")}</div>}
      {!runsQuery.isLoading && runs.length === 0 && <div className="card state-card">{t("Không có lần chạy phù hợp.", "No matching runs.")}</div>}
      {runs.length > 0 && <div className="card table-wrap"><table className="data-table">
        <thead><tr><th>ID</th><th>Workflow</th><th>Risk</th><th>Event</th><th>{t("Trạng thái", "Status")}</th><th>{t("Thời gian", "Time")}</th><th /></tr></thead>
        <tbody>{runs.map((r) => (
          <tr key={r.id}>
            <td>{r.id}</td><td>{r.workflowName}</td><td>{riskByWorkflow.get(r.workflowId) ?? "medium"}</td><td>{r.triggerEvent}</td>
            <td><span className={`badge ${r.status === "success" ? "badge-ok" : "badge-danger"}`}>{r.status}</span></td><td>{r.startedAt}</td>
            <td><div className="row-actions"><button type="button" className="btn btn-sm" onClick={() => setSelected(r.id)}>{t("Report", "Report")}</button><button type="button" className="btn btn-sm" onClick={() => exportRun(r)}>JSON</button>{isAdmin && <button type="button" className="btn btn-sm btn-danger" onClick={() => void del(r)}>{t("Xoá", "Delete")}</button>}</div></td>
          </tr>
        ))}</tbody>
      </table></div>}
      {selectedRun && <div className="card"><h2 className="sub-title">{t("Report", "Report")} · {selectedRun.id}</h2><p>{selectedRun.summary}</p><ul>{selectedRun.logs.map((l, i) => <li key={i}>{l}</li>)}</ul><details><summary>{t("Steps", "Steps")}</summary><pre className="wf-schema">{JSON.stringify(selectedRun.steps, null, 2)}</pre></details></div>}
    </div>
  );
}
