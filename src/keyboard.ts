// The phone's keyboard (Nik, 20 Dec). iPhones and Android lay it over the page without making the page shorter, so a box
// at the bottom ends up behind it. This is the part of the screen still showing while it is open, or null when it is shut.
import { readable } from "svelte/store";
import { settle } from "./viewport";

const typing = () => { const a = document.activeElement; return a instanceof HTMLInputElement && !["range", "checkbox"].includes(a.type); };
export const keyboard = readable<{ top: number; height: number } | null>(null, (set) => {
  const vv = typeof visualViewport === "undefined" ? null : visualViewport;
  if (!vv) return;
  let width = 0, full = 0, open = false;
  const look = () => {
    if (Math.abs(vv.scale - 1) > 0.01) return; // zoomed in with two fingers, not a keyboard
    if (vv.width !== width) { width = vv.width; full = 0; } // turned on its side
    full = Math.max(full, vv.height, document.documentElement.clientHeight);
    const now = typing() && full - vv.height > 120;
    // Android's back button shuts the keyboard but leaves the box selected; letting go of it brings the bottom bar back.
    if (open && !now && typing()) (document.activeElement as HTMLElement).blur();
    if (open && !now) settle(); // iPhones can leave the page pushed up after the keyboard goes
    open = now; set(now ? { top: vv.offsetTop, height: vv.height } : null);
  };
  look();
  for (const e of ["resize", "scroll"]) vv.addEventListener(e, look);
  for (const e of ["focusin", "focusout"]) addEventListener(e, look);
  return () => { for (const e of ["resize", "scroll"]) vv.removeEventListener(e, look); for (const e of ["focusin", "focusout"]) removeEventListener(e, look); };
});
