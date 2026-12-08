import { Extension, type Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface NoteSearchHighlightRequest {
  noteId: string;
  query: string;
  targetMatchIndex: number;
  targetSnippetText?: string;
  targetSnippetOrdinal?: number;
  nonce: number;
}

interface SearchHighlightPluginState {
  decorations: DecorationSet;
  onClear?: () => void;
}

export const SEARCH_HIGHLIGHT_PLUGIN_KEY = new PluginKey<SearchHighlightPluginState>(
  'kansoSearchHighlight',
);

interface DocSearchMatch {
  from: number;
  to: number;
  blockText: string;
}

function normalizeSearchText(input: string): string {
  return input.replace(/\s+/g, ' ').trim().toLowerCase();
}

function findDocSearchMatches(doc: PMNode, rawQuery: string): DocSearchMatch[] {
  const query = normalizeSearchText(rawQuery);
  if (!query) return [];

  const matches: DocSearchMatch[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;

    const chars: string[] = [];
    const posMap: Array<{ from: number; to: number }> = [];

    const pushChar = (ch: string, from: number, to: number) => {
      if (/\s/.test(ch)) {
        if (chars.length === 0) return;
        if (chars[chars.length - 1] === ' ') {
          posMap[posMap.length - 1].to = Math.max(posMap[posMap.length - 1].to, to);
          return;
        }
        chars.push(' ');
        posMap.push({ from, to });
        return;
      }
      chars.push(ch.toLowerCase());
      posMap.push({ from, to });
    };

    node.descendants((child, childOffset) => {
      const absStart = pos + 1 + childOffset;
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) {
          pushChar(child.text[i], absStart + i, absStart + i + 1);
        }
        return false;
      }
      if (child.type.name === 'hardBreak') {
        pushChar(' ', absStart, absStart + child.nodeSize);
        return false;
      }
      if (child.type.name === 'wikiLink') {
        const label = String(child.attrs?.title || '');
        for (let i = 0; i < label.length; i++) {
          pushChar(label[i], absStart, absStart + child.nodeSize);
        }
        return false;
      }
      return true;
    });

    while (chars.length > 0 && chars[chars.length - 1] === ' ') {
      chars.pop();
      posMap.pop();
    }

    if (chars.length === 0) return false;
    const blockText = chars.join('');

    let cursor = 0;
    while (cursor <= blockText.length - query.length) {
      const idx = blockText.indexOf(query, cursor);
      if (idx === -1) break;
      const startMap = posMap[idx];
      const endMap = posMap[idx + query.length - 1];
      if (startMap && endMap && startMap.from < endMap.to) {
        matches.push({
          from: startMap.from,
          to: endMap.to,
          blockText,
        });
      }
      cursor = idx + Math.max(1, query.length);
    }

    return false;
  });

  return matches;
}

function resolveTargetMatchIndex(
  matches: DocSearchMatch[],
  req: NoteSearchHighlightRequest,
): number {
  if (matches.length <= 1) return 0;

  const targetSnippet = req.targetSnippetText
    ? normalizeSearchText(req.targetSnippetText)
    : '';
  if (targetSnippet) {
    const desiredOrdinal = Math.max(0, req.targetSnippetOrdinal ?? 0);
    let currentBlockText: string | null = null;
    let exactMatchOrdinal = -1;
    let containsMatchOrdinal = -1;
    let exactTargetIdx = -1;
    let containsTargetIdx = -1;

    for (let i = 0; i < matches.length; i++) {
      const blockText = matches[i].blockText;
      if (blockText !== currentBlockText) {
        currentBlockText = blockText;
        if (blockText === targetSnippet) {
          exactMatchOrdinal += 1;
          if (exactMatchOrdinal === desiredOrdinal && exactTargetIdx === -1) {
            exactTargetIdx = i;
          }
        } else if (
          blockText.includes(targetSnippet) ||
          targetSnippet.includes(blockText)
        ) {
          containsMatchOrdinal += 1;
          if (containsMatchOrdinal === desiredOrdinal && containsTargetIdx === -1) {
            containsTargetIdx = i;
          }
        }
      }
    }

    if (exactTargetIdx !== -1) return exactTargetIdx;
    if (containsTargetIdx !== -1) return containsTargetIdx;
  }

  return Math.max(0, Math.min(matches.length - 1, req.targetMatchIndex));
}

export function clearEditorSearchHighlight(editor: Editor | null | undefined): void {
  if (!editor || editor.isDestroyed) return;
  const pluginState = SEARCH_HIGHLIGHT_PLUGIN_KEY.getState(editor.state);
  if (!pluginState || pluginState.decorations === DecorationSet.empty) return;
  const tr = editor.state.tr.setMeta(SEARCH_HIGHLIGHT_PLUGIN_KEY, {
    type: 'clear',
  });
  editor.view.dispatch(tr);
}

