// ============================================================================
// LogiAI OS - Interactive Logistics & XNK AI Automation Demo Logic
// ============================================================================

(function () {
  const DATA = window.LOGI_DATA;

  const state = {
    currentView: "dashboard",
    currentOpsId: DATA.operations[0].id,
    carrierFilter: "all",
    carrierSearch: "",
    selectedScenarioId: DATA.docCheckScenarios[0].id,
    scenarioAnalyzed: false,
    selectedDnId: DATA.debitNotes[0].id,
    auditedDnIds: new Set(["DN-2026-095"]),
    approvedDnIds: new Set(["DN-2026-095"]),
    claimFilter: "all",
    simRunning: false,
    copilotMessages: [
      {
        role: "ai",
        html: `Xin chào Ban Điều hành! Tôi là <strong>LogiAI Copilot</strong>.<br/>Tôi đang kết nối trực tiếp với hệ thống Tracking lô hàng, bộ chứng từ XNK, hạn DEM/DET tại cảng, bảng giá Rate Card và ảnh POD đội xe.<br/><br/>Anh/chị cần kiểm tra nhanh lô hàng hay khoản phí nào?`
      }
    ]
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function getOps() {
    return DATA.operations.find((o) => o.id === state.currentOpsId) || DATA.operations[0];
  }

  function showToast(msg, type = "info") {
    const container = $("#toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${msg}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(-6px)";
      el.style.transition = "all 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 3800);
  }

  function formatMoneyM(val) {
    if (val >= 1000) {
      return (val / 1000).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " Tỷ";
    }
    return val.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " Tr";
  }

  function statusBadge(status, label) {
    const map = {
      on_track: "badge-success",
      excellent: "badge-success",
      done: "badge-success",
      good: "badge-info",
      warning: "badge-warning",
      critical: "badge-danger",
      high: "badge-danger",
      medium: "badge-warning",
      low: "badge-info",
      open: "badge-danger",
      in_progress: "badge-warning",
      closed: "badge-success"
    };
    return `<span class="badge ${map[status] || "badge-neutral"}">${label}</span>`;
  }

  // ==========================================================================
  // Init & Navigation
  // ==========================================================================
  function init() {
    const select = $("#opsSelect");
    select.innerHTML = DATA.operations
      .map((o) => `<option value="${o.id}">${o.shortName} (${o.activeShipments} lô)</option>`)
      .join("");
    select.value = state.currentOpsId;

    select.addEventListener("change", (e) => {
      state.currentOpsId = e.target.value;
      updateTopbarBadge();
      renderView();
      showToast(`Đã chuyển sang mảng: <strong>${getOps().shortName}</strong>`, "info");
    });

    $$("#sidebarNav .nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    $("#btnRunLiveSim").addEventListener("click", runLiveSimulation);
    $("#btnOpenCopilotTop").addEventListener("click", () => toggleCopilot(true));

    $("#closeDrawerBtn").addEventListener("click", closeDrawer);
    $("#carrierDrawer").addEventListener("click", (e) => {
      if (e.target.id === "carrierDrawer") closeDrawer();
    });

    $("#closeModalBtn").addEventListener("click", closeModal);
    $("#actionModal").addEventListener("click", (e) => {
      if (e.target.id === "actionModal") closeModal();
    });

    $("#copilotFab").addEventListener("click", () => toggleCopilot());
    $("#closeCopilotBtn").addEventListener("click", () => toggleCopilot(false));
    $$("#copilotPrompts .prompt-chip").forEach((chip) => {
      chip.addEventListener("click", () => handleCopilotQuery(chip.dataset.q));
    });
    $("#copilotForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#copilotInput");
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      handleCopilotQuery(q);
    });

    updateTopbarBadge();
    updateActiveAgentsCounter();
    renderCopilotMessages();
    renderView();
  }

  function switchView(view) {
    state.currentView = view;
    $$("#sidebarNav .nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    renderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateTopbarBadge() {
    const o = getOps();
    const el = $("#topbarOpsBadge");
    el.className = `badge ${o.status === "on_track" ? "badge-success" : o.status === "warning" ? "badge-warning" : "badge-danger"}`;
    el.textContent = o.statusLabel;
    $("#badgeRisks").textContent = o.risks.length;
  }

  function updateActiveAgentsCounter() {
    const activeCount = DATA.workflows.filter((w) => w.active).length;
    const total = DATA.workflows.length;
    const el = document.querySelector(".ai-status-header span:last-child");
    if (el) el.textContent = `${activeCount}/${total} AI Agents đang chạy`;
  }

  function renderView() {
    const root = $("#pageContent");
    switch (state.currentView) {
      case "dashboard":
        root.innerHTML = renderDashboard();
        bindDashboardEvents();
        break;
      case "docs":
        root.innerHTML = renderDocsTracking();
        bindDocsEvents();
        break;
      case "audit":
        root.innerHTML = renderFreightAudit();
        bindAuditEvents();
        break;
      case "carriers":
        root.innerHTML = renderCarriers();
        bindCarrierEvents();
        break;
      case "vision":
        root.innerHTML = renderVisionClaims();
        bindVisionEvents();
        break;
      case "workflows":
        root.innerHTML = renderWorkflows();
        bindWorkflowEvents();
        break;
    }
  }

  // ==========================================================================
  // VIEW 1: LOGISTICS AI COMMAND CENTER
  // ==========================================================================
  function renderDashboard() {
    const o = getOps();
    const otifGap = (o.otifRate - o.otifTarget).toFixed(1);

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">${o.name}</h2>
          <p class="page-subtitle">
            <strong>${o.code}</strong> &bull; ${o.manager} &bull; Tuyến chính: ${o.hub}
          </p>
        </div>
        <button class="btn btn-outline" id="btnExportOpsBrief">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          <span>Xuất Báo cáo Điều hành AI</span>
        </button>
      </div>

      <!-- 4 Top KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Lô hàng đang vận hành (Active)</span>
            <div class="kpi-icon" style="background:#F0F9FF;color:#0284C7;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${o.activeShipments} <span style="font-size:14px;color:#64748B;font-weight:600;">lô hàng</span></div>
          <div class="kpi-meta">
            <span>Kế hoạch tháng: ${o.plannedShipments} lô</span> &bull; <span class="badge badge-info">Tracking 24/7</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tỷ lệ Giao đúng hẹn (OTIF)</span>
            <div class="kpi-icon" style="background:#ECFDF5;color:#059669;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${o.otifRate}% <span style="font-size:14px;color:#64748B;font-weight:600;">/ ${o.otifTarget}%</span></div>
          <div class="kpi-meta">
            <span style="color:${Number(otifGap) >= 0 ? "#059669" : "#DC2626"};font-weight:700;">${Number(otifGap) >= 0 ? "+" + otifGap : otifGap}% vs KPI mục tiêu</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Chi phí Cước &amp; Rủi ro DEM/DET</span>
            <div class="kpi-icon" style="background:#FFFBEB;color:#D97706;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${formatMoneyM(o.freightCostM)}</div>
          <div class="kpi-meta">
            <span style="color:#DC2626;font-weight:700;">Rủi ro DEM/DET: ${formatMoneyM(o.demDetRiskM)}</span>
          </div>
        </div>

        <div class="kpi-card highlight-ai">
          <div class="kpi-top">
            <span class="kpi-label">Giá trị AI Automation tiết kiệm</span>
            <div class="kpi-icon" style="background:rgba(14,165,233,0.22);color:#7DD3FC;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${formatMoneyM(o.aiSavedMoneyM)}</div>
          <div class="kpi-meta">
            <span>+${o.aiSavedHours} giờ soát Chứng từ &amp; chặn lỗi Debit Note</span>
          </div>
        </div>
      </div>

      <!-- OTIF Performance Chart + AI Risk Radar -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0284C7" stroke-width="2.2"><path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/></svg>
              Biểu đồ Hiệu suất Giao hàng Đúng hẹn (OTIF % &amp; Dự báo AI)
            </div>
            <span class="badge badge-info">LogiAI Forecast</span>
          </div>
          <div class="card-body">
            <div class="chart-legend">
              <div class="legend-item"><span class="legend-swatch" style="background:#94A3B8;height:2px;border-top:2px dashed #64748B;"></span> Mục tiêu SLA (%)</div>
              <div class="legend-item"><span class="legend-swatch" style="background:#0284C7;height:3.5px;"></span> OTIF Thực tế (%)</div>
              <div class="legend-item"><span class="legend-swatch" style="background:#10B981;height:3.5px;"></span> AI Dự báo sau tối ưu</div>
            </div>
            ${renderOtifChartSVG(o.monthlyChart)}
            <div style="margin-top:12px;padding:11px 14px;border-radius:9px;background:#F0F9FF;border:1px solid #BAE6FD;font-size:12.5px;color:#0C4A6E;">
              <strong>AI Nhận định Vận hành:</strong> ${
                o.otifRate < o.otifTarget
                  ? `OTIF hiện đạt <strong>${o.otifRate}%</strong> (chủ yếu do Roll tàu trung chuyển Singapore &amp; chậm nộp POD nội địa). Nếu kích hoạt cảnh báo sớm DEM/DET 48h và chuyển 30% sản lượng sang hãng tàu đi thẳng, AI dự báo OTIF sẽ vượt <strong>96.4%</strong> trong 2 tháng tới.`
                  : `Chuỗi thông quan đang vượt mục tiêu SLA (${o.otifRate}% vs ${o.otifTarget}%). Nhờ AI rà soát trước chứng từ, tỷ lệ tờ khai luồng Xanh tăng thêm +14%.`
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2.2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              AI Risk Radar (Cảnh báo Roll tàu, DEM/DET &amp; Chứng từ)
            </div>
            <span class="badge badge-danger">${o.risks.length} cảnh báo</span>
          </div>
          <div class="card-body">
            <div class="risk-list">
              ${o.risks
                .map(
                  (r) => `
                <div class="risk-item ${r.severity}">
                  <div class="risk-head">
                    ${statusBadge(r.severity, r.category)}
                    <span style="font-size:11px;color:#64748B;">${r.timestamp}</span>
                  </div>
                  <div class="risk-title">${r.title}</div>
                  <div class="risk-desc">${r.detail}</div>
                  <div class="risk-foot">
                    <span class="risk-impact">${r.impact}</span>
                    <button class="btn btn-sm btn-outline risk-action-btn" data-type="${r.actionType}">
                      ${r.actionLabel} &rarr;
                    </button>
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Row: Live AI Automation Feed + Top Carriers -->
      <div class="grid-equal">
        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <span class="pulse-dot"></span>
              Luồng AI Automation đang thực thi (Live Feed)
            </div>
            <button class="btn btn-sm btn-outline" id="btnGoWorkflows">Mở Automation Studio &rarr;</button>
          </div>
          <div class="card-body">
            <div class="feed-list">
              ${DATA.liveActivityFeed.map(renderFeedItem).join("")}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Hiệu suất Hãng tàu &amp; Nhà vận chuyển trọng yếu</div>
            <button class="btn btn-sm btn-outline" id="btnGoCarriers">Xem tất cả (7) &rarr;</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Đối tác Vận tải</th>
                  <th>Đúng hẹn</th>
                  <th>AI Score</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                ${DATA.carriers
                  .slice(0, 5)
                  .map(
                    (c) => `
                  <tr style="cursor:pointer;" class="quick-car-row" data-car-id="${c.id}">
                    <td>
                      <div style="font-weight:700;color:#0F172A;">${c.name}</div>
                      <div style="font-size:11.5px;color:#64748B;">${c.category}</div>
                    </td>
                    <td class="tabular">
                      <strong>${c.onTimeTrips}/${c.totalTrips}</strong> chuyến
                      <div style="font-size:11px;color:${c.otifScore < 75 ? "#DC2626" : "#64748B"};font-weight:${c.otifScore < 75 ? "700" : "400"};">OTIF ${c.otifScore}%</div>
                    </td>
                    <td>
                      <span class="score-pill ${c.aiScore >= 85 ? "score-high" : c.aiScore >= 72 ? "score-mid" : "score-low"}" style="width:36px;height:36px;font-size:13px;">${c.aiScore}</span>
                    </td>
                    <td>${statusBadge(c.status, c.statusText)}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderFeedItem(item) {
    const colorMap = { danger: "#DC2626", warning: "#D97706", success: "#059669", info: "#0284C7" };
    return `
      <div class="feed-item">
        <div class="feed-time tabular">${item.time}</div>
        <div class="feed-body">
          <div class="feed-agent" style="color:${colorMap[item.type] || "#0F172A"}">${item.agent}</div>
          <div>${item.text}</div>
        </div>
      </div>
    `;
  }

  function renderOtifChartSVG(mc) {
    const W = 680;
    const H = 240;
    const padL = 44;
    const padR = 18;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = mc.labels.length;
    const minVal = 85;
    const maxVal = 100;

    const xOf = (i) => padL + (i / (n - 1)) * plotW;
    const yOf = (v) => padT + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

    const makePath = (arr) => {
      let d = "";
      arr.forEach((v, i) => {
        if (v === null || v === undefined) return;
        d += (d === "" ? "M" : " L") + `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`;
      });
      return d;
    };

    const actualValid = mc.actual.map((v, i) => (v !== null ? { x: xOf(i), y: yOf(v), v, label: mc.labels[i] } : null)).filter(Boolean);
    const lastActual = actualValid[actualValid.length - 1];
    const areaPath =
      makePath(mc.actual) +
      ` L${lastActual.x.toFixed(1)},${(padT + plotH).toFixed(1)} L${actualValid[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    const gridLines = [85, 90, 95, 100]
      .map(
        (v) => `
      <line x1="${padL}" y1="${yOf(v)}" x2="${W - padR}" y2="${yOf(v)}" stroke="#E2E8F0" stroke-width="1"/>
      <text x="${padL - 8}" y="${yOf(v) + 4}" text-anchor="end" font-size="11" fill="#64748B">${v}%</text>
    `
      )
      .join("");

    const xLabels = mc.labels
      .map((lbl, i) => `<text x="${xOf(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#64748B">${lbl}</text>`)
      .join("");

    const actualDots = actualValid
      .map((pt) => `<circle cx="${pt.x}" cy="${pt.y}" r="4" fill="#0284C7" stroke="#fff" stroke-width="1.8"><title>${pt.label}: OTIF ${pt.v}%</title></circle>`)
      .join("");

    const forecastDots = mc.aiForecast
      .map((v, i) => (v !== null ? `<circle cx="${xOf(i)}" cy="${yOf(v)}" r="4" fill="#10B981" stroke="#fff" stroke-width="1.8"><title>${mc.labels[i]}: Dự báo ${v}%</title></circle>` : ""))
      .join("");

    return `
      <div class="chart-container">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
          <defs>
            <linearGradient id="otifAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0EA5E9" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="#0EA5E9" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          ${gridLines}
          ${xLabels}
          <path d="${areaPath}" fill="url(#otifAreaGrad)"/>
          <path d="${makePath(mc.target)}" fill="none" stroke="#64748B" stroke-width="1.8" stroke-dasharray="6,4"/>
          <path d="${makePath(mc.actual)}" fill="none" stroke="#0284C7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${makePath(mc.aiForecast)}" fill="none" stroke="#10B981" stroke-width="3" stroke-dasharray="4,4" stroke-linecap="round"/>
          ${actualDots}
          ${forecastDots}
          <g transform="translate(${lastActual.x - 42}, ${lastActual.y - 30})">
            <rect width="84" height="22" rx="6" fill="#071426"/>
            <text x="42" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="#7DD3FC">OTIF ${lastActual.v}%</text>
          </g>
        </svg>
      </div>
    `;
  }

  function bindDashboardEvents() {
    $("#btnGoWorkflows").addEventListener("click", () => switchView("workflows"));
    $("#btnGoCarriers").addEventListener("click", () => switchView("carriers"));

    $("#btnExportOpsBrief").addEventListener("click", () => {
      const o = getOps();
      openModal(
        "Báo cáo Điều hành Logistics Hàng ngày (AI Tự động tổng hợp)",
        `Mảng: ${o.name} • Ngày xuất: 10/12/2026`,
        `
        <div class="letter-paper">BÁO CÁO ĐIỀU HÀNH LOGISTICS &amp; XNK (DAILY OPS BRIEF)
Đơn vị: ${o.manager} (${o.code})
Tuyến chính: ${o.hub}

1. CHỈ SỐ VẬN HÀNH TRONG NGÀY
- Tổng lô hàng đang theo dõi: ${o.activeShipments} lô hàng.
- Tỷ lệ giao đúng hẹn (OTIF): ${o.otifRate}% (Mục tiêu SLA: ${o.otifTarget}%).
- Chi phí cước lũy kế tháng: ${formatMoneyM(o.freightCostM)} | Rủi ro DEM/DET đang cảnh báo: ${formatMoneyM(o.demDetRiskM)}.
- Giá trị AI Automation đã tiết kiệm: ${formatMoneyM(o.aiSavedMoneyM)} &amp; ${o.aiSavedHours} giờ nghiệp vụ.

2. CÁC SỰ CỐ &amp; ĐIỂM NGHẼN CẦN XỬ LÝ NGAY
${o.risks.map((r, i) => `(${i + 1}) [${r.category}] ${r.title}\n    → Tác động: ${r.impact}`).join("\n")}

3. KIẾN NGHỊ HÀNH ĐỘNG CỦA LOGIAI
- Gửi ngay thư giải trình &amp; phương án xử lý Roll tàu lô SHP-261201 tới VinaTech.
- Yêu cầu Hãng tàu COSCO chỉnh sửa Draft B/L (lệch 120 kg &amp; HS Code) trước 16:00 chiều nay.
- Duyệt giữ khoản chênh lệch 42,8 Triệu trên Debit Note #089 (CMA CGM) chờ xuất Credit Note.</div>
        `,
        `
        <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép báo cáo</button>
        <button class="btn btn-primary" onclick="window.__sendSuccess('Đã gửi Báo cáo Điều hành Logistics tới Ban Giám đốc qua Email & Zalo OA!')">Gửi Ban Giám đốc ngay</button>
        `
      );
    });

    $$(".risk-action-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.type;
        if (type === "delay_email") openDelayCustomerEmail();
        else if (type === "docs") switchView("docs");
        else if (type === "audit") switchView("audit");
        else if (type === "pod") switchView("vision");
        else if (type === "demdet_memo") openDemDetPriorityMemo();
      });
    });

    $$(".quick-car-row").forEach((row) => {
      row.addEventListener("click", () => openCarrierDrawer(row.dataset.carId));
    });
  }

  // ==========================================================================
  // VIEW 2: AI XNK DOCS CROSS-CHECK & SHIPMENT TRACKING
  // ==========================================================================
  function renderDocsTracking() {
    const o = getOps();
    const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId) || DATA.docCheckScenarios[0];

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">AI Rà soát Chứng từ XNK &amp; Tracking Lô hàng</h2>
          <p class="page-subtitle">Tự động đối chiếu chéo Commercial Invoice, Packing List, Draft B/L &amp; bóc tách tin nhắn Zalo Ops hiện trường</p>
        </div>
        <span class="badge badge-info">Chuẩn Hải quan VNACCS / VCIS</span>
      </div>

      <!-- Interactive AI Cross-Check Workbench -->
      <div class="card" style="margin-bottom:20px; border-color:#7DD3FC;">
        <div class="card-header" style="background:linear-gradient(90deg, #F0F9FF, #FFFFFF);">
          <div class="card-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0284C7" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            Demo Trực tiếp: AI Soát lỗi Chứng từ XNK &amp; Cập nhật Tracking Tự động
          </div>
          <div class="tab-pills">
            ${DATA.docCheckScenarios
              .map((s) => `<button class="tab-pill scenario-tab ${s.id === sc.id ? "active" : ""}" data-sc-id="${s.id}">${s.title}</button>`)
              .join("")}
          </div>
        </div>
        <div class="card-body">
          <div class="grid-equal" style="margin-bottom:0;">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;">Đầu vào: Dữ liệu Chứng từ / Zalo Hiện trường</span>
                <span class="badge badge-warning">${sc.time}</span>
              </div>
              <div class="doc-input-box">
                <div style="font-weight:700;margin-bottom:6px;color:#0369A1;">${sc.sender}</div>
                <textarea id="docRawInput" rows="8" style="width:100%;border:none;background:transparent;resize:vertical;font-family:'SF Mono',Menlo,monospace;font-size:12px;color:#0C4A6E;outline:none;line-height:1.55;">${sc.rawText}</textarea>
              </div>
              <div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <span style="font-size:12px;color:#64748B;">* Có thể sửa thử số liệu trên rồi bấm nút chạy AI!</span>
                <button class="btn btn-primary" id="btnAnalyzeDocs">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                  <span>AI Soát lỗi &amp; Cập nhật Tracking</span>
                </button>
              </div>
            </div>

            <div id="aiDocOutput">
              ${
                state.scenarioAnalyzed
                  ? renderParsedDocResult(sc)
                  : `
                <div style="height:100%;min-height:245px;border:1.5px dashed #CBD5E1;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;background:#F8FAFC;">
                  <div style="width:44px;height:44px;border-radius:12px;background:#F0F9FF;color:#0284C7;display:flex;align-items:center;justify-content:center;margin-bottom:10px;">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/></svg>
                  </div>
                  <div style="font-weight:700;color:#0F172A;margin-bottom:4px;">Sẵn sàng đối chiếu chéo Chứng từ bằng AI</div>
                  <div style="font-size:12.5px;color:#64748B;max-width:340px;">Bấm <strong>"AI Soát lỗi &amp; Cập nhật Tracking"</strong> để AI phát hiện lệch Trọng lượng, HS Code, Incoterms hoặc bóc tách tin nhắn Ops hiện trường.</div>
                </div>
              `
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Active Shipments Tracking Table -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Bảng Tracking Lô hàng Thời gian thực — ${o.shortName}</div>
          <span class="badge badge-neutral">5 Chặng: Booking &rarr; Đóng hàng &rarr; Hải quan &rarr; Vận chuyển &rarr; POD</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Số Job / Số Bill</th>
                <th>Khách hàng &amp; Tuyến</th>
                <th>Phương thức &amp; Hãng</th>
                <th>ETD / ETA</th>
                <th>Tiến trình 5 chặng</th>
                <th>AI Chẩn đoán &amp; Hành động</th>
              </tr>
            </thead>
            <tbody>
              ${o.shipments
                .map((s) => {
                  const steps = [1, 2, 3, 4, 5]
                    .map((n) => `<div class="ms-step ${n <= s.stageIndex ? `done ${s.status === "done" ? "ok" : s.status}` : ""}"></div>`)
                    .join("");
                  return `
                  <tr>
                    <td>
                      <div style="font-weight:700;color:#0F172A;">${s.id}</div>
                      <div style="font-size:11.5px;font-family:monospace;color:#0369A1;">${s.blNumber}</div>
                    </td>
                    <td>
                      <div style="font-weight:700;">${s.customer}</div>
                      <div style="font-size:11.5px;color:#64748B;">${s.route}</div>
                    </td>
                    <td>
                      <div style="font-weight:600;">${s.mode}</div>
                      <div style="font-size:11.5px;color:#64748B;">${s.carrier}</div>
                    </td>
                    <td class="tabular" style="font-size:12px;">
                      <div>ETD: <strong>${s.etd}</strong></div>
                      <div>ETA: <strong>${s.eta}</strong></div>
                    </td>
                    <td>
                      <div style="font-size:11.5px;font-weight:700;margin-bottom:5px;color:${s.status === "critical" ? "#DC2626" : s.status === "warning" ? "#B45309" : "#0F172A"};">${s.stageLabel}</div>
                      <div class="milestone-bar">${steps}</div>
                    </td>
                    <td style="max-width:270px;font-size:12px;color:#334155;">${s.aiNote}</td>
                  </tr>
                `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderParsedDocResult(sc) {
    const r = sc.parsedResult;
    const isErr = sc.id === "sc-xnk-docs";
    return `
      <div style="animation:fadeInSlide 0.3s ease;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
          <span class="badge ${isErr ? "badge-danger" : "badge-success"}">${r.docStatus}</span>
          <span style="font-size:11.5px;font-weight:600;color:#0369A1;">${r.savingNote}</span>
        </div>
        <div class="extracted-field" style="background:#ECFDF5;border-color:#A7F3D0;">
          <label style="color:#047857;">Thông tin khớp / đã nhận diện</label>
          <div style="color:#065F46;">${r.matchedFields}</div>
        </div>
        <div class="extracted-field" style="${isErr ? "background:#FEF2F2;border-color:#FECACA;" : ""}">
          <label style="color:${isErr ? "#B91C1C" : "#64748B"};">${isErr ? "Lỗi #1 (Trọng lượng)" : "Cập nhật Seal & Kiểm hóa"}</label>
          <div style="color:${isErr ? "#991B1B" : "#0F172A"};">${r.error1}</div>
        </div>
        <div class="extracted-field" style="${isErr ? "background:#FEF2F2;border-color:#FECACA;" : ""}">
          <label style="color:${isErr ? "#B91C1C" : "#64748B"};">${isErr ? "Lỗi #2 (Mã HS Code)" : "Trạng thái Thông quan"}</label>
          <div style="color:${isErr ? "#991B1B" : "#0F172A"};">${r.error2}</div>
        </div>
        <div class="extracted-field" style="${isErr ? "background:#FFFBEB;border-color:#FDE68A;" : ""}">
          <label style="color:${isErr ? "#B45309" : "#64748B"};">${isErr ? "Lỗi #3 (Điều kiện Incoterms)" : "Dự kiến giao kho (ETA)"}</label>
          <div style="color:${isErr ? "#92400E" : "#0F172A"};">${r.error3}</div>
        </div>
        <div style="padding:10px 12px;border-radius:8px;background:#F0F9FF;border:1px solid #BAE6FD;font-size:12px;color:#0C4A6E;">
          <strong>Hành động tự động hóa đã kích hoạt:</strong>
          <ul style="margin:4px 0 0 18px;">
            ${r.autoActions.map((a) => `<li>${a}</li>`).join("")}
          </ul>
        </div>
      </div>
    `;
  }

  function bindDocsEvents() {
    $$(".scenario-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedScenarioId = btn.dataset.scId;
        state.scenarioAnalyzed = false;
        renderView();
      });
    });

    $("#btnAnalyzeDocs").addEventListener("click", () => {
      const out = $("#aiDocOutput");
      out.innerHTML = `<div class="ai-scanning-box">🤖 Docs Cross-Check AI đang đối chiếu từng trường Trọng lượng, HS Code, Incoterms &amp; Tracking...</div>`;

      setTimeout(() => {
        state.scenarioAnalyzed = true;
        const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId);
        DATA.liveActivityFeed.unshift({
          time: "Vừa xong",
          agent: "Docs AI Agent",
          text: `Hoàn tất xử lý "${sc.title}" → Cập nhật trạng thái Tracking & tạo thông báo tự động.`,
          type: sc.id === "sc-xnk-docs" ? "warning" : "success"
        });
        renderView();
        showToast("AI đã hoàn tất rà soát chứng từ &amp; cập nhật Tracking tự động!", "success");
      }, 950);
    });
  }

  // ==========================================================================
  // VIEW 3: AI FREIGHT & DEBIT NOTE AUDIT
  // ==========================================================================
  function renderFreightAudit() {
    const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId) || DATA.debitNotes[0];
    const isAudited = state.auditedDnIds.has(dn.id);
    const isApproved = state.approvedDnIds.has(dn.id);

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">AI Kiểm soát Bảng giá Cước &amp; Đối soát Debit Note</h2>
          <p class="page-subtitle">Tự động đối chiếu hóa đơn/Debit Note của Hãng tàu &amp; Nhà xe với Rate Card hợp đồng để chặn phụ phí trùng và lỗi DEM/DET</p>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:20px;">
        ${DATA.debitNotes
          .map((r) => {
            const active = r.id === dn.id;
            const audited = state.auditedDnIds.has(r.id);
            return `
            <div class="card dn-select-card" data-dn-id="${r.id}" style="cursor:pointer;padding:16px 18px;border:${active ? "2px solid #0284C7" : "1px solid #E2E8F0"};background:${active ? "#F0F9FF" : "#fff"};">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11.5px;font-weight:700;color:#64748B;">${r.id} &bull; ${r.submittedDate}</span>
                ${
                  state.approvedDnIds.has(r.id)
                    ? '<span class="badge badge-success">Đã chốt duyệt</span>'
                    : audited
                    ? '<span class="badge badge-danger">Phát hiện lệch</span>'
                    : '<span class="badge badge-warning">Chờ AI đối soát</span>'
                }
              </div>
              <div style="font-weight:800;font-size:14px;color:#0F172A;margin-bottom:2px;">${r.code}</div>
              <div style="font-size:12.5px;color:#475569;margin-bottom:10px;">${r.vendor}</div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid #E2E8F0;padding-top:8px;">
                <span style="font-size:11.5px;color:#64748B;">NCC đề nghị thanh toán:</span>
                <strong class="tabular" style="font-size:16px;color:#0F172A;">${formatMoneyM(r.billedAmountM)}</strong>
              </div>
            </div>
          `;
          })
          .join("")}
      </div>

      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <div class="card-title">${dn.code} — ${dn.vendor}</div>
            <div style="font-size:12px;color:#64748B;margin-top:2px;">Lô hàng: ${dn.shipment} &bull; Ngày nhận: ${dn.submittedDate}</div>
          </div>
          <div>
            ${
              !isAudited
                ? `<button class="btn btn-primary" id="btnRunDnAudit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                    <span>Chạy AI Đối soát Rate Card Tự động</span>
                   </button>`
                : !isApproved
                ? `<button class="btn btn-dark" id="btnApproveDn">
                    &#10003; Chốt duyệt ${formatMoneyM(dn.aiVerifiedAmountM)} &amp; Gửi Yêu cầu điều chỉnh
                   </button>`
                : `<span class="badge badge-success" style="font-size:13px;padding:6px 12px;">&#10003; Đã phê duyệt thanh toán ${formatMoneyM(dn.aiVerifiedAmountM)}</span>`
            }
          </div>
        </div>

        <div class="card-body" id="dnAuditBody">
          ${
            isAudited
              ? `
            <div class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0,1fr)); margin-bottom:18px;">
              <div class="kpi-card" style="background:#F8FAFC;">
                <div class="kpi-label">Tổng tiền NCC lập trên Debit Note</div>
                <div class="kpi-value tabular">${formatMoneyM(dn.billedAmountM)}</div>
              </div>
              <div class="kpi-card" style="background:#ECFDF5;border-color:#A7F3D0;">
                <div class="kpi-label" style="color:#065F46;">Giá trị AI Xác nhận đúng Rate Card</div>
                <div class="kpi-value tabular" style="color:#047857;">${formatMoneyM(dn.aiVerifiedAmountM)}</div>
              </div>
              <div class="kpi-card" style="background:${dn.discrepancyM > 0 ? "#FEF2F2" : "#F8FAFC"};border-color:${dn.discrepancyM > 0 ? "#FECACA" : "#E2E8F0"};">
                <div class="kpi-label" style="color:${dn.discrepancyM > 0 ? "#991B1B" : "#475569"};">Phát hiện tính thừa / Đề nghị xuất Credit Note</div>
                <div class="kpi-value tabular" style="color:${dn.discrepancyM > 0 ? "#DC2626" : "#059669"};">${dn.discrepancyM > 0 ? "-" + formatMoneyM(dn.discrepancyM) : "0 đ (Khớp 100%)"}</div>
              </div>
            </div>
          `
              : `
            <div style="padding:14px 16px;background:#F0F9FF;border:1px dashed #0284C7;border-radius:10px;margin-bottom:16px;font-size:13px;color:#0C4A6E;">
              <strong>Hồ sơ đang chờ kiểm toán cước:</strong> Bấm <strong>"Chạy AI Đối soát Rate Card Tự động"</strong> để AI so sánh từng khoản cước biển, Local Charges (THC/CIC/D.O) và ngày Free Time DEM/DET theo hợp đồng.
            </div>
          `
          }

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã phí</th>
                  <th>Khoản mục Cước &amp; Phụ phí</th>
                  <th>SL</th>
                  <th>Đơn giá HĐ</th>
                  <th>Đơn giá NCC ghi</th>
                  <th>Chênh lệch</th>
                  <th>Kết luận đối soát AI</th>
                </tr>
              </thead>
              <tbody>
                ${dn.items
                  .map((it) => {
                    const rowBg =
                      isAudited && it.severity === "high"
                        ? "background:#FFF5F5;"
                        : isAudited && it.severity === "medium"
                        ? "background:#FFFDF0;"
                        : "";
                    return `
                    <tr style="${rowBg}">
                      <td style="font-weight:700;font-family:monospace;">${it.feeCode}</td>
                      <td style="font-weight:600;max-width:230px;">${it.desc}</td>
                      <td class="tabular">${it.qty} ${it.unit}</td>
                      <td class="tabular">${it.contractRateM.toLocaleString("vi-VN")} Tr</td>
                      <td class="tabular"><strong>${it.billedRateM.toLocaleString("vi-VN")} Tr</strong></td>
                      <td class="tabular">
                        ${
                          isAudited
                            ? it.diffM > 0
                              ? `<strong style="color:#DC2626;">-${it.diffM.toLocaleString("vi-VN")} Tr</strong>`
                              : `<span style="color:#059669;font-weight:700;">0 đ</span>`
                            : `<span style="color:#94A3B8;">—</span>`
                        }
                      </td>
                      <td style="max-width:270px;font-size:12px;">
                        ${
                          isAudited
                            ? it.severity === "ok"
                              ? `<span style="color:#047857;font-weight:600;">&#10003; ${it.issue}</span>`
                              : `<span style="color:#B91C1C;font-weight:600;">&#9888; ${it.issue}</span>`
                            : `<span style="color:#64748B;">Đang chờ đối soát Rate Card...</span>`
                        }
                      </td>
                    </tr>
                  `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function bindAuditEvents() {
    $$(".dn-select-card").forEach((card) => {
      card.addEventListener("click", () => {
        state.selectedDnId = card.dataset.dnId;
        renderView();
      });
    });

    const auditBtn = $("#btnRunDnAudit");
    if (auditBtn) {
      auditBtn.addEventListener("click", () => {
        const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId);
        $("#dnAuditBody").innerHTML = `
          <div class="ai-scanning-box" style="padding:36px;">
            🤖 Freight Audit AI Agent đang đọc Debit Note, đối chiếu Rate Card hợp đồng, phụ phí Local Charges &amp; lịch Free Time DEM/DET...
          </div>
        `;
        setTimeout(() => {
          state.auditedDnIds.add(dn.id);
          DATA.liveActivityFeed.unshift({
            time: "Vừa xong",
            agent: "Freight Audit AI",
            text: `Đối soát xong ${dn.id} (${dn.vendor}): Phát hiện tính vượt ${formatMoneyM(dn.discrepancyM)} → Khoanh đỏ yêu cầu điều chỉnh.`,
            type: "warning"
          });
          renderView();
          showToast(`AI đối soát xong ${dn.id} — Phát hiện tính thừa <strong>${formatMoneyM(dn.discrepancyM)}</strong>!`, "danger");
        }, 1050);
      });
    }

    const approveBtn = $("#btnApproveDn");
    if (approveBtn) {
      approveBtn.addEventListener("click", () => {
        const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId);
        state.approvedDnIds.add(dn.id);
        openModal(
          `Biên bản Yêu cầu Điều chỉnh Debit Note (${dn.id})`,
          `Gửi tới: ${dn.vendor} • Tạo tự động bởi LogiAI Freight Audit`,
          `
          <div class="letter-paper">CHỦ ĐỀ: YÊU CẦU RÀ SOÁT &amp; ĐIỀU CHỈNH DEBIT NOTE ${dn.id} — LÔ ${dn.shipment}

Kính gửi Bộ phận Kế toán &amp; Sales — ${dn.vendor},

Sau khi hệ thống đối chiếu tự động Debit Note ${dn.id} với Biểu giá hợp đồng Quý IV/2026 (Rate Card), chúng tôi xác nhận như sau:

1. Tổng tiền đề nghị trên Debit Note: ${formatMoneyM(dn.billedAmountM)}
2. Giá trị khớp hợp đồng đủ điều kiện thanh toán: ${formatMoneyM(dn.aiVerifiedAmountM)}
3. Khoản chênh lệch đề nghị xuất Credit Note giảm trừ: ${formatMoneyM(dn.discrepancyM)}

CHI TIẾT CÁC KHOẢN MỤC CHÊNH LỆCH:
${dn.items
  .filter((i) => i.diffM > 0)
  .map((i, idx) => `${idx + 1}. [${i.feeCode}] ${i.desc}\n   - Giảm trừ đề nghị: ${i.diffM} Triệu VNĐ\n   - Lý do: ${i.issue}`)
  .join("\n")}

Kính đề nghị Quý đối tác kiểm tra và phát hành lại Debit Note điều chỉnh để Phòng Kế toán hoàn tất thanh toán đúng hạn.

Trân trọng,
Phòng Pricing &amp; Kế toán Cước — LogiAI Logistics</div>
          `,
          `
          <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép Email</button>
          <button class="btn btn-primary" onclick="window.__sendSuccess('Đã gửi Email yêu cầu điều chỉnh Debit Note tới ${dn.vendor} & CC Kế toán!')">Gửi Nhà cung cấp ngay</button>
          `
        );
        renderView();
      });
    }
  }

  // ==========================================================================
  // VIEW 4: CARRIER & TRUCKING VENDOR SCORECARD
  // ==========================================================================
  function renderCarriers() {
    const filtered = DATA.carriers.filter((c) => {
      const matchSearch =
        c.name.toLowerCase().includes(state.carrierSearch.toLowerCase()) ||
        c.category.toLowerCase().includes(state.carrierSearch.toLowerCase()) ||
        c.routes.toLowerCase().includes(state.carrierSearch.toLowerCase());
      if (!matchSearch) return false;
      if (state.carrierFilter === "risk") return c.status === "warning" || c.status === "critical";
      if (state.carrierFilter === "good") return c.status === "excellent" || c.status === "good";
      return true;
    });

    const totalSpend = DATA.carriers.reduce((s, c) => s + c.monthlySpendM, 0);
    const avgScore = Math.round(DATA.carriers.reduce((s, c) => s + c.aiScore, 0) / DATA.carriers.length);
    const riskCount = DATA.carriers.filter((c) => c.status === "warning" || c.status === "critical").length;

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Đánh giá Hãng tàu, Nhà xe &amp; Đối tác 3PL (AI Scorecard)</h2>
          <p class="page-subtitle">AI tự động chấm điểm định kỳ theo 4 trụ cột: OTIF đúng hẹn, An toàn hàng hóa (Claim-free), Giá cước &amp; Chứng từ</p>
        </div>
        <div class="filter-bar">
          <input type="text" class="search-input" id="carSearchInput" placeholder="Tìm hãng tàu, nhà xe, tuyến..." value="${state.carrierSearch}" />
          <div class="tab-pills">
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "all" ? "active" : ""}" data-filter="all">Tất cả (${DATA.carriers.length})</button>
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "risk" ? "active" : ""}" data-filter="risk">Cảnh báo (${riskCount})</button>
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "good" ? "active" : ""}" data-filter="good">Đạt chuẩn</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0,1fr));">
        <div class="kpi-card">
          <div class="kpi-label">Tổng chi phí cước tháng đang quản lý</div>
          <div class="kpi-value tabular" style="margin-top:6px;">${formatMoneyM(totalSpend)}</div>
          <div class="kpi-meta">Phân bổ qua ${DATA.carriers.length} Hãng tàu, Nhà xe &amp; Kho 3PL</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Điểm năng lực AI trung bình</div>
          <div class="kpi-value tabular" style="margin-top:6px;color:#059669;">${avgScore} / 100</div>
          <div class="kpi-meta">Cập nhật tự động từ Tracking, POD &amp; Debit Note</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Đối tác cần đánh giá lại SLA</div>
          <div class="kpi-value tabular" style="margin-top:6px;color:#DC2626;">${riskCount} đối tác</div>
          <div class="kpi-meta">Hoàng Long Trucking (POD/Trễ) &amp; Maersk (Roll tàu)</div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Đối tác Vận chuyển</th>
                <th>Chi phí tháng</th>
                <th>Đúng hẹn (OTIF)</th>
                <th>OTIF / An toàn / Giá</th>
                <th>Claim mở</th>
                <th>AI Score</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map(
                  (c) => `
                <tr>
                  <td>
                    <div style="font-weight:700;color:#0F172A;cursor:pointer;" class="open-car-drawer" data-car-id="${c.id}">${c.name}</div>
                    <div style="font-size:11.5px;color:#64748B;">${c.category} &bull; ${c.code}</div>
                  </td>
                  <td class="tabular">
                    <div style="font-weight:700;">${formatMoneyM(c.monthlySpendM)}</div>
                    <div style="font-size:11.5px;color:#64748B;">${c.shipmentsMonth} lô / chuyến</div>
                  </td>
                  <td class="tabular">
                    <strong>${c.onTimeTrips}/${c.totalTrips}</strong> (${c.otifScore}%)
                    <div class="progress-track" style="width:76px;margin-top:4px;height:6px;">
                      <div class="progress-fill ${c.otifScore < 75 ? "danger" : c.otifScore < 88 ? "warning" : "success"}" style="width:${c.otifScore}%"></div>
                    </div>
                  </td>
                  <td class="tabular" style="font-size:12px;">
                    OTIF <strong>${c.otifScore}</strong> &bull; AT <strong>${c.claimFreeScore}</strong> &bull; Giá <strong>${c.priceScore}</strong>
                  </td>
                  <td class="tabular">
                    ${c.openClaims > 0 ? `<span class="badge badge-danger">${c.openClaims} vụ</span>` : `<span class="badge badge-success">0</span>`}
                  </td>
                  <td>
                    <span class="score-pill ${c.aiScore >= 85 ? "score-high" : c.aiScore >= 72 ? "score-mid" : "score-low"}">${c.aiScore}</span>
                  </td>
                  <td>${statusBadge(c.status, c.statusText)}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-outline open-car-drawer" data-car-id="${c.id}">Hồ sơ</button>
                      ${
                        c.aiScore < 78
                          ? `<button class="btn btn-sm btn-soft-danger sla-warn-btn" data-car-id="${c.id}">Nhắc SLA AI</button>`
                          : ""
                      }
                    </div>
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindCarrierEvents() {
    $("#carSearchInput").addEventListener("input", (e) => {
      state.carrierSearch = e.target.value;
      renderView();
      const inp = $("#carSearchInput");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });

    $$(".car-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.carrierFilter = btn.dataset.filter;
        renderView();
      });
    });

    $$(".open-car-drawer").forEach((el) => {
      el.addEventListener("click", () => openCarrierDrawer(el.dataset.carId));
    });

    $$(".sla-warn-btn").forEach((el) => {
      el.addEventListener("click", () => {
        const car = DATA.carriers.find((c) => c.id === el.dataset.carId);
        if (car) openCarrierSlaEmail(car);
      });
    });
  }

  function openCarrierDrawer(carId) {
    const c = DATA.carriers.find((x) => x.id === carId);
    if (!c) return;

    $("#drawerTitle").textContent = c.name;
    $("#drawerSub").textContent = `${c.category} • Tuyến: ${c.routes}`;

    const pts = c.otifTrend
      .map((v, i) => `${(i / (c.otifTrend.length - 1)) * 420},${84 - ((v - 50) / 50) * 70}`)
      .join(" ");
    const targetY = 84 - ((90 - 50) / 50) * 70;

    $("#drawerBody").innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;background:#F8FAFC;padding:14px 16px;border-radius:12px;border:1px solid #E2E8F0;margin-bottom:16px;">
        <div>
          <div style="font-size:12px;color:#64748B;font-weight:600;">ĐIỂM NĂNG LỰC AI TỔNG HỢP</div>
          <div style="font-size:28px;font-weight:800;color:${c.aiScore >= 85 ? "#059669" : c.aiScore >= 72 ? "#D97706" : "#DC2626"};">${c.aiScore} <span style="font-size:14px;color:#64748B;">/ 100</span></div>
        </div>
        ${statusBadge(c.status, c.statusText)}
      </div>

      <div style="background:#F0F9FF;border:1px solid #BAE6FD;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px;color:#0C4A6E;">
        <strong>🤖 Chẩn đoán tự động của AI:</strong><br/>${c.aiDiagnosis}
      </div>

      <div style="font-weight:700;font-size:13px;margin-bottom:10px;">4 Trụ cột Đánh giá Đối tác Vận tải</div>
      ${[
        { label: "Giao hàng đúng hẹn (OTIF)", val: c.otifScore },
        { label: "An toàn hàng hóa (Claim-free)", val: c.claimFreeScore },
        { label: "Cạnh tranh & Ổn định Giá cước", val: c.priceScore },
        { label: "Chất lượng Chứng từ & POD", val: c.docsScore }
      ]
        .map(
          (m) => `
        <div style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
            <span>${m.label}</span>
            <strong class="tabular">${m.val}/100</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${m.val >= 85 ? "success" : m.val >= 72 ? "warning" : "danger"}" style="width:${m.val}%"></div>
          </div>
        </div>
      `
        )
        .join("")}

      <div style="font-weight:700;font-size:13px;margin:18px 0 8px;">Xu hướng OTIF 9 tuần gần nhất (Ngưỡng SLA 90%)</div>
      <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px;">
        <svg viewBox="0 0 430 92" style="width:100%;height:auto;">
          <line x1="0" y1="${targetY}" x2="420" y2="${targetY}" stroke="#94A3B8" stroke-dasharray="5,4" stroke-width="1.5"/>
          <text x="418" y="${targetY - 4}" text-anchor="end" font-size="10" fill="#64748B">SLA: 90%</text>
          <polyline fill="none" stroke="${c.aiScore < 75 ? "#DC2626" : "#0284C7"}" stroke-width="3" points="${pts}"/>
        </svg>
      </div>

      <div style="margin-top:16px;font-size:12.5px;color:#475569;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><strong>Đầu mối phụ trách:</strong><br/>${c.contactName}</div>
        <div><strong>Liên hệ:</strong><br/>${c.phone} &bull; ${c.email}</div>
      </div>
    `;

    $("#drawerFooter").innerHTML = `
      <button class="btn btn-outline" id="btnCloseDrawerFooter">Đóng</button>
      <button class="btn btn-primary" id="btnDraftSlaDrawer">🤖 AI Soạn Email Trao đổi SLA</button>
    `;

    $("#btnCloseDrawerFooter").addEventListener("click", closeDrawer);
    $("#btnDraftSlaDrawer").addEventListener("click", () => {
      closeDrawer();
      openCarrierSlaEmail(c);
    });

    $("#carrierDrawer").classList.add("open");
  }

  function closeDrawer() {
    $("#carrierDrawer").classList.remove("open");
  }

  // ==========================================================================
  // VIEW 5: VISION AI (POD / CONTAINER / WAREHOUSE) & CLAIMS
  // ==========================================================================
  function renderVisionClaims() {
    const filtered = DATA.claimsList.filter((c) => (state.claimFilter === "all" ? true : c.status === state.claimFilter));

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Vision AI Hiện trường (POD, Số Container/Seal) &amp; Quản lý Claims</h2>
          <p class="page-subtitle">Tự động đọc phiếu giao nhận POD ký tay, quét số Container/Seal tại cổng cảng và mở phiếu khiếu nại khi phát hiện thiếu/móp hàng</p>
        </div>
        <button class="btn btn-primary" id="btnRescanVision">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
          <span>Quét lại ảnh POD &amp; Camera kho</span>
        </button>
      </div>

      <div class="grid-3" style="margin-bottom:20px;">
        ${DATA.visionFeeds
          .map(
            (v) => `
          <div class="card" style="padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="font-size:12.5px;color:#0F172A;">${v.name}</strong>
              ${v.status === "alert" ? `<span class="badge badge-danger">Phát hiện lỗi</span>` : `<span class="badge badge-success">Khớp 100%</span>`}
            </div>
            <div class="camera-frame">
              <div class="camera-grid-overlay"></div>
              <div class="camera-rec"><span class="rec-dot"></span> LOGIAI VISION &bull; OCR + DETECT</div>
              ${v.zones
                .map(
                  (z) => `
                <div class="camera-box ${z.ok ? "" : "violation"}" style="left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%;">
                  <span class="camera-box-tag">${z.label}</span>
                </div>
              `
                )
                .join("")}
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:4px;">
              <span><strong>${v.metricLeft}</strong></span>
              <span style="color:${v.status === "alert" ? "#DC2626" : "#059669"};font-weight:700;">${v.metricRight}</span>
            </div>
            <div style="font-size:11.5px;color:${v.status === "alert" ? "#B91C1C" : "#64748B"};font-weight:${v.status === "alert" ? "600" : "400"};">
              ${v.lastAlert}
            </div>
          </div>
        `
          )
          .join("")}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Danh sách Phiếu Sự cố &amp; Khiếu nại (Claims / POD Discrepancy)</div>
          <div class="tab-pills">
            <button class="tab-pill claim-filter-btn ${state.claimFilter === "all" ? "active" : ""}" data-filter="all">Tất cả (${DATA.claimsList.length})</button>
            <button class="tab-pill claim-filter-btn ${state.claimFilter === "open" ? "active" : ""}" data-filter="open">Mới mở</button>
            <button class="tab-pill claim-filter-btn ${state.claimFilter === "closed" ? "active" : ""}" data-filter="closed">Đã xử lý</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã Claim</th>
                <th>Lô hàng / Chuyến xe</th>
                <th>Đối tác chịu trách nhiệm</th>
                <th>Phân loại</th>
                <th>Mô tả sự cố</th>
                <th>Giá trị ảnh hưởng</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map(
                  (c) => `
                <tr>
                  <td style="font-weight:700;font-family:monospace;">${c.id}</td>
                  <td>
                    <div style="font-weight:600;">${c.shipment}</div>
                    <div style="font-size:11.5px;color:#64748B;">${c.date}</div>
                  </td>
                  <td style="font-weight:600;">${c.vendor}</td>
                  <td>${statusBadge(c.severity, c.type)}</td>
                  <td style="max-width:250px;font-size:12px;">${c.desc}</td>
                  <td class="tabular" style="font-weight:700;color:#B91C1C;">${c.valueM}</td>
                  <td>${statusBadge(c.status, c.status === "open" ? "Cần xử lý gấp" : c.status === "in_progress" ? "Đang khiếu nại" : "Đã chốt đền bù")}</td>
                  <td>
                    ${
                      c.status !== "closed"
                        ? `<button class="btn btn-sm btn-outline close-claim-btn" data-claim-id="${c.id}">&#10003; Đóng Claim</button>`
                        : `<span style="color:#059669;font-size:12px;font-weight:600;">Hoàn tất</span>`
                    }
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindVisionEvents() {
    $("#btnRescanVision").addEventListener("click", () => {
      showToast("Vision AI đang quét 41 ảnh POD Zalo &amp; 3 camera cửa xuất kho...", "info");
      setTimeout(() => {
        showToast("Quét hoàn tất: 40/41 POD khớp 100%, số Container SITU 904218-4 &amp; Seal HQ-889201 hợp lệ.", "success");
      }, 950);
    });

    $$(".claim-filter-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.claimFilter = b.dataset.filter;
        renderView();
      });
    });

    $$(".close-claim-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const item = DATA.claimsList.find((x) => x.id === b.dataset.claimId);
        if (item) {
          item.status = "closed";
          renderView();
          showToast(`Đã xác nhận xử lý và đóng hồ sơ <strong>${item.id}</strong>!`, "success");
        }
      });
    });
  }

  // ==========================================================================
  // VIEW 6: AI AUTOMATION STUDIO
  // ==========================================================================
  function renderWorkflows() {
    const activeCount = DATA.workflows.filter((w) => w.active).length;
    const totalRuns = DATA.workflows.reduce((s, w) => s + w.runsToday, 0);

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">AI Automation Studio (Quy trình Tự động hóa Logistics &amp; XNK)</h2>
          <p class="page-subtitle">Quản trị tập trung các AI Agent kết nối Email Chứng từ, Zalo Ops/Tài xế, Tracking Hãng tàu và Kế toán Cước 24/7</p>
        </div>
        <div style="display:flex;gap:10px;align-items:center;">
          <span class="badge badge-success">${activeCount}/${DATA.workflows.length} Workflows đang bật</span>
          <span class="badge badge-info">${totalRuns} lượt chạy hôm nay</span>
        </div>
      </div>

      ${DATA.workflows
        .map(
          (wf) => `
        <div class="wf-card">
          <div class="wf-header">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                <span class="badge badge-info">${wf.category}</span>
                <span class="badge badge-neutral">Tiết kiệm: ${wf.timeSaved}</span>
                <span style="font-size:12px;color:#64748B;">Hôm nay: <strong>${wf.runsToday}</strong> lượt</span>
              </div>
              <div style="font-size:15.5px;font-weight:800;color:#0F172A;">${wf.name}</div>
              <div style="font-size:12.5px;color:#64748B;margin-top:2px;"><strong>Trigger:</strong> ${wf.trigger}</div>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
              <label class="switch" title="Bật / Tắt Workflow">
                <input type="checkbox" class="wf-toggle" data-wf-id="${wf.id}" ${wf.active ? "checked" : ""}/>
                <span class="slider"></span>
              </label>
              <button class="btn btn-primary btn-sm wf-run-btn" data-wf-id="${wf.id}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                <span>Chạy thử (Test Run)</span>
              </button>
            </div>
          </div>

          <div class="wf-pipeline">
            ${wf.nodes
              .map(
                (n, idx) => `
              <div class="wf-node" id="node-${wf.id}-${idx}">
                <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:3px;">Bước ${idx + 1}</div>
                <div style="font-size:13.5px;font-weight:700;color:#0F172A;">${n.label}</div>
                <div style="font-size:11.5px;color:#475569;margin-top:2px;">${n.sub}</div>
              </div>
              ${idx < wf.nodes.length - 1 ? '<div class="wf-arrow">&rarr;</div>' : ""}
            `
              )
              .join("")}
          </div>

          <div class="wf-log-console" id="log-${wf.id}"></div>
        </div>
      `
        )
        .join("")}
    `;
  }

  function bindWorkflowEvents() {
    $$(".wf-toggle").forEach((chk) => {
      chk.addEventListener("change", () => {
        const wf = DATA.workflows.find((w) => w.id === chk.dataset.wfId);
        if (!wf) return;
        wf.active = chk.checked;
        updateActiveAgentsCounter();
        showToast(`${wf.active ? "Đã BẬT" : "Đã TẠM DỪNG"} workflow: <strong>${wf.category}</strong>`, wf.active ? "success" : "info");
      });
    });

    $$(".wf-run-btn").forEach((btn) => {
      btn.addEventListener("click", () => runWorkflowDemo(btn.dataset.wfId, btn));
    });
  }

  function runWorkflowDemo(wfId, btn) {
    const wf = DATA.workflows.find((w) => w.id === wfId);
    if (!wf) return;

    const consoleEl = $(`#log-${wfId}`);
    consoleEl.classList.add("visible");
    consoleEl.innerHTML = `<div class="wf-log-line" style="color:#94A3B8;">&gt; Khởi chạy mô phỏng Pipeline: ${wf.name}...</div>`;

    btn.disabled = true;
    btn.style.opacity = "0.7";

    wf.nodes.forEach((_, idx) => {
      const nodeEl = $(`#node-${wfId}-${idx}`);
      if (nodeEl) nodeEl.classList.remove("running", "completed");
    });

    wf.nodes.forEach((_, idx) => {
      setTimeout(() => {
        const nodeEl = $(`#node-${wfId}-${idx}`);
        if (nodeEl) nodeEl.classList.add("running");

        setTimeout(() => {
          if (nodeEl) {
            nodeEl.classList.remove("running");
            nodeEl.classList.add("completed");
          }
          const logText = wf.sampleLogs[idx] || wf.sampleLogs[wf.sampleLogs.length - 1];
          if (logText) {
            const line = document.createElement("div");
            line.className = `wf-log-line ${logText.includes("CẢNH BÁO") || logText.includes("SỰ CỐ") ? "warn" : "ok"}`;
            line.textContent = logText;
            consoleEl.appendChild(line);
          }

          if (idx === wf.nodes.length - 1) {
            wf.runsToday += 1;
            btn.disabled = false;
            btn.style.opacity = "1";
            const doneLine = document.createElement("div");
            doneLine.className = "wf-log-line ok";
            doneLine.innerHTML = `<strong>&#10003; Pipeline hoàn tất trong 2.3 giây (Tiết kiệm ${wf.timeSaved}).</strong>`;
            consoleEl.appendChild(doneLine);
            showToast(`Chạy thử thành công: <strong>${wf.category} AI Agent</strong>`, "success");
          }
        }, 460);
      }, idx * 600);
    });
  }

  // ==========================================================================
  // LIVE AI SIMULATION
  // ==========================================================================
  function runLiveSimulation() {
    if (state.simRunning) return;
    state.simRunning = true;
    const btn = $("#btnRunLiveSim");
    btn.innerHTML = `<span>⏳ AI Agents đang chạy...</span>`;

    const steps = [
      { delay: 350, agent: "Email Docs AI", text: "Vừa nhận 4 bộ chứng từ PDF từ khách hàng xuất khẩu → Đang chạy đối chiếu chéo Invoice/PL/BL.", type: "info" },
      { delay: 1500, agent: "DEM/DET Guard AI", text: "Xác nhận xe Minh Phát (15C-339.12) đã Gate-out 3 cont lô IMP-261202 → Tiết kiệm 34 Triệu phí lưu bãi!", type: "success" },
      { delay: 2700, agent: "Freight Audit AI", text: "Phát hiện trùng phụ phí CIC trên Debit Note #089 → Đã tự động giữ lệnh chi 42,8 Triệu VNĐ.", type: "warning" },
      { delay: 3900, agent: "CSKH Pre-Alert AI", text: "Đã cập nhật OTIF toàn hệ thống (+0.3%) &amp; gửi 6 email Pre-Alert kèm Tracking Link cho khách hàng!", type: "success" }
    ];

    steps.forEach((st, idx) => {
      setTimeout(() => {
        DATA.liveActivityFeed.unshift({ time: "Live", agent: st.agent, text: st.text, type: st.type });
        showToast(`<strong>${st.agent}:</strong> ${st.text}`, st.type === "warning" ? "info" : st.type);

        if (idx === 1) {
          const o = getOps();
          o.aiSavedMoneyM = Number((o.aiSavedMoneyM + 34).toFixed(1));
          o.aiSavedHours += 6;
        }
        if (state.currentView === "dashboard") renderView();

        if (idx === steps.length - 1) {
          state.simRunning = false;
          btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>Chạy mô phỏng AI Live</span>`;
        }
      }, st.delay);
    });
  }

  // ==========================================================================
  // MODALS: CSKH DELAY EMAIL / DEM-DET MEMO / CARRIER SLA WARNING
  // ==========================================================================
  function openDelayCustomerEmail() {
    openModal(
      "AI Soạn Email Thông báo Roll tàu & Phương án Xử lý gửi Khách hàng",
      "Lô SHP-261201 (MAEU904821772) • Gửi tới: Công ty Điện tử VinaTech Bắc Ninh",
      `
      <div class="letter-paper">CHỦ ĐỀ: [CẬP NHẬT KHẨN] Điều chỉnh lịch tàu lô hàng SHP-261201 (Hải Phòng → Los Angeles) &amp; Phương án tối ưu

Kính gửi Anh/Chị Bộ phận Xuất nhập khẩu — Công ty Điện tử VinaTech Bắc Ninh,

Hệ thống theo dõi lịch tàu tự động LogiAI vừa nhận thông báo cập nhật từ Hãng tàu Maersk Line về lịch trình tàu mẹ Maersk Stralsund (lô 2×40'HC, số Bill MAEU904821772):

1. THAY ĐỔI LỊCH TRÌNH:
   - ETD cũ: 12/12/2026  →  ETD mới: 14/12/2026 (chậm 48 giờ do tắc nghẽn cảng trung chuyển Singapore).
   - ETA dự kiến tại Los Angeles: 06/01/2027.

2. PHƯƠNG ÁN HỖ TRỢ ĐỀ XUẤT TỪ ĐỘI OPS:
   - Phương án A (Tối ưu chi phí): Giữ nguyên 2 cont trên chuyến 14/12, chúng tôi đã liên hệ đại lý tại Mỹ xin ưu tiên đặt lại slot nhận hàng tại kho Amazon LAX (tránh phạt trễ lịch 1.800 USD).
   - Phương án B (Hàng gấp): Tách riêng 200 kg mã linh kiện cần sản xuất ngay để chuyển Air Freight chuyến Nội Bài → LAX ngày 12/12 (ETA 14/12).

Kính mong Anh/Chị phản hồi phương án mong muốn trước 15:00 hôm nay để đội ngũ Ops triển khai ngay.

Trân trọng,
Phòng Điều phối Xuất khẩu — LogiAI Logistics</div>
      `,
      `
      <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép Email</button>
      <button class="btn btn-primary" onclick="window.__sendSuccess('Đã gửi Email cập nhật lịch tàu & phương án xử lý tới VinaTech!')">Duyệt &amp; Gửi Khách hàng ngay</button>
      `
    );
  }

  function openDemDetPriorityMemo() {
    openModal(
      "Lệnh Ưu tiên Giải phóng Container Tránh Phí DEM/DET",
      "Lô IMP-261202 (3×40'HC tại Cảng Nam Đình Vũ) • Còn 36 giờ Free Time",
      `
      <div class="letter-paper">LỆNH ĐIỀU PHỐI ƯU TIÊN — PHÒNG NGỪA PHÍ LƯU BÃI (DEM/DET)
Lô hàng: IMP-261202 (SITC26129081) — Khách hàng: VinaTech Bắc Ninh
Cảng hạ bãi: Cảng Nam Đình Vũ, Hải Phòng | Số lượng: 3×40'HC

1. CẢNH BÁO THỜI HẠN:
   - Ngày tàu cập (ATA): 09/12/2026 | Hạn cuối miễn phí lưu bãi: 12/12/2026 (còn 36 giờ).
   - Chi phí phát sinh nếu trễ: 11,5 Triệu VNĐ/ngày (34 Triệu/3 ngày).

2. PHÂN CÔNG THỰC THI TỰ ĐỘNG:
   - Bộ phận Hải quan: Ưu tiên hoàn tất nộp thuế &amp; lấy lệnh D/O điện tử trước 11:30 hôm nay.
   - Điều độ Đội xe: Đã giữ 03 xe đầu kéo của Nhà xe Minh Phát (cách cảng 6 km), sẵn sàng vào cảng lúc 13:30.
   - Kho khách hàng: Đã thông báo lịch dự kiến hạ hàng lúc 16:45 chiều nay.</div>
      `,
      `
      <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép Lệnh</button>
      <button class="btn btn-primary" onclick="window.__sendSuccess('Đã bắn Lệnh ưu tiên giải phóng 3 container tới nhóm Zalo Ops Hải Phòng & Nhà xe Minh Phát!')">Bắn lệnh Zalo Ops ngay</button>
      `
    );
  }

  function openCarrierSlaEmail(c) {
    openModal(
      `AI Soạn Email Đánh giá & Nhắc nhở SLA Đối tác`,
      `Gửi tới: ${c.name} (${c.email}) • AI Score: ${c.aiScore}/100`,
      `
      <div class="letter-paper">CHỦ ĐỀ: BÁO CÁO ĐÁNH GIÁ CHẤT LƯỢNG DỊCH VỤ (SLA REVIEW) THÁNG 12/2026

Kính gửi Anh/Chị ${c.contactName} — ${c.name},

Hệ thống quản trị chất lượng đối tác LogiAI xin gửi báo cáo chỉ số vận hành của Quý đối tác trong 30 ngày qua:
- Tổng sản lượng đã thực hiện: ${c.totalTrips} chuyến/lô (${formatMoneyM(c.monthlySpendM)}).
- Tỷ lệ giao đúng hẹn (OTIF): ${c.otifScore}% (Thấp hơn cam kết SLA 90%).
- Điểm đánh giá tổng hợp AI Score: ${c.aiScore}/100 | Khiếu nại đang mở: ${c.openClaims} vụ việc.

ĐỀ NGHỊ PHỐI HỢP KHẮC PHỤC:
1. Rà soát nguyên nhân trễ lịch / thiếu chứng từ POD bản gốc trong tuần 48–49.
2. Cam kết kế hoạch khắc phục &amp; nâng OTIF trở lại ngưỡng >= 90% trong 2 tuần tới trước kỳ phân bổ sản lượng Quý I/2027.

Rất mong nhận được phản hồi và lịch họp trực tuyến từ Quý đối tác.

Trân trọng,
Ban Quản lý Chuỗi cung ứng — LogiAI Logistics</div>
      `,
      `
      <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép Email</button>
      <button class="btn btn-primary" onclick="window.__sendSuccess('Đã gửi Email báo cáo SLA tới ${c.name} (${c.email})!')">Gửi Đối tác ngay</button>
      `
    );
  }

  function openModal(title, sub, bodyHtml, footerHtml) {
    $("#modalTitle").textContent = title;
    $("#modalSub").textContent = sub;
    $("#modalBody").innerHTML = bodyHtml;
    $("#modalFooter").innerHTML = footerHtml;
    $("#actionModal").classList.add("open");
  }

  function closeModal() {
    $("#actionModal").classList.remove("open");
  }

  window.__copyModalLetter = function () {
    const paper = document.querySelector("#modalBody .letter-paper");
    if (paper && navigator.clipboard) {
      navigator.clipboard.writeText(paper.textContent);
      showToast("Đã sao chép toàn bộ nội dung vào clipboard!", "success");
    }
  };

  window.__sendSuccess = function (msg) {
    closeModal();
    showToast(msg, "success");
    DATA.liveActivityFeed.unshift({ time: "Vừa xong", agent: "Action Bot AI", text: msg, type: "success" });
    if (state.currentView === "dashboard") renderView();
  };

  // ==========================================================================
  // FLOATING LOGIAI COPILOT
  // ==========================================================================
  function toggleCopilot(forceOpen) {
    const win = $("#copilotWindow");
    if (typeof forceOpen === "boolean") win.classList.toggle("open", forceOpen);
    else win.classList.toggle("open");
    if (win.classList.contains("open")) $("#copilotInput").focus();
  }

  function renderCopilotMessages() {
    const box = $("#copilotMessages");
    box.innerHTML = state.copilotMessages.map((m) => `<div class="chat-msg ${m.role}">${m.html}</div>`).join("");
    box.scrollTop = box.scrollHeight;
  }

  function handleCopilotQuery(question) {
    state.copilotMessages.push({ role: "user", html: escapeHtml(question) });
    renderCopilotMessages();

    state.copilotMessages.push({ role: "ai", html: `<em style="color:#64748B;">LogiAI đang truy xuất dữ liệu Tracking, DEM/DET &amp; Debit Note...</em>` });
    renderCopilotMessages();

    setTimeout(() => {
      state.copilotMessages.pop();
      state.copilotMessages.push({ role: "ai", html: generateCopilotReply(question) });
      renderCopilotMessages();
    }, 620);
  }

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function generateCopilotReply(q) {
    const lower = q.toLowerCase();
    const o = getOps();

    if (lower.includes("dem") || lower.includes("det") || lower.includes("roll") || lower.includes("rủi ro")) {
      return `<strong>Cảnh báo Khẩn về DEM/DET &amp; Roll tàu hôm nay:</strong><br/><br/>
        🔴 <strong>1. Roll tàu (+48h):</strong> Lô <strong>SHP-261201</strong> (2×40'HC đi Los Angeles — Maersk) dời ETD sang 14/12, nguy cơ phạt trễ slot Amazon 1.800 USD.<br/>
        🟠 <strong>2. Sắp hết Free Time DEM/DET:</strong> 3 cont lô <strong>IMP-261202</strong> tại Cảng Nam Đình Vũ chỉ còn <strong>36 giờ</strong> miễn phí lưu bãi (nguy cơ phạt 34 Triệu).<br/>
        🟡 <strong>3. Chứng từ sát Cut-off:</strong> Lô <strong>SHP-261204</strong> (Hamburg) lệch 120 kg Gross Weight &amp; sai mã HS Code trước 16:00 chiều nay.`;
    }

    if (lower.includes("nhà vận chuyển") || lower.includes("hãng tàu") || lower.includes("yếu nhất") || lower.includes("xếp hạng")) {
      const sorted = [...DATA.carriers].sort((a, b) => a.aiScore - b.aiScore);
      const w1 = sorted[0];
      const w2 = sorted[1];
      const best = sorted[sorted.length - 1];
      return `<strong>Xếp hạng Đối tác Vận tải Tháng 12 (AI Score):</strong><br/><br/>
        🔴 <strong>2 Đối tác cần cảnh báo SLA:</strong><br/>
        1. <strong>${w1.name}</strong> (${w1.aiScore}/100): OTIF chỉ ${w1.otifScore}%, đang tồn ${w1.openClaims} phiếu Claim &amp; thiếu POD.<br/>
        2. <strong>${w2.name}</strong> (${w2.aiScore}/100): Tỷ lệ Roll tàu tại Singapore tăng, OTIF giảm còn ${w2.otifScore}%.<br/><br/>
        🟢 <strong>Xuất sắc nhất:</strong> <strong>${best.name}</strong> (${best.aiScore}/100, OTIF ${best.otifScore}%, 0 Claim).`;
    }

    if (lower.includes("debit") || lower.includes("cước") || lower.includes("sai lệch") || lower.includes("tiền")) {
      const totalDiff = DATA.debitNotes.reduce((s, r) => s + r.discrepancyM, 0);
      return `<strong>Tổng hợp Sai lệch Debit Note cần đòi lại tuần này:</strong><br/><br/>
        • Tổng tiền phát hiện tính thừa / tạm giữ: <strong style="color:#DC2626;">${formatMoneyM(totalDiff)}</strong>.<br/>
        • <strong>DN-2026-089 (CMA CGM):</strong> Đề nghị 486,5 Tr → AI xác nhận <strong>443,7 Tr</strong> (chênh <strong>42,8 Tr</strong> do trùng CIC &amp; tính nhầm Free Time DEM).<br/>
        • <strong>DN-2026-092 (Hoàng Long):</strong> Đề nghị 164,0 Tr → AI xác nhận <strong>148,5 Tr</strong> (giảm <strong>15,5 Tr</strong> phí chờ xe không hợp lệ &amp; tạm giữ Claim).`;
    }

    if (lower.includes("email") || lower.includes("soạn") || lower.includes("thông báo")) {
      setTimeout(() => openDelayCustomerEmail(), 400);
      return `Tôi đã tự động lấy dữ liệu lô <strong>SHP-261201</strong> và soạn sẵn <strong>Email thông báo Roll tàu kèm 2 phương án xử lý</strong> gửi Khách hàng VinaTech.<br/><br/>👉 Cửa sổ xem trước Email đang mở trên màn hình để anh/chị duyệt gửi ngay!`;
    }

    return `Dữ liệu thời gian thực mảng <strong>${o.shortName}</strong>:<br/>
      • Tổng lô hàng đang vận hành: <strong>${o.activeShipments} lô</strong> (OTIF: <strong>${o.otifRate}%</strong>).<br/>
      • Rủi ro DEM/DET đang theo dõi: <strong>${formatMoneyM(o.demDetRiskM)}</strong>.<br/>
      • AI Automation đã giúp tiết kiệm <strong>${formatMoneyM(o.aiSavedMoneyM)}</strong> &amp; <strong>${o.aiSavedHours} giờ công</strong>.<br/><br/>
      Anh/chị có thể bấm các nút gợi ý phía dưới để hỏi nhanh về <em>DEM/DET, Xếp hạng Nhà vận chuyển, Sai lệch Debit Note</em> hoặc <em>Soạn email báo trễ tàu</em>!`;
  }

  document.addEventListener("DOMContentLoaded", init);
})();
