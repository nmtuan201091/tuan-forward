import { useEffect } from "react";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl, apiDelete, apiGet, apiPatch, apiPost, apiUpload, isMockMode } from "./client";
import type {
  AdminUser,
  Approval,
  ApprovalInput,
  Carrier,
  CarrierInput,
  Port,
  Claim,
  ClaimInput,
  ContainerTracking,
  Contact,
  ContactImportResult,
  ChatAttachment,
  ChatContactsResult,
  ChatGroup,
  ChatGroupCreateInput,
  ChatGroupMessage,
  ChatGroupMessageInput,
  ChatMessage,
  ChatReadResult,
  ChatSendInput,
  DeadlineReminderResult,
  HsCodeInfo,
  ShipmentDeadlinesResult,
  RagAnswer,
  GmailStatus,
  EmailIntake,
  DocumentSuggestions,
  FxRate,
  Quote,
  QuoteInput,
  QuoteVersion,
  LandedTaxInput,
  LandedTaxResult,
  ComplianceCheckInput,
  ComplianceCheckResult,
  InvoiceExtractResult,
  QuoteRequest,
  QuoteRequestInput,
  QuoteRequestUpdate,
  InquiryParseResult,
  HsImportResult,
  PublicLink,
  PublicPortal,
  GmailSyncResult,
  GmailSendInput,
  GmailSendResult,
  GmailTestResult,
  ContactInput,
  CutOffDeadline,
  DebitNote,
  DebitNoteInput,
  DebitNoteReconcileResult,
  DebitNoteUpdateInput,
  NotificationItem,
  Operation,
  Payment,
  PaymentInput,
  QueueShipment,
  Risk,
  Shipment,
  ShipmentDetail,
  ShipmentDocument,
  ShipmentInput,
  ShipmentPage,
  RateCard,
  RateCardInput,
  UserCreateInput,
  UserUpdateInput,
  ShipmentTask,
  ShipmentTaskInput,
  TrashResponse,
  VisionFeed,
  Workflow,
  WorkflowRunDetail,
  WorkflowRunResult,
} from "./types";

export const queryKeys = {
  operations: ["operations"] as const,
  operation: (opsId: string) => ["operations", opsId] as const,
  cutoffs: (opsId: string) => ["operations", opsId, "cutoffs"] as const,
  queue: (opsId: string) => ["operations", opsId, "queue"] as const,
  risks: (opsId: string) => ["operations", opsId, "risks"] as const,
  allCutoffs: ["cutoffs"] as const,
  shipments: ["shipments"] as const,
  shipment: (shipId: string) => ["shipment", shipId] as const,
  contacts: ["contacts"] as const,
  carriers: ["carriers"] as const,
  ports: ["ports"] as const,
  claims: ["claims"] as const,
  debitNotes: ["debit-notes"] as const,
  workflows: ["workflows"] as const,
  workflowRuns: ["workflow-runs"] as const,
  visionFeeds: ["vision-feeds"] as const,
  trash: ["trash"] as const,
  rateCards: ["rate-cards"] as const,
  notifications: (role?: string) => ["notifications", role ?? ""] as const,
  users: ["users"] as const,
  hsCodes: ["hs-codes"] as const,
  hsCode: (code: string) => ["hs-codes", code] as const,
  gmailStatus: ["email", "status"] as const,
  gmailIntake: ["email", "intake"] as const,
  chatContacts: ["chat", "contacts"] as const,
  chatMessages: ["chat", "messages"] as const,
  chatGroups: ["chat", "groups"] as const,
  chatGroupMessages: ["chat", "group-messages"] as const,
  shipmentDeadlines: (shipmentId: string) => ["shipment-deadlines", shipmentId] as const,
};

/* ---------------- Operations & dashboard ---------------- */

export function useOperations() {
  return useQuery({
    queryKey: queryKeys.operations,
    queryFn: ({ signal }) => apiGet<Operation[]>("/operations", signal),
    staleTime: 60_000,
  });
}

export function useOperation(opsId: string) {
  return useQuery({
    queryKey: queryKeys.operation(opsId),
    queryFn: ({ signal }) => apiGet<Operation>(`/operations/${opsId}`, signal),
    staleTime: 60_000,
    enabled: Boolean(opsId),
  });
}

export function useCutoffs(opsId: string) {
  return useQuery({
    queryKey: queryKeys.cutoffs(opsId),
    queryFn: ({ signal }) => apiGet<CutOffDeadline[]>(`/operations/${opsId}/cutoffs`, signal),
    staleTime: 30_000,
    enabled: Boolean(opsId),
  });
}

