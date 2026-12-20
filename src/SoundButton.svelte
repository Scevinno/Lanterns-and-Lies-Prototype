<script lang="ts">
  // The quick mute for the lobby music (Nik, 17 Dec): in the top bar on desktop, in the corner on phones. Volume is in Settings.
  import { musicOn, startMusic } from "./music";
  import Speaker from "./Speaker.svelte";
  export let floating = false;
  const flip = () => { musicOn.update((v) => !v); startMusic(); };
</script>

<button class="sndbtn" class:floating aria-label={$musicOn ? "Mute music" : "Play music"} aria-pressed={!$musicOn} title={$musicOn ? "Mute music" : "Play music"} on:click={flip}>
  <Speaker on={$musicOn} size={20} />
</button>
