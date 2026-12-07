import React, { useMemo, useState } from "react";
import { Briefcase, FileText, UserCheck } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import type { DossierResume, DossierSubView } from "../types/dossier";
import { DEFAULT_DOSSIER_BIO } from "../lib/dossierUtils";
import { BioView } from "../components/dossier/BioView";
import { ResumeOverview } from "../components/dossier/ResumeOverview";
import { ResumeCreateModal } from "../components/dossier/ResumeCreateModal";
import { ResumeCockpit } from "../components/dossier/ResumeCockpit";
import { ResumePrintPortal } from "../components/dossier/ResumePaperCanvas";

export const DossierView: React.FC = () => {
  const {
    workspace,
    updateDossierBio,
    updateDossierState,
    addDossierResume,
    updateDossierResume,
    duplicateDossierResume,
    deleteDossierResume,
    pushToast,
  } = useWorkspace();

  const bio = workspace.dossierBio ?? DEFAULT_DOSSIER_BIO;
  const resumes = workspace.dossierResumes ?? [];

  const [subView, setSubView] = useState<DossierSubView>("bio");
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [printingResume, setPrintingResume] = useState<DossierResume | null>(null);

  const activeResume = useMemo(
    () =>
      activeResumeId
        ? resumes.find((r) => r.id === activeResumeId) ?? null
        : null,
    [resumes, activeResumeId],
  );

  const handleOpenResume = (id: string) => {
    setSubView("resume");
    setActiveResumeId(id);
  };

  const handleDuplicateResume = (id: string) => {
    const cloned = duplicateDossierResume(id);
    if (cloned) {
      pushToast(`Duplicated "${cloned.title}"`, "success");
      setActiveResumeId(cloned.id);
    }
  };

  const handleDeleteResume = (id: string) => {
    deleteDossierResume(id);
    if (activeResumeId === id) {
      setActiveResumeId(null);
    }
    pushToast("Resume deleted", "neutral");
  };

  const handleExportPdf = (res: DossierResume) => {
    updateDossierResume(res.id, { lastExportedAt: new Date().toISOString() });
    setPrintingResume(res);
  };

  return (
    <div
      className="flex-1 min-h-0 h-full lg:h-dvh flex flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {/* Top Dossier Header with (Bio | Resume) Switcher — hidden inside focused Cockpit */}
      {!(subView === "resume" && activeResume) && (
        <header
          className="px-4 lg:px-6 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Briefcase className="w-4 h-4" />
            </div>

            {/* (Bio | Resume) Title Switcher */}
            <nav
              className="inline-flex items-center rounded-lg border p-0.5"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
              aria-label="Dossier sub-views"
            >
              <button
                type="button"
                onClick={() => {
                  setSubView("bio");
                  setActiveResumeId(null);
                }}
                className="min-h-[32px] px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    subView === "bio" ? "var(--accent)" : "transparent",
                  color:
                    subView === "bio" ? "var(--accent-fg)" : "var(--text-secondary)",
                }}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Bio</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView("resume")}
                className="min-h-[32px] px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    subView === "resume" ? "var(--accent)" : "transparent",
                  color:
                    subView === "resume" ? "var(--accent-fg)" : "var(--text-secondary)",
                }}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Resume</span>
                <span className="tabular-nums opacity-75">({resumes.length})</span>
              </button>
            </nav>
          </div>

          <div
            className="hidden sm:block text-xs truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {subView === "bio"
              ? "Master career biography & reusable blocks"
              : "Tailored resumes & job hunt tracking"}
          </div>
        </header>
      )}

      {/* Sub-view Body */}
      {subView === "bio" ? (
        <BioView
          bio={bio}
          resumes={resumes}
          onCommit={(nextBio, nextResumes) => {
            if (nextResumes) {
              updateDossierState(() => ({ bio: nextBio, resumes: nextResumes }));
            } else {
              updateDossierBio(() => nextBio);
            }
          }}
          onOpenResume={handleOpenResume}
          onToast={(text, tone) => pushToast(text, tone)}
        />
      ) : activeResume ? (
        <ResumeCockpit
          resume={activeResume}
          bio={bio}
          allResumes={resumes}
          onBack={() => setActiveResumeId(null)}
          onUpdateResume={updateDossierResume}
          onUpdateDossierState={updateDossierState}
          onDuplicateResume={handleDuplicateResume}
          onExportPdf={handleExportPdf}
          onToast={(text, tone) => pushToast(text, tone)}
        />
      ) : (
        <ResumeOverview
          resumes={resumes}
          onOpenResume={handleOpenResume}
          onCreateNew={() => setCreateModalOpen(true)}
          onDuplicateResume={handleDuplicateResume}
          onExportPdf={handleExportPdf}
          onDeleteResume={handleDeleteResume}
        />
      )}

      {/* Two-step New Resume Modal */}
      <ResumeCreateModal
        open={createModalOpen}
        bio={bio}
        onClose={() => setCreateModalOpen(false)}
        onCreate={(draft) => {
          const created = addDossierResume(draft);
          setSubView("resume");
          setActiveResumeId(created.id);
          pushToast(`Created "${created.title}"`, "success");
        }}
      />

      {/* Isolated Vector PDF Print Portal */}
      <ResumePrintPortal
        resume={printingResume}
        onAfterPrint={() => setPrintingResume(null)}
      />
    </div>
  );
};