export function useQueue(opsId: string) {
  return useQuery({
    queryKey: queryKeys.queue(opsId),
    queryFn: ({ signal }) => apiGet<QueueShipment[]>(`/operations/${opsId}/queue`, signal),
    staleTime: 30_000,
    enabled: Boolean(opsId),
  });
}

export function useRisks(opsId: string) {
  return useQuery({
    queryKey: queryKeys.risks(opsId),
    queryFn: ({ signal }) => apiGet<Risk[]>(`/operations/${opsId}/risks`, signal),
    staleTime: 30_000,
    enabled: Boolean(opsId),
  });
}

/* ---------------- Shipments (Lô hàng & Booking) ---------------- */

export interface ShipmentQueryParams {
  opsId?: string;
  stage?: string;
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  pageSize?: number;
}

export const SHIPMENT_PAGE_SIZE = 30;

function buildShipmentQuery(params: ShipmentQueryParams, page: number): string {
  const sp = new URLSearchParams();
  if (params.opsId) sp.set("opsId", params.opsId);
  if (params.stage) sp.set("stage", params.stage);
  if (params.q) sp.set("q", params.q);
  sp.set("sort", params.sort ?? "id");
  sp.set("order", params.order ?? "desc");
  sp.set("page", String(page));
  sp.set("pageSize", String(params.pageSize ?? SHIPMENT_PAGE_SIZE));
  return sp.toString();
}

/** GET /shipments phân trang/lọc/sort phía server; cuộn ảo gọi fetchNextPage khi gần cuối. */
export function useShipmentsInfinite(params: ShipmentQueryParams) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.shipments, "list", params],
    queryFn: ({ pageParam, signal }) =>
      apiGet<ShipmentPage>(`/shipments?${buildShipmentQuery(params, pageParam)}`, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useCreateShipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ShipmentInput) => apiPost<Shipment>("/shipments", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
    },
  });
}

export function useUpdateShipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ShipmentInput> }) =>
      apiPatch<Shipment>(`/shipments/${id}`, patch),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
      void qc.invalidateQueries({ queryKey: queryKeys.shipment(vars.id) });
      void qc.invalidateQueries({ queryKey: queryKeys.shipmentDeadlines(vars.id) });
    },
  });
}

/* ---------------- Shipment detail tabs: payments / tasks / approvals / documents ---------------- */

function useInvalidateShipment() {
  const qc = useQueryClient();
  return (shipId: string) => {
    void qc.invalidateQueries({ queryKey: queryKeys.shipment(shipId) });
    void qc.invalidateQueries({ queryKey: queryKeys.shipments });
    void qc.invalidateQueries({ queryKey: queryKeys.shipmentDeadlines(shipId) });
  };
}

export function useShipmentDetail(shipId: string | null) {
  return useQuery({
    queryKey: queryKeys.shipment(shipId ?? ""),
    queryFn: ({ signal }) => apiGet<ShipmentDetail>(`/shipments/${shipId}`, signal),
    enabled: Boolean(shipId),
    staleTime: 5_000,
  });
}

export function useAddPayment(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (input: PaymentInput & { idempotencyKey?: string }) => {
      const { idempotencyKey, ...payload } = input;
      return apiPost<Payment>(`/shipments/${shipId}/payments`, payload, idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined);
    },
    onSuccess: () => invalidate(shipId),
  });
}

export function useCreateTask(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (input: ShipmentTaskInput) => apiPost<ShipmentTask>(`/shipments/${shipId}/tasks`, input),
    onSuccess: () => invalidate(shipId),
  });
}

export function useUpdateTask(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: Partial<ShipmentTaskInput> & { done?: boolean } }) =>
      apiPatch<ShipmentTask>(`/shipments/${shipId}/tasks/${taskId}`, patch),
    onSuccess: () => invalidate(shipId),
  });
}

export function useDeleteTask(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (taskId: string) => apiDelete(`/shipments/${shipId}/tasks/${taskId}`),
    onSuccess: () => invalidate(shipId),
  });
}

