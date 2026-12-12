import React from "react";
import { ArrowUpRight } from "lucide-react";

export interface EmptyPickerQuickAction {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  accent?: boolean;
  onClick: () => void;
}

export interface EmptyPickerFolderCard {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  icon: React.ReactNode;
  accentColor?: string;
  onClick: () => void;
}

export interface EmptyPickerRecentCard {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  onClick: () => void;
}

interface EmptyTabsPickerPageProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  searchSlot: React.ReactNode;
  isSearching?: boolean;
  searchResultsContent?: React.ReactNode;
  quickActions: EmptyPickerQuickAction[];
  foldersSectionTitle: string;
  folders: EmptyPickerFolderCard[];
  foldersCount?: number;
  foldersEmptyMessage?: string;
  foldersFooter?: React.ReactNode;
  recentsSectionTitle: string;
  recents: EmptyPickerRecentCard[];
  recentsEmptyMessage?: string;
}

export const EmptyTabsPickerPage: React.FC<EmptyTabsPickerPageProps> = ({
  title,
  subtitle,
  icon,
  searchSlot,
  isSearching = false,
  searchResultsContent,
  quickActions,
  foldersSectionTitle,
  folders,
  foldersCount,
  foldersEmptyMessage = "Nothing here yet.",
  foldersFooter,
  recentsSectionTitle,
  recents,
  recentsEmptyMessage = "No recent items yet.",
}) => {
  const showSearchResults = isSearching && Boolean(searchResultsContent);

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-11 space-y-5 sm:space-y-6 lg:space-y-7 pb-16">
        {/* Identity Header + Search */}
        <div className="lg:space-y-4">
          <div className="hidden lg:flex items-center gap-3 min-w-0">
            <div
              className="h-10 w-10 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h1
                className="font-display text-xl sm:text-2xl font-semibold tracking-tight leading-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {title}
              </h1>
              {subtitle && (
                <p
                  className="text-xs mt-0.5 truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="w-full">{searchSlot}</div>
        </div>

        {showSearchResults ? (
          <div className="space-y-5">{searchResultsContent}</div>
        ) : (
          <>
            {/* Quick Actions Bento Strip */}
            {quickActions.length > 0 && (
              <section aria-label="Quick actions" className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Quick Actions
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {quickActions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={action.onClick}
                      className="group rounded-xl border p-3 text-left transition-colors cursor-pointer flex items-start gap-2.5 min-w-0 hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: action.accent
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: action.accent
                          ? "color-mix(in srgb, var(--accent) 42%, var(--border-subtle))"
                          : "var(--border-subtle)",
                      }}
                    >
                      <span
                        className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                        style={{
                          backgroundColor: action.accent
                            ? "var(--accent)"
                            : "var(--bg-canvas)",
                          color: action.accent
                            ? "var(--accent-fg)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {action.icon}
                      </span>
                      <span className="min-w-0 flex-1 pt-0.5">
                        <span
                          className="block text-xs font-semibold truncate"
                          style={{
                            color: action.accent
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {action.label}
                        </span>
                        {action.description && (
                          <span
                            className="block text-[11px] truncate mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {action.description}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Main Bento Grid: Folders + Recents */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Folders / Notebooks / Lists Bento Grid */}
              <section
                aria-label={foldersSectionTitle}
                className="lg:col-span-7 space-y-2.5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {foldersSectionTitle}
                  </h2>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {foldersCount ?? folders.length}
                  </span>
                </div>

                {folders.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed px-4 py-8 text-center text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {foldersEmptyMessage}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {folders.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={folder.onClick}
                        className="group relative rounded-xl border p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 min-w-0 min-h-[100px] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <span
                            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: folder.accentColor
                                ? `color-mix(in srgb, ${folder.accentColor} 14%, var(--bg-canvas))`
                                : "var(--bg-canvas)",
                              borderColor: folder.accentColor
                                ? `color-mix(in srgb, ${folder.accentColor} 30%, var(--border-subtle))`
                                : "var(--border-subtle)",
                              color: folder.accentColor || "var(--accent)",
                            }}
                          >
                            {folder.icon}
                          </span>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 opacity-0 group-hover:opacity-70 transition-opacity shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                        </div>

                        <div className="min-w-0 w-full space-y-0.5">
                          <div
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {folder.title}
                          </div>
                          {(folder.subtitle || folder.meta) && (
                            <div
                              className="text-[11px] truncate font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {[folder.subtitle, folder.meta]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {foldersFooter}
              </section>

              {/* Recent Items / Pages / Conversations */}
              <section
                aria-label={recentsSectionTitle}
                className="lg:col-span-5 space-y-2.5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {recentsSectionTitle}
                  </h2>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {recents.length}
                  </span>
                </div>

                {recents.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed px-4 py-8 text-center text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {recentsEmptyMessage}
                  </div>
                ) : (
                  <div
                    className="rounded-xl border overflow-hidden divide-y divide-[var(--border-subtle)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {recents.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className="group w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer min-w-0"
                      >
                        <span className="shrink-0 flex items-center justify-center w-6 h-6 rounded-md">
                          {item.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="text-xs font-medium truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {item.title}
                            </span>
                            {item.badge}
                          </div>
                          {(item.subtitle || item.meta) && (
                            <div
                              className="text-[11px] truncate mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {[item.subtitle, item.meta]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </div>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 opacity-0 sm:group-hover:opacity-65 transition-opacity shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
