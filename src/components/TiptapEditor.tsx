import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Editor,
  EditorContent,
  Extension,
  InputRule,
  Mark,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  getMarkRange,
  mergeAttributes,
  useEditor,
  wrappingInputRule,
  type NodeViewProps,
} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Blockquote from '@tiptap/extension-blockquote';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import CodeBlock from '@tiptap/extension-code-block';
import { TableKit } from '@tiptap/extension-table';
import { selectedRect } from '@tiptap/pm/tables';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code,
  Columns2,
  Columns3,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Italic,
  KeyboardOff,
  LayoutGrid,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Minus,
  Outdent,
  PanelLeft,
  PanelTop,
  Pencil,
  Pilcrow,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  Slash,
  Strikethrough,
  Table2,
  Terminal,
  Trash2,
  Undo2,
  Unlink,
  Upload,
  WrapText,
  X,
} from 'lucide-react';
import type { Entry } from '../types';
import type { AiMarginAnnotationColor } from '../types/aiVault';
import { emitSyncBodyDirty } from '../lib/bodyStore';
import { noteImageDb } from '../lib/db';
import { useEditorWikiLinks } from '../context/EditorWikiLinkContext';
import {
  computeDropTarget,
  deleteBlockAt,
  duplicateBlockAt,
  executeBlockDrop,
  indentBlock,
  insertBlockBelow,
  moveBlockByStep,
  outdentBlock,
  resolveActiveBlock,
  resolveHoverBlock,
  turnBlockIntoType,
  type BlockTargetInfo,
  type BlockTurnIntoType,
  type DropTargetSpec,
} from '../lib/editorBlockActions';
import {
  BookmarkNode,
  CalloutNode,
  ColumnNode,
  ColumnsNode,
  ImageEmbedNode,
  ToggleNode,
  WikiLinkNode,
  markPendingToggleHeadingFocus,
} from './notes/NoteTiptapExtensions';
import {
  KansoTable,
  KansoTableView,
  autoFitTableColumns,
  getActiveResizeColumnIndex,
  type TableCellMode,
  type TableViewMode,
} from './notes/KansoTableExtension';

function getMountedEditorDom(
  editor: Editor | null | undefined,
): HTMLElement | null {
  if (!editor || editor.isDestroyed) return null;
  try {
    return editor.view?.dom ?? null;
  } catch {
    return null;
  }
}

export const CODE_LANGUAGES = [
  'plaintext',
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'json',
  'html',
  'css',
  'bash',
  'python',
  'java',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'sql',
  'yaml',
  'markdown',
] as const;

const CodeBlockWithControlsView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
}) => {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const language = String(node.attrs.language || 'plaintext');
  const codeText = node.textContent || '';
  const lineCount = codeText ? codeText.split('\n').length : 1;

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <NodeViewWrapper className="kanso-code-block-shell my-2.5 rounded-lg border overflow-hidden">
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-2 px-2.5 py-1 border-b text-[11px] select-none"
        style={{
          backgroundColor: 'var(--bg-surface-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {editor.isEditable ? (
            <select
              value={CODE_LANGUAGES.includes(language as (typeof CODE_LANGUAGES)[number]) ? language : 'plaintext'}
              onChange={(e) => updateAttributes({ language: e.target.value })}
              aria-label="Code language"
              className="bg-transparent font-mono font-medium outline-none cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {!CODE_LANGUAGES.includes(language as (typeof CODE_LANGUAGES)[number]) && language && (
                <option value={language}>{language}</option>
              )}
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-mono font-medium" style={{ color: 'var(--text-secondary)' }}>
              {language}
            </span>
          )}
          <span className="font-mono tabular-nums text-[10px] opacity-75">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setWrapped((v) => !v);
            }}
            className="h-6 px-1.5 rounded inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: wrapped ? 'var(--accent-soft)' : 'transparent',
              color: wrapped ? 'var(--accent)' : 'var(--text-muted)',
            }}
            title={wrapped ? 'Disable line wrap' : 'Wrap long lines'}
          >
            <WrapText className="w-3 h-3" />
            <span className="hidden sm:inline">Wrap</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setCollapsed((v) => !v);
            }}
            className="h-6 px-1.5 rounded inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title={collapsed ? 'Expand code block' : 'Collapse code block'}
          >
            {collapsed ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>

          <button
            type="button"
            onMouseDown={handleCopy}
            className="h-6 px-1.5 rounded inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: copied ? 'var(--accent)' : 'var(--text-muted)' }}
            title="Copy code"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <pre
          data-language={language}
          className={`!m-0 !border-0 !rounded-none ${
            wrapped ? '!whitespace-pre-wrap !break-words overflow-x-hidden' : 'overflow-x-auto'
          }`}
        >
          <NodeViewContent
            as={'code' as 'div'}
            className={`language-${language} ${wrapped ? 'whitespace-pre-wrap break-words' : ''}`}
          />
        </pre>
      )}
    </NodeViewWrapper>
  );
};

const CustomCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      language: {
        default: 'plaintext',
        parseHTML: (element) =>
          element.getAttribute('data-language') ||
          element
            .querySelector('code')
            ?.getAttribute('class')
            ?.replace(/^language-/, '') ||
          'plaintext',
        renderHTML: (attributes) => ({
          'data-language': attributes.language || 'plaintext',
        }),
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockWithControlsView);
  },
});

const CustomBlockquote = Blockquote.extend({
  addInputRules() {
    return [
      wrappingInputRule({
        find: /^\s*\|\s$/,
        type: this.type,
      }),
    ];
  },
});

const AiAnnotationMark = Mark.create({
  name: 'aiAnnotation',
  inclusive: false,
  spanning: true,
  addAttributes() {
    return {
      annotationId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-annotation-id'),
        renderHTML: (attrs) =>
          attrs.annotationId ? { 'data-annotation-id': attrs.annotationId } : {},
      },
      highlightColor: {
        default: 'amber',
        parseHTML: (el) => el.getAttribute('data-highlight-color') || 'amber',
        renderHTML: (attrs) =>
          attrs.highlightColor
            ? { 'data-highlight-color': attrs.highlightColor }
            : {},
      },
    };
  },
  parseHTML() {
    return [
      { tag: 'mark[data-annotation-id]' },
      { tag: 'mark' },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes), 0];
  },
});

interface SlashItem {
  id: string;
  label: string;
  description: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  action: (editor: Editor) => void;
}

const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'h1',
    label: 'Heading 1',
    description: 'Large section heading',
    keywords: 'h1 heading title',
    icon: Heading1,
    action: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    label: 'Heading 2',
    description: 'Medium section heading',
    keywords: 'h2 heading section',
    icon: Heading2,
    action: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    label: 'Heading 3',
    description: 'Compact subsection heading',
    keywords: 'h3 heading subsection',
    icon: Heading3,
    action: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    label: 'Bullet List',
    description: 'Unordered list items',
    keywords: 'ul bullet list',
    icon: List,
    action: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    label: 'Numbered List',
    description: 'Sequential numbered list',
    keywords: 'ol numbered ordered list',
    icon: ListOrdered,
    action: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'task',
    label: 'Checklist',
    description: 'Interactive to-do items',
    keywords: 'todo checklist task',
    icon: CheckSquare,
    action: (ed) => ed.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'callout',
    label: 'Callout',
    description: 'Highlighted box (type /callout + Space)',
    keywords: 'callout note tip warning highlight box info',
    icon: Lightbulb,
    action: (ed) =>
      ed
        .chain()
        .focus()
        .insertContent({
          type: 'callout',
          attrs: { tone: 'note', icon: '💡' },
          content: [{ type: 'paragraph' }],
        })
        .run(),
  },
  {
    id: 'toggle',
    label: 'Toggle List',
    description: 'Collapsible block (type > + Space)',
    keywords: 'toggle collapse accordion details dropdown',
    icon: ChevronRight,
    action: (ed) => {
      markPendingToggleHeadingFocus();
      ed.chain()
        .focus()
        .insertContent({
          type: 'toggleBlock',
          attrs: { summary: '', open: true },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'quote',
    label: 'Quote',
    description: 'Distinct block quote (type | + Space)',
    keywords: 'blockquote quote citation pipe',
    icon: Quote,
    action: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
  {
    id: 'code',
    label: 'Code Block',
    description: 'Formatted code snippet',
    keywords: 'code snippet pre',
    icon: Terminal,
    action: (ed) => ed.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'table',
    label: 'Table',
    description: 'Resizable table with header row',
    keywords: 'table grid columns rows spreadsheet markdown',
    icon: Table2,
    action: (ed) =>
      ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'col2',
    label: '2 Columns',
    description: 'Side-by-side two-column layout',
    keywords: 'columns 2 two layout split grid side',
    icon: Columns2,
    action: (ed) =>
      ed
        .chain()
        .focus()
        .insertContent({
          type: 'columns',
          attrs: { cols: 2 },
          content: [
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
          ],
        })
        .run(),
  },
  {
    id: 'col3',
    label: '3 Columns',
    description: 'Three-column multi-panel layout',
    keywords: 'columns 3 three layout split grid',
    icon: Columns3,
    action: (ed) =>
      ed
        .chain()
        .focus()
        .insertContent({
          type: 'columns',
          attrs: { cols: 3 },
          content: [
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
            { type: 'column', content: [{ type: 'paragraph' }] },
          ],
        })
        .run(),
  },
  {
    id: 'image',
    label: 'Image',
    description: 'Embed via URL or local upload',
    keywords: 'image img photo picture upload screenshot',
    icon: ImageIcon,
    action: () => {
      // Handled inside TiptapEditor so it opens the image embed modal
    },
  },
  {
    id: 'bookmark',
    label: 'Web Bookmark',
    description: 'Rich link card with title & note',
    keywords: 'bookmark card link preview url web',
    icon: Bookmark,
    action: () => {
      // Handled inside TiptapEditor so it opens the web bookmark modal
    },
  },
  {
    id: 'link',
    label: 'Web Link',
    description: 'Insert a clickable URL or Markdown link',
    keywords: 'link url web href markdown http',
    icon: Globe,
    action: () => {
      // Handled inside TiptapEditor so it opens the inline link popover
    },
  },
  {
    id: 'divider',
    label: 'Divider',
    description: 'Horizontal rule separator',
    keywords: 'hr divider line rule',
    icon: Minus,
    action: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
];

const BLOCK_TURN_INTO_OPTIONS: Array<{
  type: BlockTurnIntoType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'paragraph', label: 'Text', icon: Pilcrow },
  { type: 'h1', label: 'Heading 1', icon: Heading1 },
  { type: 'h2', label: 'Heading 2', icon: Heading2 },
  { type: 'h3', label: 'Heading 3', icon: Heading3 },
  { type: 'bulletList', label: 'Bullet List', icon: List },
  { type: 'orderedList', label: 'Numbered List', icon: ListOrdered },
  { type: 'taskList', label: 'Checklist', icon: CheckSquare },
  { type: 'blockquote', label: 'Quote', icon: Quote },
  { type: 'callout', label: 'Callout', icon: Lightbulb },
  { type: 'toggleBlock', label: 'Toggle List', icon: ChevronRight },
  { type: 'codeBlock', label: 'Code Block', icon: Terminal },
  { type: 'col2', label: '2 Columns', icon: Columns2 },
  { type: 'col3', label: '3 Columns', icon: Columns3 },
];

const TabIndentExtension = Extension.create({
  name: 'kansoTabIndent',
  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive('table')) return false;
        if (this.editor.isActive('codeBlock')) {
          return this.editor.chain().focus().insertContent('  ').run();
        }
        return indentBlock(this.editor);
      },
      'Shift-Tab': () => {
        if (this.editor.isActive('table')) return false;
        return outdentBlock(this.editor);
      },
    };
  },
});

const OPEN_LINK_POPOVER_EVENT = 'kanso:open-link-popover';
const OPEN_IMAGE_MODAL_EVENT = 'kanso:open-image-modal';
const OPEN_BOOKMARK_MODAL_EVENT = 'kanso:open-bookmark-modal';

async function compressUploadedNoteImage(
  file: File,
): Promise<{ dataUrl: string; mimeType: string }> {
  const readAsDataUrl = (f: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Invalid image data'));
      };
      reader.onerror = () => reject(reader.error || new Error('Read failed'));
      reader.readAsDataURL(f);
    });

  const rawDataUrl = await readAsDataUrl(file);
  if (
    typeof document === 'undefined' ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml'
  ) {
    return { dataUrl: rawDataUrl, mimeType: file.type || 'image/png' };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl: rawDataUrl, mimeType: file.type || 'image/png' };
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const webp = canvas.toDataURL('image/webp', 0.84);
    if (webp.startsWith('data:image/webp') && webp.length < rawDataUrl.length) {
      return { dataUrl: webp, mimeType: 'image/webp' };
    }
    const jpeg = canvas.toDataURL('image/jpeg', 0.84);
    if (jpeg.length < rawDataUrl.length) {
      return { dataUrl: jpeg, mimeType: 'image/jpeg' };
    }
  } catch {
    // Fallback to raw data URL if canvas compression fails
  }
  return { dataUrl: rawDataUrl, mimeType: file.type || 'image/png' };
}

function makeNoteImageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `nimg_${crypto.randomUUID()}`;
  }
  return `nimg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^mailto:\S+@\S+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^www\.[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

function parseSingleBareUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  if (/^(?:https?:\/\/|www\.)\S+$/i.test(trimmed)) {
    return normalizeSafeUrl(trimmed);
  }
  return null;
}

function openExternalAnchorSafely(href: string): void {
  const safe = normalizeSafeUrl(href);
  if (!safe || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = safe;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const MarkdownLinkInputExtension = Extension.create({
  name: 'markdownLinkInput',
  addInputRules() {
    return [
      new InputRule({
        find: /\[([^[\]\n]+)\]\(([^\s)\n]+(?:\([^\s)\n]*\)[^\s)\n]*)*)\)$/,
        handler: ({ state, range, match }) => {
          const label = match[1];
          const rawUrl = match[2];
          if (!label || !label.trim() || !rawUrl) return;

          const prevChar =
            range.from > 1 ? state.doc.textBetween(range.from - 1, range.from) : '';
          if (prevChar === '[' || prevChar === '!' || prevChar === '\\') return;

          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name === 'codeBlock') return;
          const codeMark = state.schema.marks.code;
          if (codeMark && state.doc.rangeHasMark(range.from, range.to, codeMark)) return;

          const href = normalizeSafeUrl(rawUrl);
          if (!href) return;

          const linkType = state.schema.marks.link;
          if (!linkType) return;

          const mark = linkType.create({
            href,
            target: '_blank',
            rel: 'noopener noreferrer',
            class: 'kanso-web-link',
          });
          state.tr
            .insertText(label, range.from, range.to)
            .addMark(range.from, range.from + label.length, mark)
            .removeStoredMark(linkType)
            .setMeta('preventAutolink', true);
        },
      }),
    ];
  },
});

type TableCellAlign = 'left' | 'center' | 'right' | null;

function splitMarkdownTableRow(line: string): string[] {
  let working = line.trim();
  if (working.startsWith('|')) {
    working = working.slice(1);
  }
  if (working.endsWith('|')) {
    let slashCount = 0;
    for (let i = working.length - 2; i >= 0 && working[i] === '\\'; i--) {
      slashCount++;
    }
    if (slashCount % 2 === 0) {
      working = working.slice(0, -1);
    }
  }

  const cells: string[] = [];
  let current = '';
  let inBackticks = false;

  for (let i = 0; i < working.length; i++) {
    const ch = working[i];
    if (ch === '\\' && i + 1 < working.length && working[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '`') {
      inBackticks = !inBackticks;
      current += ch;
      continue;
    }
    if (ch === '|' && !inBackticks) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseTableSeparatorRow(line: string): TableCellAlign[] | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes('|')) return null;
  const cells = splitMarkdownTableRow(trimmed);
  if (cells.length === 0) return null;

  const alignments: TableCellAlign[] = [];
  for (const raw of cells) {
    const cell = raw.trim();
    if (!/^:?-+:?$/.test(cell) || !cell.includes('-')) {
      return null;
    }
    const leftColon = cell.startsWith(':');
    const rightColon = cell.endsWith(':');
    if (leftColon && rightColon) {
      alignments.push('center');
    } else if (leftColon) {
      alignments.push('left');
    } else if (rightColon) {
      alignments.push('right');
    } else {
      alignments.push(null);
    }
  }
  return alignments;
}

function hasMarkdownTable(text: string): boolean {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (line.includes('|') && splitMarkdownTableRow(line).some(Boolean)) {
      if (parseTableSeparatorRow(lines[i + 1])) {
        return true;
      }
    }
  }
  return false;
}

function looksLikeMarkdown(text: string): boolean {
  return (
    /^#{1,3}\s+/m.test(text) ||
    /^[-*]\s+\[[ xX]\]\s+/m.test(text) ||
    /^[-*]\s+\S+/m.test(text) ||
    /^\d+\.\s+\S+/m.test(text) ||
    /^>\s+\S+/m.test(text) ||
    /^\|\s+[^|\n]+$/m.test(text) ||
    /^```/m.test(text) ||
    /\*\*[^*]+\*\*/.test(text) ||
    /(?:^|[^![\\])\[[^[\]\n]+\]\([^\s)\n]+\)/.test(text) ||
    hasMarkdownTable(text)
  );
}

function escapeHtmlStr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttrStr(s: string): string {
  return escapeHtmlStr(s).replace(/"/g, '&quot;');
}

function applyBasicInlineFormatting(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

function inlineMd(s: string): string {
  const placeholders: string[] = [];
  const stash = (html: string) => {
    const token = `\u0000KANSO_INLINE_${placeholders.length}\u0000`;
    placeholders.push(html);
    return token;
  };

  // 1. Stash inline code spans first so URLs/asterisks inside `code` stay literal
  let working = s.replace(/`([^`]+)`/g, (_m, code) =>
    stash(`<code>${escapeHtmlStr(code)}</code>`)
  );

  // 2. Stash Markdown links [label](url)
  working = working.replace(
    /(\\*)\[([^[\]\n]+)\]\(([^\s)\n]+(?:\([^\s)\n]*\)[^\s)\n]*)*)\)/g,
    (full, slashes: string, label: string, rawUrl: string) => {
      if (slashes.length % 2 === 1) return full;
      const safeHref = normalizeSafeUrl(rawUrl);
      if (!safeHref) return full;
      const formattedLabel = applyBasicInlineFormatting(escapeHtmlStr(label));
      return (
        slashes +
        stash(
          `<a href="${escapeAttrStr(safeHref)}" target="_blank" rel="noopener noreferrer" class="kanso-web-link">${formattedLabel}</a>`
        )
      );
    }
  );

  // 3. Escape remaining raw text
  working = escapeHtmlStr(working);

  // 4. Auto-link bare URLs in remaining plain text
  working = working.replace(
    /(https?:\/\/[^\s<>"'\u0000]+|www\.[^\s<>"'\u0000]+)/gi,
    (rawMatch) => {
      let urlPart = rawMatch;
      let trailing = '';
      while (/[.,;:!?)]$/.test(urlPart)) {
        const lastChar = urlPart.slice(-1);
        if (lastChar === ')') {
          const opens = (urlPart.match(/\(/g) || []).length;
          const closes = (urlPart.match(/\)/g) || []).length;
          if (closes <= opens) break;
        }
        trailing = lastChar + trailing;
        urlPart = urlPart.slice(0, -1);
      }
      const unescapedUrl = urlPart
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      const safeHref = normalizeSafeUrl(unescapedUrl);
      if (!safeHref) return rawMatch;
      return (
        stash(
          `<a href="${escapeAttrStr(safeHref)}" target="_blank" rel="noopener noreferrer" class="kanso-web-link">${urlPart}</a>`
        ) + trailing
      );
    }
  );

  // 5. Apply bold / strike / italic safely without touching stashed HTML attributes
  working = applyBasicInlineFormatting(working);

  // 6. Restore stashed inline tokens
  return working.replace(/\u0000KANSO_INLINE_(\d+)\u0000/g, (_m, idx) => {
    return placeholders[Number(idx)] ?? '';
  });
}

function markdownToHtml(md: string): string {
  const normalized = md.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeLang = 'plaintext';
  let codeBuf: string[] = [];
  let listMode: 'ul' | 'ol' | 'task' | null = null;
  let paragraphBuf: string[] = [];
  let quoteBuf: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = paragraphBuf
      .map((l) => l.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s{2,}/g, ' ');
    if (joined) {
      out.push(`<p>${inlineMd(joined)}</p>`);
    }
    paragraphBuf = [];
  };

  const flushQuote = () => {
    if (quoteBuf.length === 0) return;
    const joined = quoteBuf
      .map((l) => l.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s{2,}/g, ' ');
    if (joined) {
      out.push(`<blockquote><p>${inlineMd(joined)}</p></blockquote>`);
    }
    quoteBuf = [];
  };

  const closeList = () => {
    if (listMode === 'ul') out.push('</ul>');
    else if (listMode === 'ol') out.push('</ol>');
    else if (listMode === 'task') out.push('</ul>');
    listMode = null;
  };

  const detectListKind = (raw: string): 'task' | 'ul' | 'ol' | null => {
    const t = raw.trim();
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(t)) return 'task';
    if (/^[-*+]\s+/.test(t)) return 'ul';
    if (/^\d+[.)]\s+/.test(t)) return 'ol';
    return null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      flushParagraph();
      flushQuote();
      if (!inCode) {
        closeList();
        inCode = true;
        codeLang = line.trim().slice(3).trim() || 'plaintext';
        codeBuf = [];
      } else {
        out.push(
          `<pre data-language="${escapeHtmlStr(codeLang)}"><code class="language-${escapeHtmlStr(
            codeLang
          )}">${escapeHtmlStr(codeBuf.join('\n'))}</code></pre>`
        );
        inCode = false;
        codeBuf = [];
      }
      continue;
    }

    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushQuote();
      if (listMode) {
        // Keep the list open across blank lines when the next non-blank line continues the same list type
        let lookahead = i + 1;
        while (lookahead < lines.length && !lines[lookahead].trim()) {
          lookahead++;
        }
        const nextKind =
          lookahead < lines.length ? detectListKind(lines[lookahead]) : null;
        if (nextKind !== listMode) {
          closeList();
        }
      }
      continue;
    }

    // GFM Pipe Table (header row + alignment/separator row + body rows)
    const nextAligns =
      i + 1 < lines.length && trimmed.includes('|')
        ? parseTableSeparatorRow(lines[i + 1])
        : null;
    if (nextAligns) {
      flushParagraph();
      flushQuote();
      closeList();
      const headerCells = splitMarkdownTableRow(trimmed);
      const colCount = Math.max(nextAligns.length, headerCells.length);
      const colAlign = (idx: number) => nextAligns[idx] ?? null;
      const cellAttr = (align: TableCellAlign) =>
        align ? ` style="text-align: ${align}"` : '';

      const tableRows: string[] = [];
      const headerHtml = Array.from({ length: colCount }, (_, idx) => {
        const rawCell = headerCells[idx] ?? '';
        const content = rawCell ? inlineMd(rawCell) : '';
        return `<th${cellAttr(colAlign(idx))}><p>${content}</p></th>`;
      }).join('');
      tableRows.push(`<tr>${headerHtml}</tr>`);

      let j = i + 2;
      while (j < lines.length) {
        const rowLine = lines[j];
        const rowTrimmed = rowLine.trim();
        if (
          !rowTrimmed ||
          !rowTrimmed.includes('|') ||
          rowTrimmed.startsWith('```') ||
          /^#{1,6}\s+/.test(rowTrimmed) ||
          /^---+$/.test(rowTrimmed)
        ) {
          break;
        }
        const rowCells = splitMarkdownTableRow(rowTrimmed);
        const bodyHtml = Array.from({ length: colCount }, (_, idx) => {
          const rawCell = rowCells[idx] ?? '';
          const content = rawCell ? inlineMd(rawCell) : '';
          return `<td${cellAttr(colAlign(idx))}><p>${content}</p></td>`;
        }).join('');
        tableRows.push(`<tr>${bodyHtml}</tr>`);
        j++;
      }

      out.push(`<table><tbody>${tableRows.join('')}</tbody></table>`);
      i = j - 1;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushParagraph();
      flushQuote();
      closeList();
      out.push('<hr />');
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      flushParagraph();
      flushQuote();
      closeList();
      const lvl = Math.min(3, hMatch[1].length);
      out.push(`<h${lvl}>${inlineMd(hMatch[2].trim())}</h${lvl}>`);
      continue;
    }

    const taskMatch = trimmed.match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/);
    if (taskMatch) {
      flushParagraph();
      flushQuote();
      if (listMode !== 'task') {
        closeList();
        out.push('<ul data-type="taskList">');
        listMode = 'task';
      }
      const checked = taskMatch[1].toLowerCase() === 'x';
      out.push(
        `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><p>${inlineMd(
          taskMatch[2].trim()
        )}</p></li>`
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
    if (ulMatch) {
      flushParagraph();
      flushQuote();
      if (listMode !== 'ul') {
        closeList();
        out.push('<ul>');
        listMode = 'ul';
      }
      out.push(`<li><p>${inlineMd(ulMatch[1].trim())}</p></li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (olMatch) {
      flushParagraph();
      flushQuote();
      if (listMode !== 'ol') {
        closeList();
        out.push('<ol>');
        listMode = 'ol';
      }
      out.push(`<li><p>${inlineMd(olMatch[1].trim())}</p></li>`);
      continue;
    }

    const qMatch = trimmed.match(/^>\s?(.*)$/) || (!trimmed.slice(1).includes('|') ? trimmed.match(/^\|\s+(.*)$/) : null);
    if (qMatch) {
      flushParagraph();
      closeList();
      const qText = qMatch[1].trim();
      if (!qText) {
        flushQuote();
      } else {
        quoteBuf.push(qText);
      }
      continue;
    }

    // Continuation or plain paragraph line: join single line wraps cleanly
    flushQuote();
    closeList();
    paragraphBuf.push(trimmed);
  }

  flushParagraph();
  flushQuote();
  closeList();
  if (inCode && codeBuf.length > 0) {
    out.push(
      `<pre data-language="${escapeHtmlStr(codeLang)}"><code class="language-${escapeHtmlStr(
        codeLang
      )}">${escapeHtmlStr(codeBuf.join('\n'))}</code></pre>`
    );
  }
  return out.join('');
}

