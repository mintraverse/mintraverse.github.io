/**
 * Destination Clearance: the one place that decides which rooms ask for clearance.
 *
 * - enabled: false        → every room opens freely (one switch for the whole universe)
 * - gatedIds: [...]        → remove an ID to open just that room
 *
 * IDs are the creative blueprint's fixed room numbers, not card positions: reordering the
 * destination deck never moves a gate. This is a playful door, not security: everything in
 * the static build is still public.
 */
import { destinations } from './sections';
import { site } from './site';

export const clearance = {
  enabled: true,
  gatedIds: ['02', '03', '04', '06'], // 01, the Sky Archive, and 05, Light & Grain, are open to everyone
  /** Sky Archive epochs whose card is a door that never opens; remove one to let its card filter the gallery */
  gatedEpochs: ['EP00'],
  /** sessionStorage key: the IDs cleared in this tab only */
  sessionKey: 'mintraverse.clearance.v1',
};

/** fixed room ID → the destination's real slug (from data/sections.ts) */
const ROOMS = {
  '01': 'sky-archive',
  '02': 'little-wonders',
  '03': 'soundwaves',
  '04': 'the-observatory',
  '05': 'light-and-grain',
  '06': 'quiet-corner',
} as const;

export interface ClearanceRoom {
  id: string;
  slug: string;
  /** lowercase, as the panel shows it */
  title: string;
  /** a label for the room, never a code */
  clr: string;
}

export const clearanceRooms: ClearanceRoom[] = Object.entries(ROOMS).map(([id, slug]) => ({
  id,
  slug,
  title: (destinations.find((d) => d.slug === slug)?.title ?? slug).toLowerCase(),
  clr: `CLR-${id}`,
}));

/** the public contact address already on the site (footer) */
export const keeperEmail = site.email;

/** the room a path belongs to (its own page or any page under it), after the base path and slashes */
export function clearanceRoomFor(pathname: string, base = import.meta.env.BASE_URL): ClearanceRoom | null {
  const b = base.replace(/\/+$/, '');
  let p = pathname;
  if (b && (p === b || p.startsWith(`${b}/`))) p = p.slice(b.length);
  const first = p.split('/').filter(Boolean)[0];
  return clearanceRooms.find((r) => r.slug === first) ?? null;
}

/** what the browser needs, as one small JSON blob */
export const clearanceClientConfig = () => ({
  enabled: clearance.enabled,
  gated: clearance.enabled ? clearance.gatedIds : [],
  key: clearance.sessionKey,
  base: import.meta.env.BASE_URL.replace(/\/+$/, ''),
  rooms: clearanceRooms,
  email: keeperEmail,
});
