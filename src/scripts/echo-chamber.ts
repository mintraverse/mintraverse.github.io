/**
 * Soundwaves · 02 live frequencies · the echo chamber (Phase 02A).
 *
 * Each concert is one night held inside a ring of light. The night in focus sits close; the nights
 * before and after float further away, smaller, dimmer and softer. Choosing another night pulls it
 * in from the distance while the current one drifts back (depth + a little sideways travel, no
 * rotation: not a coverflow). On arrival one thin echo spreads out and dissolves.
 *
 * Input is its own: click a distant ring, ‹ ›, ← → / Home / End inside the chamber, a sideways
 * swipe or trackpad gesture over it (one gesture = one night, momentum never skips). The tuner above
 * ignores gestures that start in here. Latest choice wins; nothing waits for an animation.
 * Reduced motion: nights change in place, no travel, no echo, no breathing.
 */
import type { LiveMemory } from '../lib/live-frequencies';
import { tonightsEcho } from './tonights-echo';

export interface EchoChamber {
  /** memories, oldest night first. Returns whether the chamber has anything to show */
  setMemories(list: LiveMemory[]): boolean;
  readonly size: number;
  /** a new tune in: a new visit. The kept night is forgotten (tonight's echo again) */
  newVisit(): void;
  /** on the way to 02. 'first' (first discovery): a distant star appears where the night will be.
   *  'return': nothing yet; the chamber comes back from the dark on reveal */
  prepare(mode: 'first' | 'return'): void;
  /** signal found: the distant star's light opens a little (first discovery only) */
  found(): void;
  /** tuned to 02: the chamber gathers after `delay` ms (the empty-state slot of the ritual) */
  reveal(delay: number): void;
  /** tuned away: it dissolves with the other words, then leaves the layout */
  conceal(): void;
}

const MOVE_EASE = (() => {
  // cubic-bezier(0.45, 0, 0.25, 1), the tuner's travel curve: soft start, soft stop, no overshoot
  const [x1, y1, x2, y2] = [0.45, 0, 0.25, 1];
  const c = (a1: number, a2: number, t: number) => 3 * a1 * (1 - t) ** 2 * t + 3 * a2 * (1 - t) * t * t + t ** 3;
  return (x: number) => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2;
      if (c(x1, x2, m) < x) lo = m;
      else hi = m;
    }
    return c(y1, y2, (lo + hi) / 2);
  };
})();

/** one table for every pace in the chamber */
const PACE = {
  travel: 1250, // one night further
  travelPerExtra: 220, // each extra night on the same trip
  travelMax: 1900,
  metaOut: 600, // the old name, date and place dissolve…
  metaIn: 1100, // …the new ones gather, from ~70 % of the trip
  metaAt: 0.7,
  echo: 2600, // the arrival echo spreads and dissolves
  glow: 1400, // the night's colour in the air
  reveal: 2000, // the whole chamber gathers when 02 is found
  leave: 800, // and dissolves when tuned away (the same 800 ms as the tuner's words)
};
const SOFT = 'cubic-bezier(0.45, 0, 0.55, 1)'; // Quiet Corner's --ease-drift
/** first discovery: from the distant star to the night (ms after the reveal starts) */
const FIRST = {
  rings: 0, ringsIn: 2000, // two thin rings form out of the star's light
  halo: 300, haloIn: 2000,
  picture: 700, pictureIn: 1800, // the night itself appears inside
  seedOut: 1300, seedOutDur: 1600, // the star melts into the picture (no cover: it stays a while longer, into the quiet light)
  seedOutNoCover: 1700, seedOutNoCoverDur: 2200,
  sides: 1500, sidesIn: 2000, // the other nights, further away
  words: 2200, wordsIn: 1400,
  nav: 2500, navIn: 1400,
};
/** returning: the room kept the night you left on; it comes back from the dark */
const RETURN = {
  rings: 0, ringsIn: 1500,
  picture: 150, pictureIn: 1700, // the same picture brightens back
  sides: 550, sidesIn: 1500,
  echo: 900, // one soft arrival echo, a hello
  words: 650, wordsIn: 1200,
  nav: 850, navIn: 1200,
};
/** the last echo, the first time the end of the room is seen in this visit */
const CODA = {
  dwell: 450, // the end of the room must stay in view this long before it begins (a passing glance doesn't count)
  barsIn: 1000, barsStagger: 22, // the bars come out of the dark, left to right
  lightAt: 500, light: 1900, // one small peach light crosses them and melts after the last bar
  calm: 1200, // then everything settles to a faint, still waveform
  lineAt: 2500, line: 1400, // some nights, i go back for the music.
  line2At: 3400, line2: 1600, // (a breath) some nights, i go back for who i was.
};

const padTo = (n: number, digits: number) => String(n).padStart(digits, '0');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "12 dec 2015" · "dec 2015" · "2015" · "" (a night whose date is not remembered shows only its place) */
const nightLabel = (iso: string) => {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (y && m && d) return `${d} ${MONTHS[m - 1]} ${y}`;
  if (y && m) return `${MONTHS[m - 1]} ${y}`;
  return y ? String(y) : '';
};

