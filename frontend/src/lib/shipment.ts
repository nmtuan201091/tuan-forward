import { t } from "./i18n";

export const STAGE_ORDER = ["new", "booking", "docs", "customs", "transit", "delivered", "billed", "closed"] as const;

export const STAGE_LABELS: Record<string, string> = {
  new: "Mới tạo",
  booking: "Booking",
  docs: "Chuẩn bị chứng từ",
  customs: "Hải quan",
  transit: "Đang vận chuyển",
  delivered: "Đã giao hàng",
  billed: "Đã xuất hoá đơn",
  closed: "Đã đóng lô",
};

const STAGE_LABELS_EN: Record<string, string> = {
  new: "New",
  booking: "Booking",
  docs: "Preparing documents",
  customs: "Customs",
  transit: "In transit",
  delivered: "Delivered",
  billed: "Invoiced",
  closed: "Closed",
};

export const STAGE_OPTIONS = STAGE_ORDER.map((id) => ({ id, label: STAGE_LABELS[id] }));

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ? t(STAGE_LABELS[stage], STAGE_LABELS_EN[stage]) : stage;
}

export function stageIndex(stage: string): number {
  return STAGE_ORDER.indexOf(stage as (typeof STAGE_ORDER)[number]);
}

export function stageBadgeClass(stage: string): string {
  switch (stage) {
    case "new":
    case "closed":
      return "badge-neutral";
    case "booking":
    case "docs":
    case "transit":
      return "badge-info";
    case "customs":
      return "badge-warning";
    case "delivered":
    case "billed":
      return "badge-success";
    default:
      return "badge-neutral";
  }
}

export function queueBadgeClass(status: string): string {
  switch (status) {
    case "critical":
      return "badge-danger";
    case "warning":
      return "badge-warning";
    case "on_track":
      return "badge-success";
    case "done":
      return "badge-neutral";
    default:
      return "badge-neutral";
  }
}

export function riskBadgeClass(severity: string): string {
  if (severity === "high") return "badge-danger";
  if (severity === "medium") return "badge-warning";
  return "badge-neutral";
}

export const CONTACT_GROUPS: { id: string; label: string; labelEn: string }[] = [
  { id: "customer", label: "Khách hàng", labelEn: "Customer" },
  { id: "carrier", label: "Hãng tàu", labelEn: "Shipping line" },
  { id: "trucking", label: "Nhà xe / Vận tải", labelEn: "Trucking / Transport" },
  { id: "logistics", label: "Đại lý / Kho", labelEn: "Agent / Warehouse" },
  { id: "internal", label: "Nội bộ", labelEn: "Internal" },
];

export function contactGroupLabel(group: string): string {
  const found = CONTACT_GROUPS.find((g) => g.id === group);
  return found ? t(found.label, found.labelEn) : group;
}

export const CLAIM_STATUS_LABELS: Record<string, string> = {
  open: "Mở",
  in_progress: "Đang xử lý",
  closed: "Đã đóng",
};

export function claimStatusLabel(status: string): string {
  switch (status) {
    case "open":
      return t("Mở", "Open");
    case "in_progress":
      return t("Đang xử lý", "In progress");
    case "closed":
      return t("Đã đóng", "Closed");
    default:
      return status;
  }
}

export function claimBadgeClass(status: string): string {
  if (status === "closed") return "badge-success";
  if (status === "in_progress") return "badge-warning";
  return "badge-danger";
}

export const MODE_OPTIONS = ["FCL", "LCL"] as const;
export const CONTAINER_TYPES = ["20DC", "40DC", "40HC", "45HC", "20RF", "40RF", "20OT", "40OT", "20FR", "40FR"] as const;
export const SERVICE_OPTIONS = ["FCL", "LCL", "Trucking nội địa", "Kho bãi/CFS", "Hải quan", "Door-to-door"] as const;
export const INCOTERM_OPTIONS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF", "N/A"] as const;
