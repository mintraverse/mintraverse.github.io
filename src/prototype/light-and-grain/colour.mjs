/**
 * PROTOTYPE · light & grain: colours, all worked out here (OKLab, no outside service, no ready-made palette).
 * The same photographs always give the same palette and the same order.
 */
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
function toLab(R, G, B) {
  const r = lin(R), g = lin(G), b = lin(B);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function toHex([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => gam(v).toString(16).padStart(2, '0')).join('');
}
const chroma = (c) => Math.hypot(c[1], c[2]);
const hue = (c) => ((Math.atan2(c[2], c[1]) * 180) / Math.PI + 360) % 360;
/**
 * how different two colours feel here: hue counts for more than how light it is, and the first breath of
 * colour counts most, so a pale blue sky is never taken for white
 */
const seen = (c) => { const k = 0.34 / (chroma(c) + 0.08); return [0.5 * c[0], k * c[1], k * c[2]]; };
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const far = (p, q) => apart(seen(p), seen(q));
const mix = (p, q) => { const w = p.w + q.w; return { w, lab: p.lab.map((v, i) => (v * p.w + q.lab[i] * q.w) / w) }; };

/** up to 7 colours of one photograph, with how much of it each covers (all together: 1) */
export function paletteOf(rgb) {
  const px = [];
  for (let i = 0; i < rgb.length; i += 3) px.push(toLab(rgb[i], rgb[i + 1], rgb[i + 2]));
  // first seeds: each time the colour farthest from the ones already there
  const mean = px[0].map((_, i) => px.reduce((s, p) => s + p[i], 0) / px.length);
  let seeds = [mean];
  const near = px.map((p) => far(p, mean));
  while (seeds.length < 8) {
    let best = 0;
    near.forEach((d, i) => { if (d > near[best]) best = i; });
    seeds.push(px[best]);
    px.forEach((p, i) => { near[i] = Math.min(near[i], far(p, px[best])); });
  }
  let groups = [];
  for (let turn = 0; turn < 14; turn++) {
    const sum = seeds.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let b = 0, bd = 9;
      seeds.forEach((s, i) => { const d = far(p, s); if (d < bd) { bd = d; b = i; } });
      const t = sum[b]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++;
    }
    groups = sum.filter((t) => t[3]).map((t) => ({ w: t[3] / px.length, lab: [t[0] / t[3], t[1] / t[3], t[2] / t[3]] }));
    seeds = groups.map((g) => g.lab);
  }
  return merge(groups, 0.055).filter((g) => g.w > 0.015).sort((a, b) => b.w - a.w).slice(0, 7);
}
function merge(list, until) {
  const out = list.map((x) => ({ ...x }));
  for (;;) {
    let bi = -1, bj = -1, bd = until;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const d = far(out[i].lab, out[j].lab); if (d < bd) { bd = d; bi = i; bj = j; } }
    if (bi < 0) return out;
    out[bi] = mix(out[bi], out[bj]); out.splice(bj, 1);
  }
}

/** the colours of the whole room: 12 at most, fewer when the photographs hold fewer */
export function libraryOf(photos) {
  const all = photos.flatMap((p, n) => {
    const sum = p.colours.reduce((s, c) => s + c.w, 0);
    return p.colours.map((c) => ({ n, w: c.w / sum, lab: c.lab }));
  });
  if (!all.length) return [];
  let pool = merge(all, 0.1);
  // a colour earns its place by how many photographs truly hold it, and by being unlike the others
  const reach = (lab) => { const by = new Map(); for (const c of all) if (far(c.lab, lab) < 0.1) by.set(c.n, (by.get(c.n) ?? 0) + c.w); let s = 0; for (const v of by.values()) s += Math.min(1, v / 0.3); return s; };
  pool = pool.map((c) => ({ ...c, reach: reach(c.lab) })).filter((c) => c.reach >= Math.min(0.5, photos.length * 0.02));
  const chosen = [];
  while (chosen.length < 12 && pool.length) {
    const score = (c) => Math.sqrt(c.reach) * (0.45 + Math.min(0.2, chroma(c.lab)) * 5) * Math.min(0.3, ...chosen.map((k) => far(k.lab, c.lab)));
    pool.sort((a, b) => score(b) - score(a));
    const c = pool.shift();
    if (chosen.every((k) => far(k.lab, c.lab) > 0.095)) chosen.push(c);
  }
  // show a colour that is really in a photograph, not the average of many
  for (const c of chosen) {
    let best = null, bs = -1;
    for (const k of all) { const d = far(k.lab, c.lab); if (d > 0.06) continue; const s = Math.sqrt(k.w) * (1 - d / 0.08) * (0.5 + chroma(k.lab) * 2); if (s > bs) { bs = s; best = k; } }
    if (best) c.lab = best.lab;
  }
  const grey = chosen.filter((c) => chroma(c.lab) < 0.028).sort((a, b) => b.lab[0] - a.lab[0]);
  const rest = chosen.filter((c) => !grey.includes(c)).sort((a, b) => hue(a.lab) - hue(b.lab));
  // start the circle after its widest gap
  let cut = 0, gap = -1;
  rest.forEach((c, i) => { const g = (hue(c.lab) - hue(rest[(i || rest.length) - 1].lab) + 360) % 360; if (g > gap) { gap = g; cut = i; } });
  const line = [...grey.filter((c) => c.lab[0] > 0.6), ...rest.slice(cut), ...rest.slice(0, cut), ...grey.filter((c) => c.lab[0] <= 0.6)];
  const used = new Map();
  for (const c of line) { const n = nameOf(c.lab), k = (used.get(n) ?? 0) + 1; used.set(n, k); c.name = k > 1 ? `${n} ${k}` : n; }
  return line;
}

