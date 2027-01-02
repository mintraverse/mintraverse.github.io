/**
 * destination 02 · light & grain: lays the film on the table, lights it, and follows a colour.
 * Photographs never move. Layout is worked out once per width; after that only light changes.
 */
interface Frame { el: HTMLElement; ratio: number; h: number; own: boolean; small: boolean; match: Set<number>; film: SVGElement; no: string; x: number; y: number; w: number; H: number }
/** dev switches, each on its own: how a frame looks, how the dots are drawn, slide mounts for small files, the words and the line over the palette, how the palettes change over */
const CHOICES = { look: ['clean', 'film', 'subtle'], tone: ['mintraverse', 'original', 'muted', 'pastel'], mount: ['off', 'on'], label: ['on', 'off'], rule: ['on', 'off'], fade: ['linked', 'current', 'soft', 'dreamy'] } as const; // the first is what was chosen
type Key = keyof typeof CHOICES;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 719px)');
const canHover = matchMedia('(hover: hover) and (pointer: fine)');
const f1 = (n: number) => n.toFixed(1);
const recall = (k: string) => { try { return localStorage.getItem(`lg-r5-${k}`); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(`lg-r5-${k}`, v); } catch { /* only a dev setting */ } };

export function mountLightTable() {
  const root = document.querySelector<HTMLElement>('[data-lg]')!;
  const list = root.querySelector<HTMLElement>('[data-frames]');
  const frames: Frame[] = [...root.querySelectorAll<HTMLElement>('[data-frame]')].map((el, i) => {
    const w = Number(el.dataset.w), h = Number(el.dataset.h);
    return { el, ratio: w / h, h, own: el.classList.contains('frame--own'), small: Math.max(w, h) <= 640, match: new Set((el.dataset.match || '').split(' ').filter(Boolean).map(Number)), film: el.querySelector<SVGElement>('[data-film]')!, no: String(i + 1).padStart(2, '0'), x: 0, y: 0, w: 0, H: 0 };
  });
  // the switches exist on the prototype page only (`astro dev`); the room itself always has what was chosen
  const dev = import.meta.env.DEV ? document.querySelector<HTMLDetailsElement>('[data-dev]') : null;
  const now = Object.fromEntries(Object.entries(CHOICES).map(([k, v]) => [k, import.meta.env.DEV && dev && (v as readonly string[]).includes(recall(k) ?? '') ? recall(k)! : v[0]])) as Record<Key, string>;

  /* ───────── the table: rows of one height, every photograph whole ───────── */
  const MOUNT = 0.13;
  function layout() {
    if (!list || !frames.length) return;
    // stay with the frame that is being looked at
    const top = list.getBoundingClientRect().top, held = top < 0 ? frames.find((f) => f.y + f.H + top > 0) : undefined, part = held ? (-top - held.y) / held.H : 0;
    const W = list.clientWidth, phone = W < 560, mid = W < 960;
    const rail = phone ? 21 : mid ? 25 : 28, end = phone ? 3 : 4, gap = phone ? 10 : mid ? 18 : 24, down = phone ? 20 : 34;
    const EDGE = 5, film35 = now.look === 'film';
    const aim = (phone ? 208 : mid ? 240 : 268) - (film35 ? 0 : 1.4 * rail); // photographs stay about the same size in every look
    const kind = (f: Frame) => (now.mount === 'on' && f.small ? 'mount' : f.own ? 'own' : now.look);
    // width of a frame on a row of height H: a·H + b
    const a = (f: Frame) => (kind(f) === 'mount' ? f.ratio * (1 - 2 * MOUNT) + 2 * MOUNT : f.ratio);
    const b = (f: Frame) => (kind(f) === 'film' ? 2 * end - 2 * rail * f.ratio : kind(f) === 'subtle' ? 2 * EDGE * (1 - f.ratio) : 0);
    // old, small files are never stretched past what they hold
    const most = (f: Frame) => (kind(f) === 'mount' ? f.h / (1 - 2 * MOUNT) : kind(f) === 'film' ? f.h + 2 * rail : f.h);
    const row = (i: number, j: number) => {
      let A = 0, B = (j - i - 1) * gap, cap = Infinity;
      for (let k = i; k < j; k++) { A += a(frames[k]); B += b(frames[k]); cap = Math.min(cap, most(frames[k])); }
      const full = (W - B) / A;
      const last = j === frames.length && !phone; // on a phone the last one is as wide as the others
      const H = Math.min(full, cap, last ? Math.max(aim, Math.min(full, aim * 1.12)) : aim * 1.75);
      const empty = Math.max(0, 1 - (A * H + B) / W);
      return { H, cost: full < rail * 3 ? 1e6 : Math.log(H / aim) ** 2 * (H < aim ? 1.5 : 1) * (j - i) + (last ? 0 : empty * empty * 6) }; // by the number of frames, so small crowded rows never win by being fewer
    };
    const n = frames.length, best = [0, ...Array<number>(n).fill(Infinity)], from = Array<number>(n + 1).fill(0);
    for (let j = 1; j <= n; j++) for (let i = j - 1; i >= Math.max(0, j - 12); i--) { const c = best[i] + row(i, j).cost; if (c < best[j]) { best[j] = c; from[j] = i; } }
    const cuts: [number, number][] = [];
    for (let j = n; j > 0; j = from[j]) cuts.unshift([from[j], j]);
    let y = 0;
    for (const [i, j] of cuts) {
      const H = row(i, j).H;
      const wide = frames.slice(i, j).reduce((s, f) => s + a(f) * H + b(f), (j - i - 1) * gap);
      let x = cuts.length === 1 ? Math.max(0, (W - wide) / 2) : 0; // a few frames alone: in the middle of the table
      for (const f of frames.slice(i, j)) {
        const k = kind(f), w = a(f) * H + b(f);
        Object.assign(f, { x, y, w, H });
        f.el.dataset.kind = k;
        const pad = k === 'film' ? [rail, end] : k === 'mount' ? [H * MOUNT, H * MOUNT] : k === 'subtle' ? [EDGE, EDGE] : [0, 0];
        f.el.style.cssText = `left:${f1(x)}px;top:${f1(y)}px;width:${f1(w)}px;height:${f1(H)}px;--py:${f1(pad[0])}px;--px:${f1(pad[1])}px`;
        f.film.innerHTML = k === 'film' ? film(w, H, rail, f.no) : k === 'mount' ? mount(w, H, f.no) : k === 'subtle' ? `<rect class="film__sheet" width="${f1(w)}" height="${f1(H)}" rx="2.5"/><rect class="film__edge" x=".5" y=".5" width="${f1(w - 1)}" height="${f1(H - 1)}" rx="2.5"/>` : '';
        x += w + gap;
      }
      y += H + down;
    }
    list.style.height = `${f1(y - down + (phone ? 12 : 30))}px`;
    // the same spot of the same photograph stays at the top of the screen
    if (held) scrollBy({ top: held.y + part * held.H + list.getBoundingClientRect().top, behavior: 'instant' });
  }

  /**
   * One piece of 35 mm film. The holes are not painted: they are left out of the shape, so the sky behind
   * the page is what shows in them (proportions after the Care Kit's "a little sky · 35mm").
   */
  function film(w: number, H: number, rail: number, no: string) {
    const deep = rail * 0.43, along = deep * 0.71, r = deep * 0.18, out = rail * 0.42;
    const count = Math.max(4, Math.round(w / (along * 2.4))), pitch = w / count;
    const box = (x: number, y: number, a: number, b: number, c: number) => `M${f1(x + c)} ${f1(y)}h${f1(a - 2 * c)}a${f1(c)} ${f1(c)} 0 0 1 ${f1(c)} ${f1(c)}v${f1(b - 2 * c)}a${f1(c)} ${f1(c)} 0 0 1 ${f1(-c)} ${f1(c)}h${f1(2 * c - a)}a${f1(c)} ${f1(c)} 0 0 1 ${f1(-c)} ${f1(-c)}v${f1(2 * c - b)}a${f1(c)} ${f1(c)} 0 0 1 ${f1(c)} ${f1(-c)}z`;
    let holes = '';
    for (let i = 0; i < count; i++) for (const y of [out, H - out - deep]) holes += box((i + 0.5) * pitch - along / 2, y, along, deep, r);
    const size = rail * 0.31, base = out / 2 + size * 0.37, x = pitch / 2 - along / 2, tip = x + no.length * size * 0.7 + size * 0.35;
    return `<path class="film__sheet" fill-rule="evenodd" d="${box(0, 0, w, H, 2.5)}${holes}"/><path class="film__rim" d="${holes}"/><path class="film__edge" d="${box(0.5, 0.5, w - 1, H - 1, 2.5)}"/>`
      + `<g class="film__ink" font-size="${f1(size)}"><text x="${f1(x)}" y="${f1(base)}">${no}</text><path d="M${f1(tip)} ${f1(base - size * 0.68)}l${f1(size * 0.55)} ${f1(size * 0.32)}l${f1(-size * 0.55)} ${f1(size * 0.32)}z"/>`
      + `<text x="${f1(w - x)}" y="${f1(H - out / 2 + size * 0.37)}" text-anchor="end">${no}A</text></g>`;
  }
  const mount = (w: number, H: number, no: string) => `<rect class="mount" x=".5" y=".5" width="${f1(w - 1)}" height="${f1(H - 1)}" rx="7"/><rect class="mount__lip" x="${f1(H * MOUNT - 2)}" y="${f1(H * MOUNT - 2)}" width="${f1(w - 2 * H * MOUNT + 4)}" height="${f1(H * (1 - 2 * MOUNT) + 4)}" rx="3"/><text class="mount__no" x="${f1(w - H * 0.05)}" y="${f1(H - H * 0.045)}" text-anchor="end">${no}</text>`;

  layout();
  if (list) {
    let last = list.clientWidth;
    new ResizeObserver(() => { if (Math.abs(list.clientWidth - last) > 0.5) { last = list.clientWidth; layout(); } }).observe(list);
  }

  /* ───────── two copies of the palette: under the title, and beside (on a phone: above) the photographs ───────── */
  const head = root.querySelector<HTMLElement>('[data-palette="head"]'), float = root.querySelector<HTMLElement>('[data-palette="float"]');
  let beside = false, turn = 0;
  const light = (e: Element) => Number(getComputedStyle(e).opacity);
  const inView = (e: Element) => e.getBoundingClientRect().bottom > 0;
  /** the one that can be used. Whoever is on the keyboard keeps their place: the focus goes along to the same button */
  function use(to: HTMLElement, from: HTMLElement) {
    const key = from.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    to.inert = false;
    if (key) to.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
    from.inert = true;
    from.removeAttribute('data-on');
    to.toggleAttribute('data-on', true);
  }
  /**
   * A–C, timed. One has all but left before the other begins, however fast the page moves or turns round. It looks at how
   * much of the first is still there, so a change of mind half way simply goes on from that
   */
  function hand(on: boolean) {
    if (!head || !float) return;
    beside = on;
    cancelAnimationFrame(turn);
    const from = on ? head : float, to = on ? float : head, enough = now.fade === 'current' ? 0.03 : 0.5;
    from.removeAttribute('data-on');
    const next = () => {
      if (light(from) > enough && inView(from)) { turn = requestAnimationFrame(next); return; }
      if (!inView(from)) {
        // it left with the page, nobody sees it any more: done at once, so it can't come back half lit
        from.style.transition = 'none';
        light(from);
        from.style.transition = '';
      }
      use(to, from);
    };
    next();
  }
  /**
   * D, by the scrolling. The one under the title is as clear as it is far from the top of the screen, and the other takes over
   * from there. Both follow softly, so a flick of the trackpad is no flash; and when the page rests half way, the one in charge
   * comes up whole and the other goes
   */
  const FROM = 230, TO = 70, OVER = 0.25;
  const lit = [{ el: head, o: 1, v: 0, to: 1 }, { el: float, o: 0, v: 0, to: 0 }];
  let glide = 0, then = 0, rest = 0;
  function aim(resting: boolean) {
    const low = head!.getBoundingClientRect().bottom, x = scrollY <= 1 ? 1 : Math.max(0, Math.min(1, (low - TO) / (FROM - TO))), p = x * x * (3 - 2 * x);
    const on = beside ? p < OVER + 0.1 : p < OVER;
    if (on !== beside) { beside = on; use(on ? float! : head!, on ? head! : float!); }
    lit[0].to = resting ? Number(!beside) : p;
    lit[1].to = resting ? Number(beside) : Math.max(0, 1 - p / OVER);
    if (!glide) { then = performance.now(); glide = requestAnimationFrame(drift); }
  }
  function drift(t: number) {
    const dt = Math.min(0.05, Math.max(0, t - then) / 1000);
    then = t;
    let moving = false;
    lit.forEach((l, i) => {
      if (i === 0 && !inView(l.el!)) { l.o = Math.min(l.o, l.to); l.v = 0; } // gone with the page
      // the one in charge waits for the other to have mostly gone, so a fast way back never shows two
      const leads = (i === 1) === beside, goal = leads ? l.to * Math.max(0, Math.min(1, (0.5 - lit[1 - i].o) / 0.3)) : l.to;
      const k = leads ? 10 : 16, d = l.o - goal, c = l.v + k * d, e = Math.exp(-k * dt);
      l.o = goal + (d + c * dt) * e;
      l.v = (l.v - k * c * dt) * e;
      if (goal === l.to && Math.abs(l.o - l.to) < 0.004 && Math.abs(l.v) < 0.02) { l.o = l.to; l.v = 0; } else moving = true;
      l.el!.style.opacity = String(Math.max(0, Math.min(1, l.o)));
    });
    glide = moving ? requestAnimationFrame(drift) : 0;
  }
  const linked = () => now.fade === 'linked' && !calm.matches;
  function watch() {
    if (!head || !float) return;
    if (linked()) {
      aim(false);
      clearTimeout(rest);
      rest = window.setTimeout(() => linked() && aim(true), 140);
      return;
    }
    // begins while the dots are still whole and in view, and back once they have room again. Wherever the page comes to rest,
    // one of the two is there to use; between the two lines nothing changes, so it can't flicker
    const [out, back] = now.fade === 'current' ? [60, 90] : [150, 200];
    const low = head.getBoundingClientRect().bottom, want = scrollY <= 1 ? false : low < out ? true : low > back ? false : beside;
    if (want !== beside) hand(want);
  }
  /** another way of changing over, from whatever can be seen now */
  function manner() {
    if (!head || !float) return;
    cancelAnimationFrame(turn); cancelAnimationFrame(glide); clearTimeout(rest);
    glide = 0;
    lit.forEach((l) => { l.o = light(l.el!); l.v = 0; });
    root.toggleAttribute('data-linked', linked());
    if (!linked()) lit.forEach((l) => l.el!.style.removeProperty('opacity'));
    use(beside ? float : head, beside ? head : float);
    watch();
  }
  calm.addEventListener('change', manner);
  if (float) float.inert = true;

  /* ───────── follow a colour ───────── */
  const dots = [...root.querySelectorAll<HTMLButtonElement>('[data-dot]')]; // both copies: one choice, shown in two places
  const numberOf = (d: HTMLElement) => Number(d.dataset.dot);
  const navs = [...root.querySelectorAll<HTMLElement>('[data-nav]')];
  const count = root.querySelector<HTMLElement>('[data-count]'), say = root.querySelector<HTMLElement>('[data-say]');
  const whole = count?.textContent ?? '';
  let chosen = -1;
  let path: Frame[] = []; // the photographs that hold the colour, in the order they lie on the table
  let here = 0;

  /** what can be seen of the table: on a phone the palette lies over the top of it */
  const view = () => ({ top: narrow.matches ? float!.offsetHeight + (chosen >= 0 ? navs[navs.length - 1].offsetHeight : 0) : 0, bottom: innerHeight });
  const spot = (f: Frame, t: number, v: { top: number; bottom: number }) => {
    const a = t + f.y, b = a + f.H;
    return { seen: Math.max(0, Math.min(b, v.bottom) - Math.max(a, v.top)) / Math.min(f.H, v.bottom - v.top), off: (a + b) / 2 - (v.top + v.bottom) / 2 };
  };
  const CLEAR = 0.6; // this much of it in view counts as seen

  function follow(i: number) {
    chosen = i === chosen ? -1 : i;
    halt();
    finish();
    near([]);
    dots.forEach((d) => d.setAttribute('aria-pressed', String(numberOf(d) === chosen)));
    root.toggleAttribute('data-following', chosen >= 0);
    path = chosen < 0 ? [] : frames.filter((f) => f.match.has(chosen));
    frames.forEach((f) => f.el.classList.toggle('is-dim', chosen >= 0 && !f.match.has(chosen)));
    if (count) {
      count.textContent = chosen < 0 ? whole : `${path.length} of ${frames.length}`;
      if (chosen >= 0) for (const [name, text] of [['sep', ' · '], ['name', dots[chosen].getAttribute('aria-label')!]]) count.append(Object.assign(document.createElement('span'), { className: name, textContent: text }));
    }
    hovered = null;
    if (path.length) begin();
    else { arriving = false; tell(); }
  }
  /** start from what is already in view; only otherwise go: the next one below, or else the nearest above */
  function begin() {
    const t = list!.getBoundingClientRect().top, v = view(), at = path.map((f) => spot(f, t, v));
    let best = -1;
    at.forEach((s, i) => {
      if (s.seen < CLEAR) return;
      const d = best < 0 ? 1 : s.seen - at[best].seen;
      if (best < 0 || d > 0.05 || (d > -0.05 && Math.abs(s.off) < Math.abs(at[best].off) - 1)) best = i;
    });
    anchor = scrollY;
    if (best >= 0) { here = best; arriving = false; return tell(); }
    const below = at.findIndex((s) => s.off > 0);
    here = below >= 0 ? below : path.length - 1;
    go(path[here]);
    tell();
  }
  /** is the photograph we are at still in view, or has the page moved on past it? */
  function past() {
    if (!path.length) return 0;
    const s = spot(path[here], list!.getBoundingClientRect().top, view());
    return heading || s.seen >= 0.25 ? 0 : Math.sign(s.off); // -1: it is above, 1: it is below
  }
  const toward = (way: number) => { const p = past(); return p === way ? here : here + way; }; // after wandering off, the arrow leads back to it first
  function step(way: 1 | -1) {
    const next = toward(way);
    if (!path[next]) return;
    const row = path[here].y;
    here = next;
    hovered = null; // whatever lies under a resting mouse, the arrow was the last word
    anchor = scrollY;
    // the next one in the same row, already in view: only the focus moves
    if (heading || path[here].y !== row || spot(path[here], list!.getBoundingClientRect().top, view()).seen < CLEAR) go(path[here]);
    tell();
    if (say) say.textContent = `photograph ${here + 1} of ${path.length}`;
  }
  function tell() {
    show();
    const n = path.length, wide = Math.max(2, String(n).length), pad = (x: number) => String(x).padStart(wide, '0');
    for (const nav of navs) {
      nav.inert = chosen < 0;
      if (chosen < 0) continue; // the number stays as it was while it fades
      nav.querySelector('[data-at]')!.textContent = `${pad(n && here + 1)} / ${pad(n)}`;
      for (const b of nav.querySelectorAll<HTMLButtonElement>('[data-step]')) {
        b.toggleAttribute('data-gone', !n || (n === 1 && !past()));
        // not `disabled`: at the last one the keyboard would lose its place
        b.setAttribute('aria-disabled', String(!path[toward(Number(b.dataset.step))]));
      }
    }
  }
  /* one photograph at a time shows its edge and its colours: the one under the mouse, or else the one we have been led to */
  let hovered: Frame | null = null, shown: Frame | null = null;
  let arriving = false; // on the way to one that is not in view yet: it lights as it arrives
  let anchor = NaN; // where the page was when this photograph was chosen
  function show() {
    const active = path[here] && chosen >= 0 ? path[here] : null, next = hovered ?? (arriving ? null : active);
    frames.forEach((f) => { if (f !== active) f.el.removeAttribute('aria-current'); });
    active?.el.setAttribute('aria-current', 'true');
    if (next === shown) return;
    shown?.el.classList.remove('is-shown');
    next?.el.classList.add('is-shown');
    shown = next;
  }
  /** the page was moved by hand: the number follows what is being looked at, and otherwise stays */
  let lastY = scrollY;
  function notice() {
    const down = scrollY >= lastY;
    lastY = scrollY;
    if (!path.length) return;
    const t = list!.getBoundingClientRect().top, v = view(), at = path.map((f) => spot(f, t, v));
    const seen = at.map((s, i) => ({ ...s, i })).filter((s) => s.seen >= CLEAR);
    if (seen.length) {
      // at either end of the page the last row can't reach the middle, so there the outermost one counts
      const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2, start = scrollY <= 1;
      const near = Math.min(...seen.map((s) => Math.abs(s.off)));
      const edge = end ? seen[seen.length - 1] : start ? seen[0] : null, atEdge = edge && path[edge.i].y === path[here].y;
      const row = edge ? [atEdge ? { ...edge, i: here } : edge] : seen.filter((s) => Math.abs(s.off) < near + 4);
      const mine = at[here];
      // stay with the present one while it is about as central, so the number never flutters
      const little = Math.abs(scrollY - anchor) < 60 && mine.seen >= CLEAR; // a small nudge changes nothing
      if (!little) anchor = NaN;
      const stay = little || row.some((s) => s.i === here) || (!end && !start && mine.seen >= CLEAR && Math.abs(mine.off) < near + path[here].H * 0.25);
      if (!stay) here = down ? row[0].i : row[row.length - 1].i;
    } else {
      // between two of them, even after a leap: the last one passed
      const above = at.filter((s) => s.off < 0).length - 1;
      if (here < above) here = above;
      else if (here > above + 1) here = above + 1;
    }
    tell();
  }

  /* ───────── walking there: a soft pull that can change its mind, and lets go the moment a hand is on the page ───────── */
  let heading = false, raf = 0, y = 0, speed = 0, goal = 0, pull = 6, mark = 0, mine = -99;
  let trail: number[] = []; // where we have just put the page: a phone may report it some frames late, and that is no hand
  function halt() { cancelAnimationFrame(raf); heading = false; speed = 0; arriving = false; }
  function go(f: Frame) {
    const v = view(), top = list!.getBoundingClientRect().top + scrollY;
    const to = top + f.y + f.H / 2 - (v.top + v.bottom) / 2;
    goal = Math.round(Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, to)));
    if (!heading) { y = scrollY; speed = 0; }
    const far = Math.abs(goal - y);
    if (far < 1) return halt();
    if (calm.matches) { halt(); mine = anchor = goal; return scrollTo({ top: goal, behavior: 'instant' }); }
    pull = far > 2500 ? 5 : 6.5;
    arriving = spot(f, list!.getBoundingClientRect().top, v).seen < 0.5;
    if (heading) return; // already on the way: only the destination changes, the movement goes on
    heading = true;
    mark = performance.now();
    mine = scrollY;
    trail = [mine];
    raf = requestAnimationFrame(walk);
  }
  function walk(now: number) {
    if (scrollY < Math.min(...trail) - 2 || scrollY > Math.max(...trail) + 2) { halt(); return notice(); } // something else moved the page (the scrollbar, for one)
    const dt = Math.min(0.05, Math.max(0, now - mark) / 1000), x = y - goal, c = speed + pull * x, e = Math.exp(-pull * dt);
    mark = now;
    y = goal + (x + c * dt) * e;
    speed = (speed - pull * c * dt) * e;
    const there = Math.abs(y - goal) < 0.5 && Math.abs(speed) < 12;
    scrollTo({ top: there ? goal : y, behavior: 'instant' });
    mine = there ? goal : scrollY;
    trail = [...trail.slice(-30), y, scrollY];
    if (arriving && spot(path[here], list!.getBoundingClientRect().top, view()).seen >= 0.5) { arriving = false; show(); }
    if (there) { halt(); anchor = goal; tell(); } else raf = requestAnimationFrame(walk);
  }
  const letGo = () => { if (heading) { halt(); notice(); } };
  const onPalette = (e: Event) => !!(e.target as Element).closest?.('[data-palette]');
  addEventListener('wheel', (e) => { if (e.deltaY && !e.ctrlKey) letGo(); }, { passive: true });
  addEventListener('touchstart', (e) => { if (!onPalette(e)) letGo(); }, { passive: true });
  addEventListener('touchmove', letGo, { passive: true });
  addEventListener('pointerdown', (e) => { if (!onPalette(e)) letGo(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && chosen >= 0) return clear();
    const button = (e.target as Element).closest?.('button, a, summary');
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || (e.key === ' ' && !button)) letGo();
  });

  function clear() {
    const inNav = (document.activeElement as HTMLElement | null)?.closest('[data-nav]'), was = chosen;
    // the button that was pressed goes away: the keyboard goes back to the colour
    if (inNav) inNav.closest('[data-palette]')!.querySelector<HTMLElement>(`[data-dot="${was}"]`)!.focus({ preventScroll: true });
    follow(was);
  }
  dots.forEach((d) => d.addEventListener('click', () => follow(numberOf(d))));
  navs.forEach((nav) => nav.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (b?.dataset.step) { if (b.getAttribute('aria-disabled') !== 'true') step(Number(b.dataset.step) as 1 | -1); } else if (b) clear();
  }));
  let asked = 0;
  addEventListener('scroll', () => {
    watch();
    if (heading || Math.abs(scrollY - mine) < 1.5) { lastY = scrollY; return; } // our own steps
    mine = -99;
    asked ||= requestAnimationFrame(() => { asked = 0; if (!heading) notice(); });
  }, { passive: true });
  addEventListener('resize', () => { watch(); if (path.length && !heading) notice(); });

  /* ───────── switching on the light table: once, 2.4 s whatever the number of frames ───────── */
  let opening = 0;
  function finish() { clearTimeout(opening); root.removeAttribute('data-opening'); frames.forEach((f) => { f.el.classList.remove('is-waiting'); f.el.style.removeProperty('--d'); }); }
  function open() {
    finish();
    if (calm.matches || chosen >= 0) return;
    const seen = frames.filter((f) => { const r = f.el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    if (!seen.length) return;
    seen.forEach((f) => f.el.classList.add('is-waiting'));
    root.dataset.opening = 'dark';
    const loaded = Promise.all(seen.map((f) => f.el.querySelector('img')!.decode().catch(() => {})));
    void Promise.race([loaded, new Promise((r) => setTimeout(r, 1200))]).then(() => {
      if (root.dataset.opening !== 'dark') return;
      opening = window.setTimeout(() => {
        root.dataset.opening = 'on';
        seen.forEach((f, i) => { f.el.style.setProperty('--d', `${Math.round((i / Math.max(1, seen.length - 1)) * 1400)}ms`); f.el.classList.remove('is-waiting'); });
        opening = window.setTimeout(finish, 2500);
      }, 180);
    });
  }

  /* ───────── hover: the edge takes a little aqua; with no colour chosen, its neighbours lean back a little ───────── */
  let leaning: Frame[] = [];
  function near(next: Frame[]) {
    leaning.forEach((f) => !next.includes(f) && f.el.classList.remove('is-near'));
    next.forEach((f) => f.el.classList.add('is-near'));
    leaning = next;
  }
  let mx = NaN, my = NaN;
  function point(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !canHover.matches) return;
    // browsers also report a resting mouse when the page moves under it: while a colour is followed, that is not a hover
    const moved = e.clientX !== mx || e.clientY !== my;
    mx = e.clientX; my = e.clientY;
    if (chosen >= 0 && (!moved || heading)) return;
    over(frames.find((f) => f.el === (e.target as Element).closest?.('[data-frame]')) ?? null);
  }
  function over(f: Frame | null) {
    if (f !== hovered) { hovered = f; show(); }
    const s = 44;
    near(!f || chosen >= 0 || root.hasAttribute('data-opening') ? [] : frames.filter((o) => o !== f && o.x < f.x + f.w + s && o.x + o.w > f.x - s && o.y < f.y + f.H + s && o.y + o.H > f.y - s));
  }
  root.addEventListener('pointerover', point);
  root.addEventListener('pointermove', point);
  document.documentElement.addEventListener('pointerleave', () => over(null));
  // the page took the hovered photograph away from under the mouse: back to the one we are at
  addEventListener('scroll', () => {
    if (chosen < 0 || !hovered) return;
    const r = hovered.el.getBoundingClientRect();
    if (mx < r.left || mx > r.right || my < r.top || my > r.bottom) over(null);
  }, { passive: true });

  /* ───────── a light leak, now and then, at the edge of the table ───────── */
  const leak = root.querySelector<HTMLElement>('[data-leak]')!;
  let waiting = 0;
  function shine() {
    if (calm.matches) return;
    const left = Math.random() < 0.5;
    leak.style.cssText = `${left ? 'left' : 'right'}:-16vw;top:${Math.round(8 + Math.random() * 50)}vh;--turn:${Math.round(-16 + Math.random() * 32)}deg`;
    leak.getAnimations().forEach((m) => m.cancel());
    leak.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0.75, offset: 0.6 }, { opacity: 0 }], { duration: 9000, easing: 'ease-in-out' });
  }
  function later() {
    clearTimeout(waiting);
    if (calm.matches || document.hidden) return;
    waiting = window.setTimeout(() => { shine(); later(); }, 45000 + Math.random() * 45000);
  }
  document.addEventListener('visibilitychange', later);
  calm.addEventListener('change', () => { finish(); later(); });

  /* ───────── dev only ───────── */
  if (import.meta.env.DEV && dev) {
    if (recall('panel') === 'shut' || (narrow.matches && recall('panel') !== 'open')) dev.open = false;
    dev.addEventListener('toggle', () => keep('panel', dev.open ? 'open' : 'shut'));
    const marks = () => dev.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((b) => b.setAttribute('aria-pressed', String(now[b.dataset.set as Key] === b.dataset.value)));
    function set(key: Key, value: string) {
      now[key] = value; keep(key, value);
      const at = list?.getBoundingClientRect().top ?? 0;
      root.dataset[key] = value;
      if (key === 'fade') manner();
      else if (key === 'label' || key === 'rule') {
        // the words above change height; whoever is at the photographs stays where they are
        const moved = (list?.getBoundingClientRect().top ?? 0) - at;
        if (beside && moved) { halt(); mine = Math.round(scrollY + moved); scrollTo({ top: mine, behavior: 'instant' }); }
        watch();
      } else if (key !== 'tone') layout(); // a tone is only paint
      marks();
    }
    dev.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (!b) return;
      if (b.dataset.set) set(b.dataset.set as Key, b.dataset.value!);
      if ('open' in b.dataset) { if (chosen >= 0) follow(chosen); open(); }
      if ('leakNow' in b.dataset) shine();
    });
    marks();
  }
  Object.assign(root.dataset, now);
  manner();
  root.dataset.ready = '';
  open();
  later();
}
