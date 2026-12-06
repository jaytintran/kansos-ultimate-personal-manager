import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  FileCode2,
  FileText,
  Folder,
  Layers,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import type {
  ResumeBankFolder,
  ResumeCareerBank,
  ResumeRecord,
  ResumeTemplateId,
} from "../../types/resume";
import {
  extractTextFromDocxFile,
  extractTextFromPdfFile,
  parsePlainTextToResumeDraft,
  parseResumePortableBundle,
  type ParsedResumeImportDraft,
} from "../../lib/resumeImportExport";
import { RESUME_TEMPLATE_OPTIONS } from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

interface ResumeImportModalProps {
  open: boolean;
  existingFolders?: ResumeBankFolder[];
  onClose: () => void;
  onCommitImport: (payload: {
    bank: ResumeCareerBank;
    resumes: ResumeRecord[];
    mode: "merge" | "replace";
  }) => void;
}

type ImportPreviewState =
  | {
      kind: "document";
      draft: ParsedResumeImportDraft;
      selectedKinds: Set<string>;
      createResume: boolean;
      templateId: ResumeTemplateId;
      targetFolderId: string;
    }
  | {
      kind: "bundle";
      fileName: string;
      bank: ResumeCareerBank;
      resumes: ResumeRecord[];
      mode: "merge" | "replace";
    };

