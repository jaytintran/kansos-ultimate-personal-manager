import { TextSelection, type EditorState } from "@tiptap/pm/state";
import type { Node as PmNode, ResolvedPos } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";

const CONTAINER_TYPE_NAMES = new Set([
  "doc",
  "toggleBlock",
  "callout",
  "column",
]);

export interface BlockTargetInfo {
  pos: number;
  endPos: number;
  parentPos: number;
  parentType: string;
  indexInParent: number;
  childCountInParent: number;
  depth: number;
  node: PmNode;
  typeName: string;
  label: string;
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface DropTargetSpec {
  insertPos: number;
  parentType: string;
  lineTop: number;
  lineLeft: number;
  lineWidth: number;
}

export type BlockTurnIntoType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "codeBlock"
  | "callout"
  | "toggleBlock"
  | "col2"
  | "col3";

export function describeBlockType(node: PmNode): string {
  switch (node.type.name) {
    case "heading": {
      const level = Number(node.attrs.level || 1);
      return `Heading ${level}`;
    }
    case "bulletList":
      return "Bullet List";
    case "orderedList":
      return "Numbered List";
    case "taskList":
      return "Checklist";
    case "blockquote":
      return "Quote";
    case "codeBlock":
      return "Code Block";
    case "callout":
      return "Callout";
    case "toggleBlock":
      return "Toggle";
    case "columns":
      return `${Number(node.attrs.cols || 2)} Columns`;
    case "table":
      return "Table";
    case "horizontalRule":
      return "Divider";
    case "imageEmbed":
      return "Image";
    case "bookmarkCard":
      return "Bookmark";
    default:
      return "Text";
  }
}

function measureBlockDom(
  view: EditorView,
  pos: number,
  wrapperRect: DOMRect,
): { top: number; left: number; width: number; height: number } | null {
  try {
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    if (dom && typeof dom.getBoundingClientRect === "function") {
      const r = dom.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return {
          top: r.top - wrapperRect.top,
          left: r.left - wrapperRect.left,
          width: r.width,
          height: r.height,
        };
      }
    }
  } catch {
    // Fallback below
  }
  try {
    const coords = view.coordsAtPos(Math.min(pos + 1, view.state.doc.content.size));
    return {
      top: coords.top - wrapperRect.top,
      left: coords.left - wrapperRect.left,
      width: Math.max(120, wrapperRect.width - 48),
      height: Math.max(24, coords.bottom - coords.top),
    };
  } catch {
    return null;
  }
}

function buildBlockInfoFromDepth(
  $pos: ResolvedPos,
  depth: number,
  view: EditorView,
  wrapperRect: DOMRect,
): BlockTargetInfo | null {
  if (depth < 1) return null;
  const node = $pos.node(depth);
  const parent = $pos.node(depth - 1);
  if (!CONTAINER_TYPE_NAMES.has(parent.type.name)) return null;
  const pos = $pos.before(depth);
  const endPos = $pos.after(depth);
  const parentPos = depth === 1 ? 0 : $pos.before(depth - 1);
  const indexInParent = $pos.index(depth - 1);
  const metrics = measureBlockDom(view, pos, wrapperRect);
  if (!metrics) return null;
  return {
    pos,
    endPos,
    parentPos,
    parentType: parent.type.name,
    indexInParent,
    childCountInParent: parent.childCount,
    depth,
    node,
    typeName: node.type.name,
    label: describeBlockType(node),
    ...metrics,
  };
}

/**
 * Resolves the active block around the current editor selection (supports nested Toggle/Callout/Column blocks).
 */
