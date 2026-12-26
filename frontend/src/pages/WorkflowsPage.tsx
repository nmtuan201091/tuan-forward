import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useRunWorkflow, useUpdateWorkflow, useWorkflows } from "../api/hooks";
import type { Workflow } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";

export function WorkflowsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const workflowsQuery = useWorkflows();
  const updateWorkflow = useUpdateWorkflow();
  const runWorkflow = useRunWorkflow();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openLogs, setOpenLogs] = useState<Record<string, boolean>>({});

  if (workflowsQuery.isLoading) return <LoadingCard text="Đang tải quy trình tự động hóa…" />;
  if (workflowsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(workflowsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void workflowsQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const workflows = workflowsQuery.data ?? [];
  const activeCount = workflows.filter((w) => w.active).length;

  const toggle = async (wf: Workflow) => {
    setErrors((e) => ({ ...e, [wf.id]: "" }));
    try {
      const updated = await updateWorkflow.mutateAsync({ id: wf.id, active: !wf.active });
      setMessages((m) => ({
        ...m,
        [wf.id]: `Đã ${updated.active ? "bật" : "tắt"} quy trình "${updated.name}".`,
      }));
    } catch (err) {
      setErrors((e) => ({ ...e, [wf.id]: errorText(err) }));
    }
  };

  const run = async (wf: Workflow) => {
    setErrors((e) => ({ ...e, [wf.id]: "" }));
    try {
      const res = await runWorkflow.mutateAsync(wf.id);
      setMessages((m) => ({ ...m, [wf.id]: res.message }));
    } catch (err) {
      setErrors((e) => ({ ...e, [wf.id]: errorText(err) }));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Quy trình tự động hóa Logistics & XNK"
        subtitle="Bật/tắt quy trình và chạy thử (mô phỏng). Tắt/bật yêu cầu vai trò Quản trị."
        badge={<span className="badge badge-info">{activeCount}/{workflows.length} đang bật</span>}
      />

      {!isAdmin && (
        <Banner kind="info">Bạn đang ở vai trò Nhân viên — được xem và chạy thử, không được bật/tắt quy trình.</Banner>
      )}

      <div className="wf-list">
        {workflows.map((wf) => (
          <article key={wf.id} className="card wf-card" aria-labelledby={`wf-${wf.id}`}>
            <header className="card-header wf-header">
              <div className="wf-head-main">
                <div className="wf-head-top">
                  <span className="badge badge-info">{wf.category}</span>
                  <span className={`badge ${wf.active ? "badge-success" : "badge-neutral"}`}>
                    {wf.active ? "Đang bật" : "Đang tắt"}
                  </span>
                </div>
                <h2 className="card-title wf-name" id={`wf-${wf.id}`}>
                  {wf.name}
                </h2>
                <p className="cell-sub">Trigger: {wf.trigger}</p>
              </div>
              <div className="wf-actions">
                <button
                  type="button"
                  role="switch"
                  aria-checked={wf.active}
                  aria-label={`${wf.active ? "Tắt" : "Bật"} quy trình ${wf.name}`}
                  title={isAdmin ? (wf.active ? "Tắt quy trình" : "Bật quy trình") : "Chỉ Quản trị được bật/tắt"}
                  className={`switch${wf.active ? " on" : ""}`}
                  disabled={!isAdmin || updateWorkflow.isPending}
                  onClick={() => void toggle(wf)}
                >
                  <span className="switch-knob" />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={runWorkflow.isPending}
                  onClick={() => void run(wf)}
                >
                  {runWorkflow.isPending && runWorkflow.variables === wf.id ? "Đang chạy…" : "Chạy thử"}
                </button>
              </div>
            </header>

            <div className="card-body">
              {messages[wf.id] && <Banner kind="success">{messages[wf.id]}</Banner>}
              {errors[wf.id] && <Banner kind="error">{errors[wf.id]}</Banner>}

              <div className="wf-meta">
                <span>
                  Hôm nay: <strong>{wf.runsToday}</strong> lượt
                </span>
                <span>
                  Tiết kiệm: <strong>{wf.timeSaved}</strong>
                </span>
              </div>

              <ol className="wf-nodes">
                {wf.nodes.map((n, i) => (
                  <li key={`${wf.id}-${i}`} className="wf-node">
                    <span className="wf-node-step">Bước {i + 1}</span>
                    <strong>{n.label}</strong>
                    <span className="cell-sub">{n.sub}</span>
                  </li>
                ))}
              </ol>

              {wf.sampleLogs.length > 0 && (
                <>
                  <button
                    type="button"
                    className="link-btn wf-log-toggle"
                    aria-expanded={Boolean(openLogs[wf.id])}
                    onClick={() => setOpenLogs((o) => ({ ...o, [wf.id]: !o[wf.id] }))}
                  >
                    {openLogs[wf.id] ? "Ẩn nhật ký mẫu" : "Xem nhật ký mẫu"}
                  </button>
                  {openLogs[wf.id] && (
                    <ul className="wf-logs">
                      {wf.sampleLogs.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="page-footnote">
        <code>GET /workflows</code>, <code>PATCH /workflows/:id</code> (bật/tắt — admin), <code>POST /workflows/:id/run</code>{" "}
        (chạy thử mô phỏng). Không gửi email/Zalo thật.
      </p>
    </div>
  );
}
