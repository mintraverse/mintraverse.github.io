/**
 * Light & Grain data. Mission Control works everything out (palette, order, matches); the room only shows it.
 *
 * build      src/content/light-and-grain.json + public/assets/light-and-grain/, written by Mission Control when Mintra prepares a release
 * astro dev  what was saved last in Mission Control, straight from the private vault, so a save can be seen before it is published
 *
 * Both have the same shape and come from the same code. Only page frontmatter imports the loader; it never reaches the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { LIGHT_STORE, SITE } from './light-and-grain-preview.mjs';

type Tones = Record<string, string>;
export interface LightTableData {
  palette: { name: string; tones: Tones }[];
  frames: { src: string; width: number; height: number; own: boolean; colours: Tones[]; match: number[]; alt: string }[];
}
interface Manifest {
  palette: { name: string; colour: string }[];
  frames: { image: string; width: number; height: number; own: boolean; colours: string[]; match: number[]; alt: string }[];
}

const read = (file: string): Manifest | null => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Manifest;
  } catch {
    return null; // nothing there yet: the first roll is still in the camera
  }
};

export function roomData(): LightTableData {
  const draft = import.meta.env.DEV ? read(path.join(LIGHT_STORE, 'table.json')) : null;
  const data = draft ?? read(path.join(SITE, 'src/content/light-and-grain.json')) ?? { palette: [], frames: [] };
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return {
    palette: data.palette.map((c) => ({ name: c.name, tones: { mintraverse: c.colour } })),
    frames: data.frames.map(({ image, colours, ...f }) => ({ ...f, src: `${base}/${image}`, colours: colours.map((c) => ({ mintraverse: c })) })),
  };
}
