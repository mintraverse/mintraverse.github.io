/**
 * Sky Archive interactions: filters, viewer, random sky, a sky for today.
 * Reads the JSON the page embeds in #sky-data.
 */

interface ClientSky {
  id: string;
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
  const status = document.querySelector<HTMLElement>('[data-filter-status]');
  const noMatch = document.querySelector<HTMLElement>('[data-no-match]');
  const gallery = document.querySelector<HTMLElement>('[data-gallery]');

  /* ───────── filters ───────── */
  let activeTag = '';
  let activeMonth = '';

  const visibleIndexes = () =>
    tiles.filter((t) => !t.hidden).map((t) => Number(t.dataset.index));

  function applyFilters() {
    let shown = 0;
    for (const tile of tiles) {
      const okTag = !activeTag || (tile.dataset.tags ?? '').split(' ').includes(activeTag);
      const okMonth = !activeMonth || tile.dataset.month === activeMonth;
      tile.hidden = !(okTag && okMonth);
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
    if (noMatch) noMatch.hidden = shown > 0;
    if (status) {
      const parts = [
        tagButtons.find((b) => activeTag && b.dataset.filterTag === activeTag)?.dataset.label,
        monthButtons.find((b) => activeMonth && b.dataset.filterMonth === activeMonth)?.dataset.label,
      ].filter(Boolean);
      status.textContent = activeTag || activeMonth ? `showing ${shown} of ${tiles.length} · ${parts.join(' · ')}` : '';
    }
  }

  tagButtons.forEach((b) =>
    b.addEventListener('click', () => {
      activeTag = b.dataset.filterTag ?? '';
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
    img.alt = `sky ${sky.id}${sky.date ? `, ${sky.date}` : ''}`;
    if (idEl) idEl.textContent = sky.id.toLowerCase();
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
  const randomPool = skies.map((s, i) => (s.random ? i : -1)).filter((i) => i >= 0);
  const randomBtn = document.querySelector<HTMLButtonElement>('[data-random]');
  if (!randomPool.length && randomBtn) randomBtn.hidden = true;
  let lastRandom = -1;
  randomBtn?.addEventListener('click', () => {
    let pick = randomPool[Math.floor(Math.random() * randomPool.length)];
    if (randomPool.length > 1) {
      while (pick === lastRandom) pick = randomPool[Math.floor(Math.random() * randomPool.length)];
    }
    lastRandom = pick;
    const all = skies.map((_, i) => i);
    open(all, pick);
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
    todayImg.alt = `today's sky, ${chosen.s.id}`;
    if (todayWhen) {
      const shot = [chosen.s.date, chosen.s.time].filter(Boolean).join(' · ');
      todayWhen.textContent = `${chosen.s.id.toLowerCase()}${shot ? ` · ${shot}` : ''}`;
    }
    todayBtn.hidden = false;
    todayBtn.addEventListener('click', () => open([chosen.i], 0));
  }

  applyFilters();
}