export function resolveActiveBlock(
  editor: Editor,
  wrapperEl?: HTMLElement | null,
): BlockTargetInfo | null {
  if (!editor || editor.isDestroyed) return null;
  const { state, view } = editor;
  const wrapperRect = wrapperEl
    ? wrapperEl.getBoundingClientRect()
    : view.dom.getBoundingClientRect();
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const info = buildBlockInfoFromDepth($from, d, view, wrapperRect);
    if (info) return info;
  }
  // Atom node selection directly at root
  const nodeAtFrom = state.doc.nodeAt(state.selection.from);
  if (nodeAtFrom) {
    const metrics = measureBlockDom(view, state.selection.from, wrapperRect);
    if (metrics) {
      const idx = state.selection.$from.index(0);
      return {
        pos: state.selection.from,
        endPos: state.selection.from + nodeAtFrom.nodeSize,
        parentPos: 0,
        parentType: "doc",
        indexInParent: idx,
        childCountInParent: state.doc.childCount,
        depth: 1,
        node: nodeAtFrom,
        typeName: nodeAtFrom.type.name,
        label: describeBlockType(nodeAtFrom),
        ...metrics,
      };
    }
  }
  return null;
}

/**
 * Resolves the deepest movable block under (clientX, clientY), honoring nested Toggle, Callout, and Column children,
 * while targeting container headers when hovering the top chrome of Toggle or Columns.
 */
export function resolveHoverBlock(
  editor: Editor,
  clientX: number,
  clientY: number,
  wrapperEl: HTMLElement,
): BlockTargetInfo | null {
  const { state, view } = editor;
  const wrapperRect = wrapperEl.getBoundingClientRect();

  // Check if pointer is hovering directly on a Toggle header bar or Columns header bar
  const targetEl =
    typeof document !== "undefined"
      ? (document.elementFromPoint(clientX, clientY) as HTMLElement | null)
      : null;

  if (targetEl && wrapperEl.contains(targetEl)) {
    const containerHeader = targetEl.closest(
      '[data-type="toggle"] > div:first-child, .kanso-columns-header, [data-type="image-embed"], [data-type="bookmark"]',
    ) as HTMLElement | null;
    if (containerHeader) {
      const wrapperNodeEl =
        containerHeader.closest('[data-type="toggle"], [data-type="columns"], [data-type="image-embed"], [data-type="bookmark"]') as HTMLElement | null;
      if (wrapperNodeEl) {
        try {
          const domPos = view.posAtDOM(wrapperNodeEl, 0);
          const $pos = state.doc.resolve(Math.max(0, domPos));
          for (let d = $pos.depth; d >= 1; d--) {
            const n = $pos.node(d);
            if (
              n.type.name === "toggleBlock" ||
              n.type.name === "columns" ||
              n.type.name === "imageEmbed" ||
              n.type.name === "bookmarkCard"
            ) {
              const info = buildBlockInfoFromDepth($pos, d, view, wrapperRect);
              if (info) return info;
            }
          }
        } catch {
          // Continue to posAtCoords fallback
        }
      }
    }
  }

  const coords = view.posAtCoords({ left: clientX, top: clientY });
  if (coords) {
    const $pos = state.doc.resolve(coords.pos);
    for (let d = $pos.depth; d >= 1; d--) {
      const info = buildBlockInfoFromDepth($pos, d, view, wrapperRect);
      if (info) return info;
    }
  }

  // Edge fallback when hovering the left gutter beside a top-level block
  const relY = clientY - wrapperRect.top;
  let offset = 0;
  for (let i = 0; i < state.doc.childCount; i++) {
    const child = state.doc.child(i);
    const pos = offset;
    const endPos = pos + child.nodeSize;
    const metrics = measureBlockDom(view, pos, wrapperRect);
    if (metrics && relY >= metrics.top - 4 && relY <= metrics.top + metrics.height + 4) {
      return {
        pos,
        endPos,
        parentPos: 0,
        parentType: "doc",
        indexInParent: i,
        childCountInParent: state.doc.childCount,
        depth: 1,
        node: child,
        typeName: child.type.name,
        label: describeBlockType(child),
        ...metrics,
      };
    }
    offset = endPos;
  }

  return null;
}

