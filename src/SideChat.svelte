<script lang="ts">
  // What an evil side said to each other in one Night, in their colour (Nik, 20 Dec). Only their own phones ever receive it.
  import { FACTION_CLASS } from "./api";
  import { summaryHtml } from "./richtext";
  import type { Msg } from "./chatlog";
  export let faction: string;
  export let ms: Msg[];
</script>

<div class="sidechat {FACTION_CLASS[faction]}-edge {FACTION_CLASS[faction]}"><small>Only the {faction}</small>{#each ms as m (m.id)}<p><b>{m.sender}:</b> {@html summaryHtml(m.body)}</p>{/each}</div>
