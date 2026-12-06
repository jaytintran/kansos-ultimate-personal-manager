import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Layers,
  Link2,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import type {
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBankItemVariant,
  ResumeCareerBank,
  ResumeHeaderVariant,
  ResumeRecord,
} from "../../types/resume";
import {
  BANK_KIND_META,
  createResumeUid,
  getHeaderVariantUsageCount,
  getResumesUsingBankItem,
  structuredCloneSafe,
} from "../../lib/resumeUtils";

interface CareerBankViewProps {
  bank: ResumeCareerBank;
  resumes: ResumeRecord[];
  onUpdateBank: (updater: (prev: ResumeCareerBank) => ResumeCareerBank) => void;
  onBackToShelf: () => void;
  onOpenResume: (resumeId: string) => void;
}

type BankTabKey = "headers" | Exclude<ResumeBankItemKind, "custom"> | `custom:${string}`;

const STANDARD_KINDS: Array<Exclude<ResumeBankItemKind, "custom">> = [
  "summary",
  "experience",
  "projects",
  "education",
  "skills",
  "certifications",
  "awards",
  "links",
];

export const CareerBankView: React.FC<CareerBankViewProps> = ({
  bank,
  resumes,
  onUpdateBank,
  onBackToShelf,
  onOpenResume,
}) => {
  const [activeTab, setActiveTab] = useState<BankTabKey>("experience");
  const [search, setSearch] = useState("");
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<string, string>
  >({});
  const [usagePopoverKey, setUsagePopoverKey] = useState<string | null>(null);
  const [newCustomLabel, setNewCustomLabel] = useState("");
  const [addingCustomSec, setAddingCustomSec] = useState(false);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bank.items.filter((item) => {
      if (activeTab === "headers") return false;
      if (activeTab.startsWith("custom:")) {
        const customId = activeTab.slice("custom:".length);
        if (item.kind !== "custom" || item.customSectionId !== customId) {
          return false;
        }
      } else if (item.kind !== activeTab) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.variants.some(
          (v) =>
            v.summary.toLowerCase().includes(q) ||
            v.bullets.some((b) => b.text.toLowerCase().includes(q)) ||
            v.tags.some((t) => t.toLowerCase().includes(q)),
        )
      );
    });
  }, [bank.items, activeTab, search]);

  const handleAddHeader = () => {
    const now = new Date().toISOString();
    const newHeader: ResumeHeaderVariant = {
      id: createResumeUid("hdr"),
      name: `Profile ${bank.headers.length + 1}`,
      fullName: bank.headers[0]?.fullName || "Your Name",
      headline: "",
      email: bank.headers[0]?.email || "",
      phone: bank.headers[0]?.phone || "",
      location: bank.headers[0]?.location || "",
      website: bank.headers[0]?.website || "",
      links: [],
      updatedAt: now,
    };
    onUpdateBank((prev) => ({
      ...prev,
      headers: [...prev.headers, newHeader],
      defaultHeaderId: prev.defaultHeaderId || newHeader.id,
    }));
  };

  const handleAddItem = () => {
    const now = new Date().toISOString();
    const isCustom = activeTab.startsWith("custom:");
    const kind: ResumeBankItemKind = isCustom
      ? "custom"
      : activeTab === "headers"
        ? "experience"
        : (activeTab as Exclude<ResumeBankItemKind, "custom">);
    const customSectionId = isCustom
      ? activeTab.slice("custom:".length)
      : undefined;
    const varId = createResumeUid("var");

    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind,
      ...(customSectionId ? { customSectionId } : {}),
      title:
        kind === "summary"
          ? "Tailored Summary"
          : kind === "skills"
            ? "Skill Group"
            : `New ${BANK_KIND_META[kind].label}`,
      subtitle: "",
      location: "",
      dateText: "",
      variants: [
        {
          id: varId,
          name: "Standard",
          summary: "",
          bullets:
            kind === "experience" || kind === "projects"
              ? [{ id: createResumeUid("blt"), text: "" }]
              : [],
          tags: [],
          updatedAt: now,
        },
      ],
      defaultVariantId: varId,
      createdAt: now,
      updatedAt: now,
    };

    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    setSelectedVariantByItem((prev) => ({ ...prev, [newItem.id]: varId }));
  };

  const handleCreateCustomSection = () => {
    const trimmed = newCustomLabel.trim();
    if (!trimmed) return;
    const id = createResumeUid("csec");
    onUpdateBank((prev) => ({
      ...prev,
      customSections: [
        ...prev.customSections,
        {
          id,
          label: trimmed,
          layoutHint: "list",
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setNewCustomLabel("");
    setAddingCustomSec(false);
    setActiveTab(`custom:${id}`);
  };

  const updateItem = (
    itemId: string,
    updater: (item: ResumeBankItem) => ResumeBankItem,
  ) => {
    const now = new Date().toISOString();
    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId ? { ...updater(it), updatedAt: now } : it,
      ),
    }));
  };

  const updateVariant = (
    itemId: string,
    variantId: string,
    updater: (v: ResumeBankItemVariant) => ResumeBankItemVariant,
  ) => {
    const now = new Date().toISOString();
    updateItem(itemId, (it) => ({
      ...it,
      variants: it.variants.map((v) =>
        v.id === variantId ? { ...updater(v), updatedAt: now } : v,
      ),
    }));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Header */}
      <div
        className="px-4 sm:px-6 py-3.5 border-b shrink-0 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToShelf}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Resumes</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight truncate flex items-center gap-2">
              <Layers className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
              <span>Master Career Bank</span>
            </h1>
            <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              Edits sync live to linked resumes unless overridden per resume
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-44 sm:w-56">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pieces…"
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <button
            type="button"
            onClick={activeTab === "headers" ? handleAddHeader : handleAddItem}
            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{activeTab === "headers" ? "Add Header" : "Add Piece"}</span>
          </button>
        </div>
      </div>

      {/* Category Tabs Strip */}
      <div
        className="px-4 sm:px-6 py-2 border-b shrink-0 flex items-center gap-1.5 overflow-x-auto"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab("headers")}
          className="h-7.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          style={{
            backgroundColor:
              activeTab === "headers" ? "var(--bg-surface)" : "transparent",
            color:
              activeTab === "headers"
                ? "var(--accent)"
                : "var(--text-secondary)",
            border:
              activeTab === "headers"
                ? "1px solid var(--border-subtle)"
                : "1px solid transparent",
          }}
        >
          <span>Headers &amp; Links</span>
          <span className="font-mono-tabular text-[11px] opacity-70">
            {bank.headers.length}
          </span>
        </button>

        {STANDARD_KINDS.map((kind) => {
          const count = bank.items.filter((i) => i.kind === kind).length;
          const active = activeTab === kind;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => setActiveTab(kind)}
              className="h-7.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              style={{
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                border: active
                  ? "1px solid var(--border-subtle)"
                  : "1px solid transparent",
              }}
            >
              <span>{BANK_KIND_META[kind].pluralLabel}</span>
              <span className="font-mono-tabular text-[11px] opacity-70">
                {count}
              </span>
            </button>
          );
        })}

        {bank.customSections.map((csec) => {
          const tabKey: BankTabKey = `custom:${csec.id}`;
          const count = bank.items.filter(
            (i) => i.kind === "custom" && i.customSectionId === csec.id,
          ).length;
          const active = activeTab === tabKey;
          return (
            <button
              key={csec.id}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className="h-7.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              style={{
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                border: active
                  ? "1px solid var(--border-subtle)"
                  : "1px solid transparent",
              }}
            >
              <span>{csec.label}</span>
              <span className="font-mono-tabular text-[11px] opacity-70">
                {count}
              </span>
            </button>
          );
        })}

        {addingCustomSec ? (
          <div className="inline-flex items-center gap-1 shrink-0">
            <input
              type="text"
              value={newCustomLabel}
              onChange={(e) => setNewCustomLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateCustomSection();
                if (e.key === "Escape") setAddingCustomSec(false);
              }}
              placeholder="Section name…"
              autoFocus
              className="h-7 px-2 rounded-lg border text-xs w-32 outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--accent)",
              }}
            />
            <button
              type="button"
              onClick={handleCreateCustomSection}
              className="h-7 px-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Add
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAddingCustomSec(true)}
            className="h-7.5 px-2.5 rounded-lg border border-dashed text-xs font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1 shrink-0"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <Plus className="w-3 h-3" />
            <span>Custom Section</span>
          </button>
        )}
      </div>

      {/* Editor List */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-4">
          {activeTab === "headers" ? (
            bank.headers.length === 0 ? (
              <div
                className="p-6 rounded-xl border text-center space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="text-sm font-semibold">No header profiles yet</div>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Create reusable identity headers (e.g. Product IC vs Engineering Lead).
                </p>
                <button
                  type="button"
                  onClick={handleAddHeader}
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Create First Header
                </button>
              </div>
            ) : (
              bank.headers.map((hdr) => {
                const isDefault = bank.defaultHeaderId === hdr.id;
                const usage = getHeaderVariantUsageCount(
                  hdr.id,
                  resumes,
                  bank.defaultHeaderId,
                );
                return (
                  <div
                    key={hdr.id}
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="text"
                          value={hdr.name}
                          onChange={(e) =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === hdr.id
                                  ? {
                                      ...h,
                                      name: e.target.value,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          className="h-8 px-2.5 rounded-lg border text-xs font-semibold outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <span
                          className="text-[11px] font-mono-tabular"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Used in {usage}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              defaultHeaderId: hdr.id,
                            }))
                          }
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: isDefault
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: isDefault
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: isDefault
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Star className="w-3 h-3" />
                          <span>{isDefault ? "Default" : "Set Default"}</span>
                        </button>
                        {bank.headers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBank((prev) => {
                                const nextHeaders = prev.headers.filter(
                                  (h) => h.id !== hdr.id,
                                );
                                return {
                                  ...prev,
                                  headers: nextHeaders,
                                  defaultHeaderId:
                                    prev.defaultHeaderId === hdr.id
                                      ? (nextHeaders[0]?.id ?? "")
                                      : prev.defaultHeaderId,
                                };
                              })
                            }
                            className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--danger)",
                            }}
                            aria-label="Delete header variant"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          ["fullName", "Full Name"],
                          ["headline", "Professional Headline"],
                          ["email", "Email"],
                          ["phone", "Phone"],
                          ["location", "Location"],
                          ["website", "Website"],
                        ] as const
                      ).map(([field, label]) => (
                        <label key={field} className="space-y-1">
                          <span
                            className="text-[11px] font-medium block"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {label}
                          </span>
                          <input
                            type="text"
                            value={hdr[field] ?? ""}
                            onChange={(e) =>
                              onUpdateBank((prev) => ({
                                ...prev,
                                headers: prev.headers.map((h) =>
                                  h.id === hdr.id
                                    ? {
                                        ...h,
                                        [field]: e.target.value,
                                        updatedAt: new Date().toISOString(),
                                      }
                                    : h,
                                ),
                              }))
                            }
                            className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                        </label>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          className="text-[11px] font-medium"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Header Links ({hdr.links.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === hdr.id
                                  ? {
                                      ...h,
                                      links: [
                                        ...h.links,
                                        {
                                          id: createResumeUid("hl"),
                                          label: "GitHub",
                                          url: "https://",
                                        },
                                      ],
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          className="text-[11px] font-medium cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          + Add Link
                        </button>
                      </div>
                      {hdr.links.map((lnk) => (
                        <div key={lnk.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={lnk.label}
                            onChange={(e) =>
                              onUpdateBank((prev) => ({
                                ...prev,
                                headers: prev.headers.map((h) =>
                                  h.id === hdr.id
                                    ? {
                                        ...h,
                                        links: h.links.map((l) =>
                                          l.id === lnk.id
                                            ? { ...l, label: e.target.value }
                                            : l,
                                        ),
                                      }
                                    : h,
                                ),
                              }))
                            }
                            placeholder="Label"
                            className="w-28 h-7.5 px-2 rounded-lg border text-xs outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <input
                            type="text"
                            value={lnk.url}
                            onChange={(e) =>
                              onUpdateBank((prev) => ({
                                ...prev,
                                headers: prev.headers.map((h) =>
                                  h.id === hdr.id
                                    ? {
                                        ...h,
                                        links: h.links.map((l) =>
                                          l.id === lnk.id
                                            ? { ...l, url: e.target.value }
                                            : l,
                                        ),
                                      }
                                    : h,
                                ),
                              }))
                            }
                            placeholder="https://…"
                            className="flex-1 h-7.5 px-2 rounded-lg border text-xs outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBank((prev) => ({
                                ...prev,
                                headers: prev.headers.map((h) =>
                                  h.id === hdr.id
                                    ? {
                                        ...h,
                                        links: h.links.filter(
                                          (l) => l.id !== lnk.id,
                                        ),
                                      }
                                    : h,
                                ),
                              }))
                            }
                            className="h-7.5 w-7.5 rounded-lg flex items-center justify-center cursor-pointer"
                            style={{ color: "var(--danger)" }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <>
              {activeTab.startsWith("custom:") && (
                <div
                  className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Custom Section:{" "}
                    <strong>
                      {bank.customSections.find(
                        (c) => c.id === activeTab.slice("custom:".length),
                      )?.label ?? ""}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const customId = activeTab.slice("custom:".length);
                      onUpdateBank((prev) => ({
                        ...prev,
                        customSections: prev.customSections.filter(
                          (c) => c.id !== customId,
                        ),
                        items: prev.items.filter(
                          (it) =>
                            !(
                              it.kind === "custom" &&
                              it.customSectionId === customId
                            ),
                        ),
                      }));
                      setActiveTab("experience");
                    }}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--danger)",
                    }}
                  >
                    Delete Custom Section
                  </button>
                </div>
              )}

              {visibleItems.length === 0 ? (
                <div
                  className="p-6 rounded-xl border text-center space-y-2"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-sm font-semibold">
                    No career pieces here yet
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Add reusable pieces with multiple named variants to plug into
                    any resume.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    + Add Career Piece
                  </button>
                </div>
              ) : (
                visibleItems.map((item) => {
                  const activeVarId =
                    selectedVariantByItem[item.id] &&
                    item.variants.some(
                      (v) => v.id === selectedVariantByItem[item.id],
                    )
                      ? selectedVariantByItem[item.id]
                      : item.defaultVariantId || item.variants[0]?.id;
                  const activeVar =
                    item.variants.find((v) => v.id === activeVarId) ??
                    item.variants[0];
                  const linkedResumes = getResumesUsingBankItem(
                    item.id,
                    resumes,
                  );
                  const popoverOpen = usagePopoverKey === item.id;

                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border space-y-3"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {/* Top row: Shared Metadata + Usage Counter */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1 min-w-[240px]">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                title: e.target.value,
                              }))
                            }
                            placeholder="Title / Role / Skill Group"
                            className="h-8 px-2.5 rounded-lg border text-xs font-semibold outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <input
                            type="text"
                            value={item.subtitle}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                subtitle: e.target.value,
                              }))
                            }
                            placeholder="Company / School / Org"
                            className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <input
                            type="text"
                            value={item.location}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                location: e.target.value,
                              }))
                            }
                            placeholder="Location"
                            className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <input
                            type="text"
                            value={item.dateText}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                dateText: e.target.value,
                              }))
                            }
                            placeholder="Date range (e.g. 2022 — Present)"
                            className="h-8 px-2.5 rounded-lg border text-xs font-mono-tabular outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                        </div>

                        <div className="relative flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setUsagePopoverKey(popoverOpen ? null : item.id)
                            }
                            className="h-8 px-2.5 rounded-lg border text-[11px] font-mono-tabular inline-flex items-center gap-1.5 cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color:
                                linkedResumes.length > 0
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                            title="Show linked resumes"
                          >
                            <Link2 className="w-3 h-3" />
                            <span>
                              Used in {linkedResumes.length}{" "}
                              {linkedResumes.length === 1 ? "resume" : "resumes"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBank((prev) => ({
                                ...prev,
                                items: prev.items.filter(
                                  (i) => i.id !== item.id,
                                ),
                              }))
                            }
                            className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--danger)",
                            }}
                            aria-label="Delete career piece"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          {popoverOpen && (
                            <div
                              className="absolute right-0 top-9 z-30 w-60 p-2 rounded-xl border shadow-lg space-y-1"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div
                                className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Linked Resumes
                              </div>
                              {linkedResumes.length === 0 ? (
                                <div
                                  className="text-xs px-1.5 py-1"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Not linked to any resume yet.
                                </div>
                              ) : (
                                linkedResumes.map((r) => (
                                  <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => {
                                      setUsagePopoverKey(null);
                                      onOpenResume(r.id);
                                    }}
                                    className="w-full text-left px-2 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)] truncate cursor-pointer"
                                  >
                                    {r.title}
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Named Variant Switcher Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span
                          className="text-[11px] font-medium mr-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Variants:
                        </span>
                        {item.variants.map((v) => {
                          const isSelected = v.id === activeVar?.id;
                          const isDefaultVar = v.id === item.defaultVariantId;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setSelectedVariantByItem((prev) => ({
                                  ...prev,
                                  [item.id]: v.id,
                                }))
                              }
                              className="h-7 px-2.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                              style={{
                                backgroundColor: isSelected
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                                borderColor: isSelected
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: isSelected
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {isDefaultVar && (
                                <Check className="w-3 h-3 shrink-0" />
                              )}
                              <span>{v.name}</span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => {
                            const newVarId = createResumeUid("var");
                            const cloned: ResumeBankItemVariant = activeVar
                              ? {
                                  ...structuredCloneSafe(activeVar),
                                  id: newVarId,
                                  name: `Variant ${item.variants.length + 1}`,
                                  bullets: activeVar.bullets.map((b) => ({
                                    ...b,
                                    id: createResumeUid("blt"),
                                  })),
                                  updatedAt: new Date().toISOString(),
                                }
                              : {
                                  id: newVarId,
                                  name: `Variant ${item.variants.length + 1}`,
                                  summary: "",
                                  bullets: [],
                                  tags: [],
                                  updatedAt: new Date().toISOString(),
                                };
                            updateItem(item.id, (it) => ({
                              ...it,
                              variants: [...it.variants, cloned],
                            }));
                            setSelectedVariantByItem((prev) => ({
                              ...prev,
                              [item.id]: newVarId,
                            }));
                          }}
                          className="h-7 px-2 rounded-full border border-dashed text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <Copy className="w-3 h-3" />
                          <span>New Variant</span>
                        </button>
                      </div>

                      {/* Active Variant Editor */}
                      {activeVar && (
                        <div
                          className="p-3 rounded-xl border space-y-2.5"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Variant Name:
                              </span>
                              <input
                                type="text"
                                value={activeVar.name}
                                onChange={(e) =>
                                  updateVariant(item.id, activeVar.id, (v) => ({
                                    ...v,
                                    name: e.target.value,
                                  }))
                                }
                                className="h-7 px-2 rounded-lg border text-xs font-medium outline-none w-40"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              />
                            </div>

                            <div className="flex items-center gap-1.5">
                              {item.defaultVariantId !== activeVar.id && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateItem(item.id, (it) => ({
                                      ...it,
                                      defaultVariantId: activeVar.id,
                                    }))
                                  }
                                  className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  Set Default
                                </button>
                              )}
                              {item.variants.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateItem(item.id, (it) => {
                                      const remaining = it.variants.filter(
                                        (v) => v.id !== activeVar.id,
                                      );
                                      return {
                                        ...it,
                                        variants: remaining,
                                        defaultVariantId:
                                          it.defaultVariantId === activeVar.id
                                            ? remaining[0].id
                                            : it.defaultVariantId,
                                      };
                                    });
                                  }}
                                  className="h-7 px-2 rounded-lg border text-[11px] cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--danger)",
                                  }}
                                >
                                  Remove Variant
                                </button>
                              )}
                            </div>
                          </div>

                          <textarea
                            value={activeVar.summary}
                            onChange={(e) =>
                              updateVariant(item.id, activeVar.id, (v) => ({
                                ...v,
                                summary: e.target.value,
                              }))
                            }
                            rows={item.kind === "summary" ? 3 : 2}
                            placeholder={
                              item.kind === "summary"
                                ? "Write tailored professional summary…"
                                : "Optional brief summary / context…"
                            }
                            className="w-full p-2.5 rounded-lg border text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />

                          {/* Bullets Editor */}
                          {item.kind !== "summary" && item.kind !== "skills" && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span
                                  className="text-[11px] font-medium"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Impact Bullets ({activeVar.bullets.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateVariant(
                                      item.id,
                                      activeVar.id,
                                      (v) => ({
                                        ...v,
                                        bullets: [
                                          ...v.bullets,
                                          {
                                            id: createResumeUid("blt"),
                                            text: "",
                                          },
                                        ],
                                      }),
                                    )
                                  }
                                  className="text-[11px] font-medium cursor-pointer"
                                  style={{ color: "var(--accent)" }}
                                >
                                  + Add Bullet
                                </button>
                              </div>

                              {activeVar.bullets.map((b, bIdx) => (
                                <div
                                  key={b.id}
                                  className="flex items-start gap-1.5"
                                >
                                  <textarea
                                    value={b.text}
                                    onChange={(e) =>
                                      updateVariant(
                                        item.id,
                                        activeVar.id,
                                        (v) => ({
                                          ...v,
                                          bullets: v.bullets.map((bl) =>
                                            bl.id === b.id
                                              ? { ...bl, text: e.target.value }
                                              : bl,
                                          ),
                                        }),
                                      )
                                    }
                                    rows={2}
                                    placeholder="Led X to achieve Y by doing Z…"
                                    className="flex-1 p-2 rounded-lg border text-xs leading-snug outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                  <div className="flex flex-col gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={bIdx === 0}
                                      onClick={() =>
                                        updateVariant(
                                          item.id,
                                          activeVar.id,
                                          (v) => {
                                            const copy = [...v.bullets];
                                            const [m] = copy.splice(bIdx, 1);
                                            copy.splice(bIdx - 1, 0, m);
                                            return { ...v, bullets: copy };
                                          },
                                        )
                                      }
                                      className="h-6 w-6 rounded border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                      }}
                                      aria-label="Move bullet up"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        bIdx === activeVar.bullets.length - 1
                                      }
                                      onClick={() =>
                                        updateVariant(
                                          item.id,
                                          activeVar.id,
                                          (v) => {
                                            const copy = [...v.bullets];
                                            const [m] = copy.splice(bIdx, 1);
                                            copy.splice(bIdx + 1, 0, m);
                                            return { ...v, bullets: copy };
                                          },
                                        )
                                      }
                                      className="h-6 w-6 rounded border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                      }}
                                      aria-label="Move bullet down"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateVariant(
                                        item.id,
                                        activeVar.id,
                                        (v) => ({
                                          ...v,
                                          bullets: v.bullets.filter(
                                            (bl) => bl.id !== b.id,
                                          ),
                                        }),
                                      )
                                    }
                                    className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                                    style={{ color: "var(--danger)" }}
                                    aria-label="Delete bullet"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Tags / Skills input */}
                          <label className="block space-y-1">
                            <span
                              className="text-[11px] font-medium block"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {item.kind === "skills"
                                ? "Skills (comma-separated)"
                                : "Tags (comma-separated)"}
                            </span>
                            <input
                              type="text"
                              value={activeVar.tags.join(", ")}
                              onChange={(e) =>
                                updateVariant(item.id, activeVar.id, (v) => ({
                                  ...v,
                                  tags: e.target.value
                                    .split(",")
                                    .map((t) => t.trim())
                                    .filter(Boolean),
                                }))
                              }
                              placeholder="TypeScript, React, Systems Design"
                              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
