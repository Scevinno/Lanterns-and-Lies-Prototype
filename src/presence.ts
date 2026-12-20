// Tells the server the game is on this screen (Nik, 20 Dec: no banners while I'm in the game). Every few seconds while it
// shows, and once when it goes away. The server holds back notifications only for as long as the last word is fresh, so a
// crash, a lost connection or a closed app still gets its notifications.
import { here } from "./api";
import { BEAT_SECONDS } from "../shared/push";

const page = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "";
let signedIn = false, timer: ReturnType<typeof setInterval> | undefined, said = false;
function tell() {
  const on = signedIn && document.visibilityState === "visible";
  if (on || said) here(page, on);
  said = on; clearInterval(timer);
  if (on) timer = setInterval(tell, BEAT_SECONDS * 1000);
}
export function presence(on: boolean) { if (page && on !== signedIn) { signedIn = on; tell(); } }
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", tell);
  addEventListener("pagehide", () => { if (said) { said = false; here(page, false); clearInterval(timer); } });
  addEventListener("pageshow", (e) => { if (e.persisted) tell(); });
}
