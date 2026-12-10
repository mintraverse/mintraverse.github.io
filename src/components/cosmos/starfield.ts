/**
 * Starfield — a slow, quiet sky drawn on <canvas>.
 *
 * - three depth layers; nearer stars drift and parallax a little more
 * - gentle twinkle, rare tinted stars (lavender / aqua)
 * - pauses when the tab is hidden or the canvas is off screen
 * - prefers-reduced-motion: draws a single still frame, no parallax
 */

interface Star {
  x: number; // 0..1 of width
  y: number; // 0..1 of height
  r: number; // radius in css px
  depth: number; // 0 (far) .. 1 (near)
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  color: string;
}

const TINTS = {
  white: '232, 237, 245', // stardust
  lavender: '180, 167, 214', // cosmic lavender
  aqua: '133, 224, 212', // aqua splash
};

function pickColor(): string {
  const roll = Math.random();
  if (roll < 0.06) return TINTS.aqua;
  if (roll < 0.16) return TINTS.lavender;
  return TINTS.white;
}

function makeStars(count: number): Star[] {
  return Array.from({ length: count }, () => {
    const depth = Math.random() ** 2.2; // most stars are far away
    return {
      x: Math.random(),
      y: Math.random(),
      r: 0.35 + depth * 1.15,
      depth,
      baseAlpha: 0.25 + depth * 0.6,
      twinkleSpeed: 0.25 + Math.random() * 0.9,
      twinklePhase: Math.random() * Math.PI * 2,
      color: pickColor(),
    };
  });
}

export function mountStarfield(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return () => {};

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars: Star[] = [];
  let raf = 0;
  let running = false;
  let last = performance.now();
  let drift = 0; // slow horizontal travel, in css px

  // parallax targets, eased toward each frame
  let scrollY = window.scrollY;
  let pointerX = 0;
  let pointerY = 0;
  let easedPX = 0;
  let easedPY = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

    // density scales with area, capped for performance
    const count = Math.min(420, Math.round((width * height) / 4200));
    stars = makeStars(count);
    draw(performance.now());
  }

  function draw(now: number) {
    ctx!.clearRect(0, 0, width, height);
    const t = now / 1000;

    for (const s of stars) {
      const parallaxScroll = reduced ? 0 : scrollY * s.depth * 0.12;
      const px = reduced ? 0 : easedPX * s.depth * 14;
      const py = reduced ? 0 : easedPY * s.depth * 10;

      let x = (s.x * width + drift * (0.25 + s.depth)) % width;
      if (x < 0) x += width;
      let y = (s.y * height - parallaxScroll) % height;
      if (y < 0) y += height;
      x += px;
      y += py;

      const twinkle = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
      const alpha = s.baseAlpha * twinkle;

      ctx!.beginPath();
      ctx!.arc(x, y, s.r, 0, Math.PI * 2);
      ctx!.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
      ctx!.fill();

      // a soft halo on the nearest, brightest stars
      if (s.depth > 0.72) {
        ctx!.beginPath();
        ctx!.arc(x, y, s.r * 3.2, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(${s.color}, ${(alpha * 0.08).toFixed(3)})`;
        ctx!.fill();
      }
    }
  }

  function frame(now: number) {
    const dt = Math.min(64, now - last);
    last = now;
    drift += dt * 0.004; // very slow
    easedPX += (pointerX - easedPX) * 0.04;
    easedPY += (pointerY - easedPY) * 0.04;
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  // a page can ask the sky to hold still (Little Wonders' pause button)
  let still = false;

  function start() {
    if (running || reduced || still || document.hidden) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const onScroll = () => {
    scrollY = window.scrollY;
    if (reduced) return;
  };

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
    pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
  };

  const onVisibility = () => (document.hidden ? stop() : start());

  const onStill = (e: Event) => {
    still = Boolean((e as CustomEvent<boolean>).detail);
    if (still) stop();
    else start();
  };

  const onMotionChange = () => {
    reduced = motionQuery.matches;
    if (reduced) {
      stop();
      draw(performance.now());
    } else {
      start();
    }
  };

  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  };

  resize();
  start();

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  motionQuery.addEventListener('change', onMotionChange);
  document.addEventListener('mintraverse:still', onStill);

  return () => {
    stop();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', onVisibility);
    motionQuery.removeEventListener('change', onMotionChange);
    document.removeEventListener('mintraverse:still', onStill);
  };
}
