import React, { useMemo } from 'react';
import { common, createLowlight } from 'lowlight';
import { useEditorWikiLinks } from '../context/EditorWikiLinkContext';

const lowlight = createLowlight(common);

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  jsx: 'javascript',
  tsx: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  yml: 'yaml',
  md: 'markdown',
  cs: 'csharp',
  'c#': 'csharp',
  'c++': 'cpp',
};

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHast(node: HastNode): string {
  if (node.type === 'text') {
    return escapeHtml(node.value || '');
  }
  if (node.type === 'element' && node.tagName) {
    const cls = node.properties?.className?.join(' ');
    const attr = cls ? ` class="${escapeHtml(cls)}"` : '';
    const inner = (node.children || []).map(renderHast).join('');
    return `<${node.tagName}${attr}>${inner}</${node.tagName}>`;
  }
  if (node.children) {
    return node.children.map(renderHast).join('');
  }
  return '';
}

function highlightCode(code: string, lang?: string | null): string {
  const rawLang = (lang || '').trim().toLowerCase();
  if (!rawLang || rawLang === 'plaintext' || rawLang === 'text' || rawLang === 'plain') {
    return escapeHtml(code);
  }
  const resolved = LANGUAGE_ALIASES[rawLang] || rawLang;
  try {
    if (lowlight.registered(resolved)) {
      const tree = lowlight.highlight(resolved, code) as unknown as HastNode;
      return renderHast(tree);
    }
    const auto = lowlight.highlightAuto(code) as unknown as HastNode;
    return renderHast(auto);
  } catch {
    return escapeHtml(code);
  }
}

