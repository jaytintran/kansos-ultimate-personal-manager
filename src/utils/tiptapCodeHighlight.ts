import { common, createLowlight } from 'lowlight';
import type { Node as PMNode } from '@tiptap/pm/model';
import {
  AllSelection,
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const lowlight = createLowlight(common);

export interface CodeLanguageOption {
  id: string;
  label: string;
  aliases?: string[];
  badge?: string;
}

export const CODE_LANGUAGE_OPTIONS: CodeLanguageOption[] = [
  { id: 'auto', label: 'Auto-detect', aliases: ['plaintext', 'detect'] },
  { id: 'text', label: 'Plain text', aliases: ['txt', 'plain', 'raw', 'none'] },
  { id: 'markdown', label: 'Markdown', aliases: ['md', 'mdx'] },
  { id: 'typescript', label: 'TypeScript', aliases: ['ts', 'tsx'] },
  { id: 'javascript', label: 'JavaScript', aliases: ['js', 'jsx', 'mjs', 'cjs'] },
  { id: 'json', label: 'JSON', aliases: ['jsonc'] },
  { id: 'html', label: 'HTML', aliases: ['xml', 'htm', 'svg'] },
  { id: 'css', label: 'CSS', aliases: ['styles'] },
  { id: 'scss', label: 'SCSS', aliases: ['sass'] },
  { id: 'python', label: 'Python', aliases: ['py', 'py3'] },
  { id: 'bash', label: 'Bash / Shell', aliases: ['sh', 'shell', 'zsh', 'terminal', 'console'] },
  { id: 'sql', label: 'SQL', aliases: ['postgres', 'postgresql', 'mysql', 'sqlite'] },
  { id: 'yaml', label: 'YAML', aliases: ['yml'] },
  { id: 'go', label: 'Go', aliases: ['golang'] },
  { id: 'rust', label: 'Rust', aliases: ['rs'] },
  { id: 'java', label: 'Java' },
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++', aliases: ['cc', 'cxx', 'hpp', 'h'] },
  { id: 'csharp', label: 'C#', aliases: ['cs', 'dotnet'] },
  { id: 'php', label: 'PHP' },
  { id: 'ruby', label: 'Ruby', aliases: ['rb'] },
  { id: 'swift', label: 'Swift' },
  { id: 'kotlin', label: 'Kotlin', aliases: ['kt'] },
  { id: 'diff', label: 'Diff / Patch', aliases: ['patch'] },
  { id: 'graphql', label: 'GraphQL', aliases: ['gql'] },
  { id: 'ini', label: 'INI / TOML', aliases: ['toml', 'conf', 'cfg', 'env'] },
  { id: 'lua', label: 'Lua' },
  { id: 'makefile', label: 'Makefile', aliases: ['make'] },
  { id: 'r', label: 'R' },
  { id: 'perl', label: 'Perl', aliases: ['pl'] },
];

const LANGUAGE_ALIAS_MAP = new Map<string, string>([
  ['js', 'javascript'],
  ['jsx', 'javascript'],
  ['mjs', 'javascript'],
  ['cjs', 'javascript'],
  ['ts', 'typescript'],
  ['tsx', 'typescript'],
  ['py', 'python'],
  ['py3', 'python'],
  ['sh', 'bash'],
  ['shell', 'bash'],
  ['zsh', 'bash'],
  ['terminal', 'bash'],
  ['console', 'bash'],
  ['md', 'markdown'],
  ['mdx', 'markdown'],
  ['yml', 'yaml'],
  ['htm', 'html'],
  ['svg', 'xml'],
  ['rs', 'rust'],
  ['golang', 'go'],
  ['cs', 'csharp'],
  ['rb', 'ruby'],
  ['kt', 'kotlin'],
  ['gql', 'graphql'],
  ['patch', 'diff'],
  ['toml', 'ini'],
  ['conf', 'ini'],
  ['cfg', 'ini'],
  ['env', 'ini'],
  ['postgres', 'sql'],
  ['postgresql', 'sql'],
  ['mysql', 'sql'],
  ['sqlite', 'sql'],
  ['txt', 'text'],
  ['plain', 'text'],
  ['raw', 'text'],
  ['none', 'text'],
]);

const LABEL_BY_ID = new Map<string, string>(
  CODE_LANGUAGE_OPTIONS.map((opt) => [opt.id, opt.label]),
);

const LOWLIGHT_LANG_MAP = new Map<string, string>([
  ['html', 'xml'],
  ['jsonc', 'json'],
]);

export function normalizeCodeLanguage(raw?: string | null): string {
  const cleaned = (raw || '').trim().toLowerCase();
  if (!cleaned || cleaned === 'plaintext' || cleaned === 'auto') return 'auto';
  return LANGUAGE_ALIAS_MAP.get(cleaned) ?? cleaned;
}

export function isExplicitPlainText(raw?: string | null): boolean {
  const cleaned = (raw || '').trim().toLowerCase();
  return cleaned === 'text' || cleaned === 'txt' || cleaned === 'plain' || cleaned === 'raw' || cleaned === 'none';
}

export function getCodeLanguageLabel(raw?: string | null): string {
  const normalized = normalizeCodeLanguage(raw);
  if (normalized === 'auto') return 'Auto';
  return LABEL_BY_ID.get(normalized) ?? normalized;
}

/**
 * Lightweight heuristics to improve auto-detection on short Markdown, JSON,
 * SQL, Bash, and TS/JS snippets where highlightAuto alone can be noisy.
 */
function heuristicDetectLanguage(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return null;

  // JSON object / array
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Not strict JSON — keep checking
    }
  }

  // Markdown signals: headings, bold/italic, links, task lists, blockquotes, tables, fenced blocks
  const lines = trimmed.split('\n');
  let mdScore = 0;
  let hasFrontmatter = lines[0]?.trim() === '---' && lines.slice(1).some((l) => l.trim() === '---');
  if (hasFrontmatter) mdScore += 2;
  for (const line of lines.slice(0, 40)) {
    if (/^#{1,6}\s+\S/.test(line)) mdScore += 2;
    else if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) mdScore += 2;
    else if (/^\s*[-*+]\s+\S/.test(line) && !/[;{}]$/.test(line)) mdScore += 1;
    else if (/^\s*>\s+\S/.test(line)) mdScore += 1;
    else if (/^\|.+\|\s*$/.test(line.trim())) mdScore += 2;
    else if (/^```/.test(line.trim())) mdScore += 2;
  }
  if (/\[[^\]]+\]\([^)]+\)/.test(trimmed)) mdScore += 2;
  if (/\*\*[^*\n]+\*\*/.test(trimmed)) mdScore += 1;
  // Don't misclassify shell scripts with `# comment` or C/Python code as Markdown
  const looksLikeCode =
    /^\s*(import |export |const |let |var |function |def |class |SELECT |INSERT |UPDATE |DELETE |CREATE |FROM |WHERE )/m.test(
      trimmed,
    ) ||
    trimmed.startsWith('#!/') ||
    /[;{}]\s*$/m.test(trimmed);
  if (mdScore >= 2 && !looksLikeCode) return 'markdown';

  // Shell / CLI snippet
  if (trimmed.startsWith('#!/')) return 'bash';
  if (/^\s*(\$\s+)?(npm|pnpm|yarn|npx|git|cd|ls|mkdir|rm|cp|mv|curl|docker|kubectl|ssh|python3?|node)\s+/m.test(trimmed)) {
    return 'bash';
  }

  // SQL
  if (
    /\b(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(trimmed) &&
    /\b(FROM|WHERE|VALUES|TABLE|JOIN|GROUP\s+BY|ORDER\s+BY)\b/i.test(trimmed)
  ) {
    return 'sql';
  }

  // YAML (key: value lines without braces/semicolons)
  if (!trimmed.includes('{') && !trimmed.includes(';')) {
    const yamlMatches = lines.filter((l) => /^\s*[a-zA-Z0-9_.-]+\s*:\s*\S/.test(l)).length;
    if (yamlMatches >= 2 && yamlMatches >= Math.min(3, Math.ceil(lines.filter((l) => l.trim()).length * 0.6))) {
      return 'yaml';
    }
  }

  // TypeScript vs JavaScript hints
  if (/\b(interface|type\s+\w+\s*=|:\s*(string|number|boolean|unknown|any|void|React\.FC))\b/.test(trimmed)) {
    return 'typescript';
  }

  // HTML / XML
  if (/^\s*<(!DOCTYPE|html|div|section|main|header|footer|button|svg|template|script|style)\b/i.test(trimmed)) {
    return 'html';
  }

  // CSS
  if (/[.#]?[a-zA-Z0-9_-]+\s*\{\s*[a-z-]+\s*:/m.test(trimmed)) {
    return 'css';
  }

  return null;
}

export interface DetectedLanguageResult {
  id: string;
  label: string;
  isAuto: boolean;
}

const detectCache = new Map<string, DetectedLanguageResult>();

function makeCacheKey(rawLang: string | null | undefined, code: string): string {
  const snippet = code.length > 1500 ? `${code.slice(0, 1000)}|${code.length}|${code.slice(-400)}` : code;
  return `${rawLang ?? 'auto'}::${snippet}`;
}

export function resolveCodeLanguage(
  rawLang: string | null | undefined,
  code: string,
): DetectedLanguageResult {
  if (isExplicitPlainText(rawLang)) {
    return { id: 'text', label: 'Plain text', isAuto: false };
  }
  const normalized = normalizeCodeLanguage(rawLang);
  if (normalized !== 'auto') {
    return { id: normalized, label: getCodeLanguageLabel(normalized), isAuto: false };
  }

  const trimmed = code.trim();
  if (!trimmed || trimmed.length < 4) {
    return { id: 'text', label: 'Plain text', isAuto: true };
  }

  const key = makeCacheKey(rawLang, code);
  const cached = detectCache.get(key);
  if (cached) return cached;

  let detectedId = heuristicDetectLanguage(code);
  if (!detectedId) {
    try {
      const sample = code.length > 8000 ? code.slice(0, 8000) : code;
      const auto = lowlight.highlightAuto(sample) as {
        data?: { language?: string; relevance?: number };
      };
      const lang = auto.data?.language;
      const rel = auto.data?.relevance ?? 0;
      // Avoid noisy low-confidence random colors on plain English notes
      if (lang && rel >= 5) {
        detectedId = normalizeCodeLanguage(lang);
      } else {
        detectedId = 'text';
      }
    } catch {
      detectedId = 'text';
    }
  }

  const result: DetectedLanguageResult = {
    id: detectedId,
    label: detectedId === 'text' ? 'Plain text' : getCodeLanguageLabel(detectedId),
    isAuto: true,
  };
  if (detectCache.size > 160) detectCache.clear();
  detectCache.set(key, result);
  return result;
}

interface HastNode {
  type: string;
  value?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function collectDecorationsFromHast(
  nodes: HastNode[],
  basePos: number,
  classes: string[],
  out: Decoration[],
): number {
  let cursor = basePos;
  for (const node of nodes) {
    if (node.type === 'text' && typeof node.value === 'string') {
      const len = node.value.length;
      if (len > 0 && classes.length > 0) {
        out.push(
          Decoration.inline(cursor, cursor + len, {
            class: classes.join(' '),
          }),
        );
      }
      cursor += len;
    } else if (node.type === 'element' && Array.isArray(node.children)) {
      const ownClasses = Array.isArray(node.properties?.className)
        ? node.properties!.className
        : [];
      const nextClasses = ownClasses.length > 0 ? [...classes, ...ownClasses] : classes;
      cursor = collectDecorationsFromHast(node.children, cursor, nextClasses, out);
    }
  }
  return cursor;
}

function buildCodeDecorations(doc: PMNode, nodeNames: Set<string>): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!nodeNames.has(node.type.name)) return true;
    const text = node.textContent || '';
    if (!text || text.length > 40_000) return false;

    const rawLang = (node.attrs?.language as string | undefined) || 'auto';
    if (isExplicitPlainText(rawLang)) return false;

    const resolved = resolveCodeLanguage(rawLang, text);
    if (resolved.id === 'text') return false;

    const lowlightLang = LOWLIGHT_LANG_MAP.get(resolved.id) ?? resolved.id;
    let tree: HastNode | null = null;
    try {
      if (lowlight.registered(lowlightLang)) {
        tree = lowlight.highlight(lowlightLang, text) as unknown as HastNode;
      } else if (lowlight.registered(resolved.id)) {
        tree = lowlight.highlight(resolved.id, text) as unknown as HastNode;
      }
    } catch {
      tree = null;
    }

    if (tree && Array.isArray(tree.children)) {
      collectDecorationsFromHast(tree.children, pos + 1, [], decorations);
    }
    return false;
  });

  return DecorationSet.create(doc, decorations);
}

