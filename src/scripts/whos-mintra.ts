/**
 * who's mintra? · opening and closing the letter, and the little life of the rabbit on its edge
 * (markup: components/about/WhosMintra.astro, drawing: components/about/LetterRabbit.astro).
 */

const CLOSE_MS = 650;
/** the star that opens the letter glows for a moment first */
const GLOW_MS = 320;

/** the rabbit's hello, in ms after it is touched (the parts overlap on purpose) */
const HI = {
  smileIn: 320, // an ear moves first, then it smiles, and stays smiling for a while
  smileOut: 3900,
  textIn: 480,
  text: 4300, // fade in 600, stay, fade out 1000
  total: 4850,
};

const between = (a: number, b: number) => a + Math.random() * (b - a);

// ───────── the drawing, made to move ─────────
// The head and ears are one outline, so nothing is cut apart: a pose bends the ears' own points.
type Pose = { left: number; right: number; blink: number; smile: number; blush: number };
const REST: Pose = { left: 0, right: 0, blink: 0, smile: 0, blush: 0 };

// how much each point of the outline follows the left ear, then the right one
const LEFT: Record<number, number> = { 7: 0.35, 8: 0.8, 9: 1, 10: 1, 11: 1, 12: 1, 13: 0.8, 14: 0.4 };
const RIGHT: Record<number, number> = { 19: 0.4, 20: 0.8, 21: 1, 22: 1, 23: 1, 24: 1, 25: 0.8, 26: 0.35 };

function rig(svg: SVGSVGElement) {
  const q = <T extends SVGElement = SVGElement>(s: string) => svg.querySelector(s) as T;
  const head = q('[data-lr-head]');
  const eyes = q('[data-lr-eyes]');
  const smile = q('[data-lr-smile]');
  const blush = q('[data-lr-blush]');
  const drawn = head.getAttribute('d')!;
  const open = Number(eyes.firstElementChild!.getAttribute('ry'));

  const spin = (x: number, y: number, cx: number, cy: number, deg: number) => {
    const r = (deg * Math.PI) / 180;
    const [dx, dy] = [x - cx, y - cy];
    return `${(cx + dx * Math.cos(r) - dy * Math.sin(r)).toFixed(3)} ${(cy + dx * Math.sin(r) + dy * Math.cos(r)).toFixed(3)}`;
  };

  return (p: Pose) => {
    let i = -1;
    const d = drawn.replace(/([\d.]+) ([\d.]+)/g, (_, x, y) => {
      i++;
      if (LEFT[i]) return spin(+x, +y, 17.4, 16.65, p.left * LEFT[i]);
      if (RIGHT[i]) return spin(+x, +y, 22.6, 16.65, p.right * RIGHT[i]);
      return `${x} ${y}`;
    });
    head.setAttribute('d', d);
    for (const eye of eyes.children) eye.setAttribute('ry', (open * (1 - 0.88 * p.blink)).toFixed(3));
    eyes.style.opacity = String(1 - p.smile);
    smile.style.opacity = String(p.smile);
    blush.style.opacity = String(p.blush);
  };
}

