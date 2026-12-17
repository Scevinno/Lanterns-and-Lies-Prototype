// Lobby music (Nik, 17 Dec): the Lobby Theme plays on the menus and in a party's lobby, and fades out once a game starts.
// The file is the full track followed by 5 seconds of silence, so looping it gives track, pause, track.
// Browsers only allow sound after a tap, so it starts on the first tap or key press anywhere.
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
  const target = wanted && document.visibilityState === "visible" ? level() : 0;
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
  el = new Audio(import.meta.env.BASE_URL + "music/lobby-theme.mp3");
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

if (typeof window !== "undefined") {
  const first = () => { startMusic(); removeEventListener("pointerdown", first, true); removeEventListener("keydown", first, true); };
  addEventListener("pointerdown", first, true); addEventListener("keydown", first, true);
  document.addEventListener("visibilitychange", apply);
}
