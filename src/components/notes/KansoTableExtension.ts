import { Editor, mergeAttributes } from "@tiptap/react";
import { Fragment, Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { Table, TableView, updateColumns } from "@tiptap/extension-table";
import { selectedRect } from "@tiptap/pm/tables";
import type { EditorView, ViewMutationRecord } from "@tiptap/pm/view";

export type TableCellMode = "wrap" | "truncate";
export type TableViewMode = "table" | "cards";
export const OPEN_TABLE_ACTIONS_EVENT = "kanso:open-table-actions";

const WIDE_TABLE_COL_THRESHOLD = 4;
const BREAKOUT_TABLE_COL_THRESHOLD = 5;
const WIDE_COL_MIN_WIDTH = 160;
const AUTOFIT_MIN_COL_WIDTH = 78;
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

function getTableColumnCount(node: PMNode): number {
  const firstRow = node.firstChild;
  if (!firstRow) return 0;
  let cols = 0;
  for (let i = 0; i < firstRow.childCount; i += 1) {
    cols += Number(firstRow.child(i).attrs?.colspan ?? 1) || 1;
  }
  return cols;
}

function getEffectiveCellMinWidth(node: PMNode, baseMinWidth: number): number {
  const colCount = getTableColumnCount(node);
  return colCount >= WIDE_TABLE_COL_THRESHOLD
    ? Math.max(baseMinWidth, WIDE_COL_MIN_WIDTH)
    : baseMinWidth;
}

function serializeCellParagraphText(cellNode: PMNode): string {
  const lines: string[] = [];
  cellNode.forEach((child) => {
    lines.push(child.textContent || "");
  });
  return lines.join("\n");
}

function buildCellContentFromText(
  schema: PMNode["type"]["schema"],
  text: string,
): Fragment {
  const paragraphType = schema.nodes.paragraph;
  if (!paragraphType) return Fragment.empty;
  const rawLines = text.split("\n");
  const paragraphs = rawLines.map((line) =>
    line.length > 0
      ? paragraphType.create(null, schema.text(line))
      : paragraphType.create(),
  );
  return Fragment.fromArray(paragraphs);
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
    // Cell horizontal padding (22px) + sort/breathing buffer (16px)
    const ideal = Math.round(
      Math.min(
        AUTOFIT_MAX_COL_WIDTH,
        Math.max(AUTOFIT_MIN_COL_WIDTH, widest + 38),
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
  cardsContainer: HTMLDivElement;
  addRowStrip: HTMLButtonElement;
  addColStrip: HTMLButtonElement;
  cellGripBtn: HTMLButtonElement;
  resizeObserver: ResizeObserver | null = null;
  private onScrollBound: () => void;
  private onSelectionChangeBound: () => void;
  private scrollFadeRafId = 0;

  constructor(
    node: PMNode,
    cellMinWidth: number,
    view?: EditorView,
    HTMLAttributes: Record<string, unknown> = {},
  ) {
    const effectiveMin = getEffectiveCellMinWidth(node, cellMinWidth);
    super(node, effectiveMin, view, HTMLAttributes);
    this.view = view;

    // Replace outer wrapper layout so fade shadows & Row-Cards stay cleanly outside overflow scroll
    this.dom.className = "kanso-table-shell";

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

    // Subtle hover edge + strips for quick adding rows and columns
    this.addRowStrip = document.createElement("button");
    this.addRowStrip.type = "button";
    this.addRowStrip.className = "kanso-table-edge-add-row";
    this.addRowStrip.title = "Add row";
    this.addRowStrip.setAttribute("aria-label", "Add row");
    this.addRowStrip.textContent = "+ Row";
    this.addRowStrip.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.appendBodyRowFromCards();
    });
    this.dom.appendChild(this.addRowStrip);

    this.addColStrip = document.createElement("button");
    this.addColStrip.type = "button";
    this.addColStrip.className = "kanso-table-edge-add-col";
    this.addColStrip.title = "Add column";
    this.addColStrip.setAttribute("aria-label", "Add column");
    this.addColStrip.textContent = "+";
    this.addColStrip.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.appendColumnAtEnd();
    });
    this.dom.appendChild(this.addColStrip);

    // Subtle active-cell corner grip for touch/mobile table actions sheet
    this.cellGripBtn = document.createElement("button");
    this.cellGripBtn.type = "button";
    this.cellGripBtn.className = "kanso-table-cell-grip";
    this.cellGripBtn.title = "Table actions";
    this.cellGripBtn.setAttribute("aria-label", "Open table actions");
    this.cellGripBtn.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="4.5" r="1.5"/><circle cx="11.5" cy="4.5" r="1.5"/><circle cx="4.5" cy="11.5" r="1.5"/><circle cx="11.5" cy="11.5" r="1.5"/></svg>';
    this.cellGripBtn.style.display = "none";
    this.cellGripBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.view?.dom.dispatchEvent(new CustomEvent(OPEN_TABLE_ACTIONS_EVENT));
    });
    this.cellGripBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    this.dom.appendChild(this.cellGripBtn);

    this.cardsContainer = document.createElement("div");
    this.cardsContainer.className = "kanso-table-cards";
    this.dom.appendChild(this.cardsContainer);

    this.onScrollBound = () => {
      this.syncScrollFades();
      this.syncActiveCellGrip();
    };
    this.scrollWrap.addEventListener("scroll", this.onScrollBound, {
      passive: true,
    });

    this.onSelectionChangeBound = () => {
      if (typeof window === "undefined") return;
      window.requestAnimationFrame(() => this.syncActiveCellGrip());
    };
    if (typeof document !== "undefined") {
      document.addEventListener("selectionchange", this.onSelectionChangeBound);
    }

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
          this.syncActiveCellGrip();
        });
      });
      this.resizeObserver.observe(this.scrollWrap);
      this.resizeObserver.observe(this.table);
    }

    this.syncNodeState(node);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        this.syncScrollFades();
        this.syncActiveCellGrip();
      });
    }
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

  private updateTableAttrs(patch: Record<string, unknown>) {
    if (!this.view) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const current = this.view.state.doc.nodeAt(tablePos);
    if (!current || current.type.name !== "table") return;
    const tr = this.view.state.tr.setNodeMarkup(tablePos, undefined, {
      ...current.attrs,
      ...patch,
    });
    this.view.dispatch(tr);
  }

  private appendBodyRowFromCards() {
    if (!this.view) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const tableNode = this.view.state.doc.nodeAt(tablePos);
    if (!tableNode || tableNode.type.name !== "table") return;

    const schema = this.view.state.schema;
    const rowType = schema.nodes.tableRow;
    const cellType = schema.nodes.tableCell;
    const paragraphType = schema.nodes.paragraph;
    if (!rowType || !cellType || !paragraphType) return;

    const colCount = Math.max(1, getTableColumnCount(tableNode));
    const newCells = Array.from({ length: colCount }, () =>
      cellType.create(null, paragraphType.create()),
    );
    const newRow = rowType.create(null, newCells);
    const insertPos = tablePos + tableNode.nodeSize - 1;
    const tr = this.view.state.tr.insert(insertPos, newRow);
    this.view.dispatch(tr);
  }

  private appendColumnAtEnd() {
    if (!this.view || !this.view.editable) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const tableNode = this.view.state.doc.nodeAt(tablePos);
    if (!tableNode || tableNode.type.name !== "table") return;

    const schema = this.view.state.schema;
    const cellType = schema.nodes.tableCell;
    const headerType = schema.nodes.tableHeader;
    const paragraphType = schema.nodes.paragraph;
    if (!cellType || !paragraphType) return;

    const tr = this.view.state.tr;
    const insertPositions: Array<{ pos: number; isHeader: boolean }> = [];
    let rowPos = tablePos + 1;
    for (let r = 0; r < tableNode.childCount; r += 1) {
      const row = tableNode.child(r);
      const isHeader =
        r === 0 &&
        row.childCount > 0 &&
        row.firstChild?.type.name === "tableHeader";
      insertPositions.push({ pos: rowPos + row.nodeSize - 1, isHeader });
      rowPos += row.nodeSize;
    }

    for (let i = insertPositions.length - 1; i >= 0; i -= 1) {
      const { pos, isHeader } = insertPositions[i];
      const nodeType = isHeader && headerType ? headerType : cellType;
      tr.insert(pos, nodeType.create(null, paragraphType.create()));
    }
    if (tr.docChanged) {
      this.view.dispatch(tr);
    }
  }

  private syncActiveCellGrip() {
    if (!this.view || !this.view.editable) {
      this.cellGripBtn.style.display = "none";
      return;
    }
    if (this.dom.getAttribute("data-view-mode") === "cards") {
      this.cellGripBtn.style.display = "none";
      return;
    }
    try {
      const { $from } = this.view.state.selection;
      let cellPos: number | null = null;
      let insideThisTable = false;
      for (let d = $from.depth; d > 0; d -= 1) {
        const node = $from.node(d);
        if (
          cellPos === null &&
          (node.type.name === "tableCell" || node.type.name === "tableHeader")
        ) {
          cellPos = $from.before(d);
        }
        if (node.type.name === "table") {
          const domTable = this.view.nodeDOM($from.before(d));
          if (domTable === this.dom || this.dom.contains(domTable as Node)) {
            insideThisTable = true;
          }
          break;
        }
      }
      if (!insideThisTable || cellPos === null) {
        this.cellGripBtn.style.display = "none";
        return;
      }
      const cellEl = this.view.nodeDOM(cellPos) as HTMLElement | null;
      if (!cellEl || !this.table.contains(cellEl)) {
        this.cellGripBtn.style.display = "none";
        return;
      }
      const shellRect = this.dom.getBoundingClientRect();
      const wrapRect = this.scrollWrap.getBoundingClientRect();
      const cellRect = cellEl.getBoundingClientRect();
      if (
        cellRect.right < wrapRect.left + 20 ||
        cellRect.left > wrapRect.right - 12 ||
        cellRect.bottom < wrapRect.top + 16 ||
        cellRect.top > wrapRect.bottom - 8
      ) {
        this.cellGripBtn.style.display = "none";
        return;
      }
      const left = Math.min(
        wrapRect.right - shellRect.left - 24,
        Math.max(4, cellRect.right - shellRect.left - 24),
      );
      const top = Math.max(4, cellRect.top - shellRect.top + 4);
      this.cellGripBtn.style.display = "flex";
      this.cellGripBtn.style.left = `${Math.round(left)}px`;
      this.cellGripBtn.style.top = `${Math.round(top)}px`;
    } catch {
      this.cellGripBtn.style.display = "none";
    }
  }

  private deleteBodyRowFromCards(rowIndex: number) {
    if (!this.view) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const tableNode = this.view.state.doc.nodeAt(tablePos);
    if (!tableNode || tableNode.type.name !== "table") return;
    if (rowIndex < 0 || rowIndex >= tableNode.childCount) return;

    let offset = tablePos + 1;
    for (let i = 0; i < rowIndex; i += 1) {
      offset += tableNode.child(i).nodeSize;
    }
    const targetRow = tableNode.child(rowIndex);
    const tr = this.view.state.tr.delete(offset, offset + targetRow.nodeSize);
    this.view.dispatch(tr);
  }

  private updateCellFromCardInput(
    rowIndex: number,
    cellIndex: number,
    nextText: string,
  ) {
    if (!this.view) return;
    const tablePos = this.getTableNodePos();
    if (tablePos == null) return;
    const tableNode = this.view.state.doc.nodeAt(tablePos);
    if (!tableNode || tableNode.type.name !== "table") return;
    if (rowIndex < 0 || rowIndex >= tableNode.childCount) return;

    let rowPos = tablePos + 1;
    for (let r = 0; r < rowIndex; r += 1) {
      rowPos += tableNode.child(r).nodeSize;
    }
    const rowNode = tableNode.child(rowIndex);
    if (cellIndex < 0 || cellIndex >= rowNode.childCount) return;

    let cellPos = rowPos + 1;
    for (let c = 0; c < cellIndex; c += 1) {
      cellPos += rowNode.child(c).nodeSize;
    }
    const cellNode = rowNode.child(cellIndex);
    if (serializeCellParagraphText(cellNode) === nextText) return;

    const replacement = buildCellContentFromText(this.view.state.schema, nextText);
    const tr = this.view.state.tr.replaceWith(
      cellPos + 1,
      cellPos + cellNode.nodeSize - 1,
      replacement,
    );
    this.view.dispatch(tr);
  }

  private syncScrollFades() {
    const el = this.scrollWrap;
    if (!el) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const canScrollLeft = maxScrollLeft > 2 && el.scrollLeft > 2;
    const canScrollRight =
      maxScrollLeft > 2 && el.scrollLeft < maxScrollLeft - 2;

    if (canScrollLeft) this.dom.setAttribute("data-scroll-left", "true");
    else this.dom.removeAttribute("data-scroll-left");

    if (canScrollRight) this.dom.setAttribute("data-scroll-right", "true");
    else this.dom.removeAttribute("data-scroll-right");
  }

  private renderRowCards(node: PMNode) {
    const container = this.cardsContainer;
    const activeEl = document.activeElement as HTMLTextAreaElement | null;
    const focusedCellKey =
      activeEl && container.contains(activeEl)
        ? activeEl.getAttribute("data-cell-key")
        : null;

    const totalRows = node.childCount;
    const firstRow = totalRows > 0 ? node.child(0) : null;
    const hasHeader = Boolean(
      firstRow &&
        firstRow.childCount > 0 &&
        firstRow.firstChild?.type.name === "tableHeader",
    );

    const colLabels: string[] = [];
    const colCount = Math.max(1, getTableColumnCount(node));
    for (let c = 0; c < colCount; c += 1) {
      const headerText =
        hasHeader && firstRow && c < firstRow.childCount
          ? firstRow.child(c).textContent.trim()
          : "";
      colLabels.push(headerText || `Column ${c + 1}`);
    }

    const startRowIdx = hasHeader ? 1 : 0;
    const bodyRowCount = Math.max(0, totalRows - startRowIdx);

    // Build header + controls strip once or update cleanly when not typing in focused textarea
    if (focusedCellKey) {
      // Keep active textarea intact; sync non-focused fields only
      const textareas = container.querySelectorAll<HTMLTextAreaElement>(
        "textarea[data-cell-key]",
      );
      textareas.forEach((ta) => {
        const key = ta.getAttribute("data-cell-key");
        if (!key || key === focusedCellKey) return;
        const [rStr, cStr] = key.split(":");
        const r = Number(rStr);
        const c = Number(cStr);
        if (
          !Number.isNaN(r) &&
          !Number.isNaN(c) &&
          r < node.childCount &&
          c < node.child(r).childCount
        ) {
          const nextVal = serializeCellParagraphText(node.child(r).child(c));
          if (ta.value !== nextVal) ta.value = nextVal;
        }
      });
      return;
    }

    container.innerHTML = "";

    const bar = document.createElement("div");
    bar.className = "kanso-table-cards-bar";

    const meta = document.createElement("span");
    meta.className = "kanso-table-cards-meta";
    meta.textContent = `${bodyRowCount} ${bodyRowCount === 1 ? "row" : "rows"} · ${colCount} cols`;
    bar.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "kanso-table-cards-actions";

    if (this.view?.editable) {
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "kanso-table-cards-btn";
      addBtn.textContent = "+ Row";
      addBtn.addEventListener("click", () => this.appendBodyRowFromCards());
      actions.appendChild(addBtn);
    }

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "kanso-table-cards-btn kanso-table-cards-btn-primary";
    backBtn.textContent = "Table view";
    backBtn.addEventListener("click", () =>
      this.updateTableAttrs({ viewMode: "table" }),
    );
    actions.appendChild(backBtn);

    bar.appendChild(actions);
    container.appendChild(bar);

    if (bodyRowCount === 0) {
      const empty = document.createElement("div");
      empty.className = "kanso-table-cards-empty";
      empty.textContent = "No data rows yet. Tap + Row to add one.";
      container.appendChild(empty);
      return;
    }

    const list = document.createElement("div");
    list.className = "kanso-table-cards-list";

    for (let r = startRowIdx; r < totalRows; r += 1) {
      const rowNode = node.child(r);
      const card = document.createElement("div");
      card.className = "kanso-table-card";

      const cardHead = document.createElement("div");
      cardHead.className = "kanso-table-card-head";

      const rowBadge = document.createElement("span");
      rowBadge.className = "kanso-table-card-index";
      rowBadge.textContent = `Row ${r - startRowIdx + 1}`;
      cardHead.appendChild(rowBadge);

      if (this.view?.editable && bodyRowCount > 1) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "kanso-table-card-delete";
        delBtn.textContent = "Remove";
        delBtn.addEventListener("click", () => this.deleteBodyRowFromCards(r));
        cardHead.appendChild(delBtn);
      }

      card.appendChild(cardHead);

      const fields = document.createElement("div");
      fields.className = "kanso-table-card-fields";

      for (let c = 0; c < rowNode.childCount; c += 1) {
        const cellNode = rowNode.child(c);
        const field = document.createElement("div");
        field.className = "kanso-table-card-field";

        const label = document.createElement("label");
        label.className = "kanso-table-card-label";
        label.textContent = colLabels[c] ?? `Column ${c + 1}`;
        field.appendChild(label);

        const textarea = document.createElement("textarea");
        textarea.rows = 1;
        textarea.className = "kanso-table-card-input";
        textarea.setAttribute("data-cell-key", `${r}:${c}`);
        textarea.value = serializeCellParagraphText(cellNode);
        textarea.readOnly = !this.view?.editable;
        textarea.placeholder = "Empty";

        const autoResize = () => {
          textarea.style.height = "auto";
          textarea.style.height = `${textarea.scrollHeight}px`;
        };
        textarea.addEventListener("input", () => {
          autoResize();
          this.updateCellFromCardInput(r, c, textarea.value);
        });

        field.appendChild(textarea);
        fields.appendChild(field);
        if (typeof window !== "undefined") {
          window.requestAnimationFrame(autoResize);
        }
      }

      card.appendChild(fields);
      list.appendChild(card);
    }

    container.appendChild(list);
  }

  private syncNodeState(node: PMNode) {
    const colCount = getTableColumnCount(node);
    this.cellMinWidth = getEffectiveCellMinWidth(node, 64);

    this.dom.setAttribute("data-col-count", String(colCount));
    if (colCount >= WIDE_TABLE_COL_THRESHOLD) {
      this.dom.setAttribute("data-wide-table", "true");
    } else {
      this.dom.removeAttribute("data-wide-table");
    }
    if (colCount >= BREAKOUT_TABLE_COL_THRESHOLD) {
      this.dom.setAttribute("data-breakout-table", "true");
    } else {
      this.dom.removeAttribute("data-breakout-table");
    }

    if (node.attrs?.freezeFirstCol) {
      this.dom.setAttribute("data-freeze-first-col", "true");
    } else {
      this.dom.removeAttribute("data-freeze-first-col");
    }

    const cellMode: TableCellMode =
      node.attrs?.cellMode === "truncate" ? "truncate" : "wrap";
    this.dom.setAttribute("data-cell-mode", cellMode);

    const viewMode: TableViewMode =
      node.attrs?.viewMode === "cards" ? "cards" : "table";
    this.dom.setAttribute("data-view-mode", viewMode);
    this.dom.setAttribute(
      "data-editable",
      this.view?.editable ? "true" : "false",
    );

    if (viewMode === "cards") {
      this.renderRowCards(node);
    }
  }

  update(node: PMNode): boolean {
    if (!node.sameMarkup(this.node)) return false;
    this.node = node;
    this.cellMinWidth = getEffectiveCellMinWidth(node, 64);
    updateColumns(node, this.colgroup, this.table, this.cellMinWidth);
    this.syncNodeState(node);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        this.syncScrollFades();
        this.syncActiveCellGrip();
      });
    }
    return true;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    const target = mutation.target;
    if (
      this.cardsContainer.contains(target) ||
      this.addRowStrip.contains(target) ||
      this.addColStrip.contains(target) ||
      this.cellGripBtn.contains(target)
    ) {
      return true;
    }
    return super.ignoreMutation(mutation);
  }

  destroy() {
    this.scrollWrap.removeEventListener("scroll", this.onScrollBound);
    if (typeof document !== "undefined") {
      document.removeEventListener(
        "selectionchange",
        this.onSelectionChangeBound,
      );
    }
    if (this.scrollFadeRafId && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.scrollFadeRafId);
      this.scrollFadeRafId = 0;
    }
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
      viewMode: {
        default: "table" as TableViewMode,
        parseHTML: (el) =>
          el.getAttribute("data-view-mode") === "cards" ? "cards" : "table",
        renderHTML: (attrs) =>
          attrs.viewMode === "cards" ? { "data-view-mode": "cards" } : {},
      },
    };
  },

  renderHTML({ node, HTMLAttributes }) {
    const result = this.parent?.({ node, HTMLAttributes });
    return result ?? ["table", mergeAttributes(HTMLAttributes), ["tbody", 0]];
  },
});