export function useCreateApproval(shipId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (input: ApprovalInput) => apiPost<Approval>(`/shipments/${shipId}/approvals`, input),
    onSuccess: () => {
      invalidate(shipId);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useDecideApproval(shipId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: ({
      approvalId,
      status,
      decisionNote,
      expectedLevel,
      idempotencyKey,
    }: {
      approvalId: string;
      status: "approved" | "rejected" | "withdrawn";
      decisionNote?: string;
      expectedLevel?: number;
      idempotencyKey?: string;
    }) => apiPatch<Approval>(
      `/shipments/${shipId}/approvals/${approvalId}`,
      { status, decisionNote: decisionNote ?? "", expectedLevel },
      idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    ),
    onSuccess: () => {
      invalidate(shipId);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useUploadDocument(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: ({ file, category }: { file: File; category?: string }) => {
      const form = new FormData();
      form.append("file", file);
      if (category) form.append("category", category);
      return apiUpload<ShipmentDocument>(`/shipments/${shipId}/documents`, form);
    },
    onSuccess: () => invalidate(shipId),
  });
}

export function useApproveDocumentOcr(shipId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ docId, fields, applyToShipment, note }: { docId: string; fields: { label: string; value: string; confidence?: number }[]; applyToShipment?: boolean; note?: string }) =>
      apiPost<ShipmentDocument>(`/shipments/${shipId}/documents/${docId}/approve-ocr`, { fields, applyToShipment: applyToShipment ?? true, note: note ?? "" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipment(shipId) });
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
    },
  });
}

export function useDeleteDocument(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (docId: string) => apiDelete(`/shipments/${shipId}/documents/${docId}`),
    onSuccess: () => invalidate(shipId),
  });
}

export function useVerifyPod(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: ({ docId, signerName, signedAt, note }: { docId: string; signerName: string; signedAt?: string; note?: string }) =>
      apiPost<ShipmentDocument>(`/shipments/${shipId}/documents/${docId}/verify-pod`, { signerName, signedAt: signedAt ?? "", note: note ?? "" }),
    onSuccess: () => invalidate(shipId),
  });
}

