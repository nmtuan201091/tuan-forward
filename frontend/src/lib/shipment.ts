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

export const STAGE_OPTIONS = STAGE_ORDER.map((id) => ({ id, label: STAGE_LABELS[id] }));

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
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

export const CONTACT_GROUPS: { id: string; label: string }[] = [
  { id: "customer", label: "Khách hàng" },
  { id: "carrier", label: "Hãng tàu" },
  { id: "trucking", label: "Nhà xe / Vận tải" },
  { id: "logistics", label: "Đại lý / Kho" },
  { id: "internal", label: "Nội bộ" },
];

export function contactGroupLabel(group: string): string {
  return CONTACT_GROUPS.find((g) => g.id === group)?.label ?? group;
}

export const CLAIM_STATUS_LABELS: Record<string, string> = {
  open: "Mở",
  in_progress: "Đang xử lý",
  closed: "Đã đóng",
};

export function claimBadgeClass(status: string): string {
  if (status === "closed") return "badge-success";
  if (status === "in_progress") return "badge-warning";
  return "badge-danger";
}
