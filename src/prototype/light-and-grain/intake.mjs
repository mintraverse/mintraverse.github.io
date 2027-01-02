/**
 * PROTOTYPE · light & grain: from one folder of photographs to a light table.
 * Everything happens on this computer. Originals are only read; what the page shows are copies with
 * no metadata, kept outside both public/ and Git (lightandgrain/.preview).
 *
 * Drop photographs into lightandgrain/img-test and reload: no renaming, no folders, no tags.
 * Optional lightandgrain/overrides.json, by file name: { "x.jpg": { "edge": "own" | "film" } }
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { paletteOf, libraryOf, orderOf, matchOf, describe, tonesOf } from './colour.mjs';

const VERSION = 8; // bump when the analysis changes, so cached results are made again
const KINDS = /\.(jpe?g|png|webp|avif|tiff?|hei[cf])$/i;
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOM = path.resolve(HERE, '../../../../../lightandgrain');
export const COPIES = path.join(ROOM, '.preview');
/** mission control's TEST library (the real one is the room itself: /light-and-grain/) */
export const LIBRARY = path.resolve(ROOM, '../vault-test-light-and-grain/light-and-grain');

async function readable(file) {
  const bytes = await fs.readFile(file);
  if (!/\.hei[cf]$/i.test(file)) return { bytes, input: bytes };
  await fs.mkdir(COPIES, { recursive: true });
  const out = path.join(COPIES, `tmp-${crypto.randomUUID()}.jpg`);
  try {
    await promisify(execFile)('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', file, '--out', out]);
    return { bytes, input: await fs.readFile(out) };
  } finally {
    await fs.rm(out, { force: true });
  }
}

/** grey rows / columns of a small copy, to find what is film and what is picture */
async function edges(img) {
  const { data, info } = await img.clone().resize(300, 300, { fit: 'inside', withoutEnlargement: true }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: c } = info;
  const at = (x, y) => data[(y * w + x) * c];
  const line = (n, get) => {
    const v = Array.from({ length: n }, (_, i) => get(i)).sort((a, b) => a - b);
    return { mean: v.reduce((a, b) => a + b, 0) / n, high: v[Math.floor(n * 0.93)] };
  };
  const black = (l) => l.mean < 15 && l.high < 30;
  const cols = Array.from({ length: w }, (_, x) => black(line(h, (y) => at(x, y))));
  const rows = Array.from({ length: h }, (_, y) => black(line(w, (x) => at(x, y))));
  // the innermost black line within the outer fifth of each side: outside it is the scan, not the picture
  const inner = (list) => {
    const n = list.length, reach = Math.floor(n * 0.2);
    let a = 0, b = n;
    for (let i = 0; i < reach; i++) if (list[i]) a = i + 1;
    for (let i = n - 1; i >= n - reach; i--) if (list[i]) b = i;
    return [a / n, b / n];
  };
  // real sprocket holes: a regular row of dark runs, near the top and near the bottom
  const rail = (from, to) => {
    for (let y = Math.floor(h * from); y < h * to; y++) {
      const runs = [];
      for (let x = 0, s = -1; x <= w; x++) {
        const dark = x < w && at(x, y) < 38;
        if (dark && s < 0) s = x;
        if (!dark && s >= 0) { runs.push([s, x - s]); s = -1; }
      }
      const holes = runs.filter(([s, l]) => s > 0 && s + l < w && l > w * 0.02 && l < w * 0.085);
      if (holes.length < 5) continue;
      const steps = holes.slice(1).map(([s], i) => s - holes[i][0]).sort((a, b) => a - b), mid = steps[Math.floor(steps.length / 2)];
      if (steps.filter((d) => Math.abs(d - mid) < mid * 0.12).length >= steps.length * 0.75 && mid > w * 0.07) return true;
    }
    return false;
  };
  return { x: inner(cols), y: inner(rows), sprockets: rail(0.04, 0.2) && rail(0.8, 0.96) };
}

async function read(file, edge) {
  const { bytes, input } = await readable(file);
  const id = crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 12);
  const note = path.join(COPIES, `${id}.json`), copy = path.join(COPIES, `${id}.webp`);
  try {
    const kept = JSON.parse(await fs.readFile(note, 'utf8'));
    await fs.access(copy);
    if (kept.version === VERSION && kept.asked === (edge ?? null)) return kept;
  } catch { /* not seen before */ }

  // upright, sRGB, no metadata, never larger than it was; high quality so the grain survives
  const { data, info } = await sharp(input, { failOn: 'none' }).rotate()
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 92, smartSubsample: true, effort: 5, preset: 'photo' }).toBuffer({ resolveWithObject: true });
  const m = await sharp(data).metadata();
  if (m.exif || m.xmp || m.iptc) throw new Error('a copy still carries metadata');

  const e = await edges(sharp(data));
  // three black sides or more = the scan shows the film around the frame (Holga, fisheye)
  const sides = [e.x[0] > 0.02, e.x[1] < 0.98, e.y[0] > 0.004, e.y[1] < 0.98].filter(Boolean).length;
  const own = edge ? edge === 'own' : e.sprockets || (sides >= 3 && Math.max(info.width, info.height) / Math.min(info.width, info.height) < 1.25);
  const area = e.sprockets ? { x: [0.12, 0.88], y: [0.19, 0.81] } : { x: e.x, y: e.y };
  const W = info.width, H = info.height;
  const left = Math.round(area.x[0] * W), top = Math.round(area.y[0] * H);
  const raw = await sharp(data)
    .extract({ left, top, width: Math.max(8, Math.round((area.x[1] - area.x[0]) * W)), height: Math.max(8, Math.round((area.y[1] - area.y[0]) * H)) })
    .resize(72, 72, { fit: 'inside' }).removeAlpha().toColourspace('srgb').raw().toBuffer();

  const out = { version: VERSION, asked: edge ?? null, id, width: W, height: H, own, sprockets: e.sprockets, colours: paletteOf(raw) };
  await fs.mkdir(COPIES, { recursive: true });
  await fs.writeFile(copy, data);
  await fs.writeFile(note, JSON.stringify(out));
  return out;
}