export function useDeleteShipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/shipments/${id}`),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
      void qc.invalidateQueries({ queryKey: queryKeys.shipment(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.trash });
    },
  });
}

/* ---------------- Trash (soft-delete) ---------------- */

export function useTrash() {
  return useQuery({
    queryKey: queryKeys.trash,
    queryFn: ({ signal }) => apiGet<TrashResponse>("/trash", signal),
    staleTime: 5_000,
  });
}

export function useRestoreShipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<Shipment>(`/shipments/${id}/restore`, {}),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: queryKeys.trash });
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
      void qc.invalidateQueries({ queryKey: queryKeys.shipment(id) });
    },
  });
}

export function useRestoreContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<Contact>(`/contacts/${id}/restore`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.trash });
      void qc.invalidateQueries({ queryKey: queryKeys.contacts });
    },
  });
}

/* ---------------- Cut-offs ---------------- */

export function useAllCutoffs() {
  return useQuery({
    queryKey: queryKeys.allCutoffs,
    queryFn: ({ signal }) => apiGet<CutOffDeadline[]>("/cutoffs", signal),
    staleTime: 15_000,
  });
}

export function useUpdateCutoff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, docsUpdated, cfsDone, siDone }: { id: string; docsUpdated?: boolean; cfsDone?: boolean; siDone?: boolean }) =>
      apiPatch<CutOffDeadline>(`/cutoffs/${id}`, { docsUpdated, cfsDone, siDone }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.allCutoffs });
      void qc.invalidateQueries({ queryKey: ["operations"] });
      void qc.invalidateQueries({ queryKey: ["shipment-deadlines"] });
    },
  });
}

/* ---------------- Contacts (Danh bạ) ---------------- */

export function useContacts() {
  return useQuery({
    queryKey: queryKeys.contacts,
    queryFn: ({ signal }) => apiGet<Contact[]>("/contacts", signal),
    staleTime: 15_000,
  });
}

export function useCreateContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ContactInput) => apiPost<Contact>("/contacts", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contacts });
    },
  });
}

export function useUpdateContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ContactInput> }) =>
      apiPatch<Contact>(`/contacts/${id}`, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contacts });
    },
  });
}

export function useDeleteContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/contacts/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contacts });
      void qc.invalidateQueries({ queryKey: queryKeys.trash });
    },
  });
}

/* ---------------- Carriers, claims, debit notes, workflows ---------------- */

export function useCarriers() {
  return useQuery({
    queryKey: queryKeys.carriers,
    queryFn: ({ signal }) => apiGet<Carrier[]>("/carriers", signal),
    staleTime: 60_000,
  });
}

export function usePorts() {
  return useQuery({
    queryKey: queryKeys.ports,
    queryFn: ({ signal }) => apiGet<Port[]>("/ports", signal),
    staleTime: 120_000,
  });
}

export function useCreateCarrier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CarrierInput) => apiPost<Carrier>("/carriers", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.carriers });
    },
  });
}

export function useClaims() {
  return useQuery({
    queryKey: queryKeys.claims,
    queryFn: ({ signal }) => apiGet<Claim[]>("/claims", signal),
    staleTime: 15_000,
  });
}

export function useCreateClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ClaimInput) => apiPost<Claim>("/claims", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.claims });
    },
  });
}

export function useUpdateClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, reason, expectedVersion }: { id: string; status: string; reason?: string; expectedVersion?: number }) =>
      apiPatch<Claim>(`/claims/${id}`, { status, reason: reason ?? "", expectedVersion }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.claims });
    },
  });
}

export function useCreateVisionFeed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { shipmentId: string; name: string; status: "normal" | "alert"; metricLeft?: string; metricRight?: string; lastAlert?: string }) =>
      apiPost<VisionFeed>("/vision-feeds", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.visionFeeds });
    },
  });
}

export function useVisionFeeds() {
  return useQuery({
    queryKey: queryKeys.visionFeeds,
    queryFn: ({ signal }) => apiGet<VisionFeed[]>("/vision-feeds", signal),
    staleTime: 60_000,
  });
}

export function useDebitNotes() {
  return useQuery({
    queryKey: queryKeys.debitNotes,
    queryFn: ({ signal }) => apiGet<DebitNote[]>("/debit-notes", signal),
    staleTime: 15_000,
  });
}

export function useReconcileDebitNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<DebitNoteReconcileResult>(`/debit-notes/${id}/reconcile`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.debitNotes });
      void qc.invalidateQueries({ queryKey: ["shipment-deadlines"] });
    },
  });
}

export function useWorkflows() {
  return useQuery({
    queryKey: queryKeys.workflows,
    queryFn: ({ signal }) => apiGet<Workflow[]>("/workflows", signal),
    staleTime: 15_000,
    refetchInterval: 15_000, // workflow có thể chạy tự động từ sự kiện/Gmail poller
  });
}

export function useUpdateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => apiPatch<Workflow>(`/workflows/${id}`, { active }),
    onSuccess: (updated) => {
      qc.setQueryData<Workflow[]>(queryKeys.workflows, (old) => old?.map((w) => (w.id === updated.id ? updated : w)));
      void qc.invalidateQueries({ queryKey: queryKeys.workflows });
    },
  });
}

export function useRunWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, shipmentId }: { id: string; shipmentId: string }) =>
      apiPost<WorkflowRunResult>(`/workflows/${id}/run`, { shipmentId }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workflows });
      void qc.invalidateQueries({ queryKey: queryKeys.workflowRuns });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({ queryKey: ["shipment"] });
      void qc.invalidateQueries({ queryKey: ["shipment-deadlines"] });
    },
  });
}

export function useWorkflowRuns(limit = 30) {
  return useQuery({
    queryKey: [...queryKeys.workflowRuns, "global", limit],
    queryFn: ({ signal }) => apiGet<WorkflowRunDetail[]>(`/workflow-runs?limit=${limit}`, signal),
    staleTime: 5_000,
  });
}

/** Lịch sử thực thi thật riêng từng workflow (không bị cửa sổ global 30 run che mất) */
export function useWorkflowRunsFor(workflowId: string, limit = 3) {
  return useQuery({
    queryKey: [...queryKeys.workflowRuns, "wf", workflowId, limit],
    queryFn: ({ signal }) => apiGet<WorkflowRunDetail[]>(`/workflows/${workflowId}/runs?limit=${limit}`, signal),
    staleTime: 5_000,
    refetchInterval: 15_000,
  });
}


/* ---------------- Feature parity: OCR, CSV danh bạ, rate card, Debit Note CRUD, thông báo ---------------- */

export function useRunDocumentOcr(shipId: string) {
  const invalidate = useInvalidateShipment();
  return useMutation({
    mutationFn: (docId: string) => apiPost<ShipmentDocument>(`/shipments/${shipId}/documents/${docId}/ocr`, {}),
    onSuccess: () => invalidate(shipId),
  });
}

export function useImportContacts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiUpload<ContactImportResult>("/contacts/import", form);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contacts });
      void qc.invalidateQueries({ queryKey: queryKeys.trash });
    },
  });
}

export function useRateCards() {
  return useQuery({
    queryKey: queryKeys.rateCards,
    queryFn: ({ signal }) => apiGet<RateCard[]>("/rate-cards", signal),
    staleTime: 60_000,
  });
}

export function useCreateRateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RateCardInput) => apiPost<RateCard>("/rate-cards", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.rateCards }),
  });
}

export function useUpdateRateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<RateCardInput> }) => apiPatch<RateCard>(`/rate-cards/${id}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.rateCards }),
  });
}

export function useDeleteRateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/rate-cards/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.rateCards }),
  });
}

export function useCreateDebitNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DebitNoteInput) => apiPost<DebitNote>("/debit-notes", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.debitNotes }),
  });
}

