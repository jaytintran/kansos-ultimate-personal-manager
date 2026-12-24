import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Globe,
  GripVertical,
  LayoutGrid,
  Link2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioHeaderProfile,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import { dossierUid, propagateBioHeaderToResumes } from "../../../lib/dossierUtils";
import { HeaderPhotoControl } from "../HeaderPhotoControl";
import {
  BioTwoPaneShell,
  BioUsagePill,
  DraftInput,
  FieldLabel,
  reorderById,
  useBioListDnd,
  type BioUsageEntry,
} from "./bioWorkspaceShared";

interface BioHeadersWorkspaceProps {
  bio: DossierBio;
  resumes: DossierResume[];
  usageIndex: Map<string, BioUsageEntry[]>;
  globalSearchQuery: string;
  pinnedOnly: boolean;
  jumpId?: string | null;
  jumpNonce?: number | null;
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const BioHeadersWorkspace = memo<BioHeadersWorkspaceProps>(
  ({
    bio,
    resumes,
    usageIndex,
    globalSearchQuery,
    pinnedOnly,
    jumpId,
    jumpNonce,
    onCommit,
    onOpenResume,
    onToast,
  }) => {
    const [selectedId, setSelectedId] = useState<string | null>(
      () => bio.headers[0]?.id ?? null,
    );
    const [localSearch, setLocalSearch] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);

    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const query = (localSearch || globalSearchQuery).trim().toLowerCase();
    const visibleHeaders = useMemo(() => {
      return bio.headers.filter((h) => {
        if (pinnedOnly && !h.pinned) return false;
        if (!query) return true;
        return (
          h.label.toLowerCase().includes(query) ||
          h.fullName.toLowerCase().includes(query) ||
          h.headline.toLowerCase().includes(query) ||
          h.email.toLowerCase().includes(query) ||
          h.location.toLowerCase().includes(query)
        );
      });
    }, [bio.headers, pinnedOnly, query]);

    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpId || jumpNonce == null || lastJumpRef.current === jumpNonce) return;
      if (!bio.headers.some((h) => h.id === jumpId)) return;
      lastJumpRef.current = jumpNonce;
      setLocalSearch("");
      setSelectedId(jumpId);
    }, [jumpId, jumpNonce, bio.headers]);

    const selectedHeader = useMemo(
      () =>
        selectedId
          ? bio.headers.find((h) => h.id === selectedId) ?? null
          : null,
      [bio.headers, selectedId],
    );

    const patchHeader = useCallback(
      (headerId: string, patch: Partial<BioHeaderProfile>) => {
        const curBio = bioRef.current;
        const target = curBio.headers.find((h) => h.id === headerId);
        if (!target) return;
        const updated: BioHeaderProfile = {
          ...target,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        const nextBio: DossierBio = {
          ...curBio,
          headers: curBio.headers.map((h) => (h.id === headerId ? updated : h)),
        };
        onCommit(nextBio, propagateBioHeaderToResumes(updated, resumesRef.current));
      },
      [onCommit],
    );

    const handleCreate = useCallback(() => {
      const curBio = bioRef.current;
      const now = new Date().toISOString();
      const first = curBio.headers[0];
      const created: BioHeaderProfile = {
        id: dossierUid("hdr"),
        label: `Profile ${curBio.headers.length + 1}`,
        fullName: first?.fullName ?? "",
        headline: "",
        email: first?.email ?? "",
        phone: first?.phone ?? "",
        location: first?.location ?? "",
        website: first?.website ?? "",
        links: [],
        updatedAt: now,
      };
      onCommit({ ...curBio, headers: [created, ...curBio.headers] });
      setSelectedId(created.id);
      setMobileOpen(false);
      onToast("Created header profile", "success");
    }, [onCommit, onToast]);

    const handleDelete = useCallback(
      (headerId: string) => {
        const curBio = bioRef.current;
        const remaining = curBio.headers.filter((h) => h.id !== headerId);
        onCommit({ ...curBio, headers: remaining });
        setSelectedId((prev) =>
          prev === headerId ? (remaining[0]?.id ?? null) : prev,
        );
        onToast("Deleted header profile", "neutral");
      },
      [onCommit, onToast],
    );

    const dnd = useBioListDnd({
      onReorderRow: (draggedId, targetId, pos) => {
        const curBio = bioRef.current;
        onCommit({
          ...curBio,
          headers: reorderById(curBio.headers, draggedId, targetId, pos),
        });
      },
    });

    const sidebar = (
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          className="shrink-0 p-3 border-b space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Profiles ({visibleHeaders.length})
            </span>
            <button
              type="button"
              onClick={handleCreate}
              className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          <div
            className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter headers..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setMobileOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor:
                selectedId === null ? "var(--accent-soft)" : "transparent",
              color:
                selectedId === null ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>All overview</span>
            </span>
            <span className="text-[11px] tabular-nums opacity-75">
              {visibleHeaders.length}
            </span>
          </button>

          <div
            className="my-1.5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {visibleHeaders.map((hdr) => {
            const active = selectedId === hdr.id;
            const usage = usageIndex.get(hdr.id);
            const insertPos =
              dnd.dropTarget?.kind === "row" &&
              dnd.dropTarget.targetId === hdr.id
                ? dnd.dropTarget.position
                : null;
            const isDragging = dnd.activeDrag?.item.id === hdr.id;

            return (
              <div
                key={hdr.id}
                ref={(el) => dnd.registerRowRef(hdr.id, el)}
                onClick={() => {
                  setSelectedId(hdr.id);
                  setMobileOpen(false);
                }}
                className="group relative flex items-center gap-2 px-1.5 py-2 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  opacity: isDragging ? 0.35 : 1,
                }}
              >
                {insertPos && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1.5 right-1.5 h-[2px] rounded-full ${
                      insertPos === "before" ? "-top-px" : "-bottom-px"
                    }`}
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span
                  onPointerDown={(e) =>
                    dnd.startDrag(
                      { id: hdr.id, label: hdr.label || hdr.fullName || "Header" },
                      e,
                    )
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded opacity-30 group-hover:opacity-80 cursor-grab active:cursor-grabbing shrink-0 touch-none"
                  style={{ color: "var(--text-muted)" }}
                  title="Drag to reorder"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                {hdr.photoUrl ? (
                  <img
                    src={hdr.photoUrl}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover shrink-0 border"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                ) : (
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {getInitials(hdr.fullName || hdr.label)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-medium truncate flex items-center gap-1"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <span className="truncate">
                      {hdr.label || "Untitled Profile"}
                    </span>
                    {hdr.pinned && (
                      <Star
                        className="w-2.5 h-2.5 fill-current shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {hdr.fullName || hdr.headline || "No name yet"}
                  </div>
                </div>

                <BioUsagePill
                  entries={usage}
                  onOpenResume={onOpenResume}
                  compact
                />
              </div>
            );
          })}

          {visibleHeaders.length === 0 && (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching headers.
            </div>
          )}
        </div>
      </div>
    );

    const renderPreviewStrip = (hdr: BioHeaderProfile) => {
      const contactBits = [
        hdr.email,
        hdr.phone,
        hdr.location,
        hdr.website,
      ].filter(Boolean);
      return (
        <div
          className="rounded-xl border px-5 py-4 flex items-center gap-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {hdr.photoUrl ? (
            <img
              src={hdr.photoUrl}
              alt={hdr.fullName || "Profile photo"}
              className="w-12 h-12 rounded-full object-cover shrink-0 border"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          ) : (
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 border"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {getInitials(hdr.fullName || hdr.label)}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className="text-base font-semibold tracking-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {hdr.fullName || "Your Full Name"}
              </span>
              <span
                className="text-xs truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {hdr.headline || "Add a role headline"}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {contactBits.length > 0 ? (
                contactBits.map((bit, i) => (
                  <span key={`${bit}-${i}`} className="truncate max-w-[220px]">
                    {bit}
                  </span>
                ))
              ) : (
                <span>Email, phone, location, and website preview here</span>
              )}
              {hdr.links
                .filter((l) => l.label || l.url)
                .map((l) => (
                  <span
                    key={l.id}
                    className="inline-flex items-center gap-1"
                    style={{ color: "var(--accent)" }}
                  >
                    <Link2 className="w-2.5 h-2.5" />
                    <span>{l.label || l.url}</span>
                  </span>
                ))}
            </div>
          </div>
        </div>
      );
    };

    return (
      <>
        <BioTwoPaneShell
          mobileLabel="Headers"
          mobileOpen={mobileOpen}
          onSetMobileOpen={setMobileOpen}
          sidebar={sidebar}
        >
          {selectedHeader ? (
            <div
              key={selectedHeader.id}
              data-search-target-id={selectedHeader.id}
              className="w-full space-y-5 pb-12"
            >
              {/* Top Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Header Profile
                  </div>
                  <h2
                    className="text-lg font-semibold tracking-tight truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {selectedHeader.label || "Untitled Profile"}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <BioUsagePill
                    entries={usageIndex.get(selectedHeader.id)}
                    onOpenResume={onOpenResume}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchHeader(selectedHeader.id, {
                        pinned: !selectedHeader.pinned,
                      })
                    }
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: selectedHeader.pinned
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title={selectedHeader.pinned ? "Unstar" : "Star"}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${selectedHeader.pinned ? "fill-current" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedHeader.id)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Delete header"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Compact Live Resume Preview Strip */}
              {renderPreviewStrip(selectedHeader)}

              {/* Spacious Labeled 2-Column Form */}
              <div
                className="rounded-xl border p-5 space-y-5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <HeaderPhotoControl
                  mode="bio"
                  photoUrl={selectedHeader.photoUrl}
                  onChange={(patch) => patchHeader(selectedHeader.id, patch)}
                  onToast={onToast}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel hint="Internal name">Profile Label</FieldLabel>
                    <DraftInput
                      value={selectedHeader.label}
                      onCommit={(label) =>
                        patchHeader(selectedHeader.id, { label })
                      }
                      placeholder="e.g. Senior Backend"
                    />
                  </div>
                  <div>
                    <FieldLabel>Full Name</FieldLabel>
                    <DraftInput
                      value={selectedHeader.fullName}
                      onCommit={(fullName) =>
                        patchHeader(selectedHeader.id, { fullName })
                      }
                      placeholder="Jane Doe"
                      className="font-medium"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <FieldLabel>Role Headline / Tagline</FieldLabel>
                    <DraftInput
                      value={selectedHeader.headline}
                      onCommit={(headline) =>
                        patchHeader(selectedHeader.id, { headline })
                      }
                      placeholder="Staff Engineer · Distributed Systems & AI"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3 h-3" /> Email
                      </span>
                    </FieldLabel>
                    <DraftInput
                      type="email"
                      value={selectedHeader.email}
                      onCommit={(email) =>
                        patchHeader(selectedHeader.id, { email })
                      }
                      placeholder="you@domain.com"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Phone
                      </span>
                    </FieldLabel>
                    <DraftInput
                      value={selectedHeader.phone}
                      onCommit={(phone) =>
                        patchHeader(selectedHeader.id, { phone })
                      }
                      placeholder="+1 (555) 123-4567"
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Location
                      </span>
                    </FieldLabel>
                    <DraftInput
                      value={selectedHeader.location}
                      onCommit={(location) =>
                        patchHeader(selectedHeader.id, { location })
                      }
                      placeholder="San Francisco, CA"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3 h-3" /> Website
                      </span>
                    </FieldLabel>
                    <DraftInput
                      value={selectedHeader.website}
                      onCommit={(website) =>
                        patchHeader(selectedHeader.id, { website })
                      }
                      placeholder="https://yoursite.com"
                    />
                  </div>
                </div>

                {/* Links Editor */}
                <div
                  className="pt-4 border-t space-y-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Social &amp; Portfolio Links ({selectedHeader.links.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        patchHeader(selectedHeader.id, {
                          links: [
                            ...selectedHeader.links,
                            { id: dossierUid("lnk"), label: "", url: "" },
                          ],
                        })
                      }
                      className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--accent)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add link</span>
                    </button>
                  </div>

                  {selectedHeader.links.length === 0 ? (
                    <div
                      className="text-xs py-2"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No extra links added yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedHeader.links.map((lnk) => (
                        <div
                          key={lnk.id}
                          className="grid grid-cols-[140px_1fr_auto] gap-2 items-center"
                        >
                          <DraftInput
                            value={lnk.label}
                            onCommit={(label) =>
                              patchHeader(selectedHeader.id, {
                                links: selectedHeader.links.map((x) =>
                                  x.id === lnk.id ? { ...x, label } : x,
                                ),
                              })
                            }
                            placeholder="Label (GitHub)"
                          />
                          <DraftInput
                            value={lnk.url}
                            onCommit={(url) =>
                              patchHeader(selectedHeader.id, {
                                links: selectedHeader.links.map((x) =>
                                  x.id === lnk.id ? { ...x, url } : x,
                                ),
                              })
                            }
                            placeholder="https://github.com/..."
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchHeader(selectedHeader.id, {
                                links: selectedHeader.links.filter(
                                  (x) => x.id !== lnk.id,
                                ),
                              })
                            }
                            className="h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-muted)",
                            }}
                            aria-label="Remove link"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pb-12">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Personal Headers
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Choose a profile to edit or create a role-specific header.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Header</span>
                </button>
              </div>

              {visibleHeaders.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-14 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No personal headers yet. Click Add Header to create one.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {visibleHeaders.map((hdr) => (
                    <div
                      key={hdr.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(hdr.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(hdr.id);
                        }
                      }}
                      className="rounded-xl border p-4 text-left space-y-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {hdr.photoUrl ? (
                            <img
                              src={hdr.photoUrl}
                              alt=""
                              className="w-8 h-8 rounded-full object-cover shrink-0 border"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                          ) : (
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              {getInitials(hdr.fullName || hdr.label)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {hdr.label || "Untitled Profile"}
                            </div>
                            <div
                              className="text-[11px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {hdr.fullName || "No name"}
                            </div>
                          </div>
                        </div>
                        <BioUsagePill
                          entries={usageIndex.get(hdr.id)}
                          onOpenResume={onOpenResume}
                          compact
                        />
                      </div>
                      {hdr.headline && (
                        <div
                          className="text-xs truncate"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {hdr.headline}
                        </div>
                      )}
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {[hdr.email, hdr.location, hdr.website]
                          .filter(Boolean)
                          .join(" · ") || "No contact details yet"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </BioTwoPaneShell>
        {dnd.dragGhost}
      </>
    );
  },
);
BioHeadersWorkspace.displayName = "BioHeadersWorkspace";