async function folder(name) {
  const dir = path.join(ROOM, name);
  const files = (await fs.readdir(dir).catch(() => [])).filter((f) => !f.startsWith('.') && KINDS.test(f)).sort();
  const asked = JSON.parse(await fs.readFile(path.join(ROOM, 'overrides.json'), 'utf8').catch(() => '{}'));
  const seen = new Map(), skipped = [];
  for (let i = 0; i < files.length; i += 6) {
    await Promise.all(files.slice(i, i + 6).map(async (f) => {
      try {
        const p = await read(path.join(dir, f), asked[f]?.edge);
        if (seen.has(p.id)) skipped.push(`${f}: the same picture twice`);
        else seen.set(p.id, { ...p, sample: name === 'samples' });
      } catch (err) { skipped.push(`${f}: ${err.message}`); }
    }));
  }
  if (skipped.length) console.warn('[light table] left out:\n  ' + skipped.join('\n  '));
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** the order depends only on which photographs there are, so it is worked out once and kept (change ORDER with the method) */
const ORDER = 1;
async function ordered(photos) {
  const file = path.join(COPIES, `order-${crypto.createHash('sha1').update(`${ORDER}/${VERSION}/` + photos.map((p) => p.id).join()).digest('hex').slice(0, 12)}.json`);
  const by = new Map(photos.map((p) => [p.id, p]));
  try { return JSON.parse(await fs.readFile(file, 'utf8')).map((id) => by.get(id)); } catch { /* a new group */ }
  const line = orderOf(photos);
  await fs.mkdir(COPIES, { recursive: true });
  await fs.writeFile(file, JSON.stringify(line.map((p) => p.id)));
  return line;
}

/** every n-th picture along the colours, and always a few that show their own film */
async function some(all, n) {
  const line = await ordered(all);
  if (line.length <= n) return line;
  const keep = new Set(line.filter((p) => p.sprockets).slice(0, 2).concat(line.filter((p) => p.own && !p.sprockets).filter((_, i) => i % 5 === 1).slice(0, 2)).slice(0, Math.floor(n / 4)));
  const rest = line.filter((p) => !keep.has(p)), m = n - keep.size;
  for (let i = 0; i < m; i++) keep.add(rest[Math.floor(((i + 0.5) * rest.length) / m)]);
  return [...keep];
}

export const SETS = {
  all: 'everything in img-test',
  some: '24 of them, the size of the real room',
  shapes: 'many shapes, with made-up sample frames',
  few: 'four frames',
  one: 'one frame',
  empty: 'no frames yet',
  library: 'what is saved in mission control (test library)',
};

export async function lightTable(set = 'all') {
  if (set === 'library') {
    const table = JSON.parse(await fs.readFile(path.join(LIBRARY, 'table.json'), 'utf8').catch(() => '{"palette":[],"frames":[]}'));
    const tones = (c) => ({ original: c, muted: c, pastel: c, mintraverse: c }); // only the chosen tone is exported
    return { palette: table.palette.map((c) => ({ name: c.name, tones: tones(c.colour) })), frames: table.frames.map((f) => ({ ...f, src: `/_film/${path.basename(f.image)}`, colours: f.colours.map(tones) })) };
  }
  let photos = set === 'empty' ? [] : await folder('img-test');
  if (set === 'some') photos = await some(photos, 24);
  if (set === 'few') photos = await some(photos, 4);
  if (set === 'one') photos = await some(photos, 1);
  if (set === 'shapes') photos = [...(await folder('samples')), ...(await some(photos, 18))];
  photos = photos.sort((a, b) => (a.id < b.id ? -1 : 1));
  // the order is worked out once for each group of photographs, then kept
  const own = await Promise.all(['intake.mjs', 'colour.mjs'].map((f) => fs.readFile(path.resolve(HERE, f)).catch(() => '')));
  const key = crypto.createHash('sha1').update(own.join('') + photos.map((p) => p.id).join()).digest('hex').slice(0, 12), kept = path.join(COPIES, `table-${key}.json`);
  try { return JSON.parse(await fs.readFile(kept, 'utf8')); } catch { /* a new group */ }
  photos = await ordered(photos);
  const library = libraryOf(photos);
  // one drawn colour per tone; everything that finds or orders uses the source colours above
  const shown = (labs) => { const t = tonesOf(labs); return labs.map((_, i) => Object.fromEntries(Object.keys(t).map((k) => [k, t[k][i]]))); };
  const dots = shown(library.map((c) => c.lab));
  const table = {
    palette: library.map((c, i) => ({ name: c.name, tones: dots[i] })),
    frames: photos.map((p) => ({
      id: p.id, src: `/_film/${p.id}.webp`, width: p.width, height: p.height, own: p.own, sample: p.sample,
      colours: shown(p.colours.slice(0, 5).map((c) => c.lab)),
      match: matchOf(p, library),
      alt: `film photograph, mostly ${describe(p.colours)}`,
    })),
  };
  await fs.mkdir(COPIES, { recursive: true });
  await fs.writeFile(kept, JSON.stringify(table));
  return table;
}