export function useUpdateDebitNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: DebitNoteUpdateInput }) => apiPatch<DebitNote>(`/debit-notes/${id}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.debitNotes }),
  });
}

export function useDeleteDebitNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/debit-notes/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.debitNotes }),
  });
}

export function useNotifications(role?: string) {
  return useQuery({
    queryKey: queryKeys.notifications(role),
    queryFn: ({ signal }) => apiGet<NotificationItem[]>("/notifications", signal),
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => apiPatch<NotificationItem>(`/notifications/${id}`, { read }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ updated: number }>("/notifications/read-all", {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}


/* ---------------- Container tracking (Traqo Ocean) ---------------- */

export function useTrackContainer() {
  return useMutation({
    mutationFn: ({ container, sealine }: { container: string; sealine: string }) => {
      const code = sealine.trim().toUpperCase();
      const query = code ? `?sealine=${encodeURIComponent(code)}` : "";
      return apiGet<ContainerTracking>(`/tracking/containers/${encodeURIComponent(container.trim().toUpperCase())}${query}`);
    },
  });
}


/* ---------------- Quản lý người dùng (admin) ---------------- */

export function useUsers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: ({ signal }) => apiGet<AdminUser[]>("/users", signal),
    enabled,
    staleTime: 10_000,
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UserCreateInput) => apiPost<AdminUser>("/users", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.users }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserUpdateInput }) => apiPatch<AdminUser>(`/users/${id}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.users }),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/users/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.users }),
  });
}


/* ---------------- Tra cứu mã HS ---------------- */

export function useHsCatalog() {
  return useQuery({
    queryKey: queryKeys.hsCodes,
    queryFn: ({ signal }) => apiGet<HsCodeInfo[]>("/hs-codes", signal),
    staleTime: 5 * 60_000,
  });
}

export function useHsLookup(code: string) {
  return useQuery({
    queryKey: queryKeys.hsCode(code),
    queryFn: ({ signal }) => apiGet<HsCodeInfo>(`/hs-codes/${encodeURIComponent(code)}`, signal),
    enabled: code.trim().length > 0,
    retry: false,
    staleTime: 5 * 60_000,
  });
}


/* ---------------- POC RAG: hỏi đáp chứng từ & chính sách ---------------- */

export function useRagAsk() {
  return useMutation({
    mutationFn: ({ question, lang }: { question: string; lang: "vi" | "en" }) =>
      apiPost<RagAnswer>("/knowledge/ask", { question, topK: 4, lang }),
  });
}


/* ---------------- Thông báo realtime (SSE) ---------------- */

/**
 * Kết nối SSE `/notifications/stream` bằng fetch + ReadableStream (gửi được Authorization header).
 * Thông báo mới được chèn ngay vào React Query cache → bell/panel cập nhật không cần refresh.
 * Key theo token để reconnect khi OIDC silent renew; backoff chỉ reset sau khi nhận event ready;
 * polling 30s trong useNotifications vẫn là fallback. Mock mode bỏ qua.
 */
declare global {
  interface Window {
    __tunforwarderSseReady?: boolean;
    __tunforwarderChatSseReady?: boolean;
  }
}

export function useNotificationStream(role?: string, token?: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!role || !token || isMockMode()) return;
    let aborted = false;
    let controller: AbortController | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;

    const connect = async () => {
      controller = new AbortController();
      let healthy = false;
      try {
        const res = await fetch(`${apiBaseUrl()}/notifications/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: controller.signal,
        });
        const ctype = res.headers.get("content-type") || "";
        if (!res.ok || !res.body || !ctype.includes("text/event-stream")) throw new Error(`stream ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!aborted) {
          const { value, done } = await reader.read();
          if (aborted) break;
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sep: number;
          while ((sep = buffer.indexOf("\n\n")) >= 0) {
            const raw = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            let event = "message";
            const dataLines: string[] = [];
            for (const line of raw.split("\n")) {
              if (line.startsWith("event:")) event = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (event === "ready") {
              healthy = true;
              attempt = 0;
              window.__tunforwarderSseReady = true;
            } else if (event === "notification" && dataLines.length > 0) {
              if (aborted) break;
              try {
                const n = JSON.parse(dataLines.join("\n")) as NotificationItem;
                qc.setQueryData<NotificationItem[]>(queryKeys.notifications(role), (old) => {
                  const list = old ?? [];
                  if (list.some((x) => x.id === n.id)) return list;
                  return [n, ...list];
                });
                void qc.invalidateQueries({ queryKey: ["notifications"] });
              } catch {
                // bỏ qua payload lỗi
              }
            }
          }
        }
      } catch (err) {
        if (aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      } finally {
        window.__tunforwarderSseReady = false;
      }
      if (!aborted) {
        if (!healthy) attempt += 1;
        retryTimer = window.setTimeout(() => void connect(), Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)));
      }
    };
    void connect();
    return () => {
      aborted = true;
      window.__tunforwarderSseReady = false;
      controller?.abort();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [role, token, qc]);
}


