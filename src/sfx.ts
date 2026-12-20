// Game sounds (Nik, 19 Dec): bells, cards and the river, as short files in public/sfx.
// Rules: every death sounds the same whoever caused it, so a sound never gives a role away; a player found innocent has
// no sound (Nik); and in an in-person game only one device plays them, because ten phones in a room drift apart. That is
// the device that made the party, until someone taps the speaker in the game's header.
import { writable, get } from "svelte/store";
import { prefs } from "./prefs";
import { audioCtx } from "./sound";

export type Sound = "bell" | "horn" | "ship" | "gulls" | "birds" | "knock" | "tick" | "tock" | "card-place" | "card-gather" | "riffle-1" | "riffle-2" | "riffle-3"
  | "deck-square" | "card-slide" | "card-flip" | "snuff" | "water";
export const sfxOn = writable(prefs.sfx);
export const sfxVol = writable(prefs.sfxVol);
/** Whether this device plays sounds for the party on screen. Always true online and on the menus. */
export const sfxHere = writable(true);

/** No clicks at all: an in-person Night, when a tap would tell the room who is choosing (Nik, 20 Dec). */
export const hush = writable(false);

type Opts = { at?: number; vol?: number; rate?: number; fadeIn?: number; until?: number; loop?: boolean };
export type Live = { stop: (fade?: number) => void };
const files = new Map<Sound, Promise<AudioBuffer | null>>();
const live = new Set<Live>();
let master: GainNode | null = null;
const level = () => (get(sfxVol) / 100) ** 2; // squared, so the slider feels even to the ear
const audible = () => get(sfxOn) && get(sfxHere) && get(sfxVol) > 0;

function load(c: AudioContext, n: Sound) {
  let f = files.get(n);
  if (!f) {
    f = fetch(`${import.meta.env.BASE_URL}sfx/${n}.mp3?v=2`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => new Promise<AudioBuffer>((ok, no) => c.decodeAudioData(b, ok, no))).catch(() => { files.delete(n); return null; });
    files.set(n, f);
  }
  return f;
}
export function preloadSfx(...names: Sound[]) { if (!audible()) return; const c = audioCtx(); if (c) names.forEach((n) => load(c, n)); }

/** Plays a sound `at` seconds from now. Returns a handle that can stop it, with a fade. */
export function sfx(n: Sound, o: Opts = {}): Live {
  let dead = false, node: AudioBufferSourceNode | null = null, g: GainNode | null = null;
  const me: Live = { stop(fade = 0.05) {
    if (dead) return; dead = true; live.delete(me);
    if (node && g) { const t = g.context.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); node.stop(t + fade + 0.02); } catch { /* already over */ } }
  } };
  const c = audible() ? audioCtx() : null;
  // Before the first tap the browser holds all sound back; playing then would let everything out at once later.
  if (!c || c.state !== "running") { dead = true; return me; }
  live.add(me);
  const t0 = c.currentTime + (o.at ?? 0);
  load(c, n).then((b) => {
    if (dead) return;
    if (!b || (!o.loop && c.currentTime > t0 + 0.4)) { dead = true; live.delete(me); return; } // too late to fit the moment
    if (!master) { master = c.createGain(); master.gain.value = level(); master.connect(c.destination); }
    const t = Math.max(t0, c.currentTime), v = o.vol ?? 1;
    node = c.createBufferSource(); node.buffer = b; node.playbackRate.value = o.rate ?? 1; g = c.createGain();
    if (o.loop) { node.loop = true; node.loopStart = 0.5; node.loopEnd = 30.5; } // the file repeats itself past 30.5 s
    if (o.fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + o.fadeIn); } else g.gain.setValueAtTime(v, t);
    node.connect(g); g.connect(master); node.onended = () => { dead = true; live.delete(me); }; node.start(t);
    if (o.until) { const e = Math.max(t, t0 + o.until), f = o.loop ? 4 : 0.6; g.gain.setValueAtTime(v, e); g.gain.linearRampToValueAtTime(0, e + f); node.stop(e + f + 0.1); }
  });
  return me;
}
// One click for every tap that moves you around the menus (Nik, 20 Dec): the sound a Guide card always had. The whole app
// shares this one listener, so no tap can sound twice. Votes, night choices, verdicts and messages are not on the list.
// A button with nothing else to match says data-click.
const NAV = "[data-click], .phonebar button, .brand, .tb, .gside button, .link, .line:not([role=switch]), .gbox, .tile, .slotbtn, .term, .rel button, .tabs button, .segf button";
export function navClick(e: MouseEvent) {
  const b = (e.target as Element | null)?.closest?.("button,a");
  if (b?.matches(NAV) && !get(hush)) sfx("card-place", { vol: 0.6 });
}
export function stopSfx(fade = 0.3) { [...live].forEach((l) => l.stop(fade)); }

sfxOn.subscribe((v) => { prefs.sfx = v; if (!v) stopSfx(); });
sfxVol.subscribe((v) => { prefs.sfxVol = v; if (master) master.gain.setTargetAtTime(level(), master.context.currentTime, 0.05); });
sfxHere.subscribe((v) => { if (!v) stopSfx(); });

// ---- Which device is the speaker in an in-person party ----
type Party = { id: string; in_person?: boolean; created_by?: string };
const key = (id: string) => "lnl-speaker:" + id;
export function enterParty(p: Party, me: string) {
  let saved: string | null = null; try { saved = sessionStorage.getItem(key(p.id)); } catch { /* storage blocked */ }
  sfxHere.set(!p.in_person || (saved === null ? p.created_by === me : saved === "1"));
}
export const leaveParty = () => sfxHere.set(true);
/** The speaker button in a game. In person it moves the sound to or from this device; online it is the sound switch. */
export function flipSpeaker(p: Party) {
  const on = !(get(sfxOn) && get(sfxHere));
  if (on) sfxOn.set(true); else if (!p.in_person) sfxOn.set(false);
  if (p.in_person) { try { sessionStorage.setItem(key(p.id), on ? "1" : "0"); } catch { /* storage blocked */ } sfxHere.set(on); }
}
