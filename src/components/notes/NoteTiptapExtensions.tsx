import React, { useEffect, useRef, useState } from 'react';
import {
  InputRule,
  Node,
  NodeViewContent,
  NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  mergeAttributes,
} from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import CodeBlock from '@tiptap/extension-code-block';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Columns2,
  Columns3,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  ImageOff,
  Leaf,
  Lightbulb,
  Maximize2,
  Minimize2,
  Trash2,
  UnfoldVertical,
  Zap,
} from 'lucide-react';
import {
  extractNoteImageId,
  isLocalNoteImageUri,
  noteImageDb,
} from '../../lib/db';
import type { Entry } from '../../types';
import { NotePageIcon } from '../IconLibrary';

// ============================================================================
// 1. Callout Block (Tone + Icon Selector, Hairline Kanso Styling)
// ============================================================================

const CALLOUT_TONES: Array<{
  tone: 'note' | 'tip' | 'important' | 'warn';
  label: string;
  icon: string;
  IconComponent: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  iconColor: string;
  tint: string;
}> = [
  {
    tone: 'note',
    label: 'Note',
    icon: '💡',
    IconComponent: Lightbulb,
    iconColor: 'var(--text-secondary)',
    tint: 'var(--bg-surface-subtle)',
  },
  {
    tone: 'tip',
    label: 'Insight',
    icon: '🌿',
    IconComponent: Leaf,
    iconColor: 'var(--success)',
    tint: 'color-mix(in srgb, var(--success) 7%, var(--bg-surface-subtle))',
  },
  {
    tone: 'important',
    label: 'Key Point',
    icon: '⚡',
    IconComponent: Zap,
    iconColor: 'var(--accent)',
    tint: 'color-mix(in srgb, var(--accent) 8%, var(--bg-surface-subtle))',
  },
  {
    tone: 'warn',
    label: 'Caution',
    icon: '⚠️',
    IconComponent: AlertTriangle,
    iconColor: 'var(--warning)',
    tint: 'color-mix(in srgb, var(--warning) 9%, var(--bg-surface-subtle))',
  },
];

const CalloutNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, editor }) => {
  const tone = (node.attrs.tone as string) || 'note';
  const icon = (node.attrs.icon as string) || '💡';
  const meta = CALLOUT_TONES.find((t) => t.tone === tone) || CALLOUT_TONES[0];
  const ToneIcon = meta.IconComponent;

  const cycleTone = () => {
    if (!editor.isEditable) return;
    const idx = CALLOUT_TONES.findIndex((t) => t.tone === tone);
    const next = CALLOUT_TONES[(idx + 1) % CALLOUT_TONES.length];
    updateAttributes({ tone: next.tone, icon: next.icon });
  };

  return (
    <NodeViewWrapper
      data-type="callout"
      data-tone={tone}
      data-icon={icon}
      className="my-3 rounded-xl border px-3.5 py-3 flex items-start gap-3 transition-colors"
      style={{
        backgroundColor: meta.tint,
        borderColor: `color-mix(in srgb, ${meta.iconColor} 24%, var(--border-subtle))`,
      }}
    >
      <button
        type="button"
        contentEditable={false}
        disabled={!editor.isEditable}
        onClick={cycleTone}
        title={editor.isEditable ? `${meta.label} — click to cycle callout style` : meta.label}
        aria-label={`Callout style: ${meta.label}${editor.isEditable ? '. Click to cycle' : ''}`}
        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface)] select-none cursor-pointer disabled:cursor-default"
        style={{ color: meta.iconColor }}
      >
        <ToneIcon className="w-4 h-4" />
      </button>
      <div className="flex-1 min-w-0 kanso-callout-body">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
};

