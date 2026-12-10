/**
 * Little Wonders — the floating room.
 *
 * Photos drift. Smiles bloom.
 *
 * - one featured photo in the middle, small photos drifting around it
 * - order is a shuffle bag, new every visit: every photo enters the room once per round,
 *   and photos are featured in the order they entered, so nothing repeats until the
 *   whole collection has been featured (auto mode)
 * - every CYCLE_MS the oldest floating photo drifts in to become featured, the last one
 *   drifts out, and a new photo from the bag floats in to fill the room
 * - tap a photo to hold it (auto rotation rests, motion goes on); pause stops all motion
 * - everything runs on one clock that only advances while the room is running,
 *   so pause, hidden tabs and reduced motion all behave the same way
 */

interface WonderData {
  full: string;
  thumb: string;
  palette: string[];
}

type Mode = 'entering' | 'floating' | 'featuring' | 'featured' | 'leaving' | 'returning';

interface Tween {
  t0: number;
  dur: number;
  from: Pose;
  to: Pose;
  kind: 'move' | 'enter' | 'leave';
}

interface Pose {
  x: number;
  y: number;
  size: number;
  rot: number;
  opacity: number;
  blur: number;
}

interface Item {
  idx: number; // index into data
  el: HTMLButtonElement;
  img: HTMLImageElement;
  mode: Mode;
  enteredAt: number; // room clock, for FIFO
  // drift
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  speed: number;
  turn: number; // turn noise phase
  size: number; // floating size
  baseRot: number;
  bob: number; // phase
  bobRate: number; // rad / s: one float cycle every 20–35 s
  hover: number; // 0..1 eased hover slow-down
  hovering: boolean;
  tween: Tween | null;
  pose: Pose;
  glow: string;
  hasFull: boolean;
}

// ───────── tuning ─────────
const CYCLE_MS = 11000; // a new featured photo every 11 s (auto mode)
const IN_MS = 1800; // drift in to featured
const OUT_MS = 1800; // featured drifts out (overlaps the next drift in)
const ENTER_MS = 2000; // a new photo floating into the room
const RETURN_MS = 2000; // featured settling back into the room (small collections)
const SHUFFLE_OUT_MS = 1600;
const SPEED_MIN = 3; // px / s, slow like things floating in space
const SPEED_MAX = 7.5;
const FLOAT_PERIOD_MIN = 20; // s, one gentle bob/sway cycle per photo
const FLOAT_PERIOD_MAX = 35;
const HOLD_GAP = 14; // px between the main photo and the holding indicator
const HOLD_H = 30;

