<script lang="ts">
  // The quick mute for the lobby music (Nik, 17 Dec): in the top bar on desktop, in the corner on phones. Volume is in Settings.
  import { musicOn, startMusic } from "./music";
  export let floating = false;
  const flip = () => { musicOn.update((v) => !v); startMusic(); };
</script>

<button class="sndbtn" class:floating aria-label={$musicOn ? "Mute music" : "Play music"} aria-pressed={!$musicOn} title={$musicOn ? "Mute music" : "Play music"} on:click={flip}>
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    {#if $musicOn}<path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    {:else}<path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{/if}
  </svg>
</button>