export function applyEditorSearchHighlight(
  editor: Editor | null | undefined,
  req: NoteSearchHighlightRequest,
  onClear?: () => void,
): boolean {
  if (!editor || editor.isDestroyed) return false;

  const initialMatches = findDocSearchMatches(editor.state.doc, req.query);
  if (initialMatches.length === 0) {
    clearEditorSearchHighlight(editor);
    return false;
  }

  const initialTargetIdx = resolveTargetMatchIndex(initialMatches, req);
  const initialTarget = initialMatches[initialTargetIdx];

  // Ensure any collapsed toggle ancestor wrapping the target match is expanded
  if (initialTarget) {
    const $pos = editor.state.doc.resolve(initialTarget.from);
    const togglePositions: number[] = [];
    for (let d = $pos.depth; d > 0; d--) {
      const ancestor = $pos.node(d);
      if (
        ancestor.type.name === 'toggle' &&
        (ancestor.attrs.open === false || ancestor.attrs.open === 'false')
      ) {
        togglePositions.push($pos.before(d));
      }
    }
    if (togglePositions.length > 0) {
      const expandTr = editor.state.tr;
      for (const togglePos of togglePositions) {
        const node = expandTr.doc.nodeAt(togglePos);
        if (node) {
          expandTr.setNodeMarkup(togglePos, undefined, {
            ...node.attrs,
            open: true,
          });
        }
      }
      expandTr.setMeta('addToHistory', false);
      editor.view.dispatch(expandTr);
    }
  }

  const matches = findDocSearchMatches(editor.state.doc, req.query);
  if (matches.length === 0) {
    clearEditorSearchHighlight(editor);
    return false;
  }

  const targetIdx = resolveTargetMatchIndex(matches, req);
  const decorations = DecorationSet.create(
    editor.state.doc,
    matches.map((m, idx) =>
      Decoration.inline(m.from, m.to, {
        class:
          idx === targetIdx
            ? 'kanso-search-hit kanso-search-hit-target'
            : 'kanso-search-hit',
        'data-search-hit': 'true',
      }),
    ),
  );

  const tr = editor.state.tr.setMeta(SEARCH_HIGHLIGHT_PLUGIN_KEY, {
    type: 'set',
    decorations,
    onClear,
  });
  editor.view.dispatch(tr);

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      const targetEl = editor.view.dom.querySelector<HTMLElement>(
        '.kanso-search-hit-target',
      );
      if (targetEl) {
        targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      const fallbackMatch = matches[targetIdx];
      if (!fallbackMatch) return;
      try {
        const domAt = editor.view.domAtPos(fallbackMatch.from);
        const el =
          domAt.node instanceof HTMLElement
            ? domAt.node
            : domAt.node.parentElement;
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {
        // Ignore if DOM isn't ready
      }
    });
  });

  return true;
}

export const SearchHighlightExtension = Extension.create({
  name: 'kansoSearchHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchHighlightPluginState>({
        key: SEARCH_HIGHLIGHT_PLUGIN_KEY,
        state: {
          init: () => ({ decorations: DecorationSet.empty, onClear: undefined }),
          apply: (tr, value) => {
            const meta = tr.getMeta(SEARCH_HIGHLIGHT_PLUGIN_KEY) as
              | { type: 'clear' }
              | {
                  type: 'set';
                  decorations: DecorationSet;
                  onClear?: () => void;
                }
              | undefined;
            if (meta?.type === 'clear') {
              return { decorations: DecorationSet.empty, onClear: undefined };
            }
            if (meta?.type === 'set') {
              return { decorations: meta.decorations, onClear: meta.onClear };
            }
            if (tr.docChanged && value.decorations !== DecorationSet.empty) {
              return {
                ...value,
                decorations: value.decorations.map(tr.mapping, tr.doc),
              };
            }
            return value;
          },
        },
        props: {
          decorations(state) {
            return (
              SEARCH_HIGHLIGHT_PLUGIN_KEY.getState(state)?.decorations ??
              DecorationSet.empty
            );
          },
          handleDOMEvents: {
            click(view, event) {
              const pluginState = SEARCH_HIGHLIGHT_PLUGIN_KEY.getState(
                view.state,
              );
              if (
                !pluginState ||
                pluginState.decorations === DecorationSet.empty
              ) {
                return false;
              }
              const targetEl =
                event.target instanceof HTMLElement ? event.target : null;
              if (!targetEl?.closest('.kanso-search-hit')) {
                return false;
              }
              const onClear = pluginState.onClear;
              view.dispatch(
                view.state.tr.setMeta(SEARCH_HIGHLIGHT_PLUGIN_KEY, {
                  type: 'clear',
                }),
              );
              onClear?.();
              return false;
            },
          },
        },
      }),
    ];
  },
});