export function moveBlockByStep(
  editor: Editor,
  pos: number,
  delta: -1 | 1,
): boolean {
  const { state, view } = editor;
  const $pos = state.doc.resolve(Math.min(pos + 1, state.doc.content.size));
  // Locate the matching block starting exactly at `pos`
  let targetDepth = -1;
  for (let d = $pos.depth; d >= 1; d--) {
    if ($pos.before(d) === pos) {
      targetDepth = d;
      break;
    }
  }
  if (targetDepth < 1) {
    // Handle atom nodes right at `pos`
    const atom = state.doc.nodeAt(pos);
    if (!atom) return false;
    const $atom = state.doc.resolve(pos);
    const parent = $atom.parent;
    const idx = $atom.index();
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= parent.childCount) return false;
    const parentStart = $atom.depth === 0 ? 0 : $atom.start();
    const endPos = pos + atom.nodeSize;
    let tr = state.tr.delete(pos, endPos);
    const nextParent = tr.doc.resolve(Math.min(parentStart, tr.doc.content.size)).parent;
    let insertOffset = parentStart;
    for (let i = 0; i < targetIdx && i < nextParent.childCount; i++) {
      insertOffset += nextParent.child(i).nodeSize;
    }
    tr = tr.insert(insertOffset, atom.copy(atom.content));
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(insertOffset + 1, tr.doc.content.size))));
    view.dispatch(tr);
    view.focus();
    return true;
  }

  const node = $pos.node(targetDepth);
  const parentDepth = targetDepth - 1;
  const parent = $pos.node(parentDepth);
  const idx = $pos.index(parentDepth);
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= parent.childCount) return false;

  const endPos = $pos.after(targetDepth);
  const parentStart = parentDepth === 0 ? 0 : $pos.start(parentDepth);

  let tr = state.tr.delete(pos, endPos);
  const resolvedParent =
    parentDepth === 0
      ? tr.doc
      : tr.doc.resolve(Math.min(parentStart + 1, tr.doc.content.size)).node(parentDepth);

  let insertOffset = parentStart;
  for (let i = 0; i < targetIdx && i < resolvedParent.childCount; i++) {
    insertOffset += resolvedParent.child(i).nodeSize;
  }
  tr = tr.insert(insertOffset, node.copy(node.content));
  tr.setSelection(
    TextSelection.near(
      tr.doc.resolve(Math.min(insertOffset + 1, tr.doc.content.size)),
    ),
  );
  view.dispatch(tr);
  view.focus();
  return true;
}

export function duplicateBlockAt(editor: Editor, pos: number): boolean {
  const { state, view } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node) return false;
  const endPos = pos + node.nodeSize;
  const tr = state.tr.insert(endPos, node.copy(node.content));
  tr.setSelection(
    TextSelection.near(tr.doc.resolve(Math.min(endPos + 1, tr.doc.content.size))),
  );
  view.dispatch(tr);
  view.focus();
  return true;
}

export function deleteBlockAt(editor: Editor, pos: number): boolean {
  const { state, view } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node) return false;
  const endPos = pos + node.nodeSize;
  const $before = state.doc.resolve(pos);
  const parent = $before.parent;
  const paragraph = state.schema.nodes.paragraph;

  let tr = state.tr;
  if (parent.childCount <= 1 && paragraph) {
    tr = tr.replaceWith(pos, endPos, paragraph.create());
    tr.setSelection(
      TextSelection.near(tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size))),
    );
  } else {
    tr = tr.delete(pos, endPos);
    tr.setSelection(
      TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))),
    );
  }
  view.dispatch(tr);
  view.focus();
  return true;
}

