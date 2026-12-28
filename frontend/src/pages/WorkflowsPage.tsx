import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useRunWorkflow, useUpdateWorkflow, useWorkflowRuns, useWorkflows } from "../api/hooks";
import type { Workflow } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { GmailCard } from "../components/GmailCard";
import { useI18n } from "../lib/i18n";

export function WorkflowsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const workflowsQuery = useWorkflows();
  const runsQuery = useWorkflowRuns(30);
  const updateWorkflow = useUpdateWorkflow();
  const runWorkflow = useRunWorkflow();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openLogs, setOpenLogs] = useState<Record<string, boolean>>({});

  if (workflowsQuery.isLoading) return <LoadingCard text={t("Đang tải quy trình tự động hóa…", "Loading automation workflows…")} />;
  if (workflowsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(workflowsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void workflowsQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const workflows = workflowsQuery.data ?? [];
  const runs = runsQuery.data ?? [];
  const activeCount = workflows.filter((w) => w.active).length;

  const toggle = async (wf: Workflow) => {
    setErrors((e) => ({ ...e, [wf.id]: "" }));
    try {
      const updated = await updateWorkflow.mutateAsync({ id: wf.id, active: !wf.active });
      setMessages((m) => ({
        ...m,
        [wf.id]: t("Đã {action} quy trình \"{name}\".", "Workflow \"{name}\" {action}.", { action: updated.active ? t("bật", "enabled") : t("tắt", "disabled"), name: updated.name }),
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
        title={t("Quy trình tự động hóa Logistics & XNK", "Logistics & Trade Automation Workflows")}
        subtitle={t("Bật/tắt quy trình và chạy thử thật (tạo task, thông báo, audit). Sự kiện thật: upload tài liệu, đổi ETA, đối soát Debit Note. Tắt/bật yêu cầu Quản trị.", "Enable/disable workflows and run real tests (create tasks, notifications, audit logs). Real events: document upload, ETA change, Debit Note reconciliation. Toggling requires Admin.")}
        badge={<span className="badge badge-info">{activeCount}/{workflows.length} {t("đang bật", "enabled")}</span>}
      />

      {!isAdmin && (
        <Banner kind="info">{t("Bạn đang ở vai trò Nhân viên — được xem và chạy thử, không được bật/tắt quy trình.", "You are in the Staff role — you can view and test-run workflows, but cannot enable/disable them.")}</Banner>
      )}

      <GmailCard />

      <div className="wf-list">
        {workflows.map((wf) => (
          <article key={wf.id} className="card wf-card" aria-labelledby={`wf-${wf.id}`}>
            <header className="card-header wf-header">
              <div className="wf-head-main">
                <div className="wf-head-top">
                  <span className="badge badge-info">{wf.category}</span>
                  <span className={`badge ${wf.active ? "badge-success" : "badge-neutral"}`}>
                    {wf.active ? t("Đang bật", "Enabled") : t("Đang tắt", "Disabled")}
                  </span>
                </div>
                <h2 className="card-title wf-name" id={`wf-${wf.id}`}>
                  {wf.name}
                </h2>
                <p className="cell-sub">{t("Trigger:", "Trigger:")} {wf.trigger}</p>
              </div>
              <div className="wf-actions">
                <button
                  type="button"
                  role="switch"
                  aria-checked={wf.active}
                  aria-label={t("{action} quy trình {name}", "{action} workflow {name}", { action: wf.active ? t("Tắt", "Disable") : t("Bật", "Enable"), name: wf.name })}
                  title={isAdmin ? (wf.active ? t("Tắt quy trình", "Disable workflow") : t("Bật quy trình", "Enable workflow")) : t("Chỉ Quản trị được bật/tắt", "Only Admins can enable/disable")}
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
                  {runWorkflow.isPending && runWorkflow.variables === wf.id ? t("Đang chạy…", "Running…") : t("Chạy thử", "Test run")}
                </button>
              </div>
            </header>

            <div className="card-body">
              {messages[wf.id] && <Banner kind="success">{messages[wf.id]}</Banner>}
              {errors[wf.id] && <Banner kind="error">{errors[wf.id]}</Banner>}

              <div className="wf-meta">
                <span>
                  {t("Hôm nay:", "Today:")} <strong>{wf.runsToday}</strong> {t("lượt", "runs")}
                </span>
                <span>
                  {t("Tiết kiệm:", "Saved:")} <strong>{wf.timeSaved}</strong>
                </span>
                <span>
                  {t("Sự kiện:", "Event:")} <strong>{(wf.event ?? "manual") === "manual" ? t("Chạy tay", "Manual") : wf.event}</strong>
                </span>
              </div>

              <ol className="wf-nodes">
                {wf.nodes.map((n, i) => (
                  <li key={`${wf.id}-${i}`} className="wf-node">
                    <span className="wf-node-step">{t("Bước", "Step")} {i + 1}</span>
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
                    {openLogs[wf.id] ? t("Ẩn nhật ký mẫu", "Hide sample log") : t("Xem nhật ký mẫu", "View sample log")}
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

              {(() => {
                const wfRuns = runs.filter((r) => r.workflowId === wf.id);
                if (wfRuns.length === 0) return null;
                return (
                  <div className="wf-runs">
                    <h3 className="sub-title">
                      {t("Nhật ký thực thi thật", "Real execution history")} <span className="badge badge-neutral">{wfRuns.length}</span>
                    </h3>
                    {wfRuns.slice(0, 3).map((run) => (
                      <div key={run.id} className="wf-run" data-run-id={run.id}>
                        <div className="wf-run-head">
                          <span className={`badge ${run.status === "success" ? "badge-success" : "badge-danger"}`}>
                            {run.status === "success" ? t("Thành công", "Success") : t("Lỗi", "Error")}
                          </span>
                          <span className="badge badge-neutral">
                            {run.triggerEvent === "manual" ? t("Chạy thử", "Test run") : `${t("Tự động", "Automatic")} · ${run.triggerEvent}`}
                          </span>
                          <span className="cell-sub">
                            {run.startedAt} · {Math.round(run.durationMs)} ms · {run.triggeredBy}
                            {run.entityId ? ` · ${run.entityId}` : ""}
                          </span>
                        </div>
                        <p className="cell-sub wf-run-summary">{run.summary}</p>
                        <ul className="wf-run-logs">
                          {run.logs.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </article>
        ))}
      </div>

      <p className="page-footnote">
        <code>GET /workflows</code>, <code>PATCH /workflows/:id</code> ({t("bật/tắt — admin", "enable/disable — admin")}), <code>POST /workflows/:id/run</code>{" "}
        ({t("chạy thật các bước: task/thông báo/audit", "executes real steps: task/notification/audit")}), <code>GET /workflow-runs</code> ({t("lịch sử thực thi", "execution history")}). {t("Sự kiện thật: upload tài liệu, đổi ETA, đối soát Debit Note; thông báo đẩy realtime qua SSE (không gửi email/Zalo thật).", "Real events: document upload, ETA change, Debit Note reconciliation; notifications are pushed in real time via SSE (no real email/Zalo sending).")}
      </p>
    </div>
  );
}
