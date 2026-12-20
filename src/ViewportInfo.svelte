<script lang="ts">
  // A hidden read-out of the screen's measurements, for one screenshot when something sits in the wrong place (20 Dec).
  // Opens with #/viewport, or five quick taps on the title on Home (the Home Screen app has no address bar). It stays up
  // on every screen, games included, until Close. Not linked anywhere.
  import { onDestroy } from "svelte";
  import { installed, nudge, sample, samples, short } from "./viewport";
  export let onClose: () => void;
  let els: Record<string, HTMLElement> = {}, v: [string, string | number][] = [];
  const h = (k: string) => Math.round((els[k]?.getBoundingClientRect().height ?? 0) * 10) / 10;
  function read() {
    sample("now"); const b = document.querySelector(".phonebar")?.getBoundingClientRect(), vv = visualViewport;
    v = [["Home Screen app", installed ? "yes" : "no"], ["short", short() ? "YES" : "no"], ["screen", `${screen.width}×${screen.height}`], ["inner", `${innerWidth}×${innerHeight}`], ["outer", outerHeight], ["page", `${document.documentElement.clientHeight} / ${document.documentElement.scrollHeight}`],
      ["visual", vv ? `${Math.round(vv.height)} from ${Math.round(vv.offsetTop)} ×${vv.scale}` : "-"], ["dvh svh", `${h("dvh")} ${h("svh")}`], ["lvh vh", `${h("lvh")} ${h("vh")}`], ["safe top, bottom", `${h("top")}, ${h("bottom")}`], ["scrolled", Math.round(scrollY)], ["bar", b ? `${Math.round(b.top)} to ${Math.round(b.bottom)}` : "none"]];
  }
  const t = setInterval(read, 400); setTimeout(read);
  onDestroy(() => clearInterval(t));
  const ua = /Version\/[\d.]+|Chrome\/\d+/.exec(navigator.userAgent)?.[0] ?? "";
</script>

{#each [["dvh", "100dvh"], ["svh", "100svh"], ["lvh", "100lvh"], ["vh", "100vh"], ["top", "env(safe-area-inset-top)"], ["bottom", "env(safe-area-inset-bottom)"]] as [k, css]}<i bind:this={els[k]} style="position:absolute; left:-9px; top:0; width:1px; visibility:hidden; height:{css}" aria-hidden="true"></i>{/each}
<div class="vi">
  <b>Viewport · {ua}</b>
  {#each v as [k, x]}<div><span>{k}</span><span>{x}</span></div>{/each}
  <hr />
  {#each samples as s}<div><span>{(s.at / 1000).toFixed(1)}s {s.why}</span><span>{s.inner} / {s.visual} / {s.bar ?? "-"}</span></div>{/each}
  <p><button on:click={() => { nudge(); setTimeout(read, 100); }}>Nudge</button> <button on:click={onClose}>Close</button></p>
</div>

<style>
  .vi { position:fixed; z-index:90; left:8px; top:calc(70px + env(safe-area-inset-top)); width:250px; padding:8px 10px; border:1px solid var(--lamp); border-radius:8px; background:rgba(8,10,16,.93); font:12px/1.45 ui-monospace,Menlo,Consolas,monospace; }
  .vi div { display:flex; justify-content:space-between; gap:8px; } .vi hr { border:none; border-top:1px solid var(--line); margin:4px 0; } .vi p { margin:6px 0 0; }
</style>
