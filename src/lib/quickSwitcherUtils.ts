export interface QuickSwitcherSearchHighlight {
  query: string;
  targetMatchIndex: number;
  targetSnippetText?: string;
  targetSnippetOrdinal?: number;
}

export interface MatchingSnippetItem {
  text: string;
  matchIndex: number;
  snippetOrdinal: number;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function extractParagraphsFromHtml(
  html: string,
  fallbackPreview?: string,
): string[] {
  if (html && html.trim()) {
    const withBreaks = html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|pre)>/gi, "\n");
    const stripped = decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, " "));
    const lines = stripped
      .split(/\n+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (lines.length > 0) return lines;
  }
  const preview = fallbackPreview?.trim();
  return preview ? [preview] : [];
}

export function findMatchingNoteSnippets(
  html: string,
  normalizedQuery: string,
  fallbackPreview?: string,
): MatchingSnippetItem[] {
  if (!normalizedQuery) return [];
  const paragraphs = extractParagraphsFromHtml(html, fallbackPreview);
  const matchingSnippets: MatchingSnippetItem[] = [];
  const seenSnippetCounts = new Map<string, number>();
  let runningMatchIndex = 0;

  for (const para of paragraphs) {
    const lowerPara = para.toLowerCase();
    let occCount = 0;
    let searchCursor = 0;
    while (searchCursor <= lowerPara.length - normalizedQuery.length) {
      const hit = lowerPara.indexOf(normalizedQuery, searchCursor);
      if (hit === -1) break;
      occCount += 1;
      searchCursor = hit + Math.max(1, normalizedQuery.length);
    }
    if (occCount > 0) {
      const snippetOrdinal = seenSnippetCounts.get(lowerPara) ?? 0;
      seenSnippetCounts.set(lowerPara, snippetOrdinal + 1);
      matchingSnippets.push({
        text: para,
        matchIndex: runningMatchIndex,
        snippetOrdinal,
      });
      runningMatchIndex += occCount;
    }
  }

  return matchingSnippets;
}

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

export function splitHighlightSegments(
  text: string,
  rawQuery: string,
): HighlightSegment[] {
  const q = rawQuery.trim();
  if (!q) return [{ text, highlighted: false }];
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQ, cursor);

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      segments.push({ text: text.slice(cursor, matchIdx), highlighted: false });
    }
    segments.push({
      text: text.slice(matchIdx, matchIdx + q.length),
      highlighted: true,
    });
    cursor = matchIdx + q.length;
    matchIdx = lowerText.indexOf(lowerQ, cursor);
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlighted: false });
  }

  return segments.length > 0 ? segments : [{ text, highlighted: false }];
}
