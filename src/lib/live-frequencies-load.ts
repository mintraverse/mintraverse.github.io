/**
 * Server-side (build / dev) loading of mission control's generated Live Frequencies files.
 * Read from disk on every render, so the dev preview always shows the latest save
 * (an import or glob would be cached until the dev server restarts).
 * Only the page frontmatter imports this; it never reaches the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toMemories, type LiveManifest, type LiveMemory } from './live-frequencies';

/** the site root: next to this source file in dev (the dev server may run from another folder), the build's cwd otherwise */
const ROOT = [fileURLToPath(new URL('../../', import.meta.url)), process.cwd()].find((d) => fs.existsSync(path.join(d, 'astro.config.mjs'))) ?? process.cwd();

function read(rel: string): LiveManifest | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')) as LiveManifest;
  } catch {
    return null; // missing file → no memories (the empty state). No dummy fallback.
  }
}

/** the published nights (src/content/live-frequencies.json), oldest first */
export const loadLiveMemories = (): LiveMemory[] => toMemories(read('src/content/live-frequencies.json'));

/** DEV ONLY: every night's working copy, for /soundwaves?echo=draft. Never called in a build. */
export const loadDraftMemories = (): LiveMemory[] => toMemories(read('src/dev/live-frequencies.draft.json'));
