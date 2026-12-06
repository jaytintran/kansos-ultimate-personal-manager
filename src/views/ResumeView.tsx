import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  RESUME_COVER_CHANGE_EVENT,
  resumeCoversDb,
} from "../lib/db";
import {
  buildResumePortableBundle,
  downloadTextFile,
  triggerResumePrint,
} from "../lib/resumeImportExport";
import {
  DEFAULT_RESUME_CAREER_BANK,
  normalizeResumeCareerBank,
} from "../lib/resumeUtils";
import type {
  ResumeRecord,
  ResumeShelfGroupBy,
  ResumeShelfViewMode,
} from "../types/resume";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";
import { CareerBankView } from "../components/resume/CareerBankView";
import { ResumeImportModal } from "../components/resume/ResumeImportModal";
import { ResumePaperCanvas } from "../components/resume/ResumePaperCanvas";
import { ResumesShelf } from "../components/resume/ResumesShelf";
import { ResumeStudio } from "../components/resume/ResumeStudio";

const RESUME_PREFS_KEY = "kanso_resume_prefs_v1";

interface ResumeLocalPrefs {
  viewMode: ResumeShelfViewMode;
  groupBy: ResumeShelfGroupBy;
}

function loadResumePrefs(): ResumeLocalPrefs {
  if (typeof localStorage === "undefined") {
    return { viewMode: "grid", groupBy: "status" };
  }
  try {
    const raw = localStorage.getItem(RESUME_PREFS_KEY);
    if (!raw) return { viewMode: "grid", groupBy: "status" };
    const parsed = JSON.parse(raw) as Partial<ResumeLocalPrefs>;
    return {
      viewMode:
        parsed.viewMode === "list" || parsed.viewMode === "shelf"
          ? parsed.viewMode
          : "grid",
      groupBy: parsed.groupBy === "role" ? "role" : "status",
    };
  } catch {
    return { viewMode: "grid", groupBy: "status" };
  }
}

