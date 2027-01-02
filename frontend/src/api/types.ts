// Domain types cho MVP. Khi nối backend thật, có thể sinh tự động từ OpenAPI
// (openapi-typescript/Orval) thay vì khai báo tay.

export type OperationStatus = "warning" | "risk" | "ok" | (string & {});
export type ShipmentStatus = "critical" | "warning" | "on_track" | "done" | (string & {});
export type RiskSeverity = "high" | "medium" | "low" | (string & {});
export type UserRole = "admin" | "staff";

export interface Risk {
  id: string;
  opsId: string;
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
  cfsDone: boolean;
  siDone: boolean;
  docsNote: string;
}

export interface StageDef {
  id: string;
  label: string;
}

export interface ContainerLine {
  type: string;
  quantity: number;
}

export interface Port {
  code: string;
  name: string;
  country: string;
  type: string;
  aliases: string[];
  active: boolean;
}

export interface Shipment {
  id: string;
  opsId: string;
  customer: string;
  route: string;
  mode: string;
  service: string;
  incoterm: string;
  etd: string;
  eta: string;
  owner: string;
  cargo: string;
  hsCode: string;
  cartons: number;
  grossKg: number;
  cbm: number;
  origin?: string;
  destination?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  containers?: ContainerLine[];
  contactId?: string;
  modeSummary?: string;
  note: string;
  stage: string;
  createdAt: string;
  updatedAt: string;
  bookingNo: string;
  carrier: string;
  vessel: string;
  voyage: string;
  quoteStatus: string;
  quoteAmount: number;
  customsStatus: string;
  customsDecl: string;
  invoiceNo: string;
  invoiceAmount: number;
  paidAmount: number;
  quoteItems: QuoteItem[];
  payments: Payment[];
  deletedAt?: string | null;
}

export interface QuoteItem {
  desc: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  ref: string;
}

export interface PaymentInput {
  amount: number;
  method: string;
  ref: string;
  date?: string;
}

export interface ShipmentTask {
  id: string;
  shipmentId: string;
  title: string;
  assignee: string;
  due: string;
  done: boolean;
  createdAt: string;
  createdBy: string;
}

export interface ShipmentTaskInput {
  title: string;
  assignee?: string;
  due?: string;
}

export type ApprovalStatus = "pending" | "approved" | "rejected" | "withdrawn" | (string & {});

export interface Approval {
  id: string;
  shipmentId: string;
  title: string;
  level: number;
  status: ApprovalStatus;
  requestedBy: string;
  requestedById?: string;
  note: string;
  createdAt: string;
  decidedBy: string;
  decidedAt: string;
  decisionNote: string;
  approvedLevel: number;
  decisions: ApprovalDecision[];
}

export interface ApprovalDecision {
  level: number;
  by: string;
  byId?: string;
  at: string;
  status: string;
  note: string;
}

export interface ApprovalInput {
  title: string;
  level: number;
  note?: string;
}

export interface ShipmentDocument {
  id: string;
  shipmentId: string;
  name: string;
  kind: string;
  category?: string;
  size: number;
  contentType: string;
  uploadedAt: string;
  uploadedBy: string;
  downloadUrl: string;
  presignedUrl: string | null;
  ocrStatus: string;
  ocrConfidence: number | null;
  ocrFields: OcrField[];
  ocrProvider: string;
  podVerified?: boolean;
  podVerifiedBy?: string;
  podVerifiedAt?: string;
  podSignedBy?: string;
  podSignedAt?: string;
  podSignatureHash?: string;
  ocrApproved?: boolean;
  ocrApprovedBy?: string;
  ocrApprovedAt?: string;
  ocrApprovedFields?: OcrField[];
}

export interface OcrField {
  label: string;
  value: string;
  confidence: number;
}

export interface AuditLog {
  id: number;
  time: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  detail: Record<string, unknown>;
}

export interface ShipmentDetail extends Shipment {
  tasks: ShipmentTask[];
  approvals: Approval[];
  documents: ShipmentDocument[];
  history: AuditLog[];
}

