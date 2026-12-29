import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ThoughtStatus } from "@temesto/shared";
import { apiFetch } from "../../lib/api";
import type { ThoughtNoteItem } from "../../types/api";

interface ThoughtListPage {
  thoughts: ThoughtNoteItem[];
  nextCursor: string | null;
  counts: {
    open: number;
    resolved: number;
  };
}

export function useThoughtsList(status: ThoughtStatus) {
  return useInfiniteQuery({
    queryKey: ["thoughts", status],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ status, limit: "30" });
      if (pageParam) qs.set("cursor", pageParam);
      return apiFetch<ThoughtListPage>(`/api/thoughts?${qs.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function useCreateThought() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) =>
      apiFetch<{ thought: ThoughtNoteItem }>("/api/thoughts", {
        method: "POST",
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["thoughts"] });
    },
  });
}

export function useUpdateThought() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { content?: string; status?: ThoughtStatus };
    }) =>
      apiFetch<{ thought: ThoughtNoteItem }>(`/api/thoughts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["thoughts"] });
    },
  });
}

export function useDeleteThought() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/thoughts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["thoughts"] });
    },
  });
}