function cleanPastedHtml(rawHtml: string): string {
  if (typeof DOMParser === 'undefined') return rawHtml;
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const body = doc.body;
    if (!body) return rawHtml;

    const VOID_MEDIA_SELECTOR = 'img, hr, table, svg, pre, code, iframe, video, audio';
    const isEmptySpacerElement = (el: Element): boolean => {
      if (el.querySelector(VOID_MEDIA_SELECTOR)) return false;
      const text = (el.textContent || '')
        .replace(/[\u00a0\u200b-\u200d\ufeff]/g, '')
        .trim();
      return text.length === 0;
    };

    // 1. Strip empty spacer paragraphs, divs, headings, and blockquotes
    const spacerCandidates = Array.from(
      body.querySelectorAll('p, div, span, h1, h2, h3, h4, h5, h6, blockquote')
    ).reverse();
    for (const el of spacerCandidates) {
      const tag = el.tagName.toLowerCase();
      // Preserve Google Docs / Notion wrapper spans only if non-empty
      if (tag === 'div' && el.children.length > 0 && !isEmptySpacerElement(el)) continue;
      if (isEmptySpacerElement(el)) {
        el.remove();
      }
    }

    // 2. Clean leading/trailing/consecutive <br> tags inside text blocks and list items
    for (const block of Array.from(body.querySelectorAll('p, li, blockquote, h1, h2, h3, h4, h5, h6'))) {
      const brs = Array.from(block.querySelectorAll('br'));
      for (const br of brs) {
        if (br.closest('pre, code')) continue;
        const prev = br.previousSibling;
        const next = br.nextSibling;
        const prevEmpty =
          !prev || (prev.nodeType === Node.TEXT_NODE && !(prev.textContent || '').trim());
        const nextEmpty =
          !next || (next.nodeType === Node.TEXT_NODE && !(next.textContent || '').trim());
        const prevIsBr = prev instanceof Element && prev.tagName.toLowerCase() === 'br';
        if (prevEmpty || nextEmpty || prevIsBr) {
          br.remove();
        }
      }
    }

    // 3. Remove whitespace-only text nodes between block containers and normalize inline whitespace outside <pre>/<code>
    const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      textNodes.push(current as Text);
      current = walker.nextNode();
    }
    const BLOCK_CONTAINER_TAGS = new Set([
      'BODY',
      'UL',
      'OL',
      'TABLE',
      'THEAD',
      'TBODY',
      'TR',
      'BLOCKQUOTE',
    ]);
    for (const node of textNodes) {
      const parentEl = node.parentElement;
      if (!parentEl || parentEl.closest('pre, code')) continue;
      const val = node.nodeValue || '';
      if (!val.replace(/[\u00a0\u200b-\u200d\ufeff]/g, '').trim()) {
        if (BLOCK_CONTAINER_TAGS.has(parentEl.tagName)) {
          node.remove();
          continue;
        }
      }
      node.nodeValue = val.replace(/[ \t\r\n]+/g, ' ');
    }

    // 4. Merge adjacent identical <ul> / <ol> lists that had spacer nodes stripped between them
    for (const container of [body, ...Array.from(body.querySelectorAll('div, blockquote, li'))]) {
      let child = container.firstElementChild;
      while (child && child.nextElementSibling) {
        const next = child.nextElementSibling;
        const tag = child.tagName.toLowerCase();
        if (
          (tag === 'ul' || tag === 'ol') &&
          next.tagName.toLowerCase() === tag &&
          (child.getAttribute('data-type') || '') === (next.getAttribute('data-type') || '')
        ) {
          while (next.firstChild) {
            child.appendChild(next.firstChild);
          }
          next.remove();
          continue;
        }
        child = next;
      }
    }

    return body.innerHTML.trim();
  } catch {
    return rawHtml;
  }
}

function isTableHeaderRowActive(editor: Editor): boolean {
  if (!editor.isActive('table')) return false;
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'table') {
      const firstRow = node.firstChild;
      if (!firstRow || firstRow.childCount === 0) return false;
      return firstRow.firstChild?.type.name === 'tableHeader';
    }
  }
  return false;
}

function getActiveTableCellAlign(editor: Editor): TableCellAlign {
  if (!editor.isActive('table')) return null;
  const align =
    (editor.getAttributes('tableHeader')?.align as TableCellAlign | undefined) ??
    (editor.getAttributes('tableCell')?.align as TableCellAlign | undefined) ??
    null;
  return align === 'left' || align === 'center' || align === 'right' ? align : null;
}

function applyTableColumnAlignment(
  editor: Editor,
  align: 'left' | 'center' | 'right'
): void {
  if (!editor.isActive('table')) return;
  const { state, view } = editor;
  try {
    const rect = selectedRect(state);
    const cellPositions = new Set<number>();
    for (let row = 0; row < rect.map.height; row++) {
      for (let col = rect.left; col < rect.right; col++) {
        cellPositions.add(rect.tableStart + rect.map.map[row * rect.map.width + col]);
      }
    }
    const current = getActiveTableCellAlign(editor);
    const nextAlign: TableCellAlign = current === align ? null : align;
    const tr = state.tr;
    cellPositions.forEach((pos) => {
      const cell = tr.doc.nodeAt(pos);
      if (cell) {
        tr.setNodeMarkup(pos, undefined, { ...cell.attrs, align: nextAlign });
      }
    });
    if (tr.docChanged) {
      view.dispatch(tr);
      view.focus();
    }
  } catch {
    const current = getActiveTableCellAlign(editor);
    editor
      .chain()
      .focus()
      .setCellAttribute('align', current === align ? null : align)
      .run();
  }
}

interface FloatingPos {
  top: number;
  left: number;
  placement: 'above' | 'below';
}

interface TiptapEditorProps {
  docId: string;
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  compact?: boolean;
  variant?: 'default' | 'borderless';
  hideBorderlessToolbar?: boolean;
  blockHandles?: boolean;
  autoFocus?: boolean;
  onEditorReady?: (editor: Editor | null) => void;
  onFocus?: (editor: Editor) => void;
  onBlur?: (editor: Editor) => void;
  allNotes?: Entry[];
  onOpenNote?: (
    noteId: string,
    title?: string,
    options?: { newTab?: boolean },
  ) => void;
  onCreateLinkedNote?: (title: string) => Entry;
  onTimestampLinkClick?: (seconds: number) => void;
  onAnnotateSelection?: (info: {
    quoteText: string;
    applyMark: (annotationId: string, color: AiMarginAnnotationColor) => void;
  }) => void;
}

type WikiCandidate =
  | { kind: 'note'; note: Entry }
  | { kind: 'create'; title: string };

interface LinkPopoverState {
  mode: 'view' | 'edit';
  href: string;
  text: string;
  from: number;
  to: number;
  hasExistingLink: boolean;
  top: number;
  left: number;
  placement: 'above' | 'below';
}

