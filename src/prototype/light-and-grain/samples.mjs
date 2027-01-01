/** PROTOTYPE: made-up frames for shapes Mintra's test folder doesn't have. Drawn, so nobody can take them for her photographs. */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ROOM } from './intake.mjs';

const dir = path.join(ROOM, 'samples');
await fs.mkdir(dir, { recursive: true });
const frame = (name, w, h, from, to, sun, sea) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * 0.68}" cy="${h * 0.45}" r="${Math.min(w, h) * 0.09}" fill="${sun}"/>
  <rect y="${h * 0.68}" width="100%" height="${h * 0.32}" fill="${sea}"/>
  <text x="50%" y="${h * 0.9}" fill="#fff" fill-opacity=".75" font-family="Menlo" font-size="${Math.min(w, h) * 0.06}" text-anchor="middle">sample ${w}x${h}</text></svg>`))
  .jpeg({ quality: 94 }).toFile(path.join(dir, `${name}.jpg`));
await frame('panorama', 1950, 700, '#7fb4c9', '#e9d3b0', '#fff3d6', '#2f6f83');
await frame('panorama-tall', 620, 1700, '#5b6fa8', '#e2a07c', '#ffe0b0', '#2c2f55');
await frame('tiny', 240, 160, '#d9a05a', '#8a4b2c', '#ffe9b8', '#4a2a1c');
await frame('square-small', 320, 320, '#a9c7a0', '#e8e3c0', '#fffbe0', '#4c7358');
console.log('samples in', dir);
