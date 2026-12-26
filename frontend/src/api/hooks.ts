import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";
import type { CutOffDeadline, Operation, QueueShipment, Risk } from "./types";

export const queryKeys = {
  operations: ["operations"] as const,
  operation: (opsId: string) => ["operations", opsId] as const,
  cutoffs: (opsId: string) => ["operations", opsId, "cutoffs"] as const,
  queue: (opsId: string) => ["operations", opsId, "queue"] as const,
  risks: (opsId: string) => ["operations", opsId, "risks"] as const,
};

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
