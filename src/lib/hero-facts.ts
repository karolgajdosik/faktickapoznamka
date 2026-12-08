// Rotating "zaujímavosti" in the home page hero: one fact from the voting data every few seconds, in a fresh order
// every day. A fact about an MP or a club lights up their corridors on the map. Hovering or focusing the card holds it.
type Fact = { k: string; big: string; t: string; href: string; mps?: string[]; club?: string };
type Hero = { mps: [string, number, number, number, string, string, string, string][]; clubs: string[]; select(ids: number[] | null, at: [number, number] | null): void };

const STEP = 7000;
export async function initFacts(root: HTMLElement, hero: Hero) {
  const card = root.querySelector<HTMLElement>("[data-facts]")!;
  const facts = ((await fetch("/domov/koridory.json").then((r) => r.json())) as { facts?: Fact[] }).facts ?? [];   // cached by the browser
  if (!facts.length) return;
  // daily shuffle (same order for everyone on a given day), so returning visitors see different facts first
  let seed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = facts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [facts[i], facts[j]] = [facts[j], facts[i]]; }

  const el = { k: card.querySelector<HTMLElement>("[data-k]")!, big: card.querySelector<HTMLElement>("[data-big]")!, t: card.querySelector<HTMLElement>("[data-t]")!,
    link: card.querySelector<HTMLAnchorElement>("[data-link]")!, n: card.querySelector<HTMLElement>("[data-n]")!, bar: card.querySelector<HTMLElement>("[data-bar]")!,
    body: card.querySelector<HTMLElement>("[data-body]")! };
  const idx = new Map(hero.mps.map((m, i) => [m[6], i]));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let i = -1, held = false, left = STEP, last = performance.now(), paused = reduce;

  const show = (to: number) => {
    i = (to + facts.length) % facts.length; const f = facts[i];
    el.body.classList.remove("in"); void el.body.offsetWidth;                       // restart the entrance
    el.k.textContent = f.k; el.big.textContent = f.big; el.t.textContent = f.t; el.link.href = f.href;
    el.n.textContent = `${i + 1} / ${facts.length}`;
    el.body.classList.add("in"); left = STEP;
    const ids = f.mps ? f.mps.map((id) => idx.get(id)).filter((x): x is number => x !== undefined)
      : f.club ? hero.mps.flatMap((m, j) => (m[1] >= 0 ? hero.clubs[m[1]] : "Nezaradení") === f.club ? [j] : []) : null;
    hero.select(ids && ids.length ? ids : null, null);
  };
  card.querySelector("[data-prev]")!.addEventListener("click", () => show(i - 1));
  card.querySelector("[data-next]")!.addEventListener("click", () => show(i + 1));
  const pauseBtn = card.querySelector<HTMLButtonElement>("[data-pause]")!;
  const setPaused = (p: boolean) => { paused = p; pauseBtn.dataset.p = String(p); pauseBtn.setAttribute("aria-label", p ? "Pokračovať" : "Pozastaviť"); pauseBtn.setAttribute("aria-pressed", String(p)); };
  pauseBtn.addEventListener("click", () => setPaused(!paused)); setPaused(paused);
  card.addEventListener("pointerenter", () => (held = true)); card.addEventListener("pointerleave", () => (held = false));
  card.addEventListener("focusin", () => (held = true)); card.addEventListener("focusout", () => (held = false));

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(root);
  const tick = (now: number) => {
    const dt = now - last; last = now;
    if (!paused && !held && visible && !document.hidden) { left -= dt; if (left <= 0) show(i + 1); }
    el.bar.style.transform = `scaleX(${paused ? 0 : 1 - Math.max(0, left) / STEP})`;
    requestAnimationFrame(tick);
  };
  show(0); card.hidden = false; requestAnimationFrame(tick);
}
