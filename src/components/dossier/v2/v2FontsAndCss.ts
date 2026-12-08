export interface ResumeV2FontOption {
  family: string;
  label: string;
  category: "sans" | "serif" | "mono";
  preloaded?: boolean;
  googleSpec?: string;
}

export const RESUME_V2_FONTS: ResumeV2FontOption[] = [
  { family: "Inter", label: "Inter", category: "sans", preloaded: true },
  {
    family: "Plus Jakarta Sans",
    label: "Plus Jakarta Sans",
    category: "sans",
    preloaded: true,
  },
  { family: "DM Sans", label: "DM Sans", category: "sans", preloaded: true },
  {
    family: "IBM Plex Sans",
    label: "IBM Plex Sans",
    category: "sans",
    preloaded: true,
  },
  { family: "Manrope", label: "Manrope", category: "sans", preloaded: true },
  {
    family: "Public Sans",
    label: "Public Sans",
    category: "sans",
    preloaded: true,
  },
  {
    family: "Nunito Sans",
    label: "Nunito Sans",
    category: "sans",
    preloaded: true,
  },
  {
    family: "Be Vietnam Pro",
    label: "Be Vietnam Pro",
    category: "sans",
    preloaded: true,
  },
  {
    family: "Roboto",
    label: "Roboto",
    category: "sans",
    googleSpec: "Roboto:ital,wght@0,400;0,500;0,700;1,400",
  },
  {
    family: "Open Sans",
    label: "Open Sans",
    category: "sans",
    googleSpec: "Open+Sans:ital,wght@0,400;0,600;0,700;1,400",
  },
  {
    family: "Lato",
    label: "Lato",
    category: "sans",
    googleSpec: "Lato:ital,wght@0,400;0,700;1,400",
  },
  {
    family: "Work Sans",
    label: "Work Sans",
    category: "sans",
    googleSpec: "Work+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    family: "Montserrat",
    label: "Montserrat",
    category: "sans",
    googleSpec: "Montserrat:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    family: "Source Serif 4",
    label: "Source Serif 4",
    category: "serif",
    preloaded: true,
  },
  { family: "Lora", label: "Lora", category: "serif", preloaded: true },
  {
    family: "Newsreader",
    label: "Newsreader",
    category: "serif",
    preloaded: true,
  },
  { family: "Literata", label: "Literata", category: "serif", preloaded: true },
  {
    family: "Merriweather",
    label: "Merriweather",
    category: "serif",
    googleSpec: "Merriweather:ital,wght@0,400;0,700;1,400",
  },
  {
    family: "PT Serif",
    label: "PT Serif",
    category: "serif",
    googleSpec: "PT+Serif:ital,wght@0,400;0,700;1,400",
  },
  {
    family: "Playfair Display",
    label: "Playfair Display",
    category: "serif",
    googleSpec: "Playfair+Display:ital,wght@0,400;0,600;0,700;1,400",
  },
  {
    family: "IBM Plex Mono",
    label: "IBM Plex Mono",
    category: "mono",
    preloaded: true,
  },
];

const loadedFontFamilies = new Set<string>();

