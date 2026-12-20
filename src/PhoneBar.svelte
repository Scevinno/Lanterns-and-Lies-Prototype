<script lang="ts">
  // The bottom bar on phones (Nik, 19 Dec): every menu screen one tap apart, like the top bar on desktop.
  // Since 20 Dec it is there for the whole of play too: the menu tabs in a party's lobby, and the game's own tabs once it starts.
  export let at: string;
  export let badge = 0; // friend requests and invites on the menus; unread messages in a game
  export let game = false;
  export let todo: Record<string, boolean> = {}; // game tabs waiting for this player
  export let onGo: (r: string) => void;
  type Tab = [string, string, string, string[]];
  const PEOPLE = "M12.5 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM3 20c0-4 2.5-6 6-6s6 2 6 6M16 6a3 3 0 0 1 0 6M17 14c2.5 0 4 2 4 5";
  const MENU: Tab[] = [
    ["home", "Play", "M8 5l11 7-11 7z", ["home", "play", "create", "party"]],
    ["guide", "Guide", "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14", ["guide", "rules", "combat", "glossary", "term", "roles"]],
    ["friends", "Friends", PEOPLE, ["friends"]],
    ["games", "My games", "M5 4h10v15H5zM15 7l4 1-2.5 12-6-1", ["games"]],
    ["settings", "Settings", "M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z", ["settings"]],
  ];
  const GAME: Tab[] = [
    ["players", "Players", PEOPLE, ["players"]],
    ["chat", "Chat", "M4 5h16v11h-9l-4 4v-4H4z", ["chat"]],
    ["role", "Character", "M6 3h12v18H6zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 17.5c.4-2.4 1.8-3.5 3.5-3.5s3.1 1.1 3.5 3.5", ["role"]],
    ["roster", "Roster", "M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4.5", ["roster"]],
    ["lobby", "Lobby", "M13 4h6v16h-6M9 8l-4 4 4 4M5 12h9", []],
  ];
  $: counted = game ? "chat" : "friends";
</script>

<nav class="phonebar" aria-label={game ? "Game" : "Main"}>
  {#each game ? GAME : MENU as [r, label, d, on]}
    <button class:on={on.includes(at)} aria-current={on.includes(at) ? "page" : undefined} on:click={() => onGo(r)}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path {d} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>{label}</span>
      {#if r === counted && badge}<span class="n" aria-label="{badge} new">{badge > 99 ? "99+" : badge}</span>
      {:else if todo[r] && !on.includes(at)}<span class="n dot" role="img" aria-label="Waiting for you"></span>{/if}
    </button>
  {/each}
</nav>

<style>
  .phonebar { position:fixed; left:0; right:0; bottom:0; z-index:4; display:flex; padding:6px calc(4px + env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) calc(4px + env(safe-area-inset-left)); background:rgba(12,15,23,.96); border-top:1px solid var(--line); }
  button { position:relative; flex:1; min-width:0; min-height:52px; padding:4px 2px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; background:none; border:none; border-radius:8px; color:var(--dim); font-size:13px; line-height:1.2; -webkit-tap-highlight-color:transparent; }
  button:active { background:rgba(255,255,255,.07); }
  button.on { color:var(--lamp); }
  .n { position:absolute; top:0; left:calc(50% + 6px); min-width:18px; height:18px; padding:0 5px; border-radius:9px; background:var(--lamp); color:#1b1608; font-size:12px; font-weight:700; line-height:18px; text-align:center; }
  .n.dot { top:4px; left:calc(50% + 10px); min-width:0; width:10px; height:10px; padding:0; }
</style>
