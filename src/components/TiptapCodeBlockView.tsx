import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import {
  Check,
  ChevronDown,
  Copy,
  Search,
  Sparkles,
  WrapText,
} from 'lucide-react';
import {
  CODE_LANGUAGE_OPTIONS,
  resolveCodeLanguage,
} from '../utils/tiptapCodeHighlight';

/**
 * Clean, Notion-grade slim TipTap Code Block NodeView shared across Notes View
 * and all reusable TiptapEditor instances.
 *
 * - Always expanded (no collapse/expand clutter)
 * - Auto-detects language with lowlight + manual searchable override popover
 * - Syntax-highlighted raw Markdown & clean plain text styling
 * - Quiet word-wrap toggle, copy button, and optional subtle line count
 */
export const TiptapCodeBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [langSearch, setLangSearch] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const rawLanguage = String(node.attrs.language || 'auto');
  const codeText = node.textContent || '';
  const lineCount = useMemo(() => {
    if (!codeText) return 1;
    return codeText.split('\n').length;
  }, [codeText]);

  const resolvedLang = useMemo(
    () => resolveCodeLanguage(rawLanguage, codeText),
    [rawLanguage, codeText],
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return CODE_LANGUAGE_OPTIONS;
    return CODE_LANGUAGE_OPTIONS.filter((opt) => {
      if (opt.label.toLowerCase().includes(q)) return true;
      if (opt.id.toLowerCase().includes(q)) return true;
      return Boolean(opt.aliases?.some((a) => a.toLowerCase().includes(q)));
    });
  }, [langSearch]);

  useEffect(() => {
    if (!langMenuOpen) return;
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setLangMenuOpen(false);
        setLangSearch('');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLangMenuOpen(false);
        setLangSearch('');
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [langMenuOpen]);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(codeText).then(
        () => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        },
        () => {
          // Ignore clipboard errors
        },
      );
    }
  };

  const handleSelectLanguage = (langId: string) => {
    updateAttributes({ language: langId });
    setLangMenuOpen(false);
    setLangSearch('');
  };

  const displayLangText = resolvedLang.isAuto
    ? resolvedLang.id === 'text'
      ? 'Plain text'
      : resolvedLang.label
    : resolvedLang.label;

  return (
    <NodeViewWrapper
      className="kanso-code-block-shell my-4 rounded-xl border overflow-visible"
      data-language={resolvedLang.id}
    >
      {/* Slim, quiet header bar */}
      <div
        contentEditable={false}
        className="kanso-code-block-header flex items-center justify-between gap-2 h-[30px] px-2.5 border-b rounded-t-[11px] select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div ref={menuContainerRef} className="relative">
            {editor.isEditable ? (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setLangMenuOpen((v) => !v);
                  setLangSearch('');
                }}
                aria-label="Select code language"
                aria-expanded={langMenuOpen}
                className="h-[22px] px-1.5 -ml-1 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title={
                  resolvedLang.isAuto
                    ? `Auto-detected: ${resolvedLang.label}. Click to change.`
                    : 'Change code language'
                }
              >
                {resolvedLang.isAuto && resolvedLang.id !== 'text' && (
                  <Sparkles
                    className="w-2.5 h-2.5 shrink-0 opacity-65"
                    style={{ color: 'var(--accent)' }}
                  />
                )}
                <span className="truncate max-w-[140px]">{displayLangText}</span>
                <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-60" />
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {resolvedLang.isAuto && resolvedLang.id !== 'text' && (
                  <Sparkles
                    className="w-2.5 h-2.5 shrink-0 opacity-65"
                    style={{ color: 'var(--accent)' }}
                  />
                )}
                <span>{displayLangText}</span>
              </span>
            )}

            {langMenuOpen && (
              <div
                className="absolute left-0 top-[calc(100%+4px)] z-50 w-52 rounded-xl border shadow-xl overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-popover)',
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <div
                  className="p-1.5 border-b flex items-center gap-1.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Search
                    className="w-3 h-3 shrink-0 ml-1"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={langSearch}
                    onChange={(e) => setLangSearch(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' && filteredLanguages.length > 0) {
                        e.preventDefault();
                        handleSelectLanguage(filteredLanguages[0].id);
                      }
                    }}
                    placeholder="Search language..."
                    className="w-full h-6 bg-transparent text-[11.5px] outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
                <div className="max-h-56 overflow-y-auto p-1">
                  {filteredLanguages.length === 0 ? (
                    <div
                      className="px-2 py-2 text-[11px] text-center"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      No matching language
                    </div>
                  ) : (
                    filteredLanguages.map((opt) => {
                      const isSelected =
                        opt.id === 'auto'
                          ? resolvedLang.isAuto
                          : !resolvedLang.isAuto &&
                            (rawLanguage.toLowerCase() === opt.id ||
                              resolvedLang.id === opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleSelectLanguage(opt.id);
                          }}
                          className="w-full px-2 py-1 rounded-md flex items-center justify-between gap-2 text-[11.5px] text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            color: isSelected
                              ? 'var(--accent)'
                              : 'var(--text-primary)',
                            backgroundColor: isSelected
                              ? 'var(--accent-soft)'
                              : 'transparent',
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {opt.id === 'auto' && (
                              <Sparkles className="w-2.5 h-2.5 shrink-0 opacity-80" />
                            )}
                            <span className="truncate font-medium">
                              {opt.label}
                            </span>
                          </span>
                          {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {lineCount >= 2 && (
            <span
              className="text-[10px] font-mono tabular-nums opacity-65"
              style={{ color: 'var(--text-muted)' }}
            >
              {lineCount} lines
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setWrapped((v) => !v);
            }}
            className="h-[22px] w-[22px] rounded-md inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: wrapped ? 'var(--accent-soft)' : 'transparent',
              color: wrapped ? 'var(--accent)' : 'var(--text-muted)',
            }}
            title={wrapped ? 'Disable word wrap' : 'Toggle word wrap'}
            aria-label={wrapped ? 'Disable word wrap' : 'Toggle word wrap'}
            aria-pressed={wrapped}
          >
            <WrapText className="w-3 h-3" />
          </button>

          <button
            type="button"
            onMouseDown={handleCopy}
            className="h-[22px] px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: copied ? 'var(--success, var(--accent))' : 'var(--text-muted)' }}
            title="Copy code"
            aria-label="Copy code"
          >
            {copied ? (
              <Check className="w-3 h-3" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Always-expanded code surface */}
      <pre
        data-language={resolvedLang.id}
        className={`!m-0 !border-0 !rounded-t-none !rounded-b-[11px] ${
          wrapped
            ? '!whitespace-pre-wrap !break-words overflow-x-hidden'
            : 'overflow-x-auto'
        }`}
      >
        <NodeViewContent<'code'>
          as="code"
          className={`language-${resolvedLang.id} ${
            wrapped ? 'whitespace-pre-wrap break-words' : ''
          }`}
        />
      </pre>
    </NodeViewWrapper>
  );
};
