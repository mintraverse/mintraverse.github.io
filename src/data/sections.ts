/**
 * The map of the universe.
 * Add, rename or reorder a section here and every card,
 * placeholder page and nav entry follows.
 */

export type SectionStatus = 'live' | 'coming-soon';

export type GlyphName = 'origin' | 'sky' | 'wonder' | 'wave' | 'orbit' | 'code' | 'film-camera' | 'moon';

export interface Section {
  /** URL slug, e.g. /sky-archive */
  slug: string;
  /** two-digit card number (its own sequence, separate from the // 01–03 page section labels) */
  index: string;
  title: string;
  /** one short line under the title */
  kicker: string;
  /** what lives here, a sentence or two. A line break (\n) is kept on the destination card */
  description: string;
  /** the destination card's own text, when it differs from the room's description */
  cardDescription?: string;
  /** optional signature phrase, lowercase, shown in the poetic face */
  signature?: string;
  /** poetic line under the destination deck on origin */
  deckLine: string;
  glyph: GlyphName;
  status: SectionStatus;
}

export const origin: Section = {
  slug: '',
  deckLine: 'where it all begins.',
  index: '01',
  title: 'Origin',
  kicker: 'where it all begins',
  description: 'The front door of this little universe.',
  glyph: 'origin',
  status: 'live',
};

export const destinations: Section[] = [
  {
    slug: 'sky-archive',
    deckLine: 'turning pale into pastel, one\u00a0sky\u00a0at\u00a0a\u00a0time.', // the last phrase stays whole when it wraps,
    index: '01',
    title: 'Sky Archive',
    kicker: 'photographs of the sky',
    description: 'Clouds, dusk, moonrise.\nSkies collected from wherever I happened to look up.',
    signature: 'turning pale into pastel, one sky at a time.',
    glyph: 'sky',
    status: 'live',
  },
  {
    slug: 'little-wonders',
    deckLine: 'the extraordinary in the ordinary.',
    index: '02',
    title: 'Little Wonders',
    kicker: 'tiny joys',
    description: 'Things that made me smile\nfor no particular reason.\nMaybe you will, too.',
    signature: 'the extraordinary in the ordinary.',
    glyph: 'wonder',
    status: 'live',
  },
  {
    slug: 'soundwaves',
    deckLine: 'some feelings travel better through sound.',
    index: '03',
    title: 'Soundwaves',
    kicker: 'music & memories',
    description: 'Songs on repeat, nights\nin the crowd, and memories\nthat still sound like music.',
    signature: 'some feelings travel better through sound.',
    glyph: 'wave',
    status: 'live',
  },
  {
    slug: 'the-observatory',
    deckLine: 'the more we know, the more we wonder.',
    index: '04',
    title: 'The Observatory',
    kicker: 'astronomy & science',
    description: 'Notes from looking further: stars, orbits, and the science of how it all works.',
    cardDescription: 'A tiny speck of stardust with infinite curiosity.',
    glyph: 'orbit',
    status: 'coming-soon',
  },
  {
    slug: 'light-and-grain',
    deckLine: 'a perfectionist off duty.',
    index: '05',
    title: 'Light & Grain',
    kicker: 'life on film',
    description: "Places I've been, light I've kept,\nand the rest I left to the film.",
    signature: 'a perfectionist off duty.',
    glyph: 'film-camera',
    status: 'coming-soon',
  },
  {
    slug: 'quiet-corner',
    deckLine: 'even the universe takes a breath.',
    index: '06',
    title: 'Quiet Corner',
    kicker: 'a place to breathe',
    description: 'A soft, comforting little space for when the world is a bit too loud.',
    cardDescription: 'Just stay for a little while.',
    signature: 'even in an expanding universe, it’s okay to stay still for a while.',
    glyph: 'moon',
    status: 'coming-soon',
  },
];

/** The Lab, resting for now: not a destination, kept so it can come back. */
export const theLab: Section = {
  slug: 'the-lab',
  deckLine: 'built out of curiosity.',
  index: '05',
  title: 'The Lab',
  kicker: 'code & experiments',
  description: 'Personal projects, half-built ideas, and things I made to see if I could.',
  glyph: 'code',
  status: 'coming-soon',
};

export const allSections: Section[] = [origin, ...destinations];
