import React, { useCallback, useEffect, useRef, useState } from "react";
import { getEffectiveEntryContent, resolveEntryContent } from "../../lib/bodyStore";
import { Entry } from "../../types";
import { TiptapEditor } from "../TiptapEditor";

interface JournalInlineBodyEditorProps {
  entry: Entry;
  onSaveContent: (entryId: string, html: string) => void;
  onClose: (entryId: string) => void;
}

function normalizeEditorHtml(html: string): string {
  const trimmed = (html || "").trim();
  if (!trimmed || trimmed === "<p></p>") return "";
  return trimmed;
}

export const JournalInlineBodyEditor: React.FC<JournalInlineBodyEditorProps> = ({
  entry,
  onSaveContent,
  onClose,
}) => {
  const syncContent = getEffectiveEntryContent(entry);
  const [initialHtml, setInitialHtml] = useState<string>(syncContent);
  const [ready, setReady] = useState<boolean>(
    !entry.bodyExternalized || Boolean(syncContent),
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestHtmlRef = useRef<string>(syncContent);
  const dirtyRef = useRef<boolean>(false);
  const saveTimerRef = useRef<number | null>(null);
  const startedOutsideRef = useRef<boolean>(false);
  const onSaveRef = useRef(onSaveContent);
  onSaveRef.current = onSaveContent;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    if (!entry.bodyExternalized || syncContent) {
      setInitialHtml(syncContent);
      latestHtmlRef.current = syncContent;
      setReady(true);
      return;
    }

    void resolveEntryContent(entry).then((resolved) => {
      if (cancelled) return;
      setInitialHtml(resolved);
      latestHtmlRef.current = resolved;
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [entry.id, entry.bodyExternalized, syncContent, entry]);

  const flushSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    onSaveRef.current(entry.id, normalizeEditorHtml(latestHtmlRef.current));
  }, [entry.id]);

  const handleChange = useCallback(
    (html: string) => {
      latestHtmlRef.current = html;
      dirtyRef.current = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        flushSave();
      }, 800);
    },
    [flushSave],
  );

  useEffect(() => {
    return () => {
      flushSave();
    };
  }, [flushSave]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !containerRef.current) {
        startedOutsideRef.current = false;
        return;
      }
      if (
        containerRef.current.contains(target) ||
        target.closest('[role="dialog"]')
      ) {
        startedOutsideRef.current = false;
        return;
      }
      startedOutsideRef.current = true;
    };

    const handleClick = (e: MouseEvent) => {
      if (!startedOutsideRef.current) return;
      startedOutsideRef.current = false;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        containerRef.current &&
        (containerRef.current.contains(target) ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      flushSave();
      onCloseRef.current(entry.id);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("click", handleClick);
    };
  }, [entry.id, flushSave]);

  const handleFinish = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent) => {
      e.stopPropagation();
      flushSave();
      onCloseRef.current(entry.id);
    },
    [entry.id, flushSave],
  );

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onKeyDownCapture={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          handleFinish(e);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          handleFinish(e);
        }
      }}
      className="kanso-journal-inline-editor mt-2 cursor-text"
    >
      {ready ? (
        <>
          <TiptapEditor
            docId={entry.id}
            content={initialHtml}
            onChange={handleChange}
            placeholder="Write a note, paste Markdown, or type / for blocks..."
            variant="borderless"
            hideBorderlessToolbar
            compact
            autoFocus
          />
          <div
            className="mt-1.5 flex items-center justify-between gap-2 text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="hidden sm:inline opacity-75">
              Type / for blocks · ⌘Enter to finish
            </span>
            <button
              type="button"
              onClick={handleFinish}
              className="ml-auto font-medium hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </>
      ) : (
        <div
          className="text-xs leading-relaxed py-0.5"
          style={{ color: "var(--text-muted)" }}
        >
          {entry.contentPreview || "Loading note..."}
        </div>
      )}
    </div>
  );
};
