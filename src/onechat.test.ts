// One chat (Nik, 20 Dec): an evil side's Night talk is inside the chat for them, and for nobody else is there any sign of it.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canChat, createGame, forceAdvance, privateView, seeded, type GameState } from "../shared/engine";
import { chatRows, inMyChat, type Msg } from "./chatlog";

// The database's own read rule, taken from the newest migration that defines it, so this tests what is really enforced.
function readRule() {
  const sql = readdirSync("supabase/migrations").sort().map((f) => readFileSync("supabase/migrations/" + f, "utf8")).filter((t) => /function public\.can_read_message/i.test(t)).pop()!;
  const rule = /x\.user_id = auth\.uid\(\) and \(([\s\S]+?)\)\)\s*\$function\$/.exec(sql)![1].replace(/--.*$/gm, "");
  const js = rule.replace(/\(s\.view->>'(\w+)'\)|s\.view->>'(\w+)'/g, (_, a, b) => `String(view.${a ?? b})`).replace(/m\.(\w+)/g, "m.$1").replace(/x\.id/g, "me").replace(/<>/g, "!==").replace(/([^!<>=])=([^=])/g, "$1===$2").replace(/\band\b/g, "&&").replace(/\bor\b/g, "||");
  return new Function("m", "view", "me", `return (${js})`) as (m: any, view: any, me: string) => boolean;
}
const mayRead = readRule(), EVIL = ["Mafia", "Syndicate"], names = ["Nik", "Mara", "Tom", "Elsie", "Josef", "Petra", "Finn", "Wren", "Otto", "Lena"];

/** A whole game in which everyone who is allowed to write at Night does. `all` is the database; `see` is what reaches one phone. */
function play(seed: number, mode: "Mafia" | "Syndicate", each: (s: GameState, all: Msg[], see: (id: string) => Msg[]) => void, change?: (s: GameState) => void) {
  const r = seeded(seed); let id = 1, now = 1000; const all: (Msg & { recipient?: string })[] = [];
  const { state: s, msgs } = createGame({ players: names.map((n, i) => ({ id: "p" + i, name: n, bot: true })), mode, timers: { discussion: 240, vote: 30, defence: 30, verdict: 15, night: 60 }, townChat: true }, r, now);
  change?.(s);
  const add = (ms: typeof msgs) => ms.forEach((m) => all.push({ id: id++, channel: m.channel, recipient: m.to, sender: "Narrator", body: m.text, created_at: String(now) }));
  const view = (p: string) => ({ ...privateView(s, p), over: s.phase === "over" }), see = (p: string) => all.filter((m) => mayRead(m, view(p), p));
  add(msgs);
  for (let i = 0; i < 200; i++) {
    for (const p of s.players) if (canChat(s, p.id, "faction")) all.push({ id: id++, channel: p.faction, sender: p.name, body: `whisper ${s.night}`, created_at: "w" + id });
    each(s, all, see); if (s.phase === "over") break;
    now = s.endsAt + 1; add(forceAdvance(s, now, r));
  }
}
const games = (f: Parameters<typeof play>[2]) => { for (let i = 1; i <= 24; i++) play(i, i % 2 ? "Mafia" : "Syndicate", f); };

describe("one chat", () => {
  it("the database never sends a side's talk to anyone outside it while the game runs: the dead, and players whose role changed, included", () => {
    let whispers = 0, outsiders = 0, dead = 0;
    games((s, all, see) => {
      if (s.phase === "over") return;
      for (const p of s.players) {
        const got = see(p.id).filter((m) => EVIL.includes(m.channel));
        if (!EVIL.includes(p.faction)) { expect(got).toEqual([]); outsiders++; if (!p.alive) dead++; }
        else { expect(got).toEqual(all.filter((m) => m.channel === p.faction)); whispers += got.length; }
      }
    });
    expect(whispers).toBeGreaterThan(500); expect(outsiders).toBeGreaterThan(500); expect(dead).toBeGreaterThan(100);
  });
  it("an outsider's chat is the same, row for row, as if nothing had been said, after the game too", () => {
    games((s, all, see) => { for (const p of s.players) if (!EVIL.includes(p.faction)) {
      const silent = all.filter((m) => !EVIL.includes(m.channel) && mayRead(m, { ...privateView(s, p.id), over: s.phase === "over" }, p.id));
      expect(chatRows(see(p.id).filter((m) => inMyChat(m, p.faction)))).toEqual(chatRows(silent.filter((m) => inMyChat(m, p.faction))));
    } });
  });
  it("for the side it stays in its own Night, one box each, in order, through the Days and the end of the game", () => {
    let boxes = 0;
    games((s, _all, see) => { for (const p of s.players) if (EVIL.includes(p.faction)) {
      const rows = chatRows(see(p.id).filter((m) => inMyChat(m, p.faction))); let head = "";
      for (const r of rows) if (r.kind === "head") head = r.label; else if (r.kind === "side") { boxes++; for (const m of r.ms) expect(head).toBe("Night " + m.body.split(" ")[1]); expect(r.ms.map((m) => m.id)).toEqual(r.ms.map((m) => m.id).sort((a, b) => a - b)); }
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    } });
    expect(boxes).toBeGreaterThan(200);
  });
  it("a line stored just after the dawn news still goes in its Night", () => {
    const n = (id: number, body: string, at: string): Msg => ({ id, channel: "town", sender: "Narrator", body, created_at: at });
    const rows = chatRows([n(1, "Night 2: a clear night falls.", "a"), n(2, "Finn's lantern went out in the night.", "b"), { id: 3, channel: "Mafia", sender: "Tom", body: "now", created_at: "c" }, n(4, "Day 2.", "d")]);
    expect(rows.map((r) => (r.kind === "head" ? r.label : r.kind))).toEqual(["Night 2", "side", "Dawn 2", "line", "Day 2"]);
  });
  it("nobody writes once the game is over, the dead never write, and there is no chat of the dead", () => {
    games((s) => { for (const p of s.players) for (const c of ["town", "faction", "dead"]) if (s.phase === "over" || !p.alive || c === "dead") expect(canChat(s, p.id, c)).toBe(false); });
  });
  it("the Kingpin reads his side's talk and cannot add to it", () => {
    let seen = 0;
    for (let i = 1; i <= 8; i++) play(i, "Syndicate", (s, _all, see) => { const k = s.players.find((p) => p.role === "Kingpin"); if (!k || s.phase === "over") return; expect(canChat(s, k.id, "faction")).toBe(false); seen += see(k.id).filter((m) => m.channel === "Syndicate").length; },
      (s) => { const k = s.players.find((p) => p.faction === "Syndicate")!; k.role = k.ability = "Kingpin"; });
    expect(seen).toBeGreaterThan(20);
  });
});