export const CalloutNode = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: 'note',
        parseHTML: (el) => el.getAttribute('data-tone') || 'note',
        renderHTML: (attrs) => ({ 'data-tone': attrs.tone || 'note' }),
      },
      icon: {
        default: '💡',
        parseHTML: (el) => el.getAttribute('data-icon') || '💡',
        renderHTML: (attrs) => ({ 'data-icon': attrs.icon || '💡' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0];
  },

  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        const { selection } = this.editor.state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0) return false;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type === this.type) {
            const calloutNode = $from.node(d);
            const firstBodyChild = calloutNode.firstChild;
            if (
              $from.index(d) === 0 &&
              firstBodyChild &&
              firstBodyChild.textContent.length === 0 &&
              calloutNode.childCount === 1
            ) {
              return this.editor.commands.lift(this.name);
            }
            return false;
          }
        }
        return false;
      },
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /(?:^|\s)\/callout\s$/,
        handler: ({ state, range, match }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== 'paragraph') return null;
          const codeMark = state.schema.marks.code;
          if (codeMark && state.doc.rangeHasMark(range.from, range.to, codeMark)) {
            return null;
          }

          const matchText = match[0];
          const leadingOffset = matchText.startsWith('/') ? 0 : 1;
          const tokenFrom = range.from + leadingOffset;

          const parentStart = $from.before();
          const parentEnd = $from.after();
          const textBefore = state.doc.textBetween($from.start(), tokenFrom, ' ').trim();
          const textAfter = state.doc.textBetween(range.to, parentEnd - 1, ' ').trim();

          const calloutNode = this.type.create(
            { tone: 'note', icon: '💡' },
            textAfter
              ? state.schema.nodes.paragraph.create(null, state.schema.text(textAfter))
              : state.schema.nodes.paragraph.create()
          );

          if (!textBefore && $from.depth >= 1) {
            const container = $from.node($from.depth - 1);
            const idx = $from.index($from.depth - 1);
            if (container.canReplaceWith(idx, idx + 1, this.type)) {
              state.tr.replaceWith(parentStart, parentEnd, calloutNode);
              state.tr.setSelection(
                TextSelection.near(
                  state.tr.doc.resolve(Math.min(parentStart + 2, state.tr.doc.content.size))
                )
              );
              return;
            }
          }

          state.tr.delete(tokenFrom, range.to);
          const insertPos = Math.max(0, parentEnd - (range.to - tokenFrom));
          state.tr.insert(insertPos, calloutNode);
          state.tr.setSelection(
            TextSelection.near(
              state.tr.doc.resolve(Math.min(insertPos + 2, state.tr.doc.content.size))
            )
          );
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

// ============================================================================
// 2. Toggle / Collapsible Block
// ============================================================================

let pendingToggleHeadingFocus = false;

export function markPendingToggleHeadingFocus(): void {
  pendingToggleHeadingFocus = true;
}

const ToggleNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
  getPos,
}) => {
  const isOpen = node.attrs.open !== false && node.attrs.open !== 'false';
  const summary = (node.attrs.summary as string) ?? '';
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingToggleHeadingFocus && editor.isEditable) {
      pendingToggleHeadingFocus = false;
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [editor.isEditable]);

  const focusToggleBody = () => {
    if (!editor.isEditable || typeof getPos !== 'function') return;
    const pos = getPos();
    if (typeof pos === 'number') {
      editor.chain().focus(Math.min(pos + 2, editor.state.doc.content.size)).run();
    }
  };

  const unwrapToggleToParagraph = () => {
    if (!editor.isEditable || typeof getPos !== 'function') return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const currentNode = editor.state.doc.nodeAt(pos);
    if (!currentNode) return;
    const { state, view } = editor;
    const tr = state.tr;
    if (currentNode.firstChild?.type.name === 'paragraph') {
      tr.replaceWith(pos, pos + currentNode.nodeSize, currentNode.content);
    } else {
      tr.replaceWith(pos, pos + currentNode.nodeSize, state.schema.nodes.paragraph.create());
    }
    const targetPos = Math.min(pos + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos)));
    view.dispatch(tr);
    view.focus();
  };

  return (
    <NodeViewWrapper
      data-type="toggle"
      data-summary={summary}
      data-open={isOpen ? 'true' : 'false'}
      className="my-2.5 rounded-xl border px-3 py-2 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-1.5" contentEditable={false}>
        <button
          type="button"
          onClick={() => updateAttributes({ open: !isOpen })}
          className="h-6 w-6 rounded-md flex items-center justify-center shrink-0 transition-transform hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Collapse toggle' : 'Expand toggle'}
        >
          <ChevronRight
            className={`w-4 h-4 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
          />
        </button>
        <input
          ref={inputRef}
          type="text"
          readOnly={!editor.isEditable}
          value={summary}
          onChange={(e) => updateAttributes({ summary: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'ArrowDown') {
              e.preventDefault();
              e.stopPropagation();
              if (!isOpen) updateAttributes({ open: true });
              window.setTimeout(focusToggleBody, 0);
              return;
            }
            if (
              e.key === 'Backspace' &&
              summary === '' &&
              e.currentTarget.selectionStart === 0 &&
              e.currentTarget.selectionEnd === 0
            ) {
              e.preventDefault();
              e.stopPropagation();
              unwrapToggleToParagraph();
              return;
            }
            e.stopPropagation();
          }}
          placeholder="Toggle heading..."
          className="flex-1 min-w-0 bg-transparent text-sm font-semibold outline-none py-0.5"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>
      <div
        className={isOpen ? 'ml-3 pl-4 pt-1.5 pb-0.5 border-l kanso-toggle-body' : 'hidden'}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
};

export const ToggleNode = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      summary: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-summary') ?? '',
        renderHTML: (attrs) => ({ 'data-summary': attrs.summary ?? '' }),
      },
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-open') !== 'false',
        renderHTML: (attrs) => ({ 'data-open': attrs.open === false ? 'false' : 'true' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="toggle"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'toggle' }), 0];
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () => {
        const { state, view } = this.editor;
        const { $from } = state.selection;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type === this.type) {
            const afterToggle = $from.after(d);
            const tr = state.tr.insert(afterToggle, state.schema.nodes.paragraph.create());
            tr.setSelection(TextSelection.near(tr.doc.resolve(afterToggle + 1)));
            view.dispatch(tr);
            view.focus();
            return true;
          }
        }
        return false;
      },
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\s*>\s$/,
        handler: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== 'paragraph') return null;
          const codeMark = state.schema.marks.code;
          if (codeMark && state.doc.rangeHasMark(range.from, range.to, codeMark)) {
            return null;
          }

          const parentStart = $from.before();
          const parentEnd = $from.after();
          const trailingText = state.doc.textBetween(range.to, parentEnd - 1, ' ').trim();
          const shouldFocusHeading = !trailingText;

          const toggleNode = this.type.create(
            { summary: trailingText, open: true },
            state.schema.nodes.paragraph.create()
          );

          if ($from.depth >= 1) {
            const container = $from.node($from.depth - 1);
            const parentIdx = $from.index($from.depth - 1);
            if (container.canReplaceWith(parentIdx, parentIdx + 1, this.type)) {
              if (shouldFocusHeading) markPendingToggleHeadingFocus();
              state.tr.replaceWith(parentStart, parentEnd, toggleNode);
              state.tr.setSelection(
                TextSelection.near(
                  state.tr.doc.resolve(Math.min(parentStart + 2, state.tr.doc.content.size))
                )
              );
              return;
            }
            if (container.canReplaceWith(parentIdx + 1, parentIdx + 1, this.type)) {
              if (shouldFocusHeading) markPendingToggleHeadingFocus();
              state.tr.delete(range.from, range.to);
              const insertPos = Math.max(0, parentEnd - (range.to - range.from));
              state.tr.insert(insertPos, toggleNode);
              state.tr.setSelection(
                TextSelection.near(
                  state.tr.doc.resolve(Math.min(insertPos + 2, state.tr.doc.content.size))
                )
              );
              return;
            }
          }
          return null;
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleNodeView);
  },
});

// ============================================================================
// 3. Code Block with Language Selector & Copy Button
// ============================================================================

const CODE_LANGUAGES = [
  { id: 'plaintext', label: 'Plain Text' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
  { id: 'bash', label: 'Shell / Bash' },
  { id: 'json', label: 'JSON' },
  { id: 'sql', label: 'SQL' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'rust', label: 'Rust' },
  { id: 'go', label: 'Go' },
];

const CodeBlockNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes }) => {
  const [copied, setCopied] = useState(false);
  const language = (node.attrs.language as string) || 'plaintext';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <NodeViewWrapper
      className="my-3 rounded-xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-surface-subtle)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        contentEditable={false}
        className="flex items-center justify-between px-3 py-1.5 border-b text-xs"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 70%, var(--bg-surface-subtle))',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <select
          value={language}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label="Code block language"
          className="bg-transparent text-xs font-mono outline-none cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          {CODE_LANGUAGES.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{ color: copied ? 'var(--success)' : 'var(--text-secondary)' }}
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <pre className="!m-0 !border-0 !rounded-none !bg-transparent px-3.5 py-3 overflow-x-auto text-[13px] font-mono leading-relaxed">
        <NodeViewContent<'code'> as="code" />
      </pre>
    </NodeViewWrapper>
  );
};

export const CodeBlockWithLang = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      language: {
        default: 'plaintext',
        parseHTML: (el) =>
          el.getAttribute('data-language') ||
          el.querySelector('code')?.className.match(/language-([a-z0-9_-]+)/i)?.[1] ||
          'plaintext',
        renderHTML: (attrs) => ({
          'data-language': attrs.language || 'plaintext',
        }),
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});

// ============================================================================
// 4. Image Embed Block (URL / Data URL + Caption + Graceful Fallback)
// ============================================================================

const ImageEmbedNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const [imgError, setImgError] = useState(false);
  const src = (node.attrs.src as string) || '';
  const alt = (node.attrs.alt as string) || '';
  const caption = (node.attrs.caption as string) || '';
  const widthMode = (node.attrs.width as 'default' | 'wide') || 'default';

  const isLocalIdb = isLocalNoteImageUri(src);
  const [resolvedLocalSrc, setResolvedLocalSrc] = useState<string | null>(null);
  const [localLoading, setLocalLoading] = useState<boolean>(isLocalIdb);

  useEffect(() => {
    setImgError(false);
    if (!isLocalIdb) {
      setResolvedLocalSrc(null);
      setLocalLoading(false);
      return;
    }
    let cancelled = false;
    setLocalLoading(true);
    const id = extractNoteImageId(src);
    void noteImageDb.getImage(id).then((dataUrl) => {
      if (cancelled) return;
      setResolvedLocalSrc(dataUrl);
      setLocalLoading(false);
      if (!dataUrl) setImgError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isLocalIdb, src]);

  const effectiveSrc = isLocalIdb ? (resolvedLocalSrc ?? '') : src;

  return (
    <NodeViewWrapper
      data-type="image-embed"
      data-src={src}
      data-alt={alt}
      data-caption={caption}
      data-width={widthMode}
      className="my-4 group relative"
      contentEditable={false}
    >
      <figure
        className={`rounded-xl border overflow-hidden mx-auto transition-all ${
          widthMode === 'wide' ? 'w-full' : 'max-w-xl'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface-subtle)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="relative flex items-center justify-center min-h-[120px]">
          {localLoading ? (
            <div
              className="py-10 px-4 flex flex-col items-center gap-2 text-xs text-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>Loading local image...</span>
            </div>
          ) : !effectiveSrc || imgError ? (
            <div
              className="py-10 px-4 flex flex-col items-center gap-2 text-xs text-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <ImageOff className="w-6 h-6 opacity-70" />
              <span>
                {isLocalIdb
                  ? 'Local image is stored on another device only (not synced via Gist).'
                  : 'Image could not be loaded. Check the URL or replace with an upload.'}
              </span>
            </div>
          ) : (
            <img
              src={effectiveSrc}
              alt={alt || caption || 'Embedded note visual'}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full max-h-[480px] object-contain block"
            />
          )}

          {editor.isEditable && (
            <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() =>
                  updateAttributes({ width: widthMode === 'wide' ? 'default' : 'wide' })
                }
                title={widthMode === 'wide' ? 'Standard width' : 'Wide width'}
                aria-label="Toggle image width"
                className="h-7 w-7 rounded-lg border flex items-center justify-center backdrop-blur-sm cursor-pointer"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 90%, transparent)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {widthMode === 'wide' ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={deleteNode}
                title="Remove image"
                aria-label="Remove image"
                className="h-7 w-7 rounded-lg border flex items-center justify-center backdrop-blur-sm cursor-pointer"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 90%, transparent)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--danger)',
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {(editor.isEditable || caption) && (
          <figcaption
            className="px-3 py-1.5 border-t"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
          >
            <input
              type="text"
              readOnly={!editor.isEditable}
              value={caption}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Write a caption..."
              className="w-full bg-transparent text-xs outline-none text-center"
              style={{ color: 'var(--text-secondary)' }}
            />
          </figcaption>
        )}
      </figure>
    </NodeViewWrapper>
  );
};

