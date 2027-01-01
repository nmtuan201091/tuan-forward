import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useRunWorkflow, useShipmentsInfinite, useUpdateWorkflow, useWorkflowRunsFor, useWorkflows } from "../api/hooks";
import type { Workflow } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { GmailCard } from "../components/GmailCard";
import { useI18n } from "../lib/i18n";

function WorkflowRunHistory({ workflowId }: { workflowId: string }) {
  const { t } = useI18n();
  const runsQuery = useWorkflowRunsFor(workflowId, 3);
  const runs = runsQuery.data ?? [];
  if (runsQuery.isLoading) return <p className="empty-note">{t("Đang tải nhật ký thực thi…", "Loading execution history…")}</p>;
  if (runsQuery.error) {
    return (
      <Banner kind="error">
        {errorText(runsQuery.error)}{" "}
        <button type="button" className="link-btn" onClick={() => void runsQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </Banner>
    );
  }
  if (runs.length === 0) return <p className="empty-note">{t("Chưa có lần thực thi thật nào.", "No real executions yet.")}</p>;
  return (
    <div className="wf-runs">
      <h3 className="sub-title">
        {t("Nhật ký thực thi thật", "Real execution history")} <span className="badge badge-neutral">{runs.length}</span>
      </h3>
      {runs.map((run) => (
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
}

export function WorkflowsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const workflowsQuery = useWorkflows();
  const updateWorkflow = useUpdateWorkflow();
  const runWorkflow = useRunWorkflow();
  const shipmentsQuery = useShipmentsInfinite({ pageSize: 200 });
  const shipments = (shipmentsQuery.data?.pages ?? []).flatMap((p) => p.items);
  const [runShipmentId, setRunShipmentId] = useState("");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openLogs, setOpenLogs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (shipments.length > 0 && !shipments.some((s) => s.id === runShipmentId)) {
      setRunShipmentId(shipments[0].id);
    }
  }, [shipments, runShipmentId]);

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
  const activeCount = workflows.filter((w) => w.active).length;

  const toggle = async (wf: Workflow) => {
    setErrors((e) => ({ ...e, [wf.id]: "" }));
    setMessages((m) => ({ ...m, [wf.id]: "" }));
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
    setMessages((m) => ({ ...m, [wf.id]: "" }));
    if (!runShipmentId) {
      setErrors((e) => ({ ...e, [wf.id]: t("Phải chọn lô hàng để chạy thử quy trình.", "Select a shipment before test-running the workflow.") }));
      return;
    }
    try {
      const res = await runWorkflow.mutateAsync({ id: wf.id, shipmentId: runShipmentId });
      if (res.run && res.run.status === "failed") {
        setErrors((e) => ({ ...e, [wf.id]: res.message }));
      } else {
        setMessages((m) => ({ ...m, [wf.id]: res.message }));
      }
    } catch (err) {
      setErrors((e) => ({ ...e, [wf.id]: errorText(err) }));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title={t("Quy trình tự động hóa Logistics & XNK", "Logistics & Trade Automation Workflows")}
        subtitle={t("Bật/tắt quy trình và chạy thử thật (audit/task/thông báo; chạy thử không gửi email thật). Sự kiện thật: upload tài liệu, đổi ETA, đối soát Debit Note — có thể gửi email tới GMAIL_OPS_EMAIL nếu đã cấu hình Gmail. Tắt/bật yêu cầu Quản trị.", "Enable/disable workflows and run real tests (audit/task/notification; test runs never send real email). Real events: document upload, ETA change, Debit Note reconciliation — email may be sent to GMAIL_OPS_EMAIL if Gmail is configured. Toggling requires Admin.")}
        badge={<span className="badge badge-info">{activeCount}/{workflows.length} {t("đang bật", "enabled")}</span>}
      />

      <section className="card" aria-labelledby="wfRunShipmentTitle" style={{ marginBottom: 12 }}>
        <div className="card-body inline-form" role="group" aria-label={t("Chọn lô chạy thử", "Select test-run shipment")}>
          <label className="field" htmlFor="wf-run-shipment">
            <span id="wfRunShipmentTitle">{t("Lô hàng chạy thử (bắt buộc)", "Test-run shipment (required)")}</span>
            <select id="wf-run-shipment" className="input" value={runShipmentId} onChange={(e) => setRunShipmentId(e.target.value)}>
              {shipments.length === 0 && <option value="">{t("Không có lô trong phạm vi", "No shipments in scope")}</option>}
              {shipments.map((s) => <option key={s.id} value={s.id}>{s.id} — {s.customer}</option>)}
            </select>
          </label>
          <span className="cell-sub">{t("Chỉ chọn được lô trong phạm vi tài khoản; workflow tắt chỉ admin chạy được.", "Only in-scope shipments are selectable; inactive workflows can only be test-run by admins.")}</span>
        </div>
      </section>

      {!isAdmin && (
        <Banner kind="info">{t("Bạn đang ở vai trò Nhân viên — được xem và chạy thử, không được bật/tắt quy trình.", "You are in the Staff role — you can view and test-run workflows, but cannot enable/disable them.")}</Banner>
      )}

      <div className="page-actions" style={{ marginBottom: 12 }}>
        <Link to="/workflows/history" className="btn btn-outline">{t("Lịch sử & báo cáo workflow", "Workflow history & reports")}</Link>
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="cell-sub">{t("Contract hiển thị theo từng workflow; lịch sử cho phép lọc riskLevel, xuất JSON và admin xoá bản chạy.", "Contracts shown per workflow; history filters by riskLevel, exports JSON and lets admins delete runs.")}</div>
      </div>
      <GmailCard provider="gmail" />
      <GmailCard provider="outlook" />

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
                <div className="wf-contract">
                  <span className={`badge ${wf.riskLevel === "high" ? "badge-danger" : wf.riskLevel === "low" ? "badge-ok" : "badge-warn"}`}>risk: {wf.riskLevel ?? "medium"}</span>
                  {wf.skill && <span className="badge badge-neutral">skill: {wf.skill}</span>}
                  {wf.subagent && <span className="badge badge-neutral">subagent: {wf.subagent}</span>}
                  <details><summary>{t("Input / Output schema", "Input / Output schema")}</summary>
                    <pre className="wf-schema">{JSON.stringify({ input: wf.inputSchema ?? {}, output: wf.outputSchema ?? {} }, null, 2)}</pre>
                  </details>
                </div>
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
                  {runWorkflow.isPending && runWorkflow.variables?.id === wf.id ? t("Đang chạy…", "Running…") : t("Chạy thử", "Test run")}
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

              <WorkflowRunHistory workflowId={wf.id} />
            </div>
          </article>
        ))}
      </div>

      <p className="page-footnote">
        <code>GET /workflows</code>, <code>PATCH /workflows/:id</code> ({t("bật/tắt — admin", "enable/disable — admin")}), <code>POST /workflows/:id/run</code>{" "}
        ({t("chạy thật các bước audit/task/thông báo; không gửi email khi chạy thử", "executes real audit/task/notification steps; test runs send no email")}),{" "}
        <code>GET /workflow-runs</code> / <code>GET /workflows/:id/runs</code> ({t("lịch sử thực thi", "execution history")}).{" "}
        {t("Sự kiện thật: upload tài liệu, đổi ETA, đối soát Debit Note; thông báo đẩy realtime qua SSE; email chỉ gửi khi sự kiện thật và đã cấu hình Gmail + GMAIL_OPS_EMAIL (chưa có Zalo/SMS/push).", "Real events: document upload, ETA change, Debit Note reconciliation; notifications are pushed in real time via SSE; email is sent only on real events with Gmail + GMAIL_OPS_EMAIL configured (no Zalo/SMS/push yet).")}
      </p>
    </div>
  );
}
