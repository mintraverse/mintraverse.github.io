/**
 * Sky Archive interactions: filters, viewer, random sky, a sky for today.
 * Reads the JSON the page embeds in #sky-data.
 */

interface ClientSky {
  id: string;
  displayId: string;
  image: string;
  width: number;
  height: number;
  date: string | null;
  time: string | null;
  month: string | null;
  tags: { id: string; label: string }[];
  note: string;
  palette: string[];
  random: boolean;
  daily: boolean;
  added: string;
}

/** One timezone for everyone, so every visitor on the same day sees the same sky. */
const DAILY_TIMEZONE = 'Asia/Bangkok';
/** Bangkok has no daylight saving, so midnight there is always +07:00. */
const DAILY_UTC_OFFSET = '+07:00';

/** Small, stable string hash (FNV-1a). */
function hash(str: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function todayKey() {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_TIMEZONE }).format(new Date());
}

export function initSkyArchive() {
  const dataEl = document.getElementById('sky-data');
  if (!dataEl) return; // empty archive
  const skies: ClientSky[] = JSON.parse(dataEl.textContent || '[]');
  if (!skies.length) return;

  const tiles = [...document.querySelectorAll<HTMLLIElement>('[data-gallery] .tile')];
  const tagButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-filter-tag]')];
  const monthButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-filter-month]')];
  const epochButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-filter-epoch]')];
  const clearEpochButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-clear-epoch]')];
  const epochActive = document.querySelector<HTMLElement>('[data-epoch-active]');
  const epochActiveLabel = document.querySelector<HTMLElement>('[data-epoch-active-label]');
  const status = document.querySelector<HTMLElement>('[data-filter-status]');
  const noMatch = document.querySelector<HTMLElement>('[data-no-match]');
  const gallery = document.querySelector<HTMLElement>('[data-gallery]');

  /* ───────── filters ───────── */
  let activeTag = '';
  let activeMonth = '';
  let activeEpoch = '';

  const visibleIndexes = () =>
    tiles.filter((t) => !t.hidden).map((t) => Number(t.dataset.index));

  function applyFilters() {
    let shown = 0;
    for (const tile of tiles) {
      const okTag = !activeTag || (tile.dataset.tags ?? '').split(' ').includes(activeTag);
      const okMonth = !activeMonth || tile.dataset.month === activeMonth;
      const okEpoch = !activeEpoch || tile.dataset.epoch === activeEpoch;
      tile.hidden = !(okTag && okMonth && okEpoch);
      if (!tile.hidden) shown++;
    }
    tagButtons.forEach((b) => {
      const on = b.dataset.filterTag === activeTag;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    monthButtons.forEach((b) => {
      const on = b.dataset.filterMonth === activeMonth;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    epochButtons.forEach((b) => {
      const on = b.dataset.filterEpoch === activeEpoch;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    // tag counts follow the chosen epoch (whole archive when none); hero stats stay global
    const inEpoch = tiles.filter((t) => !activeEpoch || t.dataset.epoch === activeEpoch);
    tagButtons.forEach((b) => {
      const n = b.querySelector<HTMLElement>('[data-count]');
      if (!n) return;
      const id = b.dataset.filterTag ?? '';
      const count = id ? inEpoch.filter((t) => (t.dataset.tags ?? '').split(' ').includes(id)).length : inEpoch.length;
      n.textContent = String(count);
      // a mood with no skies in this epoch is hidden (the selected one stays, so it can still be cleared)
      b.hidden = Boolean(id) && count === 0 && id !== activeTag;
    });
    if (epochActive) epochActive.hidden = !activeEpoch;
    if (epochActiveLabel) epochActiveLabel.textContent = epochButtons.find((b) => b.dataset.filterEpoch === activeEpoch)?.dataset.label ?? '';
    if (noMatch) noMatch.hidden = shown > 0;
    if (status) {
      // the epoch is already shown by its card and the "viewing" chip; only a tag or month gets a short count
      status.textContent = activeTag || activeMonth ? `${shown} ${shown === 1 ? 'sky' : 'skies'} found` : '';
    }
    const rnd = document.querySelector<HTMLButtonElement>('[data-random]');
    if (rnd) rnd.disabled = !visibleIndexes().some((i) => skies[i].random);
  }

  tagButtons.forEach((b) =>
    b.addEventListener('click', () => {
      activeTag = b.dataset.filterTag ?? '';
      applyFilters();
    }),
  );

  epochButtons.forEach((b) =>
    b.addEventListener('click', () => {
      const e = b.dataset.filterEpoch ?? '';
      activeEpoch = activeEpoch === e ? '' : e;
      applyFilters();
      // land on the archive heading ("// the archive · every sky, so far."), not the photos
      if (activeEpoch) document.querySelector('.archive')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }),
  );

  clearEpochButtons.forEach((b) =>
    b.addEventListener('click', () => {
      activeEpoch = '';
      applyFilters();
    }),
  );

  monthButtons.forEach((b) =>
    b.addEventListener('click', () => {
      const m = b.dataset.filterMonth ?? '';
      activeMonth = activeMonth === m ? '' : m;
      applyFilters();
      if (activeMonth) gallery?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }),
  );

  /* ───────── viewer ───────── */
  const dialog = document.querySelector<HTMLDialogElement>('[data-viewer]');
  const img = document.querySelector<HTMLImageElement>('[data-viewer-img]');
  const idEl = document.querySelector<HTMLElement>('[data-viewer-id]');
  const whenEl = document.querySelector<HTMLElement>('[data-viewer-when]');
  const tagsEl = document.querySelector<HTMLElement>('[data-viewer-tags]');
  const noteEl = document.querySelector<HTMLElement>('[data-viewer-note]');
  const paletteEl = document.querySelector<HTMLElement>('[data-viewer-palette]');
  const countEl = document.querySelector<HTMLElement>('[data-viewer-count]');

  let list: number[] = []; // indexes into skies, in viewing order
  let pos = 0;
  let opener: HTMLElement | null = null;

  function render() {
    const sky = skies[list[pos]];
    if (!sky || !img) return;
    img.classList.add('is-loading');
    img.onload = () => img.classList.remove('is-loading');
    img.src = sky.image;
    img.width = sky.width;
    img.height = sky.height;
    img.alt = `sky ${sky.displayId.toLowerCase()}${sky.date ? `, ${sky.date}` : ''}`;
    if (idEl) idEl.textContent = sky.displayId.toLowerCase();
    if (whenEl) whenEl.textContent = [sky.date, sky.time].filter(Boolean).join(' · ');
    if (tagsEl) {
      tagsEl.replaceChildren(
        ...sky.tags.map((t) => {
          const li = document.createElement('li');
          li.textContent = t.label;
          return li;
        }),
      );
    }
    if (noteEl) noteEl.textContent = sky.note;
    if (paletteEl) {
      paletteEl.replaceChildren(
        ...sky.palette.map((hex) => {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('aria-label', `copy ${hex}`);
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.style.background = hex;
          const label = document.createElement('span');
          label.textContent = hex;
          btn.append(chip, label);
          btn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(hex);
              label.textContent = 'copied ✓';
              setTimeout(() => (label.textContent = hex), 1200);
            } catch {
              /* clipboard not available: the hex is visible anyway */
            }
          });
          li.append(btn);
          return li;
        }),
      );
    }
    if (countEl) countEl.textContent = list.length > 1 ? `${pos + 1} / ${list.length}` : '';
    // preload neighbours
    [list[pos + 1], list[pos - 1]].forEach((i) => {
      if (i !== undefined) new Image().src = skies[i].image;
    });
  }

  function open(indexes: number[], at: number) {
    if (!dialog || !indexes.length) return;
    opener = document.activeElement as HTMLElement | null;
    list = indexes;
    pos = Math.max(0, at);
    render();
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.viewer__frame')?.scrollTo(0, 0); // the close button is at the top
  }

  const step = (d: number) => {
    if (list.length < 2) return;
    pos = (pos + d + list.length) % list.length;
    render();
  };

  document.querySelector('[data-viewer-prev]')?.addEventListener('click', () => step(-1));
  document.querySelector('[data-viewer-next]')?.addEventListener('click', () => step(1));
  document.querySelector('[data-viewer-close]')?.addEventListener('click', () => dialog?.close());
  dialog?.addEventListener('close', () => opener?.focus());
  dialog?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
  // click on the dark area closes
  dialog?.addEventListener('click', (e) => {
    if (e.target === dialog || (e.target as HTMLElement).classList.contains('viewer__frame')) dialog.close();
  });

  // swipe on touch screens
  let touchX: number | null = null;
  img?.addEventListener('touchstart', (e) => (touchX = e.touches[0].clientX), { passive: true });
  img?.addEventListener(
    'touchend',
    (e) => {
      if (touchX === null) return;
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      touchX = null;
    },
    { passive: true },
  );

  // open from the gallery: navigate within what is currently shown
  document.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.open);
      const vis = visibleIndexes();
      open(vis, vis.indexOf(idx));
    }),
  );

  /* ───────── random sky ───────── */
  // random sky follows the active epoch / tag / month filters + random-sky eligibility
  const randomBtn = document.querySelector<HTMLButtonElement>('[data-random]');
  if (!skies.some((s) => s.random) && randomBtn) randomBtn.hidden = true;
  let lastRandom = -1;
  randomBtn?.addEventListener('click', () => {
    const randomPool = visibleIndexes().filter((i) => skies[i].random);
    if (!randomPool.length) return;
    let pick = randomPool[Math.floor(Math.random() * randomPool.length)];
    if (randomPool.length > 1) {
      while (pick === lastRandom) pick = randomPool[Math.floor(Math.random() * randomPool.length)];
    }
    lastRandom = pick;
    const vis = visibleIndexes();
    open(vis, vis.indexOf(pick));
  });

  /* ───────── a sky for today ───────── */
  // Only skies added before today began count, so adding a new sky mid-day doesn't change today's pick.
  // (The very first day of the archive falls back to every eligible sky.)
  const key = todayKey();
  const dayStart = Date.parse(`${key}T00:00:00${DAILY_UTC_OFFSET}`);
  const eligible = skies.map((s, i) => ({ s, i })).filter(({ s }) => s.daily);
  const settled = eligible.filter(({ s }) => Date.parse(s.added) < dayStart);
  const dailyPool = (settled.length ? settled : eligible).sort((a, b) => a.s.id.localeCompare(b.s.id)); // stable id order
  const todayBtn = document.querySelector<HTMLButtonElement>('[data-today]');
  const todayImg = document.querySelector<HTMLImageElement>('[data-today-img]');
  const todayWhen = document.querySelector<HTMLElement>('[data-today-when]');
  const todaySection = todayBtn?.closest('section');

  if (!dailyPool.length) {
    if (todaySection) todaySection.hidden = true;
  } else if (todayBtn && todayImg) {
    const chosen = dailyPool[hash(key) % dailyPool.length];
    todayImg.src = chosen.s.image;
    todayImg.width = chosen.s.width;
    todayImg.height = chosen.s.height;
    todayImg.alt = `today's sky, ${chosen.s.displayId.toLowerCase()}`;
    if (todayWhen) {
      const shot = [chosen.s.date, chosen.s.time].filter(Boolean).join(' · ');
      todayWhen.textContent = `${chosen.s.displayId.toLowerCase()}${shot ? ` · ${shot}` : ''}`;
    }
    todayBtn.hidden = false;
    todayBtn.addEventListener('click', () => open([chosen.i], 0));
  }

  applyFilters();
}
