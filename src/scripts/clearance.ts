/**
 * Destination Clearance · the behaviour of the panel (markup: components/clearance/Clearance.astro).
 *
 * A playful door, not security. Nothing typed here ever leaves the field: no request, no URL,
 * no storage, no log. The only thing remembered is which room IDs this tab has cleared
 * (sessionStorage, or memory when storage is unusable). The six digits never unlock anything;
 * the little star by the moon rabbit's ear does.
 *
 * The private constellation (Origin only, opened by a star near the end of the page) is the same
 * panel saying less. The same rules: its digits never unlock anything, the rabbit's star does.
 * A hidden way in, not a lock: the address below is public, and so is the place it leads to.
 *
 * An epoch's card in the Sky Archive can ask too (data/clearance.ts, gatedEpochs). That door
 * never opens: no digits work, and the rabbit's star only twinkles. There is nothing behind it yet.
 */

interface Room {
  id: string;
  slug: string;
  title: string;
  clr: string;
  /** an epoch of the Sky Archive, not a destination */
  epoch?: boolean;
}
interface Config {
  enabled: boolean;
  gated: string[];
  key: string;
  base: string;
  rooms: Room[];
  email: string;
}

/** read once by the destination deck on the home page, to come back to the same card */
export const DECK_AT_KEY = 'mintraverse.deck.at';

/**
 * The star's timeline, in ms after the tap (brief §04 C, stretched to 4.3s in review:
 * no hurry home, the rabbit gets a moment to be glad). Opacity only, ease-in-out.
 */
const T = { glow: 300, fold: 500, hush: 2300, welcome: 2800, leave: 3900, travel: 4300 };
const VERIFY_MS = 800;
/** what the panel says at a destination's door, and at an epoch's */
const WORDS = {
  room: {
    system: 'navigation system',
    kind: 'destination',
    back: 'return to orbit',
    hint: 'six digits. one destination.',
    whisper: 'some coordinates are meant to be discovered.',
    refusal: 'these coordinates lead nowhere.',
  },
  epoch: {
    system: 'archive system',
    kind: 'epoch',
    back: 'return to collections',
    hint: 'six digits. one epoch.',
    whisper: 'some light takes a little longer to reach us.',
    refusal: 'this signal belongs to another time.',
  },
};
/** the private constellation: the star glows for a moment before the panel comes */
const FOUND_MS = 480;
/** where it leads: a place of its own, outside this site's build */
const UNCHARTED = 'https://mintraverse.space/whenyouknowyouknow/';

