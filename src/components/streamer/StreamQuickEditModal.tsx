import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, MonitorPlay, Star, X } from "lucide-react";
import { StreamItem } from "../../types";

interface StreamQuickEditModalProps {
  stream: StreamItem;
  allStreams: StreamItem[];
  onClose: () => void;
  onSave: (id: string, patch: Partial<StreamItem>) => void;
  onOpenFullDrawer: (id: string) => void;
}

export const StreamQuickEditModal: React.FC<StreamQuickEditModalProps> = ({
  stream,
  allStreams,
  onClose,
  onSave,
  onOpenFullDrawer,
}) => {
  const [customLabel, setCustomLabel] = useState(stream.customLabel || "");
  const [title, setTitle] = useState(stream.title || "");
  const [channel, setChannel] = useState(stream.channel || "");
  const [category, setCategory] = useState(stream.category || "General");
  const [tagsText, setTagsText] = useState((stream.tags || []).join(", "));
  const [favorite, setFavorite] = useState(Boolean(stream.favorite));
  const [rating, setRating] = useState<number>(stream.rating ?? 0);
  const [thumbBroken, setThumbBroken] = useState(false);

  useEffect(() => {
    setCustomLabel(stream.customLabel || "");
    setTitle(stream.title || "");
    setChannel(stream.channel || "");
    setCategory(stream.category || "General");
    setTagsText((stream.tags || []).join(", "));
    setFavorite(Boolean(stream.favorite));
    setRating(stream.rating ?? 0);
    setThumbBroken(false);
  }, [stream]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const existingTopics = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      const cat = s.category?.trim();
      if (cat) set.add(cat);
    }
    if (set.size === 0) {
      ["Subliminals", "Frequencies", "Deep Focus", "Sleep & Calm"].forEach((t) =>
        set.add(t),
      );
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allStreams]);

  const existingChannels = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      if (s.channel.trim()) set.add(s.channel.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allStreams]);

  const existingTags = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      for (const t of s.tags) {
        if (t.trim()) set.add(t.trim().toLowerCase());
      }
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 14);
  }, [allStreams]);

  const currentTagList = useMemo(
    () =>
      tagsText
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    [tagsText],
  );

  const handleToggleTagSuggestion = (tag: string) => {
    const set = new Set(currentTagList);
    if (set.has(tag)) set.delete(tag);
    else set.add(tag);
    setTagsText(Array.from(set).join(", "));
  };

  const buildPatch = (): Partial<StreamItem> => {
    const cleanedTags = Array.from(
      new Set(
        tagsText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
    return {
      customLabel: customLabel.trim(),
      title: title.trim() || stream.title,
      channel: channel.trim(),
      category: category.trim() || "General",
      tags: cleanedTags,
      favorite,
      rating,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(stream.id, buildPatch());
    onClose();
  };

  const handleOpenDrawerClick = () => {
    onSave(stream.id, buildPatch());
    onClose();
    onOpenFullDrawer(stream.id);
  };

  return (
    <div
      className="fixed inset-0 z-[75] hidden md:flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick edit stream details"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border flex flex-col overflow-hidden max-h-[88dvh]"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="w-16 aspect-video rounded-lg overflow-hidden border shrink-0 flex items-center justify-center"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {stream.thumbnailUrl && !thumbBroken ? (
              <img
                src={stream.thumbnailUrl}
                alt={customLabel || title || "Stream thumbnail"}
                referrerPolicy="no-referrer"
                onError={() => setThumbBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <MonitorPlay
                className="w-4 h-4"
                style={{ color: "var(--text-muted)" }}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-sm font-bold truncate">
              Quick Edit Stream
            </h2>
            <p
              className="text-[11px] truncate font-mono"
              style={{ color: "var(--text-muted)" }}
            >
              {stream.channel || stream.videoId}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFavorite((prev) => !prev)}
              className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: favorite
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
                borderColor: favorite
                  ? "var(--warning)"
                  : "var(--border-subtle)",
                color: favorite ? "var(--warning)" : "var(--text-muted)",
              }}
              title={favorite ? "Remove from favorites" : "Mark as favorite"}
              aria-label={favorite ? "Remove from favorites" : "Mark as favorite"}
            >
              <Star className={`w-4 h-4 ${favorite ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form
          id="stream-quick-edit-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                className="text-xs font-medium block"
                style={{ color: "var(--text-secondary)" }}
              >
                Custom Short Label
              </label>
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g. 528Hz Deep Clarity"
                autoFocus
                className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label
                className="text-xs font-medium block"
                style={{ color: "var(--text-secondary)" }}
              >
                Video Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Stream title"
                className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              className="text-xs font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              Channel / Creator
            </label>
            <input
              type="text"
              list="quick-edit-channel-suggestions"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              placeholder="e.g. Quadible Integrity"
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <datalist id="quick-edit-channel-suggestions">
              {existingChannels.map((ch) => (
                <option key={ch} value={ch} />
              ))}
            </datalist>
          </div>

          {/* Topic / Theme */}
          <div className="space-y-1.5">
            <label
              className="text-xs font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              Topic / Theme
            </label>
            <input
              type="text"
              list="quick-edit-topic-suggestions"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Abundance, Confidence, Sleep"
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <datalist id="quick-edit-topic-suggestions">
              {existingTopics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            {existingTopics.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {existingTopics.map((top) => {
                  const active =
                    category.trim().toLowerCase() === top.toLowerCase();
                  return (
                    <button
                      key={top}
                      type="button"
                      onClick={() => setCategory(top)}
                      className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {top}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <label
              className="text-xs font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="528hz, silent, overnight, booster"
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            {existingTags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {existingTags.map((tag) => {
                  const active = currentTagList.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTagSuggestion(tag)}
                      className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Rating & Favorite row */}
          <div className="pt-2 border-t flex items-center justify-between gap-3" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Personal Rating
                </span>
                {rating > 0 && (
                  <button
                    type="button"
                    onClick={() => setRating(0)}
                    className="text-[11px] cursor-pointer hover:underline"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(rating === star ? 0 : star)}
                    className="h-7 w-7 rounded-lg flex items-center justify-center transition-opacity hover:opacity-80 cursor-pointer"
                    style={{
                      color:
                        star <= rating ? "var(--warning)" : "var(--text-muted)",
                      backgroundColor: "transparent",
                    }}
                    aria-label={`Rate ${star} out of 5`}
                  >
                    <Star
                      className={`w-4 h-4 ${star <= rating ? "fill-current" : ""}`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFavorite((prev) => !prev)}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:border-[var(--border-strong)] cursor-pointer"
              style={{
                backgroundColor: favorite
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
                borderColor: favorite
                  ? "var(--warning)"
                  : "var(--border-subtle)",
                color: favorite ? "var(--warning)" : "var(--text-secondary)",
              }}
            >
              <Star className={`w-3.5 h-3.5 ${favorite ? "fill-current" : ""}`} />
              <span>{favorite ? "Favorited" : "Favorite"}</span>
            </button>
          </div>
        </form>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={handleOpenDrawerClick}
            className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--accent)" }}
          >
            <span>Open Full Drawer</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="stream-quick-edit-form"
              className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
