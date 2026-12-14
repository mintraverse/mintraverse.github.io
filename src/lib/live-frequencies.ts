/**
 * Soundwaves · 02 live frequencies — the public shape of a concert memory (Phase 02A).
 *
 * The public site only ever reads `src/content/live-frequencies.json`, a GENERATED manifest
 * (like skies.json): one day Mission Control will write it from private master data in the vault,
 * with eligibility + a field whitelist. Until then the file does not exist, and the room shows its
 * empty state. Nothing here invents data. Dev-only preview memories live in `src/dev/` and are never
 * part of a production build.
 */

export interface LiveCover {
  src: string; // site-relative, e.g. "assets/live/live-0001.webp"
  width: number;
  height: number;
  palette?: string[]; // most dominant first: tints the halo around the memory
}

/** later: a short web clip chosen in Mission Control (Phase 02B+). Not used yet. */
export interface LiveEcho {
  src: string;
  seconds: number;
}

export interface LiveMemory {
  id: string; // stable, never reused (e.g. "LIVE-0001"); also orders tonight's echo
  title: string; // concert name
  artist?: string;
  date: string; // "yyyy-mm-dd" | "yyyy-mm" | "yyyy" | "" (unknown): the night itself, as precisely as remembered
  venue?: string;
  city?: string;
  cover?: LiveCover | null; // no cover → a quiet fallback light
  echo?: LiveEcho | null; // "listen to this echo" appears only when this exists AND the player exists
  revisit?: boolean; // "revisit this frequency ↗" appears only when the detail room exists
}

/** One night as mission control exports it (lib/live/export.mjs: whitelist, already sorted). */
export interface LiveNight {
  id: string;
  title: string;
  artists?: string[];
  venue?: string;
  city?: string;
  country?: string;
  date: { precision: 'day' | 'month' | 'year' | 'unknown'; value: string | null };
  sort: number[];
  nightColour?: string; // stored for later; the room does not use it yet
  signature?: string; // stored for later; the room does not show it yet
  note?: { text: string; writtenAt: string | null }; // the unheard note ♪ (public by choice); Revisit shows it later
}

export interface LiveManifest {
  schemaVersion: 1;
  draft?: true; // the dev-only draft preview
  nights: LiveNight[];
}

/** manifest → what the echo chamber needs. The order is mission control's (old left, new right). */
export function toMemories(manifest: LiveManifest | undefined | null): LiveMemory[] {
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.nights)) return [];
  return manifest.nights
    .filter((n) => n && n.id && n.title)
    .map((n) => ({
      id: n.id,
      title: n.title,
      artist: n.artists?.length ? n.artists.join(', ') : undefined,
      date: n.date?.precision === 'unknown' ? '' : (n.date?.value ?? ''),
      venue: n.venue,
      city: n.city,
      cover: null,
    }));
}
