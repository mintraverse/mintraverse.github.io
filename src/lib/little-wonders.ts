/**
 * Little Wonders data: types and helpers.
 * The manifest (src/content/little-wonders.json) is written by Mission Control.
 * Never edit it by hand.
 */
import manifest from '../content/little-wonders.json';

export interface Wonder {
  id: string; // WONDER-0001 (back-office only: never shown, never used for order)
  image: string; // assets/wonders/wonder-0001.webp, square
  thumbnail: string; // assets/wonders/thumbs/wonder-0001.webp, square
  size: number; // px, full image edge
  thumbSize: number;
  palette: string[]; // #RRGGBB from the square crop, most dominant first
  visible: boolean; // eligible for the room (/little-wonders/)
  quietCorner: boolean; // eligible for quiet corner (page not built yet)
  crop: { x: number; y: number; size: number }; // 0..1 of the original, for re-cropping later
  addedAt: string;
}

export interface WonderManifest {
  schemaVersion: number;
  nextId: number;
  wonders: Wonder[];
}

const data = manifest as WonderManifest;
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const url = (p: string) => `${base}/${p.replace(/^\//, '')}`;

/** Wonders eligible for quiet corner (for the future page; each destination shows only its own). */
export const quietCornerWonders = () => data.wonders.filter((w) => w.quietCorner);

/** What the public room gets: room-eligible wonders only, and nothing it does not need (no ids, no order). */
export function roomData() {
  return data.wonders
    .filter((w) => w.visible)
    .map((w) => ({ full: url(w.image), thumb: url(w.thumbnail), palette: w.palette.slice(0, 3) }));
}