/** depth by distance from focus (|o| = 0, 1, 2, 3): where a night floats and how much light it gets */
const DEPTH = {
  scale: [1, 0.44, 0.27, 0.18],
  opacity: [1, 0.42, 0.15, 0],
  bright: [1, 0.6, 0.45, 0.4],
  blur: [0, 1.1, 2.1, 3],
  lift: [0, -0.05, -0.09, -0.11], // × D: distant nights float a little higher
};
const lerpTable = (t: number[], a: number) => {
  const i = Math.min(t.length - 2, Math.floor(a));
  const f = Math.min(1, a - i);
  return t[i] + (t[i + 1] - t[i]) * f;
};

export function createEchoChamber(root: HTMLElement, opts: { reduce: MediaQueryList; base: string }): EchoChamber {
  const q = <T extends Element>(s: string) => root.querySelector(s) as T;
  const space = q<HTMLElement>('[data-ec-space]');
  const field = q<HTMLElement>('[data-ec-field]');
  const ripples = q<HTMLElement>('[data-ec-ripples]');
  const glows = [...root.querySelectorAll<HTMLElement>('[data-ec-glow]')];
  const meta = q<HTMLElement>('[data-ec-meta]');
  const tonightEl = q<HTMLElement>('[data-ec-tonight]');
  const titleEl = q<HTMLElement>('[data-ec-title]');
  const artistEl = q<HTMLElement>('[data-ec-artist]');
  const whenEl = q<HTMLElement>('[data-ec-when]');
  const nav = q<HTMLElement>('[data-ec-nav]');
  const prev = q<HTMLButtonElement>('[data-ec-prev]');
  const next = q<HTMLButtonElement>('[data-ec-next]');
  const nowEl = q<HTMLElement>('[data-ec-now]');
  const totalEl = q<HTMLElement>('[data-ec-total]');
  const markEl = q<HTMLElement>('[data-ec-mark]');
  const label = q<HTMLElement>('.ec__label');
  const future = q<HTMLElement>('[data-ec-future]');
  const seed = q<HTMLElement>('[data-ec-seed]');
  const seedHalo = q<HTMLElement>('[data-ec-seed-halo]');
  const coda = q<HTMLElement>('[data-ec-coda]');
  const bars = [...root.querySelectorAll<SVGLineElement>('.ec__bar')];
  const replayBtn = q<HTMLButtonElement>('[data-ec-replay]');
  const farLight = q<SVGCircleElement>('[data-ec-wave-far]');
  const who = q<HTMLElement>('[data-ec-who]');
  const waveLight = q<SVGCircleElement>('[data-ec-wave-light]');
  const codaLines = [...root.querySelectorAll<HTMLElement>('[data-ec-line]')];
  const live = q<HTMLElement>('[data-ec-live]');
  const cue = document.querySelector<HTMLElement>('[data-ec-cue]');
  const reduce = opts.reduce;

  let list: LiveMemory[] = [];
  let mems: HTMLElement[] = [];
  let tonightId: string | null = null;
  let focusF = 0; // the focus as it travels (fractional while moving)
  let target = 0; // the latest choice
  let shown = -1; // whose words are on screen
  let raf = 0;
  let D = 300; // the near ring's diameter
  let W = 800;
  let glowTop = 0;
  let visible = false;
  let revealTimer = 0;
  let hideTimer = 0;
  let kept: string | null = null; // the night you left on, in this visit only (memory, never storage)
  let mode: 'first' | 'return' | 'plain' = 'plain';
  let entrance: Animation[] = []; // the chamber's way in; released (fill: backwards) when done
  let timers: number[] = [];
  let ready = false; // the chamber has fully gathered: the last echo may begin
  let pulse: Animation | null = null;
  const anims = new Map<Element, Animation>();

  const fade = (el: Element, to: number, duration: number, delay = 0) => {
    const from = getComputedStyle(el).opacity;
    anims.get(el)?.cancel();
    const quick = reduce.matches;
    const a = el.animate([{ opacity: from }, { opacity: to }], {
      duration: quick ? 0 : duration,
      delay: quick ? 0 : delay,
      easing: SOFT,
      fill: 'both', // a delayed fade holds where it starts from until its moment
    });
    anims.set(el, a);
    return a;
  };

  // ───────── building the nights ─────────
  const imgSrc = (m: LiveMemory) =>
    m.cover ? (/^(data:|https?:|\/)/.test(m.cover.src) ? m.cover.src : `${opts.base.replace(/\/$/, '')}/${m.cover.src}`) : '';

  const build = () => {
    field.replaceChildren();
    mems = list.map((m, i) => {
      const el = document.createElement('div');
      el.className = 'ec__mem';
      el.dataset.i = String(i);
      el.setAttribute('aria-hidden', 'true'); // the words below carry the meaning for screen readers
      const tint = m.cover?.palette?.[0] ?? '#b4a7d6';
      el.style.setProperty('--tint', tint);
      el.innerHTML = `<span class="ec__halo"></span><span class="ec__window">${
        m.cover ? `<img alt="" decoding="async" draggable="false" data-src="${imgSrc(m)}" />` : '<span class="ec__nocover"><span>✦</span></span>'
      }</span><span class="ec__ring ec__ring--in"></span><span class="ec__ring ec__ring--out"></span>`;
      el.addEventListener('click', () => {
        if (swallowClick) return;
        go(i);
      });
      field.append(el);
      return el;
    });
  };

  /** only the nights near the focus load their picture (future: dozens of concerts) */
  const loadNear = (center: number) => {
    mems.forEach((el, i) => {
      if (Math.abs(i - center) > 2) return;
      const img = el.querySelector<HTMLImageElement>('img[data-src]');
      if (img) {
        img.src = img.dataset.src!;
        img.removeAttribute('data-src');
      }
    });
  };

  // ───────── where every night floats ─────────
  /** the words keep the height of the tallest night, so changing night never moves the page */
  const reserveWords = () => {
    const probe = meta.cloneNode(true) as HTMLElement;
    probe.removeAttribute('data-ec-meta');
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:${meta.clientWidth}px;min-height:0;left:0;top:0`;
    probe.querySelectorAll('[style]').forEach((el) => ((el as HTMLElement).style.visibility = 'hidden'));
    root.append(probe);
    const t = probe.querySelector<HTMLElement>('.ec__title')!;
    const a = probe.querySelector<HTMLElement>('.ec__artist')!;
    const w = probe.querySelector<HTMLElement>('.ec__when')!;
    let h = 0;
    for (const m of list) {
      t.textContent = m.title;
      a.textContent = m.artist ?? '';
      w.textContent = [nightLabel(m.date), [m.venue, m.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
      h = Math.max(h, probe.offsetHeight);
    }
    probe.remove();
    meta.style.minHeight = `${Math.ceil(h)}px`;
  };

  const measure = () => {
    W = space.clientWidth || 800;
    const narrow = W < 640;
    D = Math.round(Math.max(180, Math.min(narrow ? W * 0.6 : W * 0.36, 360)));
    space.style.setProperty('--d', `${D}px`);
    reserveWords();
  };

  const place = () => {
    const X1 = Math.min(W * (W < 640 ? 0.42 : 0.33), D * 1.02);
    const X2 = Math.min(W * (W < 640 ? 0.56 : 0.45), D * 1.5);
    const xs = [0, X1, X2, X2 * 1.15];
    mems.forEach((el, i) => {
      const o = i - focusF;
      const a = Math.abs(o);
      if (a > 3) {
        el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = '';
      const s = Math.sign(o);
      const x = s * lerpTable(xs, a);
      const y = lerpTable(DEPTH.lift, a) * D;
      el.style.transform = `translate(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px)) scale(${lerpTable(DEPTH.scale, a).toFixed(4)})`;
      el.style.opacity = lerpTable(DEPTH.opacity, a).toFixed(3);
      const blur = lerpTable(DEPTH.blur, a);
      el.style.filter = `brightness(${lerpTable(DEPTH.bright, a).toFixed(3)})${blur > 0.05 ? ` blur(${blur.toFixed(2)}px)` : ''}`;
      el.style.zIndex = String(100 - Math.round(a * 10));
      el.style.setProperty('--near', Math.max(0, 1 - a).toFixed(3)); // ring light belongs to the near night
      // the nearest nights on either side: their picture ~10 % more visible (rings and the further nights unchanged)
      el.style.setProperty('--img', (1 + 0.1 * Math.max(0, 1 - Math.abs(a - 1))).toFixed(3));
      el.classList.toggle('is-near', a < 0.5);
      el.classList.toggle('is-reachable', a >= 0.5 && a <= 2.2);
    });
  };

  // ───────── the words under the near night ─────────
  const setGlow = (i: number) => {
    const tint = list[i]?.cover?.palette?.[0] ?? '#b4a7d6';
    const a = glows[glowTop];
    const b = glows[1 - glowTop];
    b.style.setProperty('--tint', tint);
    fade(a, 0, PACE.glow);
    fade(b, 1, PACE.glow);
    glowTop = 1 - glowTop;
  };

  const writeWords = (i: number) => {
    const m = list[i];
    shown = i;
    titleEl.textContent = m.title;
    artistEl.textContent = m.artist ?? '';
    artistEl.style.visibility = m.artist ? '' : 'hidden'; // keeps its line: nothing below moves
    whenEl.textContent = [nightLabel(m.date), [m.venue, m.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    const digits = Math.max(2, String(list.length).length);
    nowEl.textContent = padTo(i + 1, digits);
    totalEl.textContent = `${padTo(list.length, digits)} ${list.length === 1 ? 'night' : 'nights'}`;
    const isTonight = m.id === tonightId;
    tonightEl.style.visibility = isTonight ? '' : 'hidden';
    live.textContent = `night ${i + 1} of ${list.length}. ${m.title}${m.artist ? `, ${m.artist}` : ''}. ${whenEl.textContent}.${
      isTonight ? " tonight's echo." : ''
    }`;
  };
  const setSteps = (i: number) => {
    prev.disabled = i <= 0;
    next.disabled = i >= list.length - 1;
  };

  const echoOut = () => {
    if (reduce.matches) return;
    const r = document.createElement('span');
    r.className = 'ec__ripple';
    ripples.append(r);
    const a = r.animate(
      [
        { opacity: 0.55, transform: 'translate(-50%, -50%) scale(1)' },
        { opacity: 0.22, transform: 'translate(-50%, -50%) scale(1.35)', offset: 0.45 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.75)' },
      ],
      { duration: PACE.echo, easing: 'cubic-bezier(0.3, 0.6, 0.35, 1)' },
    );
    a.onfinish = a.oncancel = () => r.remove();
  };
  const stopEchoes = () => ripples.querySelectorAll('.ec__ripple').forEach((r) => r.getAnimations().forEach((a) => a.cancel()));

  /** the night's words and its number on the counter change together, never in view */
  const wordsTo = (to: number, ms: number) => {
    fade(meta, to, ms);
    fade(nowEl, to, ms);
  };

  // ───────── travelling between nights ─────────
  const arrive = (i: number) => {
    mems.forEach((el, k) => el.classList.toggle('is-here', k === i));
    kept = list[i].id;
    echoOut();
    starAnswers();
  };

  /** arrived (never on a night only passed through): the counter's ✦ brightens once, softly */
  const starAnswers = () => {
    pulse?.cancel();
    if (reduce.matches) return;
    const rest = {
      color: 'color-mix(in oklab, var(--color-pale-peach) 62%, transparent)',
      textShadow: '0 0 6px color-mix(in oklab, var(--color-pale-peach) 30%, transparent)',
    };
    pulse = markEl.animate(
      [
        rest,
        {
          color: 'color-mix(in oklab, var(--color-pale-peach) 92%, transparent)',
          textShadow: '0 0 7px color-mix(in oklab, var(--color-pale-peach) 55%, transparent)',
          offset: 0.3,
        },
        rest,
      ],
      { duration: 1800, easing: SOFT },
    );
  };

  const go = (i: number) => {
    i = Math.max(0, Math.min(list.length - 1, i));
    if (i === target || !visible) return;
    target = i;
    setSteps(i);
    loadNear(i);
    setGlow(i);
    mems.forEach((el) => el.classList.remove('is-here')); // the idle breath stops while travelling
    stopEchoes();
    pulse?.cancel();
    cancelAnimationFrame(raf);
    raf = 0;
    if (shown !== i) wordsTo(0, PACE.metaOut);

    if (reduce.matches) {
      focusF = i;
      place();
      writeWords(i);
      wordsTo(1, 0);
      arrive(i);
      return;
    }
    const from = focusF;
    const dist = Math.abs(i - from);
    const dur = Math.min(PACE.travelMax, PACE.travel + PACE.travelPerExtra * Math.max(0, dist - 1));
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      focusF = from + (i - from) * MOVE_EASE(t);
      place();
      // the new words take the old words' place only once those are gone
      if (shown !== i && t >= PACE.metaAt && Number(getComputedStyle(meta).opacity) <= 0.01) {
        writeWords(i);
        wordsTo(1, PACE.metaIn);
      }
      if (t < 1) raf = requestAnimationFrame(step);
      else {
        raf = 0;
        if (shown !== i) {
          writeWords(i);
          wordsTo(1, PACE.metaIn);
        }
        arrive(i);
      }
    };
    raf = requestAnimationFrame(step);
  };
  const current = () => target;

  // ───────── input: only for the chamber ─────────
  prev.addEventListener('click', () => go(current() - 1));
  next.addEventListener('click', () => go(current() + 1));
  root.addEventListener('keydown', (e) => {
    if (list.length < 2) return;
    const keys: Record<string, number> = { ArrowLeft: current() - 1, ArrowRight: current() + 1, Home: 0, End: list.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault(); // these keys belong to the chamber while focus is in here
    go(keys[e.key]);
  });

  // swipes move the nights themselves: fingers left draw the next (later) night in from the right
  const stepFromFingers = (fingerDx: number) => go(current() + (fingerDx < 0 ? 1 : -1));

  let sx = 0;
  let sy = 0;
  let swiping = false;
  let swallowClick = false;
  space.addEventListener('pointerdown', (e) => {
    swallowClick = false;
    if (e.pointerType === 'mouse' || !e.isPrimary || list.length < 2) return;
    swiping = true;
    sx = e.clientX;
    sy = e.clientY;
  });
  space.addEventListener('pointercancel', () => (swiping = false));
  space.addEventListener('pointerup', () => (swiping = false));
  space.addEventListener('pointermove', (e) => {
    if (!swiping || !e.isPrimary) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.abs(dx) >= 28 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
      swiping = false;
      swallowClick = true;
      stepFromFingers(dx);
    }
  });

  // trackpad: the same rules as the tuner (one gesture = one step, momentum can't step again)
  const GAP = 110;
  const INTENT = 22;
  let gx = 0;
  let gy = 0;
  let used = false;
  let lastT = 0;
  let lastAbs = 0;
  let fadingWheel = false;
  root.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || list.length < 2 || !visible) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientWidth : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const now = performance.now();
      const abs = Math.abs(dx);
      if (now - lastT > GAP) {
        gx = gy = 0;
        used = false;
        fadingWheel = false;
      } else if (used) {
        if (abs < lastAbs) fadingWheel = true;
        else if (fadingWheel && abs > lastAbs + 4 && abs > 6) {
          gx = gy = 0;
          used = false;
          fadingWheel = false;
        }
      }
      lastT = now;
      lastAbs = abs;
      if (used) return;
      gx += dx;
      gy += dy;
      if (Math.abs(gx) >= INTENT && Math.abs(gx) > 1.3 * Math.abs(gy)) {
        used = true;
        const inverted = (e as WheelEvent & { webkitDirectionInvertedFromDevice?: boolean }).webkitDirectionInvertedFromDevice;
        const naturalOn = inverted ?? true;
        stepFromFingers(naturalOn ? -gx : gx);
      }
    },
    { passive: true },
  );

  new ResizeObserver(() => {
    if (!visible) return;
    measure();
    place();
  }).observe(space);

  // the cue at the foot of the first screen leaves once you start to look down
  const scroller = root.closest<HTMLElement>('[data-sw]');
  scroller?.addEventListener(
    'scroll',
    () => {
      if (!cue || !visible) return;
      cue.classList.toggle('is-away', scroller.scrollTop > 24);
    },
    { passive: true },
  );

  // ───────── the chamber's ways in ─────────
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const clearEntrance = () => {
    entrance.forEach((a) => a.cancel());
    entrance = [];
  };
  /** the night `i` in focus, its words written, nothing travelling */
  const settle = (i: number) => {
    cancelAnimationFrame(raf);
    raf = 0;
    focusF = target = i;
    loadNear(i);
    place();
    writeWords(i);
    setSteps(i);
    glows.forEach((g, k) => {
      g.style.setProperty('--tint', list[i].cover?.palette?.[0] ?? '#b4a7d6');
      fade(g, k === glowTop ? 1 : 0, 0);
    });
    wordsTo(1, 0);
    mems.forEach((el, k) => el.classList.toggle('is-here', k === i));
    kept = list[i].id;
  };
  /** every part of the room that arrives on its own, held in the dark until its moment */
  const parts = () => [label, ...glows, ...mems.flatMap((m) => [...m.children]), meta, nowEl, nav, future, coda];
  const hold = (dark: boolean) => {
    clearEntrance();
    if (!dark) return;
    for (const el of parts()) entrance.push((el as HTMLElement).animate([{ opacity: 0 }], { duration: 0, fill: 'forwards' }));
  };
  const enter = (el: Element, from: Keyframe, at: number, ms: number) =>
    entrance.push(
      (el as HTMLElement).animate([{ opacity: 0, ...from }, { opacity: 1 }], { duration: ms, delay: at, easing: SOFT, fill: 'backwards' }),
    );
  const open = () => {
    visible = true;
    root.inert = false;
  };
  const isReady = () => {
    ready = true;
    codaMaybe();
  };

  /** first discovery: the star's light opens into rings, the night appears, the star melts into it */
  const enterFromStar = (d: number) => {
    const c = mems[target];
    const [halo, win, ringIn, ringOut] = [...c.children];
    const others = mems.filter((m) => m !== c).flatMap((m) => [...m.children]);
    hold(false);
    // seed's opened halo stays open while the night forms
    entrance.push(seedHalo.animate([{ scale: 1 }], { duration: 0, fill: 'forwards' }));
    fade(root, 1, 0);
    fade(seed, 1, 0);
    enter(label, {}, d, PACE.reveal);
    enter(ringIn, { scale: 0.3 }, d + FIRST.rings, FIRST.ringsIn);
    enter(ringOut, { scale: 0.24 }, d + FIRST.rings + 120, FIRST.ringsIn + 200);
    enter(halo, { scale: 0.5 }, d + FIRST.halo, FIRST.haloIn);
    enter(win, { scale: 0.86 }, d + FIRST.picture, FIRST.pictureIn);
    glows.forEach((g) => enter(g, {}, d + FIRST.picture, FIRST.pictureIn));
    const noCover = !list[target].cover;
    const out = noCover ? FIRST.seedOutNoCover : FIRST.seedOut;
    const outDur = noCover ? FIRST.seedOutNoCoverDur : FIRST.seedOutDur;
    fade(seed, 0, outDur, d + out);
    others.forEach((el) => enter(el, {}, d + FIRST.sides, FIRST.sidesIn));
    enter(meta, {}, d + FIRST.words, FIRST.wordsIn);
    enter(nowEl, {}, d + FIRST.words, FIRST.wordsIn);
    enter(nav, {}, d + FIRST.nav, FIRST.navIn);
    enter(future, {}, d + FIRST.nav, FIRST.navIn);
    enter(coda, {}, d + FIRST.nav, FIRST.navIn);
    later(open, d + FIRST.rings);
    later(isReady, d + FIRST.nav + FIRST.navIn);
  };

  /** returning: the same night comes back from the dark and says hello with one soft echo */
  const enterAgain = (d: number) => {
    const c = mems[target];
    const [halo, win, ringIn, ringOut] = [...c.children];
    const others = mems.filter((m) => m !== c).flatMap((m) => [...m.children]);
    hold(false);
    fade(seed, 0, 0);
    fade(root, 0, 0);
    fade(root, 1, 0, d);
    enter(label, {}, d, RETURN.ringsIn);
    [halo, ringIn, ringOut].forEach((el) => enter(el, {}, d + RETURN.rings, RETURN.ringsIn));
    enter(win, { filter: 'brightness(0.25)' }, d + RETURN.picture, RETURN.pictureIn);
    glows.forEach((g) => enter(g, {}, d + RETURN.picture, RETURN.pictureIn));
    others.forEach((el) => enter(el, {}, d + RETURN.sides, RETURN.sidesIn));
    enter(meta, {}, d + RETURN.words, RETURN.wordsIn);
    enter(nowEl, {}, d + RETURN.words, RETURN.wordsIn);
    enter(nav, {}, d + RETURN.nav, RETURN.navIn);
    enter(future, {}, d + RETURN.nav, RETURN.navIn);
    enter(coda, {}, d + RETURN.nav, RETURN.navIn);
    later(open, d);
    later(echoOut, d + RETURN.echo);
    later(isReady, d + RETURN.nav + RETURN.navIn);
  };

  // ───────── the last echo: plays once per page visit, when the end of the room is really seen ─────────
  // Seen = the waveform and the first line are in the scroller's visible area (or, on a very short
  // screen, the room's end fills most of it), and stay there for a moment. Leaving before the words
  // begin puts it back, untold, for next time; once the first line has begun it finishes.
  let codaTold = false;
  let codaPlaying: Animation[] = [];
  let codaRaf = 0;
  let codaT0 = 0;
  let codaInView = false;
  let dwellTimer = 0;
  const restOf = (b: SVGLineElement) => Number(b.style.getPropertyValue('--o') || 1);
  const codaClear = () => {
    cancelAnimationFrame(codaRaf);
    codaRaf = 0;
    codaPlaying.forEach((a) => a.cancel());
    codaPlaying = [];
    bars.forEach((b) => {
      b.style.opacity = '';
      b.style.transform = '';
      b.style.stroke = '';
    });
    waveLight.style.opacity = '0';
  };
  const tell = () => {
    codaTold = true;
    codaClear();
    coda.classList.add('is-told');
    replayBtn.disabled = false; // just one more echo, from now on
  };
  /** tuned away, or looked away before the words began: not told yet, it can still be seen first */
  const codaStop = () => {
    clearTimeout(dwellTimer);
    echoStop();
    if (codaTold || !codaRaf) return;
    codaClear();
  };
  const codaPlay = () => {
    if (reduce.matches) return tell();
    codaClear();
    codaT0 = performance.now();
    const l1 = codaLines[0].animate([{ opacity: 0 }, { opacity: 1 }], { duration: CODA.line, delay: CODA.lineAt, easing: SOFT, fill: 'both' });
    const l2 = codaLines[1].animate([{ opacity: 0 }, { opacity: 1 }], { duration: CODA.line2, delay: CODA.line2At, easing: SOFT, fill: 'both' });
    codaPlaying = [l1, l2];
    l2.onfinish = () => tell();
    const xs = bars.map((b) => Number(b.getAttribute('x1')));
    const x0 = xs[0] - 6;
    const x1 = xs[xs.length - 1] + 4;
    const ease = (u: number) => u * u * (3 - 2 * u);
    const frame = (now: number) => {
      const t = now - codaT0;
      // the light's place on its way across, and how bright it is (forms, crosses, melts after the last bar)
      const u = Math.min(1, Math.max(0, (t - CODA.lightAt) / CODA.light));
      const lx = x0 + (x1 - x0) * (u < 1 ? u * (0.85 + 0.15 * u) : 1);
      const lo = t < CODA.lightAt ? 0 : u < 0.1 ? u / 0.1 : u > 0.88 ? Math.max(0, 1 - (u - 0.88) / 0.12) : 1;
      waveLight.setAttribute('cx', lx.toFixed(2));
      waveLight.style.opacity = (lo * 0.95).toFixed(3);
      // after the light has gone: the whole row settles to its faint resting light
      const settle = ease(Math.min(1, Math.max(0, (t - CODA.lightAt - CODA.light) / CODA.calm)));
      bars.forEach((b, k) => {
        const appear = ease(Math.min(1, Math.max(0, (t - k * CODA.barsStagger) / CODA.barsIn)));
        const near = lo > 0 ? Math.exp(-(((xs[k] - lx) / 11) ** 2)) * lo : 0; // the bar the light is passing
        const base = restOf(b) * (0.85 - 0.3 * settle);
        b.style.opacity = Math.min(1, appear * (base + (1 - base) * near * 0.9)).toFixed(3);
        b.style.transform = near > 0.01 ? `scaleY(${(1 + 0.13 * near).toFixed(3)})` : '';
        b.style.stroke = near > 0.05 ? `color-mix(in oklab, var(--color-pale-peach) ${Math.round(near * 70)}%, var(--color-cosmic-lavender))` : '';
      });
      if (t < CODA.lightAt + CODA.light + CODA.calm) codaRaf = requestAnimationFrame(frame);
      else codaRaf = -1; // the bars rest; the words finish on their own
    };
    codaRaf = requestAnimationFrame(frame);
  };
  // ───────── just one more echo: the waveform, played again by choice ─────────
  // A peach light crosses as the first time did; a fainter aqua one follows from far away; when it
  // reaches the end, "who i was." is lit for a moment. Only ever on a visitor's own press.
  // who i was. begins to glow at 2.6 s, while the aqua light is still on its way (it ends at 3.0 s)
  const ECHO = { peach: 2400, aquaAt: 600, aqua: 2400, whoAt: 2600, whoUp: 1200, whoDown: 1800 };
  let echoRaf = 0;
  let echoGlow: Animation | null = null;
  let echoT0 = 0;
  const glowOn = '0 0 6px color-mix(in oklab, var(--color-pale-peach) 85%, transparent), 0 0 22px color-mix(in oklab, var(--color-pale-peach) 55%, transparent)';
  const glowOff = '0 0 0 transparent, 0 0 0 transparent';
  const lightWho = (at: number, up: number, down: number) => {
    echoGlow = who.animate(
      [
        { textShadow: glowOff, easing: SOFT },
        { textShadow: glowOn, offset: up / (up + down), easing: SOFT },
        { textShadow: glowOff },
      ],
      { duration: up + down, delay: at },
    );
    return echoGlow;
  };
  const echoStop = () => {
    cancelAnimationFrame(echoRaf);
    echoRaf = 0;
    echoGlow?.cancel();
    echoGlow = null;
    coda.classList.remove('is-echoing');
    bars.forEach((b) => {
      b.style.opacity = '';
      b.style.transform = '';
      b.style.stroke = '';
    });
    waveLight.style.opacity = '0';
    farLight.style.opacity = '0';
  };
  const echoAgain = () => {
    if (!codaTold || echoRaf || echoGlow) return; // one echo at a time: a press during it is let go
    coda.classList.add('is-echoing');
    if (reduce.matches) {
      // no travelling light, no moving bars: the waveform brightens once, softly, and the words are lit
      const lift = bars.map((b) =>
        b.animate([{ opacity: restOf(b) * 0.55 }, { opacity: restOf(b) * 0.9, offset: 0.35 }, { opacity: restOf(b) * 0.55 }], { duration: 1400, easing: SOFT }),
      );
      lightWho(500, ECHO.whoUp, ECHO.whoDown).onfinish = () => {
        lift.forEach((a) => a.cancel());
        echoStop();
      };
      return;
    }
    const xs = bars.map((b) => Number(b.getAttribute('x1')));
    const x0 = xs[0] - 6;
    const x1 = xs[xs.length - 1] + 4;
    const across = (t: number, at: number, dur: number) => {
      const u = Math.min(1, Math.max(0, (t - at) / dur));
      const x = x0 + (x1 - x0) * (u < 1 ? u * (0.85 + 0.15 * u) : 1);
      const o = t < at ? 0 : u < 0.1 ? u / 0.1 : u > 0.88 ? Math.max(0, 1 - (u - 0.88) / 0.12) : 1;
      return { x, o };
    };
    const glow = lightWho(ECHO.whoAt, ECHO.whoUp, ECHO.whoDown);
    glow.onfinish = () => echoStop();
    echoT0 = performance.now();
    const frame = (now: number) => {
      const t = now - echoT0;
      const p = across(t, 0, ECHO.peach);
      const a = across(t, ECHO.aquaAt, ECHO.aqua);
      waveLight.setAttribute('cx', p.x.toFixed(2));
      waveLight.style.opacity = (p.o * 0.95).toFixed(3);
      farLight.setAttribute('cx', a.x.toFixed(2));
      farLight.style.opacity = (a.o * 0.45).toFixed(3); // a sound coming back from far away: about half as bright
      bars.forEach((b, k) => {
        const np = p.o > 0 ? Math.exp(-(((xs[k] - p.x) / 11) ** 2)) * p.o : 0;
        const na = a.o > 0 ? Math.exp(-(((xs[k] - a.x) / 13) ** 2)) * a.o * 0.45 : 0;
        const base = restOf(b) * 0.55;
        b.style.opacity = Math.min(1, base + (1 - base) * Math.max(np * 0.9, na)).toFixed(3);
        const lift = 1 + 0.13 * np + 0.03 * na;
        b.style.transform = lift > 1.001 ? `scaleY(${lift.toFixed(3)})` : '';
        b.style.stroke =
          np > 0.05 && np * 0.9 >= na
            ? `color-mix(in oklab, var(--color-pale-peach) ${Math.round(np * 70)}%, var(--color-cosmic-lavender))`
            : na > 0.03
              ? `color-mix(in oklab, var(--color-aqua-splash) ${Math.round(na * 90)}%, var(--color-cosmic-lavender))`
              : '';
      });
      if (t < ECHO.aquaAt + ECHO.aqua) echoRaf = requestAnimationFrame(frame);
      else {
        echoRaf = 0;
        // the lights are gone; the bars rest again while "who i was." holds its light
        bars.forEach((b) => {
          b.style.opacity = '';
          b.style.transform = '';
          b.style.stroke = '';
        });
        waveLight.style.opacity = '0';
        farLight.style.opacity = '0';
      }
    };
    echoRaf = requestAnimationFrame(frame);
  };
  replayBtn.addEventListener('click', echoAgain); // mouse, touch, Enter and Space: it's a real button

  const codaMaybe = () => {
    clearTimeout(dwellTimer);
    if (codaTold || codaRaf || !ready || !visible || !codaInView) return;
    dwellTimer = window.setTimeout(() => {
      if (codaInView && ready && visible && !codaTold && !codaRaf) codaPlay();
    }, reduce.matches ? 0 : CODA.dwell);
  };
  const wave = q<SVGSVGElement>('[data-ec-wave]');
  const scrollerEl = root.closest<HTMLElement>('[data-sw]');
  if ('IntersectionObserver' in window) {
    const seen = new Map<Element, IntersectionObserverEntry>();
    const watch = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => seen.set(e.target, e));
        const w = seen.get(wave);
        const l = seen.get(codaLines[0]);
        // the waveform whole and the first line mostly visible (both are small, so any screen can show them)
        const both = !!w && !!l && w.intersectionRatio > 0.95 && l.intersectionRatio > 0.6;
        const was = codaInView;
        codaInView = both;
        if (codaInView) codaMaybe();
        else {
          clearTimeout(dwellTimer);
          // looked away before the words began: not told yet, so it waits to be seen properly
          if (was && codaRaf && !codaTold && performance.now() - codaT0 < CODA.lineAt) codaClear();
        }
      },
      { root: scrollerEl, threshold: [0, 0.3, 0.6, 0.8, 0.95, 1] },
    );
    watch.observe(wave);
    watch.observe(codaLines[0]);
  } else codaInView = true;

  // ───────── the chamber as a whole ─────────
  const startAt = () => {
    const keep = kept ? list.findIndex((m) => m.id === kept) : -1;
    if (keep >= 0) return keep; // came back in the same visit: the night you left on
    const t = tonightId ? list.findIndex((m) => m.id === tonightId) : -1;
    return t >= 0 ? t : list.length - 1;
  };

  return {
    setMemories(l) {
      list = l;
      tonightId = tonightsEcho(l.map((m) => m.id));
      build();
      nav.hidden = l.length < 2;
      root.dataset.count = String(l.length);
      return l.length > 0;
    },
    get size() {
      return list.length;
    },
    newVisit() {
      kept = null;
    },
    prepare(m) {
      if (!list.length) return;
      mode = m;
      clearTimeout(hideTimer);
      clearTimers();
      if (reduce.matches || m === 'return') return; // returning: nothing shows before the reveal
      // first discovery: only a small star, far away, where the night will be
      settle(startAt());
      hold(true);
      root.inert = true;
      fade(root, 1, 0);
      fade(seed, 1, 1800, 500);
    },
    found() {
      if (mode !== 'first' || reduce.matches || !list.length) return;
      // signal found: the star's light opens out, gently
      entrance.push(
        seedHalo.animate([{ scale: 0.55 }, { scale: 1 }], { duration: 2600, easing: SOFT, fill: 'forwards' }),
      );
    },
    reveal(delay) {
      if (!list.length) return;
      clearTimeout(hideTimer);
      clearTimers();
      // a night may have been chosen yesterday: the label is checked again on every arrival in 02
      tonightId = tonightsEcho(list.map((m) => m.id));
      const wasHidden = root.hidden;
      root.hidden = false;
      measure();
      if (wasHidden || shown < 0 || mode === 'return') settle(startAt());
      else writeWords(shown); // refresh tonight's label
      const how = reduce.matches ? 'plain' : mode;
      mode = 'plain';
      if (how === 'first') enterFromStar(delay);
      else if (how === 'return') enterAgain(delay);
      else {
        // plain (reduced motion): the whole room, at once
        hold(false);
        fade(seed, 0, 0);
        fade(root, 0, 0);
        fade(root, 1, PACE.reveal, delay);
        later(() => open(), delay);
      }
      if (cue) {
        cue.classList.remove('is-away');
        fade(cue, 1, PACE.reveal, delay);
      }
    },
    conceal() {
      clearTimers();
      if (root.hidden) return;
      visible = false;
      ready = false;
      root.inert = true;
      cancelAnimationFrame(raf);
      raf = 0;
      if (shown >= 0 && Math.round(focusF) !== focusF) {
        focusF = target; // a trip cut short settles where it was going, out of sight
      }
      stopEchoes();
      codaStop();
      fade(root, 0, PACE.leave);
      if (cue) fade(cue, 0, PACE.leave);
      clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        root.hidden = true;
        clearEntrance();
        fade(seed, 0, 0);
        if (shown !== target && list[target]) writeWords(target);
        place();
      }, reduce.matches ? 0 : PACE.leave);
    },
  };
}