export function mountClearance() {
  const dlg = document.querySelector<HTMLDialogElement>('dialog[data-clr]');
  if (!dlg) return;
  const cfg = JSON.parse(dlg.dataset.clrConfig || '{}') as Config;
  if (!cfg.enabled) return;

  const $ = <T extends Element>(s: string) => dlg.querySelector(s) as T;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const gated = new Set(cfg.gated);

  const el = {
    system: $<HTMLElement>('[data-clr-system]'),
    sys: $<HTMLElement>('[data-clr-sys]'),
    kinds: [...dlg.querySelectorAll<HTMLElement>('[data-clr-kind]')],
    backText: $<HTMLElement>('[data-clr-back-text]'),
    code: $<HTMLElement>('[data-clr-code]'),
    heading: $<HTMLElement>('[data-clr-heading]'),
    verse: $<HTMLElement | null>('[data-clr-verse]'),
    num: $<HTMLElement>('[data-clr-num]'),
    room: $<HTMLElement>('[data-clr-room]'),
    statusText: $<HTMLElement>('[data-clr-status-text]'),
    mail: $<HTMLAnchorElement>('[data-clr-mail]'),
    copy: $<HTMLButtonElement>('[data-clr-copy]'),
    form: $<HTMLFormElement>('[data-clr-form]'),
    input: $<HTMLInputElement>('[data-clr-input]'),
    slots: [...dlg.querySelectorAll<HTMLElement>('.clr__slot')],
    go: $<HTMLButtonElement>('[data-clr-go]'),
    fb1: $<HTMLElement>('[data-clr-fb1]'),
    fb2: $<HTMLElement>('[data-clr-fb2]'),
    whisper: $<HTMLElement>('[data-clr-whisper]'),
    back: $<HTMLButtonElement>('[data-clr-back]'),
    star: $<HTMLButtonElement>('[data-clr-star]'),
    request: $<HTMLElement>('[data-clr-request]'),
    live: $<HTMLElement>('[data-clr-live]'),
    panel: $<HTMLElement>('[data-clr-panel]'),
    feedback: $<HTMLElement>('[data-clr-feedback]'),
    hint: $<HTMLElement>('.clr__hint'),
  };

  // ───────── which rooms this tab has cleared ─────────
  const memory = new Set<string>();
  const cleared = (): Set<string> => {
    const out = new Set(memory);
    try {
      const v = JSON.parse(sessionStorage.getItem(cfg.key) || '[]');
      if (Array.isArray(v)) for (const x of v) if (typeof x === 'string' && /^\d{2}$/.test(x)) out.add(x);
    } catch {
      /* unusable or broken: memory only */
    }
    return out;
  };
  /** true when the tab will still know after a reload */
  const remember = (id: string): boolean => {
    memory.add(id);
    try {
      const next = [...cleared()].sort();
      sessionStorage.setItem(cfg.key, JSON.stringify(next));
      return (JSON.parse(sessionStorage.getItem(cfg.key) || '[]') as string[]).includes(id);
    } catch {
      return false;
    }
  };
  const needsClearance = (r: Room) => gated.has(r.id) && !cleared().has(r.id);

  const roomFor = (pathname: string): Room | null => {
    let p = pathname;
    if (cfg.base && (p === cfg.base || p.startsWith(`${cfg.base}/`))) p = p.slice(cfg.base.length);
    const first = p.split('/').filter(Boolean)[0];
    return cfg.rooms.find((r) => r.slug === first) ?? null;
  };

  // ───────── state ─────────
  let room: Room | null = null;
  let secret = false; // the private constellation, not a room
  const words = () => (room?.epoch ? WORDS.epoch : WORDS.room);
  let mode: 'link' | 'direct' = 'link';
  let dest = '';
  let opener: HTMLElement | null = null;
  let timers: number[] = [];
  let verifyTimer = 0;
  let granting = false;
  let closing = 0;

  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const stopTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
    clearTimeout(verifyTimer);
    verifyTimer = 0;
  };

  const say = (text: string) => {
    el.live.textContent = '';
    requestAnimationFrame(() => (el.live.textContent = text));
  };

  // ───────── the phone keypad: the panel lives in the part of the screen that can be seen ─────────
  // A fixed dialog spans the whole layout viewport, and an open keypad covers its lower part;
  // the browser only scrolls far enough to show the field, so a message under it stayed hidden.
  // While open, the dialog takes the visual viewport's top and height instead.
  /** the visual viewport, unless the page is pinch-zoomed (then the dialog keeps its usual size) */
  const view = () => {
    const v = window.visualViewport;
    return v && Math.abs(v.scale - 1) <= 0.01 ? v : null;
  };
  const fitViewport = () => {
    const v = dlg.open ? view() : null;
    if (!v) {
      dlg.style.removeProperty('--clr-vvt');
      dlg.style.removeProperty('--clr-vvh');
    } else {
      dlg.style.setProperty('--clr-vvt', `${v.offsetTop}px`);
      dlg.style.setProperty('--clr-vvh', `${v.height}px`);
    }
    if (el.fb1.textContent) showFeedback();
  };
  window.visualViewport?.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('scroll', fitViewport);

  /** scroll the panel (never the page) just enough that the message sits above the keypad */
  let fbFrame = 0;
  const showFeedback = () => {
    cancelAnimationFrame(fbFrame);
    fbFrame = requestAnimationFrame(() => {
      const f = el.feedback.getBoundingClientRect();
      if (!f.height) return;
      const p = el.panel.getBoundingClientRect();
      const v = view();
      const seen = v ? v.offsetTop + v.height : window.innerHeight;
      const over = f.bottom + 12 - Math.min(p.bottom, seen);
      if (over > 0) el.panel.scrollTop += over;
    });
  };

  // ───────── the six places ─────────
  const paintSlots = () => {
    const v = el.input.value;
    el.slots.forEach((s, i) => {
      s.textContent = v[i] ?? (secret ? '○' : '·');
      s.classList.toggle('is-filled', i < v.length);
      s.classList.toggle('is-caret', i === v.length);
    });
  };
  // what the field held after the last real change: a message stays until a new code is begun
  let typed = '';
  el.input.addEventListener('input', () => {
    const digits = el.input.value.replace(/\D+/g, '').slice(0, 6);
    if (digits !== el.input.value) el.input.value = digits;
    // Phone keypads can send a stray input event after the field is emptied (the value is
    // still empty): that is not typing, so the message stays. The first new digit clears it.
    if (!verifyTimer && digits && digits !== typed) setFeedback('', '');
    typed = digits;
    paintSlots();
  });
  // keep the caret at the end: the slots always read left to right
  el.input.addEventListener('select', () => el.input.setSelectionRange(el.input.value.length, el.input.value.length));

  const setFeedback = (line: string, whisper: string, off = false) => {
    el.fb1.textContent = line;
    el.fb1.classList.toggle('is-off', off);
    el.fb2.textContent = whisper;
    el.fb1.classList.toggle('is-empty', !line);
    el.fb2.classList.toggle('is-empty', !whisper);
    el.feedback.classList.toggle('is-empty', !line && !whisper);
    if (line) showFeedback();
  };

  const resetForm = () => {
    clearTimeout(verifyTimer);
    verifyTimer = 0;
    el.input.value = '';
    typed = '';
    el.go.removeAttribute('aria-disabled');
    setFeedback('', '');
    paintSlots();
  };

  el.form.addEventListener('submit', (e) => {
    e.preventDefault(); // never a native submit, even on Enter
    if (granting || verifyTimer) return;
    if (el.input.value.length < 6) {
      // sent again with the field still empty: the last answer stays where it is, and is said again
      if (!el.input.value && el.fb1.textContent) {
        showFeedback();
        say(`${el.fb1.textContent} ${el.fb2.textContent}`.trim());
        return;
      }
      setFeedback('six digits to transmit.', '', true);
      say('six digits to transmit.');
      return;
    }
    el.go.setAttribute('aria-disabled', 'true');
    setFeedback('verifying transmission...', '');
    verifyTimer = window.setTimeout(() => {
      verifyTimer = 0;
      el.input.value = '';
      typed = '';
      paintSlots();
      el.go.removeAttribute('aria-disabled');
      const refusal = secret ? 'this constellation remains a secret.' : words().refusal;
      setFeedback('unrecognised signal.', refusal, true);
      say(`unrecognised signal. ${refusal}`);
    }, VERIFY_MS);
  });

  // ───────── send a transmission ─────────
  el.copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(cfg.email);
      el.copy.textContent = 'address copied ✦';
    } catch {
      el.copy.textContent = cfg.email; // nothing to copy with: show it, so it can be selected
    }
  });

  // ───────── open / close ─────────
  /** the panel as a room's, or as the private constellation's */
  const dress = (asSecret: boolean) => {
    secret = asSecret;
    const w = words();
    el.system.textContent = w.system;
    el.kinds.forEach((k) => (k.textContent = w.kind));
    el.backText.textContent = w.back;
    dlg.classList.toggle('is-private', secret);
    dlg.setAttribute('aria-labelledby', secret ? 'clr-verse' : 'clr-title');
    el.hint.textContent = secret ? 'six digits. one hidden orbit.' : w.hint;
    el.statusText.textContent = 'clearance required';
    el.whisper.textContent = secret ? 'if you know, you know.' : w.whisper;
    el.whisper.classList.remove('is-swapping');
    dlg.classList.remove('is-granted', 'is-glowing', 'is-wiggling', 'is-twinkling', 'is-welcome', 'is-leaving');
    el.request.inert = false;
    el.back.tabIndex = 0;
    resetForm();
  };

  const fill = (r: Room) => {
    el.sys.textContent = `0${r.id}`;
    el.code.textContent = r.clr;
    el.num.textContent = r.id;
    el.room.textContent = r.title;
    el.star.setAttribute('aria-label', r.epoch ? 'moon rabbit' : `moon rabbit · enter ${r.title}`);
    const subject = `[mintraverse] clearance request · ${r.clr} · ${r.title}`;
    el.mail.href = `mailto:${cfg.email}?subject=${encodeURIComponent(subject)}`;
    el.copy.textContent = 'copy address';
    dress(false);
  };

  const lockScroll = (on: boolean) => {
    if (on) root.style.setProperty('--clr-sbw', `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
    root.classList.toggle('clr-open', on);
  };

  // was the last thing the visitor did a key press? (a quiet ring on the heading only then)
  let viaKeys = false;
  addEventListener('keydown', () => (viaKeys = true), true);
  addEventListener('pointerdown', () => (viaKeys = false), true);

  function open(r: Room, how: 'link' | 'direct', href = '', from: HTMLElement | null = null) {
    clearTimeout(closing);
    stopTimers();
    granting = false;
    room = r;
    mode = how;
    dest = href;
    opener = from;
    fill(r);
    present(how === 'link' && viaKeys);
  }

  function present(ring: boolean) {
    dlg!.toggleAttribute('data-kbd', ring);
    if (!dlg!.open) dlg!.showModal();
    fitViewport();
    lockScroll(true);
    void dlg!.offsetWidth; // start the fade from the closed look, without waiting a frame
    dlg!.classList.add('is-open');
    (secret ? el.verse! : el.heading).focus({ preventScroll: true }); // the heading, never the field: no keyboard pops up by itself
  }

  /** shut the panel without going anywhere */
  function shut() {
    stopTimers();
    granting = false;
    dlg!.classList.remove('is-open');
    const done = () => {
      if (dlg!.open) dlg!.close();
      fitViewport();
      lockScroll(false);
      resetForm();
      opener?.classList.remove('is-lit');
      opener?.focus({ preventScroll: true });
      opener = null;
      room = null;
    };
    clearTimeout(closing);
    if (reduce.matches) done();
    else closing = window.setTimeout(done, 240);
  }

  /** the visitor turns back */
  function turnBack() {
    if (mode === 'direct' && room) {
      // a room's own URL: back home, to the same card, replacing this entry so Back never loops here
      stopTimers();
      try {
        sessionStorage.setItem(DECK_AT_KEY, room.slug);
      } catch {
        /* the deck simply starts at the first card */
      }
      location.replace(`${cfg.base}/#destinations`);
      return;
    }
    shut();
  }

  // keep Tab and Shift+Tab inside the panel (a modal dialog alone lets focus slip out to the page)
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const stops = [...dlg.querySelectorAll<HTMLElement>('a[href], button, input')].filter(
      (x) => x.tabIndex >= 0 && !x.closest('[inert]') && x.getClientRects().length > 0,
    );
    if (!stops.length) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const at = document.activeElement as HTMLElement | null;
    const inside = at && stops.includes(at);
    if (e.shiftKey && (!inside || at === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || at === last)) {
      e.preventDefault();
      first.focus();
    }
  });

  el.back.addEventListener('click', turnBack);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault(); // Escape: our own close, with the same rules
    turnBack();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) turnBack(); // the dimmed space around the panel
  });

  // ───────── the moon rabbit's secret: its little star ─────────
  el.star.addEventListener('click', grant);

  function grant() {
    if (granting || !(room || secret)) return;
    if (room?.epoch) {
      // the rabbit noticed, and that is all: the panel stays as it is
      dlg!.classList.add('is-twinkling', 'is-wiggling');
      later(400, () => dlg!.classList.remove('is-twinkling', 'is-wiggling'));
      return;
    }
    granting = true;
    stopTimers();
    resetForm();
    const r = room;
    // 0–400: the star twinkles champagne, the ear wiggles
    dlg!.classList.add('is-twinkling', 'is-wiggling');
    later(400, () => dlg!.classList.remove('is-twinkling', 'is-wiggling'));
    // 300–700: the moon glows mint
    later(T.glow, () => {
      dlg!.classList.add('is-glowing');
      el.statusText.textContent = '✦ clearance granted.';
    });
    // 500–850: everything about asking fades and the panel folds
    later(T.fold, () => {
      if (el.request.contains(document.activeElement)) el.star.focus({ preventScroll: true });
      el.request.inert = true; // nothing left to ask for
      el.back.tabIndex = -1;
      dlg!.classList.add('is-granted');
    });
    // 850–2300: the panel has settled; time to read the old whisper
    // 2300–2800: then it fades away
    later(T.hush, () => el.whisper.classList.add('is-swapping'));
    // 2800–3300: welcome home appears, the light under the moon grows
    later(T.welcome, () => {
      el.whisper.textContent = 'welcome home, mintra.';
      dlg!.classList.add('is-welcome');
      el.whisper.classList.remove('is-swapping');
      say('clearance granted. welcome home, mintra.');
    });
    // 3300–3900: a moment to read it. 3900–4300: the panel fades into the room
    later(T.leave, () => dlg!.classList.add('is-leaving'));
    later(T.travel, () => (r ? travel(r) : location.assign(UNCHARTED))); // the private one is never remembered
  }

  function travel(r: Room) {
    const kept = remember(r.id); // only now: the journey is really happening
    if (mode === 'link') {
      location.assign(dest);
      return;
    }
    // a room's own URL: show it fresh (its own arrival plays), keeping path, query and hash
    if (kept) {
      location.reload();
      return;
    }
    // storage refused: reveal in place instead of reloading into the same question
    root.classList.remove('clr-hold');
    root.removeAttribute('data-clr-hold');
    shut();
  }

  // ───────── the private constellation: a star that is not on the map ─────────
  const quiet = document.querySelector<HTMLButtonElement>('[data-clr-private-open]');
  let finding = 0;
  quiet?.addEventListener('click', () => {
    if (finding || dlg.open || !el.verse) return;
    const ring = viaKeys;
    quiet.classList.add('is-lit');
    finding = window.setTimeout(
      () => {
        finding = 0;
        if (document.querySelector('dialog[open]')) return quiet.classList.remove('is-lit');
        clearTimeout(closing);
        stopTimers();
        granting = false;
        room = null;
        mode = 'link';
        dest = '';
        opener = quiet;
        el.star.setAttribute('aria-label', 'moon rabbit · enter the private constellation');
        dress(true);
        present(ring);
      },
      reduce.matches ? 0 : FOUND_MS,
    );
  });

  // ───────── an epoch's card: asks before the page's own click handler sees it ─────────
  document.querySelectorAll<HTMLButtonElement>('[data-clr-epoch]').forEach((card) => {
    const id = card.dataset.clrEpoch!.replace(/\D+/g, ''); // EP00 → 00
    card.addEventListener(
      'click',
      (e) => {
        e.stopImmediatePropagation();
        open({ id, slug: '', title: card.dataset.clrEpochTitle ?? '', clr: `EP-${id}`, epoch: true }, 'link', '', card);
      },
      true,
    );
  });

  // ───────── every way into a room ─────────
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    if (!a || dlg.contains(a) || a.hasAttribute('download')) return;
    if (a.target && a.target !== '_self') return; // a new tab asks on its own
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    const r = roomFor(url.pathname);
    if (!r || !needsClearance(r)) return;
    e.preventDefault();
    open(r, 'link', url.href, a);
  });

  // a room's own URL, held since <head>
  const checkHold = () => {
    const id = root.dataset.clrHold;
    if (!id) return;
    const r = cfg.rooms.find((x) => x.id === id);
    if (!r || !needsClearance(r)) {
      root.classList.remove('clr-hold');
      root.removeAttribute('data-clr-hold');
      return;
    }
    open(r, 'direct');
  };
  checkHold();

  // leaving: nothing keeps ticking; coming back from the back/forward cache: ask again, fresh
  addEventListener('pagehide', () => {
    stopTimers();
    granting = false;
  });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    stopTimers();
    granting = false;
    if (dlg.open) {
      dlg.classList.remove('is-open');
      dlg.close();
      lockScroll(false);
      quiet?.classList.remove('is-lit');
    }
    // this page is a room (set at build): if the tab no longer holds its clearance, hold again
    const here = cfg.rooms.find((x) => x.id === root.dataset.clrPage);
    if (here && needsClearance(here)) {
      root.classList.add('clr-hold');
      root.dataset.clrHold = here.id;
    }
    checkHold();
  });
}
