import { Editor, mergeAttributes } from "@tiptap/react";
import { Fragment, Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { Table, TableView, updateColumns } from "@tiptap/extension-table";
import { selectedRect } from "@tiptap/pm/tables";
import type { EditorView, ViewMutationRecord } from "@tiptap/pm/view";

export type TableCellMode = "wrap" | "truncate";
export type TableOverflowMode = "expand" | "scroll";
export const OPEN_TABLE_ACTIONS_EVENT = "kanso:open-table-actions";

const FIXED_CELL_MIN_WIDTH = 64;
const AUTOFIT_MIN_COL_WIDTH = 72;
const AUTOFIT_MAX_COL_WIDTH = 340;

let measureCtx: CanvasRenderingContext2D | null = null;

function getTextMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!measureCtx) {
    const canvas = document.createElement("canvas");
    measureCtx = canvas.getContext("2d");
  }
  return measureCtx;
}

function measureTextWidthPx(text: string, isHeader: boolean): number {
  const ctx = getTextMeasureContext();
  if (!ctx) return text.length * 8;
  ctx.font = isHeader
    ? "600 13px system-ui, -apple-system, sans-serif"
    : "400 14px system-ui, -apple-system, sans-serif";
  return ctx.measureText(text).width;
}

function serializeCellParagraphText(cellNode: PMNode): string {
  const lines: string[] = [];
  cellNode.forEach((child) => {
    lines.push(child.textContent || "");
  });
  return lines.join("\n");
}

/**
 * Measure and apply content-fitted column widths (`colwidth`) to either
 * a single column (double-click resize border) or all columns (Auto-Fit button).
 */
export function autoFitTableColumns(
  editor: Editor,
  singleColIndex?: number,
): boolean {
  if (!editor.isActive("table")) return false;
  let rect;
  try {
    rect = selectedRect(editor.state);
  } catch {
    return false;
  }
  const { map, table, tableStart } = rect;
  const numCols = map.width;
  const numRows = map.height;
  if (numCols <= 0 || numRows <= 0) return false;

  const targetCols =
    typeof singleColIndex === "number" &&
    singleColIndex >= 0 &&
    singleColIndex < numCols
      ? [singleColIndex]
      : Array.from({ length: numCols }, (_, i) => i);

  const computedColWidths = new Map<number, number>();
  for (const col of targetCols) {
    let widest = 0;
    for (let row = 0; row < numRows; row += 1) {
      const cellOffset = map.map[row * numCols + col];
      const cell = table.nodeAt(cellOffset);
      if (!cell) continue;
      if ((Number(cell.attrs?.colspan ?? 1) || 1) > 1) continue;
      const isHeader = cell.type.name === "tableHeader";
      const lines = serializeCellParagraphText(cell).split("\n");
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const px = measureTextWidthPx(trimmed, isHeader);
        if (px > widest) widest = px;
      }
    }
    const ideal = Math.round(
      Math.min(
        AUTOFIT_MAX_COL_WIDTH,
        Math.max(AUTOFIT_MIN_COL_WIDTH, widest + 34),
      ),
    );
    computedColWidths.set(col, ideal);
  }

  const tr = editor.state.tr;
  const seenOffsets = new Set<number>();

  for (let row = 0; row < numRows; row += 1) {
    for (let col = 0; col < numCols; col += 1) {
      const cellOffset = map.map[row * numCols + col];
      if (seenOffsets.has(cellOffset)) continue;
      seenOffsets.add(cellOffset);

      const cell = table.nodeAt(cellOffset);
      if (!cell) continue;
      const colspan = Number(cell.attrs?.colspan ?? 1) || 1;
      const existingWidths: Array<number | null> = Array.isArray(
        cell.attrs?.colwidth,
      )
        ? [...cell.attrs.colwidth]
        : Array.from({ length: colspan }, () => null);

      let touched = false;
      const nextWidths = existingWidths.map((prevW, spanIdx) => {
        const target = computedColWidths.get(col + spanIdx);
        if (typeof target === "number") {
          touched = true;
          return target;
        }
        return prevW ?? AUTOFIT_MIN_COL_WIDTH;
      });

      if (!touched) continue;

      const absPos = tableStart + cellOffset;
      tr.setNodeMarkup(absPos, undefined, {
        ...cell.attrs,
        colwidth: nextWidths,
      });
    }
  }

  if (!tr.docChanged) return false;
  editor.view.dispatch(tr);
  return true;
}

