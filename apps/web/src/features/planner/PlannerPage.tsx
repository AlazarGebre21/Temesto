import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Check, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { ApiClientError } from "../../lib/api";
import { MiniMusicPill } from "../music/MiniMusicPill";
import {
  useCreatePlannerBoard,
  useDeletePlannerBoard,
  usePlannerBoardDetail,
  usePlannerBoardsList,
  useRenamePlannerBoard,
  useSavePlannerScene,
} from "./usePlannerBoards";

// Lazy-loaded so Calendar / Timer / Thoughts stay lightweight
const PlannerCanvas = lazy(() => import("./PlannerCanvas"));

type SaveStatus = "saved" | "dirty" | "saving" | "conflict" | "error";

const SAVE_DEBOUNCE_MS = 1400;

export function PlannerPage() {
  const boardsQuery = usePlannerBoardsList();
  const boards = boardsQuery.data ?? [];

  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState("");

  const createBoard = useCreatePlannerBoard();
  const renameBoard = useRenamePlannerBoard();
  const deleteBoard = useDeletePlannerBoard();
  const saveScene = useSavePlannerScene();

  // Select most recently updated board automatically
  useEffect(() => {
    if (!activeBoardId && boards.length > 0) {
      setActiveBoardId(boards[0]!.id);
    } else if (activeBoardId && boards.length > 0 && !boards.some((b) => b.id === activeBoardId)) {
      setActiveBoardId(boards[0]!.id);
    }
  }, [boards, activeBoardId]);

  const detailQuery = usePlannerBoardDetail(activeBoardId);
  const activeBoard = detailQuery.data ?? null;

  // Keep latest version & pending elements in refs for safe debounced saves
  const versionRef = useRef<number>(1);
  const pendingElementsRef = useRef<Array<Record<string, unknown>> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeBoard) {
      versionRef.current = activeBoard.version;
      pendingElementsRef.current = null;
      setSaveStatus("saved");
    }
  }, [activeBoard?.id, activeBoard?.version]);

  const flushSave = useCallback(async () => {
    if (!activeBoardId || !pendingElementsRef.current) return;
    const elementsToSave = pendingElementsRef.current;
    pendingElementsRef.current = null;
    setSaveStatus("saving");

    try {
      const { board } = await saveScene.mutateAsync({
        id: activeBoardId,
        expectedVersion: versionRef.current,
        elements: elementsToSave,
      });
      versionRef.current = board.version;
      setSaveStatus(pendingElementsRef.current ? "dirty" : "saved");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        pendingElementsRef.current = elementsToSave;
        setSaveStatus("conflict");
      } else {
        pendingElementsRef.current = elementsToSave;
        setSaveStatus("error");
      }
    }
  }, [activeBoardId, saveScene]);

  const handleElementsChange = useCallback(
    (elements: Array<Record<string, unknown>>) => {
      pendingElementsRef.current = elements;
      setSaveStatus("dirty");
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushSave();
      }, SAVE_DEBOUNCE_MS);
    },
    [flushSave],
  );

  // Flush pending drawing on unmount or tab hide
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && pendingElementsRef.current) {
        void flushSave();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [flushSave]);

  const handleCreateBoard = async () => {
    const title = newBoardTitle.trim() || "Untitled board";
    const { board } = await createBoard.mutateAsync(title);
    setActiveBoardId(board.id);
    setNewBoardTitle("");
    setCreating(false);
  };

  const handleRenameBoard = async () => {
    if (!activeBoardId || !renameDraft.trim()) return;
    await renameBoard.mutateAsync({ id: activeBoardId, title: renameDraft.trim() });
    setRenaming(false);
  };

  const handleDeleteBoard = async () => {
    if (!activeBoardId || boards.length <= 1) return;
    await deleteBoard.mutateAsync(activeBoardId);
    const next = boards.find((b) => b.id !== activeBoardId);
    setActiveBoardId(next?.id ?? null);
  };

  const statusIndicator = (() => {
    switch (saveStatus) {
      case "saving":
        return { dot: "bg-[#e8c468] animate-pulse", text: "Saving..." };
      case "dirty":
        return { dot: "bg-[#e8c468]", text: "Unsaved changes" };
      case "conflict":
        return { dot: "bg-red-400", text: "Updated elsewhere" };
      case "error":
        return { dot: "bg-red-400", text: "Save failed" };
      default:
        return { dot: "bg-[#7fd493]", text: "Drawings saved" };
    }
  })();

  return (
    <div className="flex h-[calc(100vh-56px)] flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-bold tracking-tight text-[#f1f5f2]">Planner</h1>
          <p className="mt-1 text-sm text-[#8fa396]">Sketch how things fit together.</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#202d24] bg-[#121a14] px-3 py-1.5 text-xs font-medium text-[#c9d8cd]">
            <span className={`h-2 w-2 rounded-full ${statusIndicator.dot}`} />
            <span>{statusIndicator.text}</span>
          </div>
          <MiniMusicPill />
        </div>
      </header>

      {/* Compact Board Switcher Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f2d23] bg-[#121a14] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {renaming ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleRenameBoard();
                  if (e.key === "Escape") setRenaming(false);
                }}
                className="rounded-lg border border-[#2d4534] bg-[#0e1510] px-3 py-1.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              />
              <button
                type="button"
                onClick={() => void handleRenameBoard()}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#223929] text-[#a7e8b2]"
                aria-label="Confirm rename"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#26352b] text-[#8fa396]"
                aria-label="Cancel rename"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              <select
                aria-label="Select planner board"
                value={activeBoardId ?? ""}
                onChange={(e) => {
                  if (pendingElementsRef.current) void flushSave();
                  setActiveBoardId(e.target.value);
                }}
                className="min-w-[180px] rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-1.5 text-xs font-medium text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              >
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  const current = boards.find((b) => b.id === activeBoardId);
                  setRenameDraft(current?.title ?? "");
                  setRenaming(true);
                }}
                aria-label="Rename board"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#98aa9e] hover:border-[#395040] hover:text-[#f1f5f2]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>

              {boards.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleDeleteBoard()}
                  aria-label="Delete board"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#98aa9e] hover:border-red-900/60 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {saveStatus === "conflict" && (
            <button
              type="button"
              onClick={() => void detailQuery.refetch()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-800/70 bg-red-950/50 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-900/40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload latest
            </button>
          )}

          {creating ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                type="text"
                placeholder="Board name..."
                value={newBoardTitle}
                onChange={(e) => setNewBoardTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleCreateBoard();
                  if (e.key === "Escape") setCreating(false);
                }}
                className="w-40 rounded-lg border border-[#2d4534] bg-[#0e1510] px-2.5 py-1.5 text-xs text-[#f1f5f2] outline-none focus:border-[#7fc78c]"
              />
              <button
                type="button"
                onClick={() => void handleCreateBoard()}
                className="rounded-lg bg-[#a7e8b2] px-3 py-1.5 text-xs font-semibold text-[#0a170d]"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-lg border border-[#26352b] px-2 py-1.5 text-xs text-[#8fa396]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26362b] bg-[#162019] px-3 py-1.5 text-xs font-semibold text-[#dce7df] transition hover:border-[#395040]"
            >
              <Plus className="h-3.5 w-3.5" />
              New board
            </button>
          )}
        </div>
      </div>

      {/* Infinite Canvas Container */}
      <section className="relative min-h-[460px] flex-1 overflow-hidden rounded-2xl border border-[#1f2d23] bg-[#0e1510]">
        {detailQuery.isLoading || boardsQuery.isLoading || !activeBoard ? (
          <div className="flex h-full items-center justify-center text-sm text-[#7e9184]">
            Loading canvas...
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-[#7e9184]">
                Loading whiteboard engine...
              </div>
            }
          >
            <PlannerCanvas
              boardId={activeBoard.id}
              initialElements={activeBoard.sceneData?.elements ?? []}
              onElementsChange={handleElementsChange}
            />
          </Suspense>
        )}
      </section>
    </div>
  );
}
