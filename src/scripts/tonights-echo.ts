/**
 * tonight's echo ✦ — the universe picks one night a day. Deterministic, so a static site needs no
 * backend: the same day + the same published memories always give the same night.
 *
 * - The day turns at 00:00 Asia/Bangkok (no daylight saving there: always +07:00).
 * - Days are walked in cycles of n days. Each cycle is a seeded shuffle of all memories, so within a
 *   cycle no night repeats; where two cycles meet, the first pick is swapped if it would repeat the
 *   night before. So two days in a row never get the same night (when there are 2 or more).
 * - Only the selection is shuffled: the chamber itself stays in time order.
 */

const DAY_MS = 86_400_000;
const BANGKOK_OFFSET_MS = 7 * 3_600_000;

/** whole days since 1970-01-01 in Bangkok */
export const bangkokDay = (now = Date.now()) => Math.floor((now + BANGKOK_OFFSET_MS) / DAY_MS);

/** small, stable string hash (FNV-1a), as the daily sky uses */
function hash(str: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** seeded PRNG (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the shuffled order of one cycle: depends only on the ids and the cycle number */
function cycleOrder(ids: string[], cycle: number): string[] {
  const order = [...ids];
  const rand = rng(hash(`${ids.join('|')}#${cycle}`));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function pickRaw(ids: string[], day: number): string {
  const n = ids.length;
  const cycle = Math.floor(day / n);
  const pos = day - cycle * n;
  const order = cycleOrder(ids, cycle);
  if (cycle > 0 || day > 0) {
    // the seam between two cycles: never the same night as yesterday
    const prevOrder = cycleOrder(ids, cycle - 1);
    if (order[0] === prevOrder[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  }
  return order[pos];
}

/** the id of tonight's echo, or null when there is nothing to choose from */
export function tonightsEcho(ids: string[], day = bangkokDay()): string | null {
  const pool = [...new Set(ids)].sort();
  if (!pool.length) return null;
  if (pool.length === 1) return pool[0];
  // two nights simply take turns (a seam swap would touch the last slot too)
  if (pool.length === 2) return pool[(day + (hash(pool.join('|')) & 1)) % 2];
  return pickRaw(pool, day); // n ≥ 3: the seam swap only touches slots 0 and 1, never the last
}
