import { useState, type FormEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { CategoryItem } from "../../types/api";
import { useCreateCategory, useDeleteCategory } from "./useCalendar";

export const CATEGORY_COLOR_PRESETS = [
  "#7fd493",
  "#e8c468",
  "#a98ce8",
  "#e88c74",
  "#68b8e8",
  "#f087b5",
  "#5ed4c6",
  "#a5b4fc",
];

export function CategoriesManager({ categories }: { categories: CategoryItem[] }) {
  const createCategory = useCreateCategory();
  const deleteCategory = useDeleteCategory();
  const [name, setName] = useState("");
  const [color, setColor] = useState(CATEGORY_COLOR_PRESETS[0]!);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    try {
      await createCategory.mutateAsync({ name: trimmed, color });
      setName("");
    } catch (err) {
      setErrorMsg((err as Error)?.message ?? "Failed to add category.");
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteCategory.mutateAsync(id);
    } catch (err) {
      setErrorMsg((err as Error)?.message ?? "Failed to delete category.");
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => void handleAdd(e)} className="space-y-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            required
            maxLength={60}
            placeholder="New category name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2 text-sm text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
          />
          <button
            type="submit"
            disabled={createCategory.isPending || !name.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#a7e8b2] px-3.5 py-2 text-xs font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Add
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_COLOR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-label={`Select color ${preset}`}
              onClick={() => setColor(preset)}
              style={{ backgroundColor: preset }}
              className={`h-6 w-6 rounded-full transition ${
                color.toLowerCase() === preset.toLowerCase()
                  ? "ring-2 ring-[var(--t-fg)] ring-offset-2 ring-offset-[var(--t-card)]"
                  : "opacity-75 hover:opacity-100"
              }`}
            />
          ))}
          <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#7e9184]">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label="Custom category color"
            />
            Custom
          </label>
        </div>
      </form>

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
          {errorMsg}
        </p>
      )}

      <ul className="divide-y divide-[#1e2b22] overflow-hidden rounded-xl border border-[#1f2d23] bg-[#0e1510]">
        {categories.length === 0 ? (
          <li className="px-4 py-4 text-center text-xs text-[#7e9184]">
            No categories yet. Add one above.
          </li>
        ) : (
          categories.map((cat) => (
            <li key={cat.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="flex min-w-0 items-center gap-2.5 text-sm text-[#edf4ef]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="truncate">{cat.name}</span>
              </span>
              <button
                type="button"
                disabled={deleteCategory.isPending}
                onClick={() => void handleDelete(cat.id)}
                aria-label={`Delete category ${cat.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#7e9184] transition hover:border-red-900/60 hover:text-red-300 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export function ManageCategoriesModal({
  open,
  categories,
  onClose,
}: {
  open: boolean;
  categories: CategoryItem[];
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Manage categories"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-2xl border border-[#243429] bg-[#131b16] p-6 shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#f1f5f2]">Categories</h2>
            <p className="mt-0.5 text-xs text-[#8fa396]">
              Add or remove categories. Existing tasks keep their history.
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

        <CategoriesManager categories={categories} />
      </div>
    </div>
  );
}
