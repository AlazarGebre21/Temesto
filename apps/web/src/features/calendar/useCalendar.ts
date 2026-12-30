import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CalendarTaskStatus } from "@temesto/shared";
import { apiFetch } from "../../lib/api";
import type { CalendarTaskItem, CategoryItem } from "../../types/api";

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const res = await apiFetch<{ categories: CategoryItem[] }>("/api/categories");
      return res.categories;
    },
    staleTime: 5 * 60_000,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; color: string }) =>
      apiFetch<{ category: CategoryItem }>("/api/categories", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/categories/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

export function useCalendarTasks(from: string, to: string) {
  return useQuery({
    queryKey: ["calendar-tasks", from, to],
    queryFn: async () => {
      const res = await apiFetch<{ tasks: CalendarTaskItem[] }>(
        `/api/calendar-tasks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      return res.tasks;
    },
  });
}

export interface UpsertTaskPayload {
  title: string;
  categoryId?: string | null;
  notes?: string | null;
  scheduledDate: string;
  startTime?: string | null;
  allocatedMin: number;
  status?: CalendarTaskStatus;
}

export function useCreateCalendarTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertTaskPayload) =>
      apiFetch<{ task: CalendarTaskItem }>("/api/calendar-tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

export function useUpdateCalendarTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<UpsertTaskPayload> }) =>
      apiFetch<{ task: CalendarTaskItem }>(`/api/calendar-tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

export function useDeleteCalendarTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/calendar-tasks/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["calendar-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}
