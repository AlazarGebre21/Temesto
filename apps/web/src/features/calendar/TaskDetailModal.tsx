import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Pencil, Play, X } from "lucide-react";
import type { CalendarSystem, CalendarTaskStatus } from "@temesto/shared";
import type { CalendarTaskItem, CategoryItem } from "../../types/api";
import { useTimer } from "../timer/TimerContext";
import { formatLoggedFocus } from "./dateUtils";
import { EthiopicDateInput } from "./EthiopicDateInput";
import { useDeleteCalendarTask, useUpdateCalendarTask } from "./useCalendar";

export function TaskDetailModal({
  task,
  categories,
  calendarSystem = "gregorian",
  onClose,
}: {
  task: CalendarTaskItem | null;
  categories: CategoryItem[];
  calendarSystem?: CalendarSystem;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { startWithTask, linkTask, state: timerState } = useTimer();
  const updateTask = useUpdateCalendarTask();
  const deleteTask = useDeleteCalendarTask();

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<CalendarTaskStatus>("planned");
  const [scheduledDate, setScheduledDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [allocatedMin, setAllocatedMin] = useState(60);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!task) return;
    setEditing(false);
    setTitle(task.title);
    setCategoryId(task.categoryId ?? "");
    setStatus(task.status);
    setScheduledDate(task.scheduledDate);
    setStartTime(task.startTime ?? "");
    setAllocatedMin(task.allocatedMin);
    setNotes(task.notes ?? "");
  }, [task]);

  if (!task) return null;

  const handleSaveChanges = async () => {
    await updateTask.mutateAsync({
      id: task.id,
      data: {
        title: title.trim() || task.title,
        categoryId: categoryId || null,
        status,
        scheduledDate,
        startTime: startTime.trim() || null,
        allocatedMin: Math.max(1, Number(allocatedMin) || task.allocatedMin),
        notes: notes.trim() || null,
      },
    });
    setEditing(false);
    onClose();
  };

  const handleQuickPatch = async (patch: { categoryId?: string | null; status?: CalendarTaskStatus }) => {
    if (patch.categoryId !== undefined) setCategoryId(patch.categoryId ?? "");
    if (patch.status !== undefined) setStatus(patch.status);
    await updateTask.mutateAsync({ id: task.id, data: patch });
  };

  const handleDelete = async () => {
    await deleteTask.mutateAsync(task.id);
    onClose();
  };

  const handleStartFocus = () => {
    const taskRef = {
      id: task.id,
      title: task.title,
      categoryId: task.categoryId,
    };
    if (timerState.status === "idle") {
      startWithTask(taskRef, task.allocatedMin);
    } else {
      linkTask(taskRef);
    }
    onClose();
    navigate("/timer");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Task details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-2xl border border-[#243429] bg-[#131b16] p-7 shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-1.5 text-xl font-bold text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              />
            ) : (
              <h2 className="truncate text-[28px] font-bold tracking-tight text-[#f1f5f2]">
                {task.title}
              </h2>
            )}
            {!editing && task.notes && (
              <p className="mt-1 line-clamp-2 text-xs text-[#8fa396]">{task.notes}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#98aa9e] hover:text-[#f1f5f2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(e) => {
                  const val = e.target.value || null;
                  if (editing) setCategoryId(val ?? "");
                  else void handleQuickPatch({ categoryId: val });
                }}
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
                onChange={(e) => {
                  const val = e.target.value as CalendarTaskStatus;
                  if (editing) setStatus(val);
                  else void handleQuickPatch({ status: val });
                }}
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
                <EthiopicDateInput
                  value={scheduledDate || task.scheduledDate}
                  onChange={setScheduledDate}
                  readOnly={!editing}
                />
              ) : (
                <input
                  type="date"
                  readOnly={!editing}
                  value={scheduledDate || task.scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c] read-only:opacity-85"
                />
              )}
            </label>

            <div className={calendarSystem === "ethiopic" ? "grid grid-cols-2 gap-3" : "contents"}>
              <label className="block space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                  Start time
                </span>
                <input
                  type="time"
                  readOnly={!editing}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c] read-only:opacity-85"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
                  Duration
                </span>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    readOnly={!editing}
                    value={allocatedMin}
                    onChange={(e) => setAllocatedMin(Number.parseInt(e.target.value, 10) || 1)}
                    className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2.5 pr-9 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c] read-only:opacity-85"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-[#6d8274]">
                    min
                  </span>
                </div>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
              Logged focus
            </span>
            <div className="rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm font-medium text-[#d7e5db]">
              {formatLoggedFocus(task.loggedFocusSec)}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7e9184]">
              Notes
            </span>
            <textarea
              rows={3}
              readOnly={!editing}
              placeholder="No notes yet."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full resize-none rounded-lg border border-[#26352b] bg-[#0e1510] px-3.5 py-2.5 text-sm text-[#dce7df] placeholder-[#586a5e] outline-none focus:border-[#7fc78c] read-only:opacity-90"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              {editing ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleSaveChanges()}
                    disabled={updateTask.isPending}
                    className="rounded-lg bg-[#223929] px-4 py-2 text-xs font-semibold text-[#a7e8b2] hover:bg-[#2a4732]"
                  >
                    Save changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-[#26362b] px-3.5 py-2 text-xs text-[#98aa9e]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-2 text-xs font-medium text-[#dce7df] hover:border-[#395040]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleteTask.isPending}
                    className="rounded-lg border border-[#26362b] bg-[#162019] px-3.5 py-2 text-xs font-medium text-[#c5d4c9] hover:border-red-900/60 hover:text-red-300"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>

            {!editing && (
              <button
                type="button"
                onClick={() => {
                  const next = status === "completed" ? "planned" : "completed";
                  void handleQuickPatch({ status: next }).then(() => onClose());
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a4431] bg-[#16231a] px-4 py-2 text-xs font-semibold text-[#dce7df] hover:bg-[#1f3325]"
              >
                <Check className="h-3.5 w-3.5 text-[#a7e8b2]" />
                {status === "completed" ? "Mark planned" : "Complete"}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartFocus}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#a7e8b2] px-4 py-3 text-sm font-semibold text-[#0a170d] transition hover:bg-[#bceec4]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Start Focus
          </button>
        </div>
      </div>
    </div>
  );
}