export const ImageEmbedNode = Node.create({
  name: 'imageEmbed',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-src') || el.getAttribute('src') || '',
        renderHTML: (attrs) => ({ 'data-src': attrs.src || '' }),
      },
      alt: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-alt') || el.getAttribute('alt') || '',
        renderHTML: (attrs) => ({ 'data-alt': attrs.alt || '' }),
      },
      caption: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-caption') || '',
        renderHTML: (attrs) => ({ 'data-caption': attrs.caption || '' }),
      },
      width: {
        default: 'default',
        parseHTML: (el) => el.getAttribute('data-width') || 'default',
        renderHTML: (attrs) => ({ 'data-width': attrs.width || 'default' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="image-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'image-embed' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageEmbedNodeView);
  },
});

// ============================================================================
// 5. Web Bookmark Card Block
// ============================================================================

function getDomainLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function isSafeExternalUrl(rawUrl: string): boolean {
  return /^https?:\/\/\S+$/i.test(rawUrl.trim());
}

const BookmarkNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const url = (node.attrs.url as string) || '';
  const title = (node.attrs.title as string) || '';
  const description = (node.attrs.description as string) || '';
  const domain = getDomainLabel(url);
  const safeHref = isSafeExternalUrl(url) ? url.trim() : '';

  return (
    <NodeViewWrapper
      data-type="bookmark"
      data-url={url}
      data-title={title}
      data-description={description}
      className="my-3 group"
      contentEditable={false}
    >
      <div
        className="rounded-xl border px-4 py-3 flex items-start justify-between gap-3 transition-colors"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate font-mono">{domain || 'Web Bookmark'}</span>
          </div>
          <input
            type="text"
            readOnly={!editor.isEditable}
            value={title}
            onChange={(e) => updateAttributes({ title: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Bookmark title..."
            className="w-full bg-transparent text-sm font-semibold outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <input
            type="text"
            readOnly={!editor.isEditable}
            value={description}
            onChange={(e) => updateAttributes({ description: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Add short note or context..."
            className="w-full bg-transparent text-xs outline-none"
            style={{ color: 'var(--text-secondary)' }}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0 pt-0.5">
          {safeHref && (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${safeHref}`}
              aria-label={`Open ${title || safeHref}`}
              className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)]"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {editor.isEditable && (
            <button
              type="button"
              onClick={deleteNode}
              title="Remove bookmark"
              aria-label="Remove bookmark"
              className="h-8 w-8 rounded-lg border flex items-center justify-center opacity-70 hover:opacity-100 transition-colors cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const BookmarkNode = Node.create({
  name: 'bookmarkCard',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      url: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-url') || '',
        renderHTML: (attrs) => ({ 'data-url': attrs.url || '' }),
      },
      title: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-title') || '',
        renderHTML: (attrs) => ({ 'data-title': attrs.title || '' }),
      },
      description: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-description') || '',
        renderHTML: (attrs) => ({ 'data-description': attrs.description || '' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="bookmark"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'bookmark' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BookmarkNodeView);
  },
});

// ============================================================================
// 6. Bi-Directional [[WikiLink]] Inline Node
// ============================================================================

const WikiLinkNodeView: React.FC<NodeViewProps> = ({ node, extension }) => {
  const noteId = (node.attrs.noteId as string) || '';
  const storedTitle = (node.attrs.title as string) || 'Untitled';
  const storage = extension.storage as WikiLinkStorage;
  const liveNote = noteId
    ? storage.allNotes?.find((n) => n.id === noteId)
    : undefined;
  const title = liveNote?.title?.trim() || storedTitle;

  return (
    <NodeViewWrapper as="span" className="inline align-baseline">
      <button
        type="button"
        contentEditable={false}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          storage.onNavigate?.(noteId, title, {
            newTab: e.ctrlKey || e.metaKey,
          });
        }}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md text-[0.9em] font-medium transition-colors align-baseline hover:underline"
        style={{
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
        }}
        title={`Open note: ${title} · Ctrl+Click for new tab`}
      >
        {liveNote?.icon ? (
          <NotePageIcon icon={liveNote.icon} className="w-3 h-3 shrink-0" />
        ) : (
          <FileText className="w-3 h-3 shrink-0" />
        )}
        <span>{title}</span>
      </button>
    </NodeViewWrapper>
  );
};

export interface WikiLinkStorage {
  allNotes?: Entry[];
  onNavigate?: (
    targetId: string,
    title: string,
    options?: { newTab?: boolean },
  ) => void;
}

export const WikiLinkNode = Node.create<Record<string, never>, WikiLinkStorage>({
  name: 'wikiLink',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,

  addStorage() {
    return {
      allNotes: undefined,
      onNavigate: undefined,
    };
  },

  addAttributes() {
    return {
      noteId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-note-id') || '',
        renderHTML: (attrs) => ({ 'data-note-id': attrs.noteId || '' }),
      },
      title: {
        default: 'Untitled',
        parseHTML: (el) =>
          el.getAttribute('data-note-title') ||
          (el.textContent || '').replace(/^\[\[|\]\]$/g, '').trim() ||
          'Untitled',
        renderHTML: (attrs) => ({ 'data-note-title': attrs.title || 'Untitled' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-wiki-link]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const label = HTMLAttributes['data-note-title'] || 'Untitled';
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-wiki-link': '' }),
      `[[${label}]]`,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(WikiLinkNodeView);
  },
});

// ============================================================================
// 7. Multi-Column Layout Blocks (2–3 Columns)
// ============================================================================

export const ColumnNode = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'column',
        class: 'kanso-column-cell',
      }),
      0,
    ];
  },
});

const ColumnsNodeView: React.FC<NodeViewProps> = ({
  node,
  editor,
  getPos,
  deleteNode,
}) => {
  const cols = Number(node.attrs.cols) === 3 ? 3 : 2;

  const setColumnCount = (targetCols: 2 | 3) => {
    if (!editor.isEditable || typeof getPos !== 'function') return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const { state, view } = editor;
    const current = state.doc.nodeAt(pos);
    if (!current || current.type.name !== 'columns') return;
    const colType = state.schema.nodes.column;
    const pType = state.schema.nodes.paragraph;
    if (!colType || !pType) return;

    if (targetCols === current.childCount) {
      if (Number(current.attrs.cols) !== targetCols) {
        view.dispatch(
          state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, cols: targetCols }),
        );
      }
      return;
    }

    let tr = state.tr.setNodeMarkup(pos, undefined, {
      ...current.attrs,
      cols: targetCols,
    });

    if (targetCols > current.childCount) {
      let insertAt = pos + current.nodeSize - 1;
      for (let i = current.childCount; i < targetCols; i++) {
        const emptyCol = colType.create(null, pType.create());
        tr = tr.insert(insertAt, emptyCol);
        insertAt += emptyCol.nodeSize;
      }
    } else if (targetCols === 2 && current.childCount >= 3) {
      // Preserve blocks from column 3 by appending non-empty ones into column 2 before removing column 3
      const col0Size = current.child(0).nodeSize;
      const col1 = current.child(1);
      const col2 = current.child(2);
      const col1Pos = pos + 1 + col0Size;
      const col1EndInner = col1Pos + col1.nodeSize - 1;
      const col2Pos = col1Pos + col1.nodeSize;
      const col2End = col2Pos + col2.nodeSize;

      const extraNodes = [];
      for (let i = 0; i < col2.childCount; i++) {
        const child = col2.child(i);
        const isBlankPara =
          child.type.name === 'paragraph' && child.content.size === 0;
        if (!isBlankPara) {
          extraNodes.push(child.copy(child.content));
        }
      }

      tr = tr.delete(col2Pos, col2End);
      if (extraNodes.length > 0) {
        tr = tr.insert(col1EndInner, extraNodes);
      }
    }

    view.dispatch(tr);
    view.focus();
  };

  const unwrapColumns = () => {
    if (!editor.isEditable || typeof getPos !== 'function') return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const { state, view } = editor;
    const current = state.doc.nodeAt(pos);
    if (!current || current.type.name !== 'columns') return;

    const collected = [];
    for (let c = 0; c < current.childCount; c++) {
      const colNode = current.child(c);
      for (let i = 0; i < colNode.childCount; i++) {
        const block = colNode.child(i);
        const isBlankPara =
          block.type.name === 'paragraph' && block.content.size === 0;
        if (!isBlankPara) {
          collected.push(block.copy(block.content));
        }
      }
    }
    if (collected.length === 0 && state.schema.nodes.paragraph) {
      collected.push(state.schema.nodes.paragraph.create());
    }
    const tr = state.tr.replaceWith(pos, pos + current.nodeSize, collected);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size))));
    view.dispatch(tr);
    view.focus();
  };

  return (
    <NodeViewWrapper
      data-type="columns"
      data-cols={cols}
      className="my-3.5 group/cols relative"
    >
      {editor.isEditable && (
        <div
          contentEditable={false}
          className="kanso-columns-header flex items-center justify-between gap-2 mb-1.5 px-1 opacity-0 group-hover/cols:opacity-100 focus-within:opacity-100 transition-opacity select-none"
        >
          <span
            className="text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {cols} Columns
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setColumnCount(2);
              }}
              title="2 Columns"
              aria-label="Switch to 2 columns"
              className="h-6 px-1.5 rounded-md border inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: cols === 2 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: cols === 2 ? 'var(--accent)' : 'var(--border-subtle)',
                color: cols === 2 ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Columns2 className="w-3 h-3" />
              <span>2</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setColumnCount(3);
              }}
              title="3 Columns"
              aria-label="Switch to 3 columns"
              className="h-6 px-1.5 rounded-md border inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: cols === 3 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: cols === 3 ? 'var(--accent)' : 'var(--border-subtle)',
                color: cols === 3 ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Columns3 className="w-3 h-3" />
              <span>3</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                unwrapColumns();
              }}
              title="Stack columns vertically"
              aria-label="Stack columns vertically"
              className="h-6 px-1.5 rounded-md border inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <UnfoldVertical className="w-3 h-3" />
              <span className="hidden sm:inline">Stack</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                deleteNode();
              }}
              title="Delete columns block"
              aria-label="Delete columns block"
              className="h-6 w-6 rounded-md border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
      <NodeViewContent className="kanso-columns-grid" data-cols={cols} />
    </NodeViewWrapper>
  );
};

export const ColumnsNode = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,3}',
  isolating: true,
  defining: true,

  addAttributes() {
    return {
      cols: {
        default: 2,
        parseHTML: (el) => (Number(el.getAttribute('data-cols')) === 3 ? 3 : 2),
        renderHTML: (attrs) => ({ 'data-cols': Number(attrs.cols) === 3 ? '3' : '2' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'columns' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ColumnsNodeView);
  },
});

// ============================================================================
// 8. Decorative @PageMention Inline Node (Clickable, No Backlink / Graph Edge)
// ============================================================================

const PageMentionNodeView: React.FC<NodeViewProps> = ({ node, extension }) => {
  const noteId = (node.attrs.noteId as string) || '';
  const storedTitle = (node.attrs.title as string) || 'Untitled Note';
  const storage = extension.storage as WikiLinkStorage;
  const liveNote = noteId
    ? storage.allNotes?.find((n) => n.id === noteId)
    : undefined;
  const title = liveNote?.title?.trim() || storedTitle;

  return (
    <NodeViewWrapper as="span" className="inline align-baseline">
      <button
        type="button"
        contentEditable={false}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          storage.onNavigate?.(noteId, title, {
            newTab: e.ctrlKey || e.metaKey,
          });
        }}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md border text-[0.9em] font-medium transition-colors align-baseline hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          backgroundColor: 'var(--bg-surface-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
        title={`Mention: ${title} · Click to open (no link created)`}
      >
        <span style={{ color: 'var(--text-muted)' }}>@</span>
        {liveNote?.icon ? (
          <NotePageIcon icon={liveNote.icon} className="w-3 h-3 shrink-0 opacity-85" />
        ) : null}
        <span>{title}</span>
      </button>
    </NodeViewWrapper>
  );
};

export const PageMentionNode = Node.create<Record<string, never>, WikiLinkStorage>({
  name: 'pageMention',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,

  addStorage() {
    return {
      allNotes: undefined,
      onNavigate: undefined,
    };
  },

  addAttributes() {
    return {
      noteId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-note-id') || '',
        renderHTML: (attrs) => ({ 'data-note-id': attrs.noteId || '' }),
      },
      title: {
        default: 'Untitled Note',
        parseHTML: (el) =>
          el.getAttribute('data-note-title') ||
          (el.textContent || '').replace(/^@/, '').trim() ||
          'Untitled Note',
        renderHTML: (attrs) => ({
          'data-note-title': attrs.title || 'Untitled Note',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-page-mention]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const label = HTMLAttributes['data-note-title'] || 'Untitled Note';
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-page-mention': '' }),
      `@${label}`,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageMentionNodeView);
  },
});

// ============================================================================
// 9. Embedded /page Full-Width Sub-page Block
// ============================================================================

const SubPageBlockNodeView: React.FC<NodeViewProps> = ({
  node,
  extension,
  editor,
  deleteNode,
}) => {
  const noteId = (node.attrs.noteId as string) || '';
  const storedTitle = (node.attrs.title as string) || 'Untitled Note';
  const storedIcon = (node.attrs.icon as string) || '';
  const storage = extension.storage as WikiLinkStorage;
  const liveNote = noteId
    ? storage.allNotes?.find((n) => n.id === noteId)
    : undefined;
  const title = liveNote?.title?.trim() || storedTitle;
  const icon = liveNote?.icon ?? storedIcon;

  return (
    <NodeViewWrapper
      data-sub-page-block=""
      data-note-id={noteId}
      data-note-title={title}
      data-note-icon={icon}
      className="my-1.5 group/subpage"
      contentEditable={false}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          storage.onNavigate?.(noteId, title, {
            newTab: e.ctrlKey || e.metaKey,
          });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            storage.onNavigate?.(noteId, title, {
              newTab: e.ctrlKey || e.metaKey,
            });
          }
        }}
        title={`Open sub-page: ${title} · Ctrl+Click for new tab`}
        className="w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer select-none"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            {icon ? (
              <NotePageIcon icon={icon} className="w-3.5 h-3.5" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div
              className="text-sm font-medium truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md hidden sm:inline-block"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            Sub-page
          </span>
          <ChevronRight
            className="w-3.5 h-3.5 opacity-60 group-hover/subpage:opacity-100 transition-opacity"
            style={{ color: 'var(--text-muted)' }}
          />
          {editor.isEditable && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                deleteNode();
              }}
              title="Delete sub-page block & sub-page"
              aria-label={`Delete sub-page ${title}`}
              className="h-7 w-7 rounded-lg flex items-center justify-center opacity-0 group-hover/subpage:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] transition-all cursor-pointer"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const SubPageBlockNode = Node.create<Record<string, never>, WikiLinkStorage>({
  name: 'subPageBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addStorage() {
    return {
      allNotes: undefined,
      onNavigate: undefined,
    };
  },

  addAttributes() {
    return {
      noteId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-note-id') || '',
        renderHTML: (attrs) => ({ 'data-note-id': attrs.noteId || '' }),
      },
      title: {
        default: 'Untitled Note',
        parseHTML: (el) =>
          el.getAttribute('data-note-title') || 'Untitled Note',
        renderHTML: (attrs) => ({
          'data-note-title': attrs.title || 'Untitled Note',
        }),
      },
      icon: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-note-icon') || '',
        renderHTML: (attrs) => ({
          'data-note-icon': attrs.icon || '',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-sub-page-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-sub-page-block': '' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(SubPageBlockNodeView);
  },
});

