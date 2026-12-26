import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost } from "./client";
import type {
  Carrier,
  Claim,
  Contact,
  ContactInput,
  CutOffDeadline,
  DebitNote,
  DebitNoteReconcileResult,
  Operation,
  QueueShipment,
  Risk,
  Shipment,
  ShipmentInput,
  ShipmentPage,
  VisionFeed,
  Workflow,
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
  contacts: ["contacts"] as const,
  carriers: ["carriers"] as const,
  claims: ["claims"] as const,
  debitNotes: ["debit-notes"] as const,
  workflows: ["workflows"] as const,
  visionFeeds: ["vision-feeds"] as const,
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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
    },
  });
}

export function useDeleteShipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/shipments/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.shipments });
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
    mutationFn: ({ id, docsUpdated }: { id: string; docsUpdated: boolean }) =>
      apiPatch<CutOffDeadline>(`/cutoffs/${id}`, { docsUpdated }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.allCutoffs });
      void qc.invalidateQueries({ queryKey: ["operations"] });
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

export function useClaims() {
  return useQuery({
    queryKey: queryKeys.claims,
    queryFn: ({ signal }) => apiGet<Claim[]>("/claims", signal),
    staleTime: 15_000,
  });
}

export function useUpdateClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiPatch<Claim>(`/claims/${id}`, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.claims });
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
    },
  });
}

export function useWorkflows() {
  return useQuery({
    queryKey: queryKeys.workflows,
    queryFn: ({ signal }) => apiGet<Workflow[]>("/workflows", signal),
    staleTime: 15_000,
  });
}

export function useUpdateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => apiPatch<Workflow>(`/workflows/${id}`, { active }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workflows });
    },
  });
}

export function useRunWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<WorkflowRunResult>(`/workflows/${id}/run`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workflows });
    },
  });
}
