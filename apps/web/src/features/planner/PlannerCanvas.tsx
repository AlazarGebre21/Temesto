import { useCallback, useEffect, useRef, useState } from "react";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";

export interface PlannerCanvasProps {
  boardId: string;
  initialElements: Array<Record<string, unknown>>;
  onElementsChange: (elements: Array<Record<string, unknown>>) => void;
}

/**
 * Strips deleted elements and computes a stable signature of actual drawing mutations
 * so panning, zooming, hovering, or selecting never triggers a network save.
 */
function buildElementsSignature(elements: readonly Record<string, unknown>[]): string {
  const parts: string[] = [];
  for (const el of elements) {
    if (el.isDeleted === true) continue;
    parts.push(`${String(el.id)}:${String(el.version ?? 0)}`);
  }
  return parts.join("|");
}

export default function PlannerCanvas({
  boardId,
  initialElements,
  onElementsChange,
}: PlannerCanvasProps) {
  const lastSigRef = useRef<string>(buildElementsSignature(initialElements));
  const initializedRef = useRef(false);
  const [excalidrawTheme, setExcalidrawTheme] = useState<"dark" | "light">(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setExcalidrawTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    lastSigRef.current = buildElementsSignature(initialElements);
    initializedRef.current = false;
  }, [boardId, initialElements]);

  const handleChange = useCallback(
    (elements: readonly unknown[]) => {
      const typed = elements as readonly Record<string, unknown>[];
      const activeElements = typed.filter((el) => el.isDeleted !== true);
      const nextSig = buildElementsSignature(activeElements);

      // Ignore Excalidraw's initial hydration event so opening a board doesn't mark it dirty
      if (!initializedRef.current) {
        initializedRef.current = true;
        lastSigRef.current = nextSig;
        return;
      }

      if (nextSig === lastSigRef.current) return;
      lastSigRef.current = nextSig;

      // Save ONLY drawing element data (no appState, zoom, scroll, selection, or UI clutter)
      const cleanElements = activeElements.map((el) => ({ ...el }));
      onElementsChange(cleanElements);
    },
    [onElementsChange],
  );

  return (
    <div className="temesto-excalidraw h-full w-full">
      <Excalidraw
        key={boardId}
        theme={excalidrawTheme}
        initialData={{
          elements: initialElements as never,
          appState: {
            viewBackgroundColor: excalidrawTheme === "light" ? "#f8faf8" : "#0e1510",
            currentItemStrokeColor: excalidrawTheme === "light" ? "#1c261f" : "#d9e9dc",
            currentItemBackgroundColor: "transparent",
            currentItemRoughness: 0,
            gridSize: 20,
          },
        }}
        onChange={(elements) => handleChange(elements)}
        UIOptions={{
          canvasActions: {
            changeViewBackgroundColor: false,
            clearCanvas: true,
            export: false,
            loadScene: false,
            saveAsImage: false,
            saveToActiveFile: false,
            toggleTheme: false,
          },
        }}
        renderTopRightUI={() => null}
      >
        <MainMenu>
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.DefaultItems.Help />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
