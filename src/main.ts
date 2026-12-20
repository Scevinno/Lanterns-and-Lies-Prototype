import "./style.css";
import "./desk"; // sets the desktop class before the first paint
import App from "./App.svelte";
import { watchViewport } from "./viewport";
new App({ target: document.getElementById("app")! });
watchViewport();
// Service worker: caches the app for fast reopening and receives push notifications.
if ("serviceWorker" in navigator) window.addEventListener("load", () => { navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js", { scope: import.meta.env.BASE_URL }).catch(() => {}); });
