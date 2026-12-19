// What a change of phase sounds like (Nik, 19 Dec). Worked out from the public state alone, so it can't know or leak a role.
import type { Sound } from "./sfx";
type Pub = { phase: string; phaseNo: number; fog?: boolean; players: { id: string; alive: boolean }[] };
export type Cue = { s: Sound; at: number; until?: number };

/** At dawn each death lands on its own, this many seconds in; the chat shows the name at the same moment. */
export const deathAt = (i: number) => 2.4 + Math.min(i, 3) * 2;

export function cues(prev: Pub | null, next: Pub): Cue[] {
  if (!prev || next.phaseNo !== prev.phaseNo + 1) return []; // first look, or this screen slept through a phase
  const was = new Map(prev.players.map((p) => [p.id, p.alive]));
  const died = next.players.filter((p) => was.get(p.id) && !p.alive).length, relit = next.players.filter((p) => was.get(p.id) === false && p.alive).length;
  const out: Cue[] = [];
  const death = (at: number) => out.push({ s: "snuff", at }, { s: "bell", at: at + 0.35 });
  if (next.phase === "dawn") {
    out.push({ s: "birds", at: 0, ...(died ? { until: 1.5 } : {}) });
    for (let i = 0; i < Math.min(died, 4); i++) death(deathAt(i));
    if (!died) out.push({ s: "ship", at: 2.2 });
    if (relit) out.push({ s: "light", at: died ? deathAt(died - 1) + 1.8 : 4 });
  } else if (next.phase === "over") {
    if (died) death(0.2);
    out.push({ s: "gulls", at: died ? 3.4 : 0.4 });
  } else if (died) death(0.2); // voted out or Condemned: the same sound as any other death
  else if (next.phase === "dusk" && prev.phase !== "verdict") out.push({ s: "bell", at: 0.2 }); // silent after an innocent verdict (Nik): a toll there would sound like a death
  else if (next.phase === "defence") out.push({ s: "knock", at: 0 });
  else if (next.phase === "night" && next.fog) out.push({ s: "horn", at: 1.8 });
  return out;
}