// soft curves only: sine in-out for travel, a gentle sine out for arrivals
const ease = {
  inOut: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  out: (t: number) => Math.sin((t * Math.PI) / 2),
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ───────── colour: pastel glow from the photo's palette ─────────
function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/** The photo's most characterful colour, softened into a pastel. Never touches the photo itself. */
function pastelGlow(palette: string[], alpha = 1): string {
  const valid = palette.filter((p) => /^#[0-9a-f]{6}$/i.test(p));
  if (!valid.length) return `hsl(255 40% 78% / ${alpha})`;
  // first colour unless it's nearly grey, then the most saturated of the top three
  const hsls = valid.slice(0, 3).map(hexToHsl);
  let pick = hsls[0];
  if (pick[1] < 0.14 || pick[2] < 0.08 || pick[2] > 0.95) {
    pick = hsls.reduce((best, c) => (c[1] * (1 - Math.abs(c[2] - 0.5)) > best[1] * (1 - Math.abs(best[2] - 0.5)) ? c : best));
  }
  const [h, s] = pick;
  const sat = s < 0.08 ? 30 : clamp(s * 100, 42, 68);
  return `hsl(${Math.round(h)} ${Math.round(sat)}% 78% / ${alpha})`;
}

// ───────── image loading: only what the room needs, a step ahead ─────────
const loads = new Map<string, Promise<boolean>>();
function preload(url: string): Promise<boolean> {
  let p = loads.get(url);
  if (!p) {
    p = new Promise<boolean>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        (img.decode ? img.decode() : Promise.resolve()).then(
          () => resolve(true),
          () => resolve(true),
        );
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });
    loads.set(url, p);
  }
  return p;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function mountRoom() {
  const room = document.querySelector<HTMLElement>('[data-room]');
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  const ambient = document.querySelector<HTMLElement>('[data-ambient]');
  const dataEl = document.querySelector<HTMLScriptElement>('[data-wonders]');
  if (!room || !stage || !ambient) return;

  mountSmileBloom();

  const data: WonderData[] = JSON.parse(dataEl?.textContent || '[]');
  if (!data.length) return; // empty state is static

  const pauseBtn = document.querySelector<HTMLButtonElement>('[data-pause]');
  const shuffleBtn = document.querySelector<HTMLButtonElement>('[data-shuffle]');
  const holdBtn = document.querySelector<HTMLButtonElement>('[data-hold]');
  const lostMsg = document.querySelector<HTMLElement>('[data-lost-msg]');
  const foot = document.querySelector<HTMLElement>('[data-foot]');
  const label = document.querySelector<HTMLElement>('.room__label');
  const controls = [...document.querySelectorAll<HTMLElement>('.controls')];

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = prefersReduced();

  // ───────── state ─────────
  let clock = 0; // room time in ms, only advances while running
  let last = 0;
  let raf = 0;
  let paused = false; // whole room still (pause button)
  let held = false; // auto rotation resting on a photo the visitor picked
  let nextAdvance = CYCLE_MS;
  let shuffling = false;
  let nextTopUp = 2500;
  const featuredThisRound = new Set<number>();

  const items: Item[] = [];
  const broken = new Set<number>();
  let bag: number[] = [];
  let pendingEntries = 0;
  let featured: Item | null = null;

  // ───────── layout ─────────
  let W = 0;
  let H = 0;
  let F = 300; // featured size
  let FC = { x: 0, y: 0 }; // featured centre
  let floatSize = 100;
  let targetFloaters = 0;
  let zones: Rect[] = [];

  function measure() {
    W = window.innerWidth;
    H = room!.clientHeight || window.innerHeight;
    const small = W < 600;
    const footTop = foot ? foot.getBoundingClientRect().top : H - 160;
    const labelBottom = label ? label.getBoundingClientRect().bottom : 90;
    const top = labelBottom + (small ? 18 : 14);
    const bottom = footTop - (small ? 18 : 22);
    const avail = Math.max(120, bottom - top);
    // the holding indicator always has its place under the photo, so nothing moves when it appears
    const slot = HOLD_GAP + HOLD_H;
    F = Math.round(Math.min(small ? W * 0.64 : W * 0.36, (avail - slot) * (small ? 0.7 : 0.84), 560));
    FC = { x: W / 2, y: top + (avail - slot) / 2 };
    if (holdBtn) holdBtn.style.top = `${Math.round(FC.y + F / 2 + HOLD_GAP)}px`;

    const area = W * H;
    const wanted = small ? 4 : W < 1024 ? 6 : clamp(Math.round(area / 115000), 8, 12);
    targetFloaters = Math.max(0, Math.min(wanted, data.length - broken.size - 1));
    floatSize = Math.round(small ? clamp(W * 0.17, 54, 74) : clamp(Math.min(W, H * 1.4) * 0.085, 72, 126));

    // places floating photos keep clear of
    zones = [];
    const pad = small ? 10 : 22;
    zones.push({ x: FC.x - F / 2 - pad, y: FC.y - F / 2 - pad, w: F + pad * 2, h: F + pad * 2 + HOLD_GAP + HOLD_H + 12 });
    const add = (el: Element | null, p = 12) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) zones.push({ x: r.left - p, y: r.top - p, w: r.width + p * 2, h: r.height + p * 2 });
    };
    add(foot, 14);
    add(label, 10);
    add(document.querySelector('.site-header__home'), 10);
    controls.forEach((c) => add(c, 10));
  }

  // ───────── bag: the random sequence ─────────
  const inRoom = (idx: number) => items.some((it) => it.idx === idx);

  function nextFromBag(): number | null {
    for (let round = 0; round < 2; round++) {
      const i = bag.findIndex((idx) => !inRoom(idx) && !broken.has(idx));
      if (i >= 0) return bag.splice(i, 1)[0];
      // bag spent (or everything left is already in the room): a fresh round
      const fresh = shuffle(data.map((_, idx) => idx).filter((idx) => !broken.has(idx)));
      if (!fresh.length) return null;
      bag = fresh;
    }
    return null;
  }

  /** Warm the next couple of entries and the next featured photo. */
  function lookAhead() {
    bag.filter((idx) => !inRoom(idx) && !broken.has(idx))
      .slice(0, 2)
      .forEach((idx) => preload(data[idx].thumb));
    const next = nextFeaturedCandidate();
    if (next) preloadFull(next);
  }

  function preloadFull(it: Item) {
    preload(data[it.idx].full).then((ok) => {
      if (ok) it.hasFull = true;
    });
  }

  // ───────── geometry helpers ─────────
  function inZonePenalty(x: number, y: number, r: number) {
    let px = 0;
    let py = 0;
    for (const z of zones) {
      const cx = clamp(x, z.x, z.x + z.w);
      const cy = clamp(y, z.y, z.y + z.h);
      let dx = x - cx;
      let dy = y - cy;
      let d = Math.hypot(dx, dy);
      if (d === 0) {
        // centre inside the zone: push out the short way
        const left = x - z.x;
        const right = z.x + z.w - x;
        const up = y - z.y;
        const down = z.y + z.h - y;
        const m = Math.min(left, right, up, down);
        if (m === left) dx = -1;
        else if (m === right) dx = 1;
        else if (m === up) dy = -1;
        else dy = 1;
        d = 0.0001;
        px += dx * (r + m);
        py += dy * (r + m);
        continue;
      }
      if (d < r) {
        px += (dx / d) * (r - d);
        py += (dy / d) * (r - d);
      }
    }
    // edges: a soft wall, never a bounce
    const m = r + 8;
    if (x < m) px += m - x;
    if (x > W - m) px -= x - (W - m);
    const topM = r + 6;
    if (y < topM) py += topM - y;
    if (y > H - m) py -= y - (H - m);
    return { px, py };
  }

  function spotScore(x: number, y: number, r: number, ignore?: Item) {
    const { px, py } = inZonePenalty(x, y, r);
    if (Math.hypot(px, py) > 0.5) return -Infinity;
    let best = Infinity;
    for (const it of items) {
      if (it === ignore || it.mode === 'leaving' || it === featured) continue;
      const d = Math.hypot(it.x - x, it.y - y) - (it.size + r * 2) / 2;
      best = Math.min(best, d);
    }
    return best === Infinity ? 1000 : best;
  }

  /** The emptiest free spot in the room, best of a handful of random tries. */
  function freeSpot(size: number, ignore?: Item) {
    const r = size / 2;
    let best = { x: rand(r, W - r), y: rand(r, H - r), s: -Infinity };
    for (let i = 0; i < 40; i++) {
      const x = rand(r + 8, W - r - 8);
      const y = rand(r + 8, H - r - 8);
      const s = spotScore(x, y, r, ignore) + Math.random() * 6;
      if (s > best.s) best = { x, y, s };
    }
    return best;
  }

  // ───────── items ─────────
  function makeItem(idx: number): Item {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'wonder';
    el.setAttribute('aria-label', 'a little wonder, bring it closer');
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.src = data[idx].thumb;
    el.append(img);
    const depth = rand(0.78, 1.12);
    const glow = pastelGlow(data[idx].palette);
    el.style.setProperty('--glow', glow);
    const heading = rand(0, Math.PI * 2);
    const speed = rand(SPEED_MIN, SPEED_MAX);
    const it: Item = {
      idx,
      el,
      img,
      mode: 'entering',
      enteredAt: clock,
      x: 0,
      y: 0,
      vx: Math.cos(heading) * speed,
      vy: Math.sin(heading) * speed,
      heading,
      speed,
      turn: rand(0, 1000),
      size: Math.round(floatSize * depth),
      baseRot: rand(-7, 7),
      bob: rand(0, Math.PI * 2),
      bobRate: (Math.PI * 2) / rand(FLOAT_PERIOD_MIN, FLOAT_PERIOD_MAX),
      hover: 0,
      hovering: false,
      tween: null,
      pose: { x: 0, y: 0, size: 10, rot: 0, opacity: 0, blur: 0 },
      glow,
      hasFull: false,
    };
    el.style.zIndex = String(Math.round(depth * 10));
    el.addEventListener('click', () => select(it));
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') it.hovering = true;
    });
    el.addEventListener('pointerleave', () => (it.hovering = false));
    el.addEventListener('focus', () => (it.hovering = true));
    el.addEventListener('blur', () => (it.hovering = false));
    img.addEventListener('error', () => lose(it));
    return it;
  }

  /** A photo that failed to load leaves quietly and is never picked again. */
  function lose(it: Item) {
    if (broken.has(it.idx) && !items.includes(it)) return;
    broken.add(it.idx);
    remove(it);
    if (featured === it) featured = null;
    measure();
    if (!items.length && broken.size >= data.length && lostMsg) lostMsg.hidden = false;
  }

  function remove(it: Item) {
    const i = items.indexOf(it);
    if (i >= 0) items.splice(i, 1);
    if (document.activeElement === it.el) (featured?.el ?? pauseBtn)?.focus({ preventScroll: true });
    it.el.remove();
  }

  /** Float a new photo into the room. */
  async function enter(asFeatured = false, delay = 0) {
    const idx = nextFromBag();
    if (idx === null) return;
    if (!asFeatured) pendingEntries++;
    const ok = await preload(data[idx].thumb);
    if (delay) await wait(delay);
    if (!asFeatured) pendingEntries--;
    if (!ok) {
      broken.add(idx);
      measure();
      if (!asFeatured) topUp();
      return;
    }
    const it = makeItem(idx);
    items.push(it);
    stage!.append(it.el);
    it.enteredAt = clock;

    if (asFeatured) {
      it.mode = 'featuring';
      featured = it;
      noteFeatured(idx);
      it.el.classList.add('is-featured');
      it.el.setAttribute('aria-label', 'a little wonder, up close');
      it.img.alt = 'a little wonder';
      preloadFull(it);
      swapToFull(it);
      setAmbient(it);
      const to = featuredPose();
      tween(it, 'enter', reduced ? 700 : ENTER_MS, { ...to, size: to.size * 0.55, opacity: 0, blur: reduced ? 0 : 12 }, to);
      it.x = to.x;
      it.y = to.y;
      return;
    }

    const spot = freeSpot(it.size);
    it.x = spot.x;
    it.y = spot.y;
    const to: Pose = { x: spot.x, y: spot.y, size: it.size, rot: it.baseRot, opacity: 1, blur: 0 };
    let from: Pose;
    if (reduced) {
      from = { ...to, opacity: 0 };
    } else if (Math.random() < 0.4) {
      // from the side, as if it floated in from far away
      const fromLeft = spot.x < W / 2;
      from = {
        x: fromLeft ? -it.size : W + it.size,
        y: clamp(spot.y + rand(-80, 80), it.size, H - it.size),
        size: it.size * 0.7,
        rot: it.baseRot + rand(-10, 10),
        opacity: 0,
        blur: 4,
      };
    } else {
      // out of the dark behind
      from = { ...to, size: it.size * 0.3, opacity: 0, blur: 10, rot: it.baseRot * 0.4 };
    }
    tween(it, 'enter', reduced ? 700 : ENTER_MS, from, to);
  }

  function topUp() {
    if (shuffling) return;
    const floating = items.filter((it) => it.mode !== 'leaving' && it !== featured).length;
    let need = targetFloaters - floating - pendingEntries;
    let d = 0;
    while (need-- > 0) {
      enter(false, d);
      d += 450;
    }
  }

  function featuredPose(): Pose {
    return { x: FC.x, y: FC.y, size: F, rot: rand(-1.4, 1.4), opacity: 1, blur: 0 };
  }

  function tween(it: Item, kind: Tween['kind'], dur: number, from: Pose, to: Pose) {
    it.tween = { t0: clock, dur, from, to, kind };
    it.pose = { ...from };
  }

  function currentPose(it: Item): Pose {
    return { ...it.pose };
  }

  function swapToFull(it: Item) {
    const url = data[it.idx].full;
    preload(url).then((ok) => {
      if (ok && it.img.src !== new URL(url, location.href).href) it.img.src = url;
    });
  }

  function setAmbient(it: Item) {
    ambient!.style.setProperty('--amb', pastelGlow(data[it.idx].palette, 0.2));
  }

  /**
   * Who is featured next.
   * Big collections: the photo that has floated longest (entries follow the shuffle bag).
   * Small collections (everyone is already in the room): a random photo not yet featured
   * this round; planned one step ahead so its full image can preload.
   */
  let planned: Item | null = null;
  function nextFeaturedCandidate(): Item | null {
    const floating = items.filter((it) => it.mode === 'floating');
    if (!floating.length) return null;
    const outside = data.some((_, i) => !broken.has(i) && !inRoom(i));
    if (outside) return floating.reduce((a, b) => (b.enteredAt < a.enteredAt ? b : a));
    if (planned && floating.includes(planned) && !featuredThisRound.has(planned.idx)) return planned;
    const fresh = floating.filter((it) => !featuredThisRound.has(it.idx));
    const pool = fresh.length ? fresh : floating;
    planned = pool[Math.floor(Math.random() * pool.length)];
    return planned;
  }

  /** Make `it` the featured photo; the previous one drifts out (or back into the room). */
  function feature(it: Item) {
    const prev = featured;
    featured = it;
    noteFeatured(it.idx);
    it.mode = 'featuring';
    it.el.classList.add('is-featured');
    it.el.setAttribute('aria-label', 'a little wonder, up close');
    it.img.alt = 'a little wonder';
    it.el.style.zIndex = '20';
    swapToFull(it);
    setAmbient(it);
    tween(it, 'move', reduced ? 900 : IN_MS, currentPose(it), featuredPose());
    it.x = FC.x;
    it.y = FC.y;
    if (prev && prev !== it) release(prev);
    lookAhead();
  }

  function release(prev: Item) {
    prev.el.classList.remove('is-featured');
    prev.img.alt = '';
    prev.el.setAttribute('aria-label', 'a little wonder, bring it closer');
    // is there someone new waiting outside the room?
    const waiting = data.some((_, idx) => !broken.has(idx) && !inRoom(idx));
    if (waiting) {
      prev.mode = 'leaving';
      const a = rand(0, Math.PI * 2);
      const from = currentPose(prev);
      tween(prev, 'leave', reduced ? 700 : OUT_MS, from, {
        x: from.x + Math.cos(a) * F * 0.25,
        y: from.y + Math.sin(a) * F * 0.18 - F * 0.08,
        size: from.size * 0.62,
        rot: from.rot + rand(-6, 6),
        opacity: 0,
        blur: reduced ? 0 : 8,
      });
      if (document.activeElement === prev.el) featured?.el.focus({ preventScroll: true });
    } else {
      // small collection: it floats back into the room and waits its turn again
      prev.mode = 'returning';
      prev.enteredAt = clock;
      prev.el.style.zIndex = '9';
      const spot = freeSpot(prev.size, prev);
      prev.x = spot.x;
      prev.y = spot.y;
      tween(prev, 'move', reduced ? 900 : RETURN_MS, currentPose(prev), {
        x: spot.x,
        y: spot.y,
        size: prev.size,
        rot: prev.baseRot,
        opacity: 1,
        blur: 0,
      });
    }
  }

  // ───────── auto / manual / pause / shuffle ─────────
  function advance() {
    const next = nextFeaturedCandidate();
    if (next) feature(next);
  }

  /** Photos featured in the current round (a round = every photo featured once). */
  function noteFeatured(idx: number) {
    featuredThisRound.add(idx);
    const alive = data.length - broken.size;
    if (featuredThisRound.size >= alive) featuredThisRound.clear();
  }

  function select(it: Item) {
    if (shuffling || it.mode === 'leaving') return;
    if (paused) setPaused(false);
    // the photo already in focus (or on its way there): just keep it
    if (it === featured) {
      setHeld(true);
      return;
    }
    if (it.mode !== 'floating' && it.mode !== 'entering' && it.mode !== 'returning') return;
    setHeld(true);
    feature(it);
  }

  function setHeld(v: boolean) {
    held = v;
    room!.classList.toggle('is-holding', v);
    if (holdBtn) {
      holdBtn.setAttribute('aria-hidden', String(!v));
      holdBtn.tabIndex = v ? 0 : -1;
    }
    // back to auto: the next photo comes along after a gentle pause
    if (!v) nextAdvance = clock + CYCLE_MS / 2;
  }

  function setPaused(v: boolean) {
    paused = v;
    room!.classList.toggle('is-still', v);
    document.dispatchEvent(new CustomEvent('mintraverse:still', { detail: v }));
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', String(v));
      pauseBtn.setAttribute('aria-label', v ? 'resume the room' : 'pause the room');
      pauseBtn.title = v ? 'resume' : 'pause';
    }
    if (v) stop();
    else start();
  }

  function reshuffle() {
    if (shuffling) return;
    shuffling = true;
    if (paused) setPaused(false);
    setHeld(false);
    const leaving = items.slice();
    leaving.forEach((it, i) => {
      it.mode = 'leaving';
      const from = currentPose(it);
      // staggered, so it never feels like a slideshow cut
      const delay = reduced ? 0 : i * 60;
      it.tween = {
        t0: clock + delay,
        dur: reduced ? 600 : SHUFFLE_OUT_MS,
        from,
        to: { ...from, size: from.size * 0.6, opacity: 0, blur: reduced ? 0 : 8, y: from.y - 10 },
        kind: 'leave',
      };
    });
    featured = null;
    bag = shuffle(data.map((_, idx) => idx).filter((idx) => !broken.has(idx)));
    featuredThisRound.clear();
    window.setTimeout(() => {
      shuffling = false;
      // let the old room go before the new one arrives
      leaving.forEach((it) => remove(it));
      enter(true);
      topUp();
      nextAdvance = clock + CYCLE_MS;
    }, reduced ? 650 : SHUFFLE_OUT_MS + leaving.length * 60);
  }

  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

  // ───────── the frame ─────────
  function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t;
  }

  function step(dtMs: number) {
    clock += dtMs;
    const dt = dtMs / 1000;

    // keep the room filled (self-healing after resizes, failed loads, shuffles)
    if (clock >= nextTopUp) {
      nextTopUp = clock + 1000;
      topUp();
    }

    // auto rotation
    if (!held && !shuffling && clock >= nextAdvance) {
      nextAdvance = clock + CYCLE_MS;
      advance();
    }

    for (const it of items.slice()) {
      if (it.tween) {
        const tw = it.tween;
        const raw = clamp((clock - tw.t0) / tw.dur, 0, 1);
        if (clock < tw.t0) continue;
        let p: Pose;
        if (reduced) {
          // no travel: fade out where it was, fade in where it goes
          const at = raw < 0.5 ? tw.from : tw.to;
          const op = tw.kind === 'move' ? Math.abs(1 - 2 * raw) * (raw < 0.5 ? tw.from.opacity : tw.to.opacity) : lerp(tw.from.opacity, tw.to.opacity, raw);
          p = { ...at, opacity: op, blur: 0 };
        } else {
          const e = tw.kind === 'enter' ? ease.out(raw) : tw.kind === 'leave' ? ease.inOut(raw) : ease.inOut(raw);
          p = {
            x: lerp(tw.from.x, tw.to.x, e),
            y: lerp(tw.from.y, tw.to.y, e),
            size: lerp(tw.from.size, tw.to.size, e),
            rot: lerp(tw.from.rot, tw.to.rot, e),
            opacity: lerp(tw.from.opacity, tw.to.opacity, tw.kind === 'enter' ? ease.out(Math.min(1, raw * 1.4)) : e),
            blur: lerp(tw.from.blur, tw.to.blur, e),
          };
        }
        it.pose = p;
        if (raw >= 1) {
          it.tween = null;
          if (it.mode === 'leaving') {
            remove(it);
            topUp();
            continue;
          }
          if (it.mode === 'featuring') it.mode = 'featured';
          else if (it.mode === 'entering' && it !== featured) it.mode = 'floating';
          else if (it.mode === 'entering' && it === featured) it.mode = 'featured';
          else if (it.mode === 'returning') {
            it.mode = 'floating';
            it.el.style.zIndex = String(Math.round((it.size / floatSize) * 10));
          }
          if (it.mode === 'floating') {
            it.x = it.pose.x;
            it.y = it.pose.y;
          }
        }
      } else if (it.mode === 'floating' && !reduced) {
        drift(it, dt);
      } else if (it.mode === 'featured') {
        // the featured photo breathes a little, too
        it.bob += dt * it.bobRate;
        it.pose.x = FC.x;
        it.pose.y = FC.y + (reduced ? 0 : Math.sin(it.bob) * 5);
        it.pose.size = F;
      }
      render(it);
    }
  }

  function drift(it: Item, dt: number) {
    // slow, wandering heading (layered sines, so it never looks like a screensaver bounce)
    it.turn += dt;
    it.heading += (Math.sin(it.turn * 0.17) * 0.32 + Math.sin(it.turn * 0.41 + 1.7) * 0.18) * dt;
    const r = it.size / 2;

    let { px, py } = inZonePenalty(it.x, it.y, r + 6);
    // keep a little space between photos (a touch of overlap is fine)
    for (const o of items) {
      if (o === it || o.mode === 'leaving' || o === featured) continue;
      const dx = it.x - o.x;
      const dy = it.y - o.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const min = (it.size + o.size) / 2 + 10;
      if (d < min) {
        px += (dx / d) * (min - d) * 0.6;
        py += (dy / d) * (min - d) * 0.6;
      }
    }
    if (px || py) {
      // turn gently away from whatever is in the way
      const away = Math.atan2(py, px);
      let diff = away - it.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      it.heading += diff * Math.min(1, dt * 0.7);
    }

    it.hover += ((it.hovering ? 1 : 0) - it.hover) * Math.min(1, dt * 2.2);
    const speed = it.speed * (1 - it.hover * 0.85);
    const tx = Math.cos(it.heading) * speed + px * 1.4;
    const ty = Math.sin(it.heading) * speed + py * 1.4;
    it.vx += (tx - it.vx) * Math.min(1, dt * 0.8);
    it.vy += (ty - it.vy) * Math.min(1, dt * 0.8);
    it.x += it.vx * dt;
    it.y += it.vy * dt;

    it.bob += dt * it.bobRate;
    it.pose.x = it.x + Math.cos(it.bob * 0.5) * 4;
    it.pose.y = it.y + Math.sin(it.bob) * 7;
    it.pose.size = it.size * (1 + it.hover * 0.05);
    it.pose.rot = it.baseRot + Math.sin(it.bob) * 2.2;
    it.pose.opacity = 1;
    it.pose.blur = 0;
  }

  function render(it: Item) {
    const p = it.pose;
    const s = Math.max(1, p.size);
    const st = it.el.style;
    st.width = `${s}px`;
    st.height = `${s}px`;
    st.fontSize = `${s / 10}px`;
    st.transform = `translate3d(${p.x - s / 2}px, ${p.y - s / 2}px, 0) rotate(${p.rot}deg)`;
    st.opacity = String(clamp(p.opacity, 0, 1));
    st.filter = p.blur > 0.2 ? `blur(${p.blur.toFixed(1)}px)` : '';
  }

  function frame(now: number) {
    const dt = Math.min(50, now - last);
    last = now;
    step(dt);
    raf = requestAnimationFrame(frame);
  }

  let running = false;
  function start() {
    if (running || paused || document.hidden) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  // ───────── wiring ─────────
  pauseBtn?.addEventListener('click', () => setPaused(!paused));
  holdBtn?.addEventListener('click', () => setHeld(false));
  shuffleBtn?.addEventListener('click', reshuffle);

  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);

  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const before = targetFloaters;
      measure();
      floatResize();
      if (targetFloaters < before) trimFloaters();
      else topUp();
    }, 120);
  };
  window.addEventListener('resize', onResize, { passive: true });

  function floatResize() {
    for (const it of items) {
      if (it.mode === 'floating') {
        it.x = clamp(it.x, it.size / 2, W - it.size / 2);
        it.y = clamp(it.y, it.size / 2, H - it.size / 2);
      }
    }
  }

  function trimFloaters() {
    const floating = items.filter((it) => it.mode === 'floating').sort((a, b) => b.enteredAt - a.enteredAt);
    let extra = floating.length - targetFloaters;
    for (const it of floating) {
      if (extra-- <= 0) break;
      it.mode = 'leaving';
      const from = currentPose(it);
      tween(it, 'leave', 800, from, { ...from, opacity: 0, size: from.size * 0.6 });
      bag.unshift(it.idx); // it hasn't been featured yet: keep its turn
    }
  }

  const onMotion = () => {
    reduced = prefersReduced();
  };
  motionQuery.addEventListener('change', onMotion);

  window.addEventListener('pagehide', () => {
    stop();
    window.clearTimeout(resizeTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);
    motionQuery.removeEventListener('change', onMotion);
    document.dispatchEvent(new CustomEvent('mintraverse:still', { detail: false }));
  });
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('resize', onResize, { passive: true });
      start();
    }
  });

  // ───────── open the room ─────────
  measure();
  document.fonts?.ready.then(() => measure()); // the foot's height settles once fonts arrive
  bag = shuffle(data.map((_, idx) => idx));
  enter(true);
  topUp();
  nextAdvance = CYCLE_MS;
  start();
}

