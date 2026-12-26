// ============================================================================
// LogiAI OS - Interactive Logistics & XNK operations demo logic
// ============================================================================

(function () {
  const DATA = window.LOGI_DATA;
  // Phase 1.17 — pristine snapshot for “Khôi phục dữ liệu mẫu”
  const INITIAL_DATA_SNAPSHOT = JSON.parse(JSON.stringify(DATA));

  const state = {
    currentView: "dashboard",
    currentOpsId: DATA.operations[0].id,
    carrierFilter: "all",
    carrierSearch: "",
    selectedScenarioId: DATA.docCheckScenarios[0].id,
    scenarioAnalyzed: false,
    docRawOverride: null,
    docRawLabel: null,
    docRawDocId: null,
    uploadedDocs: [],
    nextUploadId: 1,
    cargoCalc: Object.assign(
      {
        mode: DATA.cargoCalcOptions.defaultMode,
        volumeMode: "cbm",
        rateKg: DATA.cargoCalcOptions.defaultRateKg,
        rateCbm: DATA.cargoCalcOptions.defaultRateCbm
      },
      DATA.cargoCalcSample
    ),
    complianceProfileId: "auto",
    complianceChecked: new Set(),
    cutOffCargoMarked: new Set(),
    cutOffDocsMarked: new Set((DATA.cutOffDeadlines || []).filter((e) => e.docsUpdated).map((e) => e.id)),
    coreShipments: JSON.parse(JSON.stringify(DATA.coreShipments || [])),
    selectedShipId: DATA.coreShipments && DATA.coreShipments[0] ? DATA.coreShipments[0].id : null,
    shipTab: "overview",
    shipSearch: "",
    shipStageFilter: "all",
    nextShipmentId: 261231,
    nextCoreTaskId: 1,
    nextCoreApprovalId: 1,
    nextPaymentId: 1,
    currentUserId: "u-admin",
    coreAuditLog: JSON.parse(JSON.stringify(DATA.coreAuditLog || [])),
    nextAuditId: 1,
    nextDocSeq: 101,
    notifReadIds: new Set(),
    notifHistory: [],
    notifTab: "active",
    loggedIn: true,
    nextApprovalCommentId: 1,
    prefs: { theme: "light", locale: "vi", dateFormat: "dd/mm/yyyy", currency: "VND", timezone: "Asia/Ho_Chi_Minh", persistState: false },
    applyingSnapshot: false,
    recycleBin: [],
    nextBinId: 1,
    nextShipDocId: 1,
    shipSortKey: "default",
    shipSortDir: "asc",
    shipPage: 1,
    shipPageSize: 10,
    shipSelected: new Set(),
    contactSortKey: "name",
    contactSortDir: "asc",
    contactPage: 1,
    contactPageSize: 20,
    contactSelected: new Set(),
    globalSearchQuery: "",
    globalSearchIndex: 0,
    vesselTrackQuery: "",
    vesselTrackResult: null,
    vesselTrackMode: "mock",
    contacts: (DATA.contacts || []).map((c) => Object.assign({}, c, { tags: (c.tags || []).slice() })),
    nextContactId: 100,
    contactFilter: "all",
    contactSearch: "",
    containerAllocations: (DATA.containerAllocations || []).map((a) => Object.assign({}, a, {
      containers: (a.containers || []).map((c) => Object.assign({}, c)),
      consolMembers: (a.consolMembers || []).map((m) => Object.assign({}, m)),
      blNumbers: (a.blNumbers || []).slice()
    })),
    allocationShipmentId: null,
    nextContainerId: 100,
    nextAllocId: 100,
    selectedDnId: DATA.debitNotes[0].id,
    auditedDnIds: new Set(["DN-2026-095"]),
    approvedDnIds: new Set(["DN-2026-095"]),
    claimFilter: "all",
    simRunning: false,
    copilotMessages: [
      {
        role: "ai",
        html: `Xin chào! Tôi là <strong>trợ lý LogiAI</strong>.<br/>Bạn có thể tra cứu lô hàng, hạn DEM/DET, chứng từ XNK và bảng giá cước trong bản mô phỏng này.<br/><br/>Anh/chị cần kiểm tra lô hàng hay khoản phí nào?`
      }
    ]
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const ALLOWED_UPLOAD_EXT = ["pdf", "jpg", "jpeg", "png", "webp", "xml", "csv", "txt", "xls", "xlsx", "doc", "docx"];
  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
  const TEXT_PREVIEW_EXT = ["txt", "csv", "xml"];
  const shipDocRuntime = new Map();
  let formBaseline = null;
  let modalReturnFocus = null;
  let globalSearchReturnFocus = null;
  let historyIntent = "replace";
  let lastAppliedHash = "";

  function getOps() {
    return DATA.operations.find((o) => o.id === state.currentOpsId) || DATA.operations[0];
  }

  // ==========================================================================
  // Phase 1.12 — Simulated RBAC: admin vs staff (client-side only, RAM)
  // ==========================================================================
  function currentAuthUser() {
    return (DATA.authUsers || []).find((u) => u.id === state.currentUserId) || (DATA.authUsers || [])[0] || {
      id: "",
      name: "Khách",
      role: "staff"
    };
  }

  function currentAuthRole() {
    const user = currentAuthUser();
    const roles = DATA.authRoles || {};
    return roles[user.role] || roles.staff || { id: "staff", label: "Nhân viên", permissions: [] };
  }

  function can(perm) {
    const perms = currentAuthRole().permissions || [];
    return perms.includes("*") || perms.includes(perm);
  }

  function requirePermission(perm, actionLabel) {
    if (can(perm)) return true;
    showToast(
      `Bạn không có quyền ${escapeHtml(actionLabel)}. Vai trò hiện tại: <strong>${escapeHtml(currentAuthRole().label)}</strong> — chỉ Quản trị được thực hiện.`,
      "info"
    );
    return false;
  }

  function updateAuthUI() {
    const user = currentAuthUser();
    const role = currentAuthRole();
    const badge = $("#authRoleBadge");
    if (badge) {
      badge.textContent = role.label;
      badge.className = `badge ${role.id === "admin" ? "badge-warning" : "badge-info"}`;
      badge.title = `Vai trò hiện tại: ${role.label} (${user.name}) — mô phỏng, lưu RAM`;
    }
    const sel = $("#authUserSelect");
    if (sel && sel.value !== user.id) sel.value = user.id;
    const note = $("#authPermNote");
    if (note) note.textContent = role.description || "";
    const box = $("#authBox");
    if (box) box.setAttribute("data-role", role.id);
  }

  function switchAuthUser(userId) {
    const user = (DATA.authUsers || []).find((u) => u.id === userId);
    if (!user) return;
    state.currentUserId = user.id;
    loadPrefsForCurrentUser();
    updateAuthUI();
    renderView();
    const role = currentAuthRole();
    showToast(`Đã chuyển sang <strong>${escapeHtml(user.name)}</strong> — vai trò <strong>${escapeHtml(role.label)}</strong> (mô phỏng, lưu RAM).`, "info");
  }

  function openPermissionInfo() {
    const role = currentAuthRole();
    const user = currentAuthUser();
    const roles = DATA.authRoles || {};
    const adminPerms = (roles.admin && roles.admin.permissions) || [];
    const staffPerms = (roles.staff && roles.staff.permissions) || [];
    const rows = (DATA.authPermissions || [])
      .map((d) => {
        const adminOk = adminPerms.includes("*") || adminPerms.includes(d.key);
        const staffOk = staffPerms.includes(d.key);
        return `<tr><td>${escapeHtml(d.group)}</td><td>${escapeHtml(d.label)}</td><td>${adminOk ? '<span class="badge badge-success">Có</span>' : "—"}</td><td>${staffOk ? '<span class="badge badge-info">Có</span>' : "—"}</td></tr>`;
      })
      .join("");
    openModal(
      "Phân quyền mô phỏng — Quản trị / Nhân viên",
      `Vai trò hiện tại: ${role.label} (${user.name})`,
      `<div class="table-wrap">
        <table class="perm-table">
          <thead><tr><th>Nhóm</th><th>Quyền</th><th>Quản trị</th><th>Nhân viên</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="upload-note">Phân quyền chỉ mang tính mô phỏng phía trình duyệt: chưa có đăng nhập/backend/RBAC thật; trạng thái lưu RAM. Chọn người dùng ở sidebar để đổi vai trò — các nút không được phép sẽ bị khoá/tô mờ kèm chú thích.</div>`,
      `<button class="btn btn-primary" id="btnClosePermInfo" type="button">Đóng</button>`
    );
    const closeBtn = $("#btnClosePermInfo");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
  }

  function initAuthUI() {
    const sel = $("#authUserSelect");
    if (sel) {
      sel.innerHTML = (DATA.authUsers || [])
        .map((u) => {
          const r = (DATA.authRoles || {})[u.role] || {};
          return `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} — ${escapeHtml(r.label || u.role)}</option>`;
        })
        .join("");
      sel.value = state.currentUserId;
      sel.addEventListener("change", () => switchAuthUser(sel.value));
    }
    const infoBtn = $("#btnAuthInfo");
    if (infoBtn) infoBtn.addEventListener("click", openPermissionInfo);
    updateAuthUI();
  }

  // ==========================================================================
  // Phase 1.17 — Trải nghiệm vận hành & nền tảng
  // Hash deep-link · Notification center · Approval 2 cấp/rút/comment
  // Persistence local · Backup JSON · Settings · Login mô phỏng
  // ==========================================================================
  const PREFS_KEY = "logiai-prefs-v1";
  const SAVED_STATE_KEY = "logiai-state-v1";
  const IDB_NAME = "logiai-files-v1";
  const IDB_STORE = "files";
  const APP_VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];
  const SHIP_TABS = ["overview", "docs", "booking", "quote", "customs", "invoice", "tasks", "history"];

  // ---------- Phase 1.17b — account-scoped preferences + locale/format + notification store ----------
  const ACCOUNT_PREFS_KEY = "logiai-account-prefs-v1";
  const NOTIF_STORE_KEY = "logiai-notif-store-v1";
  const USD_RATE_VND = 25200;
  const DEFAULT_APP_PREFS = { theme: "light", locale: "vi", dateFormat: "dd/mm/yyyy", currency: "VND", timezone: "Asia/Ho_Chi_Minh", persistState: false };
  const DATE_FORMAT_OPTIONS = ["dd/mm/yyyy", "mm/dd/yyyy", "yyyy-mm-dd"];
  const TIMEZONE_OPTIONS = ["Asia/Ho_Chi_Minh", "Asia/Singapore", "UTC", "America/Los_Angeles"];
  const I18N_EN = {
    "Tổng quan": "Overview",
    "Lô hàng & Booking": "Shipments & Booking",
    "Chứng từ XNK & Tracking": "Documentation & Tracking",
    "Kiểm soát cước & Debit": "Freight & Debit Control",
    "Đánh giá nhà vận chuyển": "Carrier Performance",
    "Danh bạ": "Contacts",
    "Quy trình tự động hóa": "Workflow Automation",
    "ĐIỀU HÀNH & CHỨNG TỪ": "OPERATIONS & DOCUMENTS",
    "CƯỚC PHÍ & ĐỐI TÁC": "FREIGHT & PARTNERS",
    "DANH MỤC & LIÊN HỆ": "DIRECTORY & CONTACTS",
    "TỰ ĐỘNG HÓA QUY TRÌNH": "PROCESS AUTOMATION",
    "Người dùng mô phỏng": "Simulated user",
    "Cài đặt": "Settings",
    "Xem quyền": "Permissions",
    "Đăng xuất": "Log out",
    "Đăng nhập": "Log in",
    "Chạy mô phỏng": "Run simulation",
    "Hỏi trợ lý LogiAI": "Ask LogiAI",
    "Bản mô phỏng": "Demo",
    "Lô hàng & Nghiệp vụ lõi": "Shipments & Core Operations",
    "Booking": "Booking",
    "Báo giá": "Quote",
    "Tờ khai hải quan": "Customs declaration",
    "Hóa đơn & thanh toán": "Invoice & payments",
    "Công việc & duyệt": "Tasks & approvals",
    "Lịch sử": "History",
    "Đang mở": "Active",
    "Mở hồ sơ": "Open file",
    "Sửa": "Edit",
    "Xoá": "Delete",
    "+ Thêm lô hàng": "+ Add shipment",
    "Xuất CSV": "Export CSV",
    "Tải mẫu CSV": "Download CSV template",
    "Nhập CSV": "Import CSV",
    "Lưu booking": "Save booking",
    "Lưu báo giá": "Save quote",
    "Lưu hóa đơn": "Save invoice",
    "In / Lưu PDF": "Print / PDF",
    "Thông báo vận hành": "Operations notifications",
    "Đọc tất cả": "Mark all read",
    "Chưa có bình luận.": "No comments yet.",
    "Gửi": "Send",
    "Đóng": "Close",
    "Huỷ": "Cancel",
    "Tìm kiếm toàn cục": "Global search",
    "Ngôn ngữ": "Language",
    "Định dạng ngày": "Date format",
    "Tiền tệ": "Currency",
    "Múi giờ": "Timezone",
    "Đơn vị hiển thị tiền tệ": "Display currency",
    "Bây giờ": "Now",
    "Ví dụ": "Example",
    "Đăng nhập mô phỏng": "Simulated login"
  };
  const i18nTextOriginals = new WeakMap();

  function normalizeAppPrefs(raw) {
    const p = Object.assign({}, DEFAULT_APP_PREFS, raw && typeof raw === "object" ? raw : {});
    if (typeof THEME_MODES !== "undefined" && !THEME_MODES.includes(p.theme)) p.theme = "light";
    if (!["vi", "en"].includes(p.locale)) p.locale = "vi";
    if (!DATE_FORMAT_OPTIONS.includes(p.dateFormat)) p.dateFormat = "dd/mm/yyyy";
    if (!["VND", "USD"].includes(p.currency)) p.currency = "VND";
    if (!TIMEZONE_OPTIONS.includes(p.timezone)) p.timezone = "Asia/Ho_Chi_Minh";
    p.persistState = !!p.persistState;
    return p;
  }

  function readAccountPrefsStore() {
    try {
      const raw = localStorage.getItem(ACCOUNT_PREFS_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      if (obj && obj.version === 1 && obj.accounts && typeof obj.accounts === "object") return obj;
    } catch (err) {}
    return { version: 1, accounts: {} };
  }

  function saveAccountPrefsStore(store) {
    try {
      localStorage.setItem(ACCOUNT_PREFS_KEY, JSON.stringify(store));
    } catch (err) {}
  }

  function getPrefsForUser(uid) {
    const store = readAccountPrefsStore();
    if (store.accounts[uid]) return normalizeAppPrefs(store.accounts[uid]);
    let legacyTheme = "light";
    let legacyPersist = false;
    try {
      const t = localStorage.getItem("logiai-theme");
      if (t === "light" || t === "dark" || t === "system") legacyTheme = t;
    } catch (err) {}
    try {
      const raw = localStorage.getItem("logiai-prefs-v1");
      if (raw) legacyPersist = !!JSON.parse(raw).persistState;
    } catch (err) {}
    return normalizeAppPrefs(Object.assign({}, DEFAULT_APP_PREFS, uid === "u-admin" ? { theme: legacyTheme, persistState: legacyPersist } : {}));
  }

  function syncPrefsToBackend() {
    const base = String((DATA && DATA.preferencesApiBase) || "").trim();
    if (!base) return;
    try {
      fetch(`${base.replace(/\/$/, "")}/preferences/${encodeURIComponent(state.currentUserId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefs: state.prefs, updatedAt: new Date().toISOString() })
      }).catch(() => {});
    } catch (err) {}
  }

  function saveUserPrefs(patch, opts = {}) {
    state.prefs = normalizeAppPrefs(Object.assign({}, state.prefs, patch || {}));
    const store = readAccountPrefsStore();
    store.accounts[state.currentUserId] = Object.assign({}, state.prefs);
    saveAccountPrefsStore(store);
    try { localStorage.setItem("logiai-prefs-v1", JSON.stringify({ persistState: !!state.prefs.persistState })); } catch (err) {}
    if (opts.applyTheme !== false) {
      try { localStorage.setItem("logiai-theme", state.prefs.theme); } catch (err) {}
      applyThemeMode(state.prefs.theme);
    }
    applyLocaleToDocument();
    syncPrefsToBackend();
  }

  function loadPrefsForCurrentUser() {
    const store = readAccountPrefsStore();
    if (store.accounts[state.currentUserId]) {
      state.prefs = normalizeAppPrefs(store.accounts[state.currentUserId]);
    } else {
      // No saved profile yet: defaults (u-admin migrates legacy keys until first explicit save)
      state.prefs = getPrefsForUser(state.currentUserId);
    }
    try { localStorage.setItem("logiai-theme", state.prefs.theme); } catch (err) {}
    applyThemeMode(state.prefs.theme);
    applyLocaleToDocument();
    return state.prefs;
  }

  function applyLocaleToDocument() {
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.lang = state.prefs && state.prefs.locale === "en" ? "en" : "vi";
    }
  }

  function applyLanguageToDom(root) {
    const scope = root || (typeof document !== "undefined" ? document.body : null);
    if (!scope || typeof document.createTreeWalker !== "function") return;
    const en = !!(state.prefs && state.prefs.locale === "en");
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (["SCRIPT", "STYLE", "TEXTAREA", "OPTION", "NOSCRIPT"].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
        if (p.closest && p.closest("[data-no-i18n]")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const current = node.nodeValue;
      let orig = i18nTextOriginals.get(node);
      if (orig === undefined) {
        const trimmed = current.trim();
        if (!Object.prototype.hasOwnProperty.call(I18N_EN, trimmed)) return;
        orig = current;
        i18nTextOriginals.set(node, orig);
      }
      const origTrim = orig.trim();
      if (!Object.prototype.hasOwnProperty.call(I18N_EN, origTrim)) return;
      const target = en ? I18N_EN[origTrim] : origTrim;
      if (current.trim() === target) return;
      const lead = current.match(/^\s*/)[0];
      const trail = current.match(/\s*$/)[0];
      node.nodeValue = lead + target + trail;
    });
  }

  function nowPartsInTz(dateObj) {
    const d = dateObj || new Date();
    try {
      const tz = (state.prefs && state.prefs.timezone) || "Asia/Ho_Chi_Minh";
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
      const get = (type) => {
        const f = parts.find((x) => x.type === type);
        return f ? f.value : "";
      };
      let hh = get("hour");
      if (hh === "24") hh = "00";
      return { y: get("year"), m: get("month"), d: get("day"), hh, mm: get("minute") };
    } catch (err) {
      const p = (n) => String(n).padStart(2, "0");
      return { y: String(d.getFullYear()), m: p(d.getMonth() + 1), d: p(d.getDate()), hh: p(d.getHours()), mm: p(d.getMinutes()) };
    }
  }

  function formatDateInternal(str) {
    const value = String(str == null ? "" : str);
    const m = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(.*)$/);
    if (!m) return value;
    const fmt = (state.prefs && state.prefs.dateFormat) || "dd/mm/yyyy";
    const rest = m[4] || "";
    if (fmt === "mm/dd/yyyy") return `${m[2]}/${m[1]}/${m[3]}${rest}`;
    if (fmt === "yyyy-mm-dd") return `${m[3]}-${m[2]}-${m[1]}${rest}`;
    return `${m[1]}/${m[2]}/${m[3]}${rest}`;
  }

  function fmtD(value) {
    return formatDateInternal(value);
  }

  function loadNotificationStore() {
    try {
      const raw = localStorage.getItem(NOTIF_STORE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || obj.version !== 1) return;
      state.notifReadIds = new Set(Array.isArray(obj.readIds) ? obj.readIds : []);
      state.notifHistory = Array.isArray(obj.history) ? obj.history : [];
    } catch (err) {}
  }

  function saveNotificationStore() {
    try {
      localStorage.setItem(NOTIF_STORE_KEY, JSON.stringify({ version: 1, readIds: Array.from(state.notifReadIds || []), history: state.notifHistory || [] }));
    } catch (err) {}
  }

  function syncNotificationHistory() {
    const active = buildNotifications();
    const now = coreNowStamp();
    const activeIds = new Set(active.map((n) => n.id));
    let changed = false;
    (state.notifHistory || []).forEach((h) => {
      if (h.active && !activeIds.has(h.id)) {
        h.active = false;
        h.resolvedAt = now;
        changed = true;
      }
    });
    active.forEach((n) => {
      let h = (state.notifHistory || []).find((x) => x.id === n.id);
      if (!h) {
        h = Object.assign({}, n, { active: true, firstSeenAt: now, lastSeenAt: now });
        state.notifHistory.unshift(h);
        changed = true;
        return;
      }
      ["type", "tag", "tone", "title", "detail", "shipId", "tab", "scrollCard"].forEach((k) => {
        if (h[k] !== n[k]) { h[k] = n[k]; changed = true; }
      });
      if (!h.active) { h.active = true; h.resolvedAt = ""; changed = true; }
      if (!h.firstSeenAt) { h.firstSeenAt = now; changed = true; }
    });
    if (state.notifHistory.length > 100) { state.notifHistory.length = 100; changed = true; }
    if (changed) saveNotificationStore();
  }

  // ---------- Hash routing ----------
  function buildAppHash() {
    let base = "#/" + (APP_VIEWS.includes(state.currentView) ? state.currentView : "dashboard");
    const params = new URLSearchParams();
    if (state.currentOpsId && DATA.operations && DATA.operations[0] && state.currentOpsId !== DATA.operations[0].id) params.set("ops", state.currentOpsId);
    if (state.currentView === "shipments") {
      const sel = getSelectedCoreShipment();
      if (sel) base += "/" + encodeURIComponent(sel.id);
      if (SHIP_TABS.includes(state.shipTab) && state.shipTab !== "overview") base += "/" + encodeURIComponent(state.shipTab);
      if (state.shipStageFilter && state.shipStageFilter !== "all") params.set("stage", state.shipStageFilter);
      if (state.shipSearch) params.set("q", state.shipSearch);
    } else if (state.currentView === "contacts") {
      if (state.contactFilter && state.contactFilter !== "all") params.set("group", state.contactFilter);
      if (state.contactSearch) params.set("q", state.contactSearch);
    }
    const qs = params.toString();
    return base + (qs ? "?" + qs : "");
  }

  function syncHashToLocation() {
    try {
      const next = buildAppHash();
      if (window.location.hash !== next) {
        if (historyIntent === "push") window.history.pushState({ hash: next }, "", next);
        else window.history.replaceState({ hash: next }, "", next);
      }
      lastAppliedHash = next;
      historyIntent = "replace";
    } catch (err) {
      historyIntent = "replace";
    }
  }

  function handleHistoryNavigation() {
    const targetHash = String(window.location.hash || "");
    if (targetHash === lastAppliedHash) return;
    if (isFormDirty()) {
      const currentHash = lastAppliedHash || buildAppHash();
      try { window.history.pushState({ hash: currentHash }, "", currentHash); } catch (err) {}
      confirmAction({
        title: "Có thay đổi chưa lưu",
        message: "Bạn có thay đổi chưa lưu trong biểu mẫu hiện tại. Rời đi sẽ mất các thay đổi này.",
        confirmLabel: "Rời đi không lưu",
        cancelLabel: "Ở lại",
        onConfirm: () => {
          clearFormBaseline();
          try { window.history.replaceState({ hash: targetHash }, "", targetHash); } catch (err) {}
          lastAppliedHash = targetHash;
          applyHashStateFromLocation();
          renderView();
        }
      });
      return;
    }
    lastAppliedHash = targetHash;
    applyHashStateFromLocation();
    renderView();
  }

  function parseAppHash() {
    try {
      const raw = String(window.location.hash || "").replace(/^#\/?/, "");
      if (!raw) return null;
      const [pathPart, queryPart] = raw.split("?");
      const segs = pathPart.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
      const view = segs[0];
      if (!APP_VIEWS.includes(view)) return null;
      const params = new URLSearchParams(queryPart || "");
      return { view, ship: segs[1] || null, tab: segs[2] || null, ops: params.get("ops"), stage: params.get("stage"), q: params.get("q"), group: params.get("group") };
    } catch (err) {
      return null;
    }
  }

  function applyHashStateFromLocation() {
    const h = parseAppHash();
    if (!h) return false;
    state.currentView = h.view;
    if (h.ops && (DATA.operations || []).some((o) => o.id === h.ops)) {
      state.currentOpsId = h.ops;
      state.allocationShipmentId = null;
    }
    if (h.view === "shipments") {
      if (h.ship) {
        const ship = (state.coreShipments || []).find((x) => x.id === h.ship);
        if (ship) state.selectedShipId = ship.id;
      }
      state.shipTab = SHIP_TABS.includes(h.tab) ? h.tab : "overview";
      state.shipStageFilter = h.stage || "all";
      state.shipSearch = h.q || "";
    } else if (h.view === "contacts") {
      state.contactFilter = h.group || "all";
      state.contactSearch = h.q || "";
    }
    const opsSel = $("#opsSelect");
    if (opsSel) opsSel.value = state.currentOpsId;
    $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === h.view));
    return true;
  }

  function openCoreShipmentTab(shipId, tab) {
    const ship = (state.coreShipments || []).find((x) => x.id === shipId);
    if (!ship) return;
    state.currentView = "shipments";
    state.currentOpsId = ship.opsId;
    const opsSel = $("#opsSelect");
    if (opsSel) opsSel.value = ship.opsId;
    state.selectedShipId = ship.id;
    state.shipTab = SHIP_TABS.includes(tab) ? tab : "overview";
    $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === "shipments"));
    setSidebarOpen(false);
    updateTopbarBadge();
    historyIntent = "push";
    renderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      const d = $("#shipDetailCard");
      if (d && d.scrollIntoView) d.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  }

  // ---------- Approval helpers (2 cấp / rút / comment) ----------
  function approvalReqLevels(ap) {
    return Math.max(1, Number(ap && ap.requiredLevels) || (ap && ap.type === "Duyệt thanh toán" ? 2 : 1));
  }

  function approvalDoneLevels(ap) {
    return Math.max(0, Number(ap && ap.approvedLevel) || 0);
  }

  function approvalStatusInfo(ap) {
    if (ap.status === "approved") return { label: "Đã duyệt", tone: "badge-success" };
    if (ap.status === "rejected") return { label: "Từ chối", tone: "badge-danger" };
    if (ap.status === "withdrawn") return { label: "Đã rút", tone: "badge-neutral" };
    const req = approvalReqLevels(ap);
    const done = approvalDoneLevels(ap);
    if (req > 1) {
      return { label: done > 0 ? `Chờ duyệt cấp ${Math.min(done + 1, req)}/${req}` : `Chờ duyệt cấp 1/${req}`, tone: "badge-warning" };
    }
    return { label: "Chờ duyệt", tone: "badge-warning" };
  }

  // ---------- Notification center ----------
  function buildNotifications() {
    const list = [];
    (state.coreShipments || []).forEach((ship) => {
      (ship.approvals || []).forEach((ap) => {
        if (ap.status === "pending") {
          const info = approvalStatusInfo(ap);
          list.push({
            id: "ap:" + ship.id + ":" + ap.id,
            type: "approval",
            tag: approvalReqLevels(ap) > 1 ? "Duyệt 2 cấp" : "Duyệt",
            tone: "warning",
            title: ap.title,
            detail: `${ship.id} • ${ship.customer} • ${info.label}`,
            shipId: ship.id,
            tab: "tasks"
          });
        }
      });
      const inv = ship.invoice || {};
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      if (inv.invoiceNo && amount > paid) {
        list.push({
          id: "inv:" + ship.id,
          type: "invoice",
          tag: "Công nợ",
          tone: "info",
          title: `Còn thu ${fmtVnd(amount - paid)} — ${inv.invoiceNo}`,
          detail: `${ship.id} • ${ship.customer}${inv.dueDate ? " • hạn " + fmtD(inv.dueDate) : ""}`,
          shipId: ship.id,
          tab: "invoice"
        });
      }
    });
    try {
      computeCutOffRows().forEach((row) => {
        if (row.alerts && row.alerts.length) {
          const danger = row.alerts.some((a) => a.type === "danger");
          list.push({
            id: "cut:" + row.entry.id,
            type: "cutoff",
            tag: "Cut-off",
            tone: danger ? "danger" : "warning",
            title: `Cut-off ${row.entry.shipmentId}`,
            detail: row.alerts[0].text,
            scrollCard: "cutOffCard"
          });
        }
      });
    } catch (err) {}
    return list;
  }

  function updateNotificationUI() {
    const btn = $("#btnNotifications");
    const badge = $("#notifBadge");
    if (!btn || !badge) return;
    syncNotificationHistory();
    const items = buildNotifications();
    const unread = items.filter((n) => !state.notifReadIds.has(n.id)).length;
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.hidden = unread === 0;
    btn.setAttribute("aria-label", `Thông báo — ${unread} chưa đọc`);
    btn.title = `Trung tâm thông báo — ${unread} chưa đọc`;
  }

  function renderNotificationPanel() {
    const listEl = $("#notifList");
    if (!listEl) return;
    const activeItems = buildNotifications();
    const isHistory = state.notifTab === "history";
    const items = isHistory ? (state.notifHistory || []) : activeItems;
    const unread = items.filter((n) => !state.notifReadIds.has(n.id)).length;
    const en = state.prefs && state.prefs.locale === "en";
    const summary = $("#notifSummary");
    if (summary) summary.textContent = en
      ? `${unread} unread / ${items.length} ${isHistory ? "history items" : "notifications"}`
      : `${unread} chưa đọc / ${items.length} ${isHistory ? "mục lịch sử" : "thông báo"}`;
    const markAll = $("#btnMarkAllNotifs");
    if (markAll) markAll.disabled = unread === 0;
    const tabActive = $("#notifTabActive");
    const tabHist = $("#notifTabHistory");
    if (tabActive) {
      tabActive.textContent = en ? `Active (${activeItems.length})` : `Đang mở (${activeItems.length})`;
      tabActive.classList.toggle("is-active", !isHistory);
      tabActive.setAttribute("aria-selected", (!isHistory).toString());
    }
    if (tabHist) {
      tabHist.textContent = en ? `History (${(state.notifHistory || []).length})` : `Lịch sử (${(state.notifHistory || []).length})`;
      tabHist.classList.toggle("is-active", isHistory);
      tabHist.setAttribute("aria-selected", isHistory.toString());
    }
    listEl.innerHTML = items.length
      ? items.map((n) => {
          const read = state.notifReadIds.has(n.id);
          const badgeCls = n.tone === "danger" ? "badge-danger" : n.tone === "warning" ? "badge-warning" : "badge-info";
          const meta = isHistory
            ? `<span class="notif-item-meta">${n.active ? (en ? "Active" : "Đang mở") : (en ? "Resolved" : "Đã xử lý")}${!n.active && n.resolvedAt ? " • " + escapeHtml(fmtD(n.resolvedAt)) : ""}${n.firstSeenAt ? " • " + (en ? "seen " : "ghi nhận ") + escapeHtml(fmtD(n.firstSeenAt)) : ""}</span>`
            : "";
          return `<button class="notif-item ${read ? "is-read" : ""}" type="button" data-notif-id="${escapeHtml(n.id)}">
            <span class="notif-item-top"><span class="badge ${badgeCls}">${escapeHtml(n.tag || n.type || "")}</span>${read ? "" : '<span class="notif-dot" aria-label="Chưa đọc"></span>'}<strong>${escapeHtml(n.title)}</strong></span>
            <span class="cell-sub">${escapeHtml(n.detail || "")}</span>${meta}
          </button>`;
        }).join("")
      : `<div class="upload-empty">${isHistory ? (en ? "No notification history yet." : "Chưa có lịch sử thông báo.") : (en ? "No notifications." : "Không có thông báo nào.")}</div>`;
    $$(".notif-item").forEach((btn) => btn.addEventListener("click", () => handleNotificationClick(btn.dataset.notifId)));
    applyLanguageToDom($("#notifPanel"));
  }

  function openNotificationPanel() {
    const panel = $("#notifPanel");
    const btn = $("#btnNotifications");
    if (!panel || !btn) return;
    renderNotificationPanel();
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    const topbar = document.querySelector(".topbar");
    if (topbar) panel.style.top = Math.round(topbar.getBoundingClientRect().bottom + 8) + "px";
  }

  function closeNotificationPanel() {
    const panel = $("#notifPanel");
    const btn = $("#btnNotifications");
    if (panel) panel.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function handleNotificationClick(id) {
    const activeItem = buildNotifications().find((n) => n.id === id);
    const historyItem = (state.notifHistory || []).find((n) => n.id === id);
    const item = activeItem || historyItem;
    if (!item) return;
    state.notifReadIds.add(id);
    saveNotificationStore();
    closeNotificationPanel();
    updateNotificationUI();
    if (item.shipId) {
      if ((state.coreShipments || []).some((s) => s.id === item.shipId)) {
        openCoreShipmentTab(item.shipId, item.tab || "overview");
      } else {
        showToast("Thông báo đã xử lý — lô hàng không còn tồn tại trong dữ liệu hiện tại.", "info");
      }
    } else if (item.scrollCard) {
      switchView("docs");
      setTimeout(() => {
        const el = document.getElementById(item.scrollCard);
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }

  function initNotificationUI() {
    const btn = $("#btnNotifications");
    const panel = $("#notifPanel");
    if (btn && panel) {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (panel.hidden) openNotificationPanel(); else closeNotificationPanel();
      });
      const markAll = $("#btnMarkAllNotifs");
      if (markAll) markAll.addEventListener("click", () => {
        const ids = state.notifTab === "history"
          ? (state.notifHistory || []).map((n) => n.id)
          : buildNotifications().map((n) => n.id);
        ids.forEach((id) => state.notifReadIds.add(id));
        saveNotificationStore();
        renderNotificationPanel();
        updateNotificationUI();
        showToast(state.prefs && state.prefs.locale === "en" ? "All notifications marked as read." : "Đã đánh dấu tất cả thông báo là đã đọc.", "success");
      });
      $$(".notif-tab-btn").forEach((b) => b.addEventListener("click", () => {
        state.notifTab = b.dataset.notifTab === "history" ? "history" : "active";
        renderNotificationPanel();
      }));
      document.addEventListener("click", (e) => {
        if (!panel.hidden && !e.target.closest("#notifPanel") && !e.target.closest("#btnNotifications")) closeNotificationPanel();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !panel.hidden) closeNotificationPanel();
      });
    }
    updateNotificationUI();
  }

  // ---------- Persistence, backup JSON, settings, reset ----------
  function readPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return { persistState: !!(obj && obj.persistState) };
    } catch (err) {
      return { persistState: false };
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ persistState: !!state.prefs.persistState }));
    } catch (err) {}
  }

  function snapshotAppState() {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      currentOpsId: state.currentOpsId,
      selectedShipId: state.selectedShipId,
      shipTab: state.shipTab,
      shipStageFilter: state.shipStageFilter,
      shipSearch: state.shipSearch,
      nextShipmentId: state.nextShipmentId,
      nextCoreTaskId: state.nextCoreTaskId,
      nextCoreApprovalId: state.nextCoreApprovalId,
      nextPaymentId: state.nextPaymentId,
      nextDocSeq: state.nextDocSeq,
      nextAuditId: state.nextAuditId,
      nextApprovalCommentId: state.nextApprovalCommentId,
      nextShipDocId: state.nextShipDocId,
      currentUserId: state.currentUserId,
      coreShipments: JSON.parse(JSON.stringify(state.coreShipments || [])),
      coreAuditLog: JSON.parse(JSON.stringify(state.coreAuditLog || [])),
      recycleBin: JSON.parse(JSON.stringify(state.recycleBin || [])),
      nextBinId: state.nextBinId,
      contacts: JSON.parse(JSON.stringify(state.contacts || [])),
      nextContactId: state.nextContactId,
      containerAllocations: JSON.parse(JSON.stringify(state.containerAllocations || [])),
      nextContainerId: state.nextContainerId,
      nextAllocId: state.nextAllocId,
      cutOffCargoMarked: Array.from(state.cutOffCargoMarked || []),
      cutOffDocsMarked: Array.from(state.cutOffDocsMarked || []),
      complianceProfileId: state.complianceProfileId,
      complianceChecked: Array.from(state.complianceChecked || []),
      selectedDnId: state.selectedDnId,
      auditedDnIds: Array.from(state.auditedDnIds || []),
      approvedDnIds: Array.from(state.approvedDnIds || []),
      notifReadIds: Array.from(state.notifReadIds || []),
      allocationShipmentId: state.allocationShipmentId,
      shipmentsQueue: JSON.parse(JSON.stringify(DATA.shipments || [])),
      workflowsActive: (DATA.workflows || []).map((w) => ({ id: w.id, active: !!w.active }))
    };
  }

  function applyAppSnapshot(snap) {
    if (!snap || typeof snap !== "object" || Number(snap.version) !== 1) return false;
    const isArr = Array.isArray;
    if (!isArr(snap.coreShipments)) return false;
    state.coreShipments = JSON.parse(JSON.stringify(snap.coreShipments));
    state.coreAuditLog = isArr(snap.coreAuditLog) ? JSON.parse(JSON.stringify(snap.coreAuditLog)) : JSON.parse(JSON.stringify(DATA.coreAuditLog || []));
    state.recycleBin = isArr(snap.recycleBin) ? JSON.parse(JSON.stringify(snap.recycleBin)) : [];
    if (Number.isFinite(Number(snap.nextBinId))) state.nextBinId = Number(snap.nextBinId);
    if (Number.isFinite(Number(snap.nextShipDocId))) state.nextShipDocId = Number(snap.nextShipDocId);
    if (isArr(snap.contacts)) state.contacts = JSON.parse(JSON.stringify(snap.contacts));
    if (isArr(snap.containerAllocations)) state.containerAllocations = JSON.parse(JSON.stringify(snap.containerAllocations));
    if (isArr(snap.shipmentsQueue)) DATA.shipments = JSON.parse(JSON.stringify(snap.shipmentsQueue));
    if (isArr(snap.workflowsActive)) {
      (DATA.workflows || []).forEach((w) => {
        const f = snap.workflowsActive.find((x) => x.id === w.id);
        if (f) w.active = !!f.active;
      });
    }
    if (snap.currentOpsId && (DATA.operations || []).some((o) => o.id === snap.currentOpsId)) state.currentOpsId = snap.currentOpsId;
    if (snap.selectedShipId && state.coreShipments.some((s) => s.id === snap.selectedShipId)) state.selectedShipId = snap.selectedShipId;
    else state.selectedShipId = state.coreShipments[0] ? state.coreShipments[0].id : null;
    state.shipTab = SHIP_TABS.includes(snap.shipTab) ? snap.shipTab : "overview";
    if (typeof snap.shipStageFilter === "string") state.shipStageFilter = snap.shipStageFilter;
    if (typeof snap.shipSearch === "string") state.shipSearch = snap.shipSearch;
    const nums = ["nextShipmentId", "nextCoreTaskId", "nextCoreApprovalId", "nextPaymentId", "nextDocSeq", "nextAuditId", "nextApprovalCommentId", "nextContactId", "nextContainerId", "nextAllocId"];
    nums.forEach((k) => { if (Number.isFinite(Number(snap[k]))) state[k] = Number(snap[k]); });
    if (snap.currentUserId && (DATA.authUsers || []).some((u) => u.id === snap.currentUserId)) state.currentUserId = snap.currentUserId;
    state.cutOffCargoMarked = new Set(isArr(snap.cutOffCargoMarked) ? snap.cutOffCargoMarked : []);
    state.cutOffDocsMarked = new Set(isArr(snap.cutOffDocsMarked) ? snap.cutOffDocsMarked : (DATA.cutOffDeadlines || []).filter((e) => e.docsUpdated).map((e) => e.id));
    state.complianceProfileId = snap.complianceProfileId || "auto";
    state.complianceChecked = new Set(isArr(snap.complianceChecked) ? snap.complianceChecked : []);
    if (snap.selectedDnId && (DATA.debitNotes || []).some((d) => d.id === snap.selectedDnId)) state.selectedDnId = snap.selectedDnId;
    state.auditedDnIds = new Set(isArr(snap.auditedDnIds) ? snap.auditedDnIds : ["DN-2026-095"]);
    state.approvedDnIds = new Set(isArr(snap.approvedDnIds) ? snap.approvedDnIds : ["DN-2026-095"]);
    state.notifReadIds = new Set(isArr(snap.notifReadIds) ? snap.notifReadIds : []);
    state.allocationShipmentId = snap.allocationShipmentId || null;
    return true;
  }

  function persistAppState() {
    if (!state.prefs.persistState) return;
    try {
      localStorage.setItem(SAVED_STATE_KEY, JSON.stringify(snapshotAppState()));
    } catch (err) {}
  }

  function loadPreferencesAndSavedState() {
    loadPrefsForCurrentUser();
    loadNotificationStore();
    if (!state.prefs.persistState) return false;
    try {
      const raw = localStorage.getItem(SAVED_STATE_KEY);
      if (!raw) return false;
      const snap = JSON.parse(raw);
      const ok = applyAppSnapshot(snap);
      if (ok) state.restoredFromStorage = true;
      return ok;
    } catch (err) {
      return false;
    }
  }

  // ---------- Phase 1.19 — IndexedDB for uploaded files (File/Blob) ----------
  function openFileDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB không khả dụng")); return; }
      let req;
      try { req = indexedDB.open(IDB_NAME, 1); } catch (err) { reject(err); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "key" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB"));
    });
  }

  function idbReplaceScope(prefix, records) {
    return openFileDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        (keysReq.result || []).forEach((k) => { if (String(k).startsWith(prefix)) store.delete(k); });
        (records || []).forEach((rec) => store.put(rec));
      };
      keysReq.onerror = () => { try { reject(keysReq.error); } catch (err) {} };
      tx.oncomplete = () => { try { db.close(); } catch (err) {} resolve(true); };
      tx.onerror = () => { try { db.close(); } catch (err) {} reject(tx.error); };
      tx.onabort = () => { try { db.close(); } catch (err) {} reject(tx.error || new Error("aborted")); };
    })).catch(() => false);
  }

  function clearAllIdbFiles() {
    return openFileDb().then((db) => new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => { try { db.close(); } catch (err) {} resolve(true); };
      tx.onerror = () => { try { db.close(); } catch (err) {} resolve(false); };
      tx.onabort = () => { try { db.close(); } catch (err) {} resolve(false); };
    })).catch(() => false);
  }

  function countIdbFiles() {
    return openFileDb().then((db) => new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const rq = tx.objectStore(IDB_STORE).count();
      rq.onsuccess = () => { try { db.close(); } catch (err) {} resolve(Number(rq.result) || 0); };
      rq.onerror = () => { try { db.close(); } catch (err) {} resolve(0); };
    })).catch(() => 0);
  }

  function syncGlobalFilesToIdb() {
    if (!state.prefs || !state.prefs.persistState) return;
    const records = (state.uploadedDocs || []).map((doc) => ({
      key: "g:" + doc.id,
      scope: "global",
      meta: {
        id: doc.id, name: doc.name, ext: doc.ext, kind: doc.kind, sizeLabel: doc.sizeLabel,
        source: doc.source, sourceLabel: doc.sourceLabel, addedAt: doc.addedAt,
        mailRef: doc.mailRef || "", used: !!doc.used
      },
      blob: doc.file || null
    }));
    idbReplaceScope("g:", records);
  }

  function syncShipFilesToIdb(ship) {
    if (!state.prefs || !state.prefs.persistState || !ship) return;
    const records = [];
    (ship.documents || []).forEach((doc) => {
      const rt = shipDocRuntime.get(doc.id) || {};
      records.push({
        key: "s:" + ship.id + ":" + doc.id,
        scope: "ship",
        shipmentId: ship.id,
        meta: JSON.parse(JSON.stringify(doc)),
        blob: rt.file || null
      });
    });
    idbReplaceScope("s:" + ship.id + ":", records);
  }

  function syncAllFilesToIdb() {
    if (!state.prefs || !state.prefs.persistState) return;
    syncGlobalFilesToIdb();
    (state.coreShipments || []).forEach((s) => syncShipFilesToIdb(s));
  }

  async function restoreFilesFromIdb() {
    if (!state.prefs || !state.prefs.persistState) return 0;
    try {
      const db = await openFileDb();
      const records = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const rq = tx.objectStore(IDB_STORE).getAll();
        rq.onsuccess = () => resolve(rq.result || []);
        rq.onerror = () => reject(rq.error);
      });
      try { db.close(); } catch (err) {}
      let restored = 0;
      records.forEach((rec) => {
        const blob = rec.blob || null;
        const meta = rec.meta || {};
        if (rec.scope === "global") {
          if (!meta.id || (state.uploadedDocs || []).some((d) => d.id === meta.id)) return;
          const doc = Object.assign({}, meta, { used: false, url: null, file: blob });
          if (blob && (meta.kind === "img" || meta.ext === "pdf") && typeof URL !== "undefined" && URL.createObjectURL) doc.url = URL.createObjectURL(blob);
          state.uploadedDocs.unshift(doc);
          const m = /^doc-(\d+)$/.exec(String(meta.id));
          if (m) state.nextUploadId = Math.max(Number(state.nextUploadId) || 1, Number(m[1]) + 1);
          restored++;
        } else if (rec.scope === "ship") {
          const ship = findCoreShipment(rec.shipmentId);
          if (!ship || !meta.id) return;
          ship.documents = ship.documents || [];
          let doc = ship.documents.find((d) => d.id === meta.id);
          if (!doc) {
            doc = Object.assign({}, meta);
            ship.documents.push(doc);
          }
          const prevRt = shipDocRuntime.get(doc.id);
          if (prevRt && prevRt.url && typeof URL !== "undefined" && URL.revokeObjectURL) {
            try { URL.revokeObjectURL(prevRt.url); } catch (err) {}
          }
          let url = null;
          if (blob && (doc.kind === "img" || doc.ext === "pdf") && typeof URL !== "undefined" && URL.createObjectURL) url = URL.createObjectURL(blob);
          shipDocRuntime.set(doc.id, { file: blob, url });
          if (blob) restored++;
        }
      });
      if (restored > 0) {
        if (state.currentView === "docs" || state.currentView === "shipments") {
          clearFormBaseline();
          renderView();
        }
        showToast(`Đã khôi phục ${restored} tệp đã lưu trên máy này (IndexedDB).`, "info");
      }
      return restored;
    } catch (err) {
      return 0;
    }
  }

  function refreshAfterSnapshot() {
    const opsSel = $("#opsSelect");
    if (opsSel) opsSel.value = state.currentOpsId;
    const authSel = $("#authUserSelect");
    if (authSel) authSel.value = state.currentUserId;
    updateTopbarBadge();
    updateActiveAgentsCounter();
    updateContactCount();
    updateShipmentCount();
    updateAuthUI();
    renderView();
  }

  function exportAppState() {
    const snapshot = snapshotAppState();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    a.href = url;
    a.download = `logiai-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Đã xuất bản sao lưu dữ liệu demo ra tệp JSON (tải về máy).", "success");
  }

  async function importAppStateFile(file) {
    if (!file) return;
    if (!/\.json$/i.test(file.name || "")) {
      showToast("Chỉ nhận tệp .json sao lưu.", "error");
      return;
    }
    let snap;
    try {
      snap = JSON.parse(await file.text());
    } catch (err) {
      showToast("Tệp JSON không hợp lệ.", "error");
      return;
    }
    if (!applyAppSnapshot(snap)) {
      showToast("Tệp JSON không đúng định dạng sao lưu LogiAI (version 1).", "error");
      return;
    }
    closeModal();
    refreshAfterSnapshot();
    persistAppState();
    showToast(`Đã nhập bản sao lưu: ${state.coreShipments.length} lô hàng, ${state.contacts.length} liên hệ (lưu RAM).`, "success");
  }

  function setPersistState(on) {
    saveUserPrefs({ persistState: !!on }, { applyTheme: false, rerender: false });
    if (state.prefs.persistState) {
      persistAppState();
      clearAllIdbFiles().then(() => syncAllFilesToIdb());
      showToast("Đã bật tự lưu dữ liệu demo vào localStorage + tệp đã tải lên vào IndexedDB trên máy này.", "success");
    } else {
      try { localStorage.removeItem(SAVED_STATE_KEY); } catch (err) {}
      clearAllIdbFiles();
      showToast("Đã tắt tự lưu — dữ liệu chỉ còn trong RAM.", "info");
    }
  }

  function resetDemoState() {
    (state.uploadedDocs || []).forEach((d) => { if (d.url && URL.revokeObjectURL) URL.revokeObjectURL(d.url); });
    Object.assign(DATA, JSON.parse(JSON.stringify(INITIAL_DATA_SNAPSHOT)));
    state.currentView = "dashboard";
    state.currentOpsId = DATA.operations[0].id;
    state.currentUserId = "u-admin";
    state.loggedIn = true;
    state.selectedScenarioId = DATA.docCheckScenarios[0].id;
    state.scenarioAnalyzed = false;
    state.docRawOverride = null;
    state.docRawLabel = null;
    state.docRawDocId = null;
    state.uploadedDocs = [];
    state.nextUploadId = 1;
    state.recycleBin = [];
    state.nextBinId = 1;
    state.nextShipDocId = 1;
    shipDocRuntime.clear();
    clearAllIdbFiles();
    formBaseline = null;
    state.cargoCalc = Object.assign({ mode: DATA.cargoCalcOptions.defaultMode, volumeMode: "cbm", rateKg: DATA.cargoCalcOptions.defaultRateKg, rateCbm: DATA.cargoCalcOptions.defaultRateCbm }, DATA.cargoCalcSample);
    state.complianceProfileId = "auto";
    state.complianceChecked = new Set();
    state.cutOffCargoMarked = new Set();
    state.cutOffDocsMarked = new Set((DATA.cutOffDeadlines || []).filter((e) => e.docsUpdated).map((e) => e.id));
    state.coreShipments = JSON.parse(JSON.stringify(DATA.coreShipments || []));
    state.selectedShipId = state.coreShipments[0] ? state.coreShipments[0].id : null;
    state.shipTab = "overview";
    state.shipSearch = "";
    state.shipStageFilter = "all";
    state.shipSortKey = "default";
    state.shipSortDir = "asc";
    state.shipPage = 1;
    state.shipPageSize = 10;
    state.shipSelected = new Set();
    state.contactSortKey = "name";
    state.contactSortDir = "asc";
    state.contactPage = 1;
    state.contactPageSize = 20;
    state.contactSelected = new Set();
    state.globalSearchQuery = "";
    state.globalSearchIndex = 0;
    state.nextShipmentId = 261231;
    state.nextCoreTaskId = 1;
    state.nextCoreApprovalId = 1;
    state.nextPaymentId = 1;
    state.coreAuditLog = JSON.parse(JSON.stringify(DATA.coreAuditLog || []));
    state.nextAuditId = 1;
    state.nextDocSeq = 101;
    state.nextApprovalCommentId = 1;
    state.contacts = (DATA.contacts || []).map((c) => Object.assign({}, c, { tags: (c.tags || []).slice() }));
    state.nextContactId = 100;
    state.contactFilter = "all";
    state.contactSearch = "";
    state.containerAllocations = (DATA.containerAllocations || []).map((a) => Object.assign({}, a, {
      containers: (a.containers || []).map((c) => Object.assign({}, c)),
      consolMembers: (a.consolMembers || []).map((m) => Object.assign({}, m)),
      blNumbers: (a.blNumbers || []).slice()
    }));
    state.allocationShipmentId = null;
    state.nextContainerId = 100;
    state.nextAllocId = 100;
    state.selectedDnId = DATA.debitNotes[0].id;
    state.auditedDnIds = new Set(["DN-2026-095"]);
    state.approvedDnIds = new Set(["DN-2026-095"]);
    state.claimFilter = "all";
    state.simRunning = false;
    state.notifReadIds = new Set();
    state.notifHistory = [];
    state.notifTab = "active";
    try { localStorage.removeItem(NOTIF_STORE_KEY); } catch (err) {}
    state.vesselTrackQuery = "";
    state.vesselTrackResult = null;
    state.vesselTrackMode = "mock";
    state.restoredFromStorage = false;
    const opsSel = $("#opsSelect");
    if (opsSel) opsSel.value = state.currentOpsId;
    const authSel = $("#authUserSelect");
    if (authSel) authSel.value = state.currentUserId;
    closeModal();
    applyLoggedInUI();
    updateTopbarBadge();
    updateActiveAgentsCounter();
    updateContactCount();
    updateShipmentCount();
    updateAuthUI();
    if (state.prefs.persistState) persistAppState();
    else { try { localStorage.removeItem(SAVED_STATE_KEY); } catch (err) {} }
    renderView();
    showToast("Đã khôi phục dữ liệu mẫu ban đầu (lưu RAM).", "success");
  }

  function openSettingsModal() {
    const user = currentAuthUser();
    const role = currentAuthRole();
    openModal(
      "Cài đặt & dữ liệu",
      "Tùy chọn lưu trên trình duyệt này — bản mô phỏng",
      `<div class="settings-section">
        <div class="ship-section-title">Dữ liệu trên máy này</div>
        <label class="settings-check" for="prefPersistState">
          <input type="checkbox" id="prefPersistState" ${state.prefs.persistState ? "checked" : ""} />
          <span><strong>Tự lưu dữ liệu demo (localStorage + tệp IndexedDB)</strong><br/><span class="cell-sub">Bật: F5 không mất hồ sơ lô, liên hệ, phân bổ, lịch sử, trạng thái duyệt… và tệp đã tải lên (màn Chứng từ + tài liệu lô) được lưu trong IndexedDB trên máy này. Chưa lưu trạng thái claim/vision. Tắt: dữ liệu chỉ trong RAM, tệp lưu trên máy bị xoá.</span></span>
        </label>
        <div class="row-actions settings-actions">
          <button class="btn btn-outline" id="btnExportState" type="button">Xuất JSON sao lưu</button>
          <label class="btn btn-outline settings-file-label" for="importStateInput">Nhập JSON sao lưu</label>
          <input type="file" id="importStateInput" accept=".json,application/json" hidden />
          <button class="btn btn-soft-danger" id="btnResetDemoState" type="button">Khôi phục dữ liệu mẫu</button>
        </div>
        <div class="row-actions settings-actions">
          <span class="cell-sub" id="idbFileCount" aria-live="polite">Tệp đã lưu trên máy (IndexedDB): …</span>
          <button class="btn btn-outline" id="btnClearIdbFiles" type="button">Xoá tệp đã lưu trên máy</button>
        </div>
      </div>
      <div class="settings-section">
        <div class="ship-section-title">Hiển thị &amp; định dạng</div>
        <div class="form-row-2">
          <div>
            <label for="prefLocale">Ngôn ngữ</label>
            <select id="prefLocale" class="form-input">
              <option value="vi" ${state.prefs.locale === "vi" ? "selected" : ""}>Tiếng Việt (VI)</option>
              <option value="en" ${state.prefs.locale === "en" ? "selected" : ""}>English (EN)</option>
            </select>
          </div>
          <div>
            <label for="prefDateFormat">Định dạng ngày</label>
            <select id="prefDateFormat" class="form-input">
              ${DATE_FORMAT_OPTIONS.map((f) => `<option value="${f}" ${state.prefs.dateFormat === f ? "selected" : ""}>${f}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div>
            <label for="prefCurrency">Đơn vị hiển thị tiền tệ</label>
            <select id="prefCurrency" class="form-input">
              <option value="VND" ${state.prefs.currency === "VND" ? "selected" : ""}>VND (mặc định)</option>
              <option value="USD" ${state.prefs.currency === "USD" ? "selected" : ""}>USD (1 USD = 25.200 VNĐ)</option>
            </select>
          </div>
          <div>
            <label for="prefTimezone">Múi giờ</label>
            <select id="prefTimezone" class="form-input">
              ${TIMEZONE_OPTIONS.map((tz) => `<option value="${tz}" ${state.prefs.timezone === tz ? "selected" : ""}>${tz}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="settings-preview" id="prefsNowPreview"></div>
        <div class="upload-note">Giao diện đổi ở nút mặt trời/mặt trăng trên topbar (lưu theo tài khoản đang dùng). Định dạng ngày áp dụng cho bảng, chi tiết, in ấn, lịch sử/thông báo; ô nhập ngày vẫn nhập theo <strong>dd/mm/yyyy</strong>. Tiền tệ chỉ đổi đơn vị hiển thị (quy đổi mẫu 1 USD = 25.200 VNĐ), nhập liệu gốc vẫn là VND. Múi giờ áp dụng cho tem thời gian mới (duyệt, bình luận, lịch sử, thông báo).</div>
      </div>
      <div class="settings-section">
        <div class="ship-section-title">Tài khoản mô phỏng</div>
        <div class="settings-grid">
          <div><span class="cell-sub">Người dùng</span><strong>${escapeHtml(user.name)}</strong></div>
          <div><span class="cell-sub">Vai trò</span><strong>${escapeHtml(role.label)}</strong></div>
          <div><span class="cell-sub">Phiên</span><strong>${state.loggedIn ? "Đang đăng nhập (mô phỏng, RAM)" : "Đã đăng xuất"}</strong></div>
        </div>
      </div>`,
      `<button class="btn btn-outline" id="btnCloseSettings" type="button">Đóng</button>`
    );
    const closeBtn = $("#btnCloseSettings");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    const updatePrefsPreview = () => {
      const el = $("#prefsNowPreview");
      if (!el) return;
      const en = state.prefs.locale === "en";
      el.innerHTML = `${en ? "Now" : "Bây giờ"}: <strong>${escapeHtml(fmtD(coreNowStamp()))}</strong> (${escapeHtml(state.prefs.timezone)}) • ${en ? "Example" : "Ví dụ"}: <strong>${escapeHtml(fmtVnd(101500000))}</strong>`;
    };
    const bindPrefSelect = (sel, key) => {
      const el = $(sel);
      if (!el) return;
      el.addEventListener("change", () => {
        saveUserPrefs({ [key]: el.value }, { applyTheme: false, rerender: false });
        if (state.currentView) renderView();
        updatePrefsPreview();
        showToast(state.prefs.locale === "en" ? "Display preferences saved for this account." : "Đã lưu tùy chọn hiển thị cho tài khoản hiện tại.", "success");
      });
    };
    bindPrefSelect("#prefLocale", "locale");
    bindPrefSelect("#prefDateFormat", "dateFormat");
    bindPrefSelect("#prefCurrency", "currency");
    bindPrefSelect("#prefTimezone", "timezone");
    const prefChk = $("#prefPersistState");
    if (prefChk) prefChk.addEventListener("change", () => setPersistState(prefChk.checked));
    const exportBtn = $("#btnExportState");
    if (exportBtn) exportBtn.addEventListener("click", exportAppState);
    const importInput = $("#importStateInput");
    if (importInput) importInput.addEventListener("change", async () => {
      const file = importInput.files && importInput.files[0];
      if (file) await importAppStateFile(file);
    });
    const resetBtn = $("#btnResetDemoState");
    if (resetBtn) resetBtn.addEventListener("click", () => {
      confirmAction({
        title: "Khôi phục dữ liệu mẫu?",
        message: "Toàn bộ hồ sơ lô, liên hệ, phân bổ container, lịch sử thao tác và trạng thái duyệt sẽ quay về dữ liệu mẫu ban đầu. Tệp đã tải lên và các thay đổi trong RAM sẽ bị xoá.",
        confirmLabel: "Khôi phục dữ liệu mẫu",
        danger: true,
        onConfirm: resetDemoState
      });
    });
    const idbCountEl = $("#idbFileCount");
    countIdbFiles().then((n) => { if (idbCountEl) idbCountEl.textContent = `Tệp đã lưu trên máy (IndexedDB): ${n}`; });
    const clearIdbBtn = $("#btnClearIdbFiles");
    if (clearIdbBtn) clearIdbBtn.addEventListener("click", () => {
      clearAllIdbFiles().then(() => {
        if (idbCountEl) idbCountEl.textContent = "Tệp đã lưu trên máy (IndexedDB): 0";
        showToast("Đã xoá tệp lưu IndexedDB trên máy này (tệp trong RAM hiện tại không bị xoá).", "info");
      });
    });
    updatePrefsPreview();
  }

  // ---------- Simulated login / logout ----------
  function applyLoggedInUI() {
    const overlay = $("#loginOverlay");
    if (overlay) overlay.hidden = !!state.loggedIn;
    const logoutBtn = $("#btnLogout");
    if (logoutBtn) logoutBtn.textContent = state.loggedIn ? "Đăng xuất" : "Đăng nhập";
  }

  function logoutSimulated() {
    state.loggedIn = false;
    closeNotificationPanel();
    closeModal();
    const sel = $("#loginUserSelect");
    if (sel) sel.value = state.currentUserId;
    applyLoggedInUI();
    setTimeout(() => { const s = $("#loginUserSelect"); if (s) s.focus(); }, 50);
    showToast("Đã đăng xuất (mô phỏng). Chọn tài khoản để đăng nhập lại.", "info");
  }

  function loginSimulated(userId) {
    const user = (DATA.authUsers || []).find((u) => u.id === userId);
    if (!user) {
      showToast("Tài khoản không hợp lệ.", "error");
      return;
    }
    state.currentUserId = user.id;
    state.loggedIn = true;
    loadPrefsForCurrentUser();
    const authSel = $("#authUserSelect");
    if (authSel) authSel.value = user.id;
    applyLoggedInUI();
    updateAuthUI();
    renderView();
    showToast(`Xin chào <strong>${escapeHtml(user.name)}</strong> — vai trò <strong>${escapeHtml(currentAuthRole().label)}</strong> (đăng nhập mô phỏng, lưu RAM).`, "success");
  }

  function initLoginUI() {
    const sel = $("#loginUserSelect");
    if (sel) {
      sel.innerHTML = (DATA.authUsers || []).map((u) => {
        const r = (DATA.authRoles || {})[u.role] || {};
        return `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} — ${escapeHtml(r.label || u.role)}</option>`;
      }).join("");
      sel.value = state.currentUserId;
    }
    const submit = $("#btnLoginSubmit");
    if (submit) submit.addEventListener("click", () => loginSimulated(sel ? sel.value : state.currentUserId));
    const logoutBtn = $("#btnLogout");
    if (logoutBtn) logoutBtn.addEventListener("click", () => {
      if (state.loggedIn) logoutSimulated();
      else {
        const s = $("#loginUserSelect");
        if (s) { s.value = state.currentUserId; const o = $("#loginOverlay"); if (o) o.hidden = false; s.focus(); }
      }
    });
    applyLoggedInUI();
  }

  function initSettingsUI() {
    const btn = $("#btnSettings");
    if (btn) btn.addEventListener("click", openSettingsModal);
    loadPreferencesAndSavedState();
  }

  // ==========================================================================
  // Phase 1.15 — Light / Dark / System theme (localStorage per device)
  // ==========================================================================
  const THEME_STORAGE_KEY = "logiai-theme";
  const THEME_MODES = ["light", "dark", "system"];
  const THEME_LABELS = { light: "Sáng", dark: "Tối", system: "Theo hệ thống" };
  const THEME_ICONS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  };

  function readThemeMode() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return THEME_MODES.includes(saved) ? saved : "light";
    } catch (err) {
      return "light";
    }
  }

  function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function resolveThemeFor(mode) {
    if (mode === "dark") return "dark";
    if (mode === "system") return systemPrefersDark() ? "dark" : "light";
    return "light";
  }

  function updateThemeUI(mode, effective) {
    const btn = $("#btnThemeToggle");
    if (btn) {
      const label = `Giao diện: ${THEME_LABELS[mode] || mode} — hiển thị ${effective === "dark" ? "Tối" : "Sáng"}. Bấm để chọn giao diện.`;
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.dataset.mode = mode;
      btn.dataset.effectiveTheme = effective;
      btn.innerHTML = effective === "dark" ? THEME_ICONS.moon : THEME_ICONS.sun;
    }
    const menu = $("#themeMenu");
    if (menu) {
      $$(".theme-option").forEach((opt) => {
        const active = opt.dataset.themeMode === mode;
        opt.setAttribute("aria-checked", active ? "true" : "false");
        opt.classList.toggle("is-active", active);
      });
    }
  }

  function applyThemeMode(mode) {
    const valid = THEME_MODES.includes(mode) ? mode : "light";
    const effective = resolveThemeFor(valid);
    if (document.documentElement) {
      document.documentElement.setAttribute("data-theme", effective);
      document.documentElement.setAttribute("data-theme-mode", valid);
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch (err) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", effective === "dark" ? "#05080f" : "#1a4f9c");
    updateThemeUI(valid, effective);
    return effective;
  }

  function initThemeUI() {
    applyThemeMode(readThemeMode());
    if (window.matchMedia) {
      const mql = window.matchMedia("(prefers-color-scheme: dark)");
      const onSystemThemeChange = () => {
        if (readThemeMode() === "system") {
          const eff = applyThemeMode("system");
          showToast(`Giao diện theo hệ thống đổi sang <strong>${eff === "dark" ? "Tối" : "Sáng"}</strong>.`, "info");
        }
      };
      if (mql.addEventListener) mql.addEventListener("change", onSystemThemeChange);
      else if (mql.addListener) mql.addListener(onSystemThemeChange);
    }
    const btn = $("#btnThemeToggle");
    const menu = $("#themeMenu");
    if (!btn || !menu) return;
    const closeMenu = () => {
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        const active = menu.querySelector('.theme-option[aria-checked="true"]') || menu.querySelector(".theme-option");
        if (active) active.focus();
      }
    });
    $$(".theme-option").forEach((opt) => {
      opt.addEventListener("click", () => {
        const mode = opt.dataset.themeMode;
        const eff = applyThemeMode(mode);
        saveUserPrefs({ theme: mode }, { applyTheme: false, rerender: false });
        closeMenu();
        btn.focus();
        showToast(`Đã đổi giao diện: <strong>${THEME_LABELS[mode] || mode}</strong> (${eff === "dark" ? "Tối" : "Sáng"}, lưu trên máy này).`, "info");
      });
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !e.target.closest("#themeSwitch")) closeMenu();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) {
        closeMenu();
        btn.focus();
      }
    });
  }

  // Phase 1.13 — document auto-numbering, audit log, print & CSV helpers
  function isValidDdMmYyyy(value) {
    const str = String(value || "").trim();
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return false;
    const [d, m, y] = str.split("/").map(Number);
    if (m < 1 || m > 12 || d < 1) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function coreNowStamp() {
    const t = nowPartsInTz(new Date());
    return `${t.d}/${t.m}/${t.y} ${t.hh}:${t.mm}`;
  }

  function logCoreAction(shipmentId, action, detail) {
    if (!Array.isArray(state.coreAuditLog)) state.coreAuditLog = [];
    state.coreAuditLog.unshift({
      id: "lg-new-" + state.nextAuditId++,
      time: coreNowStamp(),
      user: currentAuthUser().name,
      role: currentAuthRole().id,
      shipmentId: shipmentId || "",
      action,
      detail: detail || ""
    });
    if (state.coreAuditLog.length > 500) state.coreAuditLog.length = 500;
  }

  function coreAllDocNumbers() {
    const set = new Set();
    (state.coreShipments || []).forEach((s) => {
      if (s.booking && s.booking.bookingNo) set.add(s.booking.bookingNo);
      if (s.quote && s.quote.quoteNo) set.add(s.quote.quoteNo);
      if (s.customs && s.customs.declarationNo) set.add(s.customs.declarationNo);
      if (s.invoice && s.invoice.invoiceNo) set.add(s.invoice.invoiceNo);
    });
    return set;
  }

  function autoCoreDocNumber(kind) {
    const prefixes = { booking: "BKG-2612-", quote: "QT-2612-", invoice: "INV-2612-", customs: "TK-2612-" };
    const prefix = prefixes[kind] || "DOC-2612-";
    const existing = coreAllDocNumbers();
    let code;
    do {
      code = prefix + String(state.nextDocSeq++).padStart(3, "0");
    } while (existing.has(code));
    return code;
  }

  function coreLabel(labels, value) {
    const found = (labels || []).find(([v]) => v === value);
    return found ? found[1] : value || "—";
  }

  function openPrintDoc(shipId, type) {
    const ship = findCoreShipment(shipId);
    if (!ship) return;
    const isQuote = type === "quote";
    const q = ship.quote || {};
    const inv = ship.invoice || {};
    const items = q.items || [];
    const itemsRows = items
      .map(
        (it, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(it.desc || "")}</td><td class="num">${Number(it.qty) || 0}</td><td>${escapeHtml(it.unit || "")}</td><td class="num">${fmtVnd(it.unitPrice)}</td><td class="num">${fmtVnd((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}</td></tr>`
      )
      .join("");
    const itemsTable = `
      <table class="print-table">
        <thead><tr><th>STT</th><th>Mô tả phí</th><th class="num">SL</th><th>Đơn vị</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th></tr></thead>
        <tbody>${itemsRows || `<tr><td colspan="6">Chưa có dòng phí chi tiết.</td></tr>`}</tbody>
      </table>`;
    let body;
    if (isQuote) {
      const total = quoteTotal(q);
      body = `
        <div class="print-doc" id="printArea">
          <div class="print-doc-head">
            <div>
              <div class="print-doc-brand">LogiAI OS Logistics</div>
              <div class="print-doc-sub">Điều hành logistics &amp; chứng từ xuất nhập khẩu</div>
            </div>
            <div class="print-doc-tag">BÁO GIÁ VẬN CHUYỂN</div>
          </div>
          <div class="print-doc-grid">
            <div><span>Số báo giá</span><strong>${escapeHtml(q.quoteNo || "—")}</strong></div>
            <div><span>Hiệu lực đến</span><strong>${escapeHtml(fmtD(q.validUntil || "—"))}</strong></div>
            <div><span>Khách hàng</span><strong>${escapeHtml(ship.customer)}</strong></div>
            <div><span>Lô hàng</span><strong>${escapeHtml(ship.id)}</strong></div>
            <div><span>Tuyến</span><strong>${escapeHtml(ship.route)}</strong></div>
            <div><span>Phương thức / Dịch vụ</span><strong>${escapeHtml(ship.mode)} • ${escapeHtml(ship.service || "")}</strong></div>
            <div><span>Incoterm</span><strong>${escapeHtml(ship.incoterm || "—")}</strong></div>
            <div><span>ETD / ETA</span><strong>${escapeHtml(fmtD(ship.etd || "—"))} → ${escapeHtml(fmtD(ship.eta || "—"))}</strong></div>
          </div>
          ${itemsTable}
          <div class="print-total">Tổng cộng: <strong>${fmtVnd(total)}</strong></div>
          ${q.note ? `<div class="print-note">Ghi chú: ${escapeHtml(q.note)}</div>` : ""}
          <div class="print-foot">Bản mô phỏng — không có giá trị pháp lý. Ngày lập: ${fmtD(coreDemoToday())} • Người lập: ${escapeHtml(ship.owner || "—")}</div>
        </div>`;
      openModal(
        `In báo giá ${q.quoteNo || ship.id}`,
        `${ship.id} • ${ship.customer} • ${fmtVnd(total)}`,
        body,
        `<button class="btn btn-outline" id="btnClosePrint" type="button">Đóng</button><button class="btn btn-primary" id="btnDoPrint" type="button">In / Lưu PDF</button>`
      );
    } else {
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      const remaining = Math.max(0, amount - paid);
      const st = coreInvoiceState(inv);
      const payRows = (inv.payments || [])
        .map((p) => `<tr><td>${escapeHtml(fmtD(p.date || ""))}</td><td>${escapeHtml(p.method || "")}</td><td>${escapeHtml(p.ref || "")}</td><td class="num">${fmtVnd(p.amount)}</td></tr>`)
        .join("");
      body = `
        <div class="print-doc" id="printArea">
          <div class="print-doc-head">
            <div>
              <div class="print-doc-brand">LogiAI OS Logistics</div>
              <div class="print-doc-sub">Điều hành logistics &amp; chứng từ xuất nhập khẩu</div>
            </div>
            <div class="print-doc-tag">HÓA ĐƠN THANH TOÁN</div>
          </div>
          <div class="print-doc-grid">
            <div><span>Số hóa đơn</span><strong>${escapeHtml(inv.invoiceNo || "—")}</strong></div>
            <div><span>Trạng thái</span><strong>${escapeHtml(st.label)}</strong></div>
            <div><span>Ngày phát hành</span><strong>${escapeHtml(fmtD(inv.issuedAt || "—"))}</strong></div>
            <div><span>Hạn thanh toán</span><strong>${escapeHtml(fmtD(inv.dueDate || "—"))}</strong></div>
            <div><span>Khách hàng</span><strong>${escapeHtml(ship.customer)}</strong></div>
            <div><span>Lô hàng</span><strong>${escapeHtml(ship.id)}</strong></div>
            <div><span>Tuyến</span><strong>${escapeHtml(ship.route)}</strong></div>
            <div><span>Phương thức / Dịch vụ</span><strong>${escapeHtml(ship.mode)} • ${escapeHtml(ship.service || "")}</strong></div>
          </div>
          ${itemsTable}
          <div class="print-total">Tổng hóa đơn: <strong>${fmtVnd(amount)}</strong></div>
          <div class="print-summary">
            <div><span>Đã thu</span><strong>${fmtVnd(paid)}</strong></div>
            <div><span>Còn lại</span><strong>${fmtVnd(remaining)}</strong></div>
          </div>
          ${(inv.payments || []).length ? `<div class="print-sub">Lịch sử thanh toán</div><table class="print-table"><thead><tr><th>Ngày</th><th>Phương thức</th><th>Mã tham chiếu</th><th class="num">Số tiền</th></tr></thead><tbody>${payRows}</tbody></table>` : ""}
          ${inv.note ? `<div class="print-note">Ghi chú: ${escapeHtml(inv.note)}</div>` : ""}
          <div class="print-foot">Bản mô phỏng — không có giá trị pháp lý. Ngày lập: ${fmtD(coreDemoToday())} • Người lập: ${escapeHtml(ship.owner || "—")}</div>
        </div>`;
      openModal(
        `In hóa đơn ${inv.invoiceNo || ship.id}`,
        `${ship.id} • ${ship.customer} • ${st.label}`,
        body,
        `<button class="btn btn-outline" id="btnClosePrint" type="button">Đóng</button><button class="btn btn-primary" id="btnDoPrint" type="button">In / Lưu PDF</button>`
      );
    }
    const closeBtn = $("#btnClosePrint");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    const printBtn = $("#btnDoPrint");
    if (printBtn) {
      printBtn.addEventListener("click", () => {
        if (typeof window.print === "function") window.print();
      });
    }
  }

  // Phase 1.18 — shared export rows (CSV + Excel), report printing, bulk delete
  function buildShipmentExportRows(rows) {
    const header = ["Mã lô", "Mảng", "Khách hàng", "Tuyến", "Phương thức", "Dịch vụ", "Incoterm", "ETD", "ETA", "Người phụ trách", "Chặng", "Booking", "Số booking", "Báo giá", "Số báo giá", "Tổng báo giá (VNĐ)", "Tờ khai", "Số tờ khai", "Hóa đơn", "Số hóa đơn", "Giá trị hóa đơn (VNĐ)", "Đã thu (VNĐ)", "Còn lại (VNĐ)", "Công việc", "Chờ duyệt"];
    const data = rows.map((s) => {
      const ops = (DATA.operations || []).find((o) => o.id === s.opsId);
      const bk = s.booking || {};
      const q = s.quote || {};
      const c = s.customs || {};
      const inv = s.invoice || {};
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      const tasks = s.tasks || [];
      const doneTasks = tasks.filter((t) => t.done).length;
      const pending = (s.approvals || []).filter((a) => a.status === "pending").length;
      return [
        s.id, ops ? ops.shortName || ops.name : s.opsId, s.customer, s.route, s.mode, s.service, s.incoterm, s.etd, s.eta, s.owner, shipStageLabel(s.stage),
        coreLabel(SHIP_BOOKING_STATUS, bk.status), bk.bookingNo,
        coreLabel(SHIP_QUOTE_STATUS, q.status), q.quoteNo, quoteTotal(q),
        coreLabel(SHIP_CUSTOMS_STATUS, c.status), c.declarationNo,
        coreInvoiceState(inv).label, inv.invoiceNo, amount, paid, Math.max(0, amount - paid),
        `${doneTasks}/${tasks.length}`, pending
      ];
    });
    return { header, rows: data };
  }

  function exportCoreShipmentsCsv() {
    const rows = (state.coreShipments || []).filter(shipMatchesFilter);
    if (!rows.length) {
      showToast("Không có lô hàng phù hợp để xuất CSV.", "info");
      return;
    }
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const table = buildShipmentExportRows(rows);
    const lines = [table.header.map(esc).join(",")].concat(table.rows.map((r) => r.map(esc).join(",")));
    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lo-hang.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Đã xuất ${rows.length} lô hàng ra tệp CSV (tải về máy).`, "success");
  }

  function downloadExcelWorkbook(filename, sheetName, table) {
    const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeSheet = String(sheetName || "Sheet1").replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Sheet1";
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta http-equiv="content-type" content="text/html; charset=UTF-8" /><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${esc(safeSheet)}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1"><thead><tr>${table.header.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
    const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCoreShipmentsExcel() {
    const rows = (state.coreShipments || []).filter(shipMatchesFilter);
    if (!rows.length) {
      showToast("Không có lô hàng phù hợp để xuất Excel.", "info");
      return;
    }
    downloadExcelWorkbook("lo-hang.xls", "Lô hàng", buildShipmentExportRows(rows));
    showToast(`Đã xuất ${rows.length} lô hàng ra tệp Excel (.xls, dữ liệu RAM).`, "success");
  }

  function exportSelectedShipmentsExcel() {
    const ids = state.shipSelected instanceof Set ? state.shipSelected : new Set();
    const rows = (state.coreShipments || []).filter((s) => ids.has(s.id));
    if (!rows.length) {
      showToast("Chưa chọn lô hàng nào để xuất Excel.", "info");
      return;
    }
    downloadExcelWorkbook("lo-hang-da-chon.xls", "Lô hàng đã chọn", buildShipmentExportRows(rows));
    showToast(`Đã xuất ${rows.length} lô hàng đã chọn ra tệp Excel (.xls).`, "success");
  }

  function bulkDeleteSelectedShipments() {
    if (!requirePermission("shipment.delete", "xoá lô hàng")) return;
    if (!(state.shipSelected instanceof Set)) state.shipSelected = new Set();
    const ids = Array.from(state.shipSelected).filter((id) => (state.coreShipments || []).some((s) => s.id === id));
    if (!ids.length) {
      showToast("Chưa chọn lô hàng nào.", "info");
      return;
    }
    confirmAction({
      title: "Xoá các lô đã chọn",
      message: `Bạn có chắc muốn xoá <strong>${ids.length}</strong> lô hàng đã chọn? Có thể hoàn tác ngay sau khi xoá.`,
      confirmLabel: "Xoá đã chọn",
      danger: true,
      onConfirm: () => {
        const picked = (state.coreShipments || []).map((s, i) => ({ s, i })).filter((x) => ids.includes(x.s.id)).sort((a, b) => b.i - a.i);
        const items = [];
        picked.forEach(({ s }) => {
          const idx = (state.coreShipments || []).findIndex((x) => x.id === s.id);
          if (idx < 0) return;
          const [removed] = state.coreShipments.splice(idx, 1);
          const qIdx = (DATA.shipments || []).findIndex((row) => row.id === removed.id);
          let queueRow = null;
          if (qIdx >= 0) queueRow = DATA.shipments.splice(qIdx, 1)[0];
          logCoreAction(removed.id, "Xoá lô hàng", `${removed.id} — ${removed.customer} (hàng loạt)`);
          items.push({ index: idx, queueIndex: qIdx, queueRow, data: removed });
        });
        if (state.selectedShipId && ids.includes(state.selectedShipId)) {
          state.selectedShipId = state.coreShipments[0] ? state.coreShipments[0].id : null;
          state.shipTab = "overview";
        }
        state.shipSelected = new Set();
        const binId = pushRecycleBin({ type: "shipmentBatch", items, label: `${items.length} lô đã chọn` });
        renderView();
        updateShipmentCount();
        updateTopbarBadge();
        showUndoToast(`Đã xoá <strong>${items.length}</strong> lô hàng đã chọn khỏi hồ sơ nghiệp vụ.`, binId, "info");
      }
    });
  }

  function openShipReportPrint() {
    const rows = getFilteredSortedShipments();
    if (!rows.length) {
      showToast("Không có lô hàng phù hợp để in báo cáo.", "info");
      return;
    }
    const total = rows.length;
    const openCount = rows.filter((s) => s.stage !== "closed").length;
    const pendingCount = rows.reduce((n, s) => n + (s.approvals || []).filter((a) => a.status === "pending").length, 0);
    const receivable = rows.reduce((sum, s) => {
      const inv = s.invoice || {};
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      return inv.invoiceNo && amount > paid ? sum + (amount - paid) : sum;
    }, 0);
    const stageCounts = (DATA.shipmentStages || []).map((st) => [st.label, rows.filter((s) => s.stage === st.id).length]).filter((x) => x[1] > 0).map((x) => `${x[0]}: ${x[1]}`).join(", ");
    const trs = rows.map((s) => {
      const inv = s.invoice || {};
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      return `<tr><td>${escapeHtml(s.id)}</td><td>${escapeHtml(s.customer)}</td><td>${escapeHtml(s.route || "—")}</td><td>${escapeHtml(shipStageLabel(s.stage))}</td><td>${escapeHtml(fmtD(s.etd || "—"))}</td><td>${escapeHtml(fmtD(s.eta || "—"))}</td><td class="num">${fmtVnd(amount)}</td><td class="num">${fmtVnd(paid)}</td><td class="num">${fmtVnd(Math.max(0, amount - paid))}</td></tr>`;
    }).join("");
    const filterBits = [];
    if (state.shipSearch) filterBits.push(`từ khoá “${escapeHtml(state.shipSearch)}”`);
    if (state.shipStageFilter && state.shipStageFilter !== "all") filterBits.push(`chặng “${escapeHtml(shipStageLabel(state.shipStageFilter))}”`);
    const defaultSort = !state.shipSortKey || state.shipSortKey === "default";
    const sortNote = defaultSort ? "Thứ tự mặc định (mới tạo ở trên)" : `${(SHIP_SORT_DEFS[state.shipSortKey] || SHIP_SORT_DEFS.id).label} (${state.shipSortDir === "desc" ? "giảm dần" : "tăng dần"})`;
    const body = `
      <div class="print-doc" id="printArea">
        <div class="print-doc-head">
          <div>
            <div class="print-doc-brand">LogiAI OS Logistics</div>
            <div class="print-doc-sub">Điều hành logistics &amp; chứng từ xuất nhập khẩu</div>
          </div>
          <div class="print-doc-tag">BÁO CÁO TỔNG HỢP LÔ HÀNG</div>
        </div>
        <div class="print-doc-grid">
          <div><span>Thời điểm lập</span><strong>${escapeHtml(coreNowStamp())}</strong></div>
          <div><span>Mảng vận hành</span><strong>${escapeHtml(getOps().shortName || getOps().name || "—")}</strong></div>
          <div><span>Tổng lô (theo bộ lọc)</span><strong>${total}</strong></div>
          <div><span>Đang xử lý</span><strong>${openCount}</strong></div>
          <div><span>Yêu cầu chờ duyệt</span><strong>${pendingCount}</strong></div>
          <div><span>Công nợ phải thu</span><strong>${fmtVnd(receivable)}</strong></div>
          <div class="print-grid-full"><span>Phân bố theo chặng</span><strong>${escapeHtml(stageCounts || "—")}</strong></div>
        </div>
        <table class="print-table">
          <thead><tr><th>Mã lô</th><th>Khách hàng</th><th>Tuyến</th><th>Chặng</th><th>ETD</th><th>ETA</th><th class="num">Hóa đơn</th><th class="num">Đã thu</th><th class="num">Còn lại</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
        ${filterBits.length || !defaultSort ? `<div class="print-note">${filterBits.length ? "Bộ lọc đang áp dụng: " + filterBits.join(" • ") + ". " : ""}Thứ tự: ${escapeHtml(sortNote)}.</div>` : ""}
        <div class="print-foot">Bản mô phỏng — không có giá trị pháp lý. Ngày lập: ${fmtD(coreDemoToday())} • Người lập: ${escapeHtml(currentAuthUser().name)}</div>
      </div>`;
    openModal("In báo cáo lô hàng", `${total} lô • ${getOps().shortName || ""} • dữ liệu RAM`, body, `<button class="btn btn-outline" id="btnClosePrint" type="button">Đóng</button><button class="btn btn-primary" id="btnDoPrint" type="button">In / Lưu PDF</button>`);
    const closeBtn = $("#btnClosePrint");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    const printBtn = $("#btnDoPrint");
    if (printBtn) printBtn.addEventListener("click", () => { if (typeof window.print === "function") window.print(); });
  }

  // Phase 1.14 — CSV import/template, rate card suggestion, history CSV
  function csvEscape(v) {
    return `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
  }

  function parseCsvText(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    const src = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
        } else { cell += ch; }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell); cell = "";
      } else if (ch === "\n") {
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else if (ch !== "\r") {
        cell += ch;
      }
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
  }

  function resolveOpsIdFromCsv(text) {
    const t = String(text || "").trim().toLowerCase();
    if (!t) return state.currentOpsId || "ops-export";
    const ops = (DATA.operations || []).find((o) =>
      [o.id, o.name, o.shortName].some((v) => String(v || "").trim().toLowerCase() === t)
    );
    return ops ? ops.id : null;
  }

  function downloadShipmentCsvTemplate() {
    const header = ["Mã lô", "Mảng", "Khách hàng", "Tuyến", "Phương thức", "Dịch vụ", "Incoterm", "ETD", "ETA", "Người phụ trách", "Hàng hoá", "HS Code", "Số kiện", "Gross kg", "CBM", "Ghi chú"];
    const example = ["SHP-261301", "Xuất khẩu US / EU (Sea & Air)", "Công ty Mẫu", "Hải Phòng → Los Angeles", "FCL 2×40'HC", "FCL export", "FOB", "20/12/2026", "26/12/2026", "Nguyễn Thu Hà", "Hàng điện tử", "85176299", "120", "2500", "18.5", "Lô nhập từ CSV mẫu"];
    const csv = "\uFEFF" + [header, example].map((r) => r.map(csvEscape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mau-nhap-lo-hang.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Đã tải tệp mẫu CSV nhập lô hàng (mau-nhap-lo-hang.csv).", "success");
  }

  async function importShipmentsFromFile(file) {
    if (!requirePermission("shipment.create", "nhập CSV lô hàng")) return;
    if (!file) return;
    if (!/\.csv$/i.test(file.name || "") && !/csv/i.test(file.type || "")) {
      showToast("Chỉ nhận tệp .csv (CSV). Vui lòng chọn lại.", "error");
      return;
    }
    if (Number(file.size) > 2 * 1024 * 1024) {
      showToast("Tệp CSV quá lớn (giới hạn 2 MB cho bản demo).", "error");
      return;
    }
    let table;
    try {
      table = parseCsvText(await file.text());
    } catch (err) {
      showToast("Không đọc được tệp CSV.", "error");
      return;
    }
    if (!table.length) { showToast("Tệp CSV trống.", "error"); return; }
    const openResult = (bodyHtml, sub) => {
      openModal("Kết quả nhập CSV lô hàng", sub, bodyHtml, `<button class="btn btn-primary" id="btnCloseImportResult" type="button">Đóng</button>`);
      const b = $("#btnCloseImportResult");
      if (b) b.addEventListener("click", closeModal);
    };
    if (table.length < 2) {
      openResult(`<div class="upload-empty">Tệp chỉ có dòng tiêu đề, không có dòng dữ liệu.</div>`, file.name);
      return;
    }
    const headers = table[0].map((h) => String(h || "").trim().toLowerCase());
    const col = (...names) => {
      for (const n of names) {
        const idx = headers.indexOf(String(n).trim().toLowerCase());
        if (idx >= 0) return idx;
      }
      return -1;
    };
    const c = {
      id: col("Mã lô"), ops: col("Mảng"), customer: col("Khách hàng"), route: col("Tuyến"), mode: col("Phương thức"), service: col("Dịch vụ"), incoterm: col("Incoterm"), etd: col("ETD"), eta: col("ETA"), owner: col("Người phụ trách"), cargo: col("Hàng hoá"), hs: col("HS Code", "HS"), cartons: col("Số kiện"), gross: col("Gross kg", "Gross"), cbm: col("CBM"), note: col("Ghi chú")
    };
    const missingCols = [];
    if (c.customer < 0) missingCols.push("Khách hàng");
    if (c.route < 0) missingCols.push("Tuyến");
    if (c.etd < 0) missingCols.push("ETD");
    if (c.eta < 0) missingCols.push("ETA");
    if (missingCols.length) {
      openResult(`<div class="upload-empty">CSV thiếu cột bắt buộc: ${escapeHtml(missingCols.join(", "))}.</div><div class="upload-note">Cột bắt buộc: Khách hàng, Tuyến, ETD, ETA (dd/mm/yyyy). Bấm “Tải mẫu CSV” để xem đúng định dạng.</div>`, file.name);
      return;
    }
    const existingIds = new Set([...(state.coreShipments || []).map((s) => s.id), ...((DATA.shipments || []).map((s) => s.id))]);
    const imported = [];
    const errors = [];
    const dataRows = table.slice(1);
    dataRows.forEach((r, i) => {
      const lineNo = i + 2;
      const val = (idx) => (idx >= 0 && r[idx] != null ? String(r[idx]).trim() : "");
      try {
        const customer = val(c.customer);
        const route = val(c.route);
        const etd = val(c.etd);
        const eta = val(c.eta);
        if (!customer) throw new Error("thiếu Khách hàng");
        if (!route) throw new Error("thiếu Tuyến");
        if (!isValidDdMmYyyy(etd)) throw new Error("ETD phải theo định dạng dd/mm/yyyy");
        if (!isValidDdMmYyyy(eta)) throw new Error("ETA phải theo định dạng dd/mm/yyyy");
        const opsRaw = val(c.ops);
        const opsId = resolveOpsIdFromCsv(opsRaw);
        if (!opsId) throw new Error(`Mảng “${opsRaw}” không hợp lệ (VD: Xuất khẩu US / EU (Sea & Air))`);
        const idRaw = val(c.id);
        if (idRaw) {
          if (!/^(SHP|IMP|DOM)-[0-9]{3,}$/i.test(idRaw)) throw new Error("Mã lô phải có dạng SHP-xxxxxx / IMP-xxxxxx / DOM-xxxxxx");
          if (existingIds.has(idRaw)) throw new Error(`mã ${idRaw} đã tồn tại`);
        }
        const toNum = (raw, label) => {
          const n = Number(String(raw || "0").replace(/,/g, "").trim() || 0);
          if (!Number.isFinite(n) || n < 0) throw new Error(`${label} phải là số ≥ 0`);
          return n;
        };
        const cartons = toNum(val(c.cartons), "Số kiện");
        const grossKg = toNum(val(c.gross), "Gross kg");
        const cbm = toNum(val(c.cbm), "CBM");
        const id = idRaw || newCoreShipmentCode(opsId);
        if (existingIds.has(id)) throw new Error(`mã ${id} đã tồn tại`);
        const mode = val(c.mode) || (opsId === "ops-import" ? "LCL" : "FCL 20'DC");
        const service = val(c.service) || (opsId === "ops-import" ? "FCL import" : opsId === "ops-domestic" ? "Domestic" : "FCL export");
        const incoterm = val(c.incoterm) || "FOB";
        const owner = val(c.owner) || currentAuthUser().name;
        const cargo = val(c.cargo);
        const hsCode = val(c.hs);
        const note = val(c.note);
        const created = {
          id, opsId, customer, route, mode, service, incoterm, etd, eta, owner, cargo, hsCode, cartons, grossKg, cbm, note,
          stage: "new",
          createdAt: coreDemoToday(),
          updatedAt: coreDemoToday(),
          booking: { status: "draft", carrier: "", bookingNo: "", vessel: "", voyage: "", siCutoff: "", cfsCutoff: "", etd: "", eta: "", containers: [], note: "" },
          quote: { status: "draft", quoteNo: "", validUntil: "", currency: "VND", items: [], note: "" },
          customs: { status: "draft", declarationNo: "", type: opsId === "ops-import" ? "Nhập khẩu" : "Xuất khẩu", office: "", submittedAt: "", clearedAt: "", note: "" },
          invoice: { invoiceNo: "", issuedAt: "", dueDate: "", amount: 0, paidAmount: 0, payments: [], note: "" },
          tasks: [],
          approvals: []
        };
        state.coreShipments.push(created);
        existingIds.add(id);
        if (Array.isArray(DATA.shipments)) {
          DATA.shipments.push({ id, opsId, customer, route, mode, etd, eta, status: "good", statusLabel: "Mới tạo", nextAction: "Tạo booking & bổ sung chứng từ", owner, fromCoreScreen: true });
        }
        logCoreAction(id, "Nhập CSV lô hàng", `${customer} • ${route} • dòng ${lineNo}`);
        imported.push(created);
      } catch (err) {
        errors.push({ line: lineNo, message: err && err.message ? err.message : String(err) });
      }
    });
    if (imported.length) {
      state.selectedShipId = imported[0].id;
      state.shipTab = "overview";
      renderView();
      updateShipmentCount();
    }
    const errorsHtml = errors.length
      ? `<div class="ship-section-title">Dòng lỗi / bỏ qua (${errors.length})</div>
         <div class="table-wrap"><table class="quote-items-table"><thead><tr><th>Dòng</th><th>Lý do</th></tr></thead><tbody>${errors.map((e) => `<tr><td class="tabular">${e.line}</td><td>${escapeHtml(e.message)}</td></tr>`).join("")}</tbody></table></div>`
      : "";
    const okHtml = imported.length
      ? `<div class="upload-note">Đã nhập <strong>${imported.length}</strong> lô: ${imported.map((s) => `<strong>${escapeHtml(s.id)}</strong> — ${escapeHtml(s.customer)}`).join("; ")}. Các lô mới ở chặng “Mới tạo”.</div>`
      : `<div class="upload-empty">Không có dòng hợp lệ nào được nhập.</div>`;
    openResult(
      `${okHtml}${errorsHtml}<div class="upload-note">Cột bắt buộc: Khách hàng, Tuyến, ETD, ETA (dd/mm/yyyy). Cột tuỳ chọn: Mã lô (để trống sẽ tự sinh), Mảng, Phương thức, Dịch vụ, Incoterm, Người phụ trách, Hàng hoá, HS Code, Số kiện, Gross kg, CBM, Ghi chú. Dữ liệu nhập lưu RAM.</div>`,
      `${file.name} • ${dataRows.length} dòng dữ liệu • ${imported.length} thành công • ${errors.length} lỗi`
    );
    if (imported.length) {
      showToast(`Đã nhập ${imported.length} lô từ CSV${errors.length ? ` (${errors.length} dòng lỗi/bỏ qua)` : ""}.`, errors.length ? "info" : "success");
    } else {
      showToast(`Không nhập được dòng nào — ${errors.length} dòng lỗi.`, "error");
    }
  }

  function exportShipHistoryCsv(shipId) {
    const entries = (state.coreAuditLog || []).filter((e) => e.shipmentId === shipId);
    if (!entries.length) {
      showToast("Chưa có lịch sử để xuất cho lô này.", "info");
      return;
    }
    const header = ["Thời gian", "Người dùng", "Vai trò", "Mã lô", "Hành động", "Chi tiết"];
    const lines = [header.map(csvEscape).join(",")];
    entries.forEach((e) => {
      const roleLabel = ((DATA.authRoles || {})[e.role] || {}).label || e.role || "";
      lines.push([e.time, e.user, roleLabel, e.shipmentId, e.action, e.detail].map(csvEscape).join(","));
    });
    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lich-su-${shipId || "lo-hang"}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Đã xuất ${entries.length} mục lịch sử của lô ${escapeHtml(shipId)} ra CSV.`, "success");
  }

  function findRateCardForShip(ship) {
    const mode = String((ship && ship.mode) || "").trim().toLowerCase();
    return (DATA.rateCardTemplates || []).find((r) => String(r.mode || "").trim().toLowerCase() === mode) || null;
  }

  function buildRateCardQuote(ship) {
    const tpl = findRateCardForShip(ship);
    if (!tpl) return { error: `Chưa có rate card cho phương thức “${(ship && ship.mode) || "—"}”.` };
    const routeLabel = String((ship && ship.route) || "—").replace(/\s*→\s*/g, " → ");
    const items = [];
    if (tpl.kind === "fcl") {
      const n = Number(tpl.containers) || 1;
      items.push({ desc: `Ocean freight ${routeLabel}`, qty: n, unit: tpl.unit, unitPrice: tpl.oceanUnitPrice });
      items.push({ desc: "THC cảng đi", qty: n, unit: "container", unitPrice: tpl.thcUnitPrice });
      items.push({ desc: "Phí chứng từ (B/L, manifest)", qty: 1, unit: "lô", unitPrice: tpl.docsFee });
      items.push({ desc: "Phí nâng hạ / CFS", qty: n, unit: "container", unitPrice: tpl.cfsUnitPrice });
    } else if (tpl.kind === "lcl") {
      const cbm = Number(ship.cbm) || 0;
      if (!(cbm > 0)) return { error: "Lô chưa có thể tích CBM để tính rate card LCL." };
      items.push({ desc: `LCL ocean freight ${routeLabel}`, qty: cbm, unit: "CBM", unitPrice: tpl.oceanUnitPrice });
      items.push({ desc: "CFS / đóng ghép", qty: cbm, unit: "CBM", unitPrice: tpl.cfsUnitPrice });
      items.push({ desc: "THC cảng đích", qty: 1, unit: "lô", unitPrice: tpl.thcFee });
      items.push({ desc: "Phí chứng từ (HBL/DO)", qty: 1, unit: "lô", unitPrice: tpl.docsFee });
    } else if (tpl.kind === "air") {
      const kg = Number(ship.grossKg) || 0;
      if (!(kg > 0)) return { error: "Lô chưa có Gross kg để tính rate card hàng không." };
      items.push({ desc: `Air freight ${routeLabel}`, qty: kg, unit: "kg", unitPrice: tpl.oceanUnitPrice });
      items.push({ desc: "Phí chứng từ (AWB)", qty: 1, unit: "lô", unitPrice: tpl.docsFee });
    } else {
      items.push({ desc: `Road freight ${routeLabel}`, qty: 1, unit: "chuyến", unitPrice: tpl.oceanUnitPrice });
      items.push({ desc: "Phí chứng từ", qty: 1, unit: "lô", unitPrice: tpl.docsFee });
    }
    const total = items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0);
    return { tpl, items, total };
  }

  function setSidebarOpen(open) {
    const shell = document.querySelector(".app-shell");
    if (!shell) return;
    shell.classList.toggle("sidebar-open", open);
    const backdrop = $("#sidebarBackdrop");
    if (backdrop) backdrop.hidden = !open;
    const menuBtn = $("#btnMenu");
    if (menuBtn) menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function showToast(msg, type = "info", opts = {}) {
    const container = $("#toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.setAttribute("role", "status");
    const actionLabel = opts && opts.actionLabel ? String(opts.actionLabel) : "";
    el.innerHTML = `<span>${msg}</span>` + (actionLabel ? `<button type="button" class="toast-undo-btn">${escapeHtml(actionLabel)}</button>` : "");
    if (actionLabel && opts && typeof opts.onAction === "function") {
      const btn = el.querySelector(".toast-undo-btn");
      if (btn) btn.addEventListener("click", () => {
        el.remove();
        try { opts.onAction(); } catch (err) {}
      });
    }
    container.appendChild(el);
    const duration = opts && Number(opts.duration) > 0 ? Number(opts.duration) : 3800;
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(-6px)";
      el.style.transition = "all 0.25s";
      setTimeout(() => el.remove(), 260);
    }, duration);
  }

  function confirmAction(opts = {}) {
    const {
      title = "Xác nhận",
      message = "",
      confirmLabel = "Xác nhận",
      cancelLabel = "Huỷ",
      danger = false,
      onConfirm = null
    } = opts;
    openModal(
      title,
      "Thao tác cần xác nhận",
      `<div class="confirm-body">
        <div class="confirm-message">${message}</div>
        <div class="upload-note">Bản mô phỏng: thao tác chỉ thay đổi dữ liệu RAM trên trình duyệt này.</div>
      </div>`,
      `<button class="btn btn-outline" id="btnConfirmCancel" type="button">${escapeHtml(cancelLabel)}</button>
       <button class="btn ${danger ? "btn-soft-danger" : "btn-primary"}" id="btnConfirmOk" type="button">${escapeHtml(confirmLabel)}</button>`
    );
    const cancelBtn = $("#btnConfirmCancel");
    if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
    const okBtn = $("#btnConfirmOk");
    if (okBtn) {
      okBtn.addEventListener("click", () => {
        closeModal();
        if (typeof onConfirm === "function") onConfirm();
      });
    }
    if (cancelBtn) cancelBtn.focus();
  }

  // ==========================================================================
  // Phase 1.16 — Soft delete / undo, form dirty-guard & cross-field validation
  // ==========================================================================
  function pushRecycleBin(entry) {
    if (!Array.isArray(state.recycleBin)) state.recycleBin = [];
    const id = "bin-" + (Number(state.nextBinId) || 1);
    state.nextBinId = (Number(state.nextBinId) || 1) + 1;
    const record = Object.assign({ id, deletedAt: coreNowStamp(), deletedBy: currentAuthUser().name }, entry);
    state.recycleBin.unshift(record);
    if (state.recycleBin.length > 30) state.recycleBin.length = 30;
    return id;
  }

  function restoreRecycleEntry(binId) {
    const bin = state.recycleBin || [];
    const idx = bin.findIndex((b) => b.id === binId);
    if (idx < 0) return null;
    const rec = bin[idx];
    let label = rec.label || "dữ liệu";
    if (rec.type === "shipmentBatch" || rec.type === "contactBatch") {
      const items = (Array.isArray(rec.items) ? rec.items : []).slice().sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
      let restored = 0;
      let firstShip = null;
      items.forEach((it) => {
        if (rec.type === "shipmentBatch") {
          const ship = it.data;
          if (!ship || (state.coreShipments || []).some((s) => s.id === ship.id)) return;
          state.coreShipments.splice(Math.max(0, Math.min(Number(it.index) || 0, state.coreShipments.length)), 0, ship);
          if (it.queueRow && Array.isArray(DATA.shipments) && !DATA.shipments.some((r) => r.id === it.queueRow.id)) {
            DATA.shipments.splice(Math.min(Number(it.queueIndex) || 0, DATA.shipments.length), 0, it.queueRow);
          }
          syncShipFilesToIdb(ship);
          if (!firstShip) firstShip = ship;
          restored++;
        } else {
          const c = it.data;
          if (!c || (state.contacts || []).some((x) => x.id === c.id)) return;
          state.contacts.splice(Math.max(0, Math.min(Number(it.index) || 0, state.contacts.length)), 0, c);
          restored++;
        }
      });
      if (firstShip) {
        state.selectedShipId = firstShip.id;
        state.currentOpsId = firstShip.opsId || state.currentOpsId;
        const opsSel = $("#opsSelect");
        if (opsSel) opsSel.value = state.currentOpsId;
      }
      label = rec.type === "shipmentBatch" ? `${restored} lô đã chọn` : `${restored} liên hệ đã chọn`;
    } else if (rec.type === "shipment") {
      const ship = rec.data;
      if (!ship || (state.coreShipments || []).some((s) => s.id === ship.id)) { bin.splice(idx, 1); return null; }
      const at = Math.max(0, Math.min(Number(rec.index) || 0, state.coreShipments.length));
      state.coreShipments.splice(at, 0, ship);
      if (rec.queueRow && Array.isArray(DATA.shipments) && !DATA.shipments.some((r) => r.id === rec.queueRow.id)) {
        DATA.shipments.splice(Math.min(Number(rec.queueIndex) || 0, DATA.shipments.length), 0, rec.queueRow);
      }
      state.selectedShipId = ship.id;
      state.currentOpsId = ship.opsId || state.currentOpsId;
      const opsSel = $("#opsSelect");
      if (opsSel) opsSel.value = state.currentOpsId;
      label = `lô ${ship.id}`;
    } else if (rec.type === "contact") {
      const c = rec.data;
      if (!c || state.contacts.some((x) => x.id === c.id)) { bin.splice(idx, 1); return null; }
      state.contacts.splice(Math.max(0, Math.min(Number(rec.index) || 0, state.contacts.length)), 0, c);
      label = `liên hệ ${c.name}`;
    } else if (rec.type === "container") {
      const alloc = (state.containerAllocations || []).find((a) => a.id === rec.allocId);
      if (!alloc || !rec.data) { bin.splice(idx, 1); return null; }
      alloc.containers = alloc.containers || [];
      if (alloc.containers.some((c) => c.id === rec.data.id)) { bin.splice(idx, 1); return null; }
      alloc.containers.splice(Math.max(0, Math.min(Number(rec.index) || 0, alloc.containers.length)), 0, rec.data);
      label = `container ${rec.data.no}`;
    } else if (rec.type === "shipDoc") {
      const ship = findCoreShipment(rec.shipmentId);
      if (!ship || !rec.data) { bin.splice(idx, 1); return null; }
      ship.documents = ship.documents || [];
      if (ship.documents.some((d) => d.id === rec.data.id)) { bin.splice(idx, 1); return null; }
      ship.documents.splice(Math.max(0, Math.min(Number(rec.index) || 0, ship.documents.length)), 0, rec.data);
      label = `tài liệu ${rec.data.name}`;
      syncShipFilesToIdb(ship);
    } else if (rec.type === "quoteItem") {
      const ship = findCoreShipment(rec.shipmentId);
      if (!ship || !rec.data) { bin.splice(idx, 1); return null; }
      ship.quote = ship.quote || {};
      ship.quote.items = ship.quote.items || [];
      ship.quote.items.splice(Math.max(0, Math.min(Number(rec.index) || 0, ship.quote.items.length)), 0, rec.data);
      label = `dòng phí ${rec.data.desc || "(chưa đặt tên)"}`;
    } else if (rec.type === "payment") {
      const ship = findCoreShipment(rec.shipmentId);
      if (!ship || !ship.invoice || !rec.data) { bin.splice(idx, 1); return null; }
      ship.invoice.payments = ship.invoice.payments || [];
      if (ship.invoice.payments.some((p) => p.id === rec.data.id)) { bin.splice(idx, 1); return null; }
      ship.invoice.payments.splice(Math.max(0, Math.min(Number(rec.index) || 0, ship.invoice.payments.length)), 0, rec.data);
      ship.invoice.paidAmount = ship.invoice.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      label = `thanh toán ${fmtVnd(rec.data.amount)}`;
    } else if (rec.type === "task") {
      const ship = findCoreShipment(rec.shipmentId);
      if (!ship || !rec.data) { bin.splice(idx, 1); return null; }
      ship.tasks = ship.tasks || [];
      if (ship.tasks.some((t) => t.id === rec.data.id)) { bin.splice(idx, 1); return null; }
      ship.tasks.splice(Math.max(0, Math.min(Number(rec.index) || 0, ship.tasks.length)), 0, rec.data);
      label = `công việc ${rec.data.title || ""}`;
    } else {
      bin.splice(idx, 1);
      return null;
    }
    bin.splice(idx, 1);
    renderView();
    updateContactCount();
    updateShipmentCount();
    updateTopbarBadge();
    persistAppState();
    return label;
  }

  function showUndoToast(msg, binId, type = "info") {
    showToast(msg, type, {
      actionLabel: "Hoàn tác",
      duration: 8000,
      onAction: () => {
        const label = restoreRecycleEntry(binId);
        if (label) showToast(`Đã khôi phục <strong>${escapeHtml(label)}</strong> (lưu RAM).`, "success");
        else showToast("Không thể hoàn tác thao tác này (dữ liệu đã thay đổi).", "info");
      }
    });
  }

  function collectFormValues(root) {
    if (!root) return "";
    const chunks = [];
    const els = root.querySelectorAll("input, select, textarea");
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (["file", "hidden", "button", "submit", "reset"].includes(el.type)) continue;
      const key = el.id || el.dataset.qiField || el.dataset.bkField || el.name || "f" + i;
      const val = el.type === "checkbox" || el.type === "radio" ? (el.checked ? "1" : "0") : String(el.value);
      chunks.push(key + "=" + val);
    }
    return chunks.join("|");
  }

  function setFormBaseline(root) {
    formBaseline = root ? { node: root, values: collectFormValues(root) } : null;
  }

  function clearFormBaseline() {
    formBaseline = null;
  }

  function isFormDirty() {
    if (!formBaseline || !formBaseline.node) return false;
    if (!document.body || !document.body.contains(formBaseline.node)) return false;
    return collectFormValues(formBaseline.node) !== formBaseline.values;
  }

  function guardUnsavedChanges(proceed) {
    if (!isFormDirty()) {
      clearFormBaseline();
      proceed();
      return;
    }
    confirmAction({
      title: "Có thay đổi chưa lưu",
      message: "Bạn đang có thay đổi chưa được lưu trong biểu mẫu hiện tại. Nếu rời đi, các thay đổi này sẽ bị mất.",
      confirmLabel: "Rời đi không lưu",
      cancelLabel: "Ở lại",
      onConfirm: () => {
        clearFormBaseline();
        proceed();
      }
    });
  }

  function requestCloseModal() {
    const modal = $("#actionModal");
    if (!modal || !modal.classList.contains("open")) return;
    if (!isFormDirty()) {
      closeModal();
      return;
    }
    const body = $("#modalBody");
    if (!body || body.querySelector(".dirty-guard-bar")) return;
    const bar = document.createElement("div");
    bar.className = "dirty-guard-bar";
    bar.setAttribute("role", "alert");
    bar.innerHTML = `<span>Bạn còn thay đổi chưa lưu trong biểu mẫu này.</span><span class="row-actions"><button class="btn btn-sm btn-outline" id="btnDirtyStay" type="button">Ở lại</button><button class="btn btn-sm btn-soft-danger" id="btnDirtyLeave" type="button">Rời đi không lưu</button></span>`;
    body.appendChild(bar);
    const stay = bar.querySelector("#btnDirtyStay");
    if (stay) {
      stay.addEventListener("click", () => bar.remove());
      stay.focus();
    }
    const leave = bar.querySelector("#btnDirtyLeave");
    if (leave) leave.addEventListener("click", () => { clearFormBaseline(); closeModal(); });
  }

  function getFocusable(root) {
    if (!root) return [];
    const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(root.querySelectorAll(sel)).filter((el) => {
      if (el.hidden) return false;
      const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
      if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 1, height: 1 };
      return !(r.width === 0 && r.height === 0);
    });
  }

  function handleFocusTrap(root, e) {
    if (!root || e.key !== "Tab") return;
    const items = getFocusable(root);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !root.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last || !root.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  function ddMmYyyyToTime(value) {
    const str = String(value || "").trim();
    if (!isValidDdMmYyyy(str)) return null;
    const [d, m, y] = str.split("/").map(Number);
    return new Date(y, m - 1, d, 0, 0, 0).getTime();
  }

  function shipDocNumberOf(ship, kind) {
    if (!ship) return "";
    if (kind === "booking") return (ship.booking && ship.booking.bookingNo) || "";
    if (kind === "quote") return (ship.quote && ship.quote.quoteNo) || "";
    if (kind === "customs") return (ship.customs && ship.customs.declarationNo) || "";
    if (kind === "invoice") return (ship.invoice && ship.invoice.invoiceNo) || "";
    return "";
  }

  function findDuplicateShipDocNo(ship, kind, value) {
    const v = String(value || "").trim().toLowerCase();
    if (!v) return null;
    return (state.coreShipments || []).find(
      (s) => s !== ship && (!ship || s.id !== ship.id) && String(shipDocNumberOf(s, kind)).trim().toLowerCase() === v
    ) || null;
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
  // Phase 1.18 — Global search palette (Ctrl/Cmd+K)
  // ==========================================================================
  const GS_TYPE_META = {
    shipment: { label: "Lô hàng", cls: "badge-info" },
    contact: { label: "Liên hệ", cls: "badge-neutral" },
    debit: { label: "Debit Note", cls: "badge-warning" },
    vessel: { label: "Tàu / Chuyến", cls: "badge-success" },
    workflow: { label: "Quy trình", cls: "badge-info" }
  };

  function getGlobalSearchResults(query) {
    const tokens = normalizeSearch(String(query || "").trim()).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const match = (parts) => {
      const hay = normalizeSearch(parts.filter((x) => x !== undefined && x !== null && x !== "").join(" "));
      return tokens.every((t) => hay.includes(t));
    };
    const out = [];
    (state.coreShipments || []).forEach((s) => {
      const bk = s.booking || {};
      const q = s.quote || {};
      const cs = s.customs || {};
      const inv = s.invoice || {};
      if (match([s.id, s.customer, s.route, s.cargo, s.owner, s.mode, s.hsCode, bk.bookingNo, bk.carrier, bk.vessel, bk.voyage, q.quoteNo, cs.declarationNo, inv.invoiceNo, shipStageLabel(s.stage)])) {
        out.push({ type: "shipment", title: `${s.id} — ${s.customer}`, sub: `${s.route || ""} • ${shipStageLabel(s.stage)}${s.owner ? " • " + s.owner : ""}`, id: s.id });
      }
    });
    (state.contacts || []).forEach((c) => {
      const meta = CONTACT_GROUP_META[c.group] || {};
      if (match([c.name, c.contactName, c.title, c.phone, c.email, c.zalo, c.address, c.notes, (c.tags || []).join(" "), meta.label])) {
        out.push({ type: "contact", title: `${c.name}${c.contactName ? " — " + c.contactName : ""}`, sub: [meta.label || c.group, c.phone, c.email].filter(Boolean).join(" • "), id: c.id });
      }
    });
    (DATA.debitNotes || []).forEach((d) => {
      if (match([d.id, d.code, d.vendor, d.shipment, d.submittedDate, d.status])) {
        out.push({ type: "debit", title: `${d.code || d.id} — ${d.vendor}`, sub: `Debit Note • lô ${d.shipment || "—"} • ${d.submittedDate || ""}`, id: d.id });
      }
    });
    (DATA.vesselTracking || []).forEach((v) => {
      const ves = v.vessel || {};
      if (match([ves.name, ves.imo, ves.mmsi, ves.carrier, v.voyage, v.service, v.shipmentId, (v.blNumbers || []).join(" ")])) {
        out.push({ type: "vessel", title: `${ves.name || "Tàu"} • chuyến ${v.voyage || "—"}`, sub: `${ves.carrier || ""} • ${v.service || "Hành trình tàu"}`, id: `${ves.name || ""} ${v.voyage || ""}`.trim() });
      }
    });
    (DATA.workflows || []).forEach((w) => {
      if (match([w.name, w.id, w.description, w.desc, w.goal, w.note])) {
        out.push({ type: "workflow", title: w.name || w.id, sub: "Quy trình tự động hóa", id: w.id });
      }
    });
    return out.slice(0, 30);
  }

  function renderGlobalSearchResults() {
    const box = $("#globalSearchResults");
    const input = $("#globalSearchInput");
    if (!box) return;
    const q = String(state.globalSearchQuery || "").trim();
    if (!q) {
      box.innerHTML = `<div class="gsearch-empty">Gõ tên lô hàng, khách hàng, liên hệ, debit note, tàu/chuyến hoặc quy trình để tìm.<br/><span class="cell-sub">Ctrl+K (hoặc ⌘K) mở nhanh từ bất kỳ màn nào — dữ liệu RAM hiện tại.</span></div>`;
      if (input) input.removeAttribute("aria-activedescendant");
      return;
    }
    const results = getGlobalSearchResults(q);
    if (!results.length) {
      box.innerHTML = `<div class="gsearch-empty">Không tìm thấy kết quả cho “${escapeHtml(q)}”.</div>`;
      if (input) input.removeAttribute("aria-activedescendant");
      return;
    }
    if (state.globalSearchIndex >= results.length) state.globalSearchIndex = 0;
    if (state.globalSearchIndex < 0) state.globalSearchIndex = results.length - 1;
    box.innerHTML = results.map((r, i) => {
      const meta = GS_TYPE_META[r.type] || { label: r.type, cls: "badge-neutral" };
      const active = i === state.globalSearchIndex;
      return `<button type="button" class="gsearch-item${active ? " is-active" : ""}" id="gsearch-item-${i}" role="option" aria-selected="${active ? "true" : "false"}" data-gsearch-index="${i}"><span class="badge ${meta.cls}">${escapeHtml(meta.label)}</span><span class="gsearch-main"><span class="gsearch-title">${escapeHtml(r.title)}</span><span class="cell-sub">${escapeHtml(r.sub || "")}</span></span></button>`;
    }).join("");
    if (input) input.setAttribute("aria-activedescendant", `gsearch-item-${state.globalSearchIndex}`);
    const activeEl = box.querySelector(".gsearch-item.is-active");
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: "nearest" });
  }

  function openGlobalSearch() {
    const overlay = $("#globalSearchOverlay");
    if (!overlay) return;
    globalSearchReturnFocus = document.activeElement;
    overlay.hidden = false;
    state.globalSearchQuery = "";
    state.globalSearchIndex = 0;
    const input = $("#globalSearchInput");
    const btn = $("#btnGlobalSearch");
    if (btn) btn.setAttribute("aria-expanded", "true");
    renderGlobalSearchResults();
    if (input) {
      input.value = "";
      input.focus();
    }
  }

  function closeGlobalSearch(restoreFocus) {
    const overlay = $("#globalSearchOverlay");
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    const btn = $("#btnGlobalSearch");
    if (btn) btn.setAttribute("aria-expanded", "false");
    if (restoreFocus !== false && globalSearchReturnFocus && document.body.contains(globalSearchReturnFocus)) {
      try { globalSearchReturnFocus.focus(); } catch (err) {}
    }
    globalSearchReturnFocus = null;
  }

  function openGlobalResult(index) {
    const results = getGlobalSearchResults(state.globalSearchQuery);
    const r = results[index];
    if (!r) return;
    closeGlobalSearch(false);
    if (r.type === "contact") {
      openContactDetail(r.id);
      return;
    }
    guardUnsavedChanges(() => {
      if (r.type === "shipment") {
        openCoreShipmentTab(r.id, "overview");
      } else if (r.type === "debit") {
        state.selectedDnId = r.id;
        state.currentView = "audit";
        $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === "audit"));
        setSidebarOpen(false);
        historyIntent = "push";
        renderView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (r.type === "vessel") {
        state.currentView = "docs";
        $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === "docs"));
        setSidebarOpen(false);
        historyIntent = "push";
        searchVesselTracking(r.id);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (r.type === "workflow") {
        switchView("workflows");
      }
    });
  }

  function initGlobalSearchUI() {
    const gsBtn = $("#btnGlobalSearch");
    if (gsBtn) gsBtn.addEventListener("click", openGlobalSearch);
    const gsOverlay = $("#globalSearchOverlay");
    const gsInput = $("#globalSearchInput");
    const gsClose = $("#btnCloseGlobalSearch");
    if (gsInput) {
      gsInput.addEventListener("input", () => {
        state.globalSearchQuery = gsInput.value;
        state.globalSearchIndex = 0;
        renderGlobalSearchResults();
      });
      gsInput.addEventListener("keydown", (e) => {
        const results = getGlobalSearchResults(state.globalSearchQuery);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          if (results.length) { state.globalSearchIndex = (state.globalSearchIndex + 1) % results.length; renderGlobalSearchResults(); }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (results.length) { state.globalSearchIndex = (state.globalSearchIndex - 1 + results.length) % results.length; renderGlobalSearchResults(); }
        } else if (e.key === "Enter") {
          e.preventDefault();
          if (results.length) openGlobalResult(state.globalSearchIndex);
        } else if (e.key === "Escape") {
          e.preventDefault();
          closeGlobalSearch();
        }
      });
    }
    if (gsClose) gsClose.addEventListener("click", () => closeGlobalSearch());
    if (gsOverlay) {
      gsOverlay.addEventListener("keydown", (e) => {
        if (e.key === "Tab") handleFocusTrap(gsOverlay.querySelector(".gsearch-box"), e);
      });
      gsOverlay.addEventListener("click", (e) => {
        if (e.target === gsOverlay) { closeGlobalSearch(); return; }
        const item = e.target && e.target.closest ? e.target.closest(".gsearch-item") : null;
        if (item) openGlobalResult(Number(item.dataset.gsearchIndex));
      });
    }
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || "").toLowerCase() === "k") {
        e.preventDefault();
        const ov = $("#globalSearchOverlay");
        if (ov && !ov.hidden) closeGlobalSearch(); else openGlobalSearch();
      }
    });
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
      state.allocationShipmentId = null;
      updateTopbarBadge();
      historyIntent = "push";
      renderView();
      showToast(`Đã chuyển sang mảng: <strong>${getOps().shortName}</strong>`, "info");
    });

    $$("#sidebarNav .nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    const menuBtn = $("#btnMenu");
    if (menuBtn) {
      menuBtn.addEventListener("click", () => {
        const shell = $(".app-shell");
        setSidebarOpen(!(shell && shell.classList.contains("sidebar-open")));
      });
    }
    const sidebarBackdrop = $("#sidebarBackdrop");
    if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      setSidebarOpen(false);
      closeDrawer();
      requestCloseModal();
      toggleCopilot(false);
      closeGlobalSearch();
    });

    $("#btnRunLiveSim").addEventListener("click", runLiveSimulation);
    $("#btnOpenCopilotTop").addEventListener("click", () => toggleCopilot(true));

    $("#closeDrawerBtn").addEventListener("click", closeDrawer);
    $("#carrierDrawer").addEventListener("click", (e) => {
      if (e.target.id === "carrierDrawer") closeDrawer();
    });

    $("#closeModalBtn").addEventListener("click", requestCloseModal);
    $("#actionModal").addEventListener("click", (e) => {
      if (e.target.id === "actionModal") requestCloseModal();
    });
    const actionModalEl = $("#actionModal");
    if (actionModalEl) {
      actionModalEl.addEventListener("keydown", (e) => {
        if (e.key === "Tab") handleFocusTrap(actionModalEl.querySelector(".modal-box") || actionModalEl, e);
      });
    }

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
    updateContactCount();
    updateShipmentCount();
    initSettingsUI();
    applyHashStateFromLocation();
    const initOpsSel = $("#opsSelect");
    if (initOpsSel) initOpsSel.value = state.currentOpsId;
    initThemeUI();
    initAuthUI();
    initNotificationUI();
    initLoginUI();
    initGlobalSearchUI();
    renderCopilotMessages();
    renderView();
    if (window && typeof window.addEventListener === "function") {
      window.addEventListener("hashchange", handleHistoryNavigation);
      window.addEventListener("popstate", handleHistoryNavigation);
      window.addEventListener("beforeunload", (e) => {
        if (!isFormDirty()) return;
        e.preventDefault();
        e.returnValue = "";
      });
    }
    if (state.restoredFromStorage) {
      state.restoredFromStorage = false;
      showToast("Đã khôi phục dữ liệu demo đã lưu trên máy này (localStorage).", "info");
    }
    if (state.prefs && state.prefs.persistState) {
      restoreFilesFromIdb();
    }
  }

  function switchView(view) {
    guardUnsavedChanges(() => {
      state.currentView = view;
      setSidebarOpen(false);
      $$("#sidebarNav .nav-item").forEach((b) => {
        b.classList.toggle("active", b.dataset.view === view);
      });
      historyIntent = "push";
      renderView();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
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
    if (el) el.textContent = `${activeCount}/${total} quy trình đang bật`;
  }

  function renderView() {
    const root = $("#pageContent");
    switch (state.currentView) {
      case "dashboard":
        root.innerHTML = renderDashboard();
        bindDashboardEvents();
        break;
      case "shipments":
        root.innerHTML = renderShipments();
        bindShipmentEvents();
        updateShipmentCount();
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
      case "contacts":
        root.innerHTML = renderContacts();
        bindContactEvents();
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
    syncHashToLocation();
    updateNotificationUI();
    persistAppState();
    applyLanguageToDom(document.body);
  }

  // ==========================================================================
  // VIEW 1: LOGISTICS OVERVIEW
  // ==========================================================================
  // Phase 1.20 — Theme B + timeline C: cut-off 06:00–24:00 board on dashboard
  function renderOpsCutoffTimeline() {
    const ops = getOps();
    const entries = (DATA.cutOffDeadlines || []).filter((c) => c.opsId === ops.id);
    if (!entries.length) {
      return `<div class="card ops-timeline" id="cutoffTimelineCard"><div class="card-header"><div class="card-title">Cut-off 06:00 – 24:00</div></div><div class="card-body"><div class="ot-empty">Chưa có mốc cut-off cho mảng này.</div></div></div>`;
    }
    const START = 6 * 60, END = 24 * 60;
    const toMinutes = (str) => {
      const m = String(str || "").match(/\s(\d{1,2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const pct = (mins) => Math.max(0, Math.min(100, ((mins - START) / (END - START)) * 100));
    let ticks = "";
    let guides = "";
    for (let h = 6; h <= 24; h += 3) {
      ticks += `<span class="ot-tick${h === 24 ? " end" : ""}" style="left:${pct(h * 60)}%"><span>${String(h).padStart(2, "0")}:00</span></span>`;
      guides += `<span class="ot-g" style="left:${pct(h * 60)}%"></span>`;
    }
    const rows = entries.map((c) => {
      const cfs = toMinutes(c.cfsCutoff), si = toMinutes(c.siCutoff);
      let marks = "";
      if (cfs != null) marks += `<span class="mark cfs" style="left:${pct(cfs)}%" title="CFS cut-off ${escapeHtml(c.cfsCutoff)}"></span>`;
      if (si != null) marks += `<span class="mark si${c.docsUpdated ? "" : " red"}" style="left:${pct(si)}%" title="SI cut-off ${escapeHtml(c.siCutoff)}${c.docsUpdated ? "" : " — chứng từ chưa cập nhật"}"></span>`;
      const docText = c.docsUpdated ? "Đã cập nhật" : "Chưa cập nhật" + (c.docsNote ? ": " + c.docsNote : "");
      const q = (DATA.shipments || []).find((x) => x.id === c.shipmentId) || {};
      return `<div class="ot-row" data-cut-id="${escapeHtml(c.id)}" data-cut-ship="${escapeHtml(c.shipmentId)}">
        <div class="ot-label"><span class="id">${escapeHtml(c.shipmentId)}</span><span class="cust">${escapeHtml(c.customer || q.customer || "")}</span></div>
        <div class="ot-track">${guides}<span class="base"></span>${marks}</div>
        <div class="${c.docsUpdated ? "ot-doc" : "ot-doc missing"}" title="${escapeHtml(docText)}">${escapeHtml(docText)}</div>
      </div>`;
    }).join("");
    return `
      <div class="card ops-timeline" id="cutoffTimelineCard">
        <div class="card-header">
          <div class="card-title">Cut-off 06:00 – 24:00 <span class="badge badge-neutral">${entries.length} mốc</span></div>
          <div class="ot-legend" aria-label="Chú thích">
            <span class="lg"><i class="ot-mark cfs"></i>CFS cut-off</span>
            <span class="lg"><i class="ot-mark si"></i>SI cut-off</span>
            <span class="lg"><i class="ot-mark si red"></i>SI chưa cập nhật</span>
          </div>
        </div>
        <div class="ot-scroll" id="cutoffTimeline">
          <div class="ot-inner">
            <div class="ot-axis"><div></div><div class="ot-track">${ticks}</div><div></div></div>
            ${rows}
          </div>
        </div>
        <div class="ot-foot-note upload-note">Mốc cut-off theo dữ liệu mẫu (ngày minh hoạ 10/12–15/12/2026). Trục giờ hiển thị 06:00–24:00; di chuột vào mốc để xem giờ chính xác.</div>
      </div>`;
  }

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
          <span>Xuất báo cáo điều hành</span>
        </button>
      </div>

      ${renderOpsCutoffTimeline()}

      <!-- Operational queue: what the ops team should check first -->
      <div class="card ops-queue">
        <div class="card-header">
          <div class="card-title">
            Lô hàng cần xử lý hôm nay
            <span class="badge badge-neutral">${(DATA.shipments || []).filter((s) => s.opsId === o.id).length}</span>
          </div>
          <button class="btn btn-sm btn-outline" id="btnGoDocs">Mở danh sách lô hàng</button>
        </div>
        <div class="table-wrap">
          <table class="shipment-table">
            <thead>
              <tr>
                <th>Mã lô</th>
                <th>Khách hàng</th>
                <th>Tuyến / Loại hàng</th>
                <th>ETD / ETA</th>
                <th>Trạng thái</th>
                <th>Việc cần làm</th>
                <th>Phụ trách</th>
              </tr>
            </thead>
            <tbody>
              ${(DATA.shipments || [])
                .filter((s) => s.opsId === o.id)
                .map(
                  (s) => `
                <tr>
                  <td class="shipment-id">${s.id}</td>
                  <td>${s.customer}</td>
                  <td>${s.route}<div class="shipment-meta">${s.mode}</div></td>
                  <td class="tabular">${fmtD(s.etd)} &rarr; ${fmtD(s.eta)}</td>
                  <td>${statusBadge(s.status, s.statusLabel)}</td>
                  <td class="shipment-action">${s.nextAction}</td>
                  <td class="shipment-meta">${s.owner}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 4 Top KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Lô hàng đang vận hành</span>
            <div class="kpi-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${o.activeShipments} <span class="kpi-unit">lô hàng</span></div>
          <div class="kpi-meta">
            <span>Kế hoạch tháng: ${o.plannedShipments} lô</span> &bull; <span class="badge badge-info">Tracking 24/7</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tỷ lệ giao đúng hẹn (OTIF)</span>
            <div class="kpi-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${o.otifRate}% <span class="kpi-unit">/ ${o.otifTarget}%</span></div>
          <div class="kpi-meta">
            <span class="kpi-trend ${Number(otifGap) >= 0 ? "is-up" : "is-down"}">${Number(otifGap) >= 0 ? "+" + otifGap : otifGap}% vs KPI mục tiêu</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Chi phí cước &amp; rủi ro DEM/DET</span>
            <div class="kpi-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${formatMoneyM(o.freightCostM)}</div>
          <div class="kpi-meta">
            <span class="kpi-trend is-down">Rủi ro DEM/DET: ${formatMoneyM(o.demDetRiskM)}</span>
          </div>
        </div>

        <div class="kpi-card highlight-ai">
          <div class="kpi-top">
            <span class="kpi-label">Giá trị tiết kiệm từ tự động hóa</span>
            <div class="kpi-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${formatMoneyM(o.aiSavedMoneyM)}</div>
          <div class="kpi-meta">
            <span>+${o.aiSavedHours} giờ rà soát chứng từ &amp; chặn lỗi debit note</span>
          </div>
        </div>
      </div>

      <!-- OTIF Performance Chart + Operational Risk -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/></svg>
              Tỷ lệ giao đúng hẹn (OTIF) — thực tế &amp; dự báo
            </div>
            <span class="badge badge-neutral">Dự báo</span>
          </div>
          <div class="card-body">
            <div class="chart-legend">
              <div class="legend-item"><span class="legend-swatch swatch-target"></span> Mục tiêu SLA (%)</div>
              <div class="legend-item"><span class="legend-swatch swatch-actual"></span> OTIF Thực tế (%)</div>
              <div class="legend-item"><span class="legend-swatch swatch-forecast"></span> Dự báo sau tối ưu</div>
            </div>
            ${renderOtifChartSVG(o.monthlyChart)}
            <div class="insight-box">
              <strong>Nhận định vận hành:</strong> ${
                o.otifRate < o.otifTarget
                  ? `OTIF hiện đạt <strong>${o.otifRate}%</strong> (chủ yếu do Roll tàu trung chuyển Singapore &amp; chậm nộp POD nội địa). Nếu kích hoạt cảnh báo sớm DEM/DET 48h và chuyển 30% sản lượng sang hãng tàu đi thẳng, dự báo OTIF sẽ vượt <strong>96.4%</strong> trong 2 tháng tới.`
                  : `Chuỗi thông quan đang vượt mục tiêu SLA (${o.otifRate}% vs ${o.otifTarget}%). Nhờ rà soát trước chứng từ, tỷ lệ tờ khai luồng Xanh tăng thêm +14%.`
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              Cảnh báo vận hành (roll tàu, DEM/DET, chứng từ)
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
                    <span class="cell-sub-11">${r.timestamp}</span>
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

      <!-- Bottom Row: Automation Log + Top Carriers -->
      <div class="grid-equal dashboard-bottom">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Nhật ký tự động hóa</div>
            <button class="btn btn-sm btn-outline" id="btnGoWorkflows">Mở quy trình tự động hóa</button>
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
            <button class="btn btn-sm btn-outline" id="btnGoCarriers">Xem tất cả (7)</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Đối tác Vận tải</th>
                  <th>Đúng hẹn</th>
                  <th>Điểm đánh giá</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                ${DATA.carriers
                  .slice(0, 5)
                  .map(
                    (c) => `
                  <tr class="quick-car-row" data-car-id="${c.id}">
                    <td>
                      <div class="cell-main">${c.name}</div>
                      <div class="cell-sub">${c.category}</div>
                    </td>
                    <td class="tabular">
                      <strong>${c.onTimeTrips}/${c.totalTrips}</strong> chuyến
                      <div class="cell-sub-11 ${c.otifScore < 75 ? "is-low" : ""}">OTIF ${c.otifScore}%</div>
                    </td>
                    <td>
                      <span class="score-pill score-pill-sm ${c.aiScore >= 85 ? "score-high" : c.aiScore >= 72 ? "score-mid" : "score-low"}">${c.aiScore}</span>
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
    return `
      <div class="feed-item">
        <div class="feed-time tabular">${item.time}</div>
        <div class="feed-body">
          <div class="feed-agent feed-${item.type || "info"}">${item.agent}</div>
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
      <line x1="${padL}" y1="${yOf(v)}" x2="${W - padR}" y2="${yOf(v)}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="2,3"/>
      <text x="${padL - 8}" y="${yOf(v) + 4}" text-anchor="end" font-size="11" font-weight="600" fill="var(--chart-label)">${v}%</text>
    `
      )
      .join("");

    const xLabels = mc.labels
      .map((lbl, i) => `<text x="${xOf(i)}" y="${H - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--chart-label)">${lbl}</text>`)
      .join("");

    const actualDots = actualValid
      .map((pt) => `<circle cx="${pt.x}" cy="${pt.y}" r="4" fill="var(--chart-dot-fill)" stroke="var(--chart-dot-stroke)" stroke-width="1.8"><title>${pt.label}: OTIF ${pt.v}%</title></circle>`)
      .join("");

    const forecastDots = mc.aiForecast
      .map((v, i) => (v !== null ? `<circle cx="${xOf(i)}" cy="${yOf(v)}" r="4" fill="var(--chart-forecast)" stroke="var(--chart-dot-stroke)" stroke-width="1.8"><title>${mc.labels[i]}: Dự báo ${v}%</title></circle>` : ""))
      .join("");

    return `
      <div class="chart-container">
        <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="Biểu đồ OTIF thực tế và dự báo theo tháng">
          ${gridLines}
          ${xLabels}
          <path d="${areaPath}" fill="var(--chart-area)"/>
          <path d="${makePath(mc.target)}" fill="none" stroke="var(--chart-target)" stroke-width="2" stroke-dasharray="6,4"/>
          <path d="${makePath(mc.actual)}" fill="none" stroke="var(--chart-line)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${makePath(mc.aiForecast)}" fill="none" stroke="var(--chart-forecast)" stroke-width="3" stroke-dasharray="6,4" stroke-linecap="round"/>
          ${actualDots}
          ${forecastDots}
          <g transform="translate(${lastActual.x - 42}, ${lastActual.y - 30})">
            <rect width="84" height="22" rx="8" ry="8" fill="var(--chart-tip-bg)"/>
            <text x="42" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="var(--chart-tip-text)">OTIF ${lastActual.v}%</text>
          </g>
        </svg>
      </div>
    `;
  }

  function bindDashboardEvents() {
    $("#btnGoWorkflows").addEventListener("click", () => switchView("workflows"));
    $("#btnGoCarriers").addEventListener("click", () => switchView("carriers"));
    const btnGoDocs = $("#btnGoDocs");
    if (btnGoDocs) btnGoDocs.addEventListener("click", () => switchView("docs"));

    $("#btnExportOpsBrief").addEventListener("click", () => {
      const o = getOps();
      openModal(
        "Báo cáo Điều hành Logistics Hàng ngày (Tổng hợp tự động)",
        `Mảng: ${o.name} • Ngày xuất: 10/12/2026`,
        `
        <div class="letter-paper">BÁO CÁO ĐIỀU HÀNH LOGISTICS &amp; XNK (DAILY OPS BRIEF)
Đơn vị: ${o.manager} (${o.code})
Tuyến chính: ${o.hub}

1. CHỈ SỐ VẬN HÀNH TRONG NGÀY
- Tổng lô hàng đang theo dõi: ${o.activeShipments} lô hàng.
- Tỷ lệ giao đúng hẹn (OTIF): ${o.otifRate}% (Mục tiêu SLA: ${o.otifTarget}%).
- Chi phí cước lũy kế tháng: ${formatMoneyM(o.freightCostM)} | Rủi ro DEM/DET đang cảnh báo: ${formatMoneyM(o.demDetRiskM)}.
- Giá trị tiết kiệm từ tự động hóa: ${formatMoneyM(o.aiSavedMoneyM)} &amp; ${o.aiSavedHours} giờ nghiệp vụ.

2. CÁC SỰ CỐ &amp; ĐIỂM NGHẼN CẦN XỬ LÝ NGAY
${o.risks.map((r, i) => `(${i + 1}) [${r.category}] ${r.title}\n    → Tác động: ${r.impact}`).join("\n")}

3. KIẾN NGHỊ HÀNH ĐỘNG
- Gửi ngay thư giải trình &amp; phương án xử lý Roll tàu lô SHP-261201 tới VinaTech.
- Yêu cầu Hãng tàu COSCO chỉnh sửa Draft B/L (lệch 120 kg &amp; HS Code) trước 16:00 chiều nay.
- Duyệt giữ khoản chênh lệch 42,8 Triệu trên Debit Note #089 (CMA CGM) chờ xuất Credit Note.</div>
        `,
        `
        <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép báo cáo</button>
        <button class="btn btn-primary" onclick="window.__sendSuccess('[Mô phỏng] Đã gửi Báo cáo Điều hành Logistics tới Ban Giám đốc qua Email &amp; Zalo OA.')">Mô phỏng gửi báo cáo</button>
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
  // DOCUMENT INTAKE: local upload + simulated mailbox (RAM only)
  // ==========================================================================
  function fileExt(name) {
    const m = /\.([a-z0-9]+)$/i.exec(name || "");
    return m ? m[1].toLowerCase() : "";
  }

  function fileKind(ext) {
    if (ext === "pdf") return "pdf";
    if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "img";
    if (["xml", "csv", "txt"].includes(ext)) return "text";
    if (["xls", "xlsx"].includes(ext)) return "xls";
    if (["doc", "docx"].includes(ext)) return "doc";
    return "other";
  }

  function formatFileSize(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " MB";
    if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
    return bytes + " B";
  }

  function nowTimeLabel() {
    const t = nowPartsInTz(new Date());
    return `${t.hh}:${t.mm}`;
  }

  function renderUploadedDoc(doc) {
    const sourceLabel = doc.source === "email" ? `Email • ${doc.sourceLabel}` : "Tải lên từ máy";
    return `
      <div class="uploaded-item" data-doc-id="${doc.id}">
        <span class="doc-kind doc-kind-${doc.kind}" aria-hidden="true">${(doc.ext || "file").toUpperCase()}</span>
        <div class="uploaded-info">
          <div class="uploaded-name">${escapeHtml(doc.name)}</div>
          <div class="cell-sub-11">${doc.sizeLabel} &bull; ${escapeHtml(sourceLabel)} &bull; ${doc.addedAt}</div>
        </div>
        ${doc.used ? `<span class="badge badge-info">Đã đưa vào đối chiếu</span>` : `<span class="badge badge-warning">Chờ đối chiếu</span>`}
        <div class="uploaded-actions">
          <button class="btn btn-sm btn-outline doc-preview-btn" type="button" data-doc-id="${doc.id}">Xem trước</button>
          <button class="btn btn-sm btn-outline doc-use-btn" type="button" data-doc-id="${doc.id}">Đưa vào ô đối chiếu</button>
          <button class="btn btn-sm btn-soft-danger doc-remove-btn" type="button" data-doc-id="${doc.id}" aria-label="Xoá tệp ${escapeHtml(doc.name)}">Xoá</button>
        </div>
      </div>
    `;
  }

  function renderUploadCard() {
    const docs = state.uploadedDocs;
    return `
      <div class="card upload-card">
        <div class="card-header">
          <div class="card-title">
            Tải chứng từ / hóa đơn lên
            <span class="badge badge-neutral" id="uploadedDocsCount">${docs.length}</span>
          </div>
          ${docs.length ? `<button class="btn btn-sm btn-outline" id="btnClearUploads" type="button">Xoá tất cả</button>` : ""}
        </div>
        <div class="card-body">
          <div class="upload-dropzone" id="uploadDropzone" role="button" tabindex="0" aria-label="Chọn hoặc kéo thả tệp chứng từ để tải lên">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <div class="upload-drop-title"><strong>Kéo thả tệp vào đây</strong> hoặc <span class="upload-link">chọn tệp từ máy</span></div>
            <div class="cell-sub">PDF, ảnh (JPG/PNG/WebP), XML, Excel, Word, CSV &bull; tối đa 10 MB/tệp</div>
            <input type="file" id="docFileInput" class="sr-only" multiple aria-label="Chọn tệp chứng từ" accept=".pdf,.jpg,.jpeg,.png,.webp,.xml,.csv,.txt,.xls,.xlsx,.doc,.docx" />
          </div>
          <div class="upload-note">Tệp chỉ được đọc trên trình duyệt và lưu trong RAM (tải lại trang sẽ mất); chưa upload lên máy chủ. Bản mô phỏng, chưa có OCR thật.</div>
          <div class="uploaded-list" id="uploadedDocsList">
            ${docs.length ? docs.map(renderUploadedDoc).join("") : `<div class="upload-empty">Chưa có tệp nào. Tệp tải lên hoặc lấy từ hộp thư mẫu sẽ hiển thị ở đây.</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderMailboxCard() {
    const msgs = DATA.inboxMessages || [];
    return `
      <div class="card mailbox-card">
        <div class="card-header">
          <div class="card-title">Hộp thư chứng từ <span class="badge badge-neutral">Mô phỏng</span></div>
          <button class="btn btn-sm btn-outline" id="btnFetchMail" type="button">Quét hộp thư</button>
        </div>
        <div class="card-body">
          <div class="mail-list">
            ${msgs
              .map((m) => {
                const fetched = m.attachments.every((a) => state.uploadedDocs.some((d) => d.mailRef === `${m.id}::${a.name}`));
                return `
                <div class="mail-item ${fetched ? "is-fetched" : ""}">
                  <div class="mail-head">
                    <span class="mail-from">${escapeHtml(m.from)}</span>
                    <span class="mail-time">${m.receivedAt}</span>
                  </div>
                  <div class="mail-subject">${escapeHtml(m.subject)}</div>
                  <div class="mail-attachments">
                    ${m.attachments.map((a) => `<span class="mail-attachment">${escapeHtml(a.name)} <span class="cell-sub-11">${a.sizeLabel}</span></span>`).join("")}
                  </div>
                  <div class="mail-foot">
                    <span class="cell-sub-11">${fetched ? "Đã lấy tệp vào danh sách" : `${m.attachments.length} tệp đính kèm`}</span>
                    <button class="btn btn-sm ${fetched ? "btn-outline" : "btn-primary"} btn-fetch-mail" type="button" data-mail-id="${m.id}">${fetched ? "Lấy lại" : "Lấy tệp"}</button>
                  </div>
                </div>
              `;
              })
              .join("")}
          </div>
          <div class="upload-note">Hộp thư mẫu trong bản demo. Kết nối Gmail/Outlook/IMAP thật cần backend + API/OAuth (chưa có trong bản tĩnh này).</div>
        </div>
      </div>
    `;
  }

  function handleIncomingFiles(files, source) {
    if (!files || !files.length) return;
    let added = 0;
    let badType = 0;
    let tooBig = 0;
    files.forEach((file) => {
      const ext = fileExt(file.name);
      if (!ALLOWED_UPLOAD_EXT.includes(ext)) { badType++; return; }
      if (file.size > MAX_UPLOAD_BYTES) { tooBig++; return; }
      const kind = fileKind(ext);
      const needsUrl = kind === "img" || ext === "pdf";
      state.uploadedDocs.unshift({
        id: "doc-" + state.nextUploadId++,
        name: file.name,
        ext,
        kind,
        sizeLabel: formatFileSize(file.size),
        source,
        sourceLabel: source === "email" ? "Email" : "Máy của bạn",
        addedAt: nowTimeLabel(),
        url: needsUrl && typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : null,
        file,
        used: false
      });
      added++;
    });
    if (added) {
      renderView();
      syncGlobalFilesToIdb();
    }
    const notes = [];
    if (added) notes.push(`Đã thêm ${added} tệp vào danh sách (lưu trong RAM, mô phỏng)`);
    if (badType) notes.push(`${badType} tệp bị bỏ qua: định dạng không hỗ trợ`);
    if (tooBig) notes.push(`${tooBig} tệp bị bỏ qua: vượt quá 10 MB`);
    if (notes.length) showToast(notes.join("; "), added ? "success" : "info");
  }

  function clearUploadedDocs() {
    if (!state.uploadedDocs.length) return;
    state.uploadedDocs.forEach((d) => { if (d.url && URL.revokeObjectURL) URL.revokeObjectURL(d.url); });
    state.uploadedDocs = [];
    state.docRawOverride = null;
    state.docRawLabel = null;
    state.docRawDocId = null;
    syncGlobalFilesToIdb();
    renderView();
    showToast("Đã xoá toàn bộ tệp khỏi danh sách (chỉ trong RAM).", "info");
  }

  function removeUploadedDoc(id) {
    const idx = state.uploadedDocs.findIndex((d) => d.id === id);
    if (idx < 0) return;
    const [doc] = state.uploadedDocs.splice(idx, 1);
    if (doc.url && URL.revokeObjectURL) URL.revokeObjectURL(doc.url);
    if (state.docRawDocId === doc.id) {
      state.docRawOverride = null;
      state.docRawLabel = null;
      state.docRawDocId = null;
    }
    syncGlobalFilesToIdb();
    renderView();
    showToast(`Đã xoá tệp <strong>${escapeHtml(doc.name)}</strong> khỏi danh sách.`, "info");
  }

  function simulatedDocText(doc, sc) {
    return `[MÔ PHỎNG BÓC TÁCH TỆP: ${doc.name}]\n(Bản demo chưa có OCR; nội dung dưới đây là dữ liệu mẫu để minh họa luồng đối chiếu.)\n\n${sc.rawText}`;
  }

  function useDocForCrossCheck(id) {
    const doc = state.uploadedDocs.find((d) => d.id === id);
    if (!doc) return;
    const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId) || DATA.docCheckScenarios[0];
    const applyText = (text) => {
      state.docRawOverride = text;
      state.docRawLabel = `Tệp: ${doc.name} • ${doc.source === "email" ? "Nhận từ email " + doc.sourceLabel : "Tải lên từ máy"}`;
      state.docRawDocId = doc.id;
      state.scenarioAnalyzed = false;
      state.uploadedDocs.forEach((d) => { d.used = d.id === doc.id; });
      renderView();
      const area = $("#docRawInput");
      if (area) {
        area.focus();
        if (area.setSelectionRange) area.setSelectionRange(area.value.length, area.value.length);
      }
      const workbench = $(".doc-workbench");
      if (workbench && workbench.scrollIntoView) workbench.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast(`Đã đưa tệp <strong>${escapeHtml(doc.name)}</strong> vào ô đối chiếu (mô phỏng bóc tách).`, "success");
    };
    if (doc.file && TEXT_PREVIEW_EXT.includes(doc.ext) && doc.file.text) {
      doc.file.text()
        .then((t) => applyText(t.slice(0, 4000)))
        .catch(() => applyText(simulatedDocText(doc, sc)));
    } else {
      applyText(simulatedDocText(doc, sc));
    }
  }

  function previewUploadedDoc(id) {
    const doc = state.uploadedDocs.find((d) => d.id === id);
    if (!doc) return;
    const sub = `${doc.sizeLabel} • ${doc.source === "email" ? "Email • " + doc.sourceLabel : "Tải lên từ máy"} • ${doc.addedAt}`;
    let body;
    if (doc.kind === "img" && doc.url) {
      body = `<div class="doc-preview-box"><img src="${doc.url}" alt="Xem trước ${escapeHtml(doc.name)}" class="doc-preview-img" /></div>`;
    } else if (doc.ext === "pdf" && doc.url) {
      body = `<div class="doc-preview-box"><iframe src="${doc.url}" class="doc-preview-frame" title="Xem trước ${escapeHtml(doc.name)}"></iframe></div>`;
    } else if (TEXT_PREVIEW_EXT.includes(doc.ext) && doc.file && doc.file.text) {
      body = `<div class="letter-paper" id="docTextPreview">Đang đọc tệp...</div>`;
    } else {
      body = `<div class="doc-preview-meta">
        <p><strong>Tên tệp:</strong> ${escapeHtml(doc.name)}</p>
        <p><strong>Nguồn:</strong> ${doc.source === "email" ? "Email mẫu — " + escapeHtml(doc.sourceLabel) : "Tải lên từ máy"}</p>
        <p><strong>Dung lượng:</strong> ${doc.sizeLabel}</p>
        <p class="upload-note">Tệp mẫu từ hộp thư mô phỏng — không có nội dung nhị phân thật để xem trước. Bản demo chưa có OCR.</p>
      </div>`;
    }
    openModal(`Xem trước: ${doc.name}`, sub, body, `<button class="btn btn-outline" type="button" onclick="window.__closeDocPreview()">Đóng</button>`);
    if (TEXT_PREVIEW_EXT.includes(doc.ext) && doc.file && doc.file.text) {
      doc.file.text()
        .then((t) => {
          const el = document.getElementById("docTextPreview");
          if (el) el.textContent = t.slice(0, 4000) || "(Tệp rỗng)";
        })
        .catch(() => {
          const el = document.getElementById("docTextPreview");
          if (el) el.textContent = "Không đọc được nội dung tệp.";
        });
    }
  }

  function addMailAttachmentToDocs(msg, att) {
    const ref = `${msg.id}::${att.name}`;
    if (state.uploadedDocs.some((d) => d.mailRef === ref)) return 0;
    const ext = fileExt(att.name);
    state.uploadedDocs.unshift({
      id: "doc-" + state.nextUploadId++,
      name: att.name,
      ext,
      kind: fileKind(ext),
      sizeLabel: att.sizeLabel || "—",
      source: "email",
      sourceLabel: msg.from,
      addedAt: nowTimeLabel(),
      url: null,
      file: null,
      used: false,
      mailRef: ref
    });
    syncGlobalFilesToIdb();
    return 1;
  }

  function importMailAttachments(mailId, notify) {
    const msg = (DATA.inboxMessages || []).find((m) => m.id === mailId);
    if (!msg) return 0;
    let added = 0;
    msg.attachments.forEach((att) => { added += addMailAttachmentToDocs(msg, att); });
    renderView();
    if (notify) {
      showToast(
        added > 0
          ? `Đã lấy ${added} tệp từ email mẫu của <strong>${escapeHtml(msg.from)}</strong> (lưu trong RAM, mô phỏng).`
          : "Các tệp của email này đã có trong danh sách.",
        added > 0 ? "success" : "info"
      );
    }
    return added;
  }

  function importAllMailAttachments() {
    let added = 0;
    (DATA.inboxMessages || []).forEach((msg) => {
      msg.attachments.forEach((att) => { added += addMailAttachmentToDocs(msg, att); });
    });
    return added;
  }

  // ==========================================================================
  // VESSEL / VOYAGE TRACKING LOOKUP (mock data + optional API proxy)
  // ==========================================================================
  function normalizeSearch(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  }

  function findSampleVessel(query) {
    const tokens = normalizeSearch(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return null;
    return (
      (DATA.vesselTracking || []).find((t) => {
        const haystack = normalizeSearch(
          [
            t.vessel && t.vessel.name,
            t.vessel && t.vessel.imo,
            t.vessel && t.vessel.mmsi,
            t.vessel && t.vessel.carrier,
            t.voyage,
            t.service,
            t.shipmentId,
            (t.blNumbers || []).join(" ")
          ].join(" ")
        );
        return tokens.every((tok) => haystack.includes(tok));
      }) || null
    );
  }

  async function searchVesselTracking(rawQuery) {
    const query = String(rawQuery || "").trim();
    state.vesselTrackQuery = query;
    if (!query) {
      state.vesselTrackResult = null;
      state.vesselTrackMode = "mock";
      renderView();
      showToast("Nhập tên tàu, IMO/MMSI, số chuyến hoặc số B/L để tra cứu hành trình.", "info");
      return;
    }
    const apiBase = String(DATA.trackingApiBase || "").trim();
    if (apiBase) {
      const box = $("#vesselTrackResult");
      if (box) box.innerHTML = `<div class="ai-scanning-box">Đang gọi API tracking tới ${escapeHtml(apiBase)}…</div>`;
      try {
        const url = `${apiBase.replace(/\/$/, "")}/tracking?q=${encodeURIComponent(query)}`;
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (!data || !data.vessel) throw new Error("dữ liệu trả về không đúng định dạng");
        state.vesselTrackMode = "live";
        state.vesselTrackResult = data;
        renderView();
        showToast(`Đã lấy dữ liệu tracking từ API cho <strong>${escapeHtml(data.vessel.name || query)}</strong>.`, "success");
        return;
      } catch (err) {
        showToast(
          `Không lấy được dữ liệu tracking thật (${escapeHtml(String(err && err.message ? err.message : err))}). Đang dùng dữ liệu mẫu.`,
          "danger"
        );
      }
    }
    const match = findSampleVessel(query);
    state.vesselTrackMode = "mock";
    state.vesselTrackResult = match;
    renderView();
    if (match) {
      const box = $("#vesselTrackResult");
      if (box && box.scrollIntoView) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      showToast(`Đã tra cứu <strong>${escapeHtml(match.vessel.name)}</strong> — chuyến ${escapeHtml(match.voyage)} (dữ liệu mẫu, mô phỏng).`, "success");
    } else {
      showToast("Không tìm thấy trong dữ liệu mẫu. Muốn tra nguồn ngoài cần cấu hình backend/API tracking.", "info");
    }
  }

  function renderVesselTrackEmpty() {
    return `
      <div class="vessel-track-empty">
        <div class="fw-600">Nhập số tàu / số chuyến để xem hành trình</div>
        <div class="cell-sub">Hỗ trợ: tên tàu, IMO, MMSI, số chuyến, số B/L hoặc mã lô hàng. Có thể chọn ví dụ phía trên.</div>
      </div>
    `;
  }

  function renderVesselTrackingResult(t, mode) {
    const v = t.vessel || {};
    const p = t.position || {};
    const statusCls =
      t.status === "on_track" ? "badge-success" : t.status === "delayed" || t.status === "warning" ? "badge-warning" : t.status === "arrived" ? "badge-info" : "badge-neutral";
    const coord =
      p.lat !== undefined && p.lat !== null && p.lon !== undefined && p.lon !== null
        ? `${Number(p.lat).toFixed(2)}°, ${Number(p.lon).toFixed(2)}°`
        : "—";
    const speed = p.speedKn !== undefined && p.speedKn !== null ? `${p.speedKn} kn` : "—";
    const course = p.courseDeg !== undefined && p.courseDeg !== null ? `${p.courseDeg}°` : "—";
    return `
      <div class="vessel-result">
        <div class="vessel-result-head">
          <div>
            <div class="vessel-name">${escapeHtml(v.name || "—")} <span class="vessel-voyage">Chuyến ${escapeHtml(t.voyage || "—")}</span></div>
            <div class="cell-sub">
              ${escapeHtml(v.carrier || "")}${t.service ? " &bull; " + escapeHtml(t.service) : ""}${t.shipmentId ? " &bull; Lô " + escapeHtml(t.shipmentId) : ""}
            </div>
          </div>
          <div class="vessel-result-badges">
            <span class="badge ${statusCls}">${escapeHtml(t.statusLabel || "—")}</span>
            <span class="badge badge-neutral">${mode === "live" ? "Dữ liệu API" : "Mô phỏng"}</span>
          </div>
        </div>

        <div class="vessel-meta-grid">
          <div><span class="vessel-meta-label">IMO</span><span class="mono">${escapeHtml(v.imo || "—")}</span></div>
          <div><span class="vessel-meta-label">MMSI</span><span class="mono">${escapeHtml(v.mmsi || "—")}</span></div>
          <div><span class="vessel-meta-label">Cờ</span><span>${escapeHtml(v.flag || "—")}</span></div>
          <div><span class="vessel-meta-label">Loại tàu</span><span>${escapeHtml(v.type || "—")}</span></div>
          <div><span class="vessel-meta-label">B/L</span><span class="mono">${escapeHtml((t.blNumbers || []).join(", ") || "—")}</span></div>
          <div><span class="vessel-meta-label">Cập nhật</span><span>${escapeHtml(t.updatedAt || p.lastUpdate || "—")}</span></div>
        </div>

        <div class="vessel-position-box">
          <div class="vessel-position-main">
            <span class="vessel-meta-label">Vị trí hiện tại</span>
            <div class="fw-600">${escapeHtml(p.description || "Chưa có thông tin vị trí")}</div>
          </div>
          <div class="vessel-position-stats">
            <div><span class="vessel-meta-label">Tọa độ</span><strong class="mono">${coord}</strong></div>
            <div><span class="vessel-meta-label">Tốc độ</span><strong>${escapeHtml(speed)}</strong></div>
            <div><span class="vessel-meta-label">Hướng</span><strong>${escapeHtml(course)}</strong></div>
          </div>
          <div class="cell-sub-11">Cập nhật vị trí: ${escapeHtml(p.lastUpdate || t.updatedAt || "—")}</div>
        </div>

        <div class="vessel-section-title">Lịch trình cảng</div>
        <div class="vessel-ports">
          ${(t.ports || [])
            .map(
              (port, idx, arr) => `
            <div class="vessel-port ${port.status === "done" ? "is-done" : port.status === "delayed" ? "is-delayed" : ""}">
              <div class="vessel-port-role">${escapeHtml(port.role || "")}</div>
              <div class="vessel-port-name">${escapeHtml(port.name || "")} <span class="mono cell-sub-11">${escapeHtml(port.code || "")}</span></div>
              <div class="vessel-port-dates">
                ${(() => {
                  const arrivalLabel = port.ata ? "ATA" : port.eta ? "ETA" : "";
                  const arrivalVal = port.ata || port.eta;
                  const departureLabel = port.atd ? "ATD" : port.etd ? "ETD" : "";
                  const departureVal = port.atd || port.etd;
                  return (
                    (arrivalLabel ? `${arrivalLabel}: <strong>${escapeHtml(arrivalVal)}</strong>` : "") +
                    (arrivalLabel && departureLabel ? " &bull; " : "") +
                    (departureLabel ? `${departureLabel}: <strong>${escapeHtml(departureVal)}</strong>` : "")
                  );
                })()}
              </div>
              ${port.note ? `<div class="cell-sub-11">${escapeHtml(port.note)}</div>` : ""}
            </div>
            ${idx < arr.length - 1 ? `<div class="vessel-port-arrow" aria-hidden="true">&rarr;</div>` : ""}
          `
            )
            .join("")}
        </div>

        <div class="vessel-section-title">Mốc hành trình</div>
        <div class="vessel-events">
          ${(t.events || [])
            .map(
              (ev) => `
            <div class="vessel-event ${escapeHtml(ev.status || "")}">
              <div class="vessel-event-time">${escapeHtml(ev.time || "")}</div>
              <div class="vessel-event-body"><strong>${escapeHtml(ev.port || "")}</strong> — ${escapeHtml(ev.text || "")}</div>
            </div>
          `
            )
            .join("")}
        </div>

        <div class="vessel-result-foot">
          <div class="cell-sub-11">Nguồn: ${escapeHtml(t.source || (mode === "live" ? "API tracking" : "Dữ liệu mẫu (mô phỏng)"))}</div>
          ${
            v.imo
              ? `<div class="vessel-ext-links">
            <a href="https://www.marinetraffic.com/en/ais/details/ships/imo:${encodeURIComponent(v.imo)}" target="_blank" rel="noopener noreferrer" title="Mở theo IMO trên MarineTraffic (trang ngoài)">Mở MarineTraffic</a>
            <a href="https://www.vesselfinder.com/?imo=${encodeURIComponent(v.imo)}" target="_blank" rel="noopener noreferrer" title="Mở theo IMO trên VesselFinder (trang ngoài)">Mở VesselFinder</a>
          </div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function renderVesselTrackingCard() {
    const samples = DATA.vesselTracking || [];
    const mode = state.vesselTrackMode === "live" ? "live" : "mock";
    const result = state.vesselTrackResult;
    const apiBase = String(DATA.trackingApiBase || "").trim();
    let resultHtml;
    if (result) {
      resultHtml = renderVesselTrackingResult(result, mode);
    } else if (state.vesselTrackQuery) {
      resultHtml = `
        <div class="vessel-track-empty">
          <div class="fw-600">Không tìm thấy “${escapeHtml(state.vesselTrackQuery)}” trong dữ liệu mẫu</div>
          <div class="cell-sub">Kiểm tra lại tên tàu, số chuyến, IMO/MMSI hoặc số B/L. Muốn tra cứu nguồn ngoài cần cấu hình backend/API tracking (trackingApiBase).</div>
        </div>`;
    } else {
      resultHtml = renderVesselTrackEmpty();
    }
    return `
      <div class="card vessel-track-card" id="vesselTrackCard">
        <div class="card-header">
          <div class="card-title">
            Tra cứu hành trình tàu &amp; chuyến
            <span class="badge badge-neutral">${mode === "live" ? "Dữ liệu API" : "Dữ liệu mẫu"}</span>
          </div>
          <span class="cell-sub-11">${apiBase ? "Nguồn: API đã cấu hình (trackingApiBase)" : "Chưa cấu hình API — dùng dữ liệu mẫu"}</span>
        </div>
        <div class="card-body">
          <div class="vessel-track-search">
            <label class="sr-only" for="vesselTrackInput">Tên tàu, IMO/MMSI, số chuyến hoặc số B/L</label>
            <input type="text" id="vesselTrackInput" class="search-input vessel-track-input" placeholder="Nhập tên tàu, IMO/MMSI, số chuyến hoặc số B/L…" value="${escapeHtml(state.vesselTrackQuery)}" autocomplete="off" />
            <button class="btn btn-primary" id="btnTrackVessel" type="button">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/></svg>
              <span>Tra cứu hành trình</span>
            </button>
          </div>
          <div class="vessel-track-samples">
            <span class="cell-sub-11">Ví dụ (dữ liệu mẫu):</span>
            ${samples
              .map(
                (t) =>
                  `<button class="prompt-chip vessel-sample-chip" type="button" data-track-q="${escapeHtml(`${t.vessel.name} ${t.voyage}`)}">${escapeHtml(t.vessel.name)} &bull; ${escapeHtml(t.voyage)}</button>`
              )
              .join("")}
          </div>
          <div id="vesselTrackResult" aria-live="polite">
            ${resultHtml}
          </div>
          <div class="upload-note">Dữ liệu mẫu mô phỏng theo lịch tàu; số IMO/MMSI chỉ để minh họa. Muốn lấy dữ liệu thật từ trang tracking tàu (AIS/hãng tàu/aggregator) cần backend proxy + API key vì trình duyệt không gọi trực tiếp được (CORS, khóa API).</div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // CONTAINER / SEAL / VOYAGE ALLOCATION (FCL + LCL consol) — CRUD in RAM
  // ==========================================================================
  const CONTAINER_TYPES = ["20'DC", "40'DC", "40'HC", "40'RF", "20'RF"];
  const SEAL_TYPES = ["Shipper seal (bolt)", "Carrier seal (bolt)", "CFS seal (bolt)", "Customs seal (plastic)"];
  const CONTAINER_STATUS_OPTIONS = [
    ["warning", "Chờ lên tàu / chờ đóng hàng"],
    ["on_track", "Đã lên tàu / đang chở"],
    ["done", "Đã cập cảng / dỡ hàng"],
    ["good", "Đã rút hàng / trả vỏ"]
  ];
  const ISO6346_LETTER_VALUES = (() => {
    const map = {};
    let v = 10;
    for (let i = 0; i < 26; i++) {
      if (v % 11 === 0) v++;
      map[String.fromCharCode(65 + i)] = v;
      v++;
    }
    return map;
  })();

  function iso6346CheckDigit(code) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const ch = code[i].toUpperCase();
      const val = /[A-Z]/.test(ch) ? ISO6346_LETTER_VALUES[ch] : Number(ch);
      sum += val * Math.pow(2, i);
    }
    const rem = sum % 11;
    return rem === 10 ? 0 : rem;
  }

  function isValidContainerNo(input) {
    const no = String(input || "").toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z]{4}\d{7}$/.test(no)) return false;
    if (!/[UJZ]/.test(no[3])) return false;
    return iso6346CheckDigit(no.slice(0, 10)) === Number(no[10]);
  }

  function isLclShipment(s) {
    return /\bLCL\b/i.test((s && s.mode) || "");
  }

  function shipmentCargoType(s) {
    if (isLclShipment(s)) return "LCL";
    if (/\bFCL\b/i.test((s && s.mode) || "") || /reefer/i.test((s && s.mode) || "")) return "FCL";
    return "OTHER";
  }

  function findShipmentById(id) {
    for (const op of DATA.operations || []) {
      const found = (op.shipments || []).find((s) => s.id === id);
      if (found) return found;
    }
    return null;
  }

  function getCurrentAllocShipment() {
    const o = getOps();
    const list = o.shipments || [];
    let s = list.find((x) => x.id === state.allocationShipmentId);
    if (!s) {
      s = list.find((x) => (state.containerAllocations || []).some((a) => a.shipmentId === x.id)) || list[0];
      state.allocationShipmentId = s ? s.id : null;
    }
    return { shipment: s, ops: o };
  }

  function renderContainerRow(ct, allocId) {
    const voyageQ = ct.vessel && ct.voyage ? `${ct.vessel} ${ct.voyage}` : "";
    return `
      <tr>
        <td>
          <div class="cell-main mono">${escapeHtml(ct.no)}</div>
          <div class="cell-sub">${escapeHtml(ct.isoType || "")}${ct.vgmKg ? " &bull; VGM " + Number(ct.vgmKg).toLocaleString("vi-VN") + " kg" : ""}</div>
        </td>
        <td>
          <div class="fw-600 mono">${escapeHtml(ct.sealNo || "—")}</div>
          <div class="cell-sub">${escapeHtml(ct.sealType || "")}${ct.sealBy ? " &bull; " + escapeHtml(ct.sealBy) : ""}</div>
          ${ct.customsSeal ? `<div class="cell-sub-11">Hải quan: <span class="mono">${escapeHtml(ct.customsSeal)}</span></div>` : ""}
        </td>
        <td>
          ${
            ct.vessel
              ? `<div class="fw-600">${escapeHtml(ct.vessel)}</div><div class="cell-sub">Chuyến ${escapeHtml(ct.voyage || "—")}</div>`
              : `<span class="text-faint">Chưa gán chuyến</span>`
          }
        </td>
        <td class="fs-12">${escapeHtml(ct.gateIn || "—")}</td>
        <td>${statusBadge(ct.status, ct.statusLabel || ct.status)}</td>
        <td>
          <div class="row-actions">
            ${
              voyageQ
                ? `<button class="btn btn-sm btn-outline alloc-track-btn" type="button" data-track-q="${escapeHtml(voyageQ)}">Tra cứu tàu</button>`
                : ""
            }
            <button class="btn btn-sm btn-outline alloc-edit-btn" type="button" data-alloc-id="${escapeHtml(allocId)}" data-container-id="${escapeHtml(ct.id)}">Sửa</button>
            ${
              can("container.delete")
                ? `<button class="btn btn-sm btn-soft-danger alloc-delete-btn" type="button" data-alloc-id="${escapeHtml(allocId)}" data-container-id="${escapeHtml(ct.id)}" aria-label="Xoá container ${escapeHtml(ct.no)}">Xoá</button>`
                : `<button class="btn btn-sm btn-soft-danger alloc-delete-btn" type="button" data-alloc-id="${escapeHtml(allocId)}" data-container-id="${escapeHtml(ct.id)}" aria-label="Xoá container ${escapeHtml(ct.no)}" disabled title="Chỉ Quản trị được xoá container">Xoá</button>`
            }
          </div>
        </td>
      </tr>
    `;
  }

  function renderAllocationCard() {
    const { shipment: s, ops } = getCurrentAllocShipment();
    if (!s) return "";
    const cargo = shipmentCargoType(s);
    const alloc = (state.containerAllocations || []).find((a) => a.shipmentId === s.id) || null;
    const a = alloc || {
      bookingNo: "",
      blNumbers: s.blNumber ? [s.blNumber] : [],
      hbl: cargo === "LCL" ? s.blNumber || "" : "",
      mbl: "",
      consolId: "",
      cfs: "",
      cfsCutoff: "",
      cfsReceipt: "",
      consolMembers: [],
      containers: []
    };
    const containers = a.containers || [];
    const cargoBadge =
      cargo === "LCL"
        ? `<span class="badge badge-warning">LCL — hàng ghép</span>`
        : cargo === "FCL"
        ? `<span class="badge badge-info">FCL — container riêng</span>`
        : `<span class="badge badge-neutral">Hàng không / nội địa</span>`;
    const options = (ops.shipments || [])
      .map(
        (x) =>
          `<option value="${escapeHtml(x.id)}" ${x.id === s.id ? "selected" : ""}>${escapeHtml(`${x.id} • ${shipmentCargoType(x)} • ${x.customer}`)}</option>`
      )
      .join("");
    const canAllocate = cargo === "FCL" || cargo === "LCL";
    const addLabel = cargo === "LCL" ? "Thêm container ghép" : "Thêm container";
    let bodyHtml = "";
    if (cargo === "OTHER") {
      bodyHtml = `
        <div class="vessel-track-empty">
          <div class="fw-600">Lô ${escapeHtml(s.id)} không phải hàng container</div>
          <div class="cell-sub">Phương thức: ${escapeHtml(s.mode)} &bull; ${escapeHtml(s.carrier)}. Hàng bay/nội địa không phân bổ container &amp; seal biển — theo dõi theo AWB/vận đơn hoặc chuyến bay/chuyến xe.</div>
        </div>`;
    } else {
      const voyages = [
        ...new Set(containers.filter((c) => c.vessel && c.voyage).map((c) => `${c.vessel} • ${c.voyage}`))
      ];
      const metaHtml =
        cargo === "LCL"
          ? `
        <div class="vessel-meta-grid alloc-meta-grid">
          <div><span class="vessel-meta-label">HBL (House B/L)</span><span class="mono">${escapeHtml(a.hbl || "—")}</span></div>
          <div><span class="vessel-meta-label">MBL / Consol</span><span class="mono">${escapeHtml(a.mbl || "—")}${a.consolId ? " &bull; " + escapeHtml(a.consolId) : ""}</span></div>
          <div><span class="vessel-meta-label">CFS đóng / dỡ hàng</span><span>${escapeHtml(a.cfs || "—")}</span></div>
          <div><span class="vessel-meta-label">CFS cut-off</span><span>${escapeHtml(a.cfsCutoff || "—")}</span></div>
          <div><span class="vessel-meta-label">Ngày nhận hàng CFS</span><span>${escapeHtml(a.cfsReceipt || "—")}</span></div>
          <div><span class="vessel-meta-label">Booking</span><span class="mono">${escapeHtml(a.bookingNo || "—")}</span></div>
        </div>`
          : `
        <div class="vessel-meta-grid alloc-meta-grid">
          <div><span class="vessel-meta-label">Booking</span><span class="mono">${escapeHtml(a.bookingNo || "—")}</span></div>
          <div><span class="vessel-meta-label">B/L</span><span class="mono">${escapeHtml((a.blNumbers && a.blNumbers.length ? a.blNumbers.join(", ") : s.blNumber) || "—")}</span></div>
          <div><span class="vessel-meta-label">Chuyến tàu đã gán</span><span>${voyages.length ? escapeHtml(voyages.join("; ")) : "Chưa gán — chọn khi thêm/sửa container"}</span></div>
        </div>`;
      const consolHtml =
        cargo === "LCL"
          ? `
        <div class="vessel-section-title">Hàng ghép trong container (HBL trong consol)</div>
        ${
          (a.consolMembers || []).length
            ? `<div class="table-wrap">
          <table class="alloc-table alloc-consol-table">
            <thead><tr><th>HBL</th><th>Khách hàng / lô</th><th>Kiện</th><th>Kg</th><th>CBM</th><th>Ghi chú</th></tr></thead>
            <tbody>
              ${(a.consolMembers || [])
                .map(
                  (m) => `
                <tr class="${m.shipmentId === s.id ? "alloc-mine" : ""}">
                  <td class="mono fw-600">${escapeHtml(m.hbl)}</td>
                  <td>${escapeHtml(m.customer)}${m.shipmentId === s.id ? ` <span class="badge badge-info">Lô của bạn</span>` : ""}</td>
                  <td class="tabular">${m.cartons}</td>
                  <td class="tabular">${Number(m.grossKg).toLocaleString("vi-VN")} kg</td>
                  <td class="tabular">${m.cbm} CBM</td>
                  <td class="fs-12">${m.shipmentId === s.id ? "HBL của " + escapeHtml(s.id) : "HBL ghép cùng container"}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
            : `<div class="upload-empty">Chưa có danh sách HBL ghép trong consol — cập nhật khi consolidator gửi packing list/consol.</div>`
        }`
          : "";
      const tableHtml = containers.length
        ? `<div class="table-wrap">
          <table class="alloc-table alloc-container-table">
            <thead>
              <tr>
                <th>Container</th>
                <th>Seal</th>
                <th>Tàu / Chuyến</th>
                <th>Cổng vào (gate-in)</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>${containers.map((ct) => renderContainerRow(ct, alloc ? alloc.id : "")).join("")}</tbody>
          </table>
        </div>`
        : `<div class="vessel-track-empty">
          <div class="fw-600">${cargo === "LCL" ? "Chưa phân bổ container ghép" : "Chưa phân bổ container &amp; seal"}</div>
          <div class="cell-sub">${
            cargo === "LCL"
              ? "Hàng LCL vào CFS rồi đóng ghép cùng HBL khác; container và CFS seal do CFS/consolidator gán khi stuffing. Bấm “Thêm container ghép” để ghi nhận."
              : "Khi lấy vỏ/đóng hàng, ghi số container, seal và chuyến tàu để theo dõi. Bấm “Thêm container”."
          }</div>
        </div>`;
      bodyHtml = `
        <div class="alloc-head">
          <div>
            <div class="fw-600">${escapeHtml(s.id)} — ${escapeHtml(s.customer)}</div>
            <div class="cell-sub">${escapeHtml(s.mode)} &bull; ${escapeHtml(s.carrier)} &bull; ${escapeHtml(s.route)}</div>
          </div>
          <div class="alloc-head-badges">${statusBadge(s.status, s.statusLabel || s.stageLabel || "Đang theo dõi")}</div>
        </div>
        ${metaHtml}
        ${consolHtml}
        <div class="vessel-section-title">${cargo === "LCL" ? "Container ghép &amp; CFS seal" : "Container &amp; Seal"}</div>
        ${tableHtml}`;
    }
    return `
      <div class="card alloc-card" id="allocCard">
        <div class="card-header">
          <div class="card-title">Phân bổ Container / Seal &amp; Chuyến tàu ${cargoBadge}</div>
          <div class="alloc-controls">
            <label class="sr-only" for="allocShipmentSelect">Chọn lô hàng cần phân bổ container</label>
            <select id="allocShipmentSelect" class="search-input alloc-select">${options}</select>
            ${
              canAllocate
                ? `<button class="btn btn-primary" id="btnAddContainer" type="button">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>${addLabel}</span>
            </button>`
                : ""
            }
          </div>
        </div>
        <div class="card-body">
          ${bodyHtml}
          <div class="upload-note">${
            cargo === "LCL"
              ? "LCL: khách không tự gán container riêng — hàng vào CFS, consolidator đóng ghép nhiều HBL vào container chung; container + CFS seal gán khi stuffing và theo dõi ở cấp consol/container."
              : "FCL: mỗi container có số container (ISO 6346), seal riêng; một B/L có thể gồm nhiều container. Gán chuyến tàu ở từng container để theo dõi kép: lịch tàu + sự kiện container."
          } Dữ liệu mẫu, thêm/sửa/xoá chỉ lưu trong RAM.</div>
        </div>
      </div>
    `;
  }

  function openContainerForm(shipmentId, allocId, containerId) {
    if (!requirePermission("container.edit", "thêm / sửa container")) return;
    const shipment = findShipmentById(shipmentId);
    if (!shipment) return;
    const cargo = shipmentCargoType(shipment);
    const alloc =
      (state.containerAllocations || []).find((x) => x.id === allocId) ||
      (state.containerAllocations || []).find((x) => x.shipmentId === shipmentId);
    const c = containerId && alloc ? (alloc.containers || []).find((x) => x.id === containerId) : null;
    const editing = !!c;
    const defType = editing ? c.isoType || "40'HC" : "40'HC";
    const defSealType = editing ? c.sealType || SEAL_TYPES[0] : cargo === "LCL" ? "CFS seal (bolt)" : "Shipper seal (bolt)";
    const defSealBy = editing ? c.sealBy || "" : cargo === "LCL" ? "CFS/consolidator" : "Shipper";
    const defStatus = editing ? c.status || "warning" : "warning";
    const typeList = CONTAINER_TYPES.includes(defType) ? CONTAINER_TYPES : [defType].concat(CONTAINER_TYPES);
    const sealTypeList = SEAL_TYPES.includes(defSealType) ? SEAL_TYPES : [defSealType].concat(SEAL_TYPES);
    const curVessel = editing ? c.vessel || "" : "";
    const curVoyage = editing ? c.voyage || "" : "";
    const curVal = curVessel && curVoyage ? `${curVessel}|${curVoyage}` : "";
    let seenCur = false;
    const voyageOptions = [`<option value="">Chưa gán chuyến</option>`];
    (DATA.vesselTracking || []).forEach((v) => {
      const val = `${v.vessel.name}|${v.voyage}`;
      if (val === curVal) seenCur = true;
      voyageOptions.push(
        `<option value="${escapeHtml(val)}" ${val === curVal ? "selected" : ""}>${escapeHtml(`${v.vessel.name} • ${v.voyage} — ${v.vessel.carrier}`)}</option>`
      );
    });
    if (curVal && !seenCur) {
      voyageOptions.push(`<option value="${escapeHtml(curVal)}" selected>${escapeHtml(`${curVessel} • ${curVoyage}`)}</option>`);
    }
    const body = `
      <form id="containerForm" class="contact-form" novalidate>
        <div class="form-row">
          <label for="ctNo">Số container (ISO 6346: 4 chữ + 7 số, VD MSKU9042189) <span class="req">*</span></label>
          <input id="ctNo" type="text" class="form-input mono" value="${escapeHtml(editing ? c.no : "")}" maxlength="11" placeholder="VD: MSKU9042189" autocomplete="off" />
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="ctType">Loại container</label>
            <select id="ctType" class="form-input">
              ${typeList.map((t) => `<option value="${escapeHtml(t)}" ${t === defType ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="ctSeal">Số seal <span class="req">*</span></label>
            <input id="ctSeal" type="text" class="form-input mono" value="${escapeHtml(editing ? c.sealNo || "" : "")}" maxlength="40" placeholder="VD: MA-SL-771204" autocomplete="off" />
          </div>
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="ctSealType">Loại seal</label>
            <select id="ctSealType" class="form-input">
              ${sealTypeList.map((t) => `<option value="${escapeHtml(t)}" ${t === defSealType ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="ctSealBy">Người gán seal</label>
            <input id="ctSealBy" type="text" class="form-input" value="${escapeHtml(editing ? c.sealBy || "" : defSealBy)}" maxlength="60" placeholder="VD: Shipper / CFS Ningbo" />
          </div>
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="ctCustomsSeal">Seal hải quan (nếu có)</label>
            <input id="ctCustomsSeal" type="text" class="form-input mono" value="${escapeHtml(editing ? c.customsSeal || "" : "")}" maxlength="40" />
          </div>
          <div>
            <label for="ctVgm">VGM (kg)</label>
            <input id="ctVgm" type="number" class="form-input" min="0" step="1" value="${escapeHtml(editing && c.vgmKg ? String(c.vgmKg) : "")}" placeholder="VD: 14780" />
          </div>
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="ctVoyage">Chuyến tàu theo dõi</label>
            <select id="ctVoyage" class="form-input">${voyageOptions.join("")}</select>
          </div>
          <div>
            <label for="ctGateIn">Cổng vào / gate-in</label>
            <input id="ctGateIn" type="text" class="form-input" value="${escapeHtml(editing ? c.gateIn || "" : "")}" maxlength="40" placeholder="VD: 10/12/2026 14:20" />
          </div>
        </div>
        <div class="form-row">
          <label for="ctStatus">Trạng thái container</label>
          <select id="ctStatus" class="form-input">
            ${CONTAINER_STATUS_OPTIONS.map(([v, label]) => `<option value="${v}" ${defStatus === v ? "selected" : ""}>${label}</option>`).join("")}
          </select>
        </div>
        <div class="form-error" id="ctError" role="alert" hidden></div>
        <div class="upload-note">${
          cargo === "LCL"
            ? "LCL: container là container ghép của consol — số container &amp; CFS seal gán khi đóng hàng tại CFS và dùng chung cho nhiều HBL. Chọn chuyến tàu để theo dõi cả container lẫn lịch tàu."
            : "FCL: ghi số container + seal thực tế đã gán cho lô. Kiểm tra số container theo ISO 6346 (check digit hợp lệ)."
        } Dữ liệu chỉ lưu trong RAM.</div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Lưu</button>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" type="button" id="btnCancelContainer">Huỷ</button>
      <button class="btn btn-primary" type="button" id="btnSaveContainer">${editing ? "Lưu thay đổi" : cargo === "LCL" ? "Thêm container ghép" : "Thêm container"}</button>
    `;
    openModal(
      editing
        ? `Sửa container: ${c.no}`
        : cargo === "LCL"
        ? "Thêm container ghép (LCL)"
        : "Thêm container (FCL)",
      `${shipment.id} • ${shipment.mode} • ${shipment.customer}`,
      body,
      footer
    );
    setFormBaseline($("#containerForm"));
    const cancelBtn = $("#btnCancelContainer");
    if (cancelBtn) cancelBtn.addEventListener("click", requestCloseModal);
    const saveBtn = $("#btnSaveContainer");
    if (saveBtn) saveBtn.addEventListener("click", () => saveContainer(shipmentId, alloc ? alloc.id : allocId, containerId));
    const form = $("#containerForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        saveContainer(shipmentId, alloc ? alloc.id : allocId, containerId);
      });
    }
    const first = $("#ctNo");
    if (first) first.focus();
  }

  function saveContainer(shipmentId, allocId, containerId) {
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };
    const no = val("ctNo").toUpperCase().replace(/\s+/g, "");
    const sealNo = val("ctSeal");
    const errEl = document.getElementById("ctError");
    const fail = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
      return false;
    };
    if (!no) return fail("Vui lòng nhập số container.");
    if (!isValidContainerNo(no)) return fail("Số container không hợp lệ theo ISO 6346 (4 chữ cái + 6 số + 1 số check digit; ví dụ MSKU9042189).");
    if (!sealNo) return fail("Vui lòng nhập số seal.");
    const vgmRaw = val("ctVgm");
    if (vgmRaw && (!/^\d+$/.test(vgmRaw) || Number(vgmRaw) <= 0)) return fail("VGM phải là số dương (kg).");
    const duplicate = (state.containerAllocations || []).some((al) =>
      (al.containers || []).some((ct) => ct.no === no && ct.id !== containerId)
    );
    if (duplicate) return fail("Số container " + no + " đã được phân bổ ở bản ghi khác.");
    const shipment = findShipmentById(shipmentId);
    if (!shipment) return fail("Không tìm thấy lô hàng.");
    const cargo = shipmentCargoType(shipment);
    let alloc =
      (state.containerAllocations || []).find((al) => al.id === allocId) ||
      (state.containerAllocations || []).find((al) => al.shipmentId === shipmentId);
    if (!alloc) {
      alloc = {
        id: "alloc-new-" + state.nextAllocId++,
        shipmentId,
        mode: cargo === "LCL" ? "LCL" : "FCL",
        bookingNo: "",
        blNumbers: shipment.blNumber ? [shipment.blNumber] : [],
        hbl: cargo === "LCL" ? shipment.blNumber || "" : "",
        mbl: "",
        consolId: "",
        cfs: "",
        cfsCutoff: "",
        cfsReceipt: "",
        consolMembers: [],
        containers: []
      };
      state.containerAllocations.push(alloc);
    }
    const voyageRaw = val("ctVoyage");
    const [vessel, voyage] = voyageRaw ? voyageRaw.split("|") : ["", ""];
    const status = val("ctStatus") || "warning";
    const statusLabel = (CONTAINER_STATUS_OPTIONS.find((x) => x[0] === status) || ["warning", "Chờ lên tàu / chờ đóng hàng"])[1];
    const payload = {
      no,
      isoType: val("ctType") || "40'HC",
      sealNo,
      sealType: val("ctSealType"),
      sealBy: val("ctSealBy"),
      customsSeal: val("ctCustomsSeal"),
      vgmKg: vgmRaw ? Number(vgmRaw) : null,
      vessel,
      voyage,
      gateIn: val("ctGateIn"),
      status,
      statusLabel
    };
    if (containerId) {
      const idx = alloc.containers.findIndex((ct) => ct.id === containerId);
      if (idx < 0) {
        closeModal();
        return false;
      }
      alloc.containers[idx] = Object.assign({}, alloc.containers[idx], payload);
    } else {
      alloc.containers.push(Object.assign({ id: "cnt-new-" + state.nextContainerId++ }, payload));
    }
    closeModal();
    state.allocationShipmentId = shipmentId;
    renderView();
    showToast(
      `Đã lưu container <strong>${escapeHtml(no)}</strong> • seal ${escapeHtml(sealNo)}${voyage ? " • chuyến " + escapeHtml(voyage) : ""} (lưu trong RAM).`,
      "success"
    );
    return true;
  }

  function deleteContainer(allocId, containerId) {
    if (!requirePermission("container.delete", "xoá container")) return;
    const alloc = (state.containerAllocations || []).find((a) => a.id === allocId);
    if (!alloc) return;
    const idx = (alloc.containers || []).findIndex((c) => c.id === containerId);
    if (idx < 0) return;
    const ct = alloc.containers[idx];
    confirmAction({
      title: "Xoá container",
      message: `Xoá container <strong>${escapeHtml(ct.no)}</strong> (seal ${escapeHtml(ct.sealNo || "—")}) khỏi phân bổ của lô <strong>${escapeHtml(alloc.shipmentId)}</strong>? Có thể hoàn tác ngay.`,
      confirmLabel: "Xoá container",
      danger: true,
      onConfirm: () => {
        const i = (alloc.containers || []).findIndex((c) => c.id === containerId);
        if (i < 0) return;
        const [removed] = alloc.containers.splice(i, 1);
        logCoreAction(alloc.shipmentId, "Xoá container", `${removed.no} • seal ${removed.sealNo || "—"}`);
        const binId = pushRecycleBin({ type: "container", allocId: alloc.id, index: i, data: removed, label: `container ${removed.no}` });
        renderView();
        showUndoToast(`Đã xoá container <strong>${escapeHtml(removed.no)}</strong> khỏi phân bổ (chỉ trong RAM).`, binId, "info");
      }
    });
  }

  // ==========================================================================
  // Phase 1.9 — Chargeable weight (weight vs volume) & cargo compliance
  // ==========================================================================
  function parseNumberLoose(str) {
    let s = String(str == null ? "" : str).trim().replace(/\s/g, "");
    if (!s) return null;
    if (s.includes(",") && s.includes(".")) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (s.includes(",")) {
      const decimals = s.split(",").pop();
      s = decimals.length <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
    }
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  function fmtCalcNumber(n, digits) {
    const v = Number(n);
    if (!isFinite(v)) return "0";
    return v.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function fmtVnd(n) {
    const v = Number(n);
    const cur = (state.prefs && state.prefs.currency) || "VND";
    const loc = (state.prefs && state.prefs.locale) === "en" ? "en-US" : "vi-VN";
    if (!isFinite(v)) return cur === "USD" ? "$0.00" : "0 VNĐ";
    if (cur === "USD") {
      const usd = v / USD_RATE_VND;
      const formatted = usd.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return (state.prefs && state.prefs.locale) === "en" ? `$${formatted}` : `${formatted} USD`;
    }
    return Math.round(v).toLocaleString(loc) + " VNĐ";
  }

  function computeCargoCalc(cin) {
    const options = DATA.cargoCalcOptions || { modes: [] };
    const modes = options.modes || [];
    const mode = modes.find((m) => m.id === cin.mode) || modes[0] || { id: "sea", label: "—", kgPerCbm: 1000 };
    const cartons = Math.max(0, Number(cin.cartons) || 0);
    const grossKg = Math.max(0, Number(cin.grossKg) || 0);
    const dims = [cin.dimL, cin.dimW, cin.dimH].map((v) => Math.max(0, Number(v) || 0));
    const cbm = cin.volumeMode === "dims"
      ? (dims[0] * dims[1] * dims[2] * cartons) / 1000000
      : Math.max(0, Number(cin.cbm) || 0);
    const volumetricKg = cbm * (Number(mode.kgPerCbm) || 0);
    const basis = volumetricKg > grossKg ? "volume" : "weight";
    const chargeableKg = Math.max(grossKg, volumetricKg);
    const rateKg = Math.max(0, Number(cin.rateKg) || 0);
    const rateCbm = Math.max(0, Number(cin.rateCbm) || 0);
    const charge = basis === "volume" ? cbm * rateCbm : grossKg * rateKg;
    return { mode, cartons, grossKg, dims, cbm, volumetricKg, basis, chargeableKg, rateKg, rateCbm, charge };
  }

  function parsePackingList(text) {
    const src = String(text || "");
    const out = { cartons: null, grossKg: null, cbm: null, dims: null };
    let m = src.match(/Total\s*Cartons?\s*[:\-|]?\s*([\d.,]+)/i)
      || src.match(/([\d.,]+)\s*CTNS?\b/i)
      || src.match(/([\d.,]+)\s*(?:cartons?|kiện|thùng)\b/i);
    if (m) out.cartons = parseNumberLoose(m[1]);
    m = src.match(/(?:Gross\s*Weight|Trọng\s*lượng\s*gộp|\bGW\b)\s*[:\-|]?\s*([\d.,]+)/i)
      || src.match(/([\d.,]+)\s*KGS?\b/i);
    if (m) out.grossKg = parseNumberLoose(m[1]);
    m = src.match(/(?:Volume|Measurement|Thể\s*tích)\s*[:\-|]?\s*([\d.,]+)\s*(?:CBM|M3|m³)?/i)
      || src.match(/([\d.,]+)\s*CBM\b/i);
    if (m) out.cbm = parseNumberLoose(m[1]);
    m = src.match(/(?:Dimensions?|Kích\s*thước|D×R×C|DxRxC)\s*[:\-|]?\s*([\d.,]+)\s*[x×*]\s*([\d.,]+)\s*[x×*]\s*([\d.,]+)\s*(?:cm)?/i)
      || src.match(/([\d.,]+)\s*[x×*]\s*([\d.,]+)\s*[x×*]\s*([\d.,]+)\s*cm\b/i);
    if (m) {
      const d = [m[1], m[2], m[3]].map((s) => parseNumberLoose(s));
      if (d.every((n) => n !== null && n > 0)) out.dims = d;
    }
    return out;
  }

  function renderCargoCalcResult() {
    const calc = computeCargoCalc(state.cargoCalc);
    const volumeBasis = calc.basis === "volume";
    return `
      <div class="calc-result">
        <div class="calc-result-head">
          <span class="badge ${volumeBasis ? "badge-info" : "badge-success"}">${volumeBasis ? "Tính cước theo thể tích quy đổi" : "Tính cước theo khối lượng thực"}</span>
          <span class="cell-sub">${escapeHtml(calc.mode.label)}</span>
        </div>
        <div class="vessel-meta-grid calc-meta-grid">
          <div><span class="vessel-meta-label">Tổng kiện</span><span>${fmtCalcNumber(calc.cartons, 0)} kiện</span></div>
          <div><span class="vessel-meta-label">Tổng thể tích</span><span>${fmtCalcNumber(calc.cbm, 2)} CBM</span></div>
          <div><span class="vessel-meta-label">Khối lượng thực</span><span>${fmtCalcNumber(calc.grossKg, 2)} kg</span></div>
          <div><span class="vessel-meta-label">Trọng lượng thể tích</span><span>${fmtCalcNumber(calc.volumetricKg, 2)} kg</span></div>
          <div><span class="vessel-meta-label">Trọng lượng tính cước</span><span>${fmtCalcNumber(calc.chargeableKg, 2)} kg</span></div>
          <div><span class="vessel-meta-label">Cước ước tính</span><span>${fmtVnd(calc.charge)}</span></div>
        </div>
        <div class="calc-basis-note">${
          volumeBasis
            ? `Thể tích quy đổi <strong>${fmtCalcNumber(calc.volumetricKg, 2)} kg</strong> lớn hơn khối lượng thực <strong>${fmtCalcNumber(calc.grossKg, 2)} kg</strong> → tính <strong>${fmtCalcNumber(calc.cbm, 2)} CBM × đơn giá/CBM</strong>.`
            : `Khối lượng thực <strong>${fmtCalcNumber(calc.grossKg, 2)} kg</strong> lớn hơn hoặc bằng trọng lượng thể tích <strong>${fmtCalcNumber(calc.volumetricKg, 2)} kg</strong> → tính <strong>${fmtCalcNumber(calc.grossKg, 2)} kg × đơn giá/kg</strong>.`
        }</div>
        <div class="upload-note">Công thức mô phỏng theo chế độ đã chọn; đơn giá do người dùng nhập, không phải biểu giá thật. Nếu khách chưa tính thể tích, chọn “Nhập D×R×C” để tự tính CBM.</div>
      </div>
    `;
  }

  function renderCargoCalcCard() {
    const calc = state.cargoCalc;
    const options = DATA.cargoCalcOptions || { modes: [] };
    return `
      <div class="card" id="cargoCalcCard">
        <div class="card-header">
          <div class="card-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>
            Tính cước: khối lượng vs thể tích quy đổi
          </div>
          <span class="badge badge-neutral">Mô phỏng</span>
        </div>
        <div class="card-body">
          <div class="calc-form">
            <div class="form-row-2">
              <div>
                <label for="calcMode">Phương thức quy đổi</label>
                <select id="calcMode" class="form-input" data-calc-field="mode">
                  ${(options.modes || []).map((m) => `<option value="${m.id}" ${m.id === calc.mode ? "selected" : ""}>${escapeHtml(m.label)}</option>`).join("")}
                </select>
              </div>
              <div>
                <label for="calcVolumeMode">Cách nhập thể tích</label>
                <select id="calcVolumeMode" class="form-input" data-calc-field="volumeMode">
                  <option value="cbm" ${calc.volumeMode === "cbm" ? "selected" : ""}>Khách đã có thể tích (CBM)</option>
                  <option value="dims" ${calc.volumeMode === "dims" ? "selected" : ""}>Nhập D×R×C (cm/kiện)</option>
                </select>
              </div>
            </div>
            <div class="form-row-2">
              <div>
                <label for="calcGross">Khối lượng thực (kg)</label>
                <input id="calcGross" type="number" min="0" step="0.01" class="form-input" data-calc-field="grossKg" value="${escapeHtml(String(calc.grossKg))}" />
              </div>
              <div>
                <label for="calcCartons">Số kiện</label>
                <input id="calcCartons" type="number" min="0" step="1" class="form-input" data-calc-field="cartons" value="${escapeHtml(String(calc.cartons))}" />
              </div>
            </div>
            <div class="form-row" id="calcCbmRow" ${calc.volumeMode === "cbm" ? "" : "hidden"}>
              <label for="calcCbm">Tổng thể tích khách cung cấp (CBM)</label>
              <input id="calcCbm" type="number" min="0" step="0.01" class="form-input" data-calc-field="cbm" value="${escapeHtml(String(calc.cbm))}" />
            </div>
            <div class="form-row-3" id="calcDimsRow" ${calc.volumeMode === "dims" ? "" : "hidden"}>
              <div>
                <label for="calcDimL">Dài (cm)</label>
                <input id="calcDimL" type="number" min="0" step="0.1" class="form-input" data-calc-field="dimL" value="${escapeHtml(String(calc.dimL))}" />
              </div>
              <div>
                <label for="calcDimW">Rộng (cm)</label>
                <input id="calcDimW" type="number" min="0" step="0.1" class="form-input" data-calc-field="dimW" value="${escapeHtml(String(calc.dimW))}" />
              </div>
              <div>
                <label for="calcDimH">Cao (cm)</label>
                <input id="calcDimH" type="number" min="0" step="0.1" class="form-input" data-calc-field="dimH" value="${escapeHtml(String(calc.dimH))}" />
              </div>
            </div>
            <div class="form-row-2">
              <div>
                <label for="calcRateKg">Đơn giá theo kg (VNĐ/kg)</label>
                <input id="calcRateKg" type="number" min="0" step="100" class="form-input" data-calc-field="rateKg" value="${escapeHtml(String(calc.rateKg))}" />
              </div>
              <div>
                <label for="calcRateCbm">Đơn giá theo CBM (VNĐ/CBM)</label>
                <input id="calcRateCbm" type="number" min="0" step="1000" class="form-input" data-calc-field="rateCbm" value="${escapeHtml(String(calc.rateCbm))}" />
              </div>
            </div>
          </div>
          <div class="doc-input-actions">
            <span class="cell-sub">Lấy số liệu từ ô chứng từ phía trên hoặc nhập tay. Đơn giá tự nhập.</span>
            <div class="row-actions">
              <button class="btn btn-sm btn-outline" id="btnSampleCalc" type="button">Điền số mẫu</button>
              <button class="btn btn-sm btn-primary" id="btnParsePackingList" type="button">Lấy số liệu từ Packing List</button>
            </div>
          </div>
          <div id="calcResult">${renderCargoCalcResult()}</div>
        </div>
      </div>
    `;
  }

  function getComplianceSourceText() {
    const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId) || DATA.docCheckScenarios[0];
    const raw = state.docRawOverride !== null ? state.docRawOverride : sc.rawText;
    const names = (state.uploadedDocs || []).map((d) => d.name).join(" ");
    return `${raw}\n${names}`;
  }

  function detectComplianceDocs(text) {
    const lower = String(text || "").toLowerCase();
    const found = new Set();
    (DATA.complianceDocTypes || []).forEach((t) => {
      if ((t.hints || []).some((h) => lower.includes(String(h).toLowerCase()))) found.add(t.key);
    });
    return found;
  }

  function resolveCargoProfile(text) {
    const profiles = DATA.cargoProfiles || [];
    if (state.complianceProfileId !== "auto") {
      return profiles.find((p) => p.id === state.complianceProfileId) || profiles.find((p) => p.id === "general") || profiles[0];
    }
    const lower = String(text || "").toLowerCase();
    const match = profiles.find((p) => p.id !== "general" && (p.keywords || []).some((k) => lower.includes(String(k).toLowerCase())));
    return match || profiles.find((p) => p.id === "general") || profiles[0];
  }

  function findDocType(key) {
    return (DATA.complianceDocTypes || []).find((d) => d.key === key);
  }

  function renderComplianceResult() {
    const text = getComplianceSourceText();
    const profile = resolveCargoProfile(text);
    const autoDetected = detectComplianceDocs(text);
    const items = (profile.required || [])
      .map((key) => findDocType(key))
      .filter(Boolean)
      .map((dt) => {
        const auto = autoDetected.has(dt.key);
        const manual = state.complianceChecked.has(dt.key);
        return Object.assign({}, dt, { auto, manual, present: auto || manual });
      });
    const missing = items.filter((i) => !i.present);
    const profLabel = state.complianceProfileId === "auto" ? `Tự nhận diện: ${profile.label}` : profile.label;
    return `
      <div class="compliance-result">
        <div class="compliance-banner ${missing.length ? "is-warning" : "is-ok"}">
          <div class="fw-600">${missing.length
            ? `Cần bổ sung ${missing.length} giấy tờ cho nhóm “${escapeHtml(profile.label)}”`
            : `Đã đủ giấy tờ theo nhóm “${escapeHtml(profile.label)}”`}</div>
          <div class="fs-12">${escapeHtml(profile.note)}</div>
        </div>
        <div class="calc-basis-note"><strong>Nhóm hàng đang kiểm tra:</strong> ${escapeHtml(profLabel)}</div>
        <div class="compliance-docs">
          ${items
            .map(
              (i) => `
            <label class="compliance-item ${i.present ? "is-present" : "is-missing"}">
              <input type="checkbox" class="compliance-check" data-doc-key="${i.key}" ${i.present ? "checked" : ""} ${i.auto ? "disabled" : ""} />
              <span class="compliance-item-label">${escapeHtml(i.label)}</span>
              <span class="badge ${i.auto ? "badge-success" : i.present ? "badge-info" : "badge-danger"}">${i.auto ? "Có trong chứng từ/tệp" : i.present ? "Đã đánh dấu" : "Còn thiếu"}</span>
            </label>`
            )
            .join("")}
        </div>
        <div class="upload-note">Nguồn đối chiếu: ${(state.uploadedDocs || []).length} tệp đã tải lên + nội dung chứng từ hiện tại.${missing.length ? ` Ưu tiên bổ sung: ${missing.map((m) => escapeHtml(m.label)).join("; ")}.` : ""}</div>
      </div>
    `;
  }

  function renderComplianceCard() {
    const profiles = DATA.cargoProfiles || [];
    const selected = state.complianceProfileId;
    return `
      <div class="card" id="complianceCard">
        <div class="card-header">
          <div class="card-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>
            Soát kiểm dịch / kiểm định / giấy phép đặc biệt
          </div>
          <span class="badge badge-neutral">Mô phỏng</span>
        </div>
        <div class="card-body">
          <div class="form-row">
            <label for="complianceCargoSelect">Nhóm hàng để kiểm tra giấy tờ</label>
            <select id="complianceCargoSelect" class="form-input">
              <option value="auto" ${selected === "auto" ? "selected" : ""}>Tự nhận diện từ mô tả hàng / chứng từ</option>
              ${profiles.map((p) => `<option value="${p.id}" ${selected === p.id ? "selected" : ""}>${escapeHtml(p.label)}</option>`).join("")}
            </select>
          </div>
          <div id="complianceResult">${renderComplianceResult()}</div>
          <div class="upload-note">Quy tắc mô phỏng theo nhóm hàng; danh mục giấy tờ thực tế phụ thuộc quy định hải quan nước nhập và hợp đồng. Có thể đánh dấu tay các giấy tờ khách đã có.</div>
        </div>
      </div>
    `;
  }

  function updateCalcUI() {
    const res = $("#calcResult");
    if (res) res.innerHTML = renderCargoCalcResult();
    const dimsRow = $("#calcDimsRow");
    const cbmRow = $("#calcCbmRow");
    if (dimsRow) dimsRow.hidden = state.cargoCalc.volumeMode !== "dims";
    if (cbmRow) cbmRow.hidden = state.cargoCalc.volumeMode !== "cbm";
  }

  function syncCalcInputs() {
    const card = $("#cargoCalcCard");
    if (!card) return;
    Array.from(card.querySelectorAll("[data-calc-field]")).forEach((el) => {
      const v = state.cargoCalc[el.dataset.calcField];
      el.value = v === undefined || v === null ? "" : String(v);
    });
    updateCalcUI();
  }

  // --------------------------------------------------------------------------
  // Phase 1.10 — Cut-off CFS/SI warnings (cargo/docs not updated)
  // --------------------------------------------------------------------------
  function parseVnDateTime(str) {
    const m = String(str || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
    if (!m) return null;
    const t = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || "0"), Number(m[5] || "0"), 0).getTime();
    return isFinite(t) ? t : null;
  }

  function humanDuration(ms) {
    const totalMin = Math.max(0, Math.round(ms / 60000));
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days > 0) return `${days} ngày ${hours} giờ`;
    if (hours > 0) return `${hours} giờ ${mins} phút`;
    return `${mins} phút`;
  }

  function cutoffRelativeLabel(at, now) {
    if (at == null) return "Không áp dụng";
    return now > at ? `Đã qua cut-off ${humanDuration(now - at)}` : `Còn ${humanDuration(at - now)}`;
  }

  function computeCutOffRows() {
    const parsedNow = parseVnDateTime(DATA.cutOffDemoNow);
    const clock = parsedNow == null ? Date.now() : parsedNow;
    const opsId = getOps().id;
    return (DATA.cutOffDeadlines || [])
      .filter((e) => e.opsId === opsId)
      .map((entry) => computeCutOffRow(entry, clock));
  }

  function computeCutOffRow(entry, clock) {
        const DAY = 24 * 3600 * 1000;
        const alloc = (state.containerAllocations || []).find(
          (a) => a.shipmentId === entry.shipmentId && (a.containers || []).length > 0
        );
        const cargoUpdated = !!alloc || state.cutOffCargoMarked.has(entry.id);
        const docsUpdated = state.cutOffDocsMarked.has(entry.id);
        const siAt = parseVnDateTime(entry.siCutoff);
        const cfsAt = parseVnDateTime(entry.cfsCutoff);
        const alerts = [];
        const docNote = entry.docsNote ? ` (${entry.docsNote})` : "";
        if (!cargoUpdated) {
          if (cfsAt == null) alerts.push({ type: "warning", text: "Chưa cập nhật hàng hoá" });
          else if (clock > cfsAt) alerts.push({ type: "danger", text: `Quá hạn CFS cut-off ${entry.cfsCutoff}: chưa cập nhật hàng hoá` });
          else if (cfsAt - clock <= DAY) alerts.push({ type: "warning", text: `Sắp đến CFS cut-off ${entry.cfsCutoff}: chưa cập nhật hàng hoá` });
          else alerts.push({ type: "warning", text: `Chưa cập nhật hàng hoá (hạn CFS ${entry.cfsCutoff})` });
        }
        if (!docsUpdated) {
          if (siAt == null) alerts.push({ type: "warning", text: `Chưa cập nhật chứng từ${docNote}` });
          else if (clock > siAt) alerts.push({ type: "danger", text: `Quá hạn SI cut-off ${entry.siCutoff}: chưa cập nhật chứng từ${docNote}` });
          else if (siAt - clock <= DAY) alerts.push({ type: "warning", text: `Sắp đến SI cut-off ${entry.siCutoff}: chưa cập nhật chứng từ${docNote}` });
          else alerts.push({ type: "warning", text: `Chưa cập nhật chứng từ (hạn SI ${entry.siCutoff})${docNote}` });
        }
        const danger = alerts.some((a) => a.type === "danger");
        return {
          entry,
          cargoUpdated,
          docsUpdated,
          alerts,
          siLabel: cutoffRelativeLabel(siAt, clock),
          cfsLabel: cutoffRelativeLabel(cfsAt, clock),
          rowStatus: alerts.length ? (danger ? "danger" : "warning") : "ok"
        };
  }

  function renderCutOffBody() {
    const rows = computeCutOffRows();
    const warnCount = rows.filter((r) => r.alerts.length).length;
    return `
      <div class="cutoff-summary">
        <span class="badge ${warnCount ? "badge-warning" : "badge-success"}">${warnCount ? `${warnCount} lô cần xử lý` : "Không có cảnh báo"}</span>
        <span class="cell-sub">Mốc giờ mô phỏng: ${escapeHtml(DATA.cutOffDemoNow)} — mảng ${escapeHtml(getOps().shortName)}</span>
      </div>
      <div class="table-wrap">
        <table class="cutoff-table">
          <thead>
            <tr>
              <th>Lô hàng / Khách</th>
              <th>CFS cut-off</th>
              <th>SI cut-off</th>
              <th>Hàng hoá</th>
              <th>Chứng từ</th>
              <th>Cảnh báo</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr class="${r.rowStatus === "danger" ? "row-bad" : r.rowStatus === "warning" ? "row-warn" : ""}">
                <td>
                  <div class="cell-main">${escapeHtml(r.entry.shipmentId)}</div>
                  <div class="cell-sub">${escapeHtml(r.entry.customer)}</div>
                  <div class="cell-sub">${escapeHtml(r.entry.mode)}</div>
                </td>
                <td>
                  <div>${escapeHtml(r.entry.cfsCutoff || "—")}</div>
                  <div class="cell-sub">${escapeHtml(r.cfsLabel)}</div>
                </td>
                <td>
                  <div>${escapeHtml(r.entry.siCutoff || "—")}</div>
                  <div class="cell-sub">${escapeHtml(r.siLabel)}</div>
                </td>
                <td><span class="badge ${r.cargoUpdated ? "badge-success" : "badge-danger"}">${r.cargoUpdated ? "Đã cập nhật" : "Chưa cập nhật"}</span></td>
                <td>
                  <span class="badge ${r.docsUpdated ? "badge-success" : "badge-danger"}">${r.docsUpdated ? "Đã cập nhật" : "Chưa cập nhật"}</span>
                  ${!r.docsUpdated && r.entry.docsNote ? `<div class="cell-sub">${escapeHtml(r.entry.docsNote)}</div>` : ""}
                </td>
                <td class="cutoff-alerts">
                  ${r.alerts.length
                    ? r.alerts.map((a) => `<div class="cutoff-alert is-${a.type}">${escapeHtml(a.text)}</div>`).join("")
                    : `<span class="cell-sub">Đã cập nhật trước cut-off.</span>`}
                </td>
                <td>
                  <div class="row-actions">
                    ${!r.cargoUpdated ? `<button class="btn btn-sm btn-outline cutoff-btn" type="button" data-cutoff-action="cargo" data-cutoff-id="${r.entry.id}">Ghi nhận hàng hoá</button>` : ""}
                    ${!r.docsUpdated ? `<button class="btn btn-sm btn-outline cutoff-btn" type="button" data-cutoff-action="docs" data-cutoff-id="${r.entry.id}">Ghi nhận chứng từ</button>` : ""}
                  </div>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderCutOffCard() {
    const rows = computeCutOffRows();
    const warnCount = rows.filter((r) => r.alerts.length).length;
    return `
      <div class="card" id="cutOffCard">
        <div class="card-header">
          <div class="card-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
            Cảnh báo cut-off CFS / SI — hàng hoá &amp; chứng từ
          </div>
          <span class="badge ${warnCount ? "badge-warning" : "badge-success"}" id="cutOffBadge">${warnCount ? `${warnCount} cảnh báo` : "Không có cảnh báo"}</span>
        </div>
        <div class="card-body">
          <div id="cutOffBody">${renderCutOffBody()}</div>
          <div class="upload-note">Mô phỏng: “Hàng hoá” được coi là đã cập nhật khi lô có phân bổ container (hoặc bấm “Ghi nhận hàng hoá”); “Chứng từ” theo trạng thái ghi nhận của từng lô. Mốc giờ lấy từ dữ liệu mẫu, không phải giờ hệ thống thật.</div>
        </div>
      </div>
    `;
  }

  function refreshCutOffUI() {
    const body = $("#cutOffBody");
    const badge = $("#cutOffBadge");
    if (body) body.innerHTML = renderCutOffBody();
    if (badge) {
      const rows = computeCutOffRows();
      const warnCount = rows.filter((r) => r.alerts.length).length;
      badge.className = `badge ${warnCount ? "badge-warning" : "badge-success"}`;
      badge.textContent = warnCount ? `${warnCount} cảnh báo` : "Không có cảnh báo";
    }
  }

  // ==========================================================================
  // VIEW 2: XNK DOCS CROSS-CHECK & SHIPMENT TRACKING
  // ==========================================================================
  function renderDocsTracking() {
    const o = getOps();
    const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId) || DATA.docCheckScenarios[0];
    const rawText = state.docRawOverride !== null ? state.docRawOverride : sc.rawText;
    const rawLabel = state.docRawLabel || sc.sender;

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Chứng từ XNK &amp; Tracking lô hàng</h2>
          <p class="page-subtitle">Tự động đối chiếu chéo Commercial Invoice, Packing List, Draft B/L &amp; bóc tách tin nhắn Zalo Ops hiện trường</p>
        </div>
        <span class="badge badge-info">Chuẩn Hải quan VNACCS / VCIS</span>
      </div>

      <!-- Interactive cross-check workbench -->
      <div class="card doc-workbench">
        <div class="card-header">
          <div class="card-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            Đối chiếu chứng từ XNK &amp; cập nhật Tracking
          </div>
          <div class="tab-pills">
            ${DATA.docCheckScenarios
              .map((s) => `<button class="tab-pill scenario-tab ${s.id === sc.id ? "active" : ""}" data-sc-id="${s.id}">${s.title}</button>`)
              .join("")}
          </div>
        </div>
        <div class="card-body">
          <div class="grid-equal mb-0">
            <div>
              <div class="doc-input-head">
                <span class="section-label">Đầu vào: Dữ liệu chứng từ / Zalo hiện trường</span>
                <span class="badge badge-warning">${sc.time}</span>
              </div>
              <label class="sr-only" for="docRawInput">Nội dung chứng từ cần đối chiếu</label>
              <div class="doc-input-box">
                <div class="doc-input-sender">${escapeHtml(rawLabel)}</div>
                <textarea id="docRawInput" rows="8" class="doc-input-text">${escapeHtml(rawText)}</textarea>
              </div>
              <div class="doc-input-actions">
                <span class="cell-sub">* Có thể sửa thử số liệu trên rồi bấm nút đối chiếu.</span>
                <button class="btn btn-primary" id="btnAnalyzeDocs">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                  <span>Soát lỗi &amp; cập nhật Tracking</span>
                </button>
              </div>
            </div>

            <div id="aiDocOutput">
              ${
                state.scenarioAnalyzed
                  ? renderParsedDocResult(sc)
                  : `
                <div class="doc-result-empty">
                  <div class="doc-result-empty-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/></svg>
                  </div>
                  <div class="doc-result-empty-title">Sẵn sàng đối chiếu chéo chứng từ</div>
                  <div class="doc-result-empty-text">Bấm <strong>"Soát lỗi &amp; cập nhật Tracking"</strong> để phát hiện lệch trọng lượng, HS Code, Incoterms hoặc bóc tách tin nhắn Ops hiện trường.</div>
                </div>
              `
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Document intake: local upload or simulated mailbox -->
      <div class="grid-equal intake-grid">
        ${renderUploadCard()}
        ${renderMailboxCard()}
      </div>

      <!-- Phase 1.9: chargeable weight (weight vs volume) + cargo compliance check -->
      <div class="grid-equal calc-grid">
        ${renderCargoCalcCard()}
        ${renderComplianceCard()}
      </div>

      <!-- Phase 1.10: CFS / SI cut-off warnings -->
      ${renderCutOffCard()}

      ${renderAllocationCard()}

      ${renderVesselTrackingCard()}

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
                <th>Chẩn đoán &amp; hành động</th>
              </tr>
            </thead>
            <tbody>
              ${o.shipments
                .map((s) => {
                  const steps = [1, 2, 3, 4, 5]
                    .map((n) => `<div class="ms-step ${n <= s.stageIndex ? `done ${s.status === "done" ? "ok" : s.status}` : ""}"></div>`)
                    .join("");
                  const trk = (DATA.vesselTracking || []).find((t) => t.shipmentId === s.id);
                  return `
                  <tr>
                    <td>
                      <div class="cell-main">${s.id}</div>
                      <div class="cell-sub mono">${s.blNumber}</div>
                    </td>
                    <td>
                      <div class="cell-main">${s.customer}</div>
                      <div class="cell-sub">${s.route}</div>
                    </td>
                    <td>
                      <div class="fw-600">${s.mode}</div>
                      <div class="cell-sub">${s.carrier}</div>
                      ${
                        trk
                          ? `<button class="link-btn vessel-row-track" type="button" data-track-q="${escapeHtml(`${trk.vessel.name} ${trk.voyage}`)}" aria-label="Tra cứu hành trình tàu ${escapeHtml(trk.vessel.name)} chuyến ${escapeHtml(trk.voyage)}">Tàu ${escapeHtml(trk.vessel.name)} &bull; ${escapeHtml(trk.voyage)}</button>`
                          : ""
                      }
                    </td>
                    <td class="tabular fs-12">
                      <div>ETD: <strong>${fmtD(s.etd)}</strong></div>
                      <div>ETA: <strong>${s.eta}</strong></div>
                    </td>
                    <td>
                      <div class="stage-label ${s.status === "critical" ? "is-critical" : s.status === "warning" ? "is-warning" : ""}">${s.stageLabel}</div>
                      <div class="milestone-bar">${steps}</div>
                    </td>
                    <td class="td-note">${s.aiNote}</td>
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
      <div class="doc-result">
        <div class="doc-result-head">
          <span class="badge ${isErr ? "badge-danger" : "badge-success"}">${r.docStatus}</span>
          <span class="cell-sub fw-600">${r.savingNote}</span>
        </div>
        <div class="extracted-field field-ok">
          <label>Thông tin khớp / đã nhận diện</label>
          <div>${r.matchedFields}</div>
        </div>
        <div class="extracted-field ${isErr ? "field-error" : ""}">
          <label>${isErr ? "Lỗi #1 (Trọng lượng)" : "Cập nhật Seal & Kiểm hóa"}</label>
          <div>${r.error1}</div>
        </div>
        <div class="extracted-field ${isErr ? "field-error" : ""}">
          <label>${isErr ? "Lỗi #2 (Mã HS Code)" : "Trạng thái Thông quan"}</label>
          <div>${r.error2}</div>
        </div>
        <div class="extracted-field ${isErr ? "field-warn" : ""}">
          <label>${isErr ? "Lỗi #3 (Điều kiện Incoterms)" : "Dự kiến giao kho (ETA)"}</label>
          <div>${r.error3}</div>
        </div>
        <div class="doc-result-actions">
          <strong>Hành động tự động hóa đã kích hoạt:</strong>
          <ul>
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
        state.docRawOverride = null;
        state.docRawLabel = null;
        state.docRawDocId = null;
        state.uploadedDocs.forEach((d) => { d.used = false; });
        renderView();
      });
    });

    const rawInput = $("#docRawInput");
    if (rawInput) {
      rawInput.addEventListener("input", () => {
        state.docRawOverride = rawInput.value;
      });
    }

    $("#btnAnalyzeDocs").addEventListener("click", () => {
      const out = $("#aiDocOutput");
      out.innerHTML = `<div class="ai-scanning-box">Đang đối chiếu từng trường trọng lượng, HS Code, Incoterms &amp; tracking...</div>`;

      setTimeout(() => {
        state.scenarioAnalyzed = true;
        const sc = DATA.docCheckScenarios.find((s) => s.id === state.selectedScenarioId);
        DATA.liveActivityFeed.unshift({
          time: "Vừa xong",
          agent: "Đối soát chứng từ",
          text: `Hoàn tất xử lý "${sc.title}" → Cập nhật trạng thái Tracking & tạo thông báo tự động.`,
          type: sc.id === "sc-xnk-docs" ? "warning" : "success"
        });
        renderView();
        showToast("Đã hoàn tất rà soát chứng từ &amp; cập nhật Tracking (mô phỏng).", "success");
      }, 950);
    });

    // Local upload: click, keyboard, drag & drop
    const dropzone = $("#uploadDropzone");
    const fileInput = $("#docFileInput");
    if (dropzone && fileInput) {
      const openPicker = () => fileInput.click();
      dropzone.addEventListener("click", openPicker);
      dropzone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPicker();
        }
      });
      fileInput.addEventListener("click", (e) => e.stopPropagation());
      fileInput.addEventListener("change", () => {
        handleIncomingFiles(Array.from(fileInput.files || []), "upload");
        fileInput.value = "";
      });
      ["dragenter", "dragover"].forEach((ev) => {
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add("is-dragover");
        });
      });
      ["dragleave", "dragend"].forEach((ev) => {
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          dropzone.classList.remove("is-dragover");
        });
      });
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove("is-dragover");
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        if (!files.length) {
          showToast("Không tìm thấy tệp trong thao tác kéo thả.", "info");
          return;
        }
        handleIncomingFiles(files, "upload");
      });
    }

    const clearUploadsBtn = $("#btnClearUploads");
    if (clearUploadsBtn) clearUploadsBtn.addEventListener("click", clearUploadedDocs);
    $$(".doc-preview-btn").forEach((btn) => btn.addEventListener("click", () => previewUploadedDoc(btn.dataset.docId)));
    $$(".doc-use-btn").forEach((btn) => btn.addEventListener("click", () => useDocForCrossCheck(btn.dataset.docId)));
    $$(".doc-remove-btn").forEach((btn) => btn.addEventListener("click", () => removeUploadedDoc(btn.dataset.docId)));

    // Simulated mailbox
    $$(".btn-fetch-mail").forEach((btn) => btn.addEventListener("click", () => importMailAttachments(btn.dataset.mailId, true)));
    const fetchAllMailBtn = $("#btnFetchMail");
    if (fetchAllMailBtn) {
      fetchAllMailBtn.addEventListener("click", () => {
        fetchAllMailBtn.disabled = true;
        fetchAllMailBtn.textContent = "Đang quét...";
        setTimeout(() => {
          const added = importAllMailAttachments();
          renderView();
          showToast(
            added > 0
              ? `Đã quét hộp thư mẫu và thêm ${added} tệp (lưu trong RAM, mô phỏng).`
              : "Không có tệp mới trong hộp thư mẫu.",
            added > 0 ? "success" : "info"
          );
        }, 600);
      });
    }

    // Phase 1.9: chargeable weight calculator + cargo compliance check
    const calcCard = $("#cargoCalcCard");
    if (calcCard) {
      const onCalcField = (e) => {
        const el = e.target && e.target.closest ? e.target.closest("[data-calc-field]") : null;
        if (!el) return;
        const field = el.dataset.calcField;
        state.cargoCalc[field] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
        updateCalcUI();
      };
      calcCard.addEventListener("input", onCalcField);
      calcCard.addEventListener("change", onCalcField);
    }
    const sampleCalcBtn = $("#btnSampleCalc");
    if (sampleCalcBtn) {
      sampleCalcBtn.addEventListener("click", () => {
        const o = DATA.cargoCalcOptions;
        state.cargoCalc = Object.assign(
          { mode: o.defaultMode, volumeMode: "cbm", rateKg: o.defaultRateKg, rateCbm: o.defaultRateCbm },
          DATA.cargoCalcSample
        );
        syncCalcInputs();
        showToast("Đã điền số mẫu Packing List (mô phỏng); có thể sửa tay.", "info");
      });
    }
    const parseCalcBtn = $("#btnParsePackingList");
    if (parseCalcBtn) {
      parseCalcBtn.addEventListener("click", () => {
        const area = $("#docRawInput");
        const raw = area && area.value ? area.value : state.docRawOverride !== null ? state.docRawOverride : "";
        const parsed = parsePackingList(raw);
        const parts = [];
        if (parsed.cartons != null) parts.push(`${fmtCalcNumber(parsed.cartons, 0)} kiện`);
        if (parsed.grossKg != null) parts.push(`${fmtCalcNumber(parsed.grossKg, 2)} kg`);
        if (parsed.cbm != null) parts.push(`${fmtCalcNumber(parsed.cbm, 2)} CBM`);
        if (parsed.dims) parts.push(`D×R×C ${parsed.dims.join("×")} cm`);
        if (!parts.length) {
          showToast("Không tìm thấy số kiện / Gross Weight / thể tích / kích thước trong chứng từ hiện tại. Hãy nhập tay.", "info");
          return;
        }
        const c = state.cargoCalc;
        if (parsed.cartons != null) c.cartons = parsed.cartons;
        if (parsed.grossKg != null) c.grossKg = parsed.grossKg;
        if (parsed.cbm != null) {
          c.cbm = parsed.cbm;
          c.volumeMode = "cbm";
        } else if (parsed.dims) {
          c.dimL = parsed.dims[0];
          c.dimW = parsed.dims[1];
          c.dimH = parsed.dims[2];
          c.volumeMode = "dims";
        }
        syncCalcInputs();
        showToast(`Đã lấy số liệu từ Packing List: ${parts.join(", ")} (mô phỏng).`, "success");
      });
    }
    const complianceSelect = $("#complianceCargoSelect");
    const complianceResult = $("#complianceResult");
    if (complianceSelect) {
      complianceSelect.addEventListener("change", () => {
        state.complianceProfileId = complianceSelect.value;
        if (complianceResult) complianceResult.innerHTML = renderComplianceResult();
      });
    }
    if (complianceResult) {
      complianceResult.addEventListener("change", (e) => {
        const cb = e.target && e.target.closest ? e.target.closest(".compliance-check") : null;
        if (!cb || cb.disabled) return;
        const key = cb.dataset.docKey;
        if (!key) return;
        if (cb.checked) state.complianceChecked.add(key);
        else state.complianceChecked.delete(key);
        complianceResult.innerHTML = renderComplianceResult();
      });
    }
    const cutOffBody = $("#cutOffBody");
    if (cutOffBody) {
      cutOffBody.addEventListener("click", (e) => {
        const btn = e.target && e.target.closest ? e.target.closest("[data-cutoff-action]") : null;
        if (!btn) return;
        const id = btn.dataset.cutoffId;
        const action = btn.dataset.cutoffAction;
        if (!id) return;
        if (action === "cargo") state.cutOffCargoMarked.add(id);
        else if (action === "docs") state.cutOffDocsMarked.add(id);
        refreshCutOffUI();
        const entry = (DATA.cutOffDeadlines || []).find((x) => x.id === id);
        showToast(
          `Đã ghi nhận ${action === "cargo" ? "hàng hoá" : "chứng từ"} cho lô ${escapeHtml(entry ? entry.shipmentId : id)} (lưu RAM, mô phỏng).`,
          "success"
        );
      });
    }

    // Vessel / voyage tracking lookup
    const trackBtn = $("#btnTrackVessel");
    const trackInput = $("#vesselTrackInput");
    if (trackBtn && trackInput) {
      trackBtn.addEventListener("click", () => searchVesselTracking(trackInput.value));
      trackInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          searchVesselTracking(trackInput.value);
        }
      });
      $$(".vessel-sample-chip").forEach((chip) => {
        chip.addEventListener("click", () => searchVesselTracking(chip.dataset.trackQ));
      });
      $$(".vessel-row-track").forEach((btn) => {
        btn.addEventListener("click", () => {
          const q = btn.dataset.trackQ || "";
          const input = $("#vesselTrackInput");
          if (input) input.value = q;
          searchVesselTracking(q);
        });
      });
    }

    // Container / seal / voyage allocation (FCL + LCL)
    const allocSelect = $("#allocShipmentSelect");
    if (allocSelect) {
      allocSelect.addEventListener("change", (e) => {
        state.allocationShipmentId = e.target.value;
        renderView();
      });
    }
    const addContainerBtn = $("#btnAddContainer");
    if (addContainerBtn) {
      addContainerBtn.addEventListener("click", () => {
        const { shipment: s } = getCurrentAllocShipment();
        if (!s) return;
        const cargo = shipmentCargoType(s);
        if (cargo === "OTHER") return;
        const alloc = (state.containerAllocations || []).find((a) => a.shipmentId === s.id) || null;
        openContainerForm(s.id, alloc ? alloc.id : null, null);
      });
    }
    $$(".alloc-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const alloc = (state.containerAllocations || []).find((a) => a.id === btn.dataset.allocId);
        if (alloc) openContainerForm(alloc.shipmentId, alloc.id, btn.dataset.containerId);
      });
    });
    $$(".alloc-delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => deleteContainer(btn.dataset.allocId, btn.dataset.containerId));
    });
    $$(".alloc-track-btn").forEach((btn) => {
      btn.addEventListener("click", () => searchVesselTracking(btn.dataset.trackQ || ""));
    });
  }

  // ==========================================================================
  // VIEW 1B: CORE SHIPMENTS — booking, quote, customs, invoice, tasks/approvals
  // ==========================================================================
  const SHIP_BOOKING_STATUS = [
    ["draft", "Nháp"],
    ["requested", "Đã gửi hãng tàu"],
    ["confirmed", "Đã xác nhận"],
    ["cancelled", "Đã hủy"]
  ];
  const SHIP_QUOTE_STATUS = [
    ["draft", "Nháp"],
    ["sent", "Đã gửi khách"],
    ["accepted", "Khách chấp nhận"],
    ["rejected", "Khách từ chối"]
  ];
  const SHIP_CUSTOMS_STATUS = [
    ["draft", "Nháp"],
    ["submitted", "Đã nộp"],
    ["inspected", "Kiểm hóa"],
    ["cleared", "Đã thông quan"],
    ["rejected", "Bị trả"]
  ];
  const SHIP_APPROVAL_TYPES = [
    ["Duyệt báo giá", "quote"],
    ["Duyệt tờ khai hải quan", "customs"],
    ["Duyệt thanh toán", "invoice"],
    ["Khác", ""]
  ];
  const CORE_INVOICE_LABELS = [
    ["draft", "Chưa phát hành"],
    ["unpaid", "Chưa thanh toán"],
    ["partial", "Thanh toán một phần"],
    ["paid", "Đã thanh toán"]
  ];
  const SHIP_SERVICES = ["FCL export", "FCL import", "LCL consol", "Air freight", "Domestic"];
  const SHIP_MODES = ["FCL 20'DC", "FCL 40'HC", "FCL 2×40'HC", "FCL 3×40'HC", "FCL 4×40'HC", "LCL", "Air freight", "Road"];
  const SHIP_INCOTERMS = ["FOB", "CIF", "CFR", "EXW", "DAP", "DDP"];

  function updateShipmentCount() {
    const el = $("#navShipmentCount");
    if (el) el.textContent = String((state.coreShipments || []).length);
  }

  function coreDemoToday() {
    const raw = String(DATA.cutOffDemoNow || "");
    return raw.slice(0, 10) || "10/12/2026";
  }

  function findCoreShipment(id) {
    return (state.coreShipments || []).find((s) => s.id === id) || null;
  }

  function getSelectedCoreShipment() {
    return findCoreShipment(state.selectedShipId) || (state.coreShipments || [])[0] || null;
  }

  function shipStageIndex(ship) {
    const stages = DATA.shipmentStages || [];
    const idx = stages.findIndex((st) => st.id === ship.stage);
    return idx >= 0 ? idx : 0;
  }

  function shipStageLabel(stage) {
    const st = (DATA.shipmentStages || []).find((x) => x.id === stage);
    return st ? st.label : "Mới tạo";
  }

  function coreBadge(value, labels, toneMap) {
    const found = (labels || []).find(([v]) => v === value);
    const label = found ? found[1] : value || "—";
    return `<span class="badge ${(toneMap && toneMap[value]) || "badge-neutral"}">${escapeHtml(label)}</span>`;
  }

  function coreBkBadge(bk) {
    return coreBadge((bk && bk.status) || "draft", SHIP_BOOKING_STATUS, { confirmed: "badge-success", requested: "badge-info", cancelled: "badge-danger" });
  }

  function coreQtBadge(q) {
    return coreBadge((q && q.status) || "draft", SHIP_QUOTE_STATUS, { accepted: "badge-success", sent: "badge-info", rejected: "badge-danger" });
  }

  function coreCsBadge(c) {
    return coreBadge((c && c.status) || "draft", SHIP_CUSTOMS_STATUS, { cleared: "badge-success", submitted: "badge-info", inspected: "badge-warning", rejected: "badge-danger" });
  }

  function coreInvoiceState(inv) {
    const amount = Number(inv && inv.amount) || 0;
    const paid = Number(inv && inv.paidAmount) || 0;
    if (!(inv && inv.invoiceNo)) return { key: "draft", label: "Chưa phát hành" };
    if (amount > 0 && paid >= amount) return { key: "paid", label: "Đã thanh toán" };
    if (paid > 0) return { key: "partial", label: "Thanh toán một phần" };
    return { key: "unpaid", label: "Chưa thanh toán" };
  }

  function coreInvBadge(inv) {
    const st = coreInvoiceState(inv || {});
    return coreBadge(st.key, CORE_INVOICE_LABELS, { paid: "badge-success", partial: "badge-warning", unpaid: "badge-danger" });
  }

  function quoteTotal(quote) {
    return ((quote && quote.items) || []).reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0);
  }

  function shipMatchesFilter(ship) {
    if (state.shipStageFilter !== "all" && ship.stage !== state.shipStageFilter) return false;
    const q = String(state.shipSearch || "").trim().toLowerCase();
    if (!q) return true;
    const hay = [ship.id, ship.customer, ship.route, ship.mode, ship.service, ship.owner, ship.cargo, ship.hsCode, ship.booking && ship.booking.bookingNo, ship.booking && ship.booking.carrier]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  }

  function renderShipments() {
    const all = state.coreShipments || [];
    const openCount = all.filter((s) => s.stage !== "closed").length;
    const pendingCount = all.reduce((n, s) => n + (s.approvals || []).filter((a) => a.status === "pending").length, 0);
    const receivable = all.reduce((sum, s) => {
      const inv = s.invoice || {};
      const amount = Number(inv.amount) || 0;
      const paid = Number(inv.paidAmount) || 0;
      return inv.invoiceNo && amount > paid ? sum + (amount - paid) : sum;
    }, 0);
    const selected = getSelectedCoreShipment();
    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Lô hàng &amp; Nghiệp vụ lõi</h2>
          <p class="page-subtitle">Tạo/sửa/xoá lô hàng, booking, báo giá, tờ khai hải quan, hóa đơn &amp; thanh toán, công việc và luồng duyệt — bản mô phỏng, dữ liệu lưu RAM</p>
        </div>
        <span class="badge badge-info">Booking · Báo giá · Hải quan · Hóa đơn</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Tổng lô hàng</div>
          <div class="kpi-value tabular">${all.length}</div>
          <div class="kpi-meta">Hồ sơ nghiệp vụ lõi trong RAM</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Đang xử lý</div>
          <div class="kpi-value tabular">${openCount}</div>
          <div class="kpi-meta">Chưa ở chặng “Đã đóng lô”</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Yêu cầu chờ duyệt</div>
          <div class="kpi-value tabular">${pendingCount}</div>
          <div class="kpi-meta">Báo giá / tờ khai / thanh toán / khác</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Công nợ phải thu</div>
          <div class="kpi-value tabular">${fmtVnd(receivable)}</div>
          <div class="kpi-meta">Hóa đơn đã phát hành chưa thu đủ</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Danh sách lô hàng <span class="badge badge-neutral">${all.length}</span></div>
          <div class="alloc-controls">
            <label class="sr-only" for="shipSearchInput">Tìm lô hàng theo mã, khách hàng, tuyến</label>
            <input type="search" id="shipSearchInput" class="search-input" placeholder="Tìm mã lô, khách hàng, tuyến…" value="${escapeHtml(state.shipSearch)}" autocomplete="off" />
            <label class="sr-only" for="shipStageFilter">Lọc theo chặng</label>
            <select id="shipStageFilter" class="search-input alloc-select">
              <option value="all" ${state.shipStageFilter === "all" ? "selected" : ""}>Tất cả chặng</option>
              ${(DATA.shipmentStages || []).map((st) => `<option value="${st.id}" ${state.shipStageFilter === st.id ? "selected" : ""}>${escapeHtml(st.label)}</option>`).join("")}
            </select>
            <button class="btn btn-outline" id="btnExportShipments" type="button">Xuất CSV</button>
            <button class="btn btn-outline" id="btnExportShipmentsExcel" type="button">Xuất Excel</button>
            <button class="btn btn-outline" id="btnPrintShipReport" type="button">In báo cáo</button>
            <button class="btn btn-outline" id="btnTemplateShipments" type="button">Tải mẫu CSV</button>
            <button class="btn btn-outline" id="btnImportShipments" type="button">Nhập CSV</button>
            <input type="file" id="shipCsvInput" accept=".csv,text/csv" hidden />
            <button class="btn btn-primary" id="btnAddShipment" type="button">+ Thêm lô hàng</button>
          </div>
        </div>
        <div class="table-wrap">${renderShipmentTable()}</div>
      </div>

      ${selected ? renderShipmentDetail(selected) : `<div class="card"><div class="card-body"><div class="upload-empty">Chọn hoặc tạo lô hàng để xem hồ sơ nghiệp vụ.</div></div></div>`}
    `;
  }

  // Phase 1.18 — sortable / paginated / bulk-action table helpers
  const SHIP_SORT_DEFS = {
    id: { label: "Lô hàng / Khách", get: (s) => String(s.id || "") },
    route: { label: "Tuyến / Phương thức", get: (s) => String(s.route || "") },
    stage: { label: "Chặng hiện tại", get: (s) => shipStageIndex(s) },
    booking: { label: "Booking · Báo giá", get: (s) => String((s.booking && s.booking.bookingNo) || "") },
    amount: { label: "Hải quan · Hóa đơn", get: (s) => Number((s.invoice && s.invoice.amount) || 0) },
    tasks: { label: "Công việc", get: (s) => (s.tasks || []).filter((t) => !t.done).length + (s.approvals || []).filter((a) => a.status === "pending").length }
  };

  function compareSortValues(a, b) {
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a).localeCompare(String(b), "vi", { sensitivity: "base", numeric: true });
  }

  function getFilteredSortedShipments() {
    const filtered = (state.coreShipments || []).filter(shipMatchesFilter);
    if (!state.shipSortKey || state.shipSortKey === "default") return filtered;
    const def = SHIP_SORT_DEFS[state.shipSortKey] || SHIP_SORT_DEFS.id;
    const dir = state.shipSortDir === "desc" ? -1 : 1;
    return filtered.slice().sort((a, b) => {
      const cmp = compareSortValues(def.get(a), def.get(b));
      if (cmp !== 0) return dir * cmp;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  function renderShipmentTable() {
    const rows = getFilteredSortedShipments();
    const total = rows.length;
    const pageSize = [5, 10, 20, 50].includes(Number(state.shipPageSize)) ? Number(state.shipPageSize) : 10;
    state.shipPageSize = pageSize;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    state.shipPage = Math.min(Math.max(1, Number(state.shipPage) || 1), pages);
    if (!(state.shipSelected instanceof Set)) state.shipSelected = new Set();
    const activeIds = new Set((state.coreShipments || []).map((s) => s.id));
    Array.from(state.shipSelected).forEach((id) => { if (!activeIds.has(id)) state.shipSelected.delete(id); });
    const pageRows = rows.slice((state.shipPage - 1) * pageSize, state.shipPage * pageSize);
    const selCount = state.shipSelected.size;
    const allOnPage = pageRows.length > 0 && pageRows.every((s) => state.shipSelected.has(s.id));
    const sortTh = (key, label) => {
      const active = state.shipSortKey === key;
      const dirLabel = state.shipSortDir === "asc" ? "tăng dần" : "giảm dần";
      const ariaSort = active ? (state.shipSortDir === "asc" ? "ascending" : "descending") : "none";
      return `<th aria-sort="${ariaSort}" scope="col"><button type="button" class="sort-btn${active ? " is-active" : ""}" data-ship-sort="${key}" aria-label="Sắp xếp theo ${escapeHtml(label)}${active ? " (" + dirLabel + "); bấm để đảo chiều" : ""}">${escapeHtml(label)} <span class="sort-ind" aria-hidden="true">${active ? (state.shipSortDir === "asc" ? "▲" : "▼") : "↕"}</span></button></th>`;
    };
    const tools = `
      <div class="table-tools">
        <div class="table-tools-left">
          <label class="cell-sub" for="shipPageSize">Hiển thị</label>
          <select id="shipPageSize" class="search-input table-page-size" aria-label="Số lô hàng mỗi trang">
            ${[5, 10, 20, 50].map((n) => `<option value="${n}" ${n === pageSize ? "selected" : ""}>${n}/trang</option>`).join("")}
          </select>
          <span class="cell-sub" id="shipPageInfo" aria-live="polite">Trang ${state.shipPage}/${pages} • ${total} lô</span>
        </div>
        <div class="table-tools-right">
          ${selCount ? `<div class="bulk-bar" id="shipBulkBar" role="region" aria-label="Thao tác lô hàng hàng loạt"><span class="cell-sub">Đã chọn <strong class="tabular" id="shipBulkCount">${selCount}</strong> lô</span><button class="btn btn-sm btn-outline" id="btnBulkExportShips" type="button">Xuất Excel đã chọn</button>${can("shipment.delete") ? `<button class="btn btn-sm btn-soft-danger" id="btnBulkDeleteShips" type="button">Xoá đã chọn</button>` : `<button class="btn btn-sm btn-soft-danger" id="btnBulkDeleteShips" type="button" disabled title="Chỉ Quản trị được xoá lô hàng">Xoá đã chọn</button>`}<button class="btn btn-sm btn-outline" id="btnBulkClearShips" type="button">Bỏ chọn</button></div>` : ""}
          <nav class="table-pager" aria-label="Phân trang lô hàng">
            <button class="btn btn-sm btn-outline" id="shipPrevPage" type="button" aria-label="Trang trước" ${state.shipPage <= 1 ? "disabled" : ""}>‹ Trước</button>
            <span class="cell-sub" aria-hidden="true">${state.shipPage}/${pages}</span>
            <button class="btn btn-sm btn-outline" id="shipNextPage" type="button" aria-label="Trang sau" ${state.shipPage >= pages ? "disabled" : ""}>Sau ›</button>
          </nav>
        </div>
      </div>`;
    if (!total) {
      return `${tools}<div class="upload-empty">Không tìm thấy lô hàng phù hợp. Xoá từ khoá tìm kiếm hoặc đổi bộ lọc chặng.</div>`;
    }
    return `
      ${tools}
      <table class="ship-core-table">
        <thead>
          <tr>
            <th class="row-select-cell" scope="col"><input type="checkbox" id="shipSelectAll" aria-label="Chọn tất cả lô hàng trên trang này" ${allOnPage ? "checked" : ""} /></th>
            ${sortTh("id", "Lô hàng / Khách")}
            ${sortTh("route", "Tuyến / Phương thức")}
            ${sortTh("stage", "Chặng hiện tại")}
            ${sortTh("booking", "Booking · Báo giá")}
            ${sortTh("amount", "Hải quan · Hóa đơn")}
            ${sortTh("tasks", "Công việc")}
            <th scope="col">Thao tác</th>
          </tr>
        </thead>
        <tbody>${pageRows.map(renderShipmentRow).join("")}</tbody>
      </table>
    `;
  }

  function renderShipmentRow(s) {
    const stages = DATA.shipmentStages || [];
    const idx = shipStageIndex(s);
    const tasks = s.tasks || [];
    const doneTasks = tasks.filter((t) => t.done).length;
    const pending = (s.approvals || []).filter((a) => a.status === "pending").length;
    const quote = s.quote || {};
    const inv = s.invoice || {};
    const selected = s.id === state.selectedShipId;
    return `
      <tr class="${selected ? "ship-row-selected" : ""}">
        <td class="row-select-cell">
          <input type="checkbox" class="ship-select" data-ship-id="${escapeHtml(s.id)}" aria-label="Chọn lô ${escapeHtml(s.id)}" ${state.shipSelected && state.shipSelected.has(s.id) ? "checked" : ""} />
        </td>
        <td>
          <div class="cell-main mono">${escapeHtml(s.id)}</div>
          <div class="cell-sub">${escapeHtml(s.customer)}</div>
          <div class="cell-sub">${escapeHtml(s.owner || "")}</div>
        </td>
        <td>
          <div class="cell-main">${escapeHtml(s.route)}</div>
          <div class="cell-sub">${escapeHtml(s.mode)} • ${escapeHtml(s.service || "")}</div>
          <div class="cell-sub">ETD ${escapeHtml(fmtD(s.etd || "—"))} → ETA ${escapeHtml(fmtD(s.eta || "—"))}</div>
        </td>
        <td>
          <span class="badge badge-info">${escapeHtml(shipStageLabel(s.stage))}</span>
          <div class="cell-sub">${idx + 1}/${stages.length} chặng</div>
          ${s.stage === "closed" ? `<span class="badge badge-success">Hoàn tất</span>` : ""}
        </td>
        <td>
          <div class="cell-sub">Booking: ${coreBkBadge(s.booking)}</div>
          <div class="cell-sub">Báo giá: ${coreQtBadge(quote)} ${quoteTotal(quote) ? "• " + fmtVnd(quoteTotal(quote)) : ""}</div>
        </td>
        <td>
          <div class="cell-sub">Hải quan: ${coreCsBadge(s.customs)}</div>
          <div class="cell-sub">Hóa đơn: ${coreInvBadge(inv)}${Number(inv.amount) ? " • " + fmtVnd(Number(inv.paidAmount) || 0) + "/" + fmtVnd(Number(inv.amount)) : ""}</div>
        </td>
        <td>
          <div class="fw-600">${doneTasks}/${tasks.length} việc</div>
          ${pending ? `<span class="badge badge-warning">${pending} chờ duyệt</span>` : `<div class="cell-sub">Không chờ duyệt</div>`}
        </td>
        <td>
          <div class="row-actions">
            <button class="btn btn-sm btn-outline ship-open-btn" type="button" data-ship-id="${escapeHtml(s.id)}">Mở hồ sơ</button>
            <button class="btn btn-sm btn-outline ship-edit-btn" type="button" data-ship-id="${escapeHtml(s.id)}">Sửa</button>
            ${
              can("shipment.delete")
                ? `<button class="btn btn-sm btn-soft-danger ship-delete-btn" type="button" data-ship-id="${escapeHtml(s.id)}">Xoá</button>`
                : `<button class="btn btn-sm btn-soft-danger ship-delete-btn" type="button" data-ship-id="${escapeHtml(s.id)}" disabled title="Chỉ Quản trị được xoá lô hàng">Xoá</button>`
            }
          </div>
        </td>
      </tr>
    `;
  }

  function renderShipmentDetail(s) {
    const stages = DATA.shipmentStages || [];
    const idx = shipStageIndex(s);
    const tabs = [
      ["overview", "Tổng quan"],
      ["docs", "Tài liệu"],
      ["booking", "Booking"],
      ["quote", "Báo giá"],
      ["customs", "Tờ khai hải quan"],
      ["invoice", "Hóa đơn & thanh toán"],
      ["tasks", "Công việc & duyệt"],
      ["history", "Lịch sử"]
    ];
    return `
      <div class="card ship-detail" id="shipDetailCard">
        <div class="card-header">
          <div>
            <div class="card-title"><span class="mono">${escapeHtml(s.id)}</span> — ${escapeHtml(s.customer)}</div>
            <div class="cell-sub card-title-sub">${escapeHtml(s.route)} • ${escapeHtml(s.mode)} • ${escapeHtml(s.service || "")} • ${escapeHtml(s.owner || "")}</div>
          </div>
          <div class="row-actions">
            <button class="btn btn-sm btn-outline" id="btnShipMoveBack" type="button" ${idx <= 0 ? "disabled" : ""}>← Lùi chặng</button>
            <button class="btn btn-sm btn-primary" id="btnShipMoveNext" type="button" ${idx >= stages.length - 1 ? "disabled" : ""}>Chuyển chặng tiếp →</button>
            <button class="btn btn-sm btn-outline" id="btnShipEditDetail" type="button">Sửa lô</button>
          </div>
        </div>
        <div class="card-body">
          <div class="ship-stepper" aria-label="Tiến trình chặng của lô hàng">
            ${stages.map((st, i) => `<div class="ship-step ${i < idx ? "is-done" : ""} ${i === idx ? "is-current" : ""}"><span class="ship-step-dot"></span><span class="ship-step-label">${escapeHtml(st.label)}</span></div>`).join("")}
          </div>
          <div class="tab-pills ship-tabs" role="tablist" aria-label="Hồ sơ nghiệp vụ lô hàng">
            ${tabs.map(([id, label]) => `<button class="tab-pill ship-tab ${state.shipTab === id ? "active" : ""}" type="button" data-ship-tab="${id}" role="tab" aria-selected="${state.shipTab === id ? "true" : "false"}">${label}</button>`).join("")}
          </div>
          <div id="shipTabBody">${renderShipTab(s)}</div>
        </div>
      </div>
    `;
  }

  function renderShipTab(s) {
    switch (state.shipTab) {
      case "docs":
        return renderShipDocumentsTab(s);
      case "booking":
        return renderShipBookingTab(s);
      case "quote":
        return renderShipQuoteTab(s);
      case "customs":
        return renderShipCustomsTab(s);
      case "invoice":
        return renderShipInvoiceTab(s);
      case "tasks":
        return renderShipTasksTab(s);
      case "history":
        return renderShipHistoryTab(s);
      default:
        return renderShipOverviewTab(s);
    }
  }

  // --------------------------------------------------------------------------
  // Phase 1.16 — Shipment documents tab, checklist, links & integrity helpers
  // --------------------------------------------------------------------------
  function shipDocHaystack(s) {
    const parts = [s.cargo, s.hsCode, s.note, s.mode, s.service, s.route];
    (s.documents || []).forEach((d) => parts.push(d.name));
    return parts.filter(Boolean).join(" ");
  }

  function resolveShipCargoProfile(s) {
    const profiles = DATA.cargoProfiles || [];
    const manualId = s.docProfileId && s.docProfileId !== "auto" ? s.docProfileId : null;
    if (manualId) {
      const manual = profiles.find((p) => p.id === manualId);
      if (manual) return manual;
    }
    const lower = String(shipDocHaystack(s)).toLowerCase();
    const match = profiles.find((p) => p.id !== "general" && (p.keywords || []).some((k) => lower.includes(String(k).toLowerCase())));
    return match || profiles.find((p) => p.id === "general") || profiles[0] || { id: "general", label: "Chung", required: [], note: "" };
  }

  function computeShipDocChecklist(s) {
    const profile = resolveShipCargoProfile(s);
    const autoDetected = detectComplianceDocs(shipDocHaystack(s));
    const stored = s.docChecklist && Array.isArray(s.docChecklist.manual) ? s.docChecklist.manual : [];
    const manual = new Set(stored);
    const items = (profile.required || [])
      .map((key) => findDocType(key))
      .filter(Boolean)
      .map((dt) => {
        const auto = autoDetected.has(dt.key);
        return Object.assign({}, dt, { auto, manual: manual.has(dt.key), present: auto || manual.has(dt.key) });
      });
    const missing = items.filter((i) => !i.present);
    return { profile, items, missing, autoDetected, manual };
  }

  function detectShipDocKey(doc) {
    const keys = detectComplianceDocs((doc && (doc.name + " " + (doc.textSnippet || ""))) || "");
    return keys.size ? Array.from(keys)[0] : "";
  }

  function renderShipDocRow(s, doc, chk) {
    const key = detectShipDocKey(doc);
    const dt = key ? findDocType(key) : null;
    const inChecklist = dt && (chk.items || []).some((i) => i.key === key);
    const badge = dt
      ? inChecklist
        ? `<span class="badge badge-success">Khớp checklist: ${escapeHtml(dt.label)}</span>`
        : `<span class="badge badge-info">${escapeHtml(dt.label)}</span>`
      : `<span class="badge badge-neutral">Chưa phân loại</span>`;
    return `
      <div class="uploaded-item" data-ship-doc-id="${escapeHtml(doc.id)}">
        <span class="doc-kind doc-kind-${doc.kind}" aria-hidden="true">${(doc.ext || "file").toUpperCase()}</span>
        <div class="uploaded-info">
          <div class="uploaded-name">${escapeHtml(doc.name)}</div>
          <div class="cell-sub-11">${escapeHtml(doc.sizeLabel || "—")} &bull; ${escapeHtml(doc.addedAt || "")} &bull; ${escapeHtml(doc.addedBy || "")}${(doc.version || 1) > 1 ? ` &bull; v${doc.version}${doc.replacedFrom ? " (thay cho " + escapeHtml(doc.replacedFrom) + ")" : ""}` : ""}</div>
        </div>
        ${badge}
        <div class="uploaded-actions">
          <button class="btn btn-sm btn-outline ship-doc-preview-btn" type="button" data-doc-id="${escapeHtml(doc.id)}">Xem trước</button>
          <button class="btn btn-sm btn-outline ship-doc-replace-btn" type="button" data-doc-id="${escapeHtml(doc.id)}">Thay thế</button>
          <button class="btn btn-sm btn-soft-danger ship-doc-remove-btn" type="button" data-doc-id="${escapeHtml(doc.id)}" aria-label="Xoá tài liệu ${escapeHtml(doc.name)}">Xoá</button>
        </div>
      </div>`;
  }

  function renderShipDocumentsTab(s) {
    const docs = s.documents || [];
    const chk = computeShipDocChecklist(s);
    const profiles = DATA.cargoProfiles || [];
    const selectedProfile = s.docProfileId || "auto";
    const missingText = chk.missing.length ? ` Ưu tiên bổ sung: ${chk.missing.map((m) => escapeHtml(m.label)).join("; ")}.` : "";
    return `
      <div class="ship-section-title">Tài liệu của lô <span class="badge badge-neutral" id="shipDocCount">${docs.length}</span></div>
      <div class="upload-dropzone" id="shipDocDropzone" role="button" tabindex="0" aria-label="Chọn hoặc kéo thả tài liệu cho lô ${escapeHtml(s.id)}">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        <div class="upload-drop-title"><strong>Kéo thả tệp vào đây</strong> hoặc <span class="upload-link">chọn tệp từ máy</span></div>
        <div class="cell-sub">Gắn tài liệu vào lô ${escapeHtml(s.id)} &bull; PDF, ảnh, XML, Excel, Word, CSV &bull; tối đa 10 MB/tệp</div>
        <input type="file" id="shipDocFileInput" class="sr-only" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.xml,.csv,.txt,.xls,.xlsx,.doc,.docx" aria-label="Chọn tài liệu cho lô" />
      </div>
      <input type="file" id="shipDocReplaceInput" class="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.xml,.csv,.txt,.xls,.xlsx,.doc,.docx" aria-label="Chọn tệp thay thế" tabindex="-1" />
      <div class="upload-note">Tệp được đọc trên trình duyệt và lưu trong RAM theo hồ sơ lô (không upload lên máy chủ, chưa có OCR thật). Xoá tài liệu có xác nhận và có thể hoàn tác; tệp không được lưu vào bản sao JSON/localStorage.</div>
      <div class="uploaded-list" id="shipDocList">
        ${docs.length ? docs.map((doc) => renderShipDocRow(s, doc, chk)).join("") : `<div class="upload-empty">Chưa có tài liệu cho lô này. Kéo thả hoặc chọn tệp để bắt đầu.</div>`}
      </div>
      <div class="ship-section-title">Checklist tài liệu theo loại lô <span class="badge ${chk.missing.length ? "badge-warning" : "badge-success"}" id="shipDocCheckBadge">${chk.missing.length ? `Thiếu ${chk.missing.length}/${chk.items.length}` : `Đủ ${chk.items.length}/${chk.items.length}`}</span></div>
      <div class="form-row">
        <label for="shipDocProfileSelect">Nhóm hàng để soát giấy tờ</label>
        <select id="shipDocProfileSelect" class="form-input">
          <option value="auto" ${selectedProfile === "auto" ? "selected" : ""}>Tự nhận diện từ hàng hoá / tài liệu${selectedProfile === "auto" ? " — " + escapeHtml(chk.profile.label) : ""}</option>
          ${profiles.map((p) => `<option value="${escapeHtml(p.id)}" ${selectedProfile === p.id ? "selected" : ""}>${escapeHtml(p.label)}</option>`).join("")}
        </select>
      </div>
      <div id="shipDocCheckResult">
        <div class="compliance-result">
          <div class="compliance-banner ${chk.missing.length ? "is-warning" : "is-ok"}">
            <div class="fw-600">${chk.missing.length ? `Còn thiếu ${chk.missing.length}/${chk.items.length} giấy tờ cho nhóm “${escapeHtml(chk.profile.label)}”` : `Đã đủ ${chk.items.length} giấy tờ theo nhóm “${escapeHtml(chk.profile.label)}”`}</div>
            <div class="fs-12">${escapeHtml(chk.profile.note || "")}</div>
          </div>
          <div class="calc-basis-note"><strong>Loại lô:</strong> ${escapeHtml(s.mode || "—")} • ${escapeHtml(s.service || "—")} • danh mục bắt buộc gồm ${chk.items.length} giấy tờ (mô phỏng).</div>
          <div class="compliance-docs" id="shipDocChecklist">
            ${chk.items.length ? chk.items.map((i) => `<label class="compliance-item ${i.present ? "is-present" : "is-missing"}"><input type="checkbox" class="ship-doc-check" data-doc-key="${escapeHtml(i.key)}" ${i.present ? "checked" : ""} ${i.auto ? "disabled" : ""} /><span class="compliance-item-label">${escapeHtml(i.label)}</span><span class="badge ${i.auto ? "badge-success" : i.manual ? "badge-info" : "badge-danger"}">${i.auto ? "Có trong tài liệu" : i.manual ? "Đã đánh dấu" : "Còn thiếu"}</span></label>`).join("") : `<div class="upload-empty">Nhóm hàng chưa có danh mục giấy tờ bắt buộc.</div>`}
          </div>
          <div class="upload-note">Nguồn đối chiếu: ${docs.length} tài liệu đã tải lên + mô tả hàng hoá của lô.${missingText}${s.lastDocCheckAt ? ` Đối chiếu lần cuối: ${escapeHtml(s.lastDocCheckAt)}.` : ""}</div>
        </div>
      </div>
      <div class="row-actions ship-inline-add">
        <button class="btn btn-primary" id="btnShipDocCheck" type="button">Đối chiếu tài liệu</button>
        <button class="btn btn-outline" id="btnShipDocResetManual" type="button">Bỏ đánh dấu thủ công</button>
      </div>
      <div class="ship-section-title">Liên kết hồ sơ: booking ↔ phân bổ ↔ cut-off ↔ compliance ↔ tracking</div>
      <div id="shipLinksPanel">${renderShipLinksPanel(s, chk)}</div>
    `;
  }

  function shipTrackingQuery(s) {
    const bk = s.booking || {};
    if (bk.vessel) return `${bk.vessel} ${bk.voyage || ""}`.trim();
    const allocs = (state.containerAllocations || []).filter((a) => a.shipmentId === s.id);
    for (const a of allocs) {
      for (const ct of a.containers || []) {
        if (ct.vessel && ct.voyage) return `${ct.vessel} ${ct.voyage}`;
      }
      if (a.blNumbers && a.blNumbers.length) return a.blNumbers[0];
    }
    if (bk.bookingNo) return bk.bookingNo;
    return s.id;
  }

  function renderShipLinksPanel(s, chk) {
    const alloc = (state.containerAllocations || []).find((a) => a.shipmentId === s.id) || null;
    const allocContainers = alloc ? alloc.containers || [] : [];
    const bkContainers = (s.booking && s.booking.containers) || [];
    const expected = {};
    bkContainers.forEach((c) => {
      const t = c.type || "?";
      expected[t] = (expected[t] || 0) + (Number(c.qty) || 0);
    });
    const actual = {};
    allocContainers.forEach((c) => {
      const t = c.isoType || c.type || "?";
      actual[t] = (actual[t] || 0) + 1;
    });
    const types = Array.from(new Set(Object.keys(expected).concat(Object.keys(actual))));
    const mismatches = types.filter((t) => (expected[t] || 0) !== (actual[t] || 0));
    let allocBadge;
    if (!bkContainers.length && !allocContainers.length) allocBadge = `<span class="badge badge-neutral">Chưa có dữ liệu</span>`;
    else if (!allocContainers.length) allocBadge = `<span class="badge badge-warning">Chưa phân bổ container</span>`;
    else if (mismatches.length) allocBadge = `<span class="badge badge-warning">Lệch ${mismatches.length} loại container</span>`;
    else allocBadge = `<span class="badge badge-success">Khớp booking ↔ phân bổ</span>`;
    const allocSummary = types.length
      ? types.map((t) => `${t}: booking ${expected[t] || 0} / phân bổ ${actual[t] || 0}`).join(" • ")
      : "Booking chưa khai báo container dự kiến; chưa có phân bổ.";
    const cutEntry = (DATA.cutOffDeadlines || []).find((e) => e.shipmentId === s.id) || null;
    let cutBadge = `<span class="badge badge-neutral">Không có mốc mẫu</span>`;
    let cutSummary = "Màn Cảnh báo cut-off chưa có mốc cho lô này; vẫn theo dõi SI/CFS trong tab Booking.";
    if (cutEntry) {
      const parsedNow = parseVnDateTime(DATA.cutOffDemoNow);
      const clock = parsedNow == null ? Date.now() : parsedNow;
      const row = computeCutOffRow(cutEntry, clock);
      cutBadge = row.alerts.length
        ? `<span class="badge ${row.rowStatus === "danger" ? "badge-danger" : "badge-warning"}">${row.rowStatus === "danger" ? "Có cảnh báo quá hạn" : `${row.alerts.length} cảnh báo`}</span>`
        : `<span class="badge badge-success">Đã cập nhật trước cut-off</span>`;
      cutSummary = `CFS ${escapeHtml(cutEntry.cfsCutoff || "—")} (${escapeHtml(row.cfsLabel)}) • SI ${escapeHtml(cutEntry.siCutoff || "—")} (${escapeHtml(row.siLabel)})`;
    } else if (s.booking && (s.booking.siCutoff || s.booking.cfsCutoff)) {
      cutSummary = `Theo booking: CFS ${escapeHtml(s.booking.cfsCutoff || "—")} • SI ${escapeHtml(s.booking.siCutoff || "—")}`;
    }
    const compBadge = chk.missing.length
      ? `<span class="badge badge-warning">Thiếu ${chk.missing.length}/${chk.items.length} giấy tờ</span>`
      : `<span class="badge badge-success">Đủ ${chk.items.length} giấy tờ</span>`;
    const tq = shipTrackingQuery(s);
    const sample = findSampleVessel(tq);
    const trackBadge = sample ? `<span class="badge badge-success">Có dữ liệu mẫu</span>` : `<span class="badge badge-neutral">Chưa có dữ liệu mẫu</span>`;
    const trackSummary = sample
      ? `${escapeHtml(sample.vessel.name)} • chuyến ${escapeHtml(sample.voyage || "—")} (${escapeHtml(sample.vessel.carrier || "")})`
      : `Truy vấn: ${escapeHtml(tq)}`;
    return `
      <div class="vessel-meta-grid ship-meta-grid">
        <div><span class="vessel-meta-label">Booking container</span><span>${bkContainers.length ? bkContainers.map((c) => `${Number(c.qty) || 0}× ${escapeHtml(c.type || "?")}`).join(", ") : "—"}</span></div>
        <div><span class="vessel-meta-label">Phân bổ container</span><span>${allocContainers.length ? `${allocContainers.length} container${alloc && alloc.bookingNo ? " • " + escapeHtml(alloc.bookingNo) : ""}` : "Chưa phân bổ"}</span></div>
        <div><span class="vessel-meta-label">Cut-off SI / CFS</span><span>${cutEntry ? `${escapeHtml(cutEntry.siCutoff || "—")} / ${escapeHtml(cutEntry.cfsCutoff || "—")}` : escapeHtml((s.booking && (s.booking.siCutoff || s.booking.cfsCutoff)) || "—")}</span></div>
        <div><span class="vessel-meta-label">Tàu / chuyến</span><span>${escapeHtml(tq || "—")}</span></div>
      </div>
      <div class="ship-summary-list">
        <div class="ship-summary-row"><span>Booking ↔ Phân bổ</span><span>${allocBadge} <span class="cell-sub">${escapeHtml(allocSummary)}</span></span></div>
        <div class="ship-summary-row"><span>Cut-off</span><span>${cutBadge} <span class="cell-sub">${cutSummary}</span></span></div>
        <div class="ship-summary-row"><span>Compliance</span><span>${compBadge} <span class="cell-sub">${chk.missing.length ? "Thiếu: " + chk.missing.map((m) => escapeHtml(m.label)).join("; ") : "Đủ giấy tờ theo nhóm " + escapeHtml(chk.profile.label)}</span></span></div>
        <div class="ship-summary-row"><span>Tracking</span><span>${trackBadge} <span class="cell-sub">${trackSummary}</span></span></div>
      </div>
      <div class="row-actions ship-inline-add">
        <button class="btn btn-sm btn-outline" type="button" data-ship-link-action="booking">Mở tab Booking</button>
        <button class="btn btn-sm btn-outline" type="button" data-ship-link-action="allocation">Mở phân bổ container</button>
        <button class="btn btn-sm btn-outline" type="button" data-ship-link-action="cutoff">Mở cảnh báo cut-off</button>
        <button class="btn btn-sm btn-outline" type="button" data-ship-link-action="compliance">Mở soát giấy tờ</button>
        <button class="btn btn-sm btn-primary" type="button" data-ship-link-action="track">Tra cứu hành trình</button>
      </div>
      <div class="upload-note">Liên kết chỉ đọc giữa dữ liệu lô, booking, phân bổ container, cut-off mẫu, checklist compliance và tracking mẫu — không tự đồng bộ ngược sang màn Chứng từ.</div>`;
  }

  function handleShipDocsIncoming(shipmentId, files) {
    const ship = findCoreShipment(shipmentId);
    if (!ship) return;
    ship.documents = ship.documents || [];
    let added = 0;
    let badType = 0;
    let tooBig = 0;
    const addedNames = [];
    Array.from(files || []).forEach((file) => {
      const ext = fileExt(file.name);
      if (!ALLOWED_UPLOAD_EXT.includes(ext)) { badType++; return; }
      if (file.size > MAX_UPLOAD_BYTES) { tooBig++; return; }
      const kind = fileKind(ext);
      const needsUrl = kind === "img" || ext === "pdf";
      const doc = {
        id: "sdoc-" + state.nextShipDocId++,
        name: file.name,
        ext,
        kind,
        sizeLabel: formatFileSize(file.size),
        bytes: file.size,
        addedAt: nowTimeLabel(),
        addedBy: currentAuthUser().name,
        version: 1,
        textSnippet: ""
      };
      let url = null;
      if (needsUrl && typeof URL !== "undefined" && URL.createObjectURL) url = URL.createObjectURL(file);
      shipDocRuntime.set(doc.id, { file, url });
      ship.documents.unshift(doc);
      addedNames.push(file.name);
      added++;
    });
    if (added) {
      ship.updatedAt = coreDemoToday();
      logCoreAction(ship.id, "Tải tài liệu lô", `${added} tệp: ${addedNames.join(", ")}`);
      syncShipFilesToIdb(ship);
      renderView();
    }
    const notes = [];
    if (added) notes.push(`Đã thêm ${added} tài liệu vào lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM, mô phỏng)`);
    if (badType) notes.push(`${badType} tệp bị bỏ qua: định dạng không hỗ trợ`);
    if (tooBig) notes.push(`${tooBig} tệp bị bỏ qua: vượt quá 10 MB`);
    if (notes.length) showToast(notes.join("; "), added ? "success" : "info");
  }

  function replaceShipDocFile(shipmentId, docId, file) {
    const ship = findCoreShipment(shipmentId);
    const doc = ship && (ship.documents || []).find((d) => d.id === docId);
    if (!doc || !file) return;
    const ext = fileExt(file.name);
    if (!ALLOWED_UPLOAD_EXT.includes(ext)) {
      showToast("Tệp thay thế bị bỏ qua: định dạng không hỗ trợ.", "info");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast("Tệp thay thế bị bỏ qua: vượt quá 10 MB.", "info");
      return;
    }
    const oldName = doc.name;
    const prev = shipDocRuntime.get(doc.id);
    if (prev && prev.url && typeof URL !== "undefined" && URL.revokeObjectURL) URL.revokeObjectURL(prev.url);
    const kind = fileKind(ext);
    const needsUrl = kind === "img" || ext === "pdf";
    let url = null;
    if (needsUrl && typeof URL !== "undefined" && URL.createObjectURL) url = URL.createObjectURL(file);
    shipDocRuntime.set(doc.id, { file, url });
    Object.assign(doc, {
      name: file.name,
      ext,
      kind,
      sizeLabel: formatFileSize(file.size),
      bytes: file.size,
      addedAt: nowTimeLabel(),
      addedBy: currentAuthUser().name,
      version: (doc.version || 1) + 1,
      replacedFrom: oldName
    });
    ship.updatedAt = coreDemoToday();
    logCoreAction(ship.id, "Thay thế tài liệu", `${oldName} → ${file.name}`);
    syncShipFilesToIdb(ship);
    renderView();
    showToast(`Đã thay thế <strong>${escapeHtml(oldName)}</strong> bằng <strong>${escapeHtml(file.name)}</strong> trong lô <strong>${escapeHtml(ship.id)}</strong>.`, "success");
  }

  function removeShipDoc(shipmentId, docId) {
    const ship = findCoreShipment(shipmentId);
    if (!ship) return;
    const docs = ship.documents || [];
    const idx = docs.findIndex((d) => d.id === docId);
    if (idx < 0) return;
    const doc = docs[idx];
    confirmAction({
      title: "Xoá tài liệu",
      message: `Xoá tài liệu <strong>${escapeHtml(doc.name)}</strong> khỏi lô <strong>${escapeHtml(ship.id)}</strong>? Có thể hoàn tác ngay sau khi xoá.`,
      confirmLabel: "Xoá tài liệu",
      danger: true,
      onConfirm: () => {
        docs.splice(idx, 1);
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Xoá tài liệu", doc.name);
        const binId = pushRecycleBin({ type: "shipDoc", shipmentId: ship.id, index: idx, data: doc, label: `tài liệu ${doc.name}` });
        syncShipFilesToIdb(ship);
        renderView();
        showUndoToast(`Đã xoá tài liệu <strong>${escapeHtml(doc.name)}</strong> khỏi lô <strong>${escapeHtml(ship.id)}</strong>.`, binId, "info");
      }
    });
  }

  function previewShipDoc(shipmentId, docId) {
    const ship = findCoreShipment(shipmentId);
    const doc = ship && (ship.documents || []).find((d) => d.id === docId);
    if (!doc) return;
    const rt = shipDocRuntime.get(doc.id) || {};
    const sub = `${ship.id} • ${doc.sizeLabel || "—"} • ${doc.addedAt || ""}`;
    let body;
    if (doc.kind === "img" && rt.url) {
      body = `<div class="doc-preview-box"><img src="${rt.url}" alt="Xem trước ${escapeHtml(doc.name)}" class="doc-preview-img" /></div>`;
    } else if (doc.ext === "pdf" && rt.url) {
      body = `<div class="doc-preview-box"><iframe src="${rt.url}" class="doc-preview-frame" title="Xem trước ${escapeHtml(doc.name)}"></iframe></div>`;
    } else if (TEXT_PREVIEW_EXT.includes(doc.ext) && rt.file && rt.file.text) {
      body = `<div class="letter-paper" id="docTextPreview">Đang đọc tệp...</div>`;
    } else {
      body = `<div class="doc-preview-meta">
        <p><strong>Tên tệp:</strong> ${escapeHtml(doc.name)}</p>
        <p><strong>Lô hàng:</strong> ${escapeHtml(ship.id)}</p>
        <p><strong>Người tải / thời điểm:</strong> ${escapeHtml(doc.addedBy || "—")} • ${escapeHtml(doc.addedAt || "—")}</p>
        <p><strong>Dung lượng:</strong> ${escapeHtml(doc.sizeLabel || "—")}${(doc.version || 1) > 1 ? ` • Phiên bản ${doc.version}` : ""}</p>
        ${doc.replacedFrom ? `<p><strong>Thay thế cho:</strong> ${escapeHtml(doc.replacedFrom)}</p>` : ""}
        <p class="upload-note">Tệp được lưu trong RAM cho phiên làm việc hiện tại và không được lưu vào bản sao JSON/localStorage — chưa có OCR thật.</p>
      </div>`;
    }
    openModal(`Xem trước: ${doc.name}`, sub, body, `<button class="btn btn-outline" type="button" onclick="window.__closeDocPreview()">Đóng</button>`);
    if (TEXT_PREVIEW_EXT.includes(doc.ext) && rt.file && rt.file.text) {
      rt.file.text()
        .then((t) => {
          const el = document.getElementById("docTextPreview");
          if (el) el.textContent = t.slice(0, 4000) || "(Tệp rỗng)";
        })
        .catch(() => {
          const el = document.getElementById("docTextPreview");
          if (el) el.textContent = "Không đọc được nội dung tệp.";
        });
    }
  }

  function openDocsCardForShip(ship, cardId, opts = {}) {
    clearFormBaseline();
    state.currentView = "docs";
    if (ship && ship.opsId && (DATA.operations || []).some((o) => o.id === ship.opsId)) {
      state.currentOpsId = ship.opsId;
      state.allocationShipmentId = null;
      const opsSel = $("#opsSelect");
      if (opsSel) opsSel.value = ship.opsId;
      updateTopbarBadge();
    }
    if (opts.allocation && ship) state.allocationShipmentId = ship.id;
    $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === "docs"));
    setSidebarOpen(false);
    renderView();
    setTimeout(() => {
      const el = document.getElementById(cardId);
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function renderShipOverviewTab(s) {
    const undone = (s.tasks || []).filter((t) => !t.done).length;
    const pending = (s.approvals || []).filter((a) => a.status === "pending").length;
    return `
      <div class="vessel-meta-grid ship-meta-grid">
        <div><span class="vessel-meta-label">Khách hàng</span><span>${escapeHtml(s.customer)}</span></div>
        <div><span class="vessel-meta-label">Tuyến</span><span>${escapeHtml(s.route)}</span></div>
        <div><span class="vessel-meta-label">Phương thức / Dịch vụ</span><span>${escapeHtml(s.mode)} • ${escapeHtml(s.service || "—")}</span></div>
        <div><span class="vessel-meta-label">Incoterm</span><span>${escapeHtml(s.incoterm || "—")}</span></div>
        <div><span class="vessel-meta-label">ETD / ETA</span><span>${escapeHtml(fmtD(s.etd || "—"))} → ${escapeHtml(fmtD(s.eta || "—"))}</span></div>
        <div><span class="vessel-meta-label">Người phụ trách</span><span>${escapeHtml(s.owner || "—")}</span></div>
        <div><span class="vessel-meta-label">Hàng hoá / HS Code</span><span>${escapeHtml(s.cargo || "—")}${s.hsCode ? " • " + escapeHtml(s.hsCode) : ""}</span></div>
        <div><span class="vessel-meta-label">Số kiện / Gross / CBM</span><span>${Number(s.cartons) || 0} kiện • ${fmtCalcNumber(Number(s.grossKg) || 0, 2)} kg • ${fmtCalcNumber(Number(s.cbm) || 0, 2)} CBM</span></div>
        <div><span class="vessel-meta-label">Cập nhật</span><span>${escapeHtml(s.updatedAt || "—")}</span></div>
      </div>
      <div class="grid-equal">
        <div class="ship-summary-list">
          <div class="ship-summary-row"><span>Booking</span><span>${coreBkBadge(s.booking)}</span></div>
          <div class="ship-summary-row"><span>Báo giá</span><span>${coreQtBadge(s.quote)} <span class="cell-sub">${escapeHtml((s.quote && s.quote.quoteNo) || "—")} • ${fmtVnd(quoteTotal(s.quote))}</span></span></div>
          <div class="ship-summary-row"><span>Tờ khai hải quan</span><span>${coreCsBadge(s.customs)} <span class="cell-sub">${escapeHtml((s.customs && s.customs.declarationNo) || "—")}</span></span></div>
          <div class="ship-summary-row"><span>Hóa đơn</span><span>${coreInvBadge(s.invoice)} <span class="cell-sub">${escapeHtml((s.invoice && s.invoice.invoiceNo) || "—")} • ${fmtVnd(Number((s.invoice && s.invoice.amount) || 0))}</span></span></div>
          <div class="ship-summary-row"><span>Công việc / Duyệt</span><span class="cell-sub">${undone} việc chưa xong • ${pending} yêu cầu chờ duyệt</span></div>
        </div>
        <div>
          <div class="insight-box"><strong>Ghi chú lô hàng:</strong> ${escapeHtml(s.note || "Chưa có ghi chú.")}</div>
          <div class="upload-note">Quy trình gợi ý: Booking (xác nhận hãng tàu) → Chuẩn bị chứng từ (có số tờ khai) → Hải quan (đã thông quan) → Vận chuyển → Giao hàng → Xuất hóa đơn → Đóng lô (thu đủ tiền). Dùng nút “Chuyển chặng tiếp” — hệ thống kiểm tra điều kiện tương ứng trước khi chuyển.</div>
        </div>
      </div>
    `;
  }

  function renderShipBookingTab(s) {
    const bk = s.booking || {};
    return `
      <div class="grid-equal">
        <div>
          <div class="form-row-2">
            <div>
              <label for="bkStatus">Trạng thái booking</label>
              <select id="bkStatus" class="form-input">
                ${SHIP_BOOKING_STATUS.map(([v, l]) => `<option value="${v}" ${(bk.status || "draft") === v ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </div>
            <div>
              <label for="bkCarrier">Hãng tàu / đối tác</label>
              <input id="bkCarrier" type="text" class="form-input" value="${escapeHtml(bk.carrier || "")}" />
            </div>
          </div>
          <div class="form-row-2">
            <div>
              <label for="bkNo">Số booking</label>
              <input id="bkNo" type="text" class="form-input" placeholder="Để trống sẽ tự sinh" value="${escapeHtml(bk.bookingNo || "")}" />
            </div>
            <div>
              <label for="bkVessel">Tàu</label>
              <input id="bkVessel" type="text" class="form-input" value="${escapeHtml(bk.vessel || "")}" />
            </div>
          </div>
          <div class="form-row-3">
            <div>
              <label for="bkVoyage">Chuyến</label>
              <input id="bkVoyage" type="text" class="form-input" value="${escapeHtml(bk.voyage || "")}" />
            </div>
            <div>
              <label for="bkEtd">ETD</label>
              <input id="bkEtd" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(bk.etd || "")}" />
            </div>
            <div>
              <label for="bkEta">ETA</label>
              <input id="bkEta" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(bk.eta || "")}" />
            </div>
          </div>
          <div class="form-row-2">
            <div>
              <label for="bkSiCutoff">SI cut-off</label>
              <input id="bkSiCutoff" type="text" class="form-input" placeholder="dd/mm/yyyy hh:mm" value="${escapeHtml(bk.siCutoff || "")}" />
            </div>
            <div>
              <label for="bkCfsCutoff">CFS cut-off</label>
              <input id="bkCfsCutoff" type="text" class="form-input" placeholder="dd/mm/yyyy hh:mm" value="${escapeHtml(bk.cfsCutoff || "")}" />
            </div>
          </div>
          <div class="form-row">
            <label>Container dự kiến</label>
            <div class="bk-container-list">
              ${(bk.containers || [])
                .map(
                  (c, i) => `
                <div class="bk-container-row">
                  <input type="text" class="form-input" data-bk-field="type" value="${escapeHtml(c.type || "")}" placeholder="Loại container (VD: 40'HC)" aria-label="Loại container dòng ${i + 1}" />
                  <input type="number" min="0" step="1" class="form-input" data-bk-field="qty" value="${Number(c.qty) || 1}" aria-label="Số lượng container dòng ${i + 1}" />
                  <button class="btn btn-sm btn-soft-danger bk-container-del" type="button" data-bk-index="${i}">Xoá</button>
                </div>`
                )
                .join("") || `<div class="upload-empty">Chưa có container dự kiến.</div>`}
            </div>
            <div class="row-actions">
              <button class="btn btn-sm btn-outline" id="btnAddBkContainer" type="button">+ Thêm container</button>
            </div>
          </div>
          <div class="form-row">
            <label for="bkNote">Ghi chú booking</label>
            <textarea id="bkNote" class="form-input" rows="2">${escapeHtml(bk.note || "")}</textarea>
          </div>
          <div class="doc-input-actions">
            <span class="cell-sub">Lưu trong RAM; trạng thái “Đã xác nhận” cần thiết để chuyển sang chặng Chuẩn bị chứng từ. Để trống số booking sẽ tự sinh khi lưu.</span>
            <button class="btn btn-primary" id="btnSaveBooking" type="button">Lưu booking</button>
          </div>
        </div>
        <div>
          <div class="insight-box"><strong>Nghiệp vụ:</strong> Booking ghi nhận hãng tàu, số booking, tàu/chuyến, cut-off SI/CFS và container dự kiến. Khi hãng tàu xác nhận, đổi trạng thái sang “Đã xác nhận”.</div>
          <div class="upload-note">Cut-off SI/CFS tại đây thuộc hồ sơ lô hàng; card “Cảnh báo cut-off CFS / SI” ở màn Chứng từ vẫn dùng bộ dữ liệu mẫu riêng.</div>
        </div>
      </div>
    `;
  }

  function renderShipQuoteTab(s) {
    const q = s.quote || {};
    const items = q.items || [];
    const total = quoteTotal(q);
    const rc = findRateCardForShip(s);
    return `
      ${
        rc
          ? `<div class="upload-note">Có rate card mẫu cho phương thức <strong>${escapeHtml(s.mode)}</strong> (${escapeHtml(rc.effective)}): bấm “Điền từ rate card” để thay toàn bộ dòng phí hiện tại bằng đơn giá mẫu.</div>`
          : `<div class="upload-note">Chưa có rate card cho phương thức <strong>${escapeHtml(s.mode || "—")}</strong> — bạn vẫn có thể thêm dòng phí nhập tay.</div>`
      }
      <div class="form-row-2">
        <div>
          <label for="qtNo">Số báo giá</label>
          <input id="qtNo" type="text" class="form-input" placeholder="Để trống sẽ tự sinh" value="${escapeHtml(q.quoteNo || "")}" />
        </div>
        <div>
          <label for="qtStatus">Trạng thái báo giá</label>
          <select id="qtStatus" class="form-input">
            ${SHIP_QUOTE_STATUS.map(([v, l]) => `<option value="${v}" ${(q.status || "draft") === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div>
          <label for="qtValidUntil">Hiệu lực đến</label>
          <input id="qtValidUntil" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(q.validUntil || "")}" />
        </div>
        <div>
          <label for="qtNote">Ghi chú báo giá</label>
          <input id="qtNote" type="text" class="form-input" value="${escapeHtml(q.note || "")}" />
        </div>
      </div>
      <div class="table-wrap quote-items-wrap">
        <table class="quote-items-table">
          <thead>
            <tr>
              <th>Mô tả phí</th>
              <th>Số lượng</th>
              <th>Đơn vị</th>
              <th>Đơn giá (VNĐ)</th>
              <th>Thành tiền</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${
              items.length
                ? items
                    .map(
                      (it, i) => `
                <tr class="quote-item-row">
                  <td><input type="text" class="form-input" data-qi-field="desc" value="${escapeHtml(it.desc || "")}" aria-label="Mô tả phí dòng ${i + 1}" /></td>
                  <td><input type="number" min="0" step="0.01" class="form-input" data-qi-field="qty" value="${Number(it.qty) || 0}" aria-label="Số lượng dòng ${i + 1}" /></td>
                  <td><input type="text" class="form-input" data-qi-field="unit" value="${escapeHtml(it.unit || "")}" aria-label="Đơn vị dòng ${i + 1}" /></td>
                  <td><input type="number" min="0" step="1000" class="form-input" data-qi-field="unitPrice" value="${Number(it.unitPrice) || 0}" aria-label="Đơn giá dòng ${i + 1}" /></td>
                  <td class="tabular fw-600">${fmtVnd((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}</td>
                  <td><button class="btn btn-sm btn-soft-danger quote-del-btn" type="button" data-quote-index="${i}">Xoá</button></td>
                </tr>`
                    )
                    .join("")
                : `<tr><td colspan="6"><div class="upload-empty">Chưa có dòng phí. Bấm “+ Thêm dòng phí” để tạo báo giá.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div class="quote-total-row">
        <span>Tổng báo giá: <strong class="tabular">${fmtVnd(total)}</strong></span>
        <span class="cell-sub">Khi bấm “Lưu báo giá”, thành tiền được tính lại từ các dòng hiện tại.</span>
      </div>
      <div class="doc-input-actions">
        <div class="row-actions">
          <button class="btn btn-outline" id="btnAddQuoteItem" type="button">+ Thêm dòng phí</button>
          <button class="btn btn-outline" id="btnQuoteFromRateCard" type="button"${rc ? "" : ' disabled title="Chưa có rate card cho phương thức này"'}>Điền từ rate card</button>
          <button class="btn btn-outline" id="btnPrintQuote" type="button">In / Lưu PDF</button>
          <button class="btn btn-primary" id="btnSaveQuote" type="button">Lưu báo giá</button>
        </div>
      </div>
      <div class="upload-note">Báo giá mô phỏng, chưa gửi khách và chưa nối biểu giá thật. Duyệt báo giá có thể thực hiện ở tab “Công việc &amp; duyệt”. Để trống số báo giá sẽ tự sinh khi lưu.</div>
    `;
  }

  function renderShipCustomsTab(s) {
    const c = s.customs || {};
    return `
      <div class="form-row-2">
        <div>
          <label for="csDeclNo">Số tờ khai hải quan</label>
          <input id="csDeclNo" type="text" class="form-input" placeholder="Để trống sẽ tự sinh (hoặc nhập số thật)" value="${escapeHtml(c.declarationNo || "")}" />
        </div>
        <div>
          <label for="csType">Loại tờ khai</label>
          <select id="csType" class="form-input">
            ${["Xuất khẩu", "Nhập khẩu", "Tạm nhập tái xuất", "Chuyển cửa khẩu"].map((t) => `<option value="${t}" ${(c.type || "Xuất khẩu") === t ? "selected" : ""}>${t}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div>
          <label for="csOffice">Chi cục Hải quan</label>
          <input id="csOffice" type="text" class="form-input" value="${escapeHtml(c.office || "")}" />
        </div>
        <div>
          <label for="csStatus">Trạng thái hải quan</label>
          <select id="csStatus" class="form-input">
            ${SHIP_CUSTOMS_STATUS.map(([v, l]) => `<option value="${v}" ${(c.status || "draft") === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div>
          <label for="csSubmittedAt">Ngày nộp tờ khai</label>
          <input id="csSubmittedAt" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(c.submittedAt || "")}" />
        </div>
        <div>
          <label for="csClearedAt">Ngày thông quan</label>
          <input id="csClearedAt" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(c.clearedAt || "")}" />
        </div>
      </div>
      <div class="form-row">
        <label for="csNote">Ghi chú hải quan</label>
        <textarea id="csNote" class="form-input" rows="2">${escapeHtml(c.note || "")}</textarea>
      </div>
      <div class="doc-input-actions">
        <span class="cell-sub">Trạng thái “Đã thông quan” cần thiết để chuyển sang chặng Đang vận chuyển; nhập số tờ khai trước khi vào chặng Hải quan.</span>
        <button class="btn btn-primary" id="btnSaveCustoms" type="button">Lưu tờ khai hải quan</button>
      </div>
      <div class="upload-note">Mô phỏng: chưa kết nối VNACCS/VCIS thật; dữ liệu tờ khai chỉ lưu RAM. Để trống số tờ khai sẽ tự sinh khi lưu.</div>
    `;
  }

  function renderShipInvoiceTab(s) {
    const inv = s.invoice || {};
    const amount = Number(inv.amount) || 0;
    const paid = Number(inv.paidAmount) || 0;
    const remaining = Math.max(0, amount - paid);
    const payments = inv.payments || [];
    const canEditInv = can("invoice.edit");
    const canPay = can("payment.add");
    const dis = canEditInv ? "" : "disabled";
    const disPay = canPay ? "" : "disabled";
    const lockTitle = ' title="Chỉ Quản trị được sửa hóa đơn & thanh toán"';
    return `
      ${
        !canEditInv
          ? `<div class="compliance-banner is-warning role-lock-note"><div class="fw-600">Chỉ Quản trị được sửa hóa đơn &amp; ghi nhận thanh toán</div><div class="fs-12">Bạn đang ở vai trò <strong>${escapeHtml(currentAuthRole().label)}</strong>: hóa đơn, công nợ và lịch sử thanh toán chỉ được xem.</div></div>`
          : ""
      }
      <div class="form-row-3">
        <div>
          <label for="ivNo">Số hóa đơn</label>
          <input id="ivNo" type="text" class="form-input" placeholder="Để trống sẽ tự sinh" value="${escapeHtml(inv.invoiceNo || "")}" ${dis}${lockTitle} />
        </div>
        <div>
          <label for="ivIssuedAt">Ngày phát hành</label>
          <input id="ivIssuedAt" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(inv.issuedAt || "")}" ${dis}${lockTitle} />
        </div>
        <div>
          <label for="ivDueDate">Hạn thanh toán</label>
          <input id="ivDueDate" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(inv.dueDate || "")}" ${dis}${lockTitle} />
        </div>
      </div>
      <div class="form-row-2">
        <div>
          <label for="ivAmount">Giá trị hóa đơn (VNĐ)</label>
          <input id="ivAmount" type="number" min="0" step="1000" class="form-input" value="${amount}" ${dis}${lockTitle} />
        </div>
        <div>
          <label for="ivNote">Ghi chú</label>
          <input id="ivNote" type="text" class="form-input" value="${escapeHtml(inv.note || "")}" ${dis}${lockTitle} />
        </div>
      </div>
      <div class="doc-input-actions">
        <span class="cell-sub">Trạng thái: ${coreInvBadge(inv)} • Đã thu ${fmtVnd(paid)} / ${fmtVnd(amount)} • Còn lại ${fmtVnd(remaining)}</span>
        <button class="btn btn-outline" id="btnPrintInvoice" type="button"${!inv.invoiceNo ? ' disabled title="Chưa có số hóa đơn để in"' : ""}>In / Lưu PDF</button>
        <button class="btn btn-primary" id="btnSaveInvoice" type="button" ${dis}${lockTitle}>Lưu hóa đơn</button>
      </div>
      <div class="ship-section-title">Ghi nhận thanh toán</div>
      <div class="table-wrap">
        <table class="quote-items-table pay-table">
          <thead>
            <tr><th>Ngày</th><th>Số tiền</th><th>Phương thức</th><th>Mã tham chiếu</th><th>Thao tác</th></tr>
          </thead>
          <tbody>
            ${
              payments.length
                ? payments
                    .map(
                      (p, i) => `<tr><td>${escapeHtml(fmtD(p.date || ""))}</td><td class="tabular">${fmtVnd(p.amount)}</td><td>${escapeHtml(p.method || "")}</td><td class="mono">${escapeHtml(p.ref || "")}</td><td>${canPay ? `<button class="btn btn-sm btn-soft-danger pay-del-btn" type="button" data-pay-index="${i}">Xoá</button>` : `<button class="btn btn-sm btn-soft-danger pay-del-btn" type="button" data-pay-index="${i}" disabled title="Chỉ Quản trị được xoá thanh toán">Xoá</button>`}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="5"><div class="upload-empty">Chưa có giao dịch thanh toán.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div class="form-row-3 ship-inline-add">
        <div>
          <label for="payDate">Ngày thanh toán</label>
          <input id="payDate" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${coreDemoToday()}" ${disPay}${lockTitle} />
        </div>
        <div>
          <label for="payAmount">Số tiền (VNĐ)</label>
          <input id="payAmount" type="number" min="0" step="1000" class="form-input" value="${remaining > 0 ? remaining : ""}" ${disPay}${lockTitle} />
        </div>
        <div>
          <label for="payMethod">Phương thức</label>
          <select id="payMethod" class="form-input" ${disPay}${lockTitle}>
            <option>Chuyển khoản</option>
            <option>Tiền mặt</option>
            <option>Bù trừ</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <label for="payRef">Mã tham chiếu / chứng từ</label>
        <input id="payRef" type="text" class="form-input" placeholder="VD: FT2612100001" ${disPay}${lockTitle} />
      </div>
      <div class="doc-input-actions">
        <button class="btn btn-outline" id="btnPayFull" type="button" ${remaining <= 0 || amount <= 0 || !canPay ? "disabled" : ""}${!canPay ? lockTitle : ""}>Thu đủ ${fmtVnd(remaining)}</button>
        <button class="btn btn-primary" id="btnAddPayment" type="button" ${disPay}${lockTitle}>+ Ghi nhận thanh toán</button>
      </div>
      <div class="upload-note">Hóa đơn/thanh toán chỉ lưu RAM; chưa nối kế toán. Hóa đơn cần có số &amp; giá trị &gt; 0 để chuyển chặng “Đã xuất hóa đơn”; thu đủ để chuyển “Đã đóng lô”. Để trống số hóa đơn (khi giá trị &gt; 0) sẽ tự sinh khi lưu. Chỉ vai trò Quản trị được sửa hóa đơn &amp; ghi nhận thanh toán.</div>
    `;
  }

  function renderShipTasksTab(s) {
    const tasks = s.tasks || [];
    const approvals = s.approvals || [];
    const done = tasks.filter((t) => t.done).length;
    const canDecide = can("approval.decide");
    const assignees = Array.from(new Set([...(DATA.contacts || []).filter((c) => c.group === "internal").map((c) => c.name), "Nguyễn Thu Hà", "Trần Minh Quân", "Lê Thị Mai", "Phạm Văn Dũng", "Vũ Thị Lan", "Hoàng Anh"]));
    return `
      <div class="ship-section-title">Công việc của lô <span class="badge badge-neutral">${done}/${tasks.length} xong</span></div>
      <div class="ship-task-list">
        ${
          tasks.length
            ? tasks
                .map(
                  (t) => `
              <div class="ship-task ${t.done ? "is-done" : ""}">
                <input type="checkbox" class="ship-task-toggle" data-task-id="${escapeHtml(t.id)}" ${t.done ? "checked" : ""} aria-label="Đánh dấu hoàn thành: ${escapeHtml(t.title)}" />
                <div class="ship-task-body">
                  <div class="ship-task-title">${escapeHtml(t.title)}</div>
                  <div class="cell-sub">${escapeHtml(t.assignee || "Chưa phân công")} • hạn ${escapeHtml(fmtD(t.due || "—"))}</div>
                </div>
                <button class="btn btn-sm btn-soft-danger ship-task-del" type="button" data-task-id="${escapeHtml(t.id)}">Xoá</button>
              </div>`
                )
                .join("")
            : `<div class="upload-empty">Chưa có công việc cho lô này.</div>`
        }
      </div>
      <div class="form-row-3 ship-inline-add">
        <div>
          <label for="newTaskTitle">Công việc mới</label>
          <input id="newTaskTitle" type="text" class="form-input" placeholder="VD: Bổ sung C/O trước cut-off" />
        </div>
        <div>
          <label for="newTaskAssignee">Người phụ trách</label>
          <input id="newTaskAssignee" type="text" class="form-input" list="shipAssigneeList" placeholder="Chọn hoặc nhập tên" />
          <datalist id="shipAssigneeList">${assignees.map((a) => `<option value="${escapeHtml(a)}"></option>`).join("")}</datalist>
        </div>
        <div>
          <label for="newTaskDue">Hạn (dd/mm/yyyy)</label>
          <input id="newTaskDue" type="text" class="form-input" placeholder="12/12/2026" />
        </div>
      </div>
      <div class="row-actions ship-inline-add">
        <button class="btn btn-sm btn-primary" id="btnAddTask" type="button">+ Thêm công việc</button>
      </div>

      <div class="ship-section-title">Yêu cầu duyệt</div>
      ${!canDecide ? `<div class="upload-note">Vai trò hiện tại: <strong>${escapeHtml(currentAuthRole().label)}</strong> — chỉ được gửi yêu cầu duyệt, không được duyệt/từ chối.</div>` : ""}
      <div class="ship-approval-list">
        ${
          approvals.length
            ? approvals
                .map((a) => {
                  const stInfo = approvalStatusInfo(a);
                  const req = approvalReqLevels(a);
                  const done = approvalDoneLevels(a);
                  const canWithdraw = a.status === "pending" && (currentAuthRole().id === "admin" || a.requestedBy === currentAuthUser().name);
                  const comments = Array.isArray(a.comments) ? a.comments : [];
                  return `
              <div class="ship-approval" data-approval-id="${escapeHtml(a.id)}">
                <div class="ship-task-body">
                  <div class="ship-task-title">${escapeHtml(a.title)}</div>
                  <div class="cell-sub">${escapeHtml(a.type || "")} • yêu cầu bởi ${escapeHtml(a.requestedBy || "—")}${req > 1 ? ` • duyệt ${Math.min(done, req)}/${req} cấp` : ""}${a.note ? " • " + escapeHtml(a.note) : ""}</div>
                  ${a.status !== "pending" ? `<div class="cell-sub">Xử lý: ${escapeHtml(a.decidedBy || "—")} • ${escapeHtml(fmtD(a.decidedAt || "—"))}</div>` : ""}
                  ${req > 1 && Array.isArray(a.levelLogs) && a.levelLogs.length ? `<div class="cell-sub">${a.levelLogs.map((l) => `Cấp ${l.level}: ${escapeHtml(l.decision === "approved" ? "Đã duyệt" : "Từ chối")} — ${escapeHtml(l.user || "—")} (${escapeHtml(fmtD(l.time || "—"))})`).join(" • ")}</div>` : ""}
                </div>
                <span class="badge ${stInfo.tone}">${escapeHtml(stInfo.label)}</span>
                ${
                  a.status === "pending"
                    ? `<div class="row-actions">
                        ${canDecide
                          ? `<button class="btn btn-sm btn-primary ship-approval-btn" type="button" data-approval-id="${escapeHtml(a.id)}" data-decision="approved">${req > 1 ? `Duyệt cấp ${Math.min(done + 1, req)}/${req}` : "Duyệt"}</button>
                             <button class="btn btn-sm btn-soft-danger ship-approval-btn" type="button" data-approval-id="${escapeHtml(a.id)}" data-decision="rejected">Từ chối</button>`
                          : `<span class="badge badge-neutral" title="Chỉ Quản trị được duyệt/từ chối">Chỉ Quản trị được duyệt</span>`}
                        ${canWithdraw ? `<button class="btn btn-sm btn-outline ship-approval-btn" type="button" data-approval-id="${escapeHtml(a.id)}" data-decision="withdrawn">Rút yêu cầu</button>` : ""}
                      </div>`
                    : ""
                }
                <div class="approval-comments">
                  ${comments.length
                    ? comments.map((c) => `<div class="approval-comment"><div class="approval-comment-meta"><strong>${escapeHtml(c.user || "—")}</strong> <span class="badge ${c.role === "admin" ? "badge-warning" : "badge-info"}">${escapeHtml(((DATA.authRoles || {})[c.role] || {}).label || c.role || "")}</span> <span class="mono">${escapeHtml(fmtD(c.time || ""))}</span></div><div>${escapeHtml(c.text || "")}</div></div>`).join("")
                    : `<div class="cell-sub">Chưa có bình luận.</div>`}
                  <div class="approval-comment-form">
                    <label class="sr-only" for="approval-comment-${escapeHtml(a.id)}">Bình luận cho yêu cầu ${escapeHtml(a.title)}</label>
                    <input type="text" class="form-input approval-comment-input" id="approval-comment-${escapeHtml(a.id)}" data-approval-id="${escapeHtml(a.id)}" placeholder="Viết bình luận cho yêu cầu này…" />
                    <button class="btn btn-sm btn-outline approval-comment-btn" type="button" data-approval-id="${escapeHtml(a.id)}">Gửi</button>
                  </div>
                </div>
              </div>`;
                })
                .join("")
            : `<div class="upload-empty">Chưa có yêu cầu duyệt.</div>`
        }
      </div>
      <div class="form-row-2 ship-inline-add">
        <div>
          <label for="newApprovalType">Loại yêu cầu</label>
          <select id="newApprovalType" class="form-input">
            ${SHIP_APPROVAL_TYPES.map(([label]) => `<option value="${label}">${label}</option>`).join("")}
          </select>
        </div>
        <div>
          <label for="newApprovalTitle">Nội dung yêu cầu</label>
          <input id="newApprovalTitle" type="text" class="form-input" placeholder="VD: Duyệt báo giá QT-…" />
        </div>
      </div>
      <div class="row-actions ship-inline-add">
        <button class="btn btn-sm btn-primary" id="btnAddApproval" type="button">+ Gửi yêu cầu duyệt</button>
      </div>
      <div class="upload-note">Duyệt báo giá tự cập nhật trạng thái báo giá; duyệt tờ khai chuyển sang “Đã nộp”; từ chối trả về “Khách từ chối” / “Nháp”. Yêu cầu <strong>Duyệt thanh toán</strong> cần duyệt <strong>2 cấp</strong> (Quản trị duyệt cấp 1 rồi cấp 2 mới hoàn tất). Người gửi hoặc Quản trị có thể rút yêu cầu đang chờ; mọi người dùng đã đăng nhập có thể bình luận. Mô phỏng, lưu RAM.</div>
    `;
  }

  function renderShipHistoryTab(s) {
    const entries = (state.coreAuditLog || []).filter((e) => e.shipmentId === s.id);
    return `
      <div class="ship-history-head">
        <span class="cell-sub">${entries.length} thao tác được ghi nhận cho lô này (mô phỏng, lưu RAM) — mới nhất ở trên.</span>
        <button class="btn btn-sm btn-outline" id="btnExportShipHistory" type="button">Xuất CSV lịch sử</button>
      </div>
      <div class="ship-history-list">
        ${
          entries.length
            ? entries
                .map((e) => {
                  const roleLabel = ((DATA.authRoles || {})[e.role] || {}).label || e.role || "";
                  return `
              <div class="ship-history-item">
                <div class="ship-history-meta">
                  <span class="mono">${escapeHtml(fmtD(e.time || ""))}</span>
                  <span class="badge ${e.role === "admin" ? "badge-warning" : "badge-info"}">${escapeHtml(roleLabel)}</span>
                  <strong>${escapeHtml(e.user || "—")}</strong>
                </div>
                <div class="ship-history-action">${escapeHtml(e.action || "")}</div>
                ${e.detail ? `<div class="cell-sub">${escapeHtml(e.detail)}</div>` : ""}
              </div>`;
                })
                .join("")
            : `<div class="upload-empty">Chưa có thao tác nào được ghi nhận cho lô này.</div>`
        }
      </div>
      <div class="upload-note">Lịch sử chỉ lưu RAM, ghi nhận thao tác thực hiện trên trình duyệt này; không phải audit log bất biến phía server.</div>
    `;
  }

  function openShipmentForm(shipId) {
    const ship = shipId ? findCoreShipment(shipId) : null;
    const editing = !!ship;
    if (!requirePermission(editing ? "shipment.edit" : "shipment.create", editing ? "sửa lô hàng" : "tạo lô hàng")) return;
    const ops = DATA.operations || [];
    const currentOps = ship ? ship.opsId : (getOps() ? getOps().id : ops[0].id);
    const currentMode = ship ? ship.mode : "FCL 20'DC";
    const currentService = ship ? ship.service || "FCL export" : "FCL export";
    const currentIncoterm = ship ? ship.incoterm || "FOB" : "FOB";
    const owners = Array.from(new Set([...(DATA.contacts || []).filter((c) => c.group === "internal").map((c) => c.name), "Nguyễn Thu Hà", "Trần Minh Quân", "Lê Thị Mai", "Phạm Văn Dũng", "Vũ Thị Lan", "Hoàng Anh"]));
    const modeOpts = SHIP_MODES.includes(currentMode) ? SHIP_MODES : [currentMode, ...SHIP_MODES];
    const serviceOpts = SHIP_SERVICES.includes(currentService) ? SHIP_SERVICES : [currentService, ...SHIP_SERVICES];
    const incotermOpts = SHIP_INCOTERMS.includes(currentIncoterm) ? SHIP_INCOTERMS : [currentIncoterm, ...SHIP_INCOTERMS];
    const body = `
      <form id="shipmentForm" class="contact-form" novalidate>
        <div class="form-row-2">
          <div>
            <label for="sfOps">Mảng vận hành <span class="req">*</span></label>
            <select id="sfOps" class="form-input">
              ${ops.map((o) => `<option value="${o.id}" ${o.id === currentOps ? "selected" : ""}>${escapeHtml(o.shortName || o.name)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="sfService">Dịch vụ</label>
            <select id="sfService" class="form-input">
              ${serviceOpts.map((v) => `<option value="${v}" ${v === currentService ? "selected" : ""}>${escapeHtml(v)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <label for="sfCustomer">Khách hàng <span class="req">*</span></label>
          <input id="sfCustomer" type="text" class="form-input" value="${escapeHtml(ship ? ship.customer : "")}" maxlength="120" placeholder="Tên công ty / khách hàng" />
        </div>
        <div class="form-row">
          <label for="sfRoute">Tuyến <span class="req">*</span></label>
          <input id="sfRoute" type="text" class="form-input" value="${escapeHtml(ship ? ship.route : "")}" maxlength="120" placeholder="VD: Hải Phòng → Los Angeles" />
        </div>
        <div class="form-row-3">
          <div>
            <label for="sfMode">Phương thức</label>
            <select id="sfMode" class="form-input">
              ${modeOpts.map((v) => `<option value="${v}" ${v === currentMode ? "selected" : ""}>${escapeHtml(v)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="sfIncoterm">Incoterm</label>
            <select id="sfIncoterm" class="form-input">
              ${incotermOpts.map((v) => `<option value="${v}" ${v === currentIncoterm ? "selected" : ""}>${escapeHtml(v)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="sfOwner">Người phụ trách</label>
            <input id="sfOwner" type="text" class="form-input" list="shipOwnerList" value="${escapeHtml(ship ? ship.owner : "")}" placeholder="Chọn hoặc nhập tên" />
            <datalist id="shipOwnerList">${owners.map((a) => `<option value="${escapeHtml(a)}"></option>`).join("")}</datalist>
          </div>
        </div>
        <div class="form-row-3">
          <div>
            <label for="sfEtd">ETD <span class="req">*</span></label>
            <input id="sfEtd" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(ship ? ship.etd : "")}" />
          </div>
          <div>
            <label for="sfEta">ETA <span class="req">*</span></label>
            <input id="sfEta" type="text" class="form-input" placeholder="dd/mm/yyyy" value="${escapeHtml(ship ? ship.eta : "")}" />
          </div>
          <div>
            <label for="sfHs">HS Code</label>
            <input id="sfHs" type="text" class="form-input" value="${escapeHtml(ship ? ship.hsCode : "")}" placeholder="VD: 6201.92.00" />
          </div>
        </div>
        <div class="form-row">
          <label for="sfCargo">Mô tả hàng hoá</label>
          <input id="sfCargo" type="text" class="form-input" value="${escapeHtml(ship ? ship.cargo : "")}" placeholder="VD: Áo jacket cotton" />
        </div>
        <div class="form-row-3">
          <div>
            <label for="sfCartons">Số kiện</label>
            <input id="sfCartons" type="number" min="0" step="1" class="form-input" value="${ship ? Number(ship.cartons) || 0 : 0}" />
          </div>
          <div>
            <label for="sfGross">Gross weight (kg)</label>
            <input id="sfGross" type="number" min="0" step="0.01" class="form-input" value="${ship ? Number(ship.grossKg) || 0 : 0}" />
          </div>
          <div>
            <label for="sfCbm">Thể tích (CBM)</label>
            <input id="sfCbm" type="number" min="0" step="0.01" class="form-input" value="${ship ? Number(ship.cbm) || 0 : 0}" />
          </div>
        </div>
        <div class="form-row">
          <label for="sfNote">Ghi chú</label>
          <textarea id="sfNote" class="form-input" rows="2" maxlength="400">${escapeHtml(ship ? ship.note || "" : "")}</textarea>
        </div>
        <div class="form-error" id="sfError" role="alert" hidden></div>
        <div class="upload-note">${editing ? "Mã lô " + escapeHtml(ship.id) + " được giữ nguyên khi sửa." : "Mã lô sẽ tự sinh theo mảng vận hành (SHP- / IMP- / DOM-)."} Lưu RAM, bản mô phỏng.</div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Lưu</button>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" type="button" id="btnCancelShipForm">Huỷ</button>
      <button class="btn btn-primary" type="button" id="btnSaveShipForm">${editing ? "Lưu thay đổi" : "Tạo lô hàng"}</button>
    `;
    openModal(editing ? `Sửa lô hàng: ${ship.id}` : "Thêm lô hàng mới", editing ? `Cập nhật thông tin cơ bản lô ${ship.id}` : "Hồ sơ nghiệp vụ lõi • dữ liệu mẫu, lưu RAM", body, footer);
    setFormBaseline($("#shipmentForm"));
    const cancelBtn = $("#btnCancelShipForm");
    if (cancelBtn) cancelBtn.addEventListener("click", requestCloseModal);
    const saveBtn = $("#btnSaveShipForm");
    if (saveBtn) saveBtn.addEventListener("click", () => saveCoreShipmentForm(shipId));
    const form = $("#shipmentForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        saveCoreShipmentForm(shipId);
      });
    }
    const first = $("#sfCustomer");
    if (first) first.focus();
  }

  function saveCoreShipmentForm(shipId) {
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };
    const errEl = document.getElementById("sfError");
    const fail = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
      return false;
    };
    const opsId = val("sfOps");
    const customer = val("sfCustomer");
    const route = val("sfRoute");
    const mode = val("sfMode");
    const service = val("sfService");
    const incoterm = val("sfIncoterm");
    const owner = val("sfOwner");
    const etd = val("sfEtd");
    const eta = val("sfEta");
    const cargo = val("sfCargo");
    const hsCode = val("sfHs");
    const cartons = Number(val("sfCartons")) || 0;
    const grossKg = Number(val("sfGross")) || 0;
    const cbm = Number(val("sfCbm")) || 0;
    const note = val("sfNote");
    if (!(DATA.operations || []).some((o) => o.id === opsId)) return fail("Mảng vận hành không hợp lệ.");
    if (!customer) return fail("Vui lòng nhập khách hàng.");
    if (!route) return fail("Vui lòng nhập tuyến.");
    if (!isValidDdMmYyyy(etd)) return fail("ETD phải theo định dạng dd/mm/yyyy.");
    if (!isValidDdMmYyyy(eta)) return fail("ETA phải theo định dạng dd/mm/yyyy.");
    if (ddMmYyyyToTime(eta) < ddMmYyyyToTime(etd)) return fail("ETA không được sớm hơn ETD.");
    if (cartons < 0 || grossKg < 0 || cbm < 0) return fail("Số kiện, khối lượng, thể tích phải lớn hơn hoặc bằng 0.");
    const editing = shipId ? findCoreShipment(shipId) : null;
    let targetId;
    if (editing) {
      Object.assign(editing, {
        opsId, customer, route, mode, service, incoterm, etd, eta, owner, cargo, hsCode,
        cartons, grossKg, cbm, note, updatedAt: coreDemoToday()
      });
      targetId = editing.id;
    } else {
      targetId = newCoreShipmentCode(opsId);
      const created = {
        id: targetId,
        opsId, customer, route, mode, service, incoterm, etd, eta, owner, cargo, hsCode,
        cartons, grossKg, cbm, note,
        stage: "new",
        createdAt: coreDemoToday(),
        updatedAt: coreDemoToday(),
        booking: { status: "draft", carrier: "", bookingNo: "", vessel: "", voyage: "", siCutoff: "", cfsCutoff: "", etd: "", eta: "", containers: [], note: "" },
        quote: { status: "draft", quoteNo: "", validUntil: "", currency: "VND", items: [], note: "" },
        customs: { status: "draft", declarationNo: "", type: opsId === "ops-import" ? "Nhập khẩu" : "Xuất khẩu", office: "", submittedAt: "", clearedAt: "", note: "" },
        invoice: { invoiceNo: "", issuedAt: "", dueDate: "", amount: 0, paidAmount: 0, payments: [], note: "" },
        tasks: [],
        approvals: []
      };
      state.coreShipments.unshift(created);
      state.selectedShipId = targetId;
      state.shipTab = "overview";
      if (Array.isArray(DATA.shipments)) {
        DATA.shipments.unshift({
          id: targetId, opsId, customer, route, mode, etd, eta,
          status: "good", statusLabel: "Mới tạo", nextAction: "Tạo booking & bổ sung chứng từ", owner,
          fromCoreScreen: true
        });
      }
    }
    // đồng bộ dòng tóm tắt ở bảng queue dashboard (nếu có)
    const queueRow = (DATA.shipments || []).find((row) => row.id === targetId);
    if (queueRow) {
      Object.assign(queueRow, { opsId, customer, route, mode, etd, eta, owner });
    }
    logCoreAction(targetId, editing ? "Sửa lô hàng" : "Tạo lô hàng", `${customer} • ${route}`);
    const wasEditing = !!editing;
    closeModal();
    renderView();
    updateShipmentCount();
    showToast(
      wasEditing
        ? `Đã lưu thay đổi lô <strong>${escapeHtml(targetId)}</strong> (lưu RAM).`
        : `Đã tạo lô <strong>${escapeHtml(targetId)}</strong> ở chặng “Mới tạo” (lưu RAM, mô phỏng).`,
      "success"
    );
    return true;
  }

  function newCoreShipmentCode(opsId) {
    const prefix = opsId === "ops-import" ? "IMP-" : opsId === "ops-domestic" ? "DOM-" : "SHP-";
    const existing = new Set((state.coreShipments || []).map((s) => s.id));
    let code;
    do {
      code = prefix + state.nextShipmentId++;
    } while (existing.has(code));
    return code;
  }

  function deleteCoreShipment(id) {
    if (!requirePermission("shipment.delete", "xoá lô hàng")) return;
    const idx = (state.coreShipments || []).findIndex((s) => s.id === id);
    if (idx < 0) return;
    const ship = state.coreShipments[idx];
    confirmAction({
      title: "Xoá lô hàng",
      message: `Bạn có chắc muốn xoá lô <strong>${escapeHtml(ship.id)}</strong> — ${escapeHtml(ship.customer)} khỏi hồ sơ nghiệp vụ? Có thể hoàn tác ngay sau khi xoá.`,
      confirmLabel: "Xoá lô",
      cancelLabel: "Huỷ",
      danger: true,
      onConfirm: () => performDeleteCoreShipment(id)
    });
  }

  function performDeleteCoreShipment(id) {
    const idx = (state.coreShipments || []).findIndex((s) => s.id === id);
    if (idx < 0) return;
    const [removed] = state.coreShipments.splice(idx, 1);
    const qIdx = (DATA.shipments || []).findIndex((row) => row.id === id);
    let queueRow = null;
    if (qIdx >= 0) queueRow = DATA.shipments.splice(qIdx, 1)[0];
    logCoreAction(id, "Xoá lô hàng", `${removed.id} — ${removed.customer}`);
    const binId = pushRecycleBin({ type: "shipment", index: idx, queueIndex: qIdx, queueRow, data: removed, label: `lô ${removed.id}` });
    if (state.selectedShipId === id) {
      state.selectedShipId = state.coreShipments[0] ? state.coreShipments[0].id : null;
      state.shipTab = "overview";
    }
    renderView();
    updateShipmentCount();
    updateTopbarBadge();
    showUndoToast(`Đã xoá lô <strong>${escapeHtml(removed.id)}</strong> khỏi hồ sơ nghiệp vụ (lưu RAM, mô phỏng).`, binId, "info");
  }

  function tryAdvanceCoreShipment(ship) {
    const stages = DATA.shipmentStages || [];
    const idx = shipStageIndex(ship);
    if (idx >= stages.length - 1) return;
    const cur = stages[idx].id;
    const next = stages[idx + 1];
    const reasons = [];
    if (cur === "booking" && (!ship.booking || ship.booking.status !== "confirmed")) reasons.push("booking chưa được hãng tàu xác nhận");
    if (cur === "docs" && (!ship.customs || !ship.customs.declarationNo)) reasons.push("chưa nhập số tờ khai hải quan");
    if (cur === "customs" && (!ship.customs || ship.customs.status !== "cleared")) reasons.push("tờ khai chưa được thông quan");
    if (cur === "delivered") {
      const inv = ship.invoice || {};
      if (!inv.invoiceNo || !(Number(inv.amount) > 0)) reasons.push("chưa phát hành hóa đơn (cần số hóa đơn & giá trị > 0)");
    }
    if (cur === "billed") {
      const inv = ship.invoice || {};
      if (!(Number(inv.amount) > 0) || !(Number(inv.paidAmount) >= Number(inv.amount))) reasons.push("hóa đơn chưa được thanh toán đủ");
    }
    if (reasons.length) {
      showToast(`Chưa thể chuyển sang “${escapeHtml(next.label)}”: ${escapeHtml(reasons.join("; "))}.`, "info");
      return;
    }
    ship.stage = next.id;
    ship.updatedAt = coreDemoToday();
    logCoreAction(ship.id, "Chuyển chặng", `${stages[idx].label} → ${next.label}`);
    renderView();
    showToast(`Đã chuyển lô <strong>${escapeHtml(ship.id)}</strong> sang chặng “${escapeHtml(next.label)}”.`, "success");
  }

  function bindShipmentEvents() {
    const searchInput = $("#shipSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.shipSearch = e.target.value;
        state.shipPage = 1;
        renderView();
        const inp = $("#shipSearchInput");
        if (inp) {
          inp.focus();
          if (inp.setSelectionRange) inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      });
    }
    const stageFilter = $("#shipStageFilter");
    if (stageFilter) {
      stageFilter.addEventListener("change", (e) => {
        state.shipStageFilter = e.target.value;
        state.shipPage = 1;
        renderView();
      });
    }
    const addShipBtn = $("#btnAddShipment");
    if (addShipBtn) addShipBtn.addEventListener("click", () => openShipmentForm(null));
    const exportShipBtn = $("#btnExportShipments");
    if (exportShipBtn) exportShipBtn.addEventListener("click", exportCoreShipmentsCsv);
    const exportShipExcelBtn = $("#btnExportShipmentsExcel");
    if (exportShipExcelBtn) exportShipExcelBtn.addEventListener("click", exportCoreShipmentsExcel);
    const printShipReportBtn = $("#btnPrintShipReport");
    if (printShipReportBtn) printShipReportBtn.addEventListener("click", openShipReportPrint);
    $$("[data-ship-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.shipSort;
        if (!SHIP_SORT_DEFS[key]) return;
        if (state.shipSortKey === key) {
          if (state.shipSortDir === "asc") state.shipSortDir = "desc";
          else { state.shipSortKey = "default"; state.shipSortDir = "asc"; }
        } else {
          state.shipSortKey = key;
          state.shipSortDir = "asc";
        }
        state.shipPage = 1;
        renderView();
        const again = document.querySelector(`[data-ship-sort="${key}"]`);
        if (again && again.focus) again.focus();
      });
    });
    const shipPageSizeSel = $("#shipPageSize");
    if (shipPageSizeSel) shipPageSizeSel.addEventListener("change", () => {
      state.shipPageSize = Number(shipPageSizeSel.value) || 10;
      state.shipPage = 1;
      renderView();
    });
    const shipPrevPage = $("#shipPrevPage");
    if (shipPrevPage) shipPrevPage.addEventListener("click", () => { if (state.shipPage > 1) { state.shipPage -= 1; renderView(); } });
    const shipNextPage = $("#shipNextPage");
    if (shipNextPage) shipNextPage.addEventListener("click", () => { state.shipPage += 1; renderView(); });
    const shipSelectAll = $("#shipSelectAll");
    if (shipSelectAll) {
      if (!(state.shipSelected instanceof Set)) state.shipSelected = new Set();
      const pageRows = getFilteredSortedShipments().slice((state.shipPage - 1) * state.shipPageSize, state.shipPage * state.shipPageSize);
      if (pageRows.some((s) => state.shipSelected.has(s.id)) && !pageRows.every((s) => state.shipSelected.has(s.id))) shipSelectAll.indeterminate = true;
      shipSelectAll.addEventListener("change", () => {
        if (shipSelectAll.checked) pageRows.forEach((s) => state.shipSelected.add(s.id));
        else pageRows.forEach((s) => state.shipSelected.delete(s.id));
        renderView();
      });
    }
    $$(".ship-select").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.shipId;
        if (!id) return;
        if (!(state.shipSelected instanceof Set)) state.shipSelected = new Set();
        if (cb.checked) state.shipSelected.add(id); else state.shipSelected.delete(id);
        renderView();
      });
    });
    const bulkExportShipsBtn = $("#btnBulkExportShips");
    if (bulkExportShipsBtn) bulkExportShipsBtn.addEventListener("click", exportSelectedShipmentsExcel);
    const bulkDeleteShipsBtn = $("#btnBulkDeleteShips");
    if (bulkDeleteShipsBtn) bulkDeleteShipsBtn.addEventListener("click", bulkDeleteSelectedShipments);
    const bulkClearShipsBtn = $("#btnBulkClearShips");
    if (bulkClearShipsBtn) bulkClearShipsBtn.addEventListener("click", () => { state.shipSelected = new Set(); renderView(); });
    const printQuoteBtn = $("#btnPrintQuote");
    if (printQuoteBtn) printQuoteBtn.addEventListener("click", () => openPrintDoc(state.selectedShipId, "quote"));
    const printInvoiceBtn = $("#btnPrintInvoice");
    if (printInvoiceBtn) printInvoiceBtn.addEventListener("click", () => openPrintDoc(state.selectedShipId, "invoice"));
    const templateShipBtn = $("#btnTemplateShipments");
    if (templateShipBtn) templateShipBtn.addEventListener("click", downloadShipmentCsvTemplate);
    const importShipBtn = $("#btnImportShipments");
    const shipCsvInput = $("#shipCsvInput");
    if (importShipBtn && shipCsvInput) {
      importShipBtn.addEventListener("click", () => {
        if (!requirePermission("shipment.create", "nhập CSV lô hàng")) return;
        shipCsvInput.value = "";
        shipCsvInput.click();
      });
      shipCsvInput.addEventListener("change", async () => {
        const file = shipCsvInput.files && shipCsvInput.files[0];
        if (file) await importShipmentsFromFile(file);
        shipCsvInput.value = "";
      });
    }
    const rateCardBtn = $("#btnQuoteFromRateCard");
    if (rateCardBtn) {
      rateCardBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("quote.edit", "điền báo giá từ rate card")) return;
        const built = buildRateCardQuote(ship);
        if (built.error) { showToast(escapeHtml(built.error), "info"); return; }
        const currentCount = ((ship.quote && ship.quote.items) || []).length;
        confirmAction({
          title: "Điền từ rate card",
          message: `Thay ${currentCount} dòng phí hiện tại bằng ${built.items.length} dòng phí mẫu của rate card <strong>${escapeHtml(built.tpl.effective)}</strong> (tổng ${fmtVnd(built.total)})? Bạn có chắc muốn tiếp tục?`,
          confirmLabel: "Điền từ rate card",
          onConfirm: () => {
            const fresh = buildRateCardQuote(ship);
            if (fresh.error) { showToast(escapeHtml(fresh.error), "info"); return; }
            ship.quote = ship.quote || {};
            ship.quote.items = fresh.items;
            ship.quote.note = `Sinh từ rate card ${fresh.tpl.effective} — ${fresh.tpl.note}`;
            ship.updatedAt = coreDemoToday();
            logCoreAction(ship.id, "Điền báo giá từ rate card", `${fresh.tpl.mode} • ${fresh.tpl.effective} • ${fresh.items.length} dòng • ${fmtVnd(fresh.total)}`);
            clearFormBaseline();
            renderView();
            showToast(`Đã điền ${fresh.items.length} dòng phí từ rate card <strong>${escapeHtml(fresh.tpl.mode)}</strong> — tổng ${fmtVnd(fresh.total)}.`, "success");
          }
        });
      });
    }
    const exportHistBtn = $("#btnExportShipHistory");
    if (exportHistBtn) exportHistBtn.addEventListener("click", () => exportShipHistoryCsv(state.selectedShipId));
    $$(".ship-open-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        guardUnsavedChanges(() => {
          state.selectedShipId = btn.dataset.shipId;
          state.shipTab = "overview";
          historyIntent = "push";
          renderView();
          const detail = $("#shipDetailCard");
          if (detail && detail.scrollIntoView) detail.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    });
    $$(".ship-edit-btn").forEach((btn) => btn.addEventListener("click", () => openShipmentForm(btn.dataset.shipId)));
    $$(".ship-delete-btn").forEach((btn) => btn.addEventListener("click", () => deleteCoreShipment(btn.dataset.shipId)));
    const editDetail = $("#btnShipEditDetail");
    if (editDetail) editDetail.addEventListener("click", () => guardUnsavedChanges(() => openShipmentForm(state.selectedShipId)));
    $$(".ship-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.dataset.shipTab;
        guardUnsavedChanges(() => {
          state.shipTab = nextTab;
          historyIntent = "push";
          renderView();
        });
      });
    });
    const moveNext = $("#btnShipMoveNext");
    if (moveNext) {
      moveNext.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (ship) tryAdvanceCoreShipment(ship);
      });
    }
    const moveBack = $("#btnShipMoveBack");
    if (moveBack) {
      moveBack.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const stages = DATA.shipmentStages || [];
        const idx = shipStageIndex(ship);
        if (idx <= 0) return;
        ship.stage = stages[idx - 1].id;
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Lùi chặng", `${stages[idx].label} → ${stages[idx - 1].label}`);
        renderView();
        showToast(`Đã lùi lô <strong>${escapeHtml(ship.id)}</strong> về chặng “${escapeHtml(stages[idx - 1].label)}”.`, "info");
      });
    }

    // Booking tab
    const saveBookingBtn = $("#btnSaveBooking");
    if (saveBookingBtn) {
      saveBookingBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("booking.edit", "sửa booking")) return;
        const reject = (msg) => { showToast(msg, "info"); return; };
        const next = {
          status: $("#bkStatus").value,
          carrier: $("#bkCarrier").value.trim(),
          bookingNo: $("#bkNo").value.trim(),
          vessel: $("#bkVessel").value.trim(),
          voyage: $("#bkVoyage").value.trim(),
          etd: $("#bkEtd").value.trim(),
          eta: $("#bkEta").value.trim(),
          siCutoff: $("#bkSiCutoff").value.trim(),
          cfsCutoff: $("#bkCfsCutoff").value.trim(),
          note: $("#bkNote").value.trim(),
          containers: $$("#shipTabBody .bk-container-row")
            .map((row) => ({
              type: (row.querySelector('[data-bk-field="type"]') || {}).value ? row.querySelector('[data-bk-field="type"]').value.trim() : "",
              qty: Number((row.querySelector('[data-bk-field="qty"]') || {}).value) || 0
            }))
            .filter((c) => c.type || c.qty > 0)
        };
        if (next.containers.some((c) => !c.type || !(c.qty > 0) || Math.floor(c.qty) !== c.qty)) {
          return reject("Container dự kiến cần đủ loại và số lượng nguyên dương.");
        }
        if (next.etd && !isValidDdMmYyyy(next.etd)) return reject("ETD booking phải theo định dạng dd/mm/yyyy.");
        if (next.eta && !isValidDdMmYyyy(next.eta)) return reject("ETA booking phải theo định dạng dd/mm/yyyy.");
        if (next.etd && next.eta && ddMmYyyyToTime(next.eta) < ddMmYyyyToTime(next.etd)) return reject("ETA booking không được sớm hơn ETD booking.");
        if (next.siCutoff && parseVnDateTime(next.siCutoff) == null) return reject("SI cut-off phải theo định dạng dd/mm/yyyy hh:mm.");
        if (next.cfsCutoff && parseVnDateTime(next.cfsCutoff) == null) return reject("CFS cut-off phải theo định dạng dd/mm/yyyy hh:mm.");
        if (next.siCutoff && next.cfsCutoff && parseVnDateTime(next.cfsCutoff) > parseVnDateTime(next.siCutoff)) {
          return reject("CFS cut-off phải trước hoặc bằng SI cut-off.");
        }
        if (next.bookingNo) {
          const dup = findDuplicateShipDocNo(ship, "booking", next.bookingNo);
          if (dup) return reject(`Số booking <strong>${escapeHtml(next.bookingNo)}</strong> đã dùng ở lô <strong>${escapeHtml(dup.id)}</strong> — không được trùng số chứng từ.`);
        }
        const bk = ship.booking || (ship.booking = {});
        Object.assign(bk, next);
        if (!bk.bookingNo) bk.bookingNo = autoCoreDocNumber("booking");
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Lưu booking", `${bk.bookingNo || "—"} • ${coreLabel(SHIP_BOOKING_STATUS, bk.status)}${bk.carrier ? " • " + bk.carrier : ""}`);
        clearFormBaseline();
        renderView();
        showToast(`Đã lưu booking cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
      });
    }
    const addBkContainer = $("#btnAddBkContainer");
    if (addBkContainer) {
      addBkContainer.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        ship.booking = ship.booking || {};
        ship.booking.containers = ship.booking.containers || [];
        ship.booking.containers.push({ type: "", qty: 1 });
        renderView();
      });
    }
    $$(".bk-container-del").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship || !ship.booking) return;
        ship.booking.containers = (ship.booking.containers || []).filter((_, i) => i !== Number(btn.dataset.bkIndex));
        renderView();
      });
    });

    // Quote tab
    const addQuoteItem = $("#btnAddQuoteItem");
    if (addQuoteItem) {
      addQuoteItem.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("quote.edit", "sửa báo giá")) return;
        ship.quote = ship.quote || {};
        ship.quote.items = ship.quote.items || [];
        ship.quote.items.push({ desc: "", qty: 1, unit: "", unitPrice: 0 });
        renderView();
        const rows = $$("#shipTabBody .quote-item-row");
        const last = rows[rows.length - 1];
        const firstInput = last ? last.querySelector('[data-qi-field="desc"]') : null;
        if (firstInput) firstInput.focus();
      });
    }
    const saveQuoteBtn = $("#btnSaveQuote");
    if (saveQuoteBtn) {
      saveQuoteBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("quote.edit", "sửa báo giá")) return;
        const reject = (msg) => { showToast(msg, "info"); return; };
        const next = {
          quoteNo: $("#qtNo").value.trim(),
          status: $("#qtStatus").value,
          validUntil: $("#qtValidUntil").value.trim(),
          note: $("#qtNote").value.trim(),
          items: $$("#shipTabBody .quote-item-row")
            .map((row) => {
              const f = (name) => {
                const el = row.querySelector(`[data-qi-field="${name}"]`);
                return el ? el.value : "";
              };
              return { desc: f("desc").trim(), qty: Number(f("qty")) || 0, unit: f("unit").trim(), unitPrice: Number(f("unitPrice")) || 0 };
            })
            .filter((it) => it.desc || it.unitPrice || it.qty)
        };
        if (next.validUntil && !isValidDdMmYyyy(next.validUntil)) return reject("Hiệu lực báo giá phải theo định dạng dd/mm/yyyy.");
        if (next.items.some((it) => it.qty < 0 || it.unitPrice < 0)) return reject("Số lượng và đơn giá trong báo giá phải lớn hơn hoặc bằng 0.");
        if (next.quoteNo) {
          const dup = findDuplicateShipDocNo(ship, "quote", next.quoteNo);
          if (dup) return reject(`Số báo giá <strong>${escapeHtml(next.quoteNo)}</strong> đã dùng ở lô <strong>${escapeHtml(dup.id)}</strong> — không được trùng số chứng từ.`);
        }
        const q = ship.quote || (ship.quote = {});
        Object.assign(q, next);
        if (!q.quoteNo) q.quoteNo = autoCoreDocNumber("quote");
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Lưu báo giá", `${q.quoteNo || "—"} • ${fmtVnd(quoteTotal(q))}`);
        clearFormBaseline();
        renderView();
        showToast(`Đã lưu báo giá ${escapeHtml(q.quoteNo || "")} — tổng ${fmtVnd(quoteTotal(q))}.`, "success");
      });
    }
    $$(".quote-del-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship || !ship.quote) return;
        if (!requirePermission("quote.edit", "sửa báo giá")) return;
        const idx = Number(btn.dataset.quoteIndex);
        const item = (ship.quote.items || [])[idx];
        if (!item) return;
        confirmAction({
          title: "Xoá dòng phí báo giá",
          message: `Xoá dòng phí <strong>${escapeHtml(item.desc || "(chưa đặt tên)")}</strong> (${fmtVnd((Number(item.qty) || 0) * (Number(item.unitPrice) || 0))}) khỏi báo giá? Có thể hoàn tác ngay.`,
          confirmLabel: "Xoá dòng phí",
          danger: true,
          onConfirm: () => {
            const list = (ship.quote && ship.quote.items) || [];
            const at = list.indexOf(item);
            if (at < 0) return;
            const [removed] = list.splice(at, 1);
            logCoreAction(ship.id, "Xoá dòng phí báo giá", `${removed.desc || "(chưa đặt tên)"} • ${fmtVnd((Number(removed.qty) || 0) * (Number(removed.unitPrice) || 0))}`);
            const binId = pushRecycleBin({ type: "quoteItem", shipmentId: ship.id, index: at, data: removed, label: `dòng phí ${removed.desc || ""}` });
            clearFormBaseline();
            renderView();
            showUndoToast(`Đã xoá dòng phí <strong>${escapeHtml(removed.desc || "(chưa đặt tên)")}</strong> khỏi báo giá.`, binId, "info");
          }
        });
      });
    });

    // Customs tab
    const saveCustomsBtn = $("#btnSaveCustoms");
    if (saveCustomsBtn) {
      saveCustomsBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("customs.edit", "sửa tờ khai hải quan")) return;
        const reject = (msg) => { showToast(msg, "info"); return; };
        const next = {
          declarationNo: $("#csDeclNo").value.trim(),
          type: $("#csType").value,
          office: $("#csOffice").value.trim(),
          status: $("#csStatus").value,
          submittedAt: $("#csSubmittedAt").value.trim(),
          clearedAt: $("#csClearedAt").value.trim(),
          note: $("#csNote").value.trim()
        };
        if (next.submittedAt && !isValidDdMmYyyy(next.submittedAt)) return reject("Ngày nộp tờ khai phải theo định dạng dd/mm/yyyy.");
        if (next.clearedAt && !isValidDdMmYyyy(next.clearedAt)) return reject("Ngày thông quan phải theo định dạng dd/mm/yyyy.");
        if (next.submittedAt && next.clearedAt && ddMmYyyyToTime(next.clearedAt) < ddMmYyyyToTime(next.submittedAt)) {
          return reject("Ngày thông quan không được sớm hơn ngày nộp tờ khai.");
        }
        if (next.declarationNo) {
          const dup = findDuplicateShipDocNo(ship, "customs", next.declarationNo);
          if (dup) return reject(`Số tờ khai <strong>${escapeHtml(next.declarationNo)}</strong> đã dùng ở lô <strong>${escapeHtml(dup.id)}</strong> — không được trùng số chứng từ.`);
        }
        const c = ship.customs || (ship.customs = {});
        Object.assign(c, next);
        if (!c.declarationNo) c.declarationNo = autoCoreDocNumber("customs");
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Lưu tờ khai hải quan", `${c.declarationNo || "—"} • ${coreLabel(SHIP_CUSTOMS_STATUS, c.status)}`);
        clearFormBaseline();
        renderView();
        showToast(`Đã lưu tờ khai hải quan cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
      });
    }

    // Invoice & payment tab
    const saveInvoiceBtn = $("#btnSaveInvoice");
    if (saveInvoiceBtn) {
      saveInvoiceBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("invoice.edit", "sửa hóa đơn")) return;
        const inv = ship.invoice || (ship.invoice = {});
        const reject = (msg) => { showToast(msg, "info"); return; };
        const next = {
          invoiceNo: $("#ivNo").value.trim(),
          issuedAt: $("#ivIssuedAt").value.trim(),
          dueDate: $("#ivDueDate").value.trim(),
          amount: Math.max(0, Number($("#ivAmount").value) || 0),
          note: $("#ivNote").value.trim()
        };
        const paidSum = (inv.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        if (next.issuedAt && !isValidDdMmYyyy(next.issuedAt)) return reject("Ngày phát hành hóa đơn phải theo định dạng dd/mm/yyyy.");
        if (next.dueDate && !isValidDdMmYyyy(next.dueDate)) return reject("Hạn thanh toán phải theo định dạng dd/mm/yyyy.");
        if (next.issuedAt && next.dueDate && ddMmYyyyToTime(next.dueDate) < ddMmYyyyToTime(next.issuedAt)) {
          return reject("Hạn thanh toán không được sớm hơn ngày phát hành hóa đơn.");
        }
        if (next.amount < paidSum) return reject(`Giá trị hóa đơn (${fmtVnd(next.amount)}) không được nhỏ hơn số đã thu (${fmtVnd(paidSum)}).`);
        if (next.invoiceNo) {
          const dup = findDuplicateShipDocNo(ship, "invoice", next.invoiceNo);
          if (dup) return reject(`Số hóa đơn <strong>${escapeHtml(next.invoiceNo)}</strong> đã dùng ở lô <strong>${escapeHtml(dup.id)}</strong> — không được trùng số chứng từ.`);
        }
        Object.assign(inv, next);
        inv.paidAmount = paidSum;
        if (!inv.invoiceNo && inv.amount > 0) inv.invoiceNo = autoCoreDocNumber("invoice");
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Lưu hóa đơn", `${inv.invoiceNo || "—"} • ${fmtVnd(inv.amount)}`);
        clearFormBaseline();
        renderView();
        showToast(`Đã lưu hóa đơn cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
      });
    }
    function addCorePayment(amountOverride) {
      const ship = getSelectedCoreShipment();
      if (!ship) return;
      if (!requirePermission("payment.add", "ghi nhận thanh toán")) return;
      const inv = ship.invoice || (ship.invoice = {});
      inv.payments = inv.payments || [];
      const amount = amountOverride != null ? Number(amountOverride) : Number($("#payAmount").value) || 0;
      if (!(amount > 0)) {
        showToast("Số tiền thanh toán phải lớn hơn 0.", "info");
        return;
      }
      const date = ($("#payDate") && $("#payDate").value.trim()) || coreDemoToday();
      if (!isValidDdMmYyyy(date)) {
        showToast("Ngày thanh toán phải theo định dạng dd/mm/yyyy.", "info");
        return;
      }
      const paidNow = (inv.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const remaining = Math.max(0, (Number(inv.amount) || 0) - paidNow);
      if (amount > remaining + 1e-6) {
        showToast(`Số tiền thanh toán (${fmtVnd(amount)}) vượt quá số còn phải thu (${fmtVnd(remaining)}).`, "info");
        return;
      }
      const method = ($("#payMethod") && $("#payMethod").value) || "Chuyển khoản";
      const ref = ($("#payRef") && $("#payRef").value.trim()) || (amountOverride != null ? "Thanh toán đủ" : "");
      inv.payments.push({ id: "pay-new-" + state.nextPaymentId++, date, amount, method, ref });
      inv.paidAmount = inv.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      ship.updatedAt = coreDemoToday();
      logCoreAction(ship.id, "Ghi nhận thanh toán", `${fmtVnd(amount)} • ${method}${ref ? " • " + ref : ""}`);
      renderView();
      showToast(`Đã ghi nhận thanh toán ${fmtVnd(amount)} cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
    }
    const addPaymentBtn = $("#btnAddPayment");
    if (addPaymentBtn) addPaymentBtn.addEventListener("click", () => addCorePayment());
    const payFullBtn = $("#btnPayFull");
    if (payFullBtn) {
      payFullBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship || !ship.invoice) return;
        if (!requirePermission("payment.add", "ghi nhận thanh toán")) return;
        const remaining = Math.max(0, (Number(ship.invoice.amount) || 0) - (Number(ship.invoice.paidAmount) || 0));
        if (remaining <= 0) return;
        addCorePayment(remaining);
      });
    }
    $$(".pay-del-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship || !ship.invoice) return;
        if (!requirePermission("payment.add", "xoá thanh toán")) return;
        const payIndex = Number(btn.dataset.payIndex);
        const removedPay = (ship.invoice.payments || [])[payIndex];
        if (!removedPay) return;
        confirmAction({
          title: "Xoá giao dịch thanh toán",
          message: `Xoá giao dịch <strong>${fmtVnd(removedPay.amount)}</strong> ngày ${escapeHtml(removedPay.date || "—")} khỏi hóa đơn lô <strong>${escapeHtml(ship.id)}</strong>? Có thể hoàn tác ngay.`,
          confirmLabel: "Xoá thanh toán",
          danger: true,
          onConfirm: () => {
            const list = (ship.invoice && ship.invoice.payments) || [];
            const at = list.indexOf(removedPay);
            if (at < 0) return;
            const [removed] = list.splice(at, 1);
            ship.invoice.paidAmount = list.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            logCoreAction(ship.id, "Xoá thanh toán", fmtVnd(removed.amount));
            const binId = pushRecycleBin({ type: "payment", shipmentId: ship.id, index: at, data: removed, label: `thanh toán ${fmtVnd(removed.amount)}` });
            renderView();
            showUndoToast(`Đã xoá thanh toán <strong>${fmtVnd(removed.amount)}</strong> khỏi hóa đơn lô <strong>${escapeHtml(ship.id)}</strong>.`, binId, "info");
          }
        });
      });
    });

    // Tasks & approvals tab
    $$(".ship-task-toggle").forEach((cb) => {
      cb.addEventListener("change", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("task.manage", "cập nhật công việc")) { cb.checked = !cb.checked; return; }
        const task = (ship.tasks || []).find((t) => t.id === cb.dataset.taskId);
        if (task) {
          task.done = cb.checked;
          ship.updatedAt = coreDemoToday();
          logCoreAction(ship.id, task.done ? "Hoàn thành công việc" : "Mở lại công việc", task.title);
          renderView();
        }
      });
    });
    $$(".ship-task-del").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("task.manage", "xoá công việc")) return;
        const removedTask = (ship.tasks || []).find((t) => t.id === btn.dataset.taskId);
        if (!removedTask) return;
        confirmAction({
          title: "Xoá công việc",
          message: `Xoá công việc <strong>${escapeHtml(removedTask.title)}</strong> khỏi lô <strong>${escapeHtml(ship.id)}</strong>? Có thể hoàn tác ngay.`,
          confirmLabel: "Xoá công việc",
          danger: true,
          onConfirm: () => {
            const list = ship.tasks || [];
            const at = list.indexOf(removedTask);
            if (at < 0) return;
            const [removed] = list.splice(at, 1);
            logCoreAction(ship.id, "Xoá công việc", removed.title);
            const binId = pushRecycleBin({ type: "task", shipmentId: ship.id, index: at, data: removed, label: `công việc ${removed.title}` });
            renderView();
            showUndoToast(`Đã xoá công việc <strong>${escapeHtml(removed.title)}</strong> khỏi lô <strong>${escapeHtml(ship.id)}</strong>.`, binId, "info");
          }
        });
      });
    });
    const addTaskBtn = $("#btnAddTask");
    if (addTaskBtn) {
      addTaskBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("task.manage", "thêm công việc")) return;
        const title = ($("#newTaskTitle").value || "").trim();
        if (!title) {
          showToast("Vui lòng nhập nội dung công việc.", "info");
          return;
        }
        const assignee = ($("#newTaskAssignee").value || "").trim();
        const due = ($("#newTaskDue").value || "").trim();
        ship.tasks = ship.tasks || [];
        ship.tasks.push({ id: "tk-new-" + state.nextCoreTaskId++, title, assignee, due, done: false });
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Thêm công việc", title);
        renderView();
        showToast(`Đã thêm công việc cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
      });
    }
    const addApprovalBtn = $("#btnAddApproval");
    if (addApprovalBtn) {
      addApprovalBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!requirePermission("approval.request", "gửi yêu cầu duyệt")) return;
        const type = $("#newApprovalType").value;
        const title = ($("#newApprovalTitle").value || "").trim() || `${type} — ${ship.id}`;
        const targetEntry = SHIP_APPROVAL_TYPES.find(([label]) => label === type);
        ship.approvals = ship.approvals || [];
        ship.approvals.unshift({
          id: "ap-new-" + state.nextCoreApprovalId++,
          type,
          title,
          target: targetEntry ? targetEntry[1] : "",
          requestedBy: currentAuthUser().name,
          status: "pending",
          decidedBy: "",
          decidedAt: "",
          note: "",
          requiredLevels: type === "Duyệt thanh toán" ? 2 : 1,
          approvedLevel: 0,
          comments: []
        });
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Gửi yêu cầu duyệt", `${type} — ${title}`);
        renderView();
        showToast(`Đã gửi yêu cầu duyệt cho lô <strong>${escapeHtml(ship.id)}</strong> (lưu RAM).`, "success");
      });
    }
    $$(".ship-approval-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const ap = (ship.approvals || []).find((a) => a.id === btn.dataset.approvalId);
        if (!ap || ap.status !== "pending") return;
        const decision = btn.dataset.decision === "rejected" ? "rejected" : btn.dataset.decision === "withdrawn" ? "withdrawn" : "approved";
        const req = approvalReqLevels(ap);
        if (!Array.isArray(ap.comments)) ap.comments = [];
        if (!Array.isArray(ap.levelLogs)) ap.levelLogs = [];
        if (decision === "withdrawn") {
          if (!(currentAuthRole().id === "admin" || ap.requestedBy === currentAuthUser().name)) {
            showToast("Chỉ người gửi hoặc Quản trị được rút yêu cầu duyệt.", "info");
            return;
          }
          ap.status = "withdrawn";
          ap.decidedBy = currentAuthUser().name;
          ap.decidedAt = coreNowStamp();
          ship.updatedAt = coreDemoToday();
          logCoreAction(ship.id, "Rút yêu cầu duyệt", ap.title);
          renderView();
          showToast(`Đã rút yêu cầu “${escapeHtml(ap.title)}” (lưu RAM).`, "info");
          return;
        }
        if (!requirePermission("approval.decide", "duyệt / từ chối yêu cầu")) return;
        if (decision === "approved") {
          const done = approvalDoneLevels(ap);
          if (req > 1 && done + 1 < req) {
            ap.approvedLevel = done + 1;
            ap.status = "pending";
            ap.decidedBy = currentAuthUser().name;
            ap.decidedAt = coreNowStamp();
            ap.levelLogs.push({ level: done + 1, user: currentAuthUser().name, time: coreNowStamp(), decision: "approved" });
            ship.updatedAt = coreDemoToday();
            logCoreAction(ship.id, `Duyệt cấp ${done + 1}/${req}`, ap.title);
            renderView();
            showToast(`Đã duyệt cấp ${done + 1}/${req} cho yêu cầu “${escapeHtml(ap.title)}” — còn cấp ${req}/${req} (Quản trị).`, "info");
            return;
          }
        }
        const beforeDone = approvalDoneLevels(ap);
        ap.status = decision;
        ap.approvedLevel = decision === "approved" ? req : beforeDone;
        ap.decidedBy = currentAuthUser().name;
        ap.decidedAt = coreNowStamp();
        ap.levelLogs.push({ level: Math.max(1, Math.min(beforeDone + 1, req)), user: currentAuthUser().name, time: coreNowStamp(), decision });
        if (ap.target === "quote" && ship.quote) ship.quote.status = decision === "approved" ? "accepted" : "rejected";
        if (ap.target === "customs" && ship.customs) {
          if (decision === "approved") {
            if (ship.customs.status === "draft") ship.customs.status = "submitted";
            if (!ship.customs.submittedAt) ship.customs.submittedAt = coreDemoToday();
          } else {
            ship.customs.status = "draft";
          }
        }
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, decision === "approved" ? "Duyệt yêu cầu" : "Từ chối yêu cầu", ap.title + (req > 1 ? ` (${req} cấp)` : ""));
        renderView();
        showToast(
          `Đã ${decision === "approved" ? (req > 1 ? "duyệt hoàn tất " + req + " cấp" : "duyệt") : "từ chối"} yêu cầu “${escapeHtml(ap.title)}” (lưu RAM, mô phỏng).`,
          decision === "approved" ? "success" : "info"
        );
      });
    });

    $$(".approval-comment-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const ap = (ship.approvals || []).find((a) => a.id === btn.dataset.approvalId);
        if (!ap) return;
        const input = $$(".approval-comment-input").find((el) => el.dataset.approvalId === btn.dataset.approvalId);
        const text = input ? input.value.trim() : "";
        if (!text) {
          showToast("Vui lòng nhập nội dung bình luận.", "info");
          return;
        }
        if (!Array.isArray(ap.comments)) ap.comments = [];
        ap.comments.push({ id: "cmtc-" + state.nextApprovalCommentId++, user: currentAuthUser().name, role: currentAuthRole().id, time: coreNowStamp(), text });
        ship.updatedAt = coreDemoToday();
        logCoreAction(ship.id, "Bình luận yêu cầu duyệt", `${ap.title}: ${text}`);
        renderView();
        showToast("Đã gửi bình luận cho yêu cầu duyệt (lưu RAM).", "success");
      });
    });
    $$(".approval-comment-input").forEach((input) => {
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const btn = $$(".approval-comment-btn").find((b) => b.dataset.approvalId === input.dataset.approvalId);
        if (btn) btn.click();
      });
    });

    // Phase 1.16 — Documents tab: upload / replace / remove / checklist / links
    const shipDocDropzone = $("#shipDocDropzone");
    const shipDocInput = $("#shipDocFileInput");
    if (shipDocDropzone && shipDocInput) {
      const openPicker = () => shipDocInput.click();
      shipDocDropzone.addEventListener("click", openPicker);
      shipDocDropzone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPicker();
        }
      });
      shipDocInput.addEventListener("click", (e) => e.stopPropagation());
      shipDocInput.addEventListener("change", () => {
        const ship = getSelectedCoreShipment();
        const files = Array.from(shipDocInput.files || []);
        shipDocInput.value = "";
        if (ship && files.length) handleShipDocsIncoming(ship.id, files);
      });
      ["dragenter", "dragover"].forEach((ev) => {
        shipDocDropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          e.stopPropagation();
          shipDocDropzone.classList.add("is-dragover");
        });
      });
      ["dragleave", "dragend"].forEach((ev) => {
        shipDocDropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          shipDocDropzone.classList.remove("is-dragover");
        });
      });
      shipDocDropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        shipDocDropzone.classList.remove("is-dragover");
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        if (!files.length) {
          showToast("Không tìm thấy tệp trong thao tác kéo thả.", "info");
          return;
        }
        handleShipDocsIncoming(ship.id, files);
      });
    }
    const shipDocReplaceInput = $("#shipDocReplaceInput");
    if (shipDocReplaceInput) {
      shipDocReplaceInput.addEventListener("click", (e) => e.stopPropagation());
      shipDocReplaceInput.addEventListener("change", () => {
        const ship = getSelectedCoreShipment();
        const file = shipDocReplaceInput.files && shipDocReplaceInput.files[0];
        const targetId = state.pendingReplaceShipDocId;
        state.pendingReplaceShipDocId = null;
        shipDocReplaceInput.value = "";
        if (ship && file && targetId) replaceShipDocFile(ship.id, targetId, file);
      });
    }
    $$(".ship-doc-preview-btn").forEach((btn) =>
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (ship) previewShipDoc(ship.id, btn.dataset.docId);
      })
    );
    $$(".ship-doc-replace-btn").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.pendingReplaceShipDocId = btn.dataset.docId;
        const input = $("#shipDocReplaceInput");
        if (input) {
          input.value = "";
          input.click();
        }
      })
    );
    $$(".ship-doc-remove-btn").forEach((btn) =>
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (ship) removeShipDoc(ship.id, btn.dataset.docId);
      })
    );
    const shipDocChecklistEl = $("#shipDocChecklist");
    if (shipDocChecklistEl) {
      shipDocChecklistEl.addEventListener("change", (e) => {
        const cb = e.target && e.target.closest ? e.target.closest(".ship-doc-check") : null;
        if (!cb || cb.disabled) return;
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const key = cb.dataset.docKey;
        if (!key) return;
        ship.docChecklist = ship.docChecklist || {};
        const manual = Array.isArray(ship.docChecklist.manual) ? ship.docChecklist.manual.slice() : [];
        ship.docChecklist.manual = cb.checked ? Array.from(new Set(manual.concat(key))) : manual.filter((k) => k !== key);
        clearFormBaseline();
        renderView();
      });
    }
    const shipDocProfileSelect = $("#shipDocProfileSelect");
    if (shipDocProfileSelect) {
      shipDocProfileSelect.addEventListener("change", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        ship.docProfileId = shipDocProfileSelect.value;
        clearFormBaseline();
        renderView();
      });
    }
    const shipDocCheckBtn = $("#btnShipDocCheck");
    if (shipDocCheckBtn) {
      shipDocCheckBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const chk = computeShipDocChecklist(ship);
        ship.lastDocCheckAt = coreNowStamp();
        logCoreAction(
          ship.id,
          "Đối chiếu tài liệu lô",
          chk.missing.length
            ? `Thiếu ${chk.missing.length}/${chk.items.length}: ${chk.missing.map((m) => m.label).join("; ")}`
            : `Đủ ${chk.items.length} giấy tờ theo nhóm “${chk.profile.label}”`
        );
        clearFormBaseline();
        renderView();
        showToast(
          chk.missing.length
            ? `Đối chiếu lô <strong>${escapeHtml(ship.id)}</strong>: còn thiếu ${chk.missing.length}/${chk.items.length} giấy tờ — ${escapeHtml(chk.missing.map((m) => m.label).join("; "))}.`
            : `Đối chiếu lô <strong>${escapeHtml(ship.id)}</strong>: đã đủ ${chk.items.length} giấy tờ theo nhóm “${escapeHtml(chk.profile.label)}”.`,
          chk.missing.length ? "info" : "success"
        );
      });
    }
    const shipDocResetBtn = $("#btnShipDocResetManual");
    if (shipDocResetBtn) {
      shipDocResetBtn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        ship.docChecklist = { manual: [] };
        clearFormBaseline();
        renderView();
        showToast("Đã bỏ toàn bộ đánh dấu thủ công của checklist tài liệu lô này.", "info");
      });
    }
    $$("[data-ship-link-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ship = getSelectedCoreShipment();
        if (!ship) return;
        const action = btn.dataset.shipLinkAction;
        if (action === "booking") {
          guardUnsavedChanges(() => {
            state.shipTab = "booking";
            renderView();
          });
          return;
        }
        if (action === "track") {
          const query = shipTrackingQuery(ship);
          clearFormBaseline();
          state.currentView = "docs";
          if (ship.opsId && (DATA.operations || []).some((o) => o.id === ship.opsId)) {
            state.currentOpsId = ship.opsId;
            state.allocationShipmentId = null;
            const opsSel = $("#opsSelect");
            if (opsSel) opsSel.value = ship.opsId;
            updateTopbarBadge();
          }
          $$("#sidebarNav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === "docs"));
          setSidebarOpen(false);
          searchVesselTracking(query).then(() => {
            setTimeout(() => {
              const card = document.getElementById("vesselTrackCard");
              if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 80);
          });
          return;
        }
        if (action === "allocation") openDocsCardForShip(ship, "allocCard", { allocation: true });
        else if (action === "cutoff") openDocsCardForShip(ship, "cutOffCard");
        else if (action === "compliance") openDocsCardForShip(ship, "complianceCard");
      });
    });

    // Phase 1.16 — capture baseline for dirty-guard on the current tab
    setFormBaseline($("#shipTabBody"));
  }

  // ==========================================================================
  // VIEW 3: FREIGHT & DEBIT NOTE AUDIT
  // ==========================================================================
  function renderFreightAudit() {
    const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId) || DATA.debitNotes[0];
    const isAudited = state.auditedDnIds.has(dn.id);
    const isApproved = state.approvedDnIds.has(dn.id);

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Kiểm soát bảng giá cước &amp; Đối soát Debit Note</h2>
          <p class="page-subtitle">Tự động đối chiếu hóa đơn/Debit Note của Hãng tàu &amp; Nhà xe với Rate Card hợp đồng để chặn phụ phí trùng và lỗi DEM/DET</p>
        </div>
      </div>

      <div class="grid-3 dn-select-grid">
        ${DATA.debitNotes
          .map((r) => {
            const active = r.id === dn.id;
            const audited = state.auditedDnIds.has(r.id);
            return `
            <div class="card dn-select-card ${active ? "is-active" : ""}" data-dn-id="${r.id}" role="button" tabindex="0" aria-pressed="${active ? "true" : "false"}">
              <div class="dn-card-top">
                <span class="dn-card-date">${r.id} &bull; ${r.submittedDate}</span>
                ${
                  state.approvedDnIds.has(r.id)
                    ? '<span class="badge badge-success">Đã chốt duyệt</span>'
                    : audited
                    ? '<span class="badge badge-danger">Phát hiện lệch</span>'
                    : '<span class="badge badge-warning">Chờ đối soát</span>'
                }
              </div>
              <div class="dn-card-code">${r.code}</div>
              <div class="dn-card-vendor">${r.vendor}</div>
              <div class="dn-card-bottom">
                <span class="dn-card-label">NCC đề nghị thanh toán:</span>
                <strong class="tabular dn-card-amount">${formatMoneyM(r.billedAmountM)}</strong>
              </div>
            </div>
          `;
          })
          .join("")}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${dn.code} — ${dn.vendor}</div>
            <div class="cell-sub card-title-sub">Lô hàng: ${dn.shipment} &bull; Ngày nhận: ${dn.submittedDate}</div>
          </div>
          <div>
            ${
              !isAudited
                ? `<button class="btn btn-primary" id="btnRunDnAudit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                    <span>Chạy đối soát Rate Card</span>
                   </button>`
                : !isApproved
                ? can("debit.approve")
                  ? `<button class="btn btn-dark" id="btnApproveDn">
                    Chốt duyệt ${formatMoneyM(dn.aiVerifiedAmountM)} &amp; soạn yêu cầu điều chỉnh
                   </button>`
                  : `<button class="btn btn-dark" id="btnApproveDn" type="button" disabled title="Chỉ Quản trị được chốt duyệt Debit Note">
                    Chốt duyệt ${formatMoneyM(dn.aiVerifiedAmountM)} (chỉ Quản trị)
                   </button>`
                : `<span class="badge badge-success badge-lg">Đã phê duyệt thanh toán ${formatMoneyM(dn.aiVerifiedAmountM)}</span>`
            }
          </div>
        </div>

        <div class="card-body" id="dnAuditBody">
          ${
            isAudited
              ? `
            <div class="kpi-grid kpi-grid-3 audit-kpi">
              <div class="kpi-card kpi-muted">
                <div class="kpi-label">Tổng tiền NCC lập trên Debit Note</div>
                <div class="kpi-value tabular">${formatMoneyM(dn.billedAmountM)}</div>
              </div>
              <div class="kpi-card kpi-ok">
                <div class="kpi-label">Giá trị xác nhận đúng Rate Card</div>
                <div class="kpi-value tabular text-success">${formatMoneyM(dn.aiVerifiedAmountM)}</div>
              </div>
              <div class="kpi-card ${dn.discrepancyM > 0 ? "kpi-bad" : "kpi-muted"}">
                <div class="kpi-label">Phát hiện tính thừa / Đề nghị xuất Credit Note</div>
                <div class="kpi-value tabular ${dn.discrepancyM > 0 ? "text-danger" : "text-success"}">${dn.discrepancyM > 0 ? "-" + formatMoneyM(dn.discrepancyM) : "0 đ (Khớp 100%)"}</div>
              </div>
            </div>
          `
              : `
            <div class="audit-pending-box">
              <strong>Hồ sơ đang chờ kiểm toán cước:</strong> Bấm <strong>"Chạy đối soát Rate Card"</strong> để so sánh từng khoản cước biển, Local Charges (THC/CIC/D.O) và ngày Free Time DEM/DET theo hợp đồng.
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
                  <th>Kết luận đối soát</th>
                </tr>
              </thead>
              <tbody>
                ${dn.items
                  .map((it) => {
                    const rowCls =
                      isAudited && it.severity === "high"
                        ? "row-bad"
                        : isAudited && it.severity === "medium"
                        ? "row-warn"
                        : "";
                    return `
                    <tr class="${rowCls}">
                      <td class="mono fw-700">${it.feeCode}</td>
                      <td class="fw-600 desc-cell">${it.desc}</td>
                      <td class="tabular">${it.qty} ${it.unit}</td>
                      <td class="tabular">${it.contractRateM.toLocaleString("vi-VN")} Tr</td>
                      <td class="tabular"><strong>${it.billedRateM.toLocaleString("vi-VN")} Tr</strong></td>
                      <td class="tabular">
                        ${
                          isAudited
                            ? it.diffM > 0
                              ? `<strong class="text-danger">-${it.diffM.toLocaleString("vi-VN")} Tr</strong>`
                              : `<span class="text-success fw-700">0 đ</span>`
                            : `<span class="text-faint">—</span>`
                        }
                      </td>
                      <td class="td-note">
                        ${
                          isAudited
                            ? it.severity === "ok"
                              ? `<span class="text-success fw-600">${it.issue}</span>`
                              : `<span class="text-danger fw-600">${it.issue}</span>`
                            : `<span class="text-muted">Đang chờ đối soát Rate Card...</span>`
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
      const selectCard = () => {
        state.selectedDnId = card.dataset.dnId;
        renderView();
      };
      card.addEventListener("click", selectCard);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectCard();
        }
      });
    });

    const auditBtn = $("#btnRunDnAudit");
    if (auditBtn) {
      auditBtn.addEventListener("click", () => {
        const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId);
        $("#dnAuditBody").innerHTML = `
          <div class="ai-scanning-box scanning-pad">
            Đang đọc debit note, đối chiếu rate card hợp đồng, phụ phí local charges &amp; lịch free time DEM/DET...
          </div>
        `;
        setTimeout(() => {
          state.auditedDnIds.add(dn.id);
          DATA.liveActivityFeed.unshift({
            time: "Vừa xong",
            agent: "Kiểm toán cước",
            text: `Đối soát xong ${dn.id} (${dn.vendor}): Phát hiện tính vượt ${formatMoneyM(dn.discrepancyM)} → Khoanh đỏ yêu cầu điều chỉnh.`,
            type: "warning"
          });
          renderView();
          showToast(`Đã đối soát xong ${dn.id} — Phát hiện tính thừa <strong>${formatMoneyM(dn.discrepancyM)}</strong> (mô phỏng).`, "danger");
        }, 1050);
      });
    }

    const approveBtn = $("#btnApproveDn");
    if (approveBtn) {
      approveBtn.addEventListener("click", () => {
        if (!requirePermission("debit.approve", "chốt duyệt Debit Note")) return;
        const dn = DATA.debitNotes.find((r) => r.id === state.selectedDnId);
        state.approvedDnIds.add(dn.id);
        openModal(
          `Biên bản Yêu cầu Điều chỉnh Debit Note (${dn.id})`,
          `Gửi tới: ${dn.vendor} • Tạo tự động bởi LogiAI`,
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
          <button class="btn btn-primary" onclick="window.__sendSuccess('[Mô phỏng] Đã gửi Email yêu cầu điều chỉnh Debit Note tới ${dn.vendor} (CC Kế toán).')">Mô phỏng gửi NCC</button>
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
          <h2 class="page-title">Đánh giá Hãng tàu, Nhà xe &amp; Đối tác 3PL</h2>
          <p class="page-subtitle">Chấm điểm định kỳ tự động theo 4 trụ cột: OTIF đúng hẹn, An toàn hàng hóa (Claim-free), Giá cước &amp; Chứng từ</p>
        </div>
        <div class="filter-bar">
          <label class="sr-only" for="carSearchInput">Tìm hãng tàu, nhà xe, tuyến</label>
          <input type="text" class="search-input" id="carSearchInput" placeholder="Tìm hãng tàu, nhà xe, tuyến..." value="${state.carrierSearch}" />
          <div class="tab-pills">
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "all" ? "active" : ""}" data-filter="all">Tất cả (${DATA.carriers.length})</button>
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "risk" ? "active" : ""}" data-filter="risk">Cảnh báo (${riskCount})</button>
            <button class="tab-pill car-filter-btn ${state.carrierFilter === "good" ? "active" : ""}" data-filter="good">Đạt chuẩn</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid kpi-grid-3">
        <div class="kpi-card">
          <div class="kpi-label">Tổng chi phí cước tháng đang quản lý</div>
          <div class="kpi-value tabular mt-6">${formatMoneyM(totalSpend)}</div>
          <div class="kpi-meta">Phân bổ qua ${DATA.carriers.length} Hãng tàu, Nhà xe &amp; Kho 3PL</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Điểm năng lực trung bình</div>
          <div class="kpi-value tabular mt-6 text-success">${avgScore} / 100</div>
          <div class="kpi-meta">Cập nhật tự động từ Tracking, POD &amp; Debit Note</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Đối tác cần đánh giá lại SLA</div>
          <div class="kpi-value tabular mt-6 text-danger">${riskCount} đối tác</div>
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
                <th>Điểm đánh giá</th>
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
                    <div class="cell-main clickable open-car-drawer" data-car-id="${c.id}">${c.name}</div>
                    <div class="cell-sub">${c.category} &bull; ${c.code}</div>
                  </td>
                  <td class="tabular">
                    <div class="fw-700">${formatMoneyM(c.monthlySpendM)}</div>
                    <div class="cell-sub">${c.shipmentsMonth} lô / chuyến</div>
                  </td>
                  <td class="tabular">
                    <strong>${c.onTimeTrips}/${c.totalTrips}</strong> (${c.otifScore}%)
                    <div class="progress-track progress-track-sm">
                      <div class="progress-fill ${c.otifScore < 75 ? "danger" : c.otifScore < 88 ? "warning" : "success"}" style="width:${c.otifScore}%"></div>
                    </div>
                  </td>
                  <td class="tabular fs-12">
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
                    <div class="row-actions">
                      <button class="btn btn-sm btn-outline open-car-drawer" data-car-id="${c.id}">Hồ sơ</button>
                      ${
                        c.aiScore < 78
                          ? `<button class="btn btn-sm btn-soft-danger sla-warn-btn" data-car-id="${c.id}">Nhắc SLA</button>`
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
      <div class="drawer-score-box">
        <div>
          <div class="drawer-score-label">ĐIỂM NĂNG LỰC TỔNG HỢP</div>
          <div class="drawer-score-value ${c.aiScore >= 85 ? "high" : c.aiScore >= 72 ? "mid" : "low"}">${c.aiScore} <span>/ 100</span></div>
        </div>
        ${statusBadge(c.status, c.statusText)}
      </div>

      <div class="drawer-diagnosis-box">
        <strong>Chẩn đoán tự động:</strong><br/>${c.aiDiagnosis}
      </div>

      <div class="drawer-section-title">4 Trụ cột Đánh giá Đối tác Vận tải</div>
      ${[
        { label: "Giao hàng đúng hẹn (OTIF)", val: c.otifScore },
        { label: "An toàn hàng hóa (Claim-free)", val: c.claimFreeScore },
        { label: "Cạnh tranh & Ổn định Giá cước", val: c.priceScore },
        { label: "Chất lượng Chứng từ & POD", val: c.docsScore }
      ]
        .map(
          (m) => `
        <div class="metric-row">
          <div class="metric-row-head">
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

      <div class="drawer-section-title drawer-section-gap">Xu hướng OTIF 9 tuần gần nhất (Ngưỡng SLA 90%)</div>
      <div class="drawer-trend-box">
        <svg viewBox="0 0 430 92" class="chart-svg" role="img" aria-label="Xu hướng OTIF ${c.name} trong 9 tuần gần nhất">
          <line x1="0" y1="${targetY}" x2="420" y2="${targetY}" stroke="var(--chart-target)" stroke-dasharray="5,4" stroke-width="1.5"/>
          <text x="418" y="${targetY - 4}" text-anchor="end" font-size="10" font-weight="600" fill="var(--chart-label)">SLA: 90%</text>
          <polyline fill="none" stroke="${c.aiScore < 75 ? "var(--chart-warn)" : "var(--chart-line)"}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
        </svg>
      </div>

      <div class="drawer-contact-grid">
        <div><strong>Đầu mối phụ trách:</strong><br/>${c.contactName}</div>
        <div><strong>Liên hệ:</strong><br/>${c.phone} &bull; ${c.email}</div>
      </div>
    `;

    $("#drawerFooter").innerHTML = `
      <button class="btn btn-outline" id="btnCloseDrawerFooter">Đóng</button>
      <button class="btn btn-primary" id="btnDraftSlaDrawer">Soạn email trao đổi SLA</button>
    `;

    $("#btnCloseDrawerFooter").addEventListener("click", closeDrawer);
    $("#btnDraftSlaDrawer").addEventListener("click", () => {
      closeDrawer();
      openCarrierSlaEmail(c);
    });

    const drawer = $("#carrierDrawer");
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    const closeBtn = $("#closeDrawerBtn");
    if (closeBtn) closeBtn.focus();
  }

  function closeDrawer() {
    const drawer = $("#carrierDrawer");
    if (!drawer) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }

  // ==========================================================================
  // CONTACTS DIRECTORY (address book) — CRUD in RAM, CSV export is real
  // ==========================================================================
  const CONTACT_GROUP_META = {
    customer: { label: "Khách hàng", cls: "badge-info" },
    carrier: { label: "Hãng tàu", cls: "badge-neutral" },
    trucking: { label: "Nhà xe", cls: "badge-neutral" },
    logistics: { label: "Đại lý / Kho", cls: "badge-neutral" },
    internal: { label: "Nội bộ", cls: "badge-success" }
  };
  const CONTACT_FORM_GROUPS = [
    ["customer", "Khách hàng"],
    ["carrier", "Hãng tàu"],
    ["trucking", "Nhà xe"],
    ["logistics", "Đại lý / Kho bãi"],
    ["internal", "Nội bộ"]
  ];

  function updateContactCount() {
    const el = $("#navContactCount");
    if (el) el.textContent = String((state.contacts || []).length);
  }

  function nowDateLabel() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }

  function contactMatchesGroup(c, filter) {
    if (filter === "all") return true;
    if (filter === "customer") return c.group === "customer";
    if (filter === "transport") return c.group === "carrier" || c.group === "trucking";
    if (filter === "service") return c.group === "logistics";
    if (filter === "internal") return c.group === "internal";
    return true;
  }

  // Phase 1.18 — contact table sort/pagination helpers
  const CONTACT_SORT_DEFS = {
    name: { label: "Đối tác / Người liên hệ", get: (c) => String(c.name || "") },
    group: { label: "Nhóm", get: (c) => String((CONTACT_GROUP_META[c.group] || {}).label || c.group || "") },
    contact: { label: "Liên hệ", get: (c) => String(c.contactName || c.phone || c.email || "") },
    address: { label: "Khu vực / Địa chỉ", get: (c) => String(c.address || "") },
    notes: { label: "Ghi chú", get: (c) => String(c.notes || "") }
  };

  function getFilteredSortedContacts() {
    const q = String(state.contactSearch || "").trim().toLowerCase();
    const filtered = (state.contacts || []).filter((c) => {
      if (!contactMatchesGroup(c, state.contactFilter)) return false;
      if (!q) return true;
      const meta = CONTACT_GROUP_META[c.group] || {};
      const hay = [c.name, c.contactName, c.title, c.phone, c.email, c.zalo, c.address, meta.label, (c.tags || []).join(" "), c.notes]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    const def = CONTACT_SORT_DEFS[state.contactSortKey] || CONTACT_SORT_DEFS.name;
    const dir = state.contactSortDir === "desc" ? -1 : 1;
    return filtered.slice().sort((a, b) => {
      const cmp = compareSortValues(def.get(a), def.get(b));
      if (cmp !== 0) return dir * cmp;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  function renderContactRow(c) {
    const meta = CONTACT_GROUP_META[c.group] || { label: c.group || "Khác", cls: "badge-neutral" };
    const tags = (c.tags || []).map((t) => `<span class="contact-tag">${escapeHtml(t)}</span>`).join("");
    const telDigits = String(c.phone || "").replace(/[^\d+]/g, "");
    return `
      <tr>
        <td class="row-select-cell">
          <input type="checkbox" class="contact-select" data-contact-id="${escapeHtml(c.id)}" aria-label="Chọn liên hệ ${escapeHtml(c.name)}" ${state.contactSelected && state.contactSelected.has(c.id) ? "checked" : ""} />
        </td>
        <td>
          <div class="cell-main">${escapeHtml(c.name)}</div>
          <div class="cell-sub">${escapeHtml(c.contactName || "—")}${c.title ? " &bull; " + escapeHtml(c.title) : ""}</div>
          ${tags ? `<div class="contact-tags">${tags}</div>` : ""}
        </td>
        <td><span class="badge ${meta.cls}">${escapeHtml(meta.label)}</span></td>
        <td>
          <div class="contact-links">
            ${c.phone ? `<a class="contact-link" href="tel:${escapeHtml(telDigits)}">${escapeHtml(c.phone)}</a>` : ""}
            ${c.email ? `<a class="contact-link" href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a>` : ""}
            ${!c.phone && !c.email ? `<span class="text-faint">—</span>` : ""}
          </div>
        </td>
        <td class="fs-12">${escapeHtml(c.address || "—")}</td>
        <td class="td-note">${escapeHtml(c.notes || "—")}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-sm btn-outline contact-view-btn" type="button" data-contact-id="${escapeHtml(c.id)}">Chi tiết</button>
            <button class="btn btn-sm btn-outline contact-edit-btn" type="button" data-contact-id="${escapeHtml(c.id)}">Sửa</button>
            ${
              can("contacts.delete")
                ? `<button class="btn btn-sm btn-soft-danger contact-delete-btn" type="button" data-contact-id="${escapeHtml(c.id)}" aria-label="Xoá liên hệ ${escapeHtml(c.name)}">Xoá</button>`
                : `<button class="btn btn-sm btn-soft-danger contact-delete-btn" type="button" data-contact-id="${escapeHtml(c.id)}" aria-label="Xoá liên hệ ${escapeHtml(c.name)}" disabled title="Chỉ Quản trị được xoá liên hệ">Xoá</button>`
            }
          </div>
        </td>
      </tr>
    `;
  }

  function renderContacts() {
    const all = state.contacts || [];
    const filtered = getFilteredSortedContacts();
    const total = filtered.length;
    const contactPageSize = [10, 20, 50].includes(Number(state.contactPageSize)) ? Number(state.contactPageSize) : 20;
    state.contactPageSize = contactPageSize;
    const contactPages = Math.max(1, Math.ceil(total / contactPageSize));
    state.contactPage = Math.min(Math.max(1, Number(state.contactPage) || 1), contactPages);
    if (!(state.contactSelected instanceof Set)) state.contactSelected = new Set();
    const activeContactIds = new Set(all.map((c) => c.id));
    Array.from(state.contactSelected).forEach((id) => { if (!activeContactIds.has(id)) state.contactSelected.delete(id); });
    const contactPageRows = filtered.slice((state.contactPage - 1) * contactPageSize, state.contactPage * contactPageSize);
    const contactSelCount = state.contactSelected.size;
    const contactAllOnPage = contactPageRows.length > 0 && contactPageRows.every((c) => state.contactSelected.has(c.id));
    const contactSortTh = (key, label) => {
      const active = state.contactSortKey === key;
      const dirLabel = state.contactSortDir === "asc" ? "tăng dần" : "giảm dần";
      const ariaSort = active ? (state.contactSortDir === "asc" ? "ascending" : "descending") : "none";
      return `<th aria-sort="${ariaSort}" scope="col"><button type="button" class="sort-btn${active ? " is-active" : ""}" data-contact-sort="${key}" aria-label="Sắp xếp theo ${escapeHtml(label)}${active ? " (" + dirLabel + "); bấm để đảo chiều" : ""}">${escapeHtml(label)} <span class="sort-ind" aria-hidden="true">${active ? (state.contactSortDir === "asc" ? "▲" : "▼") : "↕"}</span></button></th>`;
    };
    updateContactCount();
    const countFor = (filter) => all.filter((c) => contactMatchesGroup(c, filter)).length;
    const pills = [
      ["all", "Tất cả"],
      ["customer", "Khách hàng"],
      ["transport", "Hãng tàu / Nhà xe"],
      ["service", "Đại lý &amp; Kho"],
      ["internal", "Nội bộ"]
    ];
    const customerCount = countFor("customer");
    const partnerCount = countFor("transport") + countFor("service");
    const contactTools = `
      <div class="table-tools">
        <div class="table-tools-left">
          <label class="cell-sub" for="contactPageSize">Hiển thị</label>
          <select id="contactPageSize" class="search-input table-page-size" aria-label="Số liên hệ mỗi trang">
            ${[10, 20, 50].map((n) => `<option value="${n}" ${n === contactPageSize ? "selected" : ""}>${n}/trang</option>`).join("")}
          </select>
          <span class="cell-sub" id="contactPageInfo" aria-live="polite">Trang ${state.contactPage}/${contactPages} • ${total} liên hệ</span>
        </div>
        <div class="table-tools-right">
          ${contactSelCount ? `<div class="bulk-bar" id="contactBulkBar" role="region" aria-label="Thao tác liên hệ hàng loạt"><span class="cell-sub">Đã chọn <strong class="tabular" id="contactBulkCount">${contactSelCount}</strong> liên hệ</span><button class="btn btn-sm btn-outline" id="btnContactBulkExport" type="button">Xuất Excel đã chọn</button>${can("contacts.delete") ? `<button class="btn btn-sm btn-soft-danger" id="btnContactBulkDelete" type="button">Xoá đã chọn</button>` : `<button class="btn btn-sm btn-soft-danger" id="btnContactBulkDelete" type="button" disabled title="Chỉ Quản trị được xoá liên hệ">Xoá đã chọn</button>`}<button class="btn btn-sm btn-outline" id="btnContactBulkClear" type="button">Bỏ chọn</button></div>` : ""}
          <nav class="table-pager" aria-label="Phân trang liên hệ">
            <button class="btn btn-sm btn-outline" id="contactPrevPage" type="button" aria-label="Trang trước" ${state.contactPage <= 1 ? "disabled" : ""}>‹ Trước</button>
            <span class="cell-sub" aria-hidden="true">${state.contactPage}/${contactPages}</span>
            <button class="btn btn-sm btn-outline" id="contactNextPage" type="button" aria-label="Trang sau" ${state.contactPage >= contactPages ? "disabled" : ""}>Sau ›</button>
          </nav>
        </div>
      </div>`;
    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Danh bạ liên hệ</h2>
          <p class="page-subtitle">Khách hàng, hãng tàu, nhà xe, đại lý hải quan/kho bãi và đầu mối nội bộ — dữ liệu mẫu, thêm/sửa/xoá lưu trong RAM</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-outline" id="btnExportContactsExcel" type="button">Xuất Excel</button>
          <button class="btn btn-outline" id="btnExportContacts" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Xuất CSV</span>
          </button>
          <button class="btn btn-primary" id="btnAddContact" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span>Thêm liên hệ</span>
          </button>
        </div>
      </div>

      <div class="kpi-grid kpi-grid-3 contact-kpi">
        <div class="kpi-card kpi-muted">
          <div class="kpi-label">Tổng liên hệ</div>
          <div class="kpi-value tabular">${all.length}</div>
          <div class="kpi-meta">Toàn bộ nhóm liên hệ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Khách hàng</div>
          <div class="kpi-value tabular">${customerCount}</div>
          <div class="kpi-meta">Đầu mối khách hàng XK/NK</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Đối tác vận tải &amp; dịch vụ</div>
          <div class="kpi-value tabular">${partnerCount}</div>
          <div class="kpi-meta">Hãng tàu, nhà xe, kho bãi, đại lý</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Liên hệ <span class="badge badge-neutral" id="contactResultCount">${filtered.length}/${all.length}</span></div>
          <div class="filter-bar contact-filter-bar">
            <label class="sr-only" for="contactSearchInput">Tìm liên hệ theo tên, người liên hệ, điện thoại, email</label>
            <input type="text" class="search-input" id="contactSearchInput" placeholder="Tìm tên, người liên hệ, điện thoại, email…" value="${escapeHtml(state.contactSearch)}" autocomplete="off" />
            <div class="tab-pills" role="group" aria-label="Lọc theo nhóm liên hệ">
              ${pills
                .map(
                  ([value, label]) =>
                    `<button class="tab-pill contact-filter-btn ${state.contactFilter === value ? "active" : ""}" type="button" data-filter="${value}">${label} (${countFor(value)})</button>`
                )
                .join("")}
            </div>
          </div>
        </div>
        ${contactTools}
        <div class="table-wrap">
          <table class="contact-table">
            <thead>
              <tr>
                <th class="row-select-cell" scope="col"><input type="checkbox" id="contactSelectAll" aria-label="Chọn tất cả liên hệ trên trang này" ${contactAllOnPage ? "checked" : ""} /></th>
                ${contactSortTh("name", "Đối tác / Người liên hệ")}
                ${contactSortTh("group", "Nhóm")}
                ${contactSortTh("contact", "Liên hệ")}
                ${contactSortTh("address", "Khu vực / Địa chỉ")}
                ${contactSortTh("notes", "Ghi chú")}
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${
                contactPageRows.length
                  ? contactPageRows.map(renderContactRow).join("")
                  : `<tr><td colspan="7" class="contact-empty">Không tìm thấy liên hệ phù hợp. <button class="link-btn" id="btnClearContactFilter" type="button">Xoá bộ lọc</button></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindContactEvents() {
    const searchInput = $("#contactSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.contactSearch = e.target.value;
        state.contactPage = 1;
        renderView();
        const inp = $("#contactSearchInput");
        if (inp) {
          inp.focus();
          if (inp.setSelectionRange) inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      });
    }
    $$(".contact-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.contactFilter = btn.dataset.filter;
        state.contactPage = 1;
        renderView();
      });
    });
    $$(".contact-view-btn").forEach((btn) => btn.addEventListener("click", () => openContactDetail(btn.dataset.contactId)));
    $$(".contact-edit-btn").forEach((btn) => btn.addEventListener("click", () => openContactForm(btn.dataset.contactId)));
    $$(".contact-delete-btn").forEach((btn) => btn.addEventListener("click", () => deleteContact(btn.dataset.contactId)));
    const addBtn = $("#btnAddContact");
    if (addBtn) addBtn.addEventListener("click", () => openContactForm(null));
    const exportBtn = $("#btnExportContacts");
    if (exportBtn) exportBtn.addEventListener("click", exportContactsCsv);
    const exportExcelBtn = $("#btnExportContactsExcel");
    if (exportExcelBtn) exportExcelBtn.addEventListener("click", exportContactsExcel);
    $$("[data-contact-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.contactSort;
        if (!CONTACT_SORT_DEFS[key]) return;
        if (state.contactSortKey === key) state.contactSortDir = state.contactSortDir === "asc" ? "desc" : "asc";
        else { state.contactSortKey = key; state.contactSortDir = "asc"; }
        state.contactPage = 1;
        renderView();
        const again = document.querySelector(`[data-contact-sort="${key}"]`);
        if (again && again.focus) again.focus();
      });
    });
    const contactPageSizeSel = $("#contactPageSize");
    if (contactPageSizeSel) contactPageSizeSel.addEventListener("change", () => {
      state.contactPageSize = Number(contactPageSizeSel.value) || 20;
      state.contactPage = 1;
      renderView();
    });
    const contactPrevPage = $("#contactPrevPage");
    if (contactPrevPage) contactPrevPage.addEventListener("click", () => { if (state.contactPage > 1) { state.contactPage -= 1; renderView(); } });
    const contactNextPage = $("#contactNextPage");
    if (contactNextPage) contactNextPage.addEventListener("click", () => { state.contactPage += 1; renderView(); });
    const contactSelectAll = $("#contactSelectAll");
    if (contactSelectAll) {
      if (!(state.contactSelected instanceof Set)) state.contactSelected = new Set();
      const cps = [10, 20, 50].includes(Number(state.contactPageSize)) ? Number(state.contactPageSize) : 20;
      const pageRows = getFilteredSortedContacts().slice((state.contactPage - 1) * cps, state.contactPage * cps);
      if (pageRows.some((c) => state.contactSelected.has(c.id)) && !pageRows.every((c) => state.contactSelected.has(c.id))) contactSelectAll.indeterminate = true;
      contactSelectAll.addEventListener("change", () => {
        if (contactSelectAll.checked) pageRows.forEach((c) => state.contactSelected.add(c.id));
        else pageRows.forEach((c) => state.contactSelected.delete(c.id));
        renderView();
      });
    }
    $$(".contact-select").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.contactId;
        if (!id) return;
        if (!(state.contactSelected instanceof Set)) state.contactSelected = new Set();
        if (cb.checked) state.contactSelected.add(id); else state.contactSelected.delete(id);
        renderView();
      });
    });
    const contactBulkExport = $("#btnContactBulkExport");
    if (contactBulkExport) contactBulkExport.addEventListener("click", exportSelectedContactsExcel);
    const contactBulkDelete = $("#btnContactBulkDelete");
    if (contactBulkDelete) contactBulkDelete.addEventListener("click", bulkDeleteSelectedContacts);
    const contactBulkClear = $("#btnContactBulkClear");
    if (contactBulkClear) contactBulkClear.addEventListener("click", () => { state.contactSelected = new Set(); renderView(); });
    const clearBtn = $("#btnClearContactFilter");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.contactSearch = "";
        state.contactFilter = "all";
        state.contactPage = 1;
        renderView();
      });
    }
  }

  function openContactForm(contactId) {
    if (!requirePermission("contacts.edit", contactId ? "sửa liên hệ" : "thêm liên hệ")) return;
    const c = contactId ? (state.contacts || []).find((x) => x.id === contactId) : null;
    const editing = !!c;
    const body = `
      <form id="contactForm" class="contact-form" novalidate>
        <div class="form-row">
          <label for="cfName">Tên công ty / cá nhân <span class="req">*</span></label>
          <input id="cfName" type="text" class="form-input" value="${escapeHtml(c ? c.name : "")}" maxlength="120" required />
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="cfGroup">Nhóm liên hệ</label>
            <select id="cfGroup" class="form-input">
              ${CONTACT_FORM_GROUPS.map(([v, label]) => `<option value="${v}" ${c && c.group === v ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="cfTitle">Chức danh</label>
            <input id="cfTitle" type="text" class="form-input" value="${escapeHtml(c ? c.title || "" : "")}" maxlength="80" />
          </div>
        </div>
        <div class="form-row">
          <label for="cfContactName">Người liên hệ</label>
          <input id="cfContactName" type="text" class="form-input" value="${escapeHtml(c ? c.contactName || "" : "")}" maxlength="80" />
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="cfPhone">Điện thoại</label>
            <input id="cfPhone" type="text" class="form-input" value="${escapeHtml(c ? c.phone || "" : "")}" maxlength="40" />
          </div>
          <div>
            <label for="cfEmail">Email</label>
            <input id="cfEmail" type="email" class="form-input" value="${escapeHtml(c ? c.email || "" : "")}" maxlength="120" />
          </div>
        </div>
        <div class="form-row form-row-2">
          <div>
            <label for="cfZalo">Zalo (tuỳ chọn)</label>
            <input id="cfZalo" type="text" class="form-input" value="${escapeHtml(c ? c.zalo || "" : "")}" maxlength="40" />
          </div>
          <div>
            <label for="cfAddress">Khu vực / Địa chỉ</label>
            <input id="cfAddress" type="text" class="form-input" value="${escapeHtml(c ? c.address || "" : "")}" maxlength="120" />
          </div>
        </div>
        <div class="form-row">
          <label for="cfTags">Thẻ (cách nhau bằng dấu phẩy)</label>
          <input id="cfTags" type="text" class="form-input" value="${escapeHtml(c && c.tags ? c.tags.join(", ") : "")}" maxlength="120" />
        </div>
        <div class="form-row">
          <label for="cfNotes">Ghi chú</label>
          <textarea id="cfNotes" class="form-input" rows="3" maxlength="400">${escapeHtml(c ? c.notes || "" : "")}</textarea>
        </div>
        <div class="form-error" id="cfError" role="alert" hidden></div>
        <div class="upload-note">Liên hệ chỉ lưu trong RAM trình duyệt (tải lại trang sẽ mất); bản mô phỏng.</div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Lưu</button>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" type="button" id="btnCancelContact">Huỷ</button>
      <button class="btn btn-primary" type="button" id="btnSaveContact">${editing ? "Lưu thay đổi" : "Thêm liên hệ"}</button>
    `;
    openModal(editing ? `Sửa liên hệ: ${c.name}` : "Thêm liên hệ mới", editing ? `Mã ${c.id}` : "Liên hệ mới • dữ liệu mẫu, lưu RAM", body, footer);
    setFormBaseline($("#contactForm"));
    const cancelBtn = $("#btnCancelContact");
    if (cancelBtn) cancelBtn.addEventListener("click", requestCloseModal);
    const saveBtn = $("#btnSaveContact");
    if (saveBtn) saveBtn.addEventListener("click", () => saveContact(contactId));
    const form = $("#contactForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        saveContact(contactId);
      });
    }
    const first = $("#cfName");
    if (first) first.focus();
  }

  function saveContact(contactId) {
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };
    const name = val("cfName");
    const phone = val("cfPhone");
    const email = val("cfEmail");
    const errEl = document.getElementById("cfError");
    const fail = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
      return false;
    };
    if (!name) return fail("Vui lòng nhập tên công ty / cá nhân.");
    if (!phone && !email) return fail("Cần nhập ít nhất một cách liên hệ: điện thoại hoặc email.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Email không đúng định dạng.");
    const payload = {
      name,
      group: val("cfGroup") || "customer",
      contactName: val("cfContactName"),
      title: val("cfTitle"),
      phone,
      email,
      zalo: val("cfZalo"),
      address: val("cfAddress"),
      tags: val("cfTags")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8),
      notes: val("cfNotes"),
      updatedAt: nowDateLabel()
    };
    if (contactId) {
      const idx = state.contacts.findIndex((x) => x.id === contactId);
      if (idx < 0) {
        closeModal();
        return false;
      }
      state.contacts[idx] = Object.assign({}, state.contacts[idx], payload);
      closeModal();
      renderView();
      showToast(`Đã cập nhật liên hệ <strong>${escapeHtml(name)}</strong> (lưu trong RAM).`, "success");
    } else {
      state.contacts.unshift(Object.assign({ id: "ct-" + state.nextContactId++, relatedShipments: [] }, payload));
      closeModal();
      state.contactFilter = "all";
      state.contactSearch = "";
      renderView();
      showToast(`Đã thêm liên hệ <strong>${escapeHtml(name)}</strong> vào danh bạ (lưu trong RAM, mô phỏng).`, "success");
    }
    return true;
  }

  function deleteContact(id) {
    if (!requirePermission("contacts.delete", "xoá liên hệ")) return;
    const idx = state.contacts.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const contact = state.contacts[idx];
    confirmAction({
      title: "Xoá liên hệ",
      message: `Xoá liên hệ <strong>${escapeHtml(contact.name)}</strong> khỏi danh bạ? Có thể hoàn tác ngay sau khi xoá.`,
      confirmLabel: "Xoá liên hệ",
      danger: true,
      onConfirm: () => {
        const at = state.contacts.findIndex((c) => c.id === id);
        if (at < 0) return;
        const [removed] = state.contacts.splice(at, 1);
        const binId = pushRecycleBin({ type: "contact", index: at, data: removed, label: `liên hệ ${removed.name}` });
        renderView();
        updateContactCount();
        showUndoToast(`Đã xoá liên hệ <strong>${escapeHtml(removed.name)}</strong> khỏi danh bạ (chỉ trong RAM).`, binId, "info");
      }
    });
  }

  function openContactDetail(id) {
    const c = (state.contacts || []).find((x) => x.id === id);
    if (!c) return;
    const meta = CONTACT_GROUP_META[c.group] || { label: c.group || "Khác", cls: "badge-neutral" };
    const telDigits = String(c.phone || "").replace(/[^\d+]/g, "");
    const rows = [
      ["Nhóm", `<span class="badge ${meta.cls}">${escapeHtml(meta.label)}</span>`],
      ["Người liên hệ", `${escapeHtml(c.contactName || "—")}${c.title ? " &bull; " + escapeHtml(c.title) : ""}`],
      ["Điện thoại", c.phone ? `<a class="contact-link" href="tel:${escapeHtml(telDigits)}">${escapeHtml(c.phone)}</a>` : "—"],
      ["Email", c.email ? `<a class="contact-link" href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a>` : "—"],
      ["Zalo", escapeHtml(c.zalo || "—")],
      ["Khu vực / Địa chỉ", escapeHtml(c.address || "—")],
      ["Thẻ", (c.tags || []).map((t) => `<span class="contact-tag">${escapeHtml(t)}</span>`).join(" ") || "—"],
      ["Lô hàng liên quan", (c.relatedShipments || []).map((s) => `<span class="mono">${escapeHtml(s)}</span>`).join(", ") || "—"],
      ["Ghi chú", escapeHtml(c.notes || "—")],
      ["Cập nhật", escapeHtml(c.updatedAt || "—")]
    ];
    const body = `<div class="contact-detail">${rows
      .map(([k, v]) => `<div class="contact-detail-row"><div class="contact-detail-label">${k}</div><div class="contact-detail-value">${v}</div></div>`)
      .join("")}</div>`;
    openModal(`Chi tiết liên hệ: ${c.name}`, `Mã ${c.id}`, body, `<button class="btn btn-outline" type="button" onclick="window.__closeModal()">Đóng</button>`);
  }

  function buildContactExportRows(rows) {
    const header = ["Mã", "Tên", "Nhóm", "Người liên hệ", "Chức danh", "Điện thoại", "Email", "Zalo", "Địa chỉ", "Thẻ", "Ghi chú", "Cập nhật"];
    const data = rows.map((c) => {
      const meta = CONTACT_GROUP_META[c.group] || { label: c.group || "" };
      return [c.id, c.name, meta.label, c.contactName, c.title, c.phone, c.email, c.zalo, c.address, (c.tags || []).join("; "), c.notes, c.updatedAt];
    });
    return { header, rows: data };
  }

  function exportContactsCsv() {
    const rows = state.contacts || [];
    if (!rows.length) {
      showToast("Danh bạ trống, không có gì để xuất.", "info");
      return;
    }
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const table = buildContactExportRows(rows);
    const lines = [table.header.map(esc).join(",")].concat(table.rows.map((r) => r.map(esc).join(",")));
    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "danh-ba-lien-he.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Đã xuất ${rows.length} liên hệ ra tệp CSV (tải về máy).`, "success");
  }

  function exportContactsExcel() {
    const rows = getFilteredSortedContacts();
    if (!rows.length) {
      showToast("Không có liên hệ phù hợp để xuất Excel.", "info");
      return;
    }
    downloadExcelWorkbook("danh-ba-lien-he.xls", "Danh bạ", buildContactExportRows(rows));
    showToast(`Đã xuất ${rows.length} liên hệ ra tệp Excel (.xls, dữ liệu RAM).`, "success");
  }

  function exportSelectedContactsExcel() {
    const ids = state.contactSelected instanceof Set ? state.contactSelected : new Set();
    const rows = (state.contacts || []).filter((c) => ids.has(c.id));
    if (!rows.length) {
      showToast("Chưa chọn liên hệ nào để xuất Excel.", "info");
      return;
    }
    downloadExcelWorkbook("danh-ba-da-chon.xls", "Liên hệ đã chọn", buildContactExportRows(rows));
    showToast(`Đã xuất ${rows.length} liên hệ đã chọn ra tệp Excel (.xls).`, "success");
  }

  function bulkDeleteSelectedContacts() {
    if (!requirePermission("contacts.delete", "xoá liên hệ")) return;
    if (!(state.contactSelected instanceof Set)) state.contactSelected = new Set();
    const ids = Array.from(state.contactSelected).filter((id) => (state.contacts || []).some((c) => c.id === id));
    if (!ids.length) {
      showToast("Chưa chọn liên hệ nào.", "info");
      return;
    }
    confirmAction({
      title: "Xoá các liên hệ đã chọn",
      message: `Bạn có chắc muốn xoá <strong>${ids.length}</strong> liên hệ đã chọn khỏi danh bạ? Có thể hoàn tác ngay sau khi xoá.`,
      confirmLabel: "Xoá đã chọn",
      danger: true,
      onConfirm: () => {
        const picked = (state.contacts || []).map((c, i) => ({ c, i })).filter((x) => ids.includes(x.c.id)).sort((a, b) => b.i - a.i);
        const items = [];
        picked.forEach(({ c }) => {
          const idx = state.contacts.findIndex((x) => x.id === c.id);
          if (idx < 0) return;
          const [removed] = state.contacts.splice(idx, 1);
          items.push({ index: idx, data: removed });
        });
        state.contactSelected = new Set();
        const binId = pushRecycleBin({ type: "contactBatch", items, label: `${items.length} liên hệ đã chọn` });
        renderView();
        updateContactCount();
        showUndoToast(`Đã xoá <strong>${items.length}</strong> liên hệ đã chọn khỏi danh bạ (chỉ trong RAM).`, binId, "info");
      }
    });
  }

  // ==========================================================================
  // VIEW 5: POD / CONTAINER / WAREHOUSE VISUAL CHECKS & CLAIMS
  // ==========================================================================
  function renderVisionClaims() {
    const filtered = DATA.claimsList.filter((c) => (state.claimFilter === "all" ? true : c.status === state.claimFilter));

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">POD, Container/Seal &amp; Quản lý Claims</h2>
          <p class="page-subtitle">Tự động đọc phiếu giao nhận POD ký tay, quét số Container/Seal tại cổng cảng và mở phiếu khiếu nại khi phát hiện thiếu/móp hàng</p>
        </div>
        <button class="btn btn-primary" id="btnRescanVision">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
          <span>Quét lại ảnh POD &amp; Camera kho</span>
        </button>
      </div>

      <div class="grid-3 vision-grid">
        ${DATA.visionFeeds
          .map(
            (v) => `
          <div class="card vision-card">
            <div class="vision-card-head">
              <strong>${v.name}</strong>
              ${v.status === "alert" ? `<span class="badge badge-danger">Phát hiện lỗi</span>` : `<span class="badge badge-success">Khớp 100%</span>`}
            </div>
            <div class="camera-frame">
              <div class="camera-grid-overlay"></div>
              <div class="camera-rec"><span class="rec-dot"></span> MÔ PHỎNG &bull; OCR + DETECT</div>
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
            <div class="vision-metrics">
              <span><strong>${v.metricLeft}</strong></span>
              <span class="${v.status === "alert" ? "text-danger" : "text-success"} fw-700">${v.metricRight}</span>
            </div>
            <div class="cell-sub ${v.status === "alert" ? "text-danger fw-600" : ""}">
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
                  <td class="mono fw-700">${c.id}</td>
                  <td>
                    <div class="fw-600">${c.shipment}</div>
                    <div class="cell-sub">${c.date}</div>
                  </td>
                  <td class="fw-600">${c.vendor}</td>
                  <td>${statusBadge(c.severity, c.type)}</td>
                  <td class="td-note">${c.desc}</td>
                  <td class="tabular fw-700 text-danger">${c.valueM}</td>
                  <td>${statusBadge(c.status, c.status === "open" ? "Cần xử lý gấp" : c.status === "in_progress" ? "Đang khiếu nại" : "Đã chốt đền bù")}</td>
                  <td>
                    ${
                      c.status !== "closed"
                        ? `<button class="btn btn-sm btn-outline close-claim-btn" data-claim-id="${c.id}">Đóng Claim</button>`
                        : `<span class="text-success fs-12 fw-600">Hoàn tất</span>`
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
      showToast("Đang quét (mô phỏng) 41 ảnh POD Zalo &amp; 3 camera cửa xuất kho...", "info");
      setTimeout(() => {
        showToast("Quét mô phỏng hoàn tất: 40/41 POD khớp 100%, số Container SITU 904218-4 &amp; Seal HQ-889201 hợp lệ.", "success");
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
  // VIEW 6: AUTOMATION WORKFLOWS
  // ==========================================================================
  function renderWorkflows() {
    const activeCount = DATA.workflows.filter((w) => w.active).length;
    const totalRuns = DATA.workflows.reduce((s, w) => s + w.runsToday, 0);

    return `
      <div class="page-header">
        <div>
          <h2 class="page-title">Quy trình tự động hóa Logistics &amp; XNK</h2>
          <p class="page-subtitle">Quản trị tập trung các quy trình kết nối Email Chứng từ, Zalo Ops/Tài xế, Tracking Hãng tàu và Kế toán Cước 24/7 (bản mô phỏng)</p>
        </div>
        <div class="header-badges">
          <span class="badge badge-success">${activeCount}/${DATA.workflows.length} Workflows đang bật</span>
          <span class="badge badge-info" id="wfRunsBadge">${totalRuns} lượt chạy hôm nay</span>
        </div>
      </div>

      ${DATA.workflows
        .map(
          (wf) => `
        <div class="wf-card">
          <div class="wf-header">
            <div>
              <div class="wf-meta-row">
                <span class="badge badge-info">${wf.category}</span>
                <span class="badge badge-neutral">Tiết kiệm: ${wf.timeSaved}</span>
                <span class="cell-sub">Hôm nay: <strong>${wf.runsToday}</strong> lượt</span>
              </div>
              <div class="wf-name">${wf.name}</div>
              <div class="wf-trigger"><strong>Trigger:</strong> ${wf.trigger}</div>
            </div>
            <div class="wf-controls">
              <label class="switch" title="${can("workflow.toggle") ? "Bật / Tắt Workflow" : "Chỉ Quản trị được bật/tắt workflow"}">
                <input type="checkbox" class="wf-toggle" data-wf-id="${wf.id}" aria-label="Bật/tắt quy trình ${wf.name}" ${wf.active ? "checked" : ""} ${can("workflow.toggle") ? "" : "disabled"}/>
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
                <div class="wf-node-step">Bước ${idx + 1}</div>
                <div class="wf-node-title">${n.label}</div>
                <div class="wf-node-sub">${n.sub}</div>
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
        if (!requirePermission("workflow.toggle", "bật/tắt workflow")) {
          chk.checked = wf.active;
          return;
        }
        wf.active = chk.checked;
        updateActiveAgentsCounter();
        showToast(`${wf.active ? "Đã BẬT" : "Đã TẠM DỪNG"} workflow: <strong>${wf.category}</strong>`, wf.active ? "success" : "info");
        if (state.currentView === "workflows") renderView();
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
    consoleEl.innerHTML = `<div class="wf-log-line muted">&gt; Khởi chạy mô phỏng Pipeline: ${wf.name}...</div>`;

    btn.disabled = true;
    btn.classList.add("is-busy");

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
            btn.classList.remove("is-busy");
            const doneLine = document.createElement("div");
            doneLine.className = "wf-log-line ok";
            doneLine.innerHTML = `<strong>Pipeline hoàn tất trong 2.3 giây (Tiết kiệm ${wf.timeSaved}).</strong>`;
            consoleEl.appendChild(doneLine);
            showToast(`Chạy thử thành công: <strong>${wf.category}</strong> (mô phỏng)`, "success");
            if (state.currentView === "workflows") {
              const runsBadge = $("#wfRunsBadge");
              if (runsBadge) runsBadge.textContent = `${DATA.workflows.reduce((s, w) => s + w.runsToday, 0)} lượt chạy hôm nay`;
            }
          }
        }, 460);
      }, idx * 600);
    });
  }

  // ==========================================================================
  // LIVE SIMULATION
  // ==========================================================================
  function runLiveSimulation() {
    if (state.simRunning) return;
    state.simRunning = true;
    const btn = $("#btnRunLiveSim");
    btn.innerHTML = `<span>Đang chạy mô phỏng...</span>`;

    const steps = [
      { delay: 350, agent: "Chứng từ Email", text: "Nhận 4 bộ chứng từ PDF từ khách hàng xuất khẩu → Đang chạy đối chiếu chéo Invoice/PL/BL (mô phỏng).", type: "info" },
      { delay: 1500, agent: "Theo dõi DEM/DET", text: "Xác nhận xe Minh Phát (15C-339.12) đã Gate-out 3 cont lô IMP-261202 → Tiết kiệm 34 Triệu phí lưu bãi!", type: "success" },
      { delay: 2700, agent: "Kiểm toán cước", text: "Phát hiện trùng phụ phí CIC trên Debit Note #089 → Đã tự động giữ lệnh chi 42,8 Triệu VNĐ.", type: "warning" },
      { delay: 3900, agent: "Pre-Alert CSKH", text: "Cập nhật OTIF toàn hệ thống (+0.3%) &amp; soạn 6 email Pre-Alert kèm Tracking Link cho khách hàng (mô phỏng).", type: "success" }
    ];

    steps.forEach((st, idx) => {
      setTimeout(() => {
        DATA.liveActivityFeed.unshift({ time: "Vừa xong", agent: st.agent, text: st.text, type: st.type });
        showToast(`<strong>${st.agent}:</strong> ${st.text}`, st.type === "warning" ? "info" : st.type);

        if (idx === 1) {
          const o = getOps();
          o.aiSavedMoneyM = Number((o.aiSavedMoneyM + 34).toFixed(1));
          o.aiSavedHours += 6;
        }
        if (state.currentView === "dashboard") renderView();

        if (idx === steps.length - 1) {
          state.simRunning = false;
          btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>Chạy mô phỏng</span>`;
        }
      }, st.delay);
    });
  }

  // ==========================================================================
  // MODALS: CSKH DELAY EMAIL / DEM-DET MEMO / CARRIER SLA WARNING
  // ==========================================================================
  function openDelayCustomerEmail() {
    openModal(
      "Email soạn sẵn: Thông báo Roll tàu & Phương án xử lý",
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
      <button class="btn btn-primary" onclick="window.__sendSuccess('[Mô phỏng] Đã gửi Email cập nhật lịch tàu &amp; phương án xử lý tới VinaTech.')">Mô phỏng gửi khách hàng</button>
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
      <button class="btn btn-primary" onclick="window.__sendSuccess('[Mô phỏng] Đã bắn Lệnh ưu tiên giải phóng 3 container tới nhóm Zalo Ops Hải Phòng &amp; Nhà xe Minh Phát.')">Mô phỏng bắn Zalo Ops</button>
      `
    );
  }

  function openCarrierSlaEmail(c) {
    openModal(
      `Email soạn sẵn: Đánh giá & Nhắc nhở SLA đối tác`,
      `Gửi tới: ${c.name} (${c.email}) • Điểm đánh giá: ${c.aiScore}/100`,
      `
      <div class="letter-paper">CHỦ ĐỀ: BÁO CÁO ĐÁNH GIÁ CHẤT LƯỢNG DỊCH VỤ (SLA REVIEW) THÁNG 12/2026

Kính gửi Anh/Chị ${c.contactName} — ${c.name},

Hệ thống quản trị chất lượng đối tác LogiAI xin gửi báo cáo chỉ số vận hành của Quý đối tác trong 30 ngày qua:
- Tổng sản lượng đã thực hiện: ${c.totalTrips} chuyến/lô (${formatMoneyM(c.monthlySpendM)}).
- Tỷ lệ giao đúng hẹn (OTIF): ${c.otifScore}% (Thấp hơn cam kết SLA 90%).
- Điểm đánh giá tổng hợp: ${c.aiScore}/100 | Khiếu nại đang mở: ${c.openClaims} vụ việc.

ĐỀ NGHỊ PHỐI HỢP KHẮC PHỤC:
1. Rà soát nguyên nhân trễ lịch / thiếu chứng từ POD bản gốc trong tuần 48–49.
2. Cam kết kế hoạch khắc phục &amp; nâng OTIF trở lại ngưỡng >= 90% trong 2 tuần tới trước kỳ phân bổ sản lượng Quý I/2027.

Rất mong nhận được phản hồi và lịch họp trực tuyến từ Quý đối tác.

Trân trọng,
Ban Quản lý Chuỗi cung ứng — LogiAI Logistics</div>
      `,
      `
      <button class="btn btn-outline" onclick="window.__copyModalLetter()">Sao chép Email</button>
      <button class="btn btn-primary" onclick="window.__sendSuccess('[Mô phỏng] Đã gửi Email báo cáo SLA tới ${c.name} (${c.email}).')">Mô phỏng gửi đối tác</button>
      `
    );
  }

  function openModal(title, sub, bodyHtml, footerHtml) {
    const currentModal = $("#actionModal");
    if (currentModal && !currentModal.classList.contains("open")) modalReturnFocus = document.activeElement;
    $("#modalTitle").textContent = title;
    $("#modalSub").textContent = sub;
    $("#modalBody").innerHTML = bodyHtml;
    $("#modalFooter").innerHTML = `<span class="modal-sim-note">Bản mô phỏng — nội dung chỉ hiển thị/lưu trong RAM, không gửi email/Zalo thật.</span>${footerHtml}`;
    const modal = $("#actionModal");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    applyLanguageToDom(modal);
    const closeBtn = $("#closeModalBtn");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    const modal = $("#actionModal");
    if (!modal) return;
    const wasOpen = modal.classList.contains("open");
    const body = $("#modalBody");
    if (formBaseline && formBaseline.node && body && body.contains(formBaseline.node)) clearFormBaseline();
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    if (wasOpen && modalReturnFocus && document.body && document.body.contains(modalReturnFocus)) {
      try { modalReturnFocus.focus(); } catch (err) {}
    }
    modalReturnFocus = null;
  }

  window.__copyModalLetter = function () {
    const paper = document.querySelector("#modalBody .letter-paper");
    if (paper && navigator.clipboard) {
      navigator.clipboard.writeText(paper.textContent);
      showToast("Đã sao chép toàn bộ nội dung vào clipboard!", "success");
    }
  };

  window.__closeDocPreview = closeModal;
  window.__closeModal = closeModal;

  window.__sendSuccess = function (msg) {
    closeModal();
    showToast(msg, "success");
    DATA.liveActivityFeed.unshift({ time: "Vừa xong", agent: "Hệ thống", text: msg, type: "success" });
    if (state.currentView === "dashboard") renderView();
  };

  // ==========================================================================
  // FLOATING LOGIAI ASSISTANT
  // ==========================================================================
  function toggleCopilot(forceOpen) {
    const win = $("#copilotWindow");
    if (typeof forceOpen === "boolean") win.classList.toggle("open", forceOpen);
    else win.classList.toggle("open");
    const isOpen = win.classList.contains("open");
    win.setAttribute("aria-hidden", isOpen ? "false" : "true");
    const fab = $("#copilotFab");
    if (fab) fab.setAttribute("aria-expanded", isOpen ? "true" : "false");
    const topBtn = $("#btnOpenCopilotTop");
    if (topBtn) topBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen) $("#copilotInput").focus();
  }

  function renderCopilotMessages() {
    const box = $("#copilotMessages");
    box.innerHTML = state.copilotMessages.map((m) => `<div class="chat-msg ${m.role}">${m.html}</div>`).join("");
    box.scrollTop = box.scrollHeight;
  }

  function handleCopilotQuery(question) {
    state.copilotMessages.push({ role: "user", html: escapeHtml(question) });
    renderCopilotMessages();

    state.copilotMessages.push({ role: "ai", html: `<em class="text-muted">LogiAI đang truy xuất dữ liệu Tracking, DEM/DET &amp; Debit Note...</em>` });
    renderCopilotMessages();

    setTimeout(() => {
      state.copilotMessages.pop();
      state.copilotMessages.push({ role: "ai", html: generateCopilotReply(question) });
      renderCopilotMessages();
    }, 620);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function generateCopilotReply(q) {
    const lower = q.toLowerCase();
    const o = getOps();

    if (lower.includes("dem") || lower.includes("det") || lower.includes("roll") || lower.includes("rủi ro")) {
      return `<strong>Cảnh báo Khẩn về DEM/DET &amp; Roll tàu hôm nay:</strong><br/><br/>
        <strong>1. Roll tàu (+48h):</strong> Lô <strong>SHP-261201</strong> (2×40'HC đi Los Angeles — Maersk) dời ETD sang 14/12, nguy cơ phạt trễ slot Amazon 1.800 USD.<br/>
        <strong>2. Sắp hết free time DEM/DET:</strong> 3 cont lô <strong>IMP-261202</strong> tại Cảng Nam Đình Vũ chỉ còn <strong>36 giờ</strong> miễn phí lưu bãi (nguy cơ phạt 34 Triệu).<br/>
        <strong>3. Chứng từ sát cut-off:</strong> Lô <strong>SHP-261204</strong> (Hamburg) lệch 120 kg Gross Weight &amp; sai mã HS Code trước 16:00 chiều nay.`;
    }

    if (lower.includes("nhà vận chuyển") || lower.includes("hãng tàu") || lower.includes("yếu nhất") || lower.includes("xếp hạng")) {
      const sorted = [...DATA.carriers].sort((a, b) => a.aiScore - b.aiScore);
      const w1 = sorted[0];
      const w2 = sorted[1];
      const best = sorted[sorted.length - 1];
      return `<strong>Xếp hạng đối tác vận tải tháng 12:</strong><br/><br/>
        <strong>2 đối tác cần cảnh báo SLA:</strong><br/>
        1. <strong>${w1.name}</strong> (${w1.aiScore}/100): OTIF chỉ ${w1.otifScore}%, đang tồn ${w1.openClaims} phiếu Claim &amp; thiếu POD.<br/>
        2. <strong>${w2.name}</strong> (${w2.aiScore}/100): Tỷ lệ Roll tàu tại Singapore tăng, OTIF giảm còn ${w2.otifScore}%.<br/><br/>
        <strong>Xuất sắc nhất:</strong> <strong>${best.name}</strong> (${best.aiScore}/100, OTIF ${best.otifScore}%, 0 Claim).`;
    }

    if (lower.includes("debit") || lower.includes("cước") || lower.includes("sai lệch") || lower.includes("tiền")) {
      const totalDiff = DATA.debitNotes.reduce((s, r) => s + r.discrepancyM, 0);
      return `<strong>Tổng hợp Sai lệch Debit Note cần đòi lại tuần này:</strong><br/><br/>
        • Tổng tiền phát hiện tính thừa / tạm giữ: <strong class="text-danger">${formatMoneyM(totalDiff)}</strong>.<br/>
        • <strong>DN-2026-089 (CMA CGM):</strong> Đề nghị 486,5 Tr → xác nhận <strong>443,7 Tr</strong> (chênh <strong>42,8 Tr</strong> do trùng CIC &amp; tính nhầm Free Time DEM).<br/>
        • <strong>DN-2026-092 (Hoàng Long):</strong> Đề nghị 164,0 Tr → xác nhận <strong>148,5 Tr</strong> (giảm <strong>15,5 Tr</strong> phí chờ xe không hợp lệ &amp; tạm giữ Claim).`;
    }

    if (lower.includes("email") || lower.includes("soạn") || lower.includes("thông báo")) {
      setTimeout(() => openDelayCustomerEmail(), 400);
      return `Đã lấy dữ liệu lô <strong>SHP-261201</strong> và soạn sẵn <strong>email thông báo roll tàu kèm 2 phương án xử lý</strong> gửi khách hàng VinaTech.<br/><br/>Cửa sổ xem trước email đang mở trên màn hình — bản mô phỏng, chưa gửi thật.`;
    }

    return `Dữ liệu thời gian thực mảng <strong>${o.shortName}</strong>:<br/>
      • Tổng lô hàng đang vận hành: <strong>${o.activeShipments} lô</strong> (OTIF: <strong>${o.otifRate}%</strong>).<br/>
      • Rủi ro DEM/DET đang theo dõi: <strong>${formatMoneyM(o.demDetRiskM)}</strong>.<br/>
      • Tự động hóa đã giúp tiết kiệm <strong>${formatMoneyM(o.aiSavedMoneyM)}</strong> &amp; <strong>${o.aiSavedHours} giờ công</strong>.<br/><br/>
      Anh/chị có thể bấm các nút gợi ý phía dưới để hỏi nhanh về <em>DEM/DET, Xếp hạng Nhà vận chuyển, Sai lệch Debit Note</em> hoặc <em>Soạn email báo trễ tàu</em>!`;
  }

  document.addEventListener("DOMContentLoaded", init);
})();