/* ---------------- Gmail: nhận chứng từ (IMAP) & gửi email (SMTP) ---------------- */

export type EmailProvider = "gmail" | "outlook";

function emailBase(provider: EmailProvider): string {
  return provider === "outlook" ? "/outlook" : "/email";
}

export function useGmailStatus(provider: EmailProvider = "gmail") {
  return useQuery({
    queryKey: [...queryKeys.gmailStatus, provider],
    queryFn: ({ signal }) => apiGet<GmailStatus>(`${emailBase(provider)}/status`, signal),
    staleTime: 30_000,
  });
}

export function useGmailIntake(provider: EmailProvider = "gmail", limit = 20, pollSeconds = 0) {
  return useQuery({
    queryKey: [...queryKeys.gmailIntake, provider, limit],
    queryFn: ({ signal }) => apiGet<EmailIntake[]>(`${emailBase(provider)}/intake?limit=${limit}`, signal),
    staleTime: 10_000,
    refetchInterval: pollSeconds > 0 ? Math.max(5000, pollSeconds * 1000) : false,
  });
}

export function useGmailSync(provider: EmailProvider = "gmail") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<GmailSyncResult>(`${emailBase(provider)}/sync`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["email"] });
      void qc.invalidateQueries({ queryKey: ["outlook"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({ queryKey: ["shipment"] });
      void qc.invalidateQueries({ queryKey: ["workflow-runs"] });
      void qc.invalidateQueries({ queryKey: queryKeys.workflows });
    },
  });
}

export function useGmailTestConnection(provider: EmailProvider = "gmail") {
  return useMutation({
    mutationFn: () => apiPost<GmailTestResult>(`${emailBase(provider)}/test-connection`, {}),
  });
}

export function useGmailSend(provider: EmailProvider = "gmail") {
  return useMutation({
    mutationFn: (input: GmailSendInput) => apiPost<GmailSendResult>(`${emailBase(provider)}/send`, input),
  });
}



/* ---------------- Chat nội bộ ---------------- */

export function useChatContacts(enabled = true) {
  return useQuery({
    queryKey: queryKeys.chatContacts,
    queryFn: ({ signal }) => apiGet<ChatContactsResult>("/chat/contacts", signal),
    enabled,
    refetchInterval: 20000,
    retry: false,
  });
}

export function useChatMessages(peerId: string | null, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.chatMessages, peerId],
    queryFn: ({ signal }) => apiGet<ChatMessage[]>(`/chat/messages?userId=${encodeURIComponent(peerId || "")}&limit=100`, signal),
    enabled: enabled && Boolean(peerId),
    refetchInterval: peerId ? 20000 : false,
    retry: false,
  });
}

export function useSendChatMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChatSendInput) => apiPost<ChatMessage>("/chat/messages", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

export function useMarkChatRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiPost<ChatReadResult>("/chat/read", { userId }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

export function useUploadChatAttachment() {
  return useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiUpload<ChatAttachment>("/chat/attachments", fd);
    },
  });
}

export function useChatGroups(enabled = true) {
  return useQuery({
    queryKey: queryKeys.chatGroups,
    queryFn: ({ signal }) => apiGet<ChatGroup[]>("/chat/groups", signal),
    enabled,
    refetchInterval: 20000,
    retry: false,
  });
}