const highlightPluginKey = new PluginKey<DecorationSet>('kansoCodeHighlight');

/**
 * Cursor-safe ProseMirror decoration plugin that syntax-highlights all TipTap
 * code blocks in real time using lowlight (with smart auto-detection + Markdown support).
 */
export function createCodeHighlightPlugin(nodeName = 'codeBlock'): Plugin<DecorationSet> {
  const nodeNames = new Set([nodeName]);
  return new Plugin<DecorationSet>({
    key: highlightPluginKey,
    state: {
      init: (_, state) => buildCodeDecorations(state.doc, nodeNames),
      apply: (tr, oldSet) => {
        if (!tr.docChanged) return oldSet;
        return buildCodeDecorations(tr.doc, nodeNames);
      },
    },
    props: {
      decorations(state) {
        return highlightPluginKey.getState(state);
      },
    },
  });
}

function findContainingCodeBlockRange(
  state: EditorState,
  nodeName: string,
): { start: number; end: number } | null {
  const { $from, $to } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === nodeName) {
      const start = $from.start(d);
      const end = $from.end(d);
      if ($to.pos >= start && $to.pos <= end) {
        return { start, end };
      }
      return null;
    }
  }
  return null;
}

const selectAllPluginKey = new PluginKey('kansoCodeBlockSelectAll');