export function equalizeTableColumns(editor: Editor): boolean {
  if (!editor || editor.isDestroyed || !editor.isActive("table")) return false;
  try {
    const rect = selectedRect(editor.state);
    const { map, table, tableStart } = rect;
    const numCols = map.width;
    const numRows = map.height;
    if (numCols <= 0 || numRows <= 0) return false;

    let containerWidth = 600;
    try {
      const domNode = editor.view.nodeDOM(tableStart - 1) as HTMLElement | null;
      const wrap = domNode?.querySelector(".tableWrapper") as HTMLElement | null;
      if (wrap && wrap.clientWidth > 120) {
        containerWidth = wrap.clientWidth - 2;
      }
    } catch {
      // Fallback to default width
    }

    const equalWidth = Math.max(
      AUTOFIT_MIN_COL_WIDTH,
      Math.floor(containerWidth / numCols),
    );
    const tr = editor.state.tr;
    const seenOffsets = new Set<number>();

    for (let row = 0; row < numRows; row += 1) {
      for (let col = 0; col < numCols; col += 1) {
        const cellOffset = map.map[row * numCols + col];
        if (seenOffsets.has(cellOffset)) continue;
        seenOffsets.add(cellOffset);
        const cell = table.nodeAt(cellOffset);
        if (!cell) continue;
        const colspan = Number(cell.attrs?.colspan ?? 1) || 1;
        const nextWidths = Array.from({ length: colspan }, () => equalWidth);
        tr.setNodeMarkup(tableStart + cellOffset, undefined, {
          ...cell.attrs,
          colwidth: nextWidths,
        });
      }
    }
    if (!tr.docChanged) return false;
    editor.view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

export function duplicateActiveTableRow(editor: Editor): boolean {
  if (!editor || editor.isDestroyed || !editor.isActive("table")) return false;
  try {
    const rect = selectedRect(editor.state);
    const { table, tableStart, top } = rect;
    if (top < 0 || top >= table.childCount) return false;
    const sourceRow = table.child(top);
    const schema = editor.state.schema;
    const rowType = schema.nodes.tableRow;
    const cellType = schema.nodes.tableCell;
    if (!rowType || !cellType) return false;

    const clonedCells: PMNode[] = [];
    for (let c = 0; c < sourceRow.childCount; c += 1) {
      const cell = sourceRow.child(c);
      clonedCells.push(cellType.create(cell.attrs, cell.content));
    }
    const newRow = rowType.create(null, clonedCells);

    let insertOffset = tableStart;
    for (let r = 0; r <= top; r += 1) {
      insertOffset += table.child(r).nodeSize;
    }
    const tr = editor.state.tr.insert(insertOffset, newRow);
    editor.view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

export function clearActiveTableCell(editor: Editor): boolean {
  if (!editor || editor.isDestroyed || !editor.isActive("table")) return false;
  try {
    const { $from } = editor.state.selection;
    for (let d = $from.depth; d > 0; d -= 1) {
      const node = $from.node(d);
      if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
        const cellPos = $from.before(d);
        const paragraphType = editor.state.schema.nodes.paragraph;
        if (!paragraphType) return false;
        const tr = editor.state.tr.replaceWith(
          cellPos + 1,
          cellPos + node.nodeSize - 1,
          paragraphType.create(),
        );
        tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos + 2)));
        editor.view.dispatch(tr);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function sortTableByActiveColumn(
  editor: Editor,
  direction: "asc" | "desc",
): boolean {
  if (!editor || editor.isDestroyed || !editor.isActive("table")) return false;
  try {
    const rect = selectedRect(editor.state);
    const { table, tableStart, left } = rect;
    if (table.childCount < 2) return false;

    const firstRow = table.child(0);
    const hasHeader =
      firstRow.childCount > 0 &&
      firstRow.firstChild?.type.name === "tableHeader";
    const startIdx = hasHeader ? 1 : 0;
    if (table.childCount - startIdx < 2) return false;

    const bodyRows: PMNode[] = [];
    for (let r = startIdx; r < table.childCount; r += 1) {
      const row = table.child(r);
      for (let c = 0; c < row.childCount; c += 1) {
        const cell = row.child(c);
        if (
          (Number(cell.attrs?.colspan ?? 1) || 1) > 1 ||
          (Number(cell.attrs?.rowspan ?? 1) || 1) > 1
        ) {
          return false;
        }
      }
      bodyRows.push(row);
    }

    const collator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: "base",
    });

    const sorted = [...bodyRows].sort((a, b) => {
      const aText =
        left < a.childCount ? serializeCellParagraphText(a.child(left)).trim() : "";
      const bText =
        left < b.childCount ? serializeCellParagraphText(b.child(left)).trim() : "";
      const cmp = collator.compare(aText, bText);
      return direction === "asc" ? cmp : -cmp;
    });

    let bodyStartPos = tableStart;
    if (hasHeader) bodyStartPos += firstRow.nodeSize;
    const bodyEndPos = tableStart + table.nodeSize - 2;
    const tr = editor.state.tr.replaceWith(
      bodyStartPos,
      bodyEndPos,
      Fragment.fromArray(sorted),
    );
    editor.view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

export function getActiveResizeColumnIndex(
  view: EditorView,
  event: MouseEvent,
): number | null {
  const target = event.target as HTMLElement | null;
  if (!target) return null;

  const cellEl = target.closest("td, th") as HTMLTableCellElement | null;
  const tableEl = cellEl?.closest("table");
  if (!cellEl || !tableEl || !view.dom.contains(tableEl)) return null;

  const isHandle = Boolean(target.closest(".column-resize-handle"));
  const rect = cellEl.getBoundingClientRect();
  const nearRightEdge = Math.abs(event.clientX - rect.right) <= 7;
  const nearLeftEdge = Math.abs(event.clientX - rect.left) <= 7;

  if (!isHandle && !nearRightEdge && !nearLeftEdge) return null;

  const rowEl = cellEl.parentElement as HTMLTableRowElement | null;
  if (!rowEl) return null;

  let colIdx = 0;
  for (const child of Array.from(rowEl.children)) {
    const span = Number((child as HTMLTableCellElement).colSpan || 1);
    if (child === cellEl) {
      return nearLeftEdge && !isHandle ? Math.max(0, colIdx - 1) : colIdx;
    }
    colIdx += span;
  }
  return null;
}

export class KansoTableView extends TableView {
  view?: EditorView;
  scrollWrap: HTMLDivElement;
  leftFade: HTMLDivElement;
  rightFade: HTMLDivElement;
  cornerMenuBtn: HTMLButtonElement;
  resizeGuide: HTMLDivElement;
  resizeObserver: ResizeObserver | null = null;
  private onScrollBound: () => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseLeaveBound: () => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onWindowDragMoveBound: (e: MouseEvent) => void;
  private onWindowDragUpBound: () => void;
  private draggingCell: HTMLTableCellElement | null = null;
  private isHoveringResizeEdge = false;
  private dragRafId = 0;
  private scrollFadeRafId = 0;
  private lastCanScrollLeft = false;
  private lastCanScrollRight = false;

  constructor(
    node: PMNode,
    cellMinWidth: number,
    view?: EditorView,
    HTMLAttributes: Record<string, unknown> = {},
  ) {
    const effectiveMin = Math.max(FIXED_CELL_MIN_WIDTH, cellMinWidth || FIXED_CELL_MIN_WIDTH);
    super(node, effectiveMin, view, HTMLAttributes);
    this.view = view;

    this.dom.className = "kanso-table-shell";

    // Subtle button anchored to the top-right outer corner of the table (never inside header text)
    this.cornerMenuBtn = document.createElement("button");
    this.cornerMenuBtn.type = "button";
    this.cornerMenuBtn.className = "kanso-table-corner-btn";
    this.cornerMenuBtn.title = "Table actions";
    this.cornerMenuBtn.setAttribute("aria-label", "Table actions");
    this.cornerMenuBtn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>';
    this.cornerMenuBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.focusFirstCellIfOutside();
      const rect = this.cornerMenuBtn.getBoundingClientRect();
      this.view?.dom.dispatchEvent(
        new CustomEvent(OPEN_TABLE_ACTIONS_EVENT, { detail: { rect } }),
      );
    });
    this.cornerMenuBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    this.scrollWrap = document.createElement("div");
    this.scrollWrap.className = "tableWrapper";
    this.scrollWrap.appendChild(this.table);
    this.dom.appendChild(this.scrollWrap);

    this.leftFade = document.createElement("div");
    this.leftFade.className = "kanso-table-fade kanso-table-fade-left";
    this.leftFade.setAttribute("aria-hidden", "true");
    this.dom.appendChild(this.leftFade);

    this.rightFade = document.createElement("div");
    this.rightFade.className = "kanso-table-fade kanso-table-fade-right";
    this.rightFade.setAttribute("aria-hidden", "true");
    this.dom.appendChild(this.rightFade);

    // Single overlay guide line outside <table> so hover never causes reflow or scrollbar flicker
    this.resizeGuide = document.createElement("div");
    this.resizeGuide.className = "kanso-table-resize-guide";
    this.resizeGuide.setAttribute("aria-hidden", "true");
    this.dom.appendChild(this.resizeGuide);

    this.dom.appendChild(this.cornerMenuBtn);

    this.onScrollBound = () => {
      this.syncScrollFades();
      if (!this.draggingCell) this.hideResizeGuide();
    };
    this.onMouseMoveBound = (e: MouseEvent) => {
      if (this.draggingCell) return;
      this.updateHoverResizeGuide(e);
    };
    this.onMouseLeaveBound = () => {
      if (!this.draggingCell) this.hideResizeGuide();
    };
    this.onMouseDownBound = (e: MouseEvent) => {
      if (!this.isHoveringResizeEdge || !this.view?.editable) return;
      const cell = this.findResizeTargetCell(e);
      if (!cell) return;
      this.draggingCell = cell;
      this.positionGuideAtCellRight(cell);
      window.addEventListener("mousemove", this.onWindowDragMoveBound);
      window.addEventListener("mouseup", this.onWindowDragUpBound);
    };
    this.onWindowDragMoveBound = () => {
      if (!this.draggingCell) return;
      if (this.dragRafId) return;
      this.dragRafId = window.requestAnimationFrame(() => {
        this.dragRafId = 0;
        if (this.draggingCell) {
          this.positionGuideAtCellRight(this.draggingCell);
        }
      });
    };
    this.onWindowDragUpBound = () => {
      this.draggingCell = null;
      this.hideResizeGuide();
      if (this.dragRafId) {
        window.cancelAnimationFrame(this.dragRafId);
        this.dragRafId = 0;
      }
      window.removeEventListener("mousemove", this.onWindowDragMoveBound);
      window.removeEventListener("mouseup", this.onWindowDragUpBound);
    };

    this.scrollWrap.addEventListener("scroll", this.onScrollBound, {
      passive: true,
    });
    this.scrollWrap.addEventListener("mousemove", this.onMouseMoveBound, {
      passive: true,
    });
    this.scrollWrap.addEventListener("mouseleave", this.onMouseLeaveBound, {
      passive: true,
    });
    this.scrollWrap.addEventListener("mousedown", this.onMouseDownBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (typeof window === "undefined") {
          this.syncScrollFades();
          return;
        }
        if (this.scrollFadeRafId) {
          window.cancelAnimationFrame(this.scrollFadeRafId);
        }
        this.scrollFadeRafId = window.requestAnimationFrame(() => {
          this.scrollFadeRafId = 0;
          this.syncScrollFades();
        });
      });
      this.resizeObserver.observe(this.scrollWrap);
    }

    this.syncNodeState(node);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        this.syncScrollFades();
      });
    }
  }

  private findResizeTargetCell(e: MouseEvent): HTMLTableCellElement | null {
    const target = e.target as HTMLElement | null;
    const cellEl = target?.closest("td, th") as HTMLTableCellElement | null;
    if (!cellEl || !this.table.contains(cellEl)) return null;
    const rect = cellEl.getBoundingClientRect();
    const nearRight = Math.abs(e.clientX - rect.right) <= 6;
    const nearLeft = Math.abs(e.clientX - rect.left) <= 6;
    if (!nearRight && !nearLeft) return null;
    if (nearLeft && !nearRight) {
      const prev = cellEl.previousElementSibling as HTMLTableCellElement | null;
      return prev || null;
    }
    return cellEl;
  }

  private positionGuideAtCellRight(cellEl: HTMLTableCellElement) {
    const shellRect = this.dom.getBoundingClientRect();
    const wrapRect = this.scrollWrap.getBoundingClientRect();
    const cellRect = cellEl.getBoundingClientRect();
    const tableHeight = Math.min(
      this.table.offsetHeight || wrapRect.height,
      this.scrollWrap.clientHeight || wrapRect.height,
    );
    const maxX = Math.max(0, wrapRect.right - shellRect.left - 2);
    const rawX = cellRect.right - shellRect.left - 1;
    const clampedX = Math.max(0, Math.min(maxX, rawX));
    this.resizeGuide.style.height = `${Math.round(tableHeight)}px`;
    this.resizeGuide.style.transform = `translateX(${Math.round(clampedX)}px)`;
    this.resizeGuide.style.opacity = "1";
  }

  private updateHoverResizeGuide(e: MouseEvent) {
    if (!this.view?.editable) {
      this.hideResizeGuide();
      return;
    }
    const cell = this.findResizeTargetCell(e);
    if (!cell) {
      this.hideResizeGuide();
      return;
    }
    this.isHoveringResizeEdge = true;
    this.positionGuideAtCellRight(cell);
  }

  private hideResizeGuide() {
    this.isHoveringResizeEdge = false;
    this.resizeGuide.style.opacity = "0";
  }

  private getTableNodePos(): number | null {
    if (!this.view) return null;
    try {
      const pos = this.view.posAtDOM(this.table, 0);
      const $pos = this.view.state.doc.resolve(pos);
      for (let d = $pos.depth; d >= 0; d -= 1) {
        if ($pos.node(d).type.name === "table") {
          return $pos.before(d);
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  private focusFirstCellIfOutside() {
    if (!this.view) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const { $from } = this.view.state.selection;
    let insideThisTable = false;
    for (let d = $from.depth; d >= 0; d -= 1) {
      if ($from.node(d).type.name === "table") {
        const domTable = this.view.nodeDOM($from.before(d));
        if (domTable === this.dom || this.dom.contains(domTable as Node)) {
          insideThisTable = true;
        }
        break;
      }
    }
    if (!insideThisTable) {
      const targetPos = Math.min(
        this.view.state.doc.content.size,
        tablePos + 4,
      );
      try {
        const tr = this.view.state.tr.setSelection(
          TextSelection.near(this.view.state.doc.resolve(targetPos)),
        );
        this.view.dispatch(tr);
      } catch {
        // ignore if unable to select
      }
    }
  }

  private syncScrollFades() {
    const el = this.scrollWrap;
    if (!el) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const canScrollLeft = maxScrollLeft > 4 && el.scrollLeft > 4;
    const canScrollRight =
      maxScrollLeft > 4 && el.scrollLeft < maxScrollLeft - 4;

    if (canScrollLeft !== this.lastCanScrollLeft) {
      this.lastCanScrollLeft = canScrollLeft;
      if (canScrollLeft) this.dom.setAttribute("data-scroll-left", "true");
      else this.dom.removeAttribute("data-scroll-left");
    }

    if (canScrollRight !== this.lastCanScrollRight) {
      this.lastCanScrollRight = canScrollRight;
      if (canScrollRight) this.dom.setAttribute("data-scroll-right", "true");
      else this.dom.removeAttribute("data-scroll-right");
    }
  }

  private syncNodeState(node: PMNode) {
    if (node.attrs?.freezeFirstCol) {
      this.dom.setAttribute("data-freeze-first-col", "true");
    } else {
      this.dom.removeAttribute("data-freeze-first-col");
    }

    const cellMode: TableCellMode =
      node.attrs?.cellMode === "truncate" ? "truncate" : "wrap";
    this.dom.setAttribute("data-cell-mode", cellMode);

    const overflowMode: TableOverflowMode =
      node.attrs?.overflowMode === "scroll" ? "scroll" : "expand";
    this.dom.setAttribute("data-overflow-mode", overflowMode);

    const isEditable = Boolean(this.view?.editable);
    this.dom.setAttribute("data-editable", isEditable ? "true" : "false");
  }

  update(node: PMNode): boolean {
    if (!node.sameMarkup(this.node)) return false;
    this.node = node;
    updateColumns(node, this.colgroup, this.table, this.cellMinWidth);
    this.syncNodeState(node);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        this.syncScrollFades();
      });
    }
    return true;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    const target = mutation.target;
    if (
      this.cornerMenuBtn.contains(target) ||
      this.resizeGuide.contains(target) ||
      this.leftFade.contains(target) ||
      this.rightFade.contains(target)
    ) {
      return true;
    }
    return super.ignoreMutation(mutation);
  }

  destroy() {
    this.scrollWrap.removeEventListener("scroll", this.onScrollBound);
    this.scrollWrap.removeEventListener("mousemove", this.onMouseMoveBound);
    this.scrollWrap.removeEventListener("mouseleave", this.onMouseLeaveBound);
    this.scrollWrap.removeEventListener("mousedown", this.onMouseDownBound);
    if (typeof window !== "undefined") {
      window.removeEventListener("mousemove", this.onWindowDragMoveBound);
      window.removeEventListener("mouseup", this.onWindowDragUpBound);
      if (this.dragRafId) {
        window.cancelAnimationFrame(this.dragRafId);
        this.dragRafId = 0;
      }
      if (this.scrollFadeRafId) {
        window.cancelAnimationFrame(this.scrollFadeRafId);
        this.scrollFadeRafId = 0;
      }
    }
    this.draggingCell = null;
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }
}

export const KansoTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      freezeFirstCol: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-freeze-first-col") === "true",
        renderHTML: (attrs) =>
          attrs.freezeFirstCol ? { "data-freeze-first-col": "true" } : {},
      },
      cellMode: {
        default: "wrap" as TableCellMode,
        parseHTML: (el) =>
          el.getAttribute("data-cell-mode") === "truncate"
            ? "truncate"
            : "wrap",
        renderHTML: (attrs) =>
          attrs.cellMode === "truncate"
            ? { "data-cell-mode": "truncate" }
            : {},
      },
      overflowMode: {
        default: "expand" as TableOverflowMode,
        parseHTML: (el) =>
          el.getAttribute("data-overflow-mode") === "scroll"
            ? "scroll"
            : "expand",
        renderHTML: (attrs) =>
          attrs.overflowMode === "scroll"
            ? { "data-overflow-mode": "scroll" }
            : {},
      },
    };
  },

  renderHTML({ node, HTMLAttributes }) {
    const result = this.parent?.({ node, HTMLAttributes });
    return result ?? ["table", mergeAttributes(HTMLAttributes), ["tbody", 0]];
  },
});