/** Trang lô hàng trả về từ GET /shipments (phân trang/lọc/sort phía server). */
export interface ShipmentPage {
  items: Shipment[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

/** Dữ liệu form tạo/sửa lô hàng (khớp ShipmentCreate/ShipmentUpdate của backend). */
export interface ShipmentInput {
  opsId: string;
  customer: string;
  route: string;
  mode: string;
  service: string;
  incoterm: string;
  etd: string;
  eta: string;
  owner: string;
  cargo: string;
  hsCode: string;
  cartons: number;
  grossKg: number;
  cbm: number;
  note: string;
  stage: string;
  origin?: string;
  destination?: string;
  originPortCode?: string;
  destinationPortCode?: string;
  containers?: ContainerLine[];
  contactId?: string;
  bookingNo?: string;
  carrier?: string;
  vessel?: string;
  voyage?: string;
  quoteStatus?: string;
  quoteItems?: QuoteItem[];
  customsStatus?: string;
  customsDecl?: string;
  invoiceNo?: string;
  invoiceAmount?: number;
}

export type ContactGroup = "customer" | "carrier" | "trucking" | "logistics" | "internal";

export interface Contact {
  id: string;
  name: string;
  group: ContactGroup | (string & {});
  contactName: string;
  title: string;
  phone: string;
  email: string;
  zalo: string;
  address: string;
  tags: string[];
  notes: string;
  relatedShipments: string[];
  updatedAt: string;
  deletedAt?: string | null;
}

export interface TrashResponse {
  shipments: Shipment[];
  contacts: Contact[];
}

export interface ContactInput {
  name: string;
  group: string;
  contactName: string;
  title: string;
  phone: string;
  email: string;
  zalo: string;
  address: string;
  tags: string[];
  notes: string;
  relatedShipments: string[];
}

export interface CarrierInput {
  code: string;
  name: string;
  category?: string;
  routes?: string;
}

export interface Carrier {
  id: string;
  name: string;
  code: string;
  category: string;
  routes: string;
  monthlySpendM: number;
  shipmentsMonth: number;
  aiScore: number;
  status: string;
  statusText: string;
  otifScore: number;
  claimFreeScore: number;
  priceScore: number;
  docsScore: number;
  onTimeTrips: number;
  totalTrips: number;
  openClaims: number;
  contactName: string;
  phone: string;
  email: string;
  aiDiagnosis: string;
}

export type ClaimStatus = "open" | "in_progress" | "closed" | (string & {});

export interface Claim {
  id: string;
  date: string;
  shipment: string;
  shipmentId?: string | null;
  vendor: string;
  type: string;
  severity: RiskSeverity;
  desc: string;
  valueM: string;
  status: ClaimStatus;
  version?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ClaimInput {
  shipmentId: string;
  vendor?: string;
  type: string;
  severity: "low" | "medium" | "high";
  desc: string;
  valueM?: string;
}

export interface DebitNoteItem {
  feeCode: string;
  desc: string;
  unit: string;
  qty: number;
  contractRateM: number;
  billedRateM: number;
  issue: string;
  severity: RiskSeverity;
  diffM: number;
}

export interface DebitNote {
  id: string;
  code: string;
  vendor: string;
  shipment: string;
  submittedDate: string;
  billedAmountM: number;
  aiVerifiedAmountM: number;
  discrepancyM: number;
  status: string;
  items: DebitNoteItem[];
}

export interface DebitNoteReconcileResult {
  note: DebitNote;
  message: string;
}

export interface WorkflowNode {
  label: string;
  sub: string;
}

export interface GmailStatus {
  provider: string;
  configured: boolean;
  address: string;
  authMode: string;
  imapHost: string;
  smtpHost: string;
  intakeFolder: string;
  pollSeconds: number;
  intakeEnabled: boolean;
  defaultShipment: string;
  opsEmail: string;
  maxMessages: number;
  allowDevAuth: boolean;
  authBlocked: boolean;
  senderPolicy: string;
  allowedSenders: string;
}

export interface EmailIntake {
  id: string;
  provider: string;
  messageId: string;
  sender: string;
  subject: string;
  shipmentId: string;
  status: string;
  attachments: string[];
  documents: string[];
  error: string;
  receivedAt: string;
  processedAt: string;
}

export interface GmailSyncResult {
  configured: boolean;
  processed: number;
  imported: number;
  unmatched: number;
  rejected: number;
  ignored: number;
  duplicates: number;
  failed: number;
  skipped?: number;
  messages: EmailIntake[];
  message: string;
}

export interface GmailSendInput {
  to: string;
  subject: string;
  body: string;
  cc?: string;
}

export interface GmailSendResult {
  messageId: string;
  to: string;
  cc: string;
  subject: string;
  authMode: string;
  refused: Record<string, string>;
  message: string;
}

export interface GmailTestResult {
  provider?: string;
  imap: string;
  smtp: string;
  authMode: string;
  address: string;
  message: string;
}

export interface WorkflowStepDef {
  action: string;
  params?: Record<string, unknown>;
}

export interface Workflow {
  id: string;
  name: string;
  category: string;
  trigger: string;
  active: boolean;
  runsToday: number;
  timeSaved: string;
  nodes: WorkflowNode[];
  sampleLogs: string[];
  event?: string;
  steps?: WorkflowStepDef[];
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  riskLevel?: string;
  skill?: string;
  subagent?: string;
}

export interface WorkflowRunStep {
  index: number;
  action: string;
  status: string;
  message: string;
  detail?: Record<string, unknown>;
  durationMs: number;
}

export interface WorkflowRunDetail {
  id: string;
  workflowId: string;
  workflowName: string;
  triggerEvent: string;
  entityType: string;
  entityId: string;
  status: string;
  triggeredBy: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  steps: WorkflowRunStep[];
  logs: string[];
  summary: string;
}

export interface WorkflowRunResult {
  workflow: Workflow;
  message: string;
  run?: WorkflowRunDetail | null;
}

export interface VisionZone {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  ok: boolean;
}

export interface VisionFeed {
  id: string;
  shipmentId?: string | null;
  name: string;
  status: string;
  metricLeft: string;
  metricRight: string;
  lastAlert: string;
  zones: VisionZone[];
}

export interface ContactImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
}

export interface RateCard {
  id: string;
  mode: string;
  kind: string;
  unit: string;
  containers: number;
  oceanUnitPrice: number;
  thcUnitPrice: number;
  cfsUnitPrice: number;
  docsFee: number;
  effective: string;
  note: string;
}

export type RateCardInput = Omit<RateCard, "id">;

export interface DebitNoteItemInput {
  feeCode: string;
  desc: string;
  unit: string;
  qty: number;
  contractRateM: number;
  billedRateM: number;
  issue: string;
}

export interface DebitNoteInput {
  code: string;
  vendor: string;
  shipment: string;
  submittedDate: string;
  items: DebitNoteItemInput[];
}

export type DebitNoteUpdateInput = Partial<DebitNoteInput>;

export interface NotificationItem {
  id: string;
  time: string;
  title: string;
  detail: string;
  kind: string;
  read: boolean;
  role: string;
}

export interface TrackingContainer {
  containerNumber: string;
  isoCode: string;
  sizeType: string;
  status: string;
  description: string;
}

export interface TrackingLocation {
  name: string;
  country: string;
  locode: string;
  lat: number | null;
  lng: number | null;
}

export interface TrackingVoyageLeg {
  port: string;
  locode: string;
  vessel: string;
  voyage: string;
  atd: string;
  leg: string;
  date: string;
}

export interface ContainerTracking {
  containerNumber: string;
  sealine: string;
  sealineName: string;
  status: string;
  origin: string;
  destination: string;
  eta: string;
  ata: string;
  totalDays: number | null;
  remainingDays: number | null;
  isActive: boolean;
  isDelayed: boolean;
  lastUpdatedAt: string;
  mode: string;
  source: string;
  note: string;
  cached: boolean;
  containers: TrackingContainer[];
  locations: TrackingLocation[];
  voyagePlan: TrackingVoyageLeg[];
}

export interface AdminUser {
  id: string;
  username: string;
  name: string;
  email: string;
  employeeCode: string;
  department: string;
  opsIds: string[];
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface UserCreateInput {
  username: string;
  name: string;
  email: string;
  employeeCode?: string;
  department?: string;
  opsIds?: string[];
  password: string;
  role: UserRole;
  active: boolean;
}

export type UserUpdateInput = Partial<{
  name: string;
  email: string;
  employeeCode: string;
  department: string;
  opsIds: string[];
  password: string;
  role: UserRole;
  active: boolean;
}>;

export interface HsDocument {
  code: string;
  nameVi: string;
  nameEn: string;
  required: boolean;
  noteVi: string;
  noteEn: string;
}

export interface HsCodeInfo {
  code: string;
  found: boolean;
  descriptionVi: string;
  descriptionEn: string;
  policyVi: string;
  policyEn: string;
  notesVi: string;
  notesEn: string;
  documents: HsDocument[];
  source: string;
  sourceUrl: string;
}

export interface RagCitation {
  id: string;
  kind: string;
  title: string;
  source: string;
  code?: string | null;
  score: number;
  snippet: string;
}

export interface RagAnswer {
  question: string;
  answer: string;
  citations: RagCitation[];
  mode: string;
  model: string;
  note: string;
}

export interface Me {
  name: string;
  email: string;
  role: UserRole;
  mode: "dev" | "oidc";
}


export interface ChatUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  employeeCode: string;
  department: string;
}

export interface ChatContact extends ChatUser {
  lastMessage: string;
  lastAt: string;
  lastAtEpoch: number;
  unreadCount: number;
  lastFromMe: boolean;
}

export interface ChatContactsResult {
  me: ChatUser;
  contacts: ChatContact[];
}

export interface ChatAttachment {
  id: string;
  name: string;
  contentType: string;
  size: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  attachmentId: string;
  attachment: ChatAttachment | null;
  createdAt: string;
  createdEpoch: number;
  readAt: string;
  mine: boolean;
}

export interface ChatSendInput {
  toUserId: string;
  body?: string;
  attachmentId?: string;
}

export interface ChatReadResult {
  updated: number;
}

export interface ChatGroup {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  members: ChatUser[];
  memberCount: number;
  lastMessage: string;
  lastSenderName: string;
  lastAt: string;
  lastAtEpoch: number;
  unreadCount: number;
}

export interface ChatGroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  body: string;
  attachmentId: string;
  attachment: ChatAttachment | null;
  createdAt: string;
  createdEpoch: number;
  mine: boolean;
}

export interface ChatGroupCreateInput {
  name: string;
  memberIds: string[];
}

export interface ChatGroupMessageInput {
  body?: string;
  attachmentId?: string;
}


export interface ShipmentDeadline {
  key: string;
  kind: "task" | "cutoff_cfs" | "cutoff_si";
  refId: string;
  title: string;
  due: string;
  daysLeft: number | null;
  status: "done" | "no_due" | "overdue" | "due_soon" | "upcoming";
  done: boolean;
  remindable: boolean;
  assignee: string;
  owner: string;
  note: string;
  recipient: ChatUser | null;
}

export interface ShipmentDeadlinesResult {
  shipmentId: string;
  stage: string;
  stageLabel: string;
  items: ShipmentDeadline[];
  dueSoonCount: number;
  overdueCount: number;
  reminderDays: number;
}

export interface DeadlineReminderResult {
  ok: boolean;
  shipmentId: string;
  key: string;
  title: string;
  due: string;
  daysLeft: number | null;
  recipient: ChatUser;
  message: string;
  chatMessageId: string;
}

export interface DocumentSuggestion {
  code: string;
  name: string;
  reason: string;
  priority: number;
}

export interface DocumentSuggestions {
  originCountry: string;
  destinationCountry: string;
  suggested: DocumentSuggestion[];
  warnings: string[];
}

/* ---------------- Quote engine (P0) ---------------- */
export interface QuoteLine {
  id: string;
  segment: "origin" | "freight" | "destination";
  description: string;
  qty: number;
  unit: string;
  currency: string;
  unitPrice: number;
  responsibility: "seller" | "buyer";
  optional: boolean;
  incoterm: string;
  sortOrder: number;
  amount: number;
}

export interface QuoteLineInput {
  segment: "origin" | "freight" | "destination";
  description: string;
  qty: number;
  unit: string;
  currency: string;
  unitPrice: number;
  responsibility: "seller" | "buyer";
  optional: boolean;
  incoterm: string;
  sortOrder: number;
}

export interface QuoteIncotermMatrix {
  incoterm: string;
  seller: string[];
  buyer: string[];
  insurance: "seller" | "buyer";
  riskTransfer: string;
}

export interface Quote {
  id: string;
  shipmentId: string | null;
  customer: string;
  contactId: string;
  salesName: string;
  salesInitials: string;
  incoterm: string;
  mode: string;
  containers: { type: string; quantity: number }[];
  truck: string;
  grossWeight: number;
  cbm: number;
  origin: string;
  originPortCode: string;
  destination: string;
  destinationPortCode: string;
  carrier: string;
  etd: string;
  transitTime: string;
  schedule: string;
  freeTime: string;
  paymentTerms: string;
  validUntil: string;
  currency: string;
  fxRates: Record<string, number>;
  discountType: "percent" | "amount";
  discountValue: number;
  vatRate: number;
  vatScope: "all" | "vnd";
  remarks: string;
  remarksManual: boolean;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lines: QuoteLine[];
  subtotalByCurrency: Record<string, number>;
  subtotalVnd: number;
  discountAmountVnd: number;
  vatBaseVnd: number;
  vatAmountVnd: number;
  totalVnd: number;
  warnings: string[];
  incotermMatrix: QuoteIncotermMatrix;
}

export interface QuoteInput {
  shipmentId?: string | null;
  customer: string;
  contactId?: string;
  salesName?: string;
  salesInitials?: string;
  incoterm: string;
  mode: string;
  containers?: { type: string; quantity: number }[];
  truck?: string;
  grossWeight?: number;
  cbm?: number;
  origin: string;
  originPortCode: string;
  destination: string;
  destinationPortCode: string;
  carrier: string;
  etd: string;
  transitTime: string;
  schedule: string;
  freeTime: string;
  paymentTerms: string;
  validUntil: string;
  currency: string;
  fxRates?: Record<string, number>;
  discountType: "percent" | "amount";
  discountValue: number;
  vatRate: number;
  vatScope: "all" | "vnd";
  remarks: string;
  remarksManual: boolean;
  lines: QuoteLineInput[];
  expectedVersion?: number;
  status?: string;
}

export interface QuoteVersion {
  id: number;
  version: number;
  snapshot: unknown;
  note: string;
  createdAt: string;
  createdBy: string;
}

export interface FxRate {
  code: string;
  name: string;
  rateToVnd: number;
  updatedAt: string;
}

/* ---------------- Customs tools (P1) ---------------- */
export interface LandedTaxInput {
  hsCode: string;
  customsValueVnd: number;
  origin?: string;
  destination?: string;
  coForm?: string;
  otherFeesVnd?: number;
  quantity?: number;
  originCriteria?: string;
  adRate?: number;
  safeguardRate?: number;
}
export interface LandedTaxResult {
  hsCode: string;
  profileFound: boolean;
  origin: string;
  destination: string;
  coForm: string;
  ftaApplied: string;
  coValid: boolean;
  coReason: string;
  originCriteria: string;
  dutyRate: number;
  adRate: number;
  safeguardRate: number;
  exciseRate: number;
  vatRate: number;
  customsValueVnd: number;
  otherFeesVnd: number;
  importDutyVnd: number;
  adDutyVnd: number;
  safeguardDutyVnd: number;
  exciseTaxVnd: number;
  vatVnd: number;
  totalTaxVnd: number;
  totalLandedVnd: number;
  unitLandedVnd: number;
  quantity: number;
  warnings: string[];
  tradeRemedyNotes: string[];
  source: string;
  disclaimer: string;
}
export interface ComplianceCheckInput {
  hsCode: string;
  productName?: string;
  usage?: string;
  providedDocuments?: string[];
}
export interface HsDoc {
  code: string;
  nameVi: string;
  nameEn: string;
  required: boolean;
  noteVi?: string;
  noteEn?: string;
}
export interface ComplianceCheckResult {
  hsCode: string;
  riskLevel: string;
  descriptionVi: string;
  descriptionEn: string;
  policyVi: string;
  notesVi: string;
  requiredDocuments: HsDoc[];
  optionalDocuments: HsDoc[];
  missingDocuments: HsDoc[];
  warnings: string[];
  productName: string;
  usage: string;
  source: string;
  sourceUrl: string;
  disclaimer: string;
}
export interface InvoiceExtractResult {
  fields: { label: string; value: string; confidence: number }[];
  rawLength: number;
  warning: string;
}

/* ---------------- Public quote requests / leads ---------------- */
export interface QuoteRequest {
  id: string;
  company: string;
  contactName: string;
  email: string;
  phone: string;
  origin: string;
  destination: string;
  mode: string;
  incoterm: string;
  cargo: string;
  grossWeight: number;
  cbm: number;
  message: string;
  status: string;
  assignedTo: string;
  notes: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}
export interface QuoteRequestInput {
  company: string;
  contactName: string;
  email: string;
  phone?: string;
  origin?: string;
  destination?: string;
  mode?: string;
  incoterm?: string;
  cargo?: string;
  grossWeight?: number;
  cbm?: number;
  message?: string;
  website?: string;
}
export interface QuoteRequestUpdate {
  status?: string;
  assignedTo?: string;
  notes?: string;
}

export interface HsImportResult {
  imported: number;
  updated: number;
  total: number;
  received: number;
  invalid: number;
  file: string;
}

export interface InquiryParseResult {
  fields: Record<string, unknown>;
  warnings: string[];
  rawLength: number;
}

/* ---------------- Public portal links ---------------- */
export interface PublicLink {
  token: string;
  kind: string;
  targetId: string;
  expiresAt: string;
  createdAt: string;
  createdBy: string;
  url: string;
}
export interface PublicPortalShipment {
  id: string;
  customer: string;
  route: string;
  mode: string;
  stage: string;
  etd: string;
  eta: string;
  carrier: string;
  vessel: string;
  voyage: string;
  bookingNo: string;
  origin: string;
  destination: string;
  originPortCode: string;
  destinationPortCode: string;
  containers: { type: string; quantity: number }[];
  documents: { name: string; kind: string; category?: string; size: number; uploadedAt: string }[];
}
export interface PublicPortal {
  kind: string;
  expiresAt: string;
  shipment?: PublicPortalShipment | null;
  quote?: Quote | null;
}