export const ResumeView: React.FC = () => {
  const {
    workspace,
    updateResumeBank,
    addResume,
    updateResume,
    duplicateResume,
    deleteResume,
    importResumeData,
    pushToast,
  } = useWorkspace();

  const bank = useMemo(
    () =>
      workspace.resumeBank
        ? normalizeResumeCareerBank(workspace.resumeBank)
        : DEFAULT_RESUME_CAREER_BANK,
    [workspace.resumeBank],
  );
  const resumes = workspace.resumes ?? [];

  const [prefs, setPrefs] = useState<ResumeLocalPrefs>(loadResumePrefs);
  const [screen, setScreen] = useState<"shelf" | "studio" | "bank">("shelf");
  const [bankOrigin, setBankOrigin] = useState<"shelf" | "studio">("shelf");
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [coversMap, setCoversMap] = useState<Record<string, string>>({});
  const [printingResume, setPrintingResume] = useState<ResumeRecord | null>(
    null,
  );

  // Sync shelf preferences when cloud preferences arrive
  useEffect(() => {
    const handleSync = () => setPrefs(loadResumePrefs());
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleSync);
    return () =>
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleSync);
  }, []);

  const persistPrefs = useCallback((next: ResumeLocalPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(RESUME_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Load & subscribe to local IndexedDB custom shelf cover images
  useEffect(() => {
    let active = true;
    const loadCovers = () => {
      void resumeCoversDb.getAllCovers().then((map) => {
        if (active) setCoversMap(map);
      });
    };
    loadCovers();
    window.addEventListener(RESUME_COVER_CHANGE_EVENT, loadCovers);
    return () => {
      active = false;
      window.removeEventListener(RESUME_COVER_CHANGE_EVENT, loadCovers);
    };
  }, []);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === activeResumeId) ?? null,
    [resumes, activeResumeId],
  );

  // Guard if active resume was deleted or synced out
  useEffect(() => {
    if (screen === "studio" && !activeResume) {
      setScreen("shelf");
      setActiveResumeId(null);
    }
  }, [screen, activeResume]);

  // Android Back navigation unwinding across Bank / Studio / Shelf
  useBackHandler(screen !== "shelf", BACK_PRIORITY.SUBSCREEN, () => {
    if (screen === "bank") {
      if (bankOrigin === "studio" && activeResume) {
        setScreen("studio");
      } else {
        setScreen("shelf");
      }
      return true;
    }
    if (screen === "studio") {
      setScreen("shelf");
      setActiveResumeId(null);
      return true;
    }
    return false;
  });

  const handleOpenResume = useCallback((resumeId: string) => {
    setActiveResumeId(resumeId);
    setScreen("studio");
  }, []);

  const handleCreateResume = useCallback(() => {
    const created = addResume({
      title: `Tailored Resume ${resumes.length + 1}`,
      populateFromBank: true,
    });
    setActiveResumeId(created.id);
    setScreen("studio");
    pushToast("Created new resume linked to your Career Bank", "success");
  }, [addResume, resumes.length, pushToast]);

  const handleDuplicateResume = useCallback(
    (resumeId: string) => {
      const cloned = duplicateResume(resumeId);
      if (cloned) {
        setActiveResumeId(cloned.id);
        setScreen("studio");
        pushToast(`Duplicated "${cloned.title}"`, "success");
      }
    },
    [duplicateResume, pushToast],
  );

  const handlePrintResume = useCallback((target: ResumeRecord) => {
    setPrintingResume(target);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        triggerResumePrint(target.title);
      });
    });
  }, []);

  useEffect(() => {
    if (!printingResume) return;
    const clear = () => setPrintingResume(null);
    window.addEventListener("afterprint", clear);
    const timer = window.setTimeout(clear, 60_000);
    return () => {
      window.removeEventListener("afterprint", clear);
      window.clearTimeout(timer);
    };
  }, [printingResume]);

  const handleExportFullBundle = useCallback(() => {
    const bundle = buildResumePortableBundle(resumes, bank, "full");
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `kanso-resumes-${dateStamp}.json`,
      JSON.stringify(bundle, null, 2),
      "application/json",
    );
    pushToast(
      `Exported ${resumes.length} resume(s) & ${bank.items.length} Career Bank pieces`,
      "success",
    );
  }, [resumes, bank, pushToast]);

  return (
    <div className="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden">
      {screen === "shelf" && (
        <ResumesShelf
          resumes={resumes}
          bank={bank}
          coversMap={coversMap}
          viewMode={prefs.viewMode}
          groupBy={prefs.groupBy}
          onChangeViewMode={(viewMode) => persistPrefs({ ...prefs, viewMode })}
          onChangeGroupBy={(groupBy) => persistPrefs({ ...prefs, groupBy })}
          onOpenResume={handleOpenResume}
          onCreateResume={handleCreateResume}
          onDuplicateResume={handleDuplicateResume}
          onToggleArchiveResume={(resumeId) => {
            const target = resumes.find((r) => r.id === resumeId);
            if (!target) return;
            updateResume(resumeId, { archived: !target.archived });
            pushToast(
              target.archived ? "Restored from archive" : "Archived resume",
              "neutral",
            );
          }}
          onDeleteResume={(resumeId) => {
            deleteResume(resumeId);
            pushToast("Deleted resume", "neutral");
          }}
          onPrintResume={(resumeId) => {
            const target = resumes.find((r) => r.id === resumeId);
            if (target) handlePrintResume(target);
          }}
          onOpenImport={() => setImportOpen(true)}
          onOpenCareerBank={() => {
            setBankOrigin("shelf");
            setScreen("bank");
          }}
          onExportFullBundle={handleExportFullBundle}
        />
      )}

      {screen === "studio" && activeResume && (
        <ResumeStudio
          resume={activeResume}
          bank={bank}
          customCoverDataUrl={coversMap[activeResume.id]}
          onUpdateResume={(updater) => updateResume(activeResume.id, updater)}
          onUpdateBank={updateResumeBank}
          onBackToShelf={() => {
            setScreen("shelf");
            setActiveResumeId(null);
          }}
          onOpenCareerBank={() => {
            setBankOrigin("studio");
            setScreen("bank");
          }}
          onPrintResume={handlePrintResume}
          onDuplicateResume={handleDuplicateResume}
          onSaveCustomCover={async (dataUrl) => {
            await resumeCoversDb.saveCover(activeResume.id, dataUrl);
          }}
          onDeleteCustomCover={async () => {
            await resumeCoversDb.deleteCover(activeResume.id);
            pushToast("Reverted shelf thumbnail to live mini-preview", "neutral");
          }}
          onToast={(msg, tone) => pushToast(msg, tone)}
        />
      )}

      {screen === "bank" && (
        <CareerBankView
          bank={bank}
          resumes={resumes}
          onUpdateBank={updateResumeBank}
          onBackToShelf={() => {
            if (bankOrigin === "studio" && activeResume) {
              setScreen("studio");
            } else {
              setScreen("shelf");
            }
          }}
          onOpenResume={(resumeId) => {
            setActiveResumeId(resumeId);
            setScreen("studio");
          }}
        />
      )}

      <ResumeImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onCommitImport={(payload) => {
          const addedCount = importResumeData(payload);
          setImportOpen(false);
          if (payload.resumes.length === 1 && payload.mode === "merge") {
            // Focus shelf so user sees newly imported resume cleanly
            setScreen("shelf");
          }
          pushToast(
            `Imported ${addedCount} resume(s) into Career Bank & Shelf`,
            "success",
          );
        }}
      />

      {/* Isolated Print Portal for Clean Full-Bleed A4/Letter PDF Output */}
      {printingResume &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="kanso-resume-print-root hidden print:block">
            <ResumePaperCanvas
              resume={printingResume}
              bank={bank}
              showPageBreaks={false}
            />
          </div>,
          document.body,
        )}
    </div>
  );
};