export function insertBlockBelow(
  editor: Editor,
  endPos: number,
  openSlash = true,
): void {
  const { state, view } = editor;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return;
  const safeEnd = Math.min(endPos, state.doc.content.size);
  const contentNode = openSlash
    ? paragraph.create(null, state.schema.text("/"))
    : paragraph.create();
  const tr = state.tr.insert(safeEnd, contentNode);
  const focusPos = Math.min(safeEnd + (openSlash ? 2 : 1), tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos)));
  view.dispatch(tr);
  view.focus();
}

export function turnBlockIntoType(
  editor: Editor,
  pos: number,
  target: BlockTurnIntoType,
  markToggleFocus?: () => void,
): void {
  const { state } = editor;
  const block = state.doc.nodeAt(pos);
  if (!block) return;
  const endPos = pos + block.nodeSize;
  const text = block.textContent || "";

  // First ensure focus is inside the target block for standard formatting commands
  const innerPos = Math.min(pos + 1, state.doc.content.size);

  switch (target) {
    case "paragraph":
      editor.chain().focus(innerPos).setParagraph().run();
      return;
    case "h1":
      editor.chain().focus(innerPos).setHeading({ level: 1 }).run();
      return;
    case "h2":
      editor.chain().focus(innerPos).setHeading({ level: 2 }).run();
      return;
    case "h3":
      editor.chain().focus(innerPos).setHeading({ level: 3 }).run();
      return;
    case "blockquote":
      editor.chain().focus(innerPos).toggleBlockquote().run();
      return;
    case "bulletList":
      editor.chain().focus(innerPos).toggleBulletList().run();
      return;
    case "orderedList":
      editor.chain().focus(innerPos).toggleOrderedList().run();
      return;
    case "taskList":
      editor.chain().focus(innerPos).toggleTaskList().run();
      return;
    case "codeBlock":
      editor.chain().focus(innerPos).setCodeBlock({ language: "plaintext" }).run();
      return;
    case "callout": {
      if (block.type.name === "callout") return;
      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: endPos })
        .insertContentAt(pos, {
          type: "callout",
          attrs: { tone: "note", icon: "💡" },
          content: [
            {
              type: "paragraph",
              content: text ? [{ type: "text", text }] : [],
            },
          ],
        })
        .run();
      return;
    }
    case "toggleBlock": {
      if (block.type.name === "toggleBlock") return;
      markToggleFocus?.();
      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: endPos })
        .insertContentAt(pos, {
          type: "toggleBlock",
          attrs: { summary: text || "", open: true },
          content: [{ type: "paragraph" }],
        })
        .run();
      return;
    }
    case "col2":
    case "col3": {
      if (block.type.name === "columns") {
        const nextCols = target === "col3" ? 3 : 2;
        const tr = state.tr.setNodeMarkup(pos, undefined, {
          ...block.attrs,
          cols: nextCols,
        });
        if (nextCols === 3 && block.childCount < 3) {
          const colType = state.schema.nodes.column;
          const pType = state.schema.nodes.paragraph;
          if (colType && pType) {
            tr.insert(pos + block.nodeSize - 1, colType.create(null, pType.create()));
          }
        }
        editor.view.dispatch(tr);
        editor.view.focus();
        return;
      }
      const colsCount = target === "col3" ? 3 : 2;
      const firstBlockJson =
        block.type.name !== "columns"
          ? block.toJSON()
          : { type: "paragraph", content: text ? [{ type: "text", text }] : [] };
      const extraCols = Array.from({ length: colsCount - 1 }, () => ({
        type: "column",
        content: [{ type: "paragraph" }],
      }));
      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: endPos })
        .insertContentAt(pos, {
          type: "columns",
          attrs: { cols: colsCount },
          content: [
            {
              type: "column",
              content: [firstBlockJson],
            },
            ...extraCols,
          ],
        })
        .run();
      return;
    }
  }
}

/**
 * Indents active list item, or nests active block into the preceding Toggle/Callout if available.
 */