/** which of the room's colours a photograph holds: every one that covers enough of it, large or second */
export function matchOf(photo, library) {
  const share = library.map(() => 0);
  let main = -1;
  photo.colours.forEach((c) => {
    let b = -1, bd = 0.15;
    library.forEach((k, i) => { const d = far(k.lab, c.lab); if (d < bd) { bd = d; b = i; } });
    if (b >= 0) { share[b] += c.w; if (main < 0) main = b; }
  });
  // strong colours are noticed even when small; greys have to cover more
  return library.flatMap((k, i) => (share[i] >= (chroma(k.lab) > 0.1 ? 0.07 : chroma(k.lab) > 0.028 ? 0.14 : 0.3) || (i === main && share[i] > 0.1) ? [i] : []));
}

/** left to right, one colour leaning on the next: the shortest walk through all the photographs */
export function orderOf(photos) {
  const n = photos.length;
  if (n < 3) return photos;
  // vivid parts speak louder than grey ones
  const P = photos.map((p) => { const v = p.colours.map((c) => ({ lab: c.lab, see: seen(c.lab), w: c.w * (0.35 + Math.min(0.16, chroma(c.lab)) * 6) })); const s = v.reduce((a, c) => a + c.w, 0); v.forEach((c) => (c.w /= s)); return v; });
  const mean = P.map((v) => [0, 1, 2].map((i) => v.reduce((s, c) => s + c.w * c.lab[i], 0)));
  const one = (A, B) => A.reduce((s, c) => s + c.w * Math.min(...B.map((k) => apart(c.see, k.see))), 0);
  const M = mean.map(seen);
  const D = P.map((a, i) => P.map((b, j) => 0.5 * (one(a, b) + one(b, a)) + 1.1 * apart(M[i], M[j])));
  const length = (r) => r.slice(1).reduce((s, v, i) => s + D[r[i]][v], 0);
  const walk = (start) => {
    const left = new Set(photos.keys()), r = [start]; left.delete(start);
    while (left.size) { let b = -1; for (const k of left) if (b < 0 || D[r.at(-1)][k] < D[r.at(-1)][b]) b = k; r.push(b); left.delete(b); }
    for (let better = true, turn = 0; better && turn < 60; turn++) {
      better = false;
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { // turn a stretch round
        const was = (i ? D[r[i - 1]][r[i]] : 0) + (j < n - 1 ? D[r[j]][r[j + 1]] : 0), now = (i ? D[r[i - 1]][r[j]] : 0) + (j < n - 1 ? D[r[i]][r[j + 1]] : 0);
        if (now < was - 1e-9) { for (let a = i, b = j; a < b; a++, b--) [r[a], r[b]] = [r[b], r[a]]; better = true; }
      }
      for (let i = 0; i < n; i++) { // move one picture
        const v = r[i], off = (i ? D[r[i - 1]][v] : 0) + (i < n - 1 ? D[v][r[i + 1]] : 0) - (i && i < n - 1 ? D[r[i - 1]][r[i + 1]] : 0);
        const q = r.filter((_, k) => k !== i);
        let bk = -1, bc = off - 1e-9;
        for (let k = 0; k <= n - 1; k++) { const c = (k ? D[q[k - 1]][v] : 0) + (k < n - 1 ? D[v][q[k]] : 0) - (k && k < n - 1 ? D[q[k - 1]][q[k]] : 0); if (c < bc) { bc = c; bk = k; } }
        if (bk >= 0) { q.splice(bk, 0, v); r.splice(0, n, ...q); better = true; }
      }
    }
    return r;
  };
  let best = null, bl = Infinity;
  for (let s = 0; s < n; s += Math.max(1, Math.floor(n / 6))) { const r = walk(s), l = length(r); if (l < bl - 1e-9) { bl = l; best = r; } }
  // the lighter end comes first
  const end = Math.max(1, Math.min(6, Math.floor(n / 3))), light = (r) => r.reduce((s, i) => s + mean[i][0], 0) / r.length;
  if (light(best.slice(0, end)) < light(best.slice(-end))) best.reverse();
  return best.map((i) => photos[i]);
}

