// Domain types cho MVP. Khi nối backend thật, có thể sinh tự động từ OpenAPI
// (openapi-typescript/Orval) thay vì khai báo tay.

export type OperationStatus = "warning" | "risk" | "ok" | (string & {});

export type ShipmentStatus = "critical" | "warning" | "on_track" | "done" | (string & {});

export type RiskSeverity = "high" | "medium" | "low" | (string & {});

export interface Risk {
  id: string;
  severity: RiskSeverity;
  category: string;
  title: string;
  detail: string;
  impact: string;
  actionLabel: string;
  actionType: string;
  timestamp: string;
}

export interface Operation {
  id: string;
  code: string;
  name: string;
  shortName: string;
  hub: string;
  manager: string;
  activeShipments: number;
  plannedShipments: number;
  otifRate: number;
  otifTarget: number;
  /** Triệu VNĐ (4820 = 4,82 Tỷ). */
  freightCostM: number;
  /** Triệu VNĐ. */
  demDetRiskM: number;
  status: OperationStatus;
  statusLabel: string;
  aiSavedHours: number;
  aiSavedMoneyM: number;
  risks: Risk[];
}

export interface QueueShipment {
  id: string;
  opsId: string;
  customer: string;
  route: string;
  mode: string;
  etd: string;
  eta: string;
  status: ShipmentStatus;
  statusLabel: string;
  nextAction: string;
  owner: string;
}

export interface CutOffDeadline {
  id: string;
  shipmentId: string;
  opsId: string;
  customer: string;
  mode: string;
  /** Chuỗi dạng "dd/mm/yyyy HH:mm" (giờ Việt Nam). */
  cfsCutoff: string;
  /** Chuỗi dạng "dd/mm/yyyy HH:mm" (giờ Việt Nam). */
  siCutoff: string;
  docsUpdated: boolean;
  docsNote: string;
}
