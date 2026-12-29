import { useMemo, useState, type FormEvent } from "react";
import { Check, CornerDownLeft, Pencil, Trash2, X } from "lucide-react";
import type { ThoughtStatus } from "@temesto/shared";
import type { ThoughtNoteItem } from "../../types/api";
import { toDateKey } from "../calendar/dateUtils";
import { MiniMusicPill } from "../music/MiniMusicPill";
import {
  useCreateThought,
  useDeleteThought,
  useThoughtsList,
  useUpdateThought,
} from "./useThoughts";

function formatGroupHeading(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  const key = toDateKey(d);
  const today = toDateKey(new Date());
  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  const yesterday = toDateKey(yDate);

  const label = d.toLocaleDateString("en-US", { month: "long", day: "numeric" }).toUpperCase();
  if (key === today) return `TODAY / ${label}`;
  if (key === yesterday) return `YESTERDAY / ${label}`;
  return label;
}

function formatTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ThoughtsPage() {
  const [filter, setFilter] = useState<ThoughtStatus>("open");
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const listQuery = useThoughtsList(filter);
  const createThought = useCreateThought();
  const updateThought = useUpdateThought();
  const deleteThought = useDeleteThought();

  const thoughts = useMemo(
    () => listQuery.data?.pages.flatMap((p) => p.thoughts) ?? [],
    [listQuery.data],
  );
  const counts = listQuery.data?.pages[0]?.counts ?? { open: 0, resolved: 0 };

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; items: ThoughtNoteItem[] }>();
    for (const item of thoughts) {
      const dateKey = toDateKey(new Date(item.createdAt));
      const existing = map.get(dateKey);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(dateKey, { label: formatGroupHeading(item.createdAt), items: [item] });
      }
    }
    return Array.from(map.entries());
  }, [thoughts]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    await createThought.mutateAsync(content);
    setDraft("");
    if (filter !== "open") setFilter("open");
  };

  const handleSaveEdit = async (id: string) => {
    const content = editingText.trim();
    if (!content) return;
    await updateThought.mutateAsync({ id, data: { content } });
    setEditingId(null);
    setEditingText("");
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-bold tracking-tight text-[#f1f5f2]">Thoughts</h1>
          <p className="mt-1 text-sm text-[#8fa396]">
            Get it out of your head and come back to it later.
          </p>
        </div>
        <MiniMusicPill />
      </header>

      {/* Instant Quick Capture Input */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-4"
      >
        <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6d8274]">
          Quick capture
        </p>
        <div className="flex items-center gap-3 rounded-xl border border-[#243429] bg-[#0e1510] px-4 py-2 focus-within:border-[#7fc78c]">
          <input
            autoFocus
            type="text"
            placeholder="What's on your mind?"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none"
          />
          <button
            type="submit"
            disabled={createThought.isPending || !draft.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#a7e8b2] px-4 py-2 text-xs font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:opacity-45"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between">
        <div
          className="inline-flex rounded-xl border border-[#223026] bg-[#0e1510] p-1"
          role="tablist"
          aria-label="Thought status filter"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === "open"}
            onClick={() => setFilter("open")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              filter === "open"
                ? "bg-[#223728] text-[#a7e8b2]"
                : "text-[#8fa396] hover:text-[#e1ebe4]"
            }`}
          >
            Open · {counts.open}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "resolved"}
            onClick={() => setFilter("resolved")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              filter === "resolved"
                ? "bg-[#223728] text-[#a7e8b2]"
                : "text-[#8fa396] hover:text-[#e1ebe4]"
            }`}
          >
            Resolved · {counts.resolved}
          </button>
        </div>

        <span className="text-xs text-[#6d8274]">Newest first</span>
      </div>

      {/* Grouped Thoughts List */}
      <div className="space-y-6">
        {listQuery.isLoading && (
          <p className="text-sm text-[#7e9184]">Loading thoughts...</p>
        )}

        {!listQuery.isLoading && groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#243429] bg-[#101712] px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#c5d4c9]">
              {filter === "open" ? "Your head is clear." : "No resolved thoughts yet."}
            </p>
            <p className="mt-1 text-xs text-[#6d8274]">
              {filter === "open"
                ? "Park distracting ideas above whenever they pop up during a focus session."
                : "Check off open thoughts to move them here."}
            </p>
          </div>
        )}

        {groups.map(([dateKey, group]) => (
          <section key={dateKey} className="space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7fc78c]">
              {group.label}
            </h2>
            <ul className="space-y-2.5">
              {group.items.map((item) => {
                const isEditing = editingId === item.id;
                const isResolved = item.status === "resolved";
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3.5 rounded-xl border border-[#1f2d23] bg-[#121a14] px-4 py-3.5 transition hover:border-[#2c3f31]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateThought.mutate({
                          id: item.id,
                          data: { status: isResolved ? "open" : "resolved" },
                        })
                      }
                      aria-label={isResolved ? "Reopen thought" : "Mark thought resolved"}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        isResolved
                          ? "border-[#a7e8b2] bg-[#a7e8b2] text-[#0a170d]"
                          : "border-[#384d3f] bg-transparent hover:border-[#7fc78c]"
                      }`}
                    >
                      {isResolved && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            autoFocus
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleSaveEdit(item.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            className="w-full rounded-lg border border-[#2d4534] bg-[#0e1510] px-3 py-1.5 text-sm text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(item.id)}
                            className="rounded-lg bg-[#223929] px-3 py-1.5 text-xs font-semibold text-[#a7e8b2]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg p-1.5 text-[#7e9184] hover:text-[#f1f5f2]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p
                          className={`text-sm ${
                            isResolved ? "text-[#7d9183] line-through" : "text-[#e9f1eb]"
                          }`}
                        >
                          {item.content}
                        </p>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="mr-1 text-[11px] tabular-nums text-[#6d8274]">
                          {formatTime(item.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditingText(item.content);
                          }}
                          aria-label="Edit thought"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#223127] bg-[#162019] text-[#8fa396] transition hover:border-[#395040] hover:text-[#f1f5f2]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteThought.mutate(item.id)}
                          aria-label="Delete thought"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#223127] bg-[#162019] text-[#8fa396] transition hover:border-red-900/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {listQuery.hasNextPage && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => void listQuery.fetchNextPage()}
              disabled={listQuery.isFetchingNextPage}
              className="rounded-lg border border-[#26362b] bg-[#141d17] px-5 py-2 text-xs font-medium text-[#dce7df] transition hover:border-[#395040] disabled:opacity-50"
            >
              {listQuery.isFetchingNextPage ? "Loading..." : "Load more"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
