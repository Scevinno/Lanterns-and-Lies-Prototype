<script lang="ts">
  // The speaker picture, with waves when sound is on and a cross when it's off.
  export let on: boolean;
  export let size = 18;
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />{#if on}<path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{:else}<path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{/if}</svg>
