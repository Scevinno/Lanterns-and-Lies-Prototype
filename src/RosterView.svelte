<script lang="ts">
  // Which kinds of role are in this game, then the role library and a role's card. A window on desktop, a tab on phones (20 Dec).
  import { tick } from "svelte";
  import { allRoles, type Role } from "./richtext";
  import RoleCard from "./RoleCard.svelte";
  import Roster from "./Roster.svelte";
  import Library from "./Library.svelte";
  export let size: number;
  export let setup: "Mafia" | "Syndicate" | "Random";
  /** The element that scrolls. Back from a role card returns to where the library was scrolled to (Nik, 12 Nov). */
  export let box: HTMLElement | null = null;
  let view: "roster" | "roles" = "roster", libF = "All", libT = "All", libSearch = "", libRole: Role | null = null, kept = 0;
  const top = () => { if (box) box.scrollTop = 0; };
  const closeRole = async () => { libRole = null; await tick(); if (box) box.scrollTop = kept; };
</script>

{#if !libRole}<h2>{view === "roles" ? "Roles" : "Roster"}</h2>{/if}
{#if libRole}
  <button class="link back" on:click={closeRole}>Back</button><RoleCard role={libRole} guideLinks={false} />
{:else if view === "roles"}
  <button class="link back" on:click={() => { view = "roster"; top(); }}>Back to the roster</button>
  <Library oneLine roles={allRoles()} bind:factionFilter={libF} bind:typeFilter={libT} bind:search={libSearch} onOpen={(r) => { kept = box?.scrollTop ?? 0; libRole = r; top(); }} />
{:else}
  <p class="dim small">{size} players · evil side: {setup}. Tap a line to see its roles.</p>
  <Roster {size} mode={setup} onPick={(f, t) => { libF = f; libT = t; libSearch = ""; view = "roles"; top(); }} />
  <slot />
{/if}