/**
 * Scopes Ctrl+A / Cmd+A and native mobile/context-menu "Select All" to only
 * the content of the active code block instead of selecting the entire note.
 */
export function createCodeBlockSelectAllPlugin(nodeName = 'codeBlock'): Plugin {
  return new Plugin({
    key: selectAllPluginKey,
    props: {
      handleKeyDown(view, event) {
        const isModA =
          (event.metaKey || event.ctrlKey) &&
          !event.altKey &&
          !event.shiftKey &&
          event.key.toLowerCase() === 'a';
        if (!isModA) return false;

        const block = findContainingCodeBlockRange(view.state, nodeName);
        if (!block) return false;

        event.preventDefault();
        event.stopPropagation();
        const { selection } = view.state;
        if (selection.from === block.start && selection.to === block.end) {
          return true;
        }
        view.dispatch(
          view.state.tr
            .setMeta(selectAllPluginKey, true)
            .setSelection(TextSelection.create(view.state.doc, block.start, block.end))
            .scrollIntoView(),
        );
        return true;
      },
    },
    appendTransaction(transactions, oldState, newState) {
      if (transactions.some((tr) => tr.docChanged || tr.getMeta(selectAllPluginKey))) {
        return null;
      }
      if (newState.selection.eq(oldState.selection)) return null;

      const prevBlock = findContainingCodeBlockRange(oldState, nodeName);
      if (!prevBlock) return null;

      const docEnd = newState.doc.content.size;
      const firstPos = TextSelection.atStart(newState.doc).from;
      const lastPos = TextSelection.atEnd(newState.doc).to;
      const isAllSelected =
        newState.selection instanceof AllSelection ||
        (newState.selection.from <= firstPos &&
          newState.selection.to >= lastPos &&
          (newState.selection.from < prevBlock.start ||
            newState.selection.to > prevBlock.end));

      if (!isAllSelected) return null;

      const clampedStart = Math.min(prevBlock.start, docEnd);
      const clampedEnd = Math.min(prevBlock.end, docEnd);
      return newState.tr
        .setMeta(selectAllPluginKey, true)
        .setSelection(TextSelection.create(newState.doc, clampedStart, clampedEnd));
    },
  });
}