export function indentBlock(editor: Editor): boolean {
  if (!editor || editor.isDestroyed) return false;
  if (editor.isActive("table")) return false;
  if (editor.isActive("taskItem") && editor.can().sinkListItem("taskItem")) {
    return editor.chain().focus().sinkListItem("taskItem").run();
  }
  if (editor.isActive("listItem") && editor.can().sinkListItem("listItem")) {
    return editor.chain().focus().sinkListItem("listItem").run();
  }

  const { state, view } = editor;
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const parent = $from.node(d - 1);
    if (!CONTAINER_TYPE_NAMES.has(parent.type.name)) continue;
    const idx = $from.index(d - 1);
    if (idx <= 0) return false;
    const prevSibling = parent.child(idx - 1);
    if (
      prevSibling.type.name !== "toggleBlock" &&
      prevSibling.type.name !== "callout"
    ) {
      return false;
    }
    const block = $from.node(d);
    const blockPos = $from.before(d);
    const blockEnd = $from.after(d);
    const prevSiblingEnd = blockPos; // right after prevSibling closing token
    const targetInsertPos = prevSiblingEnd - 1; // inside prevSibling end

    let tr = state.tr;
    if (prevSibling.type.name === "toggleBlock" && prevSibling.attrs.open === false) {
      const prevStart = blockPos - prevSibling.nodeSize;
      tr = tr.setNodeMarkup(prevStart, undefined, { ...prevSibling.attrs, open: true });
    }
    tr = tr.insert(targetInsertPos, block.copy(block.content));
    const mappedFrom = tr.mapping.map(blockPos);
    const mappedTo = tr.mapping.map(blockEnd);
    if (parent.childCount <= 1 && state.schema.nodes.paragraph) {
      tr = tr.replaceWith(mappedFrom, mappedTo, state.schema.nodes.paragraph.create());
    } else {
      tr = tr.delete(mappedFrom, mappedTo);
    }
    const nextCursor = Math.min(targetInsertPos + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(nextCursor)));
    view.dispatch(tr);
    view.focus();
    return true;
  }
  return false;
}

/**
 * Outdents active list item, or pops active block out of Toggle/Callout to right after that container.
 */
export function outdentBlock(editor: Editor): boolean {
  if (!editor || editor.isDestroyed) return false;
  if (editor.isActive("table")) return false;
  if (editor.isActive("taskItem") && editor.can().liftListItem("taskItem")) {
    return editor.chain().focus().liftListItem("taskItem").run();
  }
  if (editor.isActive("listItem") && editor.can().liftListItem("listItem")) {
    return editor.chain().focus().liftListItem("listItem").run();
  }

  const { state, view } = editor;
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 2; d--) {
    const parent = $from.node(d - 1);
    if (parent.type.name !== "toggleBlock" && parent.type.name !== "callout") {
      continue;
    }
    const block = $from.node(d);
    const blockPos = $from.before(d);
    const blockEnd = $from.after(d);
    const containerEnd = $from.after(d - 1);

    let tr = state.tr.insert(containerEnd, block.copy(block.content));
    const mappedFrom = tr.mapping.map(blockPos);
    const mappedTo = tr.mapping.map(blockEnd);
    if (parent.childCount <= 1 && state.schema.nodes.paragraph) {
      tr = tr.replaceWith(mappedFrom, mappedTo, state.schema.nodes.paragraph.create());
    } else {
      tr = tr.delete(mappedFrom, mappedTo);
    }
    const nextFocus = Math.min(tr.mapping.map(containerEnd) + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(nextFocus)));
    view.dispatch(tr);
    view.focus();
    return true;
  }
  return false;
}

/**
 * Computes drag-and-drop drop line and target insertion position across top-level AND Toggle/Callout/Column containers.
 */
