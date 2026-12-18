// Lobby music (Nik, 17 Dec): the Lobby Theme plays on the menus and in a party's lobby, and fades out once a game starts.
// The file is the Lobby Theme with the harbour (water, ropes, the tower bell) mixed in. It plays back to back with no
// added pause; its own fade at the end is the pause (Nik, 18 Dec).
// Browsers only allow sound after a tap. Phones count a finished tap (touchend/click), not pointerdown, so it listens
// for those and keeps listening until the sound is really running; the sign-in screen gets it too (Nik, 18 Dec).
// If the browser already allows sound on load, it starts straight away.
// It keeps playing when the tab or window is in the background (Nik, 18 Dec).
// Volume goes through Web Audio because iPhones ignore an audio element's own volume.
import { writable, get } from "svelte/store";
import { prefs } from "./prefs";
import { audioCtx } from "./sound";

export const musicOn = writable(prefs.music);
export const musicVol = writable(prefs.musicVol);

let el: HTMLAudioElement | null = null, gain: GainNode | null = null, started = false, wanted = false, stopTimer: any;
const FADE = 1.5;

const level = () => (get(musicOn) ? (get(musicVol) / 100) ** 2 : 0); // squared, so the slider feels even to the ear

function apply() {
  if (!started || !el) return;
  const target = wanted ? level() : 0;
  clearTimeout(stopTimer);
  if (gain && gain.context.state !== "closed") {
    const t = gain.context.currentTime;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(target, t + FADE);
  } else el.volume = target;
  if (target > 0) { if (el.paused) el.play().catch(() => {}); }
  else stopTimer = setTimeout(() => el?.pause(), FADE * 1000 + 100); // keeps its place for next time
}

export function startMusic() {
  if (started) { audioCtx(); apply(); return; }
  started = true;
  el = new Audio(import.meta.env.BASE_URL + "music/lobby-theme.mp3?v=3");
  el.loop = true; el.preload = "auto";
  const c = audioCtx();
  if (c) { try { gain = c.createGain(); gain.gain.value = 0; c.createMediaElementSource(el).connect(gain); gain.connect(c.destination); } catch { gain = null; } }
  if (!gain) el.volume = 0;
  apply();
}

/** true on screens where the music should play (menus, lobby); false in a game. */
export function setMusicScene(on: boolean) { if (on !== wanted) { wanted = on; apply(); } }

musicOn.subscribe((v) => { prefs.music = v; apply(); });
musicVol.subscribe((v) => { prefs.musicVol = v; apply(); });

const GESTURES = ["pointerup", "touchend", "click", "keydown"];
const running = () => !!gain && gain.context.state === "running" && !!el && !el.paused; // really sounding
function unlock() {
  startMusic();
  if (running()) GESTURES.forEach((e) => removeEventListener(e, unlock, true));
}

if (typeof window !== "undefined") {
  GESTURES.forEach((e) => addEventListener(e, unlock, true));
  // Back in front after the phone suspended the audio: wake it again.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && started) { audioCtx(); apply(); } });
  // Sound allowed without a tap already (the browser knows the site): start now.
  if (audioCtx()?.state === "running") unlock();
}