function nameOf(c) {
  const L = c[0], C = chroma(c), h = hue(c);
  if (C < 0.028) return L > 0.9 ? 'paper white' : L > 0.72 ? 'mist' : L > 0.45 ? 'grey' : L > 0.25 ? 'charcoal' : 'shadow';
  const tone = [[18, L > 0.75 ? 'rose' : 'crimson'], [45, L > 0.72 ? 'coral' : L < 0.45 ? 'rust' : 'red'], [72, L < 0.55 ? 'brown' : C < 0.07 ? 'sand' : 'orange'], [100, L < 0.55 ? 'bronze' : C < 0.07 ? 'cream' : 'gold'], [122, L < 0.55 ? 'olive' : 'yellow'], [155, 'green'], [185, 'sea green'], [215, 'teal'], [255, 'sky blue'], [285, 'blue'], [315, 'violet'], [345, 'plum'], [361, L > 0.75 ? 'rose' : 'crimson']].find(([to]) => h < to)[1];
  return `${L > 0.82 ? 'pale ' : L < 0.36 ? 'deep ' : C < 0.055 ? 'soft ' : ''}${tone}`;
}
export function describe(colours) {
  const names = [...new Set(colours.slice(0, 4).map((c) => nameOf(c.lab)))].slice(0, 2);
  return names.join(' and ');
}

/* ───────── source colour → display colour ─────────
 * The source colour is what was found in the photographs: it does all the finding, matching and ordering.
 * A display colour is only how a dot is drawn. Hue is kept; chroma and lightness are turned down in OKLCH.
 */
const polar = (c) => ({ L: c[0], C: chroma(c), h: Math.atan2(c[2], c[1]) });
const back = ({ L, C, h }) => [L, C * Math.cos(h), C * Math.sin(h)];
const ease = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const soft = (C, top, k) => top * (1 - Math.exp(-C / k)); // strong colours bend down, quiet ones hardly change
const NIGHT = [0.018 * Math.cos(-1.55), 0.018 * Math.sin(-1.55)]; // the breath of blue in stardust and distant stars
export const TONES = {
  original: (c) => c,
  muted: (c) => { const { L, C, h } = polar(c); return back({ L: 0.05 + L * 0.9, C: soft(C, 0.125, 0.15), h }); },
  pastel: (c) => { const { L, C, h } = polar(c); return back({ L: L + (0.9 - L) * (0.16 + 0.4 * ease(L, 0.2, 0.6)), C: soft(C, 0.095, 0.11), h }); },
  // the room's own range: between midnight blue and stardust, no stronger than aqua splash or cosmic lavender
  mintraverse: (c) => {
    const { L, C, h } = polar(c), [l, a, b] = back({ L: 0.2 + L * 0.7, C: soft(C, 0.098, 0.1), h }), grey = 1 - ease(C, 0.01, 0.06);
    return [l, a + NIGHT[0] * grey, b + NIGHT[1] * grey];
  },
};
/** every tone of a list of colours. Where two would end up looking alike, their lightness is eased apart */
export function tonesOf(labs) {
  return Object.fromEntries(Object.entries(TONES).map(([name, turn]) => {
    const out = labs.map(turn);
    if (name !== 'original') for (let n = 0; n < 24; n++) for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      if (apart(out[i], out[j]) >= 0.065) continue;
      const up = labs[i][0] >= labs[j][0] ? 1 : -1;
      out[i][0] += 0.004 * up; out[j][0] -= 0.004 * up;
    }
    return [name, out.map(toHex)];
  }));
}