export function computeDropTarget(
  editor: Editor,
  clientX: number,
  clientY: number,
  draggingBlock: BlockTargetInfo,
  wrapperEl: HTMLElement,
): DropTargetSpec | null {
  const { state, view } = editor;
  const wrapperRect = wrapperEl.getBoundingClientRect();
  const hover = resolveHoverBlock(editor, clientX, clientY, wrapperEl);
  if (!hover) {
    // Check bottom of document
    const lastIdx = state.doc.childCount - 1;
    if (lastIdx < 0) return null;
    let lastPos = 0;
    for (let i = 0; i < lastIdx; i++) lastPos += state.doc.child(i).nodeSize;
    const metrics = measureBlockDom(view, lastPos, wrapperRect);
    if (!metrics) return null;
    return {
      insertPos: state.doc.content.size,
      parentType: "doc",
      lineTop: metrics.top + metrics.height + 2,
      lineLeft: metrics.left,
      lineWidth: metrics.width,
    };
  }

  // Prevent dropping inside itself
  if (hover.pos >= draggingBlock.pos && hover.endPos <= draggingBlock.endPos) {
    return null;
  }

  // Avoid nesting a Columns block inside another Column (keeps layout clean)
  if (
    draggingBlock.typeName === "columns" &&
    hover.parentType === "column"
  ) {
    return null;
  }

  const relY = clientY - wrapperRect.top;
  const isBefore = relY < hover.top + hover.height / 2;

  // Allow dropping *into* a Toggle/Callout container body when hovering middle of a Callout/Toggle header/box
  if (
    (hover.typeName === "toggleBlock" || hover.typeName === "callout") &&
    relY > hover.top + hover.height * 0.25 &&
    relY < hover.top + hover.height * 0.75 &&
    (hover.typeName !== "toggleBlock" || hover.node.attrs.open !== false)
  ) {
    const insideEnd = hover.endPos - 1;
    return {
      insertPos: insideEnd,
      parentType: hover.typeName,
      lineTop: hover.top + hover.height - 6,
      lineLeft: hover.left + 18,
      lineWidth: Math.max(80, hover.width - 28),
    };
  }

  const insertPos = isBefore ? hover.pos : hover.endPos;
  return {
    insertPos,
    parentType: hover.parentType,
    lineTop: isBefore ? hover.top - 2 : hover.top + hover.height + 2,
    lineLeft: hover.left,
    lineWidth: hover.width,
  };
}

export function executeBlockDrop(
  editor: Editor,
  draggingBlock: BlockTargetInfo,
  dropTarget: DropTargetSpec,
): boolean {
  const { state, view } = editor;
  if (
    dropTarget.insertPos > draggingBlock.pos &&
    dropTarget.insertPos < draggingBlock.endPos
  ) {
    return false;
  }
  if (
    dropTarget.insertPos === draggingBlock.pos ||
    dropTarget.insertPos === draggingBlock.endPos
  ) {
    return false;
  }

  const movingNode = state.doc.nodeAt(draggingBlock.pos);
  if (!movingNode) return false;

  const paragraph = state.schema.nodes.paragraph;
  let tr = state.tr;

  // Safeguard empty container rule (`block+`): replace single child with empty paragraph before insert
  if (draggingBlock.childCountInParent <= 1 && paragraph) {
    tr = tr.replaceWith(
      draggingBlock.pos,
      draggingBlock.endPos,
      paragraph.create(),
    );
  } else {
    tr = tr.delete(draggingBlock.pos, draggingBlock.endPos);
  }

  const mappedInsert = tr.mapping.map(dropTarget.insertPos);
  const $dest = tr.doc.resolve(Math.min(mappedInsert, tr.doc.content.size));
  const destParent = $dest.parent;
  const destIdx = $dest.index();
  if (!destParent.canReplaceWith(destIdx, destIdx, movingNode.type)) {
    return false;
  }

  tr = tr.insert(mappedInsert, movingNode.copy(movingNode.content));
  tr.setSelection(
    TextSelection.near(
      tr.doc.resolve(Math.min(mappedInsert + 1, tr.doc.content.size)),
    ),
  );
  view.dispatch(tr);
  view.focus();
  return true;
}