export const TiptapEditor: React.FC<TiptapEditorProps> = ({
  docId,
  content,
  onChange,
  placeholder = 'Write notes, paste Markdown, or type / for blocks...',
  minHeight = 200,
  compact = false,
  variant = 'default',
  hideBorderlessToolbar = false,
  blockHandles = false,
  autoFocus = false,
  onEditorReady,
  onFocus,
  onBlur,
  allNotes,
  onOpenNote,
  onCreateLinkedNote,
  onTimestampLinkClick,
  onAnnotateSelection,
}) => {
  const wikiCtx = useEditorWikiLinks();
  const effectiveAllNotes = allNotes ?? wikiCtx?.allNotes;
  const effectiveOnOpenNote = onOpenNote ?? wikiCtx?.onOpenNote;
  const effectiveOnCreateLinkedNote =
    onCreateLinkedNote ?? wikiCtx?.onCreateLinkedNote;

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashCoords, setSlashCoords] = useState<{ top: number; left: number } | null>(null);
  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiIndex, setWikiIndex] = useState(0);
  const [wikiCoords, setWikiCoords] = useState<{ top: number; left: number } | null>(null);
  const [selectionBar, setSelectionBar] = useState<FloatingPos | null>(null);
  const [linkPopover, setLinkPopover] = useState<LinkPopoverState | null>(null);
  const [linkUrlDraft, setLinkUrlDraft] = useState('');
  const [linkTextDraft, setLinkTextDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [hoveredBlock, setHoveredBlock] = useState<BlockTargetInfo | null>(null);
  const [blockMenuTarget, setBlockMenuTarget] = useState<{
    block: BlockTargetInfo;
    top: number;
    left: number;
    showTurnInto: boolean;
  } | null>(null);
  const [draggingBlock, setDraggingBlock] = useState<BlockTargetInfo | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetSpec | null>(null);
  const [imageModal, setImageModal] = useState<{
    open: boolean;
    url: string;
    caption: string;
    insertPos?: number;
  }>({ open: false, url: '', caption: '' });
  const [bookmarkModal, setBookmarkModal] = useState<{
    open: boolean;
    url: string;
    title: string;
    description: string;
    insertPos?: number;
  }>({ open: false, url: '', title: '', description: '' });
  const [, forceRerender] = useState(0);

  const slashRangeRef = useRef<{ from: number; to: number } | null>(null);
  const slashOpenRef = useRef(false);
  const slashIndexRef = useRef(0);
  const filteredSlashRef = useRef<SlashItem[]>(SLASH_ITEMS);
  const wikiRangeRef = useRef<{ from: number; to: number } | null>(null);
  const wikiOpenRef = useRef(false);
  const wikiIndexRef = useRef(0);
  const wikiCandidatesRef = useRef<WikiCandidate[]>([]);
  const linkPopoverRef = useRef<LinkPopoverState | null>(null);
  linkPopoverRef.current = linkPopover;
  const linkUrlInputRef = useRef<HTMLInputElement | null>(null);
  const allNotesRef = useRef<Entry[] | undefined>(effectiveAllNotes);
  allNotesRef.current = effectiveAllNotes;
  const onOpenNoteRef = useRef(effectiveOnOpenNote);
  onOpenNoteRef.current = effectiveOnOpenNote;
  const onCreateLinkedNoteRef = useRef(effectiveOnCreateLinkedNote);
  onCreateLinkedNoteRef.current = effectiveOnCreateLinkedNote;
  const onTimestampLinkClickRef = useRef(onTimestampLinkClick);
  onTimestampLinkClickRef.current = onTimestampLinkClick;
  const onAnnotateSelectionRef = useRef(onAnnotateSelection);
  onAnnotateSelectionRef.current = onAnnotateSelection;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const hoverRafRef = useRef<number | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const lastEmittedHtmlRef = useRef<string>(content || '');
  const prevDocIdRef = useRef<string>(docId);

  const allSlashItems = useMemo(() => {
    if (!effectiveAllNotes) return SLASH_ITEMS;
    const linkItem: SlashItem = {
      id: 'wikilink',
      label: 'Link to Note [[',
      description: 'Reference or create a linked note',
      keywords: 'wikilink link note reference [[ connection',
      icon: Link2,
      action: (ed) => {
        ed.chain().focus().insertContent('[[').run();
      },
    };
    return [...SLASH_ITEMS, linkItem];
  }, [effectiveAllNotes]);

  const filteredSlash = useMemo(() => {
    const q = slashQuery.trim().toLowerCase();
    if (!q) return allSlashItems;
    return allSlashItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [slashQuery, allSlashItems]);

  const wikiCandidates = useMemo<WikiCandidate[]>(() => {
    if (!effectiveAllNotes) return [];
    const q = wikiQuery.trim();
    const qLower = q.toLowerCase();
    const matches = effectiveAllNotes
      .filter((n) => n.id !== docId && !n.archived)
      .filter((n) => !qLower || (n.title || 'Untitled Note').toLowerCase().includes(qLower))
      .slice(0, 8)
      .map((note): WikiCandidate => ({ kind: 'note', note }));

    const exactExists =
      qLower.length > 0 &&
      effectiveAllNotes.some(
        (n) => !n.archived && (n.title || '').trim().toLowerCase() === qLower
      );
    if (q && !exactExists && effectiveOnCreateLinkedNote) {
      matches.push({ kind: 'create', title: q });
    }
    return matches;
  }, [effectiveAllNotes, wikiQuery, docId, effectiveOnCreateLinkedNote]);

  slashOpenRef.current = slashOpen;
  slashIndexRef.current = slashIndex;
  filteredSlashRef.current = filteredSlash;
  wikiOpenRef.current = wikiOpen;
  wikiIndexRef.current = wikiIndex;
  wikiCandidatesRef.current = wikiCandidates;

  const updateSelectionToolbar = useCallback(
    (ed: Editor) => {
      const { from, to, empty } = ed.state.selection;
      if (empty || from === to || ed.isActive('codeBlock') || !ed.isFocused) {
        setSelectionBar(null);
        return;
      }

      let rect: DOMRect | null = null;
      const domSel = window.getSelection();
      if (domSel && domSel.rangeCount > 0 && !domSel.isCollapsed) {
        const r = domSel.getRangeAt(0).getBoundingClientRect();
        if (r.width > 0 || r.height > 0) rect = r;
      }

      if (!rect) {
        try {
          const start = ed.view.coordsAtPos(from);
          const end = ed.view.coordsAtPos(to);
          rect = new DOMRect(
            Math.min(start.left, end.left),
            Math.min(start.top, end.top),
            Math.max(1, Math.abs(end.right - start.left)),
            Math.max(16, Math.abs(end.bottom - start.top))
          );
        } catch {
          setSelectionBar(null);
          return;
        }
      }

      const barHalfWidth = 172;
      const centerX = rect.left + rect.width / 2;
      const clampedLeft = Math.max(
        barHalfWidth + 12,
        Math.min(window.innerWidth - barHalfWidth - 12, centerX)
      );
      const showBelow = rect.top < 68;
      setSelectionBar({
        top: showBelow ? rect.bottom + 8 : rect.top - 48,
        left: clampedLeft,
        placement: showBelow ? 'below' : 'above',
      });
    },
    [variant]
  );

  const computePopoverPos = useCallback((rect: DOMRect) => {
    const popWidth = 304;
    const popHeight = 178;
    const clampedLeft = Math.max(
      12,
      Math.min(window.innerWidth - popWidth - 12, rect.left)
    );
    const openAbove =
      rect.bottom + popHeight > window.innerHeight - 64 && rect.top > popHeight + 16;
    return {
      top: openAbove ? rect.top - 8 : rect.bottom + 8,
      left: clampedLeft,
      placement: (openAbove ? 'above' : 'below') as 'above' | 'below',
    };
  }, []);

  const openLinkPopoverForEditor = useCallback(
    (ed: Editor, mode: 'view' | 'edit' = 'edit') => {
      const { state } = ed;
      const linkMarkType = state.schema.marks.link;
      let from = state.selection.from;
      let to = state.selection.to;
      let href = (ed.getAttributes('link')?.href as string) || '';
      const hasExistingLink = Boolean(linkMarkType && ed.isActive('link'));

      if (hasExistingLink && linkMarkType) {
        const range = getMarkRange(state.selection.$from, linkMarkType);
        if (range) {
          from = range.from;
          to = range.to;
        }
      }

      const text = from < to ? state.doc.textBetween(from, to, ' ') : '';
      let rect: DOMRect;
      try {
        const start = ed.view.coordsAtPos(from);
        const end = ed.view.coordsAtPos(Math.max(from, to));
        rect = new DOMRect(
          Math.min(start.left, end.left),
          Math.min(start.top, end.top),
          Math.max(16, Math.abs(end.right - start.left)),
          Math.max(18, Math.abs(end.bottom - start.top))
        );
      } catch {
        rect = new DOMRect(window.innerWidth / 2 - 150, 140, 20, 20);
      }
      const pos = computePopoverPos(rect);
      setSelectionBar(null);
      setSlashOpen(false);
      setWikiOpen(false);
      setLinkUrlDraft(href);
      setLinkTextDraft(text);
      setLinkError('');
      setLinkCopied(false);
      setLinkPopover({
        mode,
        href,
        text,
        from,
        to,
        hasExistingLink,
        ...pos,
      });
    },
    [computePopoverPos]
  );

  const openLinkPopoverRef = useRef(openLinkPopoverForEditor);
  openLinkPopoverRef.current = openLinkPopoverForEditor;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        blockquote: false,
        codeBlock: false,
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          markdownLinks: false,
          defaultProtocol: 'https',
          HTMLAttributes: {
            class: 'kanso-web-link',
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          isAllowedUri: (url, ctx) => {
            if (/^\s*#ts=\d+\s*$/i.test(url)) return true;
            if (/^\s*(javascript|data|vbscript|file):/i.test(url)) return false;
            return ctx.defaultValidate(url);
          },
        },
      }),
      CustomBlockquote,
      MarkdownLinkInputExtension,
      CustomCodeBlock,
      Placeholder.configure({ placeholder }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({
        table: false,
      }),
      KansoTable.configure({
        resizable: true,
        renderWrapper: true,
        cellMinWidth: 64,
        handleWidth: 6,
        lastColumnResizable: true,
        View: KansoTableView,
      }),
      CalloutNode,
      ToggleNode,
      ColumnsNode,
      ColumnNode,
      ImageEmbedNode,
      BookmarkNode,
      WikiLinkNode,
      AiAnnotationMark,
      TabIndentExtension,
    ],
    content: content || '',
    editorProps: {
      handleDOMEvents: {
        dblclick: (view, event) => {
          const ed = editorRef.current;
          if (!ed || !ed.isEditable) return false;
          const colIdx = getActiveResizeColumnIndex(view, event);
          if (colIdx === null) return false;
          event.preventDefault();
          return autoFitTableColumns(ed, colIdx);
        },
      },
      handleClick: (view, pos, event) => {
        const targetEl = event.target;
        const anchorEl =
          targetEl instanceof HTMLElement
            ? (targetEl.closest('a[href]') as HTMLAnchorElement | null)
            : null;
        if (!anchorEl || !view.dom.contains(anchorEl)) {
          if (linkPopoverRef.current) setLinkPopover(null);
          return false;
        }

        const linkMarkType = view.state.schema.marks.link;
        const resolvedPos = view.state.doc.resolve(pos);
        const markRange = linkMarkType ? getMarkRange(resolvedPos, linkMarkType) : undefined;
        const rawHref = anchorEl.getAttribute('href') || '';
        const tsMatch = rawHref.trim().match(/^#ts=(\d+)$/i);
        if (tsMatch) {
          event.preventDefault();
          const seconds = Number(tsMatch[1]);
          if (Number.isFinite(seconds) && onTimestampLinkClickRef.current) {
            onTimestampLinkClickRef.current(seconds);
          }
          return true;
        }

        const safeHref = normalizeSafeUrl(rawHref) || rawHref;

        if (event.metaKey || event.ctrlKey) {
          event.preventDefault();
          openExternalAnchorSafely(safeHref);
          return true;
        }

        event.preventDefault();
        const from = markRange?.from ?? pos;
        const to = markRange?.to ?? pos;
        const linkText =
          markRange && markRange.from < markRange.to
            ? view.state.doc.textBetween(markRange.from, markRange.to, ' ')
            : anchorEl.textContent || '';
        const coords = computePopoverPos(anchorEl.getBoundingClientRect());
        setSelectionBar(null);
        setSlashOpen(false);
        setWikiOpen(false);
        setLinkUrlDraft(safeHref);
        setLinkTextDraft(linkText);
        setLinkError('');
        setLinkCopied(false);
        setLinkPopover({
          mode: 'view',
          href: safeHref,
          text: linkText,
          from,
          to,
          hasExistingLink: true,
          ...coords,
        });
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (event.dataTransfer?.types?.includes('application/x-kanso-block')) {
          return false;
        }
        if (moved) return false;
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
        if (!imageFile) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const insertPos = coords?.pos ?? view.state.selection.from;
        void (async () => {
          try {
            const { dataUrl, mimeType } = await compressUploadedNoteImage(imageFile);
            const id = makeNoteImageId();
            const uri = await noteImageDb.saveImage(id, dataUrl, mimeType);
            emitSyncBodyDirty('image', id);
            editorRef.current
              ?.chain()
              .focus()
              .insertContentAt(insertPos, [
                {
                  type: 'imageEmbed',
                  attrs: {
                    src: uri,
                    alt: imageFile.name.replace(/\.[^.]+$/, '') || 'Embedded image',
                    caption: '',
                    width: 'default',
                  },
                },
                { type: 'paragraph' },
              ])
              .run();
          } catch {
            // Ignore failed image drop
          }
        })();
        return true;
      },
      handlePaste: (view, event) => {
        if (editorRef.current?.isActive('codeBlock')) {
          return false;
        }
        const clipboardFiles = event.clipboardData?.files;
        const imageFile = clipboardFiles
          ? Array.from(clipboardFiles).find((f) => f.type.startsWith('image/'))
          : undefined;
        if (imageFile) {
          event.preventDefault();
          const insertPos = view.state.selection.from;
          void (async () => {
            try {
              const { dataUrl, mimeType } = await compressUploadedNoteImage(imageFile);
              const id = makeNoteImageId();
              const uri = await noteImageDb.saveImage(id, dataUrl, mimeType);
              emitSyncBodyDirty('image', id);
              editorRef.current
                ?.chain()
                .focus()
                .insertContentAt(insertPos, [
                  {
                    type: 'imageEmbed',
                    attrs: {
                      src: uri,
                      alt: imageFile.name.replace(/\.[^.]+$/, '') || 'Embedded image',
                      caption: '',
                      width: 'default',
                    },
                  },
                  { type: 'paragraph' },
                ])
                .run();
            } catch {
              // Ignore clipboard image failure
            }
          })();
          return true;
        }

        const htmlData = event.clipboardData?.getData('text/html') || '';
        const textData = event.clipboardData?.getData('text/plain') || '';
        const hasSemanticHtml =
          Boolean(htmlData) &&
          /<(table|thead|tbody|tr|th|td|ul|ol|li|h[1-6]|blockquote|strong|b|em|i|a)\b/i.test(
            htmlData
          );

        const singleBareUrl = !hasSemanticHtml ? parseSingleBareUrl(textData) : null;
        if (singleBareUrl && editorRef.current) {
          event.preventDefault();
          const activeEd = editorRef.current;
          if (!activeEd.state.selection.empty) {
            activeEd.chain().focus().setLink({ href: singleBareUrl }).run();
          } else {
            activeEd
              .chain()
              .focus()
              .insertContent([
                {
                  type: 'text',
                  text: textData.trim(),
                  marks: [
                    {
                      type: 'link',
                      attrs: {
                        href: singleBareUrl,
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        class: 'kanso-web-link',
                      },
                    },
                  ],
                },
                { type: 'text', text: ' ' },
              ])
              .run();
          }
          return true;
        }

        if (hasSemanticHtml && editorRef.current) {
          const cleanedHtml = cleanPastedHtml(htmlData);
          if (cleanedHtml) {
            event.preventDefault();
            editorRef.current.chain().focus().insertContent(cleanedHtml).run();
            return true;
          }
        }

        if (
          textData &&
          ((!htmlData && (looksLikeMarkdown(textData) || textData.includes('\n'))) ||
            (!hasSemanticHtml &&
              (hasMarkdownTable(textData) ||
                looksLikeMarkdown(textData) ||
                textData.includes('\n'))))
        ) {
          event.preventDefault();
          const converted = markdownToHtml(textData);
          editorRef.current?.chain().focus().insertContent(converted).run();
          return true;
        }
        return false;
      },
      handleKeyDown: (_view, event) => {
        if (wikiOpenRef.current) {
          const items = wikiCandidatesRef.current;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setWikiIndex((i) => (items.length ? (i + 1) % items.length : 0));
            return true;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            setWikiIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
            return true;
          }
          if (event.key === 'Enter') {
            const selected = items[wikiIndexRef.current];
            const activeEd = editorRef.current;
            if (selected && activeEd) {
              event.preventDefault();
              let targetNote: Entry | null = null;
              if (selected.kind === 'note') {
                targetNote = selected.note;
              } else if (onCreateLinkedNoteRef.current) {
                targetNote = onCreateLinkedNoteRef.current(selected.title);
              }
              if (targetNote) {
                const chain = activeEd.chain().focus();
                if (wikiRangeRef.current) chain.deleteRange(wikiRangeRef.current);
                chain
                  .insertContent([
                    {
                      type: 'wikiLink',
                      attrs: {
                        noteId: targetNote.id,
                        title: targetNote.title || 'Untitled Note',
                      },
                    },
                    { type: 'text', text: ' ' },
                  ])
                  .run();
              }
              setWikiOpen(false);
              setWikiQuery('');
              return true;
            }
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setWikiOpen(false);
            setWikiQuery('');
            return true;
          }
        }
        if (event.key === 'Escape' && linkPopoverRef.current) {
          event.preventDefault();
          event.stopPropagation();
          setLinkPopover(null);
          return true;
        }
        if (!slashOpenRef.current) return false;
        const items = filteredSlashRef.current;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSlashIndex((i) => (items.length ? (i + 1) % items.length : 0));
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlashIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
          return true;
        }
        if (event.key === 'Enter') {
          const selected = items[slashIndexRef.current];
          const activeEd = editorRef.current;
          if (selected && activeEd) {
            event.preventDefault();
            if (slashRangeRef.current) {
              activeEd.chain().focus().deleteRange(slashRangeRef.current).run();
            }
            if (selected.id === 'link') {
              openLinkPopoverRef.current(activeEd, 'edit');
            } else if (selected.id === 'image') {
              setImageModal({
                open: true,
                url: '',
                caption: '',
                insertPos: activeEd.state.selection.from,
              });
            } else if (selected.id === 'bookmark') {
              setBookmarkModal({
                open: true,
                url: '',
                title: '',
                description: '',
                insertPos: activeEd.state.selection.from,
              });
            } else {
              selected.action(activeEd);
            }
            setSlashOpen(false);
            setSlashQuery('');
            return true;
          }
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setSlashOpen(false);
          setSlashQuery('');
          return true;
        }
        return false;
      },
    },
    onSelectionUpdate: ({ editor: ed }) => {
      updateSelectionToolbar(ed);
      if (variant !== 'borderless') {
        forceRerender((n) => (n + 1) % 10000);
      }
    },
    onTransaction: () => {
      if (variant !== 'borderless') {
        forceRerender((n) => (n + 1) % 10000);
      }
    },
    onFocus: ({ editor: ed }) => {
      onFocusRef.current?.(ed);
    },
    onBlur: ({ editor: ed }) => {
      window.setTimeout(() => {
        setSelectionBar(null);
      }, 140);
      onBlurRef.current?.(ed);
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const normalized = html === '<p></p>' ? '' : html;
      lastEmittedHtmlRef.current = normalized;
      onChangeRef.current(normalized);

      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 48), from, '\n');

      // Detect [[wikilink token at cursor
      const wikiMatch = allNotesRef.current ? textBefore.match(/\[\[([^\]\n]*)$/) : null;
      if (wikiMatch && !ed.isActive('codeBlock')) {
        const query = wikiMatch[1] || '';
        wikiRangeRef.current = { from: from - query.length - 2, to: from };
        setWikiQuery(query);
        setWikiIndex(0);
        try {
          const coords = ed.view.coordsAtPos(from);
          const menuWidth = 264;
          const menuHeight = 280;
          const clampedLeft = Math.max(
            12,
            Math.min(window.innerWidth - menuWidth - 12, coords.left)
          );
          const openAbove = coords.bottom + menuHeight > window.innerHeight - 72;
          setWikiCoords({
            left: clampedLeft,
            top: openAbove
              ? Math.max(12, coords.top - menuHeight - 8)
              : coords.bottom + 6,
          });
        } catch {
          setWikiCoords(null);
        }
        setWikiOpen(true);
        setSlashOpen(false);
        updateSelectionToolbar(ed);
        return;
      } else {
        setWikiOpen(false);
      }

      // Detect slash command token at cursor
      const match = textBefore.match(/(?:^|\s)\/([a-z0-9]*)$/i);
      if (match && !ed.isActive('codeBlock')) {
        const query = match[1] || '';
        slashRangeRef.current = { from: from - query.length - 1, to: from };
        setSlashQuery(query);
        setSlashIndex(0);
        try {
          const coords = ed.view.coordsAtPos(from);
          const menuWidth = 248;
          const menuHeight = 310;
          const clampedLeft = Math.max(
            12,
            Math.min(window.innerWidth - menuWidth - 12, coords.left)
          );
          const openAbove = coords.bottom + menuHeight > window.innerHeight - 72;
          setSlashCoords({
            left: clampedLeft,
            top: openAbove
              ? Math.max(12, coords.top - menuHeight - 8)
              : coords.bottom + 6,
          });
        } catch {
          setSlashCoords(null);
        }
        setSlashOpen(true);
      } else {
        setSlashOpen(false);
      }
      updateSelectionToolbar(ed);
    },
  });

  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    const wikiStorage = (
      editor.storage as {
        wikiLink?: {
          onNavigate?: (
            id: string,
            title: string,
            options?: { newTab?: boolean },
          ) => void;
        };
      }
    ).wikiLink;
    if (wikiStorage) {
      wikiStorage.onNavigate = (targetId, linkTitle, options) => {
        onOpenNoteRef.current?.(targetId, linkTitle, options);
      };
    }
  }, [editor]);

  useEffect(() => {
    onEditorReady?.(editor ?? null);
    return () => onEditorReady?.(null);
  }, [editor, onEditorReady]);

  useEffect(() => {
    if (!autoFocus || !editor) return;
    const raf = window.requestAnimationFrame(() => {
      if (!editor.isDestroyed && !editor.isFocused) {
        editor.commands.focus('end');
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [autoFocus, editor]);

  useEffect(() => {
    if (!editor) return;
    const docChanged = prevDocIdRef.current !== docId;
    prevDocIdRef.current = docId;

    const normalizedNext = content || '';
    if (!docChanged && normalizedNext === lastEmittedHtmlRef.current) {
      return;
    }

    const currentHtml = editor.getHTML();
    const normalizedCurrent = currentHtml === '<p></p>' ? '' : currentHtml;
    if (normalizedCurrent !== normalizedNext) {
      editor.commands.setContent(normalizedNext, { emitUpdate: false });
    }
    lastEmittedHtmlRef.current = normalizedNext;
  }, [docId, editor, content]);

  // Dismiss floating selection bar / link popover on scroll so it never drifts away from text
  useEffect(() => {
    if (!selectionBar && !slashOpen && !linkPopover) return;
    const handleScroll = () => {
      if (selectionBar) setSelectionBar(null);
      if (linkPopover) setLinkPopover(null);
    };
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [selectionBar, slashOpen, linkPopover]);

  // Listen for custom open-popover / open-modal triggers from TiptapThumbToolbar
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    let attachedDom: HTMLElement | null = null;
    const onOpenLink = () => {
      openLinkPopoverRef.current(editor, 'edit');
    };
    const onOpenImage = () => {
      setImageModal({
        open: true,
        url: '',
        caption: '',
        insertPos: editor.state.selection.from,
      });
    };
    const onOpenBookmark = () => {
      setBookmarkModal({
        open: true,
        url: '',
        title: '',
        description: '',
        insertPos: editor.state.selection.from,
      });
    };
    const detach = () => {
      if (!attachedDom) return;
      attachedDom.removeEventListener(OPEN_LINK_POPOVER_EVENT, onOpenLink);
      attachedDom.removeEventListener(OPEN_IMAGE_MODAL_EVENT, onOpenImage);
      attachedDom.removeEventListener(OPEN_BOOKMARK_MODAL_EVENT, onOpenBookmark);
      attachedDom = null;
    };
    const attach = () => {
      const dom = getMountedEditorDom(editor);
      if (!dom || dom === attachedDom) return;
      detach();
      attachedDom = dom;
      dom.addEventListener(OPEN_LINK_POPOVER_EVENT, onOpenLink);
      dom.addEventListener(OPEN_IMAGE_MODAL_EVENT, onOpenImage);
      dom.addEventListener(OPEN_BOOKMARK_MODAL_EVENT, onOpenBookmark);
    };
    attach();
    editor.on('mount', attach);
    editor.on('unmount', detach);
    return () => {
      editor.off('mount', attach);
      editor.off('unmount', detach);
      detach();
    };
  }, [editor]);

  // Autofocus URL field when link edit popover opens; dismiss on outside click / Escape
  useEffect(() => {
    if (!linkPopover) return;
    if (linkPopover.mode === 'edit') {
      window.setTimeout(() => linkUrlInputRef.current?.focus(), 10);
    }
    const onMouseDown = (e: MouseEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('.kanso-link-popover')) return;
      if (targetEl?.closest('a[href]') && getMountedEditorDom(editor)?.contains(targetEl)) return;
      setLinkPopover(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLinkPopover(null);
        editor?.commands.focus();
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [linkPopover, editor]);

  // Dismiss block handle menu on outside click, Escape, or scroll
  useEffect(() => {
    if (!blockMenuTarget) return;
    const onMouseDown = (e: MouseEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('.kanso-block-menu') || targetEl?.closest('.kanso-block-gutter')) {
        return;
      }
      setBlockMenuTarget(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setBlockMenuTarget(null);
        editor?.commands.focus();
      }
    };
    const onScroll = () => setBlockMenuTarget(null);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [blockMenuTarget, editor]);

  // Clear pending rAF on unmount
  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        window.cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  if (!editor) return null;

  const isCodeBlockActive = editor.isActive('codeBlock');
  const isTableActive = editor.isActive('table');
  const tableHasHeader = isTableActive ? isTableHeaderRowActive(editor) : false;
  const activeCellAlign = isTableActive ? getActiveTableCellAlign(editor) : null;
  const activeTableAttrs = isTableActive ? editor.getAttributes('table') : {};
  const freezeFirstCol = Boolean(activeTableAttrs?.freezeFirstCol);
  const tableCellMode: TableCellMode =
    activeTableAttrs?.cellMode === 'truncate' ? 'truncate' : 'wrap';
  const tableViewMode: TableViewMode =
    activeTableAttrs?.viewMode === 'cards' ? 'cards' : 'table';
  const currentCodeLang = (editor.getAttributes('codeBlock')?.language as string) || 'plaintext';

  const applySlashItem = (item: SlashItem) => {
    if (slashRangeRef.current) {
      editor.chain().focus().deleteRange(slashRangeRef.current).run();
    }
    if (item.id === 'link') {
      openLinkPopoverForEditor(editor, 'edit');
    } else if (item.id === 'image') {
      setImageModal({
        open: true,
        url: '',
        caption: '',
        insertPos: editor.state.selection.from,
      });
    } else if (item.id === 'bookmark') {
      setBookmarkModal({
        open: true,
        url: '',
        title: '',
        description: '',
        insertPos: editor.state.selection.from,
      });
    } else {
      item.action(editor);
    }
    setSlashOpen(false);
    setSlashQuery('');
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, mimeType } = await compressUploadedNoteImage(file);
      const id = makeNoteImageId();
      const uri = await noteImageDb.saveImage(id, dataUrl, mimeType);
      emitSyncBodyDirty('image', id);
      setImageModal((prev) => ({
        ...prev,
        url: uri,
        caption: prev.caption || file.name.replace(/\.[^.]+$/, ''),
      }));
    } catch {
      // Ignore failed file read
    } finally {
      e.target.value = '';
    }
  };

  const submitImageModal = (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = imageModal.url.trim();
    if (!rawUrl) return;
    const safeUrl = rawUrl.startsWith('kanso-note-img://')
      ? rawUrl
      : normalizeSafeUrl(rawUrl);
    if (!safeUrl) return;
    const pos = imageModal.insertPos ?? editor.state.selection.from;
    editor
      .chain()
      .focus()
      .insertContentAt(pos, [
        {
          type: 'imageEmbed',
          attrs: {
            src: safeUrl,
            alt: imageModal.caption.trim() || 'Embedded image',
            caption: imageModal.caption.trim(),
            width: 'default',
          },
        },
        { type: 'paragraph' },
      ])
      .run();
    setImageModal({ open: false, url: '', caption: '' });
  };

  const submitBookmarkModal = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = normalizeSafeUrl(bookmarkModal.url);
    if (!safeUrl) return;
    const pos = bookmarkModal.insertPos ?? editor.state.selection.from;
    editor
      .chain()
      .focus()
      .insertContentAt(pos, [
        {
          type: 'bookmarkCard',
          attrs: {
            url: safeUrl,
            title: bookmarkModal.title.trim() || safeUrl,
            description: bookmarkModal.description.trim(),
          },
        },
        { type: 'paragraph' },
      ])
      .run();
    setBookmarkModal({ open: false, url: '', title: '', description: '' });
  };

  const handleSaveLinkPopover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkPopover) return;
    const safeHref = normalizeSafeUrl(linkUrlDraft);
    if (!safeHref) {
      setLinkError('Enter a valid URL (e.g. https://example.com)');
      return;
    }
    const label = linkTextDraft.trim() || safeHref;
    const { from, to } = linkPopover;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to },
        [
          {
            type: 'text',
            text: label,
            marks: [
              {
                type: 'link',
                attrs: {
                  href: safeHref,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  class: 'kanso-web-link',
                },
              },
            ],
          },
        ]
      )
      .unsetMark('link')
      .run();
    setLinkPopover(null);
  };

  const handleUnlinkPopover = () => {
    if (!linkPopover) return;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: linkPopover.from, to: linkPopover.to })
      .unsetLink()
      .run();
    setLinkPopover(null);
  };

  const handleCopyLinkUrl = async () => {
    if (!linkPopover?.href) return;
    try {
      await navigator.clipboard.writeText(linkPopover.href);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const applyWikiCandidate = (candidate: WikiCandidate) => {
    let targetNote: Entry | null = null;
    if (candidate.kind === 'note') {
      targetNote = candidate.note;
    } else if (effectiveOnCreateLinkedNote) {
      targetNote = effectiveOnCreateLinkedNote(candidate.title);
    }
    if (targetNote) {
      const chain = editor.chain().focus();
      if (wikiRangeRef.current) chain.deleteRange(wikiRangeRef.current);
      chain
        .insertContent([
          {
            type: 'wikiLink',
            attrs: {
              noteId: targetNote.id,
              title: targetNote.title || 'Untitled Note',
            },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
    }
    setWikiOpen(false);
    setWikiQuery('');
  };

  const ToolbarBtn: React.FC<{
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
    label: string;
    children: React.ReactNode;
    size?: 'sm' | 'md';
  }> = ({ active, disabled, onClick, label, children, size = 'md' }) => (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={label}
      aria-label={label}
      className={`${
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8'
      } flex items-center justify-center rounded-md transition-colors disabled:opacity-35 hover:bg-[var(--bg-surface-hover)]`}
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text-secondary)',
      }}
    >
      {children}
    </button>
  );

  const wikiMenu = wikiOpen && wikiCandidates.length > 0 && (
    <div
      className={`${
        wikiCoords ? 'fixed' : 'absolute left-2 bottom-2'
      } z-[70] w-66 rounded-xl border p-1.5 space-y-0.5 max-h-[280px] overflow-y-auto`}
      style={{
        ...(wikiCoords ? { top: wikiCoords.top, left: wikiCoords.left } : {}),
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      <div
        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider flex items-center justify-between"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>Link to Note</span>
        <span className="font-mono text-[10px] opacity-70">↵</span>
      </div>
      {wikiCandidates.map((cand, idx) => {
        const active = idx === wikiIndex;
        const key = cand.kind === 'note' ? cand.note.id : `create:${cand.title}`;
        return (
          <button
            key={key}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyWikiCandidate(cand);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors"
            style={{
              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
              color: active ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {cand.kind === 'note' ? (
              <>
                <FileText className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span className="text-xs font-medium truncate">
                  {cand.note.title || 'Untitled Note'}
                </span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-medium truncate">
                  Create &ldquo;{cand.title}&rdquo;
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );

  const slashMenu = slashOpen && filteredSlash.length > 0 && (
    <div
      className={`${
        slashCoords ? 'fixed' : 'absolute left-2 bottom-2'
      } z-[70] w-62 rounded-xl border p-1.5 space-y-0.5 max-h-[300px] overflow-y-auto`}
      style={{
        ...(slashCoords ? { top: slashCoords.top, left: slashCoords.left } : {}),
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      <div
        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider flex items-center justify-between"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>Insert Block</span>
        <span className="font-mono text-[10px] opacity-70">↵</span>
      </div>
      {filteredSlash.map((item, idx) => {
        const Icon = item.icon;
        const active = idx === slashIndex;
        return (
          <button
            key={item.id}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applySlashItem(item);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors"
            style={{
              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
              color: active ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <span
              className="w-6 h-6 rounded-md border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: active ? 'transparent' : 'var(--bg-surface-subtle)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium leading-tight">{item.label}</div>
              <div
                className="text-[10.5px] leading-tight truncate mt-0.5"
                style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                {item.description}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  const linkPopoverNode = linkPopover && (
    <div
      className={`kanso-link-popover fixed z-[75] w-[304px] rounded-xl border p-2.5 ${
        linkPopover.placement === 'above' ? '-translate-y-full' : ''
      }`}
      style={{
        top: linkPopover.top,
        left: linkPopover.left,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {linkPopover.mode === 'view' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 min-w-0">
            <Globe
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
            <span
              className="text-xs font-mono truncate flex-1 min-w-0"
              style={{ color: 'var(--text-secondary)' }}
              title={linkPopover.href}
            >
              {linkPopover.href}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <a
              href={normalizeSafeUrl(linkPopover.href) || linkPopover.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setLinkPopover(null)}
              className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopyLinkUrl()}
              className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: linkCopied ? 'var(--success)' : 'var(--text-secondary)',
              }}
            >
              {linkCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{linkCopied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLinkUrlDraft(linkPopover.href);
                setLinkTextDraft(linkPopover.text);
                setLinkError('');
                setLinkPopover({ ...linkPopover, mode: 'edit' });
              }}
              className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={handleUnlinkPopover}
              title="Remove link"
              aria-label="Remove link"
              className="h-7 w-7 ml-auto rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--danger)',
              }}
            >
              <Unlink className="w-3 h-3" />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveLinkPopover} className="space-y-2">
          <div className="flex items-center justify-between">
            <span
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {linkPopover.hasExistingLink ? 'Edit Link' : 'Insert Web Link'}
            </span>
            <button
              type="button"
              onClick={() => setLinkPopover(null)}
              aria-label="Close link editor"
              className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            ref={linkUrlInputRef}
            type="text"
            value={linkUrlDraft}
            onChange={(e) => {
              setLinkUrlDraft(e.target.value);
              if (linkError) setLinkError('');
            }}
            placeholder="https://example.com"
            aria-label="Link URL"
            className="w-full h-8 px-2.5 rounded-lg border text-xs font-mono outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          <input
            type="text"
            value={linkTextDraft}
            onChange={(e) => setLinkTextDraft(e.target.value)}
            placeholder="Link label (optional)"
            aria-label="Link text"
            className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          {linkError && (
            <p className="text-[11px]" style={{ color: 'var(--danger)' }}>
              {linkError}
            </p>
          )}
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            {linkPopover.hasExistingLink ? (
              <button
                type="button"
                onClick={handleUnlinkPopover}
                className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--danger)',
                }}
              >
                <Unlink className="w-3 h-3" />
                <span>Unlink</span>
              </button>
            ) : (
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Tip: [label](url)
              </span>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLinkPopover(null)}
                className="h-7 px-2.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-7 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );

  const TableActionBtn: React.FC<{
    active?: boolean;
    disabled?: boolean;
    danger?: boolean;
    onClick: () => void;
    label: string;
    children: React.ReactNode;
  }> = ({ active, disabled, danger, onClick, label, children }) => (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={label}
      aria-label={label}
      className="h-7 px-2 shrink-0 inline-flex items-center gap-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        color: danger
          ? 'var(--danger)'
          : active
            ? 'var(--accent)'
            : 'var(--text-secondary)',
      }}
    >
      {children}
    </button>
  );

  const tableControlsBar = isTableActive && (
    <div
      role="toolbar"
      aria-label="Table controls"
      className="sticky top-0 z-20 mb-3 flex items-center gap-0.5 overflow-x-auto no-scrollbar rounded-xl border px-1.5 py-1 backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <TableActionBtn
        disabled={!editor.can().addRowBefore()}
        onClick={() => editor.chain().focus().addRowBefore().run()}
        label="Add row above"
      >
        <BetweenHorizontalStart className="w-3.5 h-3.5" />
        <span>+Row ↑</span>
      </TableActionBtn>
      <TableActionBtn
        disabled={!editor.can().addRowAfter()}
        onClick={() => editor.chain().focus().addRowAfter().run()}
        label="Add row below"
      >
        <BetweenHorizontalEnd className="w-3.5 h-3.5" />
        <span>+Row ↓</span>
      </TableActionBtn>
      <TableActionBtn
        disabled={!editor.can().deleteRow()}
        onClick={() => editor.chain().focus().deleteRow().run()}
        label="Delete row"
      >
        <span>−Row</span>
      </TableActionBtn>

      <span
        className="mx-1 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <TableActionBtn
        disabled={!editor.can().addColumnBefore()}
        onClick={() => editor.chain().focus().addColumnBefore().run()}
        label="Add column left"
      >
        <BetweenVerticalStart className="w-3.5 h-3.5" />
        <span>+Col ←</span>
      </TableActionBtn>
      <TableActionBtn
        disabled={!editor.can().addColumnAfter()}
        onClick={() => editor.chain().focus().addColumnAfter().run()}
        label="Add column right"
      >
        <BetweenVerticalEnd className="w-3.5 h-3.5" />
        <span>+Col →</span>
      </TableActionBtn>
      <TableActionBtn
        disabled={!editor.can().deleteColumn()}
        onClick={() => editor.chain().focus().deleteColumn().run()}
        label="Delete column"
      >
        <span>−Col</span>
      </TableActionBtn>

      <span
        className="mx-1 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <TableActionBtn
        active={tableHasHeader}
        disabled={!editor.can().toggleHeaderRow()}
        onClick={() => editor.chain().focus().toggleHeaderRow().run()}
        label="Toggle header row"
      >
        <PanelTop className="w-3.5 h-3.5" />
        <span>Header</span>
      </TableActionBtn>

      <span
        className="mx-1 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <ToolbarBtn
        size="sm"
        active={activeCellAlign === 'left'}
        onClick={() => applyTableColumnAlignment(editor, 'left')}
        label="Align column left"
      >
        <AlignLeft className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={activeCellAlign === 'center'}
        onClick={() => applyTableColumnAlignment(editor, 'center')}
        label="Align column center"
      >
        <AlignCenter className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={activeCellAlign === 'right'}
        onClick={() => applyTableColumnAlignment(editor, 'right')}
        label="Align column right"
      >
        <AlignRight className="w-3.5 h-3.5" />
      </ToolbarBtn>

      <span
        className="mx-1 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <TableActionBtn
        onClick={() => autoFitTableColumns(editor)}
        label="Auto-fit all column widths (or double-click column border)"
      >
        <ArrowLeftRight className="w-3.5 h-3.5" />
        <span>Auto-fit</span>
      </TableActionBtn>
      <TableActionBtn
        active={freezeFirstCol}
        onClick={() =>
          editor
            .chain()
            .focus()
            .updateAttributes('table', { freezeFirstCol: !freezeFirstCol })
            .run()
        }
        label={freezeFirstCol ? 'Unfreeze first column' : 'Freeze first column'}
      >
        <PanelLeft className="w-3.5 h-3.5" />
        <span>Freeze 1st</span>
      </TableActionBtn>
      <TableActionBtn
        active={tableCellMode === 'truncate'}
        onClick={() =>
          editor
            .chain()
            .focus()
            .updateAttributes('table', {
              cellMode: tableCellMode === 'truncate' ? 'wrap' : 'truncate',
            })
            .run()
        }
        label={
          tableCellMode === 'truncate'
            ? 'Switch to wrapped multi-line cells'
            : 'Switch to compact single-line cells'
        }
      >
        <WrapText className="w-3.5 h-3.5" />
        <span>{tableCellMode === 'truncate' ? 'Compact' : 'Wrap'}</span>
      </TableActionBtn>
      <TableActionBtn
        active={tableViewMode === 'cards'}
        onClick={() =>
          editor
            .chain()
            .focus()
            .updateAttributes('table', {
              viewMode: tableViewMode === 'cards' ? 'table' : 'cards',
            })
            .run()
        }
        label={
          tableViewMode === 'cards'
            ? 'Switch back to table grid'
            : 'View and edit rows as stacked cards'
        }
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span>{tableViewMode === 'cards' ? 'Table' : 'Cards'}</span>
      </TableActionBtn>

      <span
        className="mx-1 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <TableActionBtn
        danger
        disabled={!editor.can().deleteTable()}
        onClick={() => editor.chain().focus().deleteTable().run()}
        label="Delete table"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Delete</span>
      </TableActionBtn>
    </div>
  );

  const floatingSelectionBar = selectionBar ? (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="fixed z-[65] -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-1 rounded-xl border max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar"
      style={{
        top: selectionBar.top,
        left: selectionBar.left,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      <ToolbarBtn
        size="sm"
        active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        label="Heading 1"
      >
        <Heading1 className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        label="Heading 2"
      >
        <Heading2 className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        label="Heading 3"
      >
        <Heading3 className="w-3.5 h-3.5" />
      </ToolbarBtn>

      <span
        className="mx-0.5 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <ToolbarBtn
        size="sm"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
        label="Bold"
      >
        <Bold className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        label="Italic"
      >
        <Italic className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        label="Strikethrough"
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('code')}
        onClick={() => editor.chain().focus().toggleCode().run()}
        label="Inline code"
      >
        <Code className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('link')}
        onClick={() => openLinkPopoverForEditor(editor, 'edit')}
        label="Insert or edit web link"
      >
        <Link2 className="w-3.5 h-3.5" />
      </ToolbarBtn>

      <span
        className="mx-0.5 h-4 w-px shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <ToolbarBtn
        size="sm"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        label="Quote"
      >
        <Quote className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        label="Bullet list"
      >
        <List className="w-3.5 h-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        size="sm"
        active={editor.isActive('taskList')}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
        label="Checklist"
      >
        <CheckSquare className="w-3.5 h-3.5" />
      </ToolbarBtn>

      {effectiveAllNotes && effectiveOnCreateLinkedNote && (
        <>
          <span
            className="mx-0.5 h-4 w-px shrink-0"
            style={{ backgroundColor: 'var(--border-subtle)' }}
            aria-hidden="true"
          />
          <ToolbarBtn
            size="sm"
            onClick={() => {
              const { from, to } = editor.state.selection;
              if (from >= to) return;
              const selectedText = editor.state.doc
                .textBetween(from, to, ' ')
                .trim();
              if (!selectedText) return;
              const existing = effectiveAllNotes.find(
                (n) =>
                  !n.archived &&
                  (n.title || '').trim().toLowerCase() ===
                    selectedText.toLowerCase(),
              );
              const target = existing || effectiveOnCreateLinkedNote(selectedText);
              editor
                .chain()
                .focus()
                .deleteRange({ from, to })
                .insertContent([
                  {
                    type: 'wikiLink',
                    attrs: {
                      noteId: target.id,
                      title: target.title || selectedText,
                    },
                  },
                  { type: 'text', text: ' ' },
                ])
                .run();
              setSelectionBar(null);
            }}
            label="Turn selection into [[Wiki Link]]"
          >
            <FileText className="w-3.5 h-3.5" />
          </ToolbarBtn>
        </>
      )}

      {onAnnotateSelection && (
        <>
          <span
            className="mx-0.5 h-4 w-px shrink-0"
            style={{ backgroundColor: 'var(--border-subtle)' }}
            aria-hidden="true"
          />
          <ToolbarBtn
            size="sm"
            active={editor.isActive('aiAnnotation')}
            onClick={() => {
              const { from, to } = editor.state.selection;
              if (from >= to) return;
              const quoteText = editor.state.doc.textBetween(from, to, ' ').trim();
              if (!quoteText) return;
              onAnnotateSelectionRef.current?.({
                quoteText,
                applyMark: (annotationId, color) => {
                  editor
                    .chain()
                    .focus()
                    .setTextSelection({ from, to })
                    .setMark('aiAnnotation', { annotationId, highlightColor: color })
                    .run();
                },
              });
              setSelectionBar(null);
            }}
            label="Highlight & Add Margin Note"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </ToolbarBtn>
        </>
      )}
    </div>
  ) : null;

  // ================= BORDERLESS CANVAS VARIANT =================
  if (variant === 'borderless') {
    const activeHandleTarget = blockMenuTarget?.block ?? hoveredBlock;

    const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!blockHandles || blockMenuTarget || draggingBlock || !wrapperRef.current) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (hoverRafRef.current !== null) {
        window.cancelAnimationFrame(hoverRafRef.current);
      }
      hoverRafRef.current = window.requestAnimationFrame(() => {
        hoverRafRef.current = null;
        if (!wrapperRef.current || !editor || editor.isDestroyed) return;
        const resolved = resolveHoverBlock(editor, clientX, clientY, wrapperRef.current);
        setHoveredBlock((prev) => {
          if (!resolved && !prev) return prev;
          if (
            resolved &&
            prev &&
            resolved.pos === prev.pos &&
            Math.abs(resolved.top - prev.top) < 2 &&
            Math.abs(resolved.left - prev.left) < 2
          ) {
            return prev;
          }
          return resolved;
        });
      });
    };

    return (
      <div
        ref={wrapperRef}
        className="relative"
        onMouseMove={blockHandles ? handleCanvasMouseMove : undefined}
        onMouseLeave={() => {
          if (blockHandles && !blockMenuTarget && !draggingBlock) {
            setHoveredBlock(null);
          }
        }}
        onDragOver={(e) => {
          if (!blockHandles || !draggingBlock || !wrapperRef.current) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const next = computeDropTarget(
            editor,
            e.clientX,
            e.clientY,
            draggingBlock,
            wrapperRef.current,
          );
          setDropTarget(next);
        }}
        onDrop={(e) => {
          if (!blockHandles || !draggingBlock) return;
          e.preventDefault();
          e.stopPropagation();
          if (dropTarget) {
            executeBlockDrop(editor, draggingBlock, dropTarget);
          }
          setDraggingBlock(null);
          setDropTarget(null);
        }}
      >
        {/* Subtle Desktop Editorial Toolbar for DetailSheet */}
        {!hideBorderlessToolbar && (
        <div
          role="toolbar"
          aria-label="Editor formatting"
          className="hidden lg:flex items-center gap-0.5 pb-2.5 mb-3 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <ToolbarBtn
            size="sm"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            label="Heading 2"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            label="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            label="Italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            label="Strikethrough"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
            label="Inline code"
          >
            <Code className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('link')}
            onClick={() => openLinkPopoverForEditor(editor, 'edit')}
            label="Insert or edit web link"
          >
            <Link2 className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <span
            className="mx-1 h-4 w-px"
            style={{ backgroundColor: 'var(--border-subtle)' }}
            aria-hidden="true"
          />

          <ToolbarBtn
            size="sm"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            label="Bullet list"
          >
            <List className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            label="Numbered list"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('taskList')}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            label="Checklist"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            label="Quote"
          >
            <Quote className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={isCodeBlockActive}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            label="Code block"
          >
            <Terminal className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            size="sm"
            active={isTableActive}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            label="Insert table"
          >
            <Table2 className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {isCodeBlockActive && (
            <select
              value={currentCodeLang}
              onChange={(e) =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes('codeBlock', { language: e.target.value })
                  .run()
              }
              aria-label="Code language"
              className="h-7 px-2 rounded-md border text-[11px] font-mono outline-none ml-1"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          )}

          <div className="ml-auto flex items-center gap-0.5">
            <ToolbarBtn
              size="sm"
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
              label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              size="sm"
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
              label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </ToolbarBtn>
          </div>
        </div>
        )}

        {/* Mobile Code Block language selector (when inside code block on mobile) */}
        {isCodeBlockActive && (
          <div className="lg:hidden flex items-center justify-end gap-2 mb-2">
            <span
              className="text-[11px] font-mono inline-flex items-center gap-1"
              style={{ color: 'var(--text-muted)' }}
            >
              <Terminal className="w-3 h-3" />
              <span>Code language</span>
            </span>
            <select
              value={currentCodeLang}
              onChange={(e) =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes('codeBlock', { language: e.target.value })
                  .run()
              }
              aria-label="Code language"
              className="h-7 px-2 rounded-md border text-[11px] font-mono outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        )}

        {tableControlsBar}

        {/* Floating Selection Toolbar (appears above highlighted text on desktop & touch) */}
        {floatingSelectionBar}

        {/* Desktop Hover Block Gutter (+ Insert & Drag/Action Grip) */}
        {blockHandles && editor.isEditable && activeHandleTarget && (
          <div
            className="kanso-block-gutter hidden lg:flex items-center gap-0.5 absolute z-30 select-none transition-[top,left] duration-75"
            style={{
              top: Math.max(0, activeHandleTarget.top + 2),
              left: Math.max(0, activeHandleTarget.left - 44),
            }}
            contentEditable={false}
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertBlockBelow(editor, activeHandleTarget.endPos, true);
                setBlockMenuTarget(null);
              }}
              title="Insert block below"
              aria-label="Insert block below"
              className="h-5 w-5 rounded flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-kanso-block',
                  String(activeHandleTarget.pos),
                );
                e.dataTransfer.effectAllowed = 'move';
                setDraggingBlock(activeHandleTarget);
                setBlockMenuTarget(null);
              }}
              onDragEnd={() => {
                setDraggingBlock(null);
                setDropTarget(null);
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (blockMenuTarget?.block.pos === activeHandleTarget.pos) {
                  setBlockMenuTarget(null);
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                const menuW = 216;
                const menuH = 260;
                const clampedLeft = Math.max(
                  12,
                  Math.min(window.innerWidth - menuW - 12, rect.left),
                );
                const openAbove =
                  rect.bottom + menuH > window.innerHeight - 24 && rect.top > menuH + 16;
                setBlockMenuTarget({
                  block: activeHandleTarget,
                  top: openAbove ? Math.max(12, rect.top - menuH - 6) : rect.bottom + 6,
                  left: clampedLeft,
                  showTurnInto: false,
                });
              }}
              title="Drag to move or click for block actions"
              aria-label="Block actions"
              className="h-5 w-5 rounded flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
              style={{
                backgroundColor:
                  blockMenuTarget?.block.pos === activeHandleTarget.pos
                    ? 'var(--accent-soft)'
                    : 'transparent',
                color:
                  blockMenuTarget?.block.pos === activeHandleTarget.pos
                    ? 'var(--accent)'
                    : 'var(--text-muted)',
              }}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Drag-and-drop insertion line */}
        {blockHandles && draggingBlock && dropTarget && (
          <div
            className="kanso-block-drop-line"
            style={{
              top: dropTarget.lineTop,
              left: dropTarget.lineLeft,
              width: dropTarget.lineWidth,
            }}
          />
        )}

        {/* Pure Borderless Writing Canvas */}
        <div
          className={`kanso-tiptap kanso-notion-editor cursor-text${compact ? ' kanso-tiptap-compact' : ''}${blockHandles ? ' kanso-tiptap-handles' : ''}`}
          style={compact ? undefined : { minHeight }}
          onClick={() => {
            if (!editor.isFocused) editor.commands.focus();
          }}
        >
          <EditorContent editor={editor} />
        </div>

        {/* Desktop Block Handle Action Menu */}
        {blockHandles && blockMenuTarget && (
          <div
            className="kanso-block-menu fixed z-[75] w-54 rounded-xl border p-1.5 space-y-0.5 max-h-[340px] overflow-y-auto"
            style={{
              top: blockMenuTarget.top,
              left: blockMenuTarget.left,
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-popover)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider flex items-center justify-between"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{blockMenuTarget.block.label}</span>
              {blockMenuTarget.showTurnInto && (
                <button
                  type="button"
                  onClick={() =>
                    setBlockMenuTarget((prev) =>
                      prev ? { ...prev, showTurnInto: false } : null,
                    )
                  }
                  className="text-[10px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Back
                </button>
              )}
            </div>

            {blockMenuTarget.showTurnInto ? (
              <div className="space-y-0.5">
                {BLOCK_TURN_INTO_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        turnBlockIntoType(
                          editor,
                          blockMenuTarget.block.pos,
                          opt.type,
                          markPendingToggleHeadingFocus,
                        );
                        setBlockMenuTarget(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setBlockMenuTarget((prev) =>
                      prev ? { ...prev, showTurnInto: true } : null,
                    )
                  }
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 opacity-80" />
                    <span>Turn into</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </button>
                <button
                  type="button"
                  disabled={blockMenuTarget.block.indexInParent <= 0}
                  onClick={() => {
                    moveBlockByStep(editor, blockMenuTarget.block.pos, -1);
                    setBlockMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <ArrowUp className="w-3.5 h-3.5 opacity-80" />
                  <span>Move up</span>
                </button>
                <button
                  type="button"
                  disabled={
                    blockMenuTarget.block.indexInParent >=
                    blockMenuTarget.block.childCountInParent - 1
                  }
                  onClick={() => {
                    moveBlockByStep(editor, blockMenuTarget.block.pos, 1);
                    setBlockMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <ArrowDown className="w-3.5 h-3.5 opacity-80" />
                  <span>Move down</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    duplicateBlockAt(editor, blockMenuTarget.block.pos);
                    setBlockMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Copy className="w-3.5 h-3.5 opacity-80" />
                  <span>Duplicate block</span>
                </button>
                <div
                  className="my-1 h-px"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    deleteBlockAt(editor, blockMenuTarget.block.pos);
                    setBlockMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete block</span>
                </button>
              </>
            )}
          </div>
        )}

        {slashMenu}
        {wikiMenu}
        {linkPopoverNode}
        {imageModal.open && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Embed Image"
          >
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setImageModal({ open: false, url: '', caption: '' })}
            />
            <form
              onSubmit={submitImageModal}
              className="relative z-10 w-full max-w-md rounded-2xl border p-5 space-y-4"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                boxShadow: 'var(--shadow-popover)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold">Embed Image</h3>
                <button
                  type="button"
                  onClick={() => setImageModal({ open: false, url: '', caption: '' })}
                  className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  className="block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Image URL
                </label>
                <input
                  type="text"
                  autoFocus
                  value={imageModal.url}
                  onChange={(e) =>
                    setImageModal((prev) => ({ ...prev, url: e.target.value }))
                  }
                  placeholder="https://example.com/diagram.png"
                  className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <label
                className="w-full h-9 px-3 rounded-lg border border-dashed text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Or choose local image file</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileUpload}
                  className="hidden"
                />
              </label>

              <div className="space-y-1.5">
                <label
                  className="block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Caption (optional)
                </label>
                <input
                  type="text"
                  value={imageModal.caption}
                  onChange={(e) =>
                    setImageModal((prev) => ({ ...prev, caption: e.target.value }))
                  }
                  placeholder="Diagram or visual note..."
                  className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setImageModal({ open: false, url: '', caption: '' })}
                  className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!imageModal.url.trim()}
                  className="h-9 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  Embed Image
                </button>
              </div>
            </form>
          </div>
        )}
        {bookmarkModal.open && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Insert Web Bookmark"
          >
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() =>
                setBookmarkModal({ open: false, url: '', title: '', description: '' })
              }
            />
            <form
              onSubmit={submitBookmarkModal}
              className="relative z-10 w-full max-w-md rounded-2xl border p-5 space-y-3.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                boxShadow: 'var(--shadow-popover)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold">Add Web Bookmark</h3>
                <button
                  type="button"
                  onClick={() =>
                    setBookmarkModal({ open: false, url: '', title: '', description: '' })
                  }
                  className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  className="block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  URL
                </label>
                <input
                  type="text"
                  autoFocus
                  value={bookmarkModal.url}
                  onChange={(e) =>
                    setBookmarkModal((prev) => ({ ...prev, url: e.target.value }))
                  }
                  placeholder="https://..."
                  className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  className="block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Title
                </label>
                <input
                  type="text"
                  value={bookmarkModal.title}
                  onChange={(e) =>
                    setBookmarkModal((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Article or resource title"
                  className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  className="block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Short Note (optional)
                </label>
                <input
                  type="text"
                  value={bookmarkModal.description}
                  onChange={(e) =>
                    setBookmarkModal((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Why this link matters..."
                  className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setBookmarkModal({ open: false, url: '', title: '', description: '' })
                  }
                  className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!normalizeSafeUrl(bookmarkModal.url)}
                  className="h-9 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  Insert Bookmark
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ================= DEFAULT BOXED VARIANT =================
  return (
    <div
      ref={wrapperRef}
      className="relative rounded-xl border overflow-visible transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b rounded-t-xl"
        style={{
          backgroundColor: 'var(--bg-surface-subtle)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <ToolbarBtn
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          label="Heading 2"
        >
          <Heading2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
          label="Bold"
        >
          <Bold className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          label="Italic"
        >
          <Italic className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          label="Strikethrough"
        >
          <Strikethrough className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('code')}
          onClick={() => editor.chain().focus().toggleCode().run()}
          label="Inline code"
        >
          <Code className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('link')}
          onClick={() => openLinkPopoverForEditor(editor, 'edit')}
          label="Insert or edit web link"
        >
          <Link2 className="w-4 h-4" />
        </ToolbarBtn>

        <span
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: 'var(--border-strong)' }}
          aria-hidden="true"
        />

        <ToolbarBtn
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          label="Bullet list"
        >
          <List className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          label="Numbered list"
        >
          <ListOrdered className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('taskList')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          label="Task list"
        >
          <CheckSquare className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          label="Quote"
        >
          <Quote className="w-4 h-4" />
        </ToolbarBtn>

        <span
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: 'var(--border-strong)' }}
          aria-hidden="true"
        />

        <ToolbarBtn
          active={isCodeBlockActive}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          label="Code block"
        >
          <Terminal className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={isTableActive}
          onClick={() =>
            editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
          label="Insert table"
        >
          <Table2 className="w-4 h-4" />
        </ToolbarBtn>

        {isCodeBlockActive && (
          <select
            value={currentCodeLang}
            onChange={(e) =>
              editor
                .chain()
                .focus()
                .updateAttributes('codeBlock', { language: e.target.value })
                .run()
            }
            aria-label="Code language"
            className="h-7 px-2 rounded-md border text-[11px] font-mono outline-none ml-0.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {CODE_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        )}

        <div className="ml-auto flex items-center gap-0.5">
          <ToolbarBtn
            disabled={!editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
            label="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            disabled={!editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
            label="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
        </div>
      </div>

      {isTableActive && (
        <div
          className="px-2 pt-2"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          {tableControlsBar}
        </div>
      )}

      <div
        className={`kanso-tiptap cursor-text ${compact ? 'px-3 py-2.5' : 'px-4 py-3'}`}
        style={{
          minHeight,
          ['--kanso-tiptap-min-h' as string]: `${minHeight}px`,
        } as React.CSSProperties}
        onClick={() => {
          if (!editor.isFocused) editor.commands.focus();
        }}
      >
        <EditorContent editor={editor} />
      </div>

      {floatingSelectionBar}
      {slashMenu}
      {wikiMenu}
      {linkPopoverNode}
    </div>
  );
};

/* ============================================================================
   Mobile Thumb-Zone Formatting & Active-Block Toolbar (Pinned at bottom)
   ============================================================================ */

interface TiptapThumbToolbarProps {
  editor: Editor | null;
  onDone: () => void;
  dismissMode?: 'done' | 'keyboard';
  showBlockActions?: boolean;
}

export const TiptapThumbToolbar: React.FC<TiptapThumbToolbarProps> = ({
  editor,
  onDone,
  dismissMode = 'done',
  showBlockActions = true,
}) => {
  const [, bump] = useState(0);
  const [turnMenuOpen, setTurnMenuOpen] = useState(false);

  useEffect(() => {
    if (!editor) return;
    const sync = () => bump((n) => (n + 1) % 10000);
    editor.on('selectionUpdate', sync);
    editor.on('transaction', sync);
    return () => {
      editor.off('selectionUpdate', sync);
      editor.off('transaction', sync);
    };
  }, [editor]);

  const activeBlock =
    showBlockActions && editor && !editor.isDestroyed
      ? resolveActiveBlock(editor)
      : null;

  const ThumbBtn: React.FC<{
    active?: boolean;
    disabled?: boolean;
    danger?: boolean;
    onAction: () => void;
    label: string;
    children: React.ReactNode;
  }> = ({ active, disabled, danger, onAction, label, children }) => (
    <button
      type="button"
      disabled={disabled || !editor}
      onMouseDown={(e) => {
        e.preventDefault();
        onAction();
      }}
      title={label}
      aria-label={label}
      className="h-11 min-w-[44px] px-1.5 shrink-0 flex items-center justify-center rounded-lg transition-colors disabled:opacity-35"
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        color: danger
          ? 'var(--danger)'
          : active
            ? 'var(--accent)'
            : 'var(--text-secondary)',
      }}
    >
      {children}
    </button>
  );

  return (
    <div
      className="lg:hidden relative shrink-0 border-t pb-safe"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {showBlockActions && editor && turnMenuOpen && activeBlock && (
        <div
          className="absolute bottom-full left-2 right-2 mb-1.5 z-[75] rounded-xl border p-1.5 max-h-[220px] overflow-y-auto grid grid-cols-2 gap-1"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          {BLOCK_TURN_INTO_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.type}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  turnBlockIntoType(
                    editor,
                    activeBlock.pos,
                    opt.type,
                    markPendingToggleHeadingFocus,
                  );
                  setTurnMenuOpen(false);
                }}
                className="min-h-[44px] flex items-center gap-2 px-2.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--text-primary)' }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {showBlockActions && editor && (
        <div
          className="flex items-center gap-0.5 px-1.5 py-0.5 border-b overflow-x-auto no-scrollbar"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span
            className="px-2 text-[11px] font-semibold uppercase tracking-wider shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {activeBlock?.label || 'Block'}
          </span>
          <ThumbBtn
            disabled={!activeBlock || activeBlock.indexInParent <= 0}
            onAction={() => {
              if (activeBlock) moveBlockByStep(editor, activeBlock.pos, -1);
            }}
            label="Move block up"
          >
            <ArrowUp className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={
              !activeBlock ||
              activeBlock.indexInParent >= activeBlock.childCountInParent - 1
            }
            onAction={() => {
              if (activeBlock) moveBlockByStep(editor, activeBlock.pos, 1);
            }}
            label="Move block down"
          >
            <ArrowDown className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={!editor || editor.isActive('table')}
            onAction={() => {
              outdentBlock(editor);
            }}
            label="Outdent block"
          >
            <Outdent className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={!editor || editor.isActive('table')}
            onAction={() => {
              indentBlock(editor);
            }}
            label="Indent / nest block"
          >
            <Indent className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={turnMenuOpen}
            disabled={!activeBlock}
            onAction={() => setTurnMenuOpen((v) => !v)}
            label="Turn block into"
          >
            <RefreshCw className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={!activeBlock}
            onAction={() => {
              if (activeBlock) duplicateBlockAt(editor, activeBlock.pos);
            }}
            label="Duplicate block"
          >
            <Copy className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            danger
            disabled={!activeBlock}
            onAction={() => {
              if (activeBlock) deleteBlockAt(editor, activeBlock.pos);
              setTurnMenuOpen(false);
            }}
            label="Delete block"
          >
            <Trash2 className="w-4 h-4" />
          </ThumbBtn>
        </div>
      )}

      <div className="flex items-center gap-1 px-1.5 py-0.5">
        <div className="flex-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          <ThumbBtn
            onAction={() => {
              if (!editor) return;
              editor.chain().focus().insertContent('/').run();
            }}
            label="Insert block (/)"
          >
            <Slash className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('heading', { level: 2 })}
            onAction={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            label="Heading 2"
          >
            <Heading2 className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('bold')}
            onAction={() => editor?.chain().focus().toggleBold().run()}
            label="Bold"
          >
            <Bold className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('italic')}
            onAction={() => editor?.chain().focus().toggleItalic().run()}
            label="Italic"
          >
            <Italic className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('strike')}
            onAction={() => editor?.chain().focus().toggleStrike().run()}
            label="Strikethrough"
          >
            <Strikethrough className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('code')}
            onAction={() => editor?.chain().focus().toggleCode().run()}
            label="Inline code"
          >
            <Code className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('link')}
            onAction={() => {
              getMountedEditorDom(editor)?.dispatchEvent(new CustomEvent(OPEN_LINK_POPOVER_EVENT));
            }}
            label="Insert or edit web link"
          >
            <Link2 className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('bulletList')}
            onAction={() => editor?.chain().focus().toggleBulletList().run()}
            label="Bullet list"
          >
            <List className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('orderedList')}
            onAction={() => editor?.chain().focus().toggleOrderedList().run()}
            label="Numbered list"
          >
            <ListOrdered className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('taskList')}
            onAction={() => editor?.chain().focus().toggleTaskList().run()}
            label="Checklist"
          >
            <CheckSquare className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('blockquote')}
            onAction={() => editor?.chain().focus().toggleBlockquote().run()}
            label="Quote"
          >
            <Quote className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('callout')}
            onAction={() =>
              editor
                ?.chain()
                .focus()
                .insertContent({
                  type: 'callout',
                  attrs: { tone: 'note', icon: '💡' },
                  content: [{ type: 'paragraph' }],
                })
                .run()
            }
            label="Callout"
          >
            <Lightbulb className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('toggleBlock')}
            onAction={() => {
              markPendingToggleHeadingFocus();
              editor
                ?.chain()
                .focus()
                .insertContent({
                  type: 'toggleBlock',
                  attrs: { summary: '', open: true },
                  content: [{ type: 'paragraph' }],
                })
                .run();
            }}
            label="Toggle list (> + Space)"
          >
            <ChevronRight className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('codeBlock')}
            onAction={() => editor?.chain().focus().toggleCodeBlock().run()}
            label="Code block"
          >
            <Terminal className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            active={editor?.isActive('table')}
            onAction={() =>
              editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            label="Insert table"
          >
            <Table2 className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            onAction={() => {
              getMountedEditorDom(editor)?.dispatchEvent(new CustomEvent(OPEN_IMAGE_MODAL_EVENT));
            }}
            label="Embed image"
          >
            <ImageIcon className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            onAction={() => {
              getMountedEditorDom(editor)?.dispatchEvent(new CustomEvent(OPEN_BOOKMARK_MODAL_EVENT));
            }}
            label="Web bookmark"
          >
            <Bookmark className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={!editor?.can().undo()}
            onAction={() => editor?.chain().focus().undo().run()}
            label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </ThumbBtn>
          <ThumbBtn
            disabled={!editor?.can().redo()}
            onAction={() => editor?.chain().focus().redo().run()}
            label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </ThumbBtn>
        </div>

        <span
          className="h-5 w-px shrink-0 mx-0.5"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        {dismissMode === 'keyboard' ? (
          <button
            type="button"
            onClick={() => {
              editor?.commands.blur();
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              onDone();
            }}
            title="Hide keyboard"
            aria-label="Hide keyboard"
            className="h-11 w-11 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              color: 'var(--text-secondary)',
            }}
          >
            <KeyboardOff className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onDone}
            className="h-11 px-3.5 rounded-lg text-xs font-semibold shrink-0 transition-colors"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
};