/** The visitor's reduced-motion setting. */
function prefersReduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ───────── Smile Bloom ─────────
const SPARK = 'M12 1.5c.5 4.6 1.9 6.9 4.6 8.4 1.2.6 2.6 1 4.4 1.1-4.6.5-6.9 1.9-8.4 4.6-.6 1.2-1 2.6-1.1 4.4-.5-4.6-1.9-6.9-4.6-8.4C5.7 11 4.3 10.6 2.5 10.5c4.6-.5 6.9-1.9 8.4-4.6.6-1.2 1-2.6 1.1-4.4z';
const HEART = 'M12 20.3s-7.6-4.6-9-9.4C2 7.4 4.3 4.6 7.3 4.6c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3 0 5.3 2.8 4.3 6.3-1.4 4.8-9 9.4-9 9.4z';
const BLOOM_COLOURS = ['#F0CF7E', '#85E0D4', '#B4A7D6']; // soft gold, aqua splash, cosmic lavender

function mountSmileBloom() {
  const wrap = document.querySelector<HTMLElement>('[data-smile]');
  const btn = document.querySelector<HTMLButtonElement>('[data-smile-btn]');
  const ask = document.querySelector<HTMLButtonElement>('[data-smile-ask]');
  const done = document.querySelector<HTMLElement>('[data-smile-done]');
  if (!wrap || !btn || !ask || !done) return;

  const bloom = () => {
    const first = !wrap.classList.contains('is-bloomed');
    wrap.classList.add('is-bloomed');
    btn.setAttribute('aria-label', 'one smile unlocked! tap to bloom again');
    if (first) {
      // both messages share one reserved cell: swapping them never moves anything
      if (document.activeElement === ask) btn.focus({ preventScroll: true });
      ask.setAttribute('aria-hidden', 'true');
      ask.tabIndex = -1;
      done.setAttribute('aria-hidden', 'false');
    }
    btn.classList.remove('is-bouncing');
    void btn.offsetWidth;
    btn.classList.add('is-bouncing');
    if (!prefersReduced()) burst(btn);
  };

  btn.addEventListener('click', bloom);
  ask.addEventListener('click', bloom);
  btn.addEventListener('animationend', () => btn.classList.remove('is-bouncing'));
}

