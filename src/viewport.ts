// The iPhone Home Screen app opens with the page laid out a status bar's height (about 60 px) short of the screen, until
// the page is first scrolled. It is a WebKit fault (seen on iOS 26 and 27; Nik's phone, 20 Dec): everything fixed to the
// bottom floats above a strip of background, and a screen that can't scroll, like the game, keeps it. So the app scrolls
// a pixel and back by itself on every new screen. The page keeps a couple of spare pixels to make that possible
// (html.ios-app in style.css). Browser tabs, Android and desktop never do any of this.
export const installed = typeof navigator !== "undefined" && (navigator as any).standalone === true;

export type Sample = { at: number; why: string; inner: number; visual: number; bar: number | null };
/** What the screen measured, first frame onwards, for the hidden read-out (#/viewport). */
export const samples: Sample[] = [];
export function sample(why: string) {
  const bar = document.querySelector(".phonebar")?.getBoundingClientRect().bottom;
  const s = { at: Math.round(performance.now()), why, inner: innerHeight, visual: Math.round(visualViewport?.height ?? 0), bar: bar === undefined ? null : Math.round(bar) }, p = samples[samples.length - 1];
  if (p && p.why === why && p.inner === s.inner && p.visual === s.visual && p.bar === s.bar) return;
  samples.push(s); if (samples.length > 14) samples.splice(4, 1); // the first few say the most
}

const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
/** Still short: upright, the page should be as tall as the screen. */
export const short = () => screen.height > screen.width && screen.height - innerHeight > 1;
let touching = false, timers: ReturnType<typeof setTimeout>[] = [];
export function nudge() {
  if (touching || typing()) return;
  const y = scrollY; scrollTo(0, y > 0 ? y - 1 : 1);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!touching) scrollTo(0, y); sample("nudge"); }));
}
/** Call when a new screen is up. Tries again a few times if the page is still short, or can't be scrolled by hand. */
export function settle(force = installed) {
  if (!force) return;
  timers.forEach(clearTimeout);
  timers = [0, 120, 500, 1500].map((ms, i) => setTimeout(() => { if (!i || short() || document.querySelector("main.game")) nudge(); }, ms));
}
export function watchViewport() {
  sample("start"); addEventListener("resize", () => sample("resize")); addEventListener("scroll", () => sample("scroll"), { passive: true });
  if (!installed) return;
  document.documentElement.classList.add("ios-app");
  addEventListener("touchstart", () => (touching = true), { passive: true });
  for (const e of ["touchend", "touchcancel"]) addEventListener(e, (t) => (touching = (t as TouchEvent).touches.length > 0), { passive: true });
  addEventListener("pageshow", () => settle()); addEventListener("hashchange", () => settle());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") settle(); });
  settle();
}