export function mountWhosMintra() {
  const dlg = document.querySelector<HTMLDialogElement>('dialog[data-wm]');
  const opener = document.querySelector<HTMLButtonElement>('[data-wm-open]');
  if (!dlg || !opener) return;

  const $ = <T extends Element = HTMLElement>(s: string) => dlg.querySelector(s) as T;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const title = $('[data-wm-title]');
  const scroller = $('[data-wm-scroll]');
  const closeBtn = $<HTMLButtonElement>('[data-wm-close]');
  const bunny = $<HTMLButtonElement>('[data-wm-bunny]');
  const ohhi = $('[data-wm-ohhi]');
  const live = $('[data-wm-live]');
  const star = $<SVGElement>('[data-lr-star]');
  const draw = rig($<SVGSVGElement>('.lr'));

  // ───────── the rabbit, minding its own business ─────────
  // It holds on, very still, and blinks now and then. That is all.
  type Track = [ms: number, value: number][];
  let pose: Pose = { ...REST };
  let frame = 0;
  let idleTimers: number[] = [];
  let greeting = false;

  /** move from wherever it is now through each track, easing gently between the points */
  const move = (tracks: Partial<Record<keyof Pose, Track>>, total: number, done?: () => void) => {
    cancelAnimationFrame(frame);
    const from = { ...pose };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(total, Math.max(0, now - t0));
      for (const key of Object.keys(REST) as (keyof Pose)[]) {
        let [t1, v1] = [0, from[key]];
        for (const [t2, v2] of tracks[key] ?? [[300, 0]]) {
          if (t < t2) {
            v1 += (v2 - v1) * (0.5 - 0.5 * Math.cos((Math.PI * (t - t1)) / (t2 - t1)));
            break;
          }
          [t1, v1] = [t2, v2];
        }
        pose[key] = v1;
      }
      draw(pose);
      frame = t < total ? requestAnimationFrame(step) : 0;
      if (!frame) done?.();
    };
    frame = requestAnimationFrame(step);
  };

  const blink = () => move({ blink: [[90, 1], [130, 1], [260, 0]] }, 260);

  const every = (min: number, max: number, first: number, act: () => void) => {
    const slot = idleTimers.push(0) - 1;
    const next = (wait: number) => {
      idleTimers[slot] = window.setTimeout(() => {
        if (!frame && !greeting && !document.hidden) act();
        next(between(min, max));
      }, wait);
    };
    next(first);
  };
  const startIdle = () => {
    if (reduce.matches) return; // it simply sits there
    every(6500, 15000, between(4500, 7500), blink);
  };

  // ───────── oh, hi! ♡ ─────────
  let words: Animation | undefined;
  let hiTimers: number[] = [];

  /** back to sitting still, whatever it was doing */
  const settle = () => {
    [...idleTimers, ...hiTimers].forEach(clearTimeout);
    idleTimers = [];
    hiTimers = [];
    cancelAnimationFrame(frame);
    frame = 0;
    words?.cancel();
    greeting = false;
    star.classList.remove('is-lit');
    live.textContent = '';
    pose = { ...REST };
    draw(pose);
  };

  const hello = () => {
    if (greeting || !dlg.classList.contains('is-open')) return; // one hello at a time
    greeting = true;
    live.textContent = '';
    requestAnimationFrame(() => (live.textContent = 'oh, hi!'));

    const still = reduce.matches;
    const { smileIn, smileOut, total } = HI;

    words = ohhi.animate(
      [
        { opacity: 0, transform: still ? 'none' : 'translateY(5px)' },
        { opacity: 1, transform: 'none', offset: 600 / HI.text },
        { opacity: 1, transform: 'none', offset: 1 - 1000 / HI.text },
        { opacity: 0, transform: still ? 'none' : 'translateY(-2px)' },
      ].map((f) => ({ easing: 'cubic-bezier(0.45, 0, 0.55, 1)', ...f })),
      { duration: HI.text, delay: still ? 0 : HI.textIn },
    );
    words.startTime = document.timeline.currentTime; // start now, in step with the smile, even on a busy screen
    hiTimers = [
      // the little star changes colour with the blush, and back again with it
      window.setTimeout(() => star.classList.add('is-lit'), smileIn + 220),
      window.setTimeout(() => star.classList.remove('is-lit'), smileOut + 160),
      window.setTimeout(() => (greeting = false), total), // as if nothing happened :)
    ];

    const smile: Track = [[smileIn, 0], [smileIn + 260, 1], [smileOut, 1], [smileOut + 320, 0]];
    // a little shy about it: the blush comes just after the smile, and lingers just past it
    const blush: Track = [[smileIn + 220, 0], [smileIn + 720, 1], [smileOut + 160, 1], [smileOut + 800, 0]];
    if (still) return move({ smile, blush }, total);
    move(
      {
        smile,
        blush,
        right: [[60, 0], [260, 8], [480, -3], [720, 2], [980, 0]],
        left: [[220, 0], [440, -3], [760, 0]],
      },
      total,
    );
  };
  bunny.addEventListener('click', hello);

  // ───────── reading ─────────
  const edges = () => {
    const more = scroller.scrollHeight - scroller.clientHeight;
    scroller.classList.toggle('has-above', scroller.scrollTop > 2);
    scroller.classList.toggle('has-below', more - scroller.scrollTop > 2);
    // reachable from the keyboard only when there is something to scroll
    if (more > 2) scroller.tabIndex = 0;
    else scroller.removeAttribute('tabindex');
  };
  scroller.addEventListener('scroll', edges, { passive: true });
  addEventListener('resize', () => dlg.open && edges());

  // ───────── open / close ─────────
  let viaKeys = false;
  addEventListener('keydown', () => (viaKeys = true), true);
  addEventListener('pointerdown', () => (viaKeys = false), true);
  let closing = 0;

  const lockScroll = (on: boolean) => {
    if (on) root.style.setProperty('--wm-sbw', `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
    root.classList.toggle('wm-open', on);
  };

  const open = () => {
    if (document.querySelector('dialog[open]')) return; // never on top of Destination Clearance (or itself)
    clearTimeout(closing);
    settle();
    dlg.toggleAttribute('data-kbd', viaKeys);
    lockScroll(true);
    dlg.showModal();
    scroller.scrollTop = 0;
    edges();
    void dlg.offsetWidth; // start the fade from the closed look
    dlg.classList.add('is-open');
    root.classList.add('wm-dim');
    title.focus({ preventScroll: true });
    startIdle();
  };

  const finish = () => {
    clearTimeout(closing);
    closing = 0;
    settle();
    root.classList.remove('wm-dim');
    if (dlg.open) dlg.close();
    lockScroll(false);
    opener.classList.remove('is-lit');
    opener.focus({ preventScroll: true });
  };
  const close = () => {
    if (closing || !dlg.open) return;
    dlg.classList.remove('is-open');
    root.classList.remove('wm-dim');
    if (reduce.matches) finish();
    else closing = window.setTimeout(finish, CLOSE_MS);
  };

  let glowing = 0;
  opener.addEventListener('click', () => {
    if (glowing || dlg.open) return;
    opener.classList.add('is-lit');
    glowing = window.setTimeout(
      () => {
        glowing = 0;
        open();
        if (!dlg.open) opener.classList.remove('is-lit');
      },
      reduce.matches ? 0 : GLOW_MS,
    );
  });
  closeBtn.addEventListener('click', close);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault(); // Escape: our own, softer close
    close();
  });
  // some browsers force a second Escape through without asking: tidy up all the same
  dlg.addEventListener('close', () => {
    // (a late event from the last close must not shut a letter that was opened again since)
    if (dlg.open || !root.classList.contains('wm-open')) return;
    dlg.classList.remove('is-open');
    finish();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) close(); // the dimmed universe around the letter
  });

  // Tab and Shift+Tab stay with the letter
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const stops = [scroller, bunny, closeBtn].filter((x) => x.tabIndex >= 0);
    const at = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    const next = at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
    stops[next].focus({ preventScroll: true });
  });
}
