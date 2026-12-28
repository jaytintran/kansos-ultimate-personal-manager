import React, { useEffect, useMemo, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import { Briefcase, FileText, Layers, UserCheck } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import type { DossierResume, DossierSubView } from "../types/dossier";
import { DEFAULT_DOSSIER_BIO } from "../lib/dossierUtils";
import { BioView } from "../components/dossier/BioView";
import { ResumeOverview } from "../components/dossier/ResumeOverview";
import { ResumeCreateModal } from "../components/dossier/ResumeCreateModal";
import { ResumeCockpit } from "../components/dossier/ResumeCockpit";
import { ResumePrintPortal } from "../components/dossier/ResumePaperCanvas";
import { ResumeV2Workspace } from "../components/dossier/v2/ResumeV2Workspace";

const DOSSIER_NAV_STATE_KEY = "kanso_dossier_nav_state_v1";

function readInitialDossierNavState(): {
  subView: DossierSubView;
  activeFolderId: string | null;
  activeResumeId: string | null;
} {
  try {
    const raw = localStorage.getItem(DOSSIER_NAV_STATE_KEY);
    if (!raw) return { subView: "bio", activeFolderId: null, activeResumeId: null };
    const parsed = JSON.parse(raw) as Partial<{
      subView: string;
      activeFolderId: string | null;
      activeResumeId: string | null;
    }>;
    const subView: DossierSubView =
      parsed.subView === "resume" || parsed.subView === "resume-v2" || parsed.subView === "bio"
        ? parsed.subView
        : "bio";
    return {
      subView,
      activeFolderId: typeof parsed.activeFolderId === "string" ? parsed.activeFolderId : null,
      activeResumeId: typeof parsed.activeResumeId === "string" ? parsed.activeResumeId : null,
    };
  } catch {
    return { subView: "bio", activeFolderId: null, activeResumeId: null };
  }
}

export const DossierView: React.FC = () => {
  const {
    workspace,
    updateDossierBio,
    updateDossierState,
    addDossierResume,
    updateDossierResume,
    duplicateDossierResume,
    deleteDossierResume,
    addDossierFolder,
    updateDossierFolder,
    deleteDossierFolder,
    reorderDossierFolders,
    moveDossierResumeToFolder,
    pushToast,
  } = useWorkspace();

  const bio = workspace.dossierBio ?? DEFAULT_DOSSIER_BIO;
  const folders = workspace.dossierFolders ?? [];
  const resumes = workspace.dossierResumes ?? [];

  const [initialNav] = useState(readInitialDossierNavState);
  const [subView, setSubView] = useState<DossierSubView>(initialNav.subView);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(initialNav.activeFolderId);
  const [activeResumeId, setActiveResumeId] = useState<string | null>(initialNav.activeResumeId);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [bioJumpRequest, setBioJumpRequest] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  const [printingState, setPrintingState] = useState<{
    resume: DossierResume;
    variant: "v1" | "v2";
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        DOSSIER_NAV_STATE_KEY,
        JSON.stringify({ subView, activeFolderId, activeResumeId }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [subView, activeFolderId, activeResumeId]);

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "dossier") return;
      if (payload.sourceKind === "dossier_resume") {
        const targetSubView: DossierSubView =
          payload.subView === "resume-v2" || payload.resumeVariant === "v2"
            ? "resume-v2"
            : "resume";
        setSubView(targetSubView);
        setActiveResumeId(payload.sourceId);
        return;
      }
      if (payload.sourceKind === "dossier_bio") {
        setSubView("bio");
        setActiveResumeId(null);
        setBioJumpRequest({ id: payload.sourceId, nonce: Date.now() });
      }
    };
    applyJump(consumePendingDomainJump("dossier"));
    const onJump = () => applyJump(consumePendingDomainJump("dossier"));
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, []);

  const activeResume = useMemo(
    () =>
      activeResumeId
        ? resumes.find((r) => r.id === activeResumeId) ?? null
        : null,
    [resumes, activeResumeId],
  );

  const handleOpenResume = (id: string, targetView: "resume" | "resume-v2" = "resume") => {
    setSubView(targetView);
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

  const handleExportPdf = (res: DossierResume, variant: "v1" | "v2" = "v1") => {
    updateDossierResume(res.id, { lastExportedAt: new Date().toISOString() });
    setPrintingState({ resume: res, variant });
  };

  const isFocusedEditor =
    (subView === "resume" || subView === "resume-v2") && Boolean(activeResume);

  return (
    <div
      className="flex-1 min-h-0 h-full lg:h-dvh flex flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {/* Top Dossier Header with (Bio | Resume | Resume V2) Segmented Control — hidden inside focused Resume Editors */}
      {!isFocusedEditor && (
        <header
          className="px-4 sm:px-6 lg:px-8 h-13 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <MobileNavDrawerTrigger />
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
                onClick={() => {
                  setSubView("resume");
                  setActiveResumeId(null);
                }}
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
                <span>Resume V1</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubView("resume-v2");
                  setActiveResumeId(null);
                }}
                className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor:
                    subView === "resume-v2" ? "var(--bg-surface)" : "transparent",
                  color:
                    subView === "resume-v2"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow:
                    subView === "resume-v2"
                      ? "0 1px 2px rgba(0, 0, 0, 0.06)"
                      : "none",
                }}
              >
                <Layers
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color:
                      subView === "resume-v2"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                />
                <span>Resume V2</span>
              </button>
            </nav>
          </div>

          <div
            className="hidden sm:block text-xs truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {subView === "bio"
              ? "Master career biography & reusable blocks"
              : subView === "resume-v2"
                ? "Studio V2 multi-page designer & layout builder"
                : "Tailored resumes & job hunt tracking"}
          </div>
        </header>
      )}

      {/* Sub-view Body */}
      {subView === "bio" ? (
        <BioView
          bio={bio}
          resumes={resumes}
          jumpItemRequest={bioJumpRequest}
          onCommit={(nextBio, nextResumes) => {
            if (nextResumes) {
              updateDossierState(() => ({ bio: nextBio, resumes: nextResumes }));
            } else {
              updateDossierBio(() => nextBio);
            }
          }}
          onOpenResume={(id) => handleOpenResume(id, "resume")}
          onToast={(text, tone) => pushToast(text, tone)}
        />
      ) : subView === "resume-v2" ? (
        activeResume ? (
          <ResumeV2Workspace
            resume={activeResume}
            bio={bio}
            allResumes={resumes}
            onBack={() => setActiveResumeId(null)}
            onUpdateResume={updateDossierResume}
            onUpdateDossierState={updateDossierState}
            onDuplicateResume={handleDuplicateResume}
            onExportPdf={(res) => handleExportPdf(res, "v2")}
            onToast={(text, tone) => pushToast(text, tone)}
          />
        ) : (
          <ResumeOverview
            resumes={resumes}
            folders={folders}
            activeFolderId={activeFolderId}
            variant="v2"
            onSelectFolder={setActiveFolderId}
            onCreateFolder={addDossierFolder}
            onUpdateFolder={updateDossierFolder}
            onDeleteFolder={deleteDossierFolder}
            onReorderFolders={reorderDossierFolders}
            onMoveResumeToFolder={moveDossierResumeToFolder}
            onOpenResume={(id) => handleOpenResume(id, "resume-v2")}
            onCreateNew={() => setCreateModalOpen(true)}
            onDuplicateResume={handleDuplicateResume}
            onExportPdf={(res) => handleExportPdf(res, "v2")}
            onDeleteResume={handleDeleteResume}
          />
        )
      ) : activeResume ? (
        <ResumeCockpit
          resume={activeResume}
          bio={bio}
          allResumes={resumes}
          onBack={() => setActiveResumeId(null)}
          onUpdateResume={updateDossierResume}
          onUpdateDossierState={updateDossierState}
          onDuplicateResume={handleDuplicateResume}
          onExportPdf={(res) => handleExportPdf(res, "v1")}
          onToast={(text, tone) => pushToast(text, tone)}
        />
      ) : (
        <ResumeOverview
          resumes={resumes}
          folders={folders}
          activeFolderId={activeFolderId}
          variant="v1"
          onSelectFolder={setActiveFolderId}
          onCreateFolder={addDossierFolder}
          onUpdateFolder={updateDossierFolder}
          onDeleteFolder={deleteDossierFolder}
          onReorderFolders={reorderDossierFolders}
          onMoveResumeToFolder={moveDossierResumeToFolder}
          onOpenResume={(id) => handleOpenResume(id, "resume")}
          onCreateNew={() => setCreateModalOpen(true)}
          onDuplicateResume={handleDuplicateResume}
          onExportPdf={(res) => handleExportPdf(res, "v1")}
          onDeleteResume={handleDeleteResume}
        />
      )}

      {/* Two-step New Resume Modal */}
      <ResumeCreateModal
        open={createModalOpen}
        bio={bio}
        onClose={() => setCreateModalOpen(false)}
        onCreate={(draft) => {
          const created = addDossierResume({
            ...draft,
            folderId: activeFolderId ?? draft.folderId ?? null,
          });
          setSubView(subView === "resume-v2" ? "resume-v2" : "resume");
          setActiveResumeId(created.id);
          pushToast(`Created "${created.title}"`, "success");
        }}
      />

      {/* Isolated Vector PDF Print Portal */}
      <ResumePrintPortal
        resume={printingState?.resume ?? null}
        variant={printingState?.variant ?? "v1"}
        onAfterPrint={() => setPrintingState(null)}
      />
    </div>
  );
};
