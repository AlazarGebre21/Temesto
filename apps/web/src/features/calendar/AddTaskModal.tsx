import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { CalendarSystem, CalendarTaskStatus } from "@temesto/shared";
import type { CategoryItem } from "../../types/api";
import { EthiopicDateInput } from "./EthiopicDateInput";
import { useCreateCalendarTask } from "./useCalendar";

export function AddTaskModal({
  open,
  defaultDate,
  defaultStartTime,
  categories,
  calendarSystem = "gregorian",
  onClose,
}: {
  open: boolean;
  defaultDate: string;
  defaultStartTime?: string | null;
  categories: CategoryItem[];
  calendarSystem?: CalendarSystem;
  onClose: () => void;
}) {
  const createTask = useCreateCalendarTask();
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [status, setStatus] = useState<CalendarTaskStatus>("planned");
  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultStartTime ?? "");
  const [allocatedMin, setAllocatedMin] = useState(60);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setCategoryId(categories[0]?.id ?? "");
    setStatus("planned");
    setScheduledDate(defaultDate);
    setStartTime(defaultStartTime ?? "");
    setAllocatedMin(60);
    setNotes("");
    createTask.reset();
  }, [open, defaultDate, defaultStartTime, categories]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask.mutateAsync({
      title: title.trim(),
      categoryId: categoryId || null,
      status,
      scheduledDate,
      startTime: startTime.trim() || null,
      allocatedMin: Math.max(1, Number(allocatedMin) || 60),
      notes: notes.trim() || null,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add a task"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-2xl border border-[#243429] bg-[#131b16] p-7 shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[28px] font-bold tracking-tight text-[#f1f5f2]">
              Add a task
            </h2>
            <p className="mt-1 text-xs text-[#8fa396]">
              Give your next focus block a place on the calendar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#98aa9e] hover:text-[#f1f5f2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
              Task name
            </span>
            <input
              autoFocus
              type="text"
              required
              placeholder="e.g. Review the component library"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                Status
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CalendarTaskStatus)}
                className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                <option value="planned">Planned</option>
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
              </select>
            </label>
          </div>

          <div className={calendarSystem === "ethiopic" ? "space-y-3" : "grid grid-cols-[1.4fr_1fr_0.9fr] gap-3"}>
            <label className="block space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                Date
              </span>
              {calendarSystem === "ethiopic" ? (
                <EthiopicDateInput value={scheduledDate} onChange={setScheduledDate} />
              ) : (
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                />
              )}
            </label>

            <div className={calendarSystem === "ethiopic" ? "grid grid-cols-2 gap-3" : "contents"}>
              <label className="block space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                  Start time · optional
                </span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                  Duration (min)
                </span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  required
                  value={allocatedMin}
                  onChange={(e) => setAllocatedMin(Number.parseInt(e.target.value, 10) || 1)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                />
              </label>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
              Notes · optional
            </span>
            <textarea
              rows={3}
              placeholder="Add a note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full resize-none rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
            />
          </label>

          {createTask.error && (
            <p className="text-xs text-red-300" role="alert">
              {createTask.error.message}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#26362b] bg-[#162019] px-5 py-2.5 text-xs font-medium text-[#b9c8be] hover:text-[#f1f5f2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createTask.isPending}
              className="rounded-lg bg-[#a7e8b2] px-6 py-2.5 text-sm font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:opacity-50"
            >
              {createTask.isPending ? "Saving..." : "Add task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