export function ensureGoogleFontLoaded(family: string): void {
  if (typeof document === "undefined") return;
  const opt = RESUME_V2_FONTS.find(
    (f) => f.family.toLowerCase() === family.toLowerCase(),
  );
  if (!opt || opt.preloaded || !opt.googleSpec) return;
  if (loadedFontFamilies.has(opt.family)) return;
  const existing = document.querySelector(
    `link[data-kanso-v2-font="${CSS.escape(opt.family)}"]`,
  );
  if (existing) {
    loadedFontFamilies.add(opt.family);
    return;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${opt.googleSpec}&display=swap`;
  link.setAttribute("data-kanso-v2-font", opt.family);
  document.head.appendChild(link);
  loadedFontFamilies.add(opt.family);
}

export function getFontCssStack(family: string): string {
  const opt = RESUME_V2_FONTS.find(
    (f) => f.family.toLowerCase() === family.toLowerCase(),
  );
  if (opt?.category === "serif") {
    return `'${opt.family}', Georgia, 'Times New Roman', serif`;
  }
  if (opt?.category === "mono") {
    return `'${opt.family}', ui-monospace, SFMono-Regular, monospace`;
  }
  return `'${family}', 'Inter', system-ui, -apple-system, sans-serif`;
}

const ALLOWED_HTML_TAGS = new Set([
  "P",
  "BR",
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "S",
  "STRIKE",
  "UL",
  "OL",
  "LI",
  "A",
  "SPAN",
  "CODE",
]);

/**
 * Sanitizes TipTap HTML output before rendering directly onto the resume artboard.
 */
export function sanitizeResumeHtml(rawHtml?: string): string {
  if (!rawHtml || !rawHtml.trim()) return "";
  if (typeof DOMParser === "undefined") {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, "text/html");
    const walk = (node: Node) => {
      const children = Array.from(node.childNodes);
      for (const child of children) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          const el = child as HTMLElement;
          if (
            el.tagName === "SCRIPT" ||
            el.tagName === "STYLE" ||
            el.tagName === "IFRAME" ||
            el.tagName === "OBJECT" ||
            el.tagName === "EMBED"
          ) {
            el.remove();
            continue;
          }
          walk(el);
          if (!ALLOWED_HTML_TAGS.has(el.tagName)) {
            const frag = doc.createDocumentFragment();
            while (el.firstChild) frag.appendChild(el.firstChild);
            el.replaceWith(frag);
            continue;
          }
          // Strip unsafe attributes
          for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            if (el.tagName === "A" && (name === "href" || name === "target" || name === "rel")) {
              if (name === "href") {
                const val = attr.value.trim();
                if (!/^(https?:|mailto:|tel:|#)/i.test(val)) {
                  el.removeAttribute("href");
                }
              }
              continue;
            }
            el.removeAttribute(attr.name);
          }
          if (el.tagName === "A") {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          }
        }
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  } catch {
    return "";
  }
}

export function htmlToPlainText(html: string): string {
  if (!html) return "";
  if (typeof DOMParser === "undefined") {
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: string[] = [];
  doc.body.querySelectorAll("p, li").forEach((el) => {
    const txt = (el.textContent || "").trim();
    if (txt) blocks.push(txt);
  });
  if (blocks.length > 0) return blocks.join("\n");
  return (doc.body.textContent || "").trim();
}

export function plainTextToHtml(text: string): string {
  const trimmed = (text || "").trim();
  if (!trimmed) return "";
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  return trimmed
    .split(/\n+/)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

/**
 * Safely scopes user-authored CSS rules exclusively under `.resume-artboard[data-resume-id="<id>"]`
 * so custom styles never leak into the Kanso workspace UI.
 */
export function scopeCustomCss(rawCss: string, resumeId: string): string {
  if (!rawCss || !rawCss.trim()) return "";
  const safeId = resumeId.replace(/[^a-zA-Z0-9_-]/g, "");
  const scopePrefix = `.resume-artboard[data-resume-id="${safeId}"]`;

  // Strip potentially dangerous directives
  const cleaned = rawCss
    .replace(/@import[^;]*;/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "");

  // Rewrite simple selector blocks: `selector { body }` -> `${scopePrefix} selector { body }`
  return cleaned.replace(
    /([^{}@]+)\{([^{}]*)\}/g,
    (_match, selectorRaw: string, body: string) => {
      const selectors = selectorRaw
        .split(",")
        .map((sel) => sel.trim())
        .filter(Boolean)
        .map((sel) => {
          if (sel.startsWith(scopePrefix)) return sel;
          if (sel === ":root" || sel === "body" || sel === ".resume-artboard") {
            return scopePrefix;
          }
          return `${scopePrefix} ${sel}`;
        });
      if (selectors.length === 0) return "";
      return `${selectors.join(", ")} { ${body} }`;
    },
  );
}

export const RESUME_V2_THEME_SWATCHES = [
  "#1e3a8a",
  "#0f766e",
  "#111827",
  "#4338ca",
  "#be123c",
  "#b45309",
  "#0369a1",
  "#334155",
];
