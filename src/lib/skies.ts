/**
 * Sky Archive data: types and helpers.
 * The manifest (src/content/skies.json) is written by Mission Control.
 * Never edit it by hand: add, edit and delete skies there.
 */
import manifest from '../content/skies.json';

export interface SkyTag {
  id: string;
  label: string;
}

/** Epoch = a chapter of time. Each sky belongs to exactly one. */
export interface Epoch {
  code: string; // EP00
  title: string;
  description: string;
  year: number | null;
  nextSeq: number;
}

export interface Sky {
  id: string; // SKY-0001 (internal, also the file name; never changes)
  epoch: string; // EP00
  epochSeq: number; // running number inside the epoch → display id SKY-EP00-0001
  image: string; // assets/skies/sky-0001.webp (relative to the site root)
  thumbnail: string;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  captureDate: string | null; // YYYY-MM-DD
  captureTime: string | null; // HH:MM
  tags: string[]; // tag ids
  note: string;
  palette: string[]; // #RRGGBB, most dominant first
  includeInRandomSky: boolean;
  includeInQuietCorner: boolean;
  includeInDailySky: boolean;
  addedAt: string; // ISO timestamp
}

export interface SkyManifest {
  schemaVersion: number;
  nextId: number;
  defaultEpoch: string;
  epochs: Epoch[];
  tags: SkyTag[];
  skies: Sky[];
}

const data = manifest as SkyManifest;

/** Newest capture first; undated skies after dated ones, newest added first. */
function sortKey(s: Sky) {
  return `${s.captureDate ?? '0000-00-00'}T${s.captureTime ?? '00:00'}|${s.addedAt}`;
}

export const skies: Sky[] = [...data.skies].sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
export const tags: SkyTag[] = data.tags;
export const epochs: Epoch[] = data.epochs;

export const displayId = (s: Sky) => `SKY-${s.epoch}-${String(s.epochSeq).padStart(4, '0')}`;
export const epochLabel = (e: Epoch) => `EPOCH ${e.code.slice(2)}${e.year ? ` · ${e.year}` : ''}`;

/**
 * Collections, from the real data. This page is built from what is on GitHub, so an
 * epoch with at least one sky here is in orbit; an empty one awaits first light.
 */
export function collections() {
  return epochs.map((e) => {
    const count = skies.filter((s) => s.epoch === e.code).length;
    return { ...e, label: epochLabel(e), count, inOrbit: count > 0 };
  });
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const assetUrl = (path: string) => `${base}/${path.replace(/^\//, '')}`;

export const tagLabel = (id: string) => tags.find((t) => t.id === id)?.label ?? id.replace(/-/g, ' ');

/** Tags that are actually used, with counts, in the manifest's tag order. */
export function usedTags() {
  return tags
    .map((t) => ({ ...t, count: skies.filter((s) => s.tags.includes(t.id)).length }))
    .filter((t) => t.count > 0);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function formatDate(date: string | null) {
  if (!date) return null;
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const monthKey = (s: Sky) => (s.captureDate ? s.captureDate.slice(0, 7) : null);

export function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Timeline: years (newest first) → months with counts, plus undated count. */
export function timeline() {
  const counts = new Map<string, number>();
  let undated = 0;
  for (const s of skies) {
    const k = monthKey(s);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    else undated++;
  }
  const years = new Map<string, { key: string; month: string; count: number }[]>();
  for (const [key, count] of [...counts].sort((a, b) => b[0].localeCompare(a[0]))) {
    const y = key.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push({ key, month: MONTHS[Number(key.slice(5, 7)) - 1], count });
  }
  return { years: [...years].map(([year, months]) => ({ year, months })), undated };
}

/** Archive statistics, computed from the real data. */
export function stats() {
  const dated = skies.filter((s) => s.captureDate).map((s) => s.captureDate!) .sort();
  const months = new Set(skies.map(monthKey).filter(Boolean));
  return {
    total: skies.length,
    tags: usedTags().length,
    months: months.size,
    first: dated[0] ?? null,
    latest: dated[dated.length - 1] ?? null,
    colors: skies.reduce((n, s) => n + s.palette.length, 0),
  };
}
