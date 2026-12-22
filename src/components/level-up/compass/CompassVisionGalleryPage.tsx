import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  Pencil,
  Pin,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CompassNorthStar,
  CompassVisionCategory,
  CompassVisionPhoto,
} from "../../../types";
import {
  DEFAULT_VISION_CATEGORIES,
  getSortedVisionPhotos,
  NORTH_STAR_META,
} from "../../../lib/compassUtils";
import { levelUpUid } from "../../../lib/levelUpUtils";
import { CompassImage, compressAndStoreVisionImage } from "./CompassImage";

interface CompassVisionGalleryPageProps {
  star: CompassNorthStar;
  onBack: () => void;
  onUpdate: (patch: Partial<CompassNorthStar>) => void;
  onToast: (message: string, tone?: "neutral" | "success") => void;
  embedded?: boolean;
}

export const CompassVisionGalleryPage: React.FC<CompassVisionGalleryPageProps> = ({
  star,
  onBack,
  onUpdate,
  onToast,
  embedded = false,
}) => {
  const categories =
    star.visionCategories && star.visionCategories.length > 0
      ? star.visionCategories
      : DEFAULT_VISION_CATEGORIES;
  const allPhotos = useMemo(
    () => getSortedVisionPhotos(star.visionPhotos),
    [star.visionPhotos],
  );

  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [photoModalState, setPhotoModalState] = useState<{
    open: boolean;
    editing?: CompassVisionPhoto | null;
  }>({ open: false });
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const catById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const visiblePhotos = useMemo(() => {
    if (activeCategoryId === "all") return allPhotos;
    return allPhotos.filter((p) => p.categoryId === activeCategoryId);
  }, [allPhotos, activeCategoryId]);

  const achievedCount = useMemo(
    () => allPhotos.filter((p) => p.achieved).length,
    [allPhotos],
  );

  const lightboxIndex = lightboxId
    ? visiblePhotos.findIndex((p) => p.id === lightboxId)
    : -1;
  const lightboxPhoto = lightboxIndex >= 0 ? visiblePhotos[lightboxIndex] : null;

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxId(null);
      else if (e.key === "ArrowLeft" && visiblePhotos.length > 1) {
        const prev =
          (lightboxIndex - 1 + visiblePhotos.length) % visiblePhotos.length;
        setLightboxId(visiblePhotos[prev].id);
      } else if (e.key === "ArrowRight" && visiblePhotos.length > 1) {
        const next = (lightboxIndex + 1) % visiblePhotos.length;
        setLightboxId(visiblePhotos[next].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxPhoto, lightboxIndex, visiblePhotos]);

  const savePhotos = (next: CompassVisionPhoto[]) => {
    onUpdate({ visionPhotos: next, updatedAt: new Date().toISOString() });
  };

  const togglePin = (id: string) => {
    const now = new Date().toISOString();
    savePhotos(
      (star.visionPhotos ?? []).map((p) =>
        p.id === id ? { ...p, pinned: !p.pinned, updatedAt: now } : p,
      ),
    );
  };

  const toggleAchieved = (id: string) => {
    const now = new Date().toISOString();
    savePhotos(
      (star.visionPhotos ?? []).map((p) =>
        p.id === id ? { ...p, achieved: !p.achieved, updatedAt: now } : p,
      ),
    );
  };

  const deletePhoto = (id: string) => {
    savePhotos((star.visionPhotos ?? []).filter((p) => p.id !== id));
    if (lightboxId === id) setLightboxId(null);
    onToast("Removed photo from Vision gallery");
  };

  const handleSavePhoto = (
    draft: Omit<CompassVisionPhoto, "id" | "createdAt" | "updatedAt">,
    editingId?: string,
  ) => {
    const now = new Date().toISOString();
    if (editingId) {
      savePhotos(
        (star.visionPhotos ?? []).map((p) =>
          p.id === editingId ? { ...p, ...draft, updatedAt: now } : p,
        ),
      );
      onToast("Updated Vision photo", "success");
    } else {
      const created: CompassVisionPhoto = {
        ...draft,
        id: levelUpUid("vimg"),
        createdAt: now,
        updatedAt: now,
      };
      savePhotos([created, ...(star.visionPhotos ?? [])]);
      onToast("Added photo to Vision gallery", "success");
    }
    setPhotoModalState({ open: false });
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div
        className={
          embedded
            ? "px-4 py-4 pb-12 space-y-4"
            : "max-w-6xl mx-auto px-4 sm:px-8 py-6 pb-20 space-y-6"
        }
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 -ml-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{embedded ? "Back" : "Back to Compass"}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoriesOpen(true)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-secondary)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Categories</span>
            </button>
            <button
              type="button"
              onClick={() => setPhotoModalState({ open: true, editing: null })}
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Photo</span>
            </button>
          </div>
        </div>

        {/* Vision Header */}
        <header
          className="rounded-xl border p-5 sm:p-6 space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--accent)" }}
            >
              North Star · Vision Gallery
            </span>
            <input
              type="text"
              value={star.horizon}
              onChange={(e) =>
                onUpdate({
                  horizon: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder={NORTH_STAR_META.vision.horizonPlaceholder}
              className="text-xs text-right bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none px-1 py-0.5 w-44"
              style={{ color: "var(--text-muted)" }}
            />
          </div>

          <textarea
            rows={1}
            value={star.statement}
            onChange={(e) =>
              onUpdate({
                statement: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            placeholder="Describe the life, places, home, and atmosphere you are building toward…"
            className="w-full resize-none bg-transparent text-xl sm:text-2xl font-semibold leading-snug tracking-tight focus:outline-none placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />

          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {/* Category Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setActiveCategoryId("all")}
                className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    activeCategoryId === "all"
                      ? "var(--bg-elevated)"
                      : "transparent",
                  color:
                    activeCategoryId === "all"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow:
                    activeCategoryId === "all" ? "var(--shadow-card)" : "none",
                }}
              >
                All <span className="tabular-nums opacity-70">{allPhotos.length}</span>
              </button>
              {categories.map((cat) => {
                const count = allPhotos.filter(
                  (p) => p.categoryId === cat.id,
                ).length;
                const active = activeCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategoryId(cat.id)}
                    className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: active
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                      boxShadow: active ? "var(--shadow-card)" : "none",
                    }}
                  >
                    {cat.name}{" "}
                    <span className="tabular-nums opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>

            {allPhotos.length > 0 && (
              <span
                className="text-[11px] tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {allPhotos.length} {allPhotos.length === 1 ? "photo" : "photos"}
                {achievedCount > 0 ? ` · ${achievedCount} achieved` : ""}
              </span>
            )}
          </div>
        </header>

        {/* Masonry Gallery */}
        {visiblePhotos.length === 0 ? (
          <div
            className="rounded-xl border border-dashed px-6 py-14 text-center space-y-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div
              className="w-11 h-11 rounded-xl border flex items-center justify-center mx-auto"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--accent)",
              }}
            >
              <ImagePlus className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                {activeCategoryId === "all"
                  ? "Your Vision board is ready for photos"
                  : `No photos in ${catById.get(activeCategoryId)?.name ?? "this category"} yet`}
              </p>
              <p className="text-xs max-w-md mx-auto" style={{ color: "var(--text-muted)" }}>
                Upload images from your device or paste links of places you want to visit, your dream home, or things you want to bring into your life.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhotoModalState({ open: true, editing: null })}
              className="h-8 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add first photo</span>
            </button>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
            {visiblePhotos.map((photo) => {
              const cat = photo.categoryId ? catById.get(photo.categoryId) : null;
              return (
                <figure
                  key={photo.id}
                  className="break-inside-avoid rounded-xl border overflow-hidden group"
                  style={{
                    contain: "layout paint",
                    backgroundColor: "var(--bg-surface)",
                    borderColor: photo.pinned
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {/* Image Container */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setLightboxId(photo.id)}
                      className="block w-full cursor-zoom-in focus:outline-none"
                      aria-label={`View ${photo.title || "Vision photo"}`}
                    >
                      <CompassImage
                        src={photo.imageUrl}
                        alt={photo.title || "Vision photo"}
                        className="w-full h-auto block object-cover min-h-[140px]"
                      />
                    </button>

                    {/* Subtle Top-Right Action Controls (no blur filters for 60fps scroll) */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-150">
                      <button
                        type="button"
                        onClick={() => togglePin(photo.id)}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: photo.pinned
                            ? "var(--accent)"
                            : "rgba(15, 15, 18, 0.72)",
                          borderColor: "rgba(255,255,255,0.22)",
                          color: photo.pinned ? "var(--accent-fg)" : "#fff",
                        }}
                        title={photo.pinned ? "Unpin favorite" : "Pin favorite first"}
                        aria-label={photo.pinned ? "Unpin favorite" : "Pin favorite first"}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAchieved(photo.id)}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: photo.achieved
                            ? "var(--success, #16a34a)"
                            : "rgba(15, 15, 18, 0.72)",
                          borderColor: "rgba(255,255,255,0.22)",
                          color: "#fff",
                        }}
                        title={photo.achieved ? "Mark unachieved" : "Mark achieved"}
                        aria-label={photo.achieved ? "Mark unachieved" : "Mark achieved"}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoModalState({ open: true, editing: photo })
                        }
                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "rgba(15, 15, 18, 0.72)",
                          borderColor: "rgba(255,255,255,0.22)",
                          color: "#fff",
                        }}
                        title="Edit photo details"
                        aria-label="Edit photo details"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Persistent subtle marker when pinned or achieved */}
                    {(photo.pinned || photo.achieved) && (
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1 pointer-events-none">
                        {photo.pinned && (
                          <span
                            className="h-5 px-1.5 rounded text-[10px] font-medium inline-flex items-center gap-1"
                            style={{
                              backgroundColor: "rgba(15, 15, 18, 0.76)",
                              color: "#fff",
                            }}
                          >
                            <Pin className="w-2.5 h-2.5" />
                            Pinned
                          </span>
                        )}
                        {photo.achieved && (
                          <span
                            className="h-5 px-1.5 rounded text-[10px] font-medium inline-flex items-center gap-1"
                            style={{
                              backgroundColor: "rgba(22, 163, 74, 0.88)",
                              color: "#fff",
                            }}
                          >
                            <Check className="w-2.5 h-2.5" />
                            Achieved
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Caption */}
                  <figcaption className="p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        className="text-sm font-semibold leading-snug"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {photo.title || "Untitled Vision"}
                      </h4>
                      {photo.horizon?.trim() && (
                        <span
                          className="text-[11px] tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {photo.horizon}
                        </span>
                      )}
                    </div>

                    {photo.description.trim() && (
                      <p
                        className="text-xs leading-relaxed whitespace-pre-line"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {photo.description}
                      </p>
                    )}

                    {cat && (
                      <div
                        className="text-[11px] pt-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {cat.name}
                      </div>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Photo Modal */}
      {photoModalState.open && (
        <VisionPhotoModal
          categories={categories}
          defaultCategoryId={
            activeCategoryId === "all"
              ? categories[0]?.id ?? null
              : activeCategoryId
          }
          editing={photoModalState.editing ?? null}
          onClose={() => setPhotoModalState({ open: false })}
          onSave={handleSavePhoto}
          onDelete={
            photoModalState.editing
              ? () => {
                  const id = photoModalState.editing!.id;
                  setPhotoModalState({ open: false });
                  deletePhoto(id);
                }
              : undefined
          }
        />
      )}

      {/* Manage Categories Modal */}
      {categoriesOpen && (
        <VisionCategoriesModal
          categories={categories}
          photos={allPhotos}
          onClose={() => setCategoriesOpen(false)}
          onSave={(nextCats) => {
            const validIds = new Set(nextCats.map((c) => c.id));
            onUpdate({
              visionCategories: nextCats,
              visionPhotos: (star.visionPhotos ?? []).map((p) =>
                p.categoryId && !validIds.has(p.categoryId)
                  ? { ...p, categoryId: null }
                  : p,
              ),
              updatedAt: new Date().toISOString(),
            });
            if (activeCategoryId !== "all" && !validIds.has(activeCategoryId)) {
              setActiveCategoryId("all");
            }
            onToast("Updated Vision categories", "success");
          }}
        />
      )}

      {/* Full-Screen Lightbox Viewer */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
          onClick={() => setLightboxId(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title || "Vision photo viewer"}
        >
          {/* Lightbox Top Bar */}
          <div
            className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs text-white/75 tabular-nums">
              {lightboxIndex + 1} / {visiblePhotos.length}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => togglePin(lightboxPhoto.id)}
                className="h-8 px-2.5 rounded-lg border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/10"
                style={{
                  backgroundColor: lightboxPhoto.pinned
                    ? "var(--accent)"
                    : "transparent",
                }}
              >
                <Pin className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {lightboxPhoto.pinned ? "Pinned" : "Pin"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => toggleAchieved(lightboxPhoto.id)}
                className="h-8 px-2.5 rounded-lg border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/10"
                style={{
                  backgroundColor: lightboxPhoto.achieved
                    ? "#16a34a"
                    : "transparent",
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {lightboxPhoto.achieved ? "Achieved" : "Mark achieved"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = lightboxPhoto;
                  setLightboxId(null);
                  setPhotoModalState({ open: true, editing: target });
                }}
                className="h-8 px-2.5 rounded-lg border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/10"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxId(null)}
                className="h-8 w-8 rounded-lg border border-white/20 flex items-center justify-center cursor-pointer hover:bg-white/10"
                aria-label="Close viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Image + Prev/Next */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center px-12 pb-2">
            {visiblePhotos.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const prev =
                    (lightboxIndex - 1 + visiblePhotos.length) %
                    visiblePhotos.length;
                  setLightboxId(visiblePhotos[prev].id);
                }}
                className="absolute left-3 sm:left-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <div
              className="max-h-full max-w-5xl flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <CompassImage
                src={lightboxPhoto.imageUrl}
                alt={lightboxPhoto.title || "Vision photo"}
                className="max-h-[70vh] max-w-full rounded-lg object-contain shadow-2xl"
              />
            </div>

            {visiblePhotos.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = (lightboxIndex + 1) % visiblePhotos.length;
                  setLightboxId(visiblePhotos[next].id);
                }}
                className="absolute right-3 sm:right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Next photo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Caption Bar */}
          <div
            className="px-6 py-4 max-w-3xl mx-auto text-center space-y-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">
              {lightboxPhoto.title || "Untitled Vision"}
            </h3>
            {lightboxPhoto.description.trim() && (
              <p className="text-sm text-white/80 leading-relaxed whitespace-pre-line">
                {lightboxPhoto.description}
              </p>
            )}
            <div className="text-xs text-white/60 flex items-center justify-center gap-2 pt-1">
              {lightboxPhoto.categoryId && catById.get(lightboxPhoto.categoryId) && (
                <span>{catById.get(lightboxPhoto.categoryId)!.name}</span>
              )}
              {lightboxPhoto.horizon?.trim() && (
                <>
                  {lightboxPhoto.categoryId && <span aria-hidden="true">·</span>}
                  <span>{lightboxPhoto.horizon}</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Add / Edit Photo Modal (Local Upload + Image URL Paste)
 * ============================================================================ */

const VisionPhotoModal: React.FC<{
  categories: CompassVisionCategory[];
  defaultCategoryId: string | null;
  editing: CompassVisionPhoto | null;
  onClose: () => void;
  onSave: (
    draft: Omit<CompassVisionPhoto, "id" | "createdAt" | "updatedAt">,
    editingId?: string,
  ) => void;
  onDelete?: () => void;
}> = ({
  categories,
  defaultCategoryId,
  editing,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [imageUrl, setImageUrl] = useState(editing?.imageUrl ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(
    editing ? editing.categoryId : defaultCategoryId,
  );
  const [horizon, setHorizon] = useState(editing?.horizon ?? "");
  const [achieved, setAchieved] = useState(Boolean(editing?.achieved));
  const [pinned, setPinned] = useState(Boolean(editing?.pinned));
  const [sourceMode, setSourceMode] = useState<"upload" | "url">(
    editing?.imageUrl && !editing.imageUrl.startsWith("kanso-idb-image://")
      ? "url"
      : "upload",
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const uri = await compressAndStoreVisionImage(file);
      setImageUrl(uri);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
      }
    } catch {
      setError("Could not process that image. Try another file or paste a URL.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) {
      setError("Upload a photo or paste an image URL first.");
      return;
    }
    onSave(
      {
        title: title.trim() || "Untitled Vision",
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        categoryId,
        horizon: horizon.trim(),
        achieved,
        pinned,
      },
      editing?.id,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit Vision photo" : "Add Vision photo"}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            {editing ? "Edit Vision Photo" : "Add Vision Photo"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Source Switch */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg border w-fit"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <button
              type="button"
              onClick={() => setSourceMode("upload")}
              className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  sourceMode === "upload" ? "var(--bg-elevated)" : "transparent",
                color:
                  sourceMode === "upload"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceMode("url")}
              className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  sourceMode === "url" ? "var(--bg-elevated)" : "transparent",
                color:
                  sourceMode === "url"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Image URL</span>
            </button>
          </div>

          {sourceMode === "upload" ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full rounded-xl border border-dashed py-6 px-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <Upload className="w-5 h-5" style={{ color: "var(--accent)" }} />
                <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                  {uploading ? "Compressing & saving…" : "Click to choose a photo from your device"}
                </span>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Saved locally & synced automatically with your workspace
                </span>
              </button>
            </div>
          ) : (
            <input
              type="url"
              value={imageUrl.startsWith("kanso-idb-image://") ? "" : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          )}

          {/* Live Preview */}
          {imageUrl.trim() && (
            <div
              className="rounded-xl border overflow-hidden max-h-48 flex items-center justify-center"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <CompassImage
                src={imageUrl}
                alt="Preview"
                className="w-full max-h-48 object-cover"
              />
            </div>
          )}

          {error && (
            <p className="text-xs" style={{ color: "var(--danger, #dc2626)" }}>
              {error}
            </p>
          )}

          {/* Fields */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Kyoto cedar courtyard, Quiet lakeside studio…"
              className="w-full h-9 px-3 rounded-lg border text-sm focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Why does this belong in your life? What feeling or moment does it represent?"
              className="w-full px-3 py-2 rounded-lg border text-xs leading-relaxed resize-y focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Category
              </label>
              <select
                value={categoryId ?? ""}
                onChange={(e) => setCategoryId(e.target.value || null)}
                className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Target Horizon (optional)
              </label>
              <input
                type="text"
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
                placeholder="e.g. 2028, Someday"
                className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--text-primary)" }}>
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Pin favorite first</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--text-primary)" }}>
              <input
                type="checkbox"
                checked={achieved}
                onChange={(e) => setAchieved(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Mark as achieved</span>
            </label>
          </div>
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--danger, #dc2626)" }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {editing ? "Save Changes" : "Add Photo"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

/* ============================================================================
 * Vision Categories Manager Modal
 * ============================================================================ */

const VisionCategoriesModal: React.FC<{
  categories: CompassVisionCategory[];
  photos: CompassVisionPhoto[];
  onClose: () => void;
  onSave: (next: CompassVisionCategory[]) => void;
}> = ({ categories, photos, onClose, onSave }) => {
  const [draft, setDraft] = useState<CompassVisionCategory[]>(
    categories.map((c, idx) => ({ ...c, sortOrder: idx })),
  );
  const [newName, setNewName] = useState("");

  const addCat = () => {
    const clean = newName.trim();
    if (!clean) return;
    setDraft((prev) => [
      ...prev,
      { id: levelUpUid("vcat"), name: clean, sortOrder: prev.length },
    ]);
    setNewName("");
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setDraft(next.map((c, i) => ({ ...c, sortOrder: i })));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Manage Vision categories"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Vision Categories
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
          {draft.map((cat, idx) => {
            const count = photos.filter((p) => p.categoryId === cat.id).length;
            return (
              <div key={cat.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={cat.name}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((c) =>
                        c.id === cat.id ? { ...c, name: e.target.value } : c,
                      ),
                    )
                  }
                  className="flex-1 h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                />
                <span
                  className="text-[11px] tabular-nums w-5 text-center"
                  style={{ color: "var(--text-muted)" }}
                >
                  {count}
                </span>
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  className="w-7 h-7 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-surface-hover)]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === draft.length - 1}
                  className="w-7 h-7 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-surface-hover)]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => prev.filter((c) => c.id !== cat.id))
                  }
                  className="w-7 h-7 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
                  style={{ color: "var(--text-muted)" }}
                  title="Delete category"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCat();
                }
              }}
              placeholder="New category name…"
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="button"
              onClick={addCat}
              className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-primary)",
              }}
            >
              Add
            </button>
          </div>
        </div>

        <div
          className="px-5 py-3 border-t flex justify-end gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(
                draft
                  .filter((c) => c.name.trim().length > 0)
                  .map((c, i) => ({ ...c, name: c.name.trim(), sortOrder: i })),
              );
              onClose();
            }}
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};