export function useCreateChatGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChatGroupCreateInput) => apiPost<ChatGroup>("/chat/groups", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

export function useUpdateChatGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ChatGroupCreateInput> }) => apiPatch<ChatGroup>(`/chat/groups/${id}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

export function useChatGroupMessages(groupId: string | null, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.chatGroupMessages, groupId],
    queryFn: ({ signal }) => apiGet<ChatGroupMessage[]>(`/chat/groups/${encodeURIComponent(groupId || "")}/messages?limit=100`, signal),
    enabled: enabled && Boolean(groupId),
    refetchInterval: groupId ? 20000 : false,
    retry: false,
  });
}

export function useSendChatGroupMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, input }: { groupId: string; input: ChatGroupMessageInput }) =>
      apiPost<ChatGroupMessage>(`/chat/groups/${encodeURIComponent(groupId)}/messages`, input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

export function useMarkChatGroupRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => apiPost<ChatReadResult>(`/chat/groups/${encodeURIComponent(groupId)}/read`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["chat"] }),
  });
}

/**
 * SSE chat realtime: `/chat/stream` (fetch + ReadableStream để gửi Authorization).
 * Mọi sự kiện chat → invalidate toàn bộ cache ["chat"] để widget cập nhật ngay (không cần chờ polling).
 * Polling 4-5s trong các query chat vẫn là fallback khi SSE lỗi/mất kết nối. Mock mode bỏ qua.
 */
export function useChatStream(enabled = true, token?: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled || !token || isMockMode()) return;
    let aborted = false;
    let controller: AbortController | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    const connect = async () => {
      controller = new AbortController();
      let healthy = false;
      try {
        const res = await fetch(`${apiBaseUrl()}/chat/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: controller.signal,
        });
        const ctype = res.headers.get("content-type") || "";
        if (!res.ok || !res.body || !ctype.includes("text/event-stream")) throw new Error(`stream ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!aborted) {
          const { value, done } = await reader.read();
          if (aborted) break;
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sep: number;
          while ((sep = buffer.indexOf("\n\n")) >= 0) {
            const raw = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            let event = "message";
            for (const line of raw.split("\n")) {
              if (line.startsWith("event:")) event = line.slice(6).trim();
            }
            if (event === "ready") {
              healthy = true;
              attempt = 0;
              window.__tunforwarderChatSseReady = true;
              void qc.invalidateQueries({ queryKey: ["chat"] });
            } else if (event === "chat") {
              if (aborted) break;
              void qc.invalidateQueries({ queryKey: ["chat"] });
            }
          }
        }
      } catch (err) {
        if (aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      } finally {
        window.__tunforwarderChatSseReady = false;
      }
      if (!aborted) {
        if (!healthy) attempt += 1;
        retryTimer = window.setTimeout(() => void connect(), Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)));
      }
    };
    void connect();
    return () => {
      aborted = true;
      window.__tunforwarderChatSseReady = false;
      controller?.abort();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [enabled, token, qc]);
}


/* ---------------- Deadline lô hàng & nhắc việc qua chat ---------------- */

export function useShipmentDeadlines(shipmentId: string) {
  return useQuery({
    queryKey: queryKeys.shipmentDeadlines(shipmentId),
    queryFn: ({ signal }) => apiGet<ShipmentDeadlinesResult>(`/shipments/${encodeURIComponent(shipmentId)}/deadlines`, signal),
    enabled: Boolean(shipmentId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 30000,
    retry: false,
  });
}

export function useRemindDeadline(shipmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { key: string; recipientId?: string }) =>
      apiPost<DeadlineReminderResult>(`/shipments/${encodeURIComponent(shipmentId)}/deadlines/remind`, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["chat"] });
    },
  });
}

export function useShipmentDocumentSuggestions(shipmentId: string) {
  return useQuery({
    queryKey: ["shipmentDocumentSuggestions", shipmentId],
    queryFn: ({ signal }) => apiGet<DocumentSuggestions>(`/shipments/${encodeURIComponent(shipmentId)}/document-suggestions`, signal),
    enabled: Boolean(shipmentId),
    staleTime: 60_000,
  });
}

/* ---------------- Quote engine (P0) ---------------- */
export function useQuotes() {
  return useQuery({ queryKey: ["quotes"], queryFn: ({ signal }) => apiGet<Quote[]>("/quotes", signal), staleTime: 10_000 });
}

export function useQuote(quoteId: string | null) {
  return useQuery({
    queryKey: ["quote", quoteId ?? ""],
    queryFn: ({ signal }) => apiGet<Quote>(`/quotes/${encodeURIComponent(quoteId ?? "")}`, signal),
    enabled: Boolean(quoteId && quoteId !== "new"),
    staleTime: 5_000,
  });
}

export function useCreateQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: QuoteInput) => apiPost<Quote>("/quotes", input),
    onSuccess: (quote) => {
      void qc.invalidateQueries({ queryKey: ["quotes"] });
      void qc.setQueryData(["quote", quote.id], quote);
    },
  });
}

export function useUpdateQuote(quoteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: QuoteInput) => apiPatch<Quote>(`/quotes/${encodeURIComponent(quoteId)}`, input),
    onSuccess: (quote) => {
      void qc.invalidateQueries({ queryKey: ["quotes"] });
      void qc.invalidateQueries({ queryKey: ["quote", quote.id] });
      void qc.invalidateQueries({ queryKey: ["quoteVersions", quote.id] });
    },
  });
}

export function useDuplicateQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: string) => apiPost<Quote>(`/quotes/${encodeURIComponent(quoteId)}/duplicate`, {}),
    onSuccess: (quote) => {
      void qc.invalidateQueries({ queryKey: ["quotes"] });
      void qc.setQueryData(["quote", quote.id], quote);
    },
  });
}

export function useSendQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: string) => apiPost<Quote>(`/quotes/${encodeURIComponent(quoteId)}/send`, {}),
    onSuccess: (quote) => {
      void qc.invalidateQueries({ queryKey: ["quotes"] });
      void qc.invalidateQueries({ queryKey: ["quote", quote.id] });
      void qc.invalidateQueries({ queryKey: ["quoteVersions", quote.id] });
    },
  });
}

export function useDeleteQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: string) => apiDelete(`/quotes/${encodeURIComponent(quoteId)}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["quotes"] }),
  });
}