/**
 * A small ring of sparkles around the smile, drifting outwards and fading.
 * Kept low and wide, so nothing rises over the signature above.
 */
function burst(origin: HTMLElement) {
  const r = origin.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  // never rise over the signature: sparkles stay below the tagline's last line
  const tag = document.querySelector('.tagline')?.getBoundingClientRect();
  const ceiling = tag ? tag.bottom + 4 : -Infinity;
  const count = 11 + Math.floor(Math.random() * 4); // 11–14
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const heart = Math.random() < 0.2;
    const colour = BLOOM_COLOURS[Math.floor(Math.random() * BLOOM_COLOURS.length)];
    // a mix of small and medium twinkles (about 15% larger than before)
    const medium = !heart && Math.random() < 0.45;
    const size = heart ? rand(8, 10.5) : medium ? rand(11, 14) : rand(6.5, 9);
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('width', String(size));
    el.setAttribute('height', String(size));
    el.setAttribute('aria-hidden', 'true');
    el.classList.add('bloom-particle');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', heart ? HEART : SPARK);
    path.setAttribute('fill', colour);
    el.append(path);
    el.style.filter = `drop-shadow(0 0 ${(size / 2.2).toFixed(1)}px ${colour})`;
    document.body.append(el);

    // evenly around the icon with a little jitter; a wide ellipse, flatter on top
    const angle = i * step + rand(-0.25, 0.25);
    const up = Math.sin(angle) < 0;
    const dx = Math.cos(angle) * rand(44, 82);
    let dy = Math.sin(angle) * (up ? rand(18, 30) : rand(26, 44));
    const x0 = cx - size / 2;
    const y0 = cy - size / 2;
    if (up) dy = Math.max(dy, ceiling - y0); // clip the rise at the signature
    const dur = rand(1300, 1900);
    const spin = rand(-50, 50);
    const peak = rand(0.7, 0.95);
    const anim = el.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.3) rotate(0deg)`, opacity: 0 },
        { transform: `translate(${x0 + dx * 0.5}px, ${y0 + dy * 0.5}px) scale(1.1) rotate(${spin * 0.4}deg)`, opacity: peak, offset: 0.28 },
        { transform: `translate(${x0 + dx * 0.8}px, ${y0 + dy * 0.8}px) scale(0.9) rotate(${spin * 0.75}deg)`, opacity: peak * 0.75, offset: 0.62 },
        { transform: `translate(${x0 + dx}px, ${y0 + dy}px) scale(0.6) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: dur, easing: 'cubic-bezier(0.33, 1, 0.68, 1)', delay: rand(0, 120), fill: 'both' },
    );
    anim.onfinish = () => el.remove();
    anim.oncancel = () => el.remove();
  }
}
