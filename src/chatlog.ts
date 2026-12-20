// The town chat, grouped for reading (Nik, 19 Dec): a heading for each Night, Dawn and Day, deaths that stand out, and your
// own results in a box under them. What an evil side said to each other at Night sits in that Night, in one box of their colour (20 Dec). The server stores everything a Night produced in one go, so those lines share a time.
export type Msg = { id: number; channel: string; sender: string; body: string; created_at?: string };
export type Row =
  | { key: string; kind: "head"; label: string; note: string }
  | { key: string; kind: "line"; m: Msg; tone: "" | "kill" | "good"; nth: number }
  | { key: string; kind: "mine" | "side"; ms: Msg[] };

/** The lines this player's chat shows: the town, their own results and, for an evil player, their own side. The database
 *  already refuses to send anyone else's; after the game it sends them all, and this still keeps them off the screen. */
export const inMyChat = (m: Msg, faction: string | undefined) => m.channel === "town" || m.channel === "private" || ((faction === "Mafia" || faction === "Syndicate") && m.channel === faction);

const KILL = /'s lantern went out in the night\.$/, QUIET = /^Every lantern is still burning this morning\.$/, RELIT = /'s lantern has been relit\.$/;
const EXECUTED = /(was found guilty, .* and executed|was Condemned by the Judge and executed|Condemned a Lanternkeeper and was overthrown\. .* is spared)\.$/;
const narr = (m: Msg) => m.sender === "Narrator" && m.channel === "town"; // a player typing the same words never counts
const isDawn = (m: Msg) => narr(m) && (KILL.test(m.body) || QUIET.test(m.body));

export function chatRows(ms: Msg[]): Row[] {
  const out: Row[] = []; let night = "", side: Msg[] | null = null, dawn = -1;
  // One box a Night. A line sent in the Night's last moment can be stored after the dawn news; it still goes in its Night.
  const whisper = (m: Msg) => { if (side) { side.push(m); return; } side = [m]; const row: Row = { key: "side" + m.id, kind: "side", ms: side }; if (dawn >= 0) out.splice(dawn++, 0, row); else out.push(row); };
  const line = (m: Msg, nth = 0) => out.push({ key: "m" + m.id, kind: "line", m, nth, tone: !narr(m) ? "" : KILL.test(m.body) || EXECUTED.test(m.body) ? "kill" : QUIET.test(m.body) || RELIT.test(m.body) ? "good" : "" });
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i], n = narr(m) ? /^Night (\d+): (.+)$/.exec(m.body) : null, d = narr(m) ? /^Day (\d+)\.$/.exec(m.body) : null;
    if (m.channel === "Mafia" || m.channel === "Syndicate") { whisper(m); continue; }
    if (n) { night = n[1]; side = null; dawn = -1; out.push({ key: "m" + m.id, kind: "head", label: "Night " + n[1], note: n[2][0].toUpperCase() + n[2].slice(1) }); continue; }
    if (d) { out.push({ key: "m" + m.id, kind: "head", label: "Day " + d[1], note: "" }); continue; }
    // The morning: this line and the ones stored with it. Deaths come first, then what only you learned, then the rest.
    let j = i; while (j + 1 < ms.length && m.created_at && ms[j + 1].created_at === m.created_at) j++;
    const batch = ms.slice(i, j + 1);
    if (!batch.some(isDawn)) { line(m); continue; }
    dawn = out.length; out.push({ key: "dawn" + night, kind: "head", label: "Dawn " + night, note: "" });
    const top = batch.filter((x) => isDawn(x) || (narr(x) && RELIT.test(x.body))), mine = batch.filter((x) => x.channel === "private");
    top.forEach((x, k) => line(x, k));
    if (mine.length) out.push({ key: "mine" + night, kind: "mine", ms: mine });
    batch.filter((x) => !top.includes(x) && !mine.includes(x)).forEach((x) => line(x));
    i = j;
  }
  return out;
}
