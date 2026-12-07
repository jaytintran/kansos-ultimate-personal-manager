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
      {/* Top Dossier Header with (Bio | Resume) Segmented Control — hidden inside focused Resume Editor */}
      {!(subView === "resume" && activeResume) && (
        <header
          className="px-4 sm:px-6 lg:px-8 h-13 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Briefcase
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <h1 className="font-display text-sm font-bold tracking-tight whitespace-nowrap">
                Dossier
              </h1>
            </div>

            <span
              className="h-4 w-px shrink-0"
              style={{ backgroundColor: "var(--border-subtle)" }}
              aria-hidden="true"
            />

            {/* Segmented control matching Notes / Lists switchers */}
            <nav
              className="inline-flex items-center p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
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
                className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor:
                    subView === "bio" ? "var(--bg-surface)" : "transparent",
                  color:
                    subView === "bio"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow:
                    subView === "bio"
                      ? "0 1px 2px rgba(0, 0, 0, 0.06)"
                      : "none",
                }}
              >
                <UserCheck
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color:
                      subView === "bio" ? "var(--accent)" : "var(--text-muted)",
                  }}
                />
                <span>Bio</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView("resume")}
                className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor:
                    subView === "resume" ? "var(--bg-surface)" : "transparent",
                  color:
                    subView === "resume"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow:
                    subView === "resume"
                      ? "0 1px 2px rgba(0, 0, 0, 0.06)"
                      : "none",
                }}
              >
                <FileText
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color:
                      subView === "resume"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                />
                <span>Resume</span>
                <span
                  className="tabular-nums text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {resumes.length}
                </span>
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
