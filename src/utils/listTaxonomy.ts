import type { ListItem } from '../types';

export function getListItemProvider(item: Pick<ListItem, 'provider' | 'subtitle'>): string {
  return (item.provider ?? item.subtitle ?? '').trim();
}

export function getListItemPlatform(item: Pick<ListItem, 'platform'>): string {
  return (item.platform ?? '').trim();
}

export function getListItemTopics(item: Pick<ListItem, 'topics'>): string[] {
  return Array.isArray(item.topics)
    ? item.topics.map((t) => t.trim()).filter(Boolean)
    : [];
}

export function getListItemTags(item: Pick<ListItem, 'tags'>): string[] {
  return Array.isArray(item.tags)
    ? item.tags.map((t) => t.trim()).filter(Boolean)
    : [];
}

export function normalizeTaxonomyValue(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ');
}

export interface TaxonomyDirectoryEntry {
  key: string; // normalized lowercase key
  label: string; // display casing
  count: number;
}

export function buildProviderDirectory(items: ListItem[]): TaxonomyDirectoryEntry[] {
  const map = new Map<string, TaxonomyDirectoryEntry>();
  for (const item of items) {
    const provider = getListItemProvider(item);
    if (!provider) continue;
    const key = provider.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { key, label: provider, count: 1 });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
}

export function buildPlatformDirectory(items: ListItem[]): TaxonomyDirectoryEntry[] {
  const map = new Map<string, TaxonomyDirectoryEntry>();
  for (const item of items) {
    const platform = getListItemPlatform(item);
    if (!platform) continue;
    const key = platform.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { key, label: platform, count: 1 });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
}

export function buildTopicsDirectory(items: ListItem[]): TaxonomyDirectoryEntry[] {
  const map = new Map<string, TaxonomyDirectoryEntry>();
  for (const item of items) {
    const seen = new Set<string>();
    for (const raw of getListItemTopics(item)) {
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { key, label: raw, count: 1 });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
}

export function buildTagsDirectory(items: ListItem[]): TaxonomyDirectoryEntry[] {
  const map = new Map<string, TaxonomyDirectoryEntry>();
  for (const item of items) {
    const seen = new Set<string>();
    for (const raw of getListItemTags(item)) {
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { key, label: raw, count: 1 });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
}

export function deduplicateTaxonomy(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const cleaned = normalizeTaxonomyValue(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}