function sanitizeTableStyle(rawStyle: string, tagName: string): string {
  const safeDecls: string[] = [];
  const decls = rawStyle.split(';');
  for (const decl of decls) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim().toLowerCase();
    if (!val || /url\(|expression\(|javascript:/i.test(val)) continue;

    if ((tagName === 'th' || tagName === 'td') && prop === 'text-align') {
      if (val === 'left' || val === 'center' || val === 'right') {
        safeDecls.push(`text-align: ${val}`);
      }
    } else if (
      (tagName === 'table' || tagName === 'col') &&
      (prop === 'width' || prop === 'min-width')
    ) {
      if (/^\d+(?:\.\d+)?(px|%)$/.test(val)) {
        safeDecls.push(`${prop}: ${val}`);
      }
    }
  }
  return safeDecls.join('; ');
}

const RICH_HTML_CACHE_LIMIT = 400;
const richHtmlCache = new Map<string, { html: string; hasTable: boolean }>();

function processRichHtml(rawHtml: string): { html: string; hasTable: boolean } {
  if (!rawHtml || !rawHtml.trim()) return { html: '', hasTable: false };
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return { html: rawHtml, hasTable: /<table\b/i.test(rawHtml) };
  }

  const cached = richHtmlCache.get(rawHtml);
  if (cached) {
    richHtmlCache.delete(rawHtml);
    richHtmlCache.set(rawHtml, cached);
    return cached;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    // Strip dangerous tags and event handlers
    doc.querySelectorAll('script, style, iframe, object, embed, link').forEach((el) => el.remove());
    doc.querySelectorAll('*').forEach((el) => {
      const tag = el.tagName.toLowerCase();
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const trimmedHref = name === 'href' ? attr.value.trim().toLowerCase() : '';
        if (
          name.startsWith('on') ||
          (name === 'href' &&
            (trimmedHref.startsWith('javascript:') ||
              trimmedHref.startsWith('data:') ||
              trimmedHref.startsWith('vbscript:')))
        ) {
          el.removeAttribute(attr.name);
          continue;
        }
        if (name === 'style') {
          if (tag === 'table' || tag === 'col' || tag === 'th' || tag === 'td') {
            const safeStyle = sanitizeTableStyle(attr.value, tag);
            if (safeStyle) {
              el.setAttribute('style', safeStyle);
            } else {
              el.removeAttribute('style');
            }
          } else {
            el.removeAttribute('style');
          }
        }
      }

      if (tag === 'a') {
        const href = (el.getAttribute('href') || '').trim();
        if (/^#ts=\d+$/i.test(href)) {
          el.removeAttribute('target');
          el.removeAttribute('rel');
        } else if (href) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      }

      if ((tag === 'th' || tag === 'td') && !el.getAttribute('style')) {
        const legacyAlign = (el.getAttribute('align') || '').trim().toLowerCase();
        if (legacyAlign === 'left' || legacyAlign === 'center' || legacyAlign === 'right') {
          el.setAttribute('style', `text-align: ${legacyAlign}`);
        }
      }
    });

    // Ensure every table is wrapped for clean borders & horizontal overflow
    const tables = Array.from(doc.querySelectorAll('table'));
    tables.forEach((table) => {
      const parent = table.parentElement;
      const alreadyWrapped =
        parent &&
        (parent.classList.contains('tableWrapper') ||
          parent.classList.contains('kanso-table-wrap'));
      if (!alreadyWrapped && parent) {
        const wrapper = doc.createElement('div');
        wrapper.className = 'kanso-table-wrap';
        parent.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      }
    });

    // Highlight <pre><code> blocks with lowlight on display
    doc.querySelectorAll('pre').forEach((pre) => {
      const codeEl = pre.querySelector('code');
      if (!codeEl) return;
      const preLang = pre.getAttribute('data-language');
      const codeClass = codeEl.getAttribute('class') || '';
      const classMatch = codeClass.match(/language-([a-z0-9+#-]+)/i);
      const lang = preLang || classMatch?.[1] || 'plaintext';
      const rawCode = codeEl.textContent || '';
      codeEl.innerHTML = highlightCode(rawCode, lang);
      if (lang && lang !== 'plaintext') {
        pre.setAttribute('data-language', lang);
      }
    });

    // Render clean preview summaries & icons for custom Notion-like block nodes
    const CALLOUT_FALLBACK_ICONS: Record<string, string> = {
      note: '💡',
      tip: '🌿',
      important: '⚡',
      warn: '⚠️',
    };

    Array.from(doc.querySelectorAll('div[data-type="callout"]')).forEach((calloutEl) => {
      const tone = (calloutEl.getAttribute('data-tone') || 'note').trim();
      const icon =
        (calloutEl.getAttribute('data-icon') || '').trim() ||
        CALLOUT_FALLBACK_ICONS[tone] ||
        '💡';
      const bodyEl = doc.createElement('div');
      bodyEl.className = 'kanso-rich-callout-body';
      while (calloutEl.firstChild) {
        bodyEl.appendChild(calloutEl.firstChild);
      }
      const iconEl = doc.createElement('span');
      iconEl.className = 'kanso-rich-callout-icon';
      iconEl.setAttribute('aria-hidden', 'true');
      iconEl.textContent = icon;
      calloutEl.setAttribute('data-tone', tone);
      calloutEl.appendChild(iconEl);
      calloutEl.appendChild(bodyEl);
    });

    Array.from(doc.querySelectorAll('div[data-type="toggle"]'))
      .reverse()
      .forEach((toggleEl) => {
        const summary = (toggleEl.getAttribute('data-summary') || '').trim() || 'Toggle section';
        const isOpen = toggleEl.getAttribute('data-open') !== 'false';
        toggleEl.setAttribute('data-open', isOpen ? 'true' : 'false');

        const bodyEl = doc.createElement('div');
        bodyEl.className = 'kanso-rich-toggle-body';
        while (toggleEl.firstChild) {
          bodyEl.appendChild(toggleEl.firstChild);
        }

        const summaryEl = doc.createElement('div');
        summaryEl.className = 'kanso-rich-toggle-summary';

        const caretEl = doc.createElement('span');
        caretEl.className = 'kanso-rich-toggle-caret';
        caretEl.setAttribute('aria-hidden', 'true');
        caretEl.textContent = isOpen ? '▾' : '▸';

        const labelEl = doc.createElement('span');
        labelEl.textContent = summary;

        summaryEl.appendChild(caretEl);
        summaryEl.appendChild(labelEl);
        toggleEl.appendChild(summaryEl);
        toggleEl.appendChild(bodyEl);
      });

    doc.querySelectorAll('div[data-type="bookmark"]').forEach((bookmarkEl) => {
      const rawUrl = (bookmarkEl.getAttribute('data-url') || '').trim();
      const rawTitle = (bookmarkEl.getAttribute('data-title') || '').trim();
      const rawDesc = (bookmarkEl.getAttribute('data-description') || '').trim();
      let domain = rawUrl;
      try {
        if (rawUrl) domain = new URL(rawUrl).hostname.replace(/^www\./, '');
      } catch {
        // Keep raw URL string
      }
      bookmarkEl.className = 'kanso-rich-bookmark-card';
      bookmarkEl.textContent = '';
      const titleEl = doc.createElement('div');
      titleEl.className = 'kanso-rich-bookmark-title';
      titleEl.textContent = rawTitle || domain || 'Web Bookmark';
      bookmarkEl.appendChild(titleEl);
      if (rawDesc) {
        const descEl = doc.createElement('div');
        descEl.textContent = rawDesc;
        bookmarkEl.appendChild(descEl);
      }
      if (domain) {
        const domainEl = doc.createElement('div');
        domainEl.className = 'kanso-rich-bookmark-domain';
        domainEl.textContent = domain;
        bookmarkEl.appendChild(domainEl);
      }
    });

    doc.querySelectorAll('div[data-sub-page-block]').forEach((subPageEl) => {
      const title = (subPageEl.getAttribute('data-note-title') || '').trim() || 'Untitled Note';
      subPageEl.className = 'kanso-rich-subpage-block';
      subPageEl.textContent = '';
      const labelEl = doc.createElement('span');
      labelEl.textContent = `📄 ${title}`;
      subPageEl.appendChild(labelEl);
    });

    doc.querySelectorAll('div[data-type="image-embed"]').forEach((imgEmbedEl) => {
      const caption = (imgEmbedEl.getAttribute('data-caption') || '').trim();
      const src = (imgEmbedEl.getAttribute('data-src') || '').trim();
      imgEmbedEl.className = 'kanso-rich-image-chip';
      imgEmbedEl.textContent = caption
        ? `Image: ${caption}`
        : src && !src.startsWith('kanso-note-img://')
          ? 'Embedded image'
          : 'Attached image';
    });

    // Guard against unresolvable local kanso-note-img:// img tags in static HTML previews
    doc.querySelectorAll('img').forEach((imgEl) => {
      const src = (imgEl.getAttribute('src') || '').trim();
      if (src.startsWith('kanso-note-img://')) {
        imgEl.remove();
      } else {
        imgEl.setAttribute('referrerpolicy', 'no-referrer');
      }
    });

    const result = {
      html: doc.body.innerHTML,
      hasTable: tables.length > 0,
    };
    if (richHtmlCache.size >= RICH_HTML_CACHE_LIMIT) {
      const oldest = richHtmlCache.keys().next().value;
      if (oldest !== undefined) richHtmlCache.delete(oldest);
    }
    richHtmlCache.set(rawHtml, result);
    return result;
  } catch {
    return { html: rawHtml, hasTable: /<table\b/i.test(rawHtml) };
  }
}

interface RichContentProps {
  html: string;
  className?: string;
  fade?: boolean;
  onTimestampClick?: (seconds: number) => void;
}

export const RichContent: React.FC<RichContentProps> = React.memo(({
  html,
  className = '',
  fade = false,
  onTimestampClick,
}) => {
  const wikiCtx = useEditorWikiLinks();
  const { html: processed, hasTable } = useMemo(() => processRichHtml(html), [html]);
  if (!processed) return null;

  return (
    <div
      className={`kanso-rich-content text-sm leading-relaxed ${fade ? 'kanso-card-fade' : ''} ${
        hasTable ? 'kanso-rich-has-table' : ''
      } ${className}`}
      style={{ color: 'var(--text-secondary)' }}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (!fade) {
          const wikiEl = target?.closest('span[data-wiki-link]') as HTMLElement | null;
          if (wikiEl && wikiCtx) {
            e.preventDefault();
            e.stopPropagation();
            const noteId = wikiEl.getAttribute('data-note-id') || '';
            const rawAttr = wikiEl.getAttribute('data-note-title') || '';
            const textTitle = (wikiEl.textContent || '').replace(/^\[\[|\]\]$/g, '').trim();
            wikiCtx.onOpenNote(noteId, rawAttr || textTitle, {
              newTab: e.ctrlKey || e.metaKey,
            });
            return;
          }
          const mentionEl = target?.closest('span[data-page-mention]') as HTMLElement | null;
          if (mentionEl && wikiCtx) {
            e.preventDefault();
            e.stopPropagation();
            const noteId = mentionEl.getAttribute('data-note-id') || '';
            const rawAttr = mentionEl.getAttribute('data-note-title') || '';
            const textTitle = (mentionEl.textContent || '').replace(/^@/, '').trim();
            wikiCtx.onOpenNote(noteId, rawAttr || textTitle, {
              newTab: e.ctrlKey || e.metaKey,
            });
            return;
          }
          const subPageEl = target?.closest('div[data-sub-page-block]') as HTMLElement | null;
          if (subPageEl && wikiCtx) {
            e.preventDefault();
            e.stopPropagation();
            const noteId = subPageEl.getAttribute('data-note-id') || '';
            const rawAttr = subPageEl.getAttribute('data-note-title') || 'Untitled Note';
            wikiCtx.onOpenNote(noteId, rawAttr, {
              newTab: e.ctrlKey || e.metaKey,
            });
            return;
          }
          const toggleSummary = target?.closest('.kanso-rich-toggle-summary') as HTMLElement | null;
          if (toggleSummary) {
            const toggleEl = toggleSummary.closest('div[data-type="toggle"]') as HTMLElement | null;
            if (toggleEl) {
              e.preventDefault();
              e.stopPropagation();
              const currentlyOpen = toggleEl.getAttribute('data-open') !== 'false';
              const nextOpen = !currentlyOpen;
              toggleEl.setAttribute('data-open', nextOpen ? 'true' : 'false');
              const caret = toggleSummary.querySelector('.kanso-rich-toggle-caret');
              if (caret) {
                caret.textContent = nextOpen ? '▾' : '▸';
              }
              return;
            }
          }
        }
        const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
        const href = anchor?.getAttribute('href')?.trim() || '';
        const match = href.match(/^#ts=(\d+)$/i);
        if (match) {
          e.preventDefault();
          if (onTimestampClick) {
            e.stopPropagation();
            onTimestampClick(Number(match[1]));
          }
        }
      }}
      dangerouslySetInnerHTML={{ __html: processed }}
    />
  );
});