export const ResumeImportModal: React.FC<ResumeImportModalProps> = ({
  open,
  existingFolders = [],
  onClose,
  onCommitImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewState | null>(null);

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  if (!open) return null;

  const resetAndClose = () => {
    setPreview(null);
    setPasteText("");
    setError(null);
    onClose();
  };

  const makeDocumentPreview = (
    draft: ParsedResumeImportDraft,
  ): ImportPreviewState => ({
    kind: "document",
    draft,
    selectedKinds: new Set(draft.items.map((i) => i.id)),
    createResume: true,
    templateId: draft.resume.style.templateId,
    targetFolderId: "",
  });

  const handleFilePicked = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".json")) {
        const rawJson = await file.text();
        const parsed = parseResumePortableBundle(rawJson);
        setPreview({
          kind: "bundle",
          fileName: file.name,
          bank: parsed.bank,
          resumes: parsed.resumes,
          mode: "merge",
        });
      } else if (lower.endsWith(".pdf")) {
        const text = await extractTextFromPdfFile(file);
        if (!text.trim()) {
          throw new Error(
            "No selectable text found in this PDF. Try pasting the resume text directly.",
          );
        }
        setPreview(
          makeDocumentPreview(parsePlainTextToResumeDraft(text, file.name)),
        );
      } else if (lower.endsWith(".docx")) {
        const text = await extractTextFromDocxFile(file);
        if (!text.trim()) {
          throw new Error("DOCX file appears empty.");
        }
        setPreview(
          makeDocumentPreview(parsePlainTextToResumeDraft(text, file.name)),
        );
      } else if (lower.endsWith(".txt") || lower.endsWith(".md")) {
        const text = await file.text();
        setPreview(
          makeDocumentPreview(parsePlainTextToResumeDraft(text, file.name)),
        );
      } else {
        throw new Error(
          "Unsupported file format. Choose a PDF, DOCX, TXT, MD, or Kanso JSON file.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read file.");
    } finally {
      setBusy(false);
    }
  };

  const handleParsePasted = () => {
    if (!pasteText.trim()) {
      setError("Paste resume text or choose a file first.");
      return;
    }
    setError(null);
    const draft = parsePlainTextToResumeDraft(pasteText, "Pasted Resume");
    setPreview(makeDocumentPreview(draft));
  };

  const handleConfirmCommit = () => {
    if (!preview) return;
    if (preview.kind === "bundle") {
      onCommitImport({
        bank: preview.bank,
        resumes: preview.resumes,
        mode: preview.mode,
      });
      resetAndClose();
      return;
    }

    const { draft, selectedKinds, createResume, templateId, targetFolderId } =
      preview;
    const chosenFolder = targetFolderId
      ? existingFolders.find((f) => f.id === targetFolderId)
      : undefined;

    const keptItems = draft.items
      .filter((it) => selectedKinds.has(it.id))
      .map((it) =>
        chosenFolder && chosenFolder.kind === it.kind
          ? { ...it, folderId: chosenFolder.id }
          : it,
      );
    const keptItemIds = new Set(keptItems.map((it) => it.id));

    const filteredResume: ResumeRecord = {
      ...draft.resume,
      title: draft.resumeTitle.trim() || "Imported Resume",
      targetRole: draft.targetRole.trim(),
      companyName: draft.companyName.trim(),
      style: {
        ...draft.resume.style,
        templateId,
      },
      sections: draft.resume.sections
        .map((sec) =>
          sec.kind === "header"
            ? sec
            : {
                ...sec,
                entries: sec.entries.filter((e) =>
                  keptItemIds.has(e.bankItemId),
                ),
              },
        )
        .filter((sec) => sec.kind === "header" || sec.entries.length > 0),
    };

    onCommitImport({
      bank: {
        headers: [draft.header],
        defaultHeaderId: draft.header.id,
        customSections: [],
        folders: [],
        items: keptItems,
      },
      resumes: createResume ? [filteredResume] : [],
      mode: "merge",
    });
    resetAndClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.48)" }}
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl border flex flex-col overflow-hidden shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Import Resume"
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Upload
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-sm font-semibold truncate">
              {preview
                ? "Review & Choose Destinations"
                : "Import Resume or JSON Bundle"}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Close import modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div
              className="px-3 py-2.5 rounded-xl border flex items-start gap-2 text-xs"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--danger) 8%, var(--bg-surface))",
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!preview ? (
            <>
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFilePicked(e.dataTransfer.files?.[0] ?? null);
                }}
                className="rounded-xl border border-dashed p-6 text-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.json,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/json"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilePicked(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                {busy ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2
                      className="w-6 h-6 animate-spin"
                      style={{ color: "var(--accent)" }}
                    />
                    <p className="text-xs font-medium">
                      Extracting structured sections…
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-semibold">
                      Drop or choose a PDF, DOCX, TXT, or Kanso Resume JSON
                    </div>
                    <div
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      PDF &amp; Word resumes are automatically split into
                      reusable Resume Bank pieces
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label
                  className="text-xs font-semibold block"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Or paste plain text / Markdown resume
                </label>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={7}
                  placeholder="Paste your existing resume text here (Name, Experience, Skills, Education)…"
                  className="w-full rounded-xl border p-3 text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!pasteText.trim() || busy}
                    onClick={handleParsePasted}
                    className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Parse Pasted Text
                  </button>
                </div>
              </div>
            </>
          ) : preview.kind === "bundle" ? (
            <div className="space-y-4">
              <div
                className="p-3.5 rounded-xl border flex items-center gap-3"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <FileCode2
                  className="w-5 h-5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">
                    {preview.fileName}
                  </div>
                  <div
                    className="text-[11px] font-mono-tabular mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {preview.resumes.length} resumes ·{" "}
                    {preview.bank.items.length} bank pieces ·{" "}
                    {preview.bank.headers.length} headers
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold">Import Mode</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: "merge",
                        title: "Merge & Add",
                        desc: "Keep existing resumes & merge Resume Bank pieces safely.",
                      },
                      {
                        id: "replace",
                        title: "Replace All",
                        desc: "Replace your current Resume Bank and Resumes with this bundle.",
                      },
                    ] as const
                  ).map((opt) => {
                    const active = preview.mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPreview({ ...preview, mode: opt.id })
                        }
                        className="p-3 rounded-xl border text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface-subtle)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="text-xs font-semibold">{opt.title}</div>
                        <div
                          className="text-[11px] mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Destination Choices */}
              <div
                className="p-3 rounded-xl border space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Import Destination</span>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preview.createResume}
                    onChange={(e) =>
                      setPreview({ ...preview, createResume: e.target.checked })
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span>
                    Create a new Resume on shelf linked to these imported Bank
                    pieces
                  </span>
                </label>

                {existingFolders.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className="text-[11px] inline-flex items-center gap-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Folder className="w-3 h-3" />
                      <span>Optional Bank folder (matching category):</span>
                    </span>
                    <select
                      value={preview.targetFolderId}
                      onChange={(e) =>
                        setPreview({
                          ...preview,
                          targetFolderId: e.target.value,
                        })
                      }
                      className="h-7.5 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <option value="">Root (category default)</option>
                      {existingFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.kind}: {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {preview.createResume && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span
                      className="text-[11px] font-medium block"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Resume Title
                    </span>
                    <input
                      type="text"
                      value={preview.draft.resumeTitle}
                      onChange={(e) =>
                        setPreview({
                          ...preview,
                          draft: {
                            ...preview.draft,
                            resumeTitle: e.target.value,
                          },
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span
                      className="text-[11px] font-medium block"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Target Role
                    </span>
                    <input
                      type="text"
                      value={preview.draft.targetRole}
                      onChange={(e) =>
                        setPreview({
                          ...preview,
                          draft: {
                            ...preview.draft,
                            targetRole: e.target.value,
                          },
                        })
                      }
                      placeholder="e.g. Product Designer"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span
                      className="text-[11px] font-medium block"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Company
                    </span>
                    <input
                      type="text"
                      value={preview.draft.companyName}
                      onChange={(e) =>
                        setPreview({
                          ...preview,
                          draft: {
                            ...preview.draft,
                            companyName: e.target.value,
                          },
                        })
                      }
                      placeholder="Optional"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span
                      className="text-[11px] font-medium block"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Template
                    </span>
                    <select
                      value={preview.templateId}
                      onChange={(e) =>
                        setPreview({
                          ...preview,
                          templateId: e.target.value as ResumeTemplateId,
                        })
                      }
                      className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {RESUME_TEMPLATE_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {/* Detected Header */}
              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Detected Header Profile
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={preview.draft.header.fullName}
                    onChange={(e) =>
                      setPreview({
                        ...preview,
                        draft: {
                          ...preview.draft,
                          header: {
                            ...preview.draft.header,
                            fullName: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="Full Name"
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="text"
                    value={preview.draft.header.email}
                    onChange={(e) =>
                      setPreview({
                        ...preview,
                        draft: {
                          ...preview.draft,
                          header: {
                            ...preview.draft.header,
                            email: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="Email"
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
              </div>

              {/* Detected Resume Bank Pieces */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Extracted Pieces ({preview.selectedKinds.size}/
                    {preview.draft.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected =
                        preview.selectedKinds.size ===
                        preview.draft.items.length;
                      setPreview({
                        ...preview,
                        selectedKinds: allSelected
                          ? new Set()
                          : new Set(preview.draft.items.map((i) => i.id)),
                      });
                    }}
                    className="text-[11px] font-medium cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {preview.selectedKinds.size === preview.draft.items.length
                      ? "Deselect All"
                      : "Select All"}
                  </button>
                </div>

                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {preview.draft.items.map((item) => {
                    const checked = preview.selectedKinds.has(item.id);
                    const v = item.variants[0];
                    return (
                      <label
                        key={item.id}
                        className="p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer"
                        style={{
                          backgroundColor: checked
                            ? "var(--bg-surface)"
                            : "var(--bg-surface-subtle)",
                          borderColor: checked
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: checked ? 1 : 0.6,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(preview.selectedKinds);
                            if (checked) next.delete(item.id);
                            else next.add(item.id);
                            setPreview({ ...preview, selectedKinds: next });
                          }}
                          className="mt-0.5 accent-[var(--accent)]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">
                              {item.title}
                            </span>
                            <span
                              className="text-[10px] font-mono-tabular uppercase shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {item.kind}
                            </span>
                          </div>
                          {(item.subtitle || item.dateText) && (
                            <div
                              className="text-[11px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {[item.subtitle, item.dateText]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                          {v?.summary && (
                            <p
                              className="text-[11px] line-clamp-2 mt-0.5"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {v.summary}
                            </p>
                          )}
                          {v && v.bullets.length > 0 && (
                            <div
                              className="text-[11px] mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {v.bullets.length} bullet
                              {v.bullets.length === 1 ? "" : "s"}
                            </div>
                          )}
                          {v && v.tags.length > 0 && (
                            <div
                              className="text-[11px] truncate mt-0.5"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {v.tags.join(", ")}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {preview ? (
            <>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCommit}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {preview.kind === "document" && !preview.createResume
                    ? "Import into Resume Bank"
                    : "Import into Resume Bank & Resumes"}
                </span>
              </button>
            </>
          ) : (
            <div className="ml-auto">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
