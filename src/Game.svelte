<script context="module" lang="ts">
  // The last message read in each chat of a game, kept while the page is open, so a look at the lobby loses no new ones.
  const readBy = new Map<string, Record<string, number>>();
</script>

<script lang="ts">
  import { afterUpdate, onDestroy, onMount, tick as svelteTick } from "svelte";
  import { call, fmt, serverNow, sb, syncClock, FACTION_CLASS } from "./api";
  import { allRoles, roleByName, summaryHtml, type Role } from "./richtext";
  import RoleCard from "./RoleCard.svelte";
  import DealReveal from "./DealReveal.svelte";
  import NightRoom from "./NightRoom.svelte";
  import { chime } from "./sound";
  import { flipSpeaker, hush, preloadSfx, sfx, sfxHere, sfxOn, stopSfx, type Live } from "./sfx";
  import { cues, deathAt } from "./gameSounds";
  import { chatRows } from "./chatlog";
  import RoleExtras from "./RoleExtras.svelte";
  import Roster from "./Roster.svelte";
  import Loading from "./Loading.svelte";
  import Library from "./Library.svelte";
  import { buzz, prefs } from "./prefs";
  import { desk } from "./desk";
  import { keyboard } from "./keyboard";
  import PhoneBar from "./PhoneBar.svelte";
  import Settings from "./Settings.svelte";

  export let party: any;
  export let onHome: () => void;

  let view: any = null, messages: any[] = [], remaining = 0, draft = "", tab = "town", showRole = false, err = "", busy = false, online = true;
  let picks: string[] = [], touched = false, lastPhase = 0, chatEl: HTMLElement, wake: any = null;
  let rosterView: "roster" | "roles" = "roster", libF = "All", libT = "All", libSearch = "", libRole: Role | null = null;
  // Back from a role card returns to where the library was scrolled to (Nik, 12 Nov).
  let sheetEl: HTMLDivElement | null = null, sheetScroll = 0;
  const closeLibRole = async () => { libRole = null; await svelteTick(); if (sheetEl) sheetEl.scrollTop = sheetScroll; };
  const closeRoster = () => { showRoster = false; rosterView = "roster"; libRole = null; };
  let showRoster = false, leaving = false, decoy = "";
  // Phones (Nik, 20 Dec): the bottom bar for the whole game. `picked` is the tab you tapped; a new phase clears it, and
  // `auto` is the tab that phase needs: the vote, your night choice, your role, or the chat. So in person, your role
  // shows only while its tab is open: another tab or a new phase hides it again.
  let picked = "", sidePicked = false;
  $: pub = party.public_state;
  $: phase = pub?.phase;
  $: me = view && pub?.players.find((p: any) => p.id === view.player_id);
  $: nameOf = (id: string) => pub?.players.find((p: any) => p.id === id)?.name ?? "";
  $: living = (pub?.players ?? []).filter((p: any) => p.alive);
  $: hasBots = (pub?.players ?? []).some((p: any) => p.bot);
  $: myRole = view && roleByName(view.role);
  // In-person nights (Nik, 26 Nov): everyone else's screen goes dark during a turn; yours buzzes and chimes when it starts.
  // Whose turn it is comes from the public turn number, which arrives with the timer, compared with your own place in the
  // order. A screen that missed an update can't keep showing a turn that has passed (Nik, 27 Nov: a laptop did).
  // Each turn ends with a 5-second call: you see only the name to call out, and the next player sees 5-4-3-2-1.
  let wasMyTurn = false, wasUpNext = false;
  $: turnNo = view?.turnNo ?? null;
  $: myTurn = inPerson ? phase === "night" && !!pub?.turn && turnNo === pub.turn.i && !pub.turn.call : !!view?.myTurn;
  $: calling = inPerson && phase === "night" && !!pub?.turn?.call && turnNo === pub.turn.i;
  $: upNext = inPerson && phase === "night" && !!pub?.turn?.call && turnNo === pub.turn.i + 1;
  $: if (upNext !== wasUpNext) { if (upNext) buzz([200, 100, 200]); wasUpNext = upNext; }
  $: if (myTurn !== wasMyTurn) { if (myTurn) chime(); wasMyTurn = myTurn; }
  $: roomDark = inPerson && !!view && (phase === "eyes" || (phase === "night" && !myTurn));
  // The Deal (Nik, 26 Nov): if this tab watched the lobby shuffle, the first "Your role" screen opens with the top card turning over.
  const dealKey = "lnl-deal:" + party.id;
  let dealing = false;
  $: if (phase === "reveal" && myRole && !dealing) { try { if (sessionStorage.getItem(dealKey) === "1") { sessionStorage.setItem(dealKey, "done"); dealing = true; } } catch { /* private mode */ } }
  $: if (pub && pub.phaseNo !== lastPhase) { if (lastPhase) buzz(); lastPhase = pub.phaseNo; picks = []; touched = false; decoy = ""; picked = picked === "settings" && ["dawn", "discussion", "dusk"].includes(phase) ? picked : ""; sidePicked = false; tab = phase === "night" && view?.channels?.faction ? "faction" : tab === "faction" ? "town" : tab; if (phase === "reveal") showRole = true; else if (showRole && phase !== "reveal") showRole = false; }
  $: if (view?.action && phase === "night" && !touched && !picks.length) picks = [...(view.action.targets ?? []), ...(view.action.second ?? [])];
  // Night choices (Nik, 14 Nov): one list for every ability. Each pick fills the first open slot that accepts that player;
  // two picks show in two colours with the slot's name. Tap a pick to clear it, then tap someone else.
  // The Kingpin's commanded second target is just one more slot.
  $: nPrimary = view?.prompt && !view.prompt.toggle ? view.prompt.slots.length : 0;
  $: slots = nPrimary ? [...view.prompt.slots, ...(view.commanded && nPrimary === 1 ? [{ label: "Kingpin's second target", options: view.prompt.slots[0].options }] : [])] : [];
  $: pool = slots.flatMap((sl: any) => sl.options).filter((o: any, i: number, a: any[]) => a.findIndex((x) => x.id === o.id) === i);
  $: slotOf = (id: string) => picks.indexOf(id);
  $: canTake = (id: string) => slotOf(id) >= 0 || slots.length === 1 || slots.some((sl: any, k: number) => !picks[k] && sl.options.some((o: any) => o.id === id));
  const inChat = (m: any, c: string, side: string) => (c === "town" ? m.channel === "town" || m.channel === "private" : m.channel === (c === "dead" ? "dead" : side));
  $: visible = messages.filter((m) => inChat(m, tab, view?.faction));
  $: chatChannel = tab === "town" ? "town" : tab === "dead" ? "dead" : "faction";
  $: canType = view?.channels?.[chatChannel] || (phase === "over" && tab === "town");
  $: isEvil = view && (view.faction === "Mafia" || view.faction === "Syndicate");
  $: isDead = view && !view.alive;
  $: inPerson = !!pub?.inPerson;
  $: paused = !!pub?.paused;
  $: auto = phase === "over" || phase === "vote" ? "players" : phase === "reveal" ? "role" : isDead ? "chat" : phase === "night" && (view?.prompt || inPerson || !isEvil) ? "players" : "chat";
  $: at = picked || auto;
  $: out = (pub?.players ?? []).filter((p: any) => !p.alive);
  // At Night an evil player's Chat tab opens on their own side's chat, the Kingpin's too, who can only read it.
  $: if (!$desk && phase === "night" && isEvil && !isDead && !sidePicked) tab = "faction";
  // New messages in each chat this player can open right now. Their own lines never count.
  const read = readBy.get(party.id) ?? {};
  $: chats = ["town", ...(isEvil && phase === "night" ? ["faction"] : []), ...(isDead && !inPerson ? ["dead"] : [])];
  $: if (!$desk && at === "chat" && visible.length) read[tab] = Math.max(read[tab] ?? 0, visible[visible.length - 1].id);
  $: fresh = Object.fromEntries(chats.map((c) => [c, messages.filter((m) => m.id > (read[c] ?? 0) && m.sender !== me?.name && inChat(m, c, view?.faction)).length]));
  $: unread = Object.values(fresh).reduce((a, n) => a + n, 0);
  // A tab that waits for you gets a dot. In person every turn has one, so it never tells who has an ability.
  $: todo = { players: phase === "vote" ? !!view?.canVote && !view.myVote : phase === "night" && !isDead && (inPerson || (!!view?.prompt && !view.action)),
    chat: phase === "defence" ? !inPerson && pub.accused === view?.player_id : phase === "verdict" && !!view?.canVerdict && !view.myVerdict };
  function goTab(t: string) { if (t !== "lobby") picked = t; else if (phase === "over") onHome(); else leaving = true; }
  // No clicks from anyone's taps in an in-person Night. On phones it stays quiet on the menus too, until that game is over.
  $: hush.set(inPerson && (phase === "night" || phase === "eyes"));
  $: chipLabel = inPerson && !showRole && phase !== "over" ? "Role" : view?.role;

  // Game sounds (Nik, 19 Dec). Each phase change is compared with the one before it; the first look at a game is silent.
  $: speaker = $sfxOn && $sfxHere;
  let heard: any = null, dawnSeen = 0, ticked = -1, water: Live | null = null;
  $: if (pub && pub.phaseNo !== heard?.phaseNo) { const was = heard; heard = pub; ticked = -1; if (was && phase === "dawn") dawnSeen = performance.now(); for (const c of cues(was, pub)) sfx(c.s, c); }
  // The river at Night. In person it runs for the whole Night, so nobody hears who is tapping; online it fades after a while.
  $: river(phase === "night" && !paused && speaker, inPerson);
  function river(on: boolean, room: boolean) {
    if (on && !water) water = sfx("water", { loop: true, fadeIn: 4, until: room ? undefined : 25 });
    else if (!on && water) { water.stop(2.5); water = null; }
  }
  // A clock for the last ten seconds of a vote, one beat a second.
  $: if (phase === "vote" && !paused && remaining > 0 && remaining <= 10 && remaining !== ticked) { ticked = remaining; sfx(remaining % 2 ? "tock" : "tick"); }
  // The chat, grouped by Night, Dawn and Day. At dawn each death appears as its bell tolls; a chat opened later shows them at once.
  $: rows = tab === "town" ? chatRows(visible) : visible.map((m) => ({ key: "m" + m.id, kind: "line" as const, m, tone: "" as const, nth: 0 }));
  const waits = new Map<string, number>();
  function wait(r: { key: string; tone: string; nth: number }) {
    if (!waits.has(r.key)) waits.set(r.key, phase === "dawn" && dawnSeen && r.tone === "kill" ? Math.max(0, deathAt(r.nth) - (performance.now() - dawnSeen) / 1000) : 0);
    return waits.get(r.key)!;
  }
  const shown = (k: string) => { waits.set(k, 0); if (chatEl && ($desk || stick)) toEnd(); };
  $: if (!$desk && at !== "chat") waits.clear(); // opened again mid-dawn, the bells are timed afresh

  const say = (e: unknown) => { err = (e as Error).message; setTimeout(() => (err = ""), 3500); };
  async function act(a: string, b: Record<string, unknown> = {}) { busy = true; try { await call(a, { party: party.id, ...b }); await refresh(); } catch (e) { say(e); refresh().catch(() => {}); } busy = false; }

  async function refresh() {
    const [{ data: p }, { data: v }, { data: me2 }] = await Promise.all([
      sb.from("parties").select("*").eq("id", party.id).single(),
      sb.from("player_secrets").select("player_id,view").eq("party_id", party.id).maybeSingle(),
      sb.from("messages").select("*").eq("party_id", party.id).order("id", { ascending: true }).limit(500),
    ]);
    if (p) party = p;
    if (v) view = { ...v.view, player_id: v.player_id };
    if (me2) { if (!readBy.has(party.id)) { for (const c of ["town", "faction", "dead"]) read[c] = me2[me2.length - 1]?.id ?? 0; readBy.set(party.id, read); } messages = me2; }
    online = true;
  }

  // Timer. Never counted down locally: it's recalculated from the server's deadline, four times a second.
  let lastNudge = 0;
  function tick() {
    if (!party.ends_at) { remaining = 0; return; }
    const left = new Date(party.ends_at).getTime() - serverNow();
    remaining = Math.max(0, Math.ceil(left / 1000));
    // The server moves the game by itself. A phone that's watching can also nudge it, so it moves the instant time is up.
    if (left <= 0 && Date.now() - lastNudge > 2500) { lastNudge = Date.now(); call("tick", { party: party.id }).then(refresh).catch(() => (online = false)); }
  }
  const keepAwake = async () => { if (!prefs.awake) return; try { if ("wakeLock" in navigator && document.visibilityState === "visible") wake = await (navigator as any).wakeLock.request("screen"); } catch { /* not available */ } };
  async function wakeUp() { if (document.visibilityState !== "visible") return; await Promise.all([syncClock(true), refresh()]); keepAwake(); resubscribe(); tick(); }

  let channel: any;
  function resubscribe() {
    if (channel && channel.state === "joined") return;
    if (channel) sb.removeChannel(channel);
    channel = sb.channel("game-" + party.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "parties", filter: `id=eq.${party.id}` }, (e: any) => { party = e.new; tick(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "player_secrets", filter: `party_id=eq.${party.id}` }, (e: any) => { if (e.new?.view) view = { ...e.new.view, player_id: e.new.player_id }; })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `party_id=eq.${party.id}` }, (e: any) => { if (!messages.some((m) => m.id === e.new.id)) messages = [...messages, e.new]; })
      .subscribe();
  }
  let t1: any, t2: any;
  onMount(async () => {
    preloadSfx("bell", "snuff", "birds", "ship", "water", "horn", "knock", "tick", "tock", "gulls", "card-place");
    resubscribe(); await Promise.all([syncClock(), refresh()]); keepAwake();
    t1 = setInterval(tick, 250); t2 = setInterval(() => { if (document.visibilityState === "visible") refresh().catch(() => (online = false)); }, 10000);
    for (const ev of ["visibilitychange", "focus", "pageshow", "online"]) (ev === "visibilitychange" ? document : window).addEventListener(ev, wakeUp);
  });
  onDestroy(() => {
    stopSfx(); hush.set(!$desk && inPerson && phase !== "over"); clearInterval(t1); clearInterval(t2); if (channel) sb.removeChannel(channel); wake?.release?.();
    for (const ev of ["visibilitychange", "focus", "pageshow", "online"]) (ev === "visibilitychange" ? document : window).removeEventListener(ev, wakeUp);
  });
  // The chat follows new messages. On phones, someone reading further up stays where they are (Nik, 20 Dec) and a button
  // counts what came in below; their own message always takes them down to it.
  let lastLen = -1, lastTab = "", stick = true, below = 0, logH = 0;
  const toEnd = () => { chatEl.scrollTop = chatEl.scrollHeight; stick = true; below = 0; };
  const onLog = () => { if (chatEl.clientHeight !== logH) return; /* the box changed size; nobody scrolled */ stick = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 60; if (stick) below = 0; };
  afterUpdate(() => {
    if (!chatEl) { lastLen = -1; return; }
    if (visible.length === lastLen && tab === lastTab) return;
    const came = tab === lastTab && lastLen >= 0 ? visible.slice(lastLen) : null; lastLen = visible.length; lastTab = tab;
    if ($desk || !came || stick || came.some((m) => m.sender === me?.name)) toEnd(); else below += came.length;
  });
  // The keyboard opening makes the chat shorter; the newest line stays in view.
  function follow(el: HTMLElement) { const ro = new ResizeObserver(() => { logH = el.clientHeight; if (!$desk && stick) el.scrollTop = el.scrollHeight; }); ro.observe(el); return { destroy: () => ro.disconnect() }; }
  const putAway = () => { if (!$desk) (document.activeElement as HTMLElement | null)?.blur?.(); };

  async function send() { const body = draft.trim(); if (!body) return; draft = ""; try { await call("chat", { party: party.id, channel: chatChannel, body }); } catch (e) { say(e); draft = body; } }
  function tap(id: string) {
    touched = true;
    const next = [...picks], at = next.indexOf(id);
    if (at >= 0) next[at] = "";
    else if (slots.length === 1) next[0] = id;
    else { const k = slots.findIndex((sl: any, i: number) => !next[i] && sl.options.some((o: any) => o.id === id)); if (k < 0) return; next[k] = id; }
    picks = next;
    const prim = picks.slice(0, nPrimary);
    if (prim.length === nPrimary && prim.every(Boolean)) act("night", { targets: prim, second: slots.length > nPrimary && picks[nPrimary] ? [picks[nPrimary]] : undefined });
    else if (view.action) act("night", { targets: [] });
  }
  const clearPicks = () => { touched = true; picks = []; act("night", { targets: [] }); };
  const title = (ph: string) => ({ eyes: "Close your eyes", reveal: "Your role", discussion: "Discussion", vote: "Vote", defence: "Defence", verdict: "Verdict", night: pub?.fog ? "Fog Night" : "Night", dusk: "Dusk", dawn: "Dawn", over: pub?.winner === "Nobody" ? "Nobody wins" : `${pub?.winner} ${pub?.winner?.startsWith("The ") ? "win" : "wins"}` }[ph] ?? "");
  $: period = phase === "eyes" ? `Night ${(pub?.night ?? 0) + 1} is coming` : phase === "night" ? `Night ${pub?.night}` : phase === "over" ? "Game over" : phase === "reveal" ? "Night 1 is coming" : phase === "dawn" ? `Dawn ${pub?.night}` : `Day ${pub?.day}`;
