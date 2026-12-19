// Chat grouping and phase sounds, run over real games from the rules engine (19 Dec).
import { describe, expect, it } from "vitest";
import { createGame, forceAdvance, publicView, seeded } from "../shared/engine";
import { chatRows, type Msg } from "./chatlog";
import { cues } from "./gameSounds";

const names = ["Nik", "Mara", "Tom", "Elsie", "Josef", "Petra", "Finn", "Wren", "Otto", "Lena"];
function play(seed: number, mode: "Mafia" | "Syndicate") {
  const r = seeded(seed); let now = 1000, id = 1;
  const { state: s, msgs } = createGame({ players: names.map((n, i) => ({ id: "p" + i, name: n, bot: i > 0 })), mode, timers: { discussion: 240, vote: 30, defence: 30, verdict: 15, night: 60 }, townChat: true }, r, now);
  const log: Msg[] = [], steps: { from: any; to: any; said: string[] }[] = [];
  const add = (ms: typeof msgs) => { for (const m of ms) if (m.channel === "town" || m.to === "p0") log.push({ id: id++, channel: m.channel, sender: "Narrator", body: m.text, created_at: String(now) }); };
  add(msgs);
  for (let i = 0; i < 200 && s.phase !== "over"; i++) { const from = JSON.parse(JSON.stringify(publicView(s))); now = s.endsAt + 1; const ms = forceAdvance(s, now, r); add(ms); steps.push({ from, to: JSON.parse(JSON.stringify(publicView(s))), said: ms.filter((m) => m.channel === "town").map((m) => m.text) }); }
  return { log, steps };
}
const games = Array.from({ length: 40 }, (_, i) => play(i + 1, i % 2 ? "Syndicate" : "Mafia"));

describe("chat grouping", () => {
  it("keeps every message exactly once, apart from the Night and Day lines that become headings", () => {
    for (const { log } of games) {
      const rows = chatRows(log), kept = rows.flatMap((r) => (r.kind === "line" ? [r.m.id] : r.kind === "mine" ? r.ms.map((m) => m.id) : []));
      const heads = log.filter((m) => m.channel === "town" && (/^Night \d+: /.test(m.body) || /^Day \d+\.$/.test(m.body)));
      expect(kept.length + heads.length).toBe(log.length); expect(new Set(kept).size).toBe(kept.length);
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    }
  });
  it("puts each morning under its own heading, deaths before your results", () => {
    for (const { log } of games) {
      const rows = chatRows(log), dawns = rows.filter((r) => r.kind === "head" && r.label.startsWith("Dawn")).length;
      const mornings = new Set(log.filter((m) => /went out in the night\.$|^Every lantern is still burning/.test(m.body)).map((m) => m.created_at)).size;
      expect(dawns).toBe(mornings);
      rows.forEach((r, i) => { if (r.kind === "line" && /went out in the night\.$/.test(r.m.body)) { expect(r.tone).toBe("kill"); expect(rows[i - 1].kind).not.toBe("mine"); } });
    }
  });
  it("never highlights a player who types the narrator's words", () => {
    const [r] = chatRows([{ id: 1, channel: "town", sender: "Tom", body: "Nik's lantern went out in the night." }]);
    expect(r).toMatchObject({ kind: "line", tone: "" });
  });
});

describe("phase sounds", () => {
  const has = (c: { s: string }[], s: string) => c.filter((x) => x.s === s).length;
  it("tolls once for every death, and never when nobody died, except to call dusk", () => {
    let deaths = 0;
    for (const { steps } of games) for (const { from, to } of steps) {
      const died = to.players.filter((p: any) => !p.alive && from.players.find((q: any) => q.id === p.id).alive).length, c = cues(from, to); deaths += died;
      if (died) { if (to.phase === "dawn") expect(has(c, "bell")).toBe(Math.min(died, 4)); else expect(has(c, "bell")).toBe(1); }
      else if (to.phase !== "dusk") expect(has(c, "bell")).toBe(0);
    }
    expect(deaths).toBeGreaterThan(50);
  });
  it("is silent when a player is found innocent", () => {
    let seen = 0;
    for (const { steps } of games) for (const { from, to, said } of steps) if (said.some((t) => /was found innocent/.test(t)) && to.phase !== "over") { seen++; expect(cues(from, to)).toEqual([]); }
    expect(seen).toBeGreaterThan(10);
  });
  it("sounds the foghorn on Fog Nights only, and says nothing on a first look or after a missed phase", () => {
    for (const { steps } of games) for (const { from, to } of steps) { if (to.phase === "night") expect(has(cues(from, to), "horn")).toBe(to.fog ? 1 : 0); expect(cues(null, to)).toEqual([]); expect(cues({ ...from, phaseNo: from.phaseNo - 1 }, to)).toEqual([]); }
  });
});
