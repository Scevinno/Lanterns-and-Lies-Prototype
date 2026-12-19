<script lang="ts">
  // The bottom bar on phones (Nik, 19 Dec): every menu screen one tap apart, like the top bar on desktop. Not in a lobby or a game.
  export let at: string;
  export let badge = 0;
  export let onGo: (r: string) => void;
  const TABS: [string, string, string, string[]][] = [
    ["home", "Play", "M8 5l11 7-11 7z", ["home", "play", "create"]],
    ["guide", "Guide", "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14", ["guide", "rules", "combat", "glossary", "term", "roles"]],
    ["friends", "Friends", "M12.5 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM3 20c0-4 2.5-6 6-6s6 2 6 6M16 6a3 3 0 0 1 0 6M17 14c2.5 0 4 2 4 5", ["friends"]],
    ["games", "My games", "M5 4h10v15H5zM15 7l4 1-2.5 12-6-1", ["games"]],
    ["settings", "Settings", "M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z", ["settings"]],
  ];
</script>

<nav class="phonebar" aria-label="Main">
  {#each TABS as [r, label, d, on]}
    <button class:on={on.includes(at)} aria-current={on.includes(at) ? "page" : undefined} on:click={() => onGo(r)}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path {d} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>{label}</span>{#if r === "friends" && badge}<span class="n" aria-label="{badge} new">{badge}</span>{/if}
    </button>
  {/each}
</nav>

<style>
  .phonebar { position:fixed; left:0; right:0; bottom:0; z-index:4; display:flex; padding:6px calc(4px + env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) calc(4px + env(safe-area-inset-left)); background:rgba(12,15,23,.96); border-top:1px solid var(--line); }
  button { position:relative; flex:1; min-width:0; min-height:52px; padding:4px 2px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; background:none; border:none; border-radius:8px; color:var(--dim); font-size:13px; line-height:1.2; }
  button.on { color:var(--lamp); }
  .n { position:absolute; top:0; left:calc(50% + 6px); min-width:18px; height:18px; padding:0 5px; border-radius:9px; background:var(--lamp); color:#1b1608; font-size:12px; font-weight:700; line-height:18px; text-align:center; }
</style>