</script>

{#if !pub || !view}
  <Loading />
{:else}
<div class="backdrop {phase === 'night' || phase === 'eyes' ? 'night' : 'day'}" style="background-image:url({import.meta.env.BASE_URL}bg/{phase === 'night' || phase === 'eyes' ? 'night' : 'day'}{$desk ? '-wide' : ''}.webp)" aria-hidden="true"></div>
{#if roomDark}<NightRoom {phase} {pub} {view} {remaining} {busy} {paused} {calling} {upNext} onEyes={() => act("eyes")} onResume={() => act("resume")} />{/if}
{#if dealing && myRole && phase === "reveal"}<DealReveal role={myRole} wide={$desk} onDone={() => (dealing = false)} />{/if}
<main class="game" class:phone={!$desk} class:kb={!$desk && $keyboard} style={!$desk && $keyboard ? `--kt:${$keyboard.top}px;--kh:${$keyboard.height}px` : undefined} inert={roomDark}>
  {#if $desk}
    <!-- Desktop (Nik, 14 Nov): the town list is also where you act. Vote, Condemn and night picks sit next to each name. -->
    <aside class="plist" aria-label="Players">
      <h3>Town · {living.length} alive</h3>
      <ul class="plain">{#each pub.players as p, i}
        {@const at = phase === "night" ? slotOf(p.id) : -1}
        <li class:gone={!p.alive} class:s0={at === 0 || (phase === "vote" && view.myVote === p.id)} class:s1={at === 1}>
          <span class="dot" class:out={!p.alive}></span>
          <span class="nm">{i + 1}. {p.name}{#if p.id === view.player_id}<span class="dim tag">(you)</span>{/if}{#if phase === "over" && p.won}<b class="lamp won">won</b>{/if}{#if phase !== "over" && (p.revealedRole || p.finalRole)}<span class="dim small rr">{p.revealedRole ?? p.finalRole}</span>{/if}{#if p.shipped}<span class="dim small rr">sent away</span>{/if}</span>
          {#if phase === "over"}<span class={FACTION_CLASS[roleByName(p.finalRole)?.faction ?? ""]}>{p.finalRole}</span>
          {:else if phase === "vote" && p.alive}
            {#if pub.tally?.[p.id]}<span class="votes">{pub.tally[p.id]}</span>{/if}
            {#if view.canCondemn && p.id !== view.player_id}<button class="pick cond" disabled={busy} on:click={() => act("condemn", { target: p.id })}>Condemn</button>{/if}
            {#if view.canVote && !isDead && p.id !== view.player_id && !p.shipped}<button class="pick" class:s0={view.myVote === p.id} disabled={busy} on:click={() => act("vote", { target: view.myVote === p.id ? null : p.id })}>{view.myVote === p.id ? "Voted" : "Vote"}</button>{/if}
          {:else if phase === "night" && !isDead && pool.some((o) => o.id === p.id)}
            <!-- Self powers (Nik, 16 Nov): anything you do to yourself sits on your own name, like a visit. The Tinkerer's self-pick reads Trigger. -->
            <button class="pick" class:s0={at === 0} class:s1={at === 1} disabled={busy || !canTake(p.id)} on:click={() => tap(p.id)}>{p.id === view.player_id && view.role === "Tinkerer" ? (at >= 0 ? "Triggering" : "Trigger") : at >= 0 ? (slots.length > 1 ? slots[at].label : "Chosen") : "Choose"}</button>
          {:else if phase === "night" && !isDead && p.id === view.player_id && view.prompt?.toggle}
            <button class="pick" class:s0={view.action?.alert} disabled={busy} on:click={() => act("night", { targets: [], alert: !view.action?.alert })}>{view.action?.alert ? (view.prompt.toggleOn ?? "Chosen") : view.prompt.toggle}</button>
          {:else if phase === "night" && !isDead && inPerson && !view.prompt && p.alive && p.id !== view.player_id}
            <button class="pick" class:s0={decoy === p.id} on:click={() => (decoy = p.id)}>{decoy === p.id ? "Chosen" : "Choose"}</button>
          {/if}
        </li>{/each}</ul>
    </aside>
  {/if}
  <!-- Desktop (Nik, 15 Nov): the logo in the top left always takes you home; while the game is running it asks first. -->
  {#if $desk}<button class="brand gbrand" aria-label="Home" on:click={() => (phase === "over" ? onHome() : (leaving = true))}>Lanterns <span class="amp">&amp;</span> Lies</button>{/if}
  {#if $desk}
  <header class="bar">
    <span class="dim">{period}</span>
    <!-- After the game (Nik, 15 Nov): your role stays shown and can no longer be hidden. -->
    {#if phase === "over"}<span class="chip {FACTION_CLASS[view.faction]}">{view.role}</span>
    {:else}<button class="chip {inPerson && !showRole ? '' : FACTION_CLASS[view.faction]}" aria-label={inPerson && !showRole ? "Show my role" : "Hide my role"} on:click={() => (showRole = !showRole)}>{chipLabel}</button>{/if}
    {#if pub.setup}<button class="icon" aria-label="Roster for this game" data-click on:click={() => (showRoster = true)}>Roster</button>{/if}
    {#if inPerson && phase !== "over"}<button class="icon" aria-label={paused ? "Resume the game" : "Pause the game"} disabled={busy} on:click={() => act(paused ? "resume" : "pause")}>{paused ? "▶" : "❚❚"}</button>{/if}
    <button class="icon spk" aria-label={speaker ? "Turn game sounds off on this device" : "Play game sounds on this device"} on:click={() => flipSpeaker(party)}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />{#if speaker}<path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{:else}<path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{/if}</svg>
    </button>
    <span class="timer" class:low={remaining <= 10 && phase !== 'over' && !paused} role="timer">{phase === "over" ? "" : paused ? fmt(Math.ceil((pub.pausedLeft ?? 0) / 1000)) : fmt(remaining)}</span>
  </header>
  {:else}
    <!-- Phones (Nik, 20 Dec): the phase, the timer and pause stay put on every tab; everything else is on the bottom bar. -->
    <header class="ptop">
      <div class="ph"><span class="dim small">{period}</span><h1 class="ptitle">{title(phase)}</h1></div>
      {#if phase !== "over"}
        {#if inPerson}<button class="icon" aria-label={paused ? "Resume the game" : "Pause the game"} disabled={busy} on:click={() => act(paused ? "resume" : "pause")}>{paused ? "▶" : "❚❚"}</button>{/if}
        <span class="timer" class:low={remaining <= 10 && !paused} role="timer">{paused ? fmt(Math.ceil((pub.pausedLeft ?? 0) / 1000)) : fmt(remaining)}</span>
      {/if}
    </header>
  {/if}
  {#if !online}<p class="banner">Reconnecting. The game carries on without you.</p>{/if}
  {#if $desk}<h1 class="ptitle">{title(phase)}</h1>
  {:else if at === "chat" || at === "players"}
    {#if isDead && phase !== "over"}<p class="strip">Your lantern is out. {inPerson ? "Stay quiet and watch the town." : "You can read the town and talk with the dead."}</p>
    {:else if phase === "vote"}<p class="strip">{view.canVote ? `Trial ${pub.trial} of ${pub.maxTrials}. ${pub.needed} votes needed.` : "You cannot vote today."}</p>
    {:else if phase === "defence"}<p class="strip"><b>{nameOf(pub.accused)}</b> {pub.accused === view.player_id ? "(you)" : ""} is on trial. {pub.accused === view.player_id ? "Only you can type. Make your case." : "Only the accused can type."}</p>
    {:else if phase === "verdict"}<p class="strip"><b>{nameOf(pub.accused)}</b> is on trial. {view.canVerdict ? "Give your verdict." : "The town decides."}</p>
    {:else if phase === "dawn"}<p class="strip">The sun comes up over the river.</p>{/if}
  {/if}

  {#if $desk}
  <section class="panel">
      {#if phase === "over"}<p class="dim">Every role is shown on the left.</p>
      {:else if isDead}<p class="dim">Your lantern is out. {inPerson ? "Stay quiet and watch the town." : "You can read the town and talk with the dead."}</p>
      {:else if phase === "reveal"}<p class="dim">Read your role on the right. Night 1 is coming.</p>
      {:else if phase === "vote"}<p class="dim">{#if view.canVote}Trial {pub.trial} of {pub.maxTrials}. {pub.needed} votes needed. Vote with the buttons on the left.{:else}You cannot vote today.{/if}</p>
      {:else if phase === "defence"}<p><b>{nameOf(pub.accused)}</b> {pub.accused === view.player_id ? "(you)" : ""} is on trial. <span class="dim">{pub.accused === view.player_id ? "Only you can type. Make your case." : "Only the accused can type."}</span></p>
      {:else if phase === "verdict"}<p><b>{nameOf(pub.accused)}</b> is on trial. <span class="dim">{view.canVerdict ? "Give your verdict." : "The town decides."}</span></p>
      {:else if phase === "night"}
        {#if slots.length}
          <div class="nightbar"><span>{view.prompt.label}{#if view.commanded && nPrimary === 1}. The Kingpin commands a second target{/if}. Choose on the left.</span>{#if slots.length > 1}<span class="legend">{#each slots as sl, k}<span class="lg s{k}">{sl.label}</span>{/each}</span>{/if}{#if view.action}<button class="ghost" disabled={busy} on:click={clearPicks}>Clear</button>{/if}</div>
        {:else if view.prompt}<p class="dim">{view.prompt.label.replace(/\.$/, "")}. Use the button on your own name on the left.</p>
        {:else if inPerson}<p class="dim small">You have no action tonight. Choose a name on the left anyway, so nobody in the room can tell. Nothing is sent.</p>
        {:else}<p class="dim">You have nothing to do tonight.</p>{/if}
      {:else if phase === "dawn"}<p class="dim">The sun comes up over the river.</p>
      {:else}<p class="dim">Talk it through. {living.length} lanterns still burn.</p>{/if}
    {#if view.canReveal && !showRole}<button class="ghost" disabled={busy} on:click={() => act("reveal")}>Reveal yourself as the {view.role}</button>{/if}
  </section>
  {:else if at === "players"}
  <section class="panel">
    <div class="phead"><h2>Players <span class="dim small">{living.length} alive</span></h2>{#if pub.setup}<button class="ghost" data-click on:click={() => (showRoster = true)}>Roster</button>{/if}</div>
    {#if phase === "over"}
      <ul class="plain roster">{#each pub.players as p}<li class:gone={!p.alive}><span>{p.name}{#if p.won}<b class="lamp won">won</b>{/if}</span><span class={FACTION_CLASS[roleByName(p.finalRole)?.faction ?? ""]}>{p.finalRole}</span></li>{/each}</ul>
    {:else if phase === "vote" && !isDead}
      <ul class="plain picker">{#each living as p}
        <li><button class:sel={view.myVote === p.id} disabled={busy || !view.canVote || p.shipped || p.id === view.player_id} on:click={() => act("vote", { target: view.myVote === p.id ? null : p.id })}><span>{p.name}{#if p.id === view.player_id}<span class="dim tag">(you)</span>{/if}{#if p.revealedRole || p.finalRole}<span class="dim tag">{p.revealedRole ?? p.finalRole}</span>{/if}{#if p.shipped}<span class="dim tag">sent away</span>{/if}</span><span class="count">{pub.tally[p.id] ?? 0}</span></button></li>
      {/each}</ul>
      {#if view.canCondemn}<details><summary>Condemn a player</summary><ul class="plain picker">{#each living as p}{#if p.id !== view.player_id}<li><button disabled={busy} on:click={() => act("condemn", { target: p.id })}>{p.name}</button></li>{/if}{/each}</ul></details>{/if}
    {:else if phase === "night" && !isDead && (view.prompt || inPerson)}
      {#if view.prompt}
        <p>{view.prompt.label}</p>
        {#if view.prompt.toggle}
          <button class:sel={view.action?.alert} class="wide" disabled={busy} on:click={() => act("night", { targets: [], alert: !view.action?.alert })}>{view.action?.alert ? (view.prompt.toggleOn ?? "Chosen") : view.prompt.toggle}</button>
        {:else}
          {#if slots.length > 1}<div class="legend">{#each slots as sl, k}<span class="lg s{k}">{sl.label}</span>{/each}</div>{/if}
          {#if view.commanded && nPrimary === 1}<p class="dim small">The Kingpin commands a second target: choose two names.</p>{/if}
          <ul class="plain picker">{#each pool as o}{@const n = slotOf(o.id)}<li><button class:sel={n === 0} class:s1={n === 1} disabled={busy || !canTake(o.id)} on:click={() => tap(o.id)}><span>{o.name}</span>{#if n >= 0 && slots.length > 1}<span class="lg s{n}">{slots[n].label}</span>{/if}</button></li>{/each}</ul>
          {#if view.action}<button class="ghost" disabled={busy} on:click={clearPicks}>Clear my choice</button>{/if}
        {/if}
      {:else}
        <p class="dim small">You have no action tonight. Tap a name anyway, so nobody in the room can tell. Nothing is sent.</p>
        <ul class="plain picker">{#each living as p}{#if p.id !== view.player_id}<li><button class:sel={decoy === p.id} on:click={() => (decoy = p.id)}>{p.name}</button></li>{/if}{/each}</ul>
      {/if}
    {:else}
      {#if phase === "night" && !isDead}<p class="dim">You have nothing to do tonight.</p>{/if}
      <ul class="plain roster">{#each living as p}<li><span><i class="dot" aria-hidden="true"></i>{p.name}{#if p.id === view.player_id}<span class="dim tag">(you)</span>{/if}</span><span class="dim">{p.revealedRole ?? p.finalRole ?? (p.shipped ? "sent away" : "")}</span></li>{/each}</ul>
    {/if}
    {#if out.length && phase !== "over"}
      <h3>Lanterns out</h3>
      <ul class="plain roster">{#each out as p}<li class="gone"><span><i class="dot out" aria-hidden="true"></i>{p.name}{#if p.id === view.player_id}<span class="tag">(you)</span>{/if}</span><span class="dim">{p.revealedRole ?? p.finalRole ?? ""}</span></li>{/each}</ul>
    {/if}
    {#if view.canReveal}<button class="ghost" disabled={busy} on:click={() => act("reveal")}>Reveal yourself as the {view.role}</button>{/if}
  </section>
  {:else if at === "role"}
  <section class="panel">
    {#if inPerson && !["reveal", "over"].includes(phase)}<p class="dim small tc">Opening another tab hides your role again.</p>{/if}
    {#if myRole}<RoleCard role={myRole} guideLinks={false} /><RoleExtras {view} />{/if}
  </section>
  {:else if at === "settings"}
  <section class="panel">
    <Settings inGame>
      {#if hasBots && phase !== "over"}
        <h3 class="group">Test game</h3>
        <!-- Not during an in-person Night: a stray tap on it once ended a turn (Nik, 27 Nov). -->
        <button class="line" disabled={busy || (inPerson && phase === "night")} on:click={() => act("skip")}><span>Skip this phase<br /><span class="dim small">{inPerson && phase === "night" ? "Not during the Night in person." : "Test games only."}</span></span></button>
      {/if}
      <h3 class="group">Sound</h3>
      <button class="line" role="switch" aria-checked={speaker} on:click={() => flipSpeaker(party)}><span>Game sounds on this phone<br /><span class="dim small">{inPerson ? "Bells, cards and the river. In person, one phone plays them for the room." : "Bells, cards and the river."}</span></span><span class="toggle" class:on={speaker}></span></button>
    </Settings>
  </section>
  {/if}

  {#if $desk || at === "chat"}
  <section class="chat">
    {#if (isEvil && phase === "night") || (isDead && !inPerson)}
      <div class="tabs">
        {#each chats as c}<button class:on={tab === c} aria-pressed={tab === c} on:click={() => { tab = c; sidePicked = true; }}>{c === "town" ? "Town" : c === "dead" ? "The dead" : view.faction}{#if !$desk && tab !== c && fresh[c]}<span class="badge" aria-label="{fresh[c]} new">{fresh[c]}</span>{/if}</button>{/each}
      </div>
    {/if}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions a11y-no-static-element-interactions -->
    <div class="log" bind:this={chatEl} use:follow on:scroll={onLog} on:click={putAway} aria-live="polite">
      <!-- Highlights (Nik, 19 Dec): headings per Night, Dawn and Day, deaths in their own box, and your results under them. -->
      {#each rows as r (r.key)}
        {#if r.kind === "head"}<h4 class="when"><span>{r.label}</span>{#if r.note}<small>{r.note}</small>{/if}</h4>
        {:else if r.kind === "mine"}<div class="mine"><small>Only you</small>{#each r.ms as m (m.id)}<p>{@html summaryHtml(m.body)}</p>{/each}</div>
        {:else}<p class:narr={r.m.sender === "Narrator" && r.m.channel !== "private"} class:priv={r.m.channel === "private"} class:kill={r.tone === "kill"} class:good={r.tone === "good"} class:late={wait(r) > 0} style={wait(r) > 0 ? `--wait:${wait(r)}s` : undefined} on:animationend={() => shown(r.key)}>{#if r.m.sender !== "Narrator"}<b>{r.m.sender}:</b> {/if}{@html summaryHtml(r.m.body)}</p>{/if}
      {/each}
    </div>
    {#if !$desk && below}<button class="newer" on:click={toEnd}>{below} new ↓</button>{/if}
    {#if canType}
      <form class="send" on:submit|preventDefault={send}><input bind:value={draft} maxlength="300" placeholder={tab === "town" ? "Type to the town" : tab === "dead" ? "Type to the dead" : "Type to your side"} aria-label="Message" /><button class="go" type="submit" on:mousedown={(e) => { if (!$desk) e.preventDefault(); /* the box keeps the keyboard open */ }}>Send</button></form>
    {:else if tab === "faction" && view.role === "Kingpin"}<p class="dim small pad">You can read your side's chat, but you cannot write in it.</p>
    {:else if !pub.townChat && tab === "town" && phase !== "night"}<p class="dim small pad">Town chat is off. Talk out loud.</p>{/if}
  </section>
  {/if}
  {#if $desk}
    <!-- Desktop (Nik, 14 Nov): your role stays on the right for the whole game. Powers are never here: they sit on your own name on the left (16 Nov). -->
    <aside class="rcol" aria-label="Your role">
      {#if inPerson && !showRole && phase !== "over"}
        <p class="dim">Your role is hidden, so nobody can read it over your shoulder.</p><button class="wide" on:click={() => (showRole = true)}>Show my role</button>
      {:else if myRole}
        <RoleCard role={myRole} guideLinks={false} />
        <RoleExtras {view} />
        {#if inPerson && phase !== "over"}<button class="ghost wide" on:click={() => (showRole = false)}>Hide my role</button>{/if}
      {/if}
    </aside>
  {/if}
  <!-- Verdict (Nik, 14 Nov): a small see-through card in the middle of the screen instead of two big buttons; the chat stays readable behind it. -->
  {#if phase === "verdict" && view.canVerdict && !isDead && !paused && ($desk || at === "chat" || at === "players")}
    <div class="vpop" role="dialog" aria-label="Verdict">
      <p><b>{nameOf(pub.accused)}</b><br /><span class="dim small">Guilty or innocent?</span></p>
      <div class="pair"><button class="guilty" class:sel={view.myVerdict === "guilty"} disabled={busy} on:click={() => act("verdict", { choice: "guilty" })}>Guilty</button><button class:sel={view.myVerdict === "innocent"} disabled={busy} on:click={() => act("verdict", { choice: "innocent" })}>Innocent</button></div>
    </div>
  {/if}
  <!-- Gone in the dark room, so every sleeping phone looks the same and has nothing to tap. -->
  {#if !$desk && !roomDark}<PhoneBar game {at} badge={unread} {todo} onGo={goTab} />{/if}

  {#if paused}
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Game paused">
      <div class="sheet tc">
        <h2>Paused</h2>
        <p class="dim">{pub.pausedBy ?? "Someone"} paused the game. {fmt(Math.ceil((pub.pausedLeft ?? 0) / 1000))} left in this phase.</p>
        <p class="dim small">Votes, night choices and the evil side's chat wait until the game resumes. Anyone can resume it.</p>
        <button class="go wide" disabled={busy} on:click={() => act("resume")}>Resume</button>
      </div>
    </div>
  {/if}
  {#if leaving}
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Leave the game">
      <div class="sheet tc">
        <h2>{$desk ? "Leave the game?" : "Back to the lobby?"}</h2>
        <p class="dim">The game carries on without you.{$desk ? "" : " You can return to it from Play."}</p>
        <div class="pair"><button class="ghost" data-click on:click={() => (leaving = false)}>Stay</button><button class="go" data-click on:click={() => { leaving = false; onHome(); }}>{$desk ? "Leave" : "Lobby"}</button></div>
      </div>
    </div>
  {/if}
  {#if showRoster}
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Roster">
      <div class="sheet scroll" bind:this={sheetEl}>
        {#if !libRole}<h2>{rosterView === "roles" ? "Roles" : "Roster"}</h2>{/if}
        {#if libRole}
          <button class="link back" on:click={closeLibRole}>Back</button><RoleCard role={libRole} guideLinks={false} />
        {:else if rosterView === "roles"}
          <button class="link back" on:click={() => (rosterView = "roster")}>Back to the roster</button>
          <Library oneLine roles={allRoles()} bind:factionFilter={libF} bind:typeFilter={libT} bind:search={libSearch} onOpen={(r) => { sheetScroll = sheetEl?.scrollTop ?? 0; libRole = r; if (sheetEl) sheetEl.scrollTop = 0; }} />
        {:else}
          <p class="dim small">{pub.size} players · evil side: {pub.setup}. Tap a line to see its roles.</p>
          <Roster size={pub.size} mode={pub.setup} onPick={(f, t) => { libF = f; libT = t; libSearch = ""; rosterView = "roles"; }} />
        {/if}
        <button class="wide" data-click on:click={closeRoster}>Close</button>
      </div>
    </div>
  {/if}
  <!-- Not during an in-person Night: a stray tap ended a turn (Nik, 27 Nov). On phones it's in the game's Settings. -->
  {#if $desk && hasBots && phase !== "over" && !(inPerson && phase === "night")}<button class="skip" disabled={busy} on:click={() => act("skip")}>Skip this phase (test games only)</button>{/if}
  {#if err}<p class="toast" role="alert">{err}</p>{/if}
</main>
{/if}