export function useQuoteVersions(quoteId: string | null) {
  return useQuery({
    queryKey: ["quoteVersions", quoteId ?? ""],
    queryFn: ({ signal }) => apiGet<QuoteVersion[]>(`/quotes/${encodeURIComponent(quoteId ?? "")}/versions`, signal),
    enabled: Boolean(quoteId && quoteId !== "new"),
    staleTime: 5_000,
  });
}

export function useFxRates() {
  return useQuery({ queryKey: ["fxRates"], queryFn: ({ signal }) => apiGet<FxRate[]>("/fx-rates", signal), staleTime: 60_000 });
}

export function useQuoteDocumentSuggestions(quoteId: string | null) {
  return useQuery({
    queryKey: ["quoteDocumentSuggestions", quoteId ?? ""],
    queryFn: ({ signal }) => apiGet<DocumentSuggestions>(`/quotes/${encodeURIComponent(quoteId ?? "")}/document-suggestions`, signal),
    enabled: Boolean(quoteId && quoteId !== "new"),
    staleTime: 60_000,
  });
}

export function useEmailQuote() {
  return useMutation({
    mutationFn: (input: { quoteId: string; to: string; subject?: string; message?: string }) =>
      apiPost<{ status: string; to: string; provider: string; messageId: string }>(`/quotes/${encodeURIComponent(input.quoteId)}/email`, {
        to: input.to, subject: input.subject ?? "", message: input.message ?? "",
      }),
  });
}

export function usePriceLibrary() {
  return useRateCards();
}

/* ---------------- Customs tools (P1) ---------------- */
export function useLandedTax() {
  return useMutation({ mutationFn: (input: LandedTaxInput) => apiPost<LandedTaxResult>("/customs/landed-tax", input) });
}

export function useComplianceCheck() {
  return useMutation({ mutationFn: (input: ComplianceCheckInput) => apiPost<ComplianceCheckResult>("/customs/compliance-check", input) });
}

export function useExtractInvoice() {
  return useMutation({ mutationFn: (text: string) => apiPost<InvoiceExtractResult>("/ai/extract-invoice", { text }) });
}

/* ---------------- Public quote requests / leads ---------------- */
export function useQuoteRequests() {
  return useQuery({ queryKey: ["quoteRequests"], queryFn: ({ signal }) => apiGet<QuoteRequest[]>("/quote-requests", signal), staleTime: 10_000 });
}

export function useCreatePublicQuoteRequest() {
  return useMutation({
    mutationFn: (input: QuoteRequestInput) => apiPost<{ ok: boolean; id: string | null; message: string }>("/public/quote-requests", input),
  });
}

export function useUpdateQuoteRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: QuoteRequestUpdate }) => apiPatch<QuoteRequest>(`/quote-requests/${encodeURIComponent(id)}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["quoteRequests"] }),
  });
}

export function useParseInquiry() {
  return useMutation({ mutationFn: (text: string) => apiPost<InquiryParseResult>("/ai/parse-inquiry", { text }) });
}

export function useDeleteWorkflowRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => apiDelete(`/workflow-runs/${encodeURIComponent(runId)}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.workflowRuns }),
  });
}

/* ---------------- Public portal links ---------------- */
export function useCreatePublicLink() {
  return useMutation({
    mutationFn: (input: { kind: "shipment" | "quote"; targetId: string; expiresHours?: number }) =>
      apiPost<PublicLink>("/public-links", { kind: input.kind, targetId: input.targetId, expiresHours: input.expiresHours ?? 72 }),
  });
}

export function usePublicPortal(token: string | null) {
  return useQuery({
    queryKey: ["publicPortal", token ?? ""],
    queryFn: ({ signal }) => apiGet<PublicPortal>(`/public/portal/${encodeURIComponent(token ?? "")}`, signal),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useImportHsCodes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiUpload<HsImportResult>("/hs-codes/import", form);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.hsCodes }),
  });
}
