import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api";
import type { PlannerBoardDetail, PlannerBoardMeta } from "../../types/api";

export function usePlannerBoardsList() {
  return useQuery({
    queryKey: ["planner-boards"],
    queryFn: async () => {
      const res = await apiFetch<{ boards: PlannerBoardMeta[] }>("/api/planner-boards");
      return res.boards;
    },
    staleTime: 30_000,
  });
}

export function usePlannerBoardDetail(boardId: string | null) {
  return useQuery({
    queryKey: ["planner-board", boardId],
    enabled: Boolean(boardId),
    queryFn: async () => {
      const res = await apiFetch<{ board: PlannerBoardDetail }>(`/api/planner-boards/${boardId}`);
      return res.board;
    },
    staleTime: Infinity, // Active canvas owns live edits; only reload on explicit refresh/switch
    refetchOnWindowFocus: false,
  });
}

export function useCreatePlannerBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (title: string) =>
      apiFetch<{ board: PlannerBoardDetail }>("/api/planner-boards", {
        method: "POST",
        body: JSON.stringify({ title }),
      }),
    onSuccess: ({ board }) => {
      void queryClient.invalidateQueries({ queryKey: ["planner-boards"] });
      queryClient.setQueryData(["planner-board", board.id], board);
    },
  });
}

export function useRenamePlannerBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiFetch<{ board: PlannerBoardMeta }>(`/api/planner-boards/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["planner-boards"] });
    },
  });
}

export function useDeletePlannerBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/planner-boards/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: ["planner-board", id] });
      void queryClient.invalidateQueries({ queryKey: ["planner-boards"] });
    },
  });
}

export function useSavePlannerScene() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      expectedVersion,
      elements,
    }: {
      id: string;
      expectedVersion: number;
      elements: Array<Record<string, unknown>>;
    }) =>
      apiFetch<{ board: PlannerBoardMeta }>(`/api/planner-boards/${id}/scene`, {
        method: "PUT",
        body: JSON.stringify({
          expectedVersion,
          scene: {
            schemaVersion: 2,
            engine: "excalidraw",
            elements,
          },
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["planner-boards"] });
    },
  });
}
