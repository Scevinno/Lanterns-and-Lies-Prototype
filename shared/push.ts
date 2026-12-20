// Who gets a notification (Nik, 20 Dec): nobody whose game is on a screen right now.
export const BEAT_SECONDS = 10;
/** How long the server believes "it's on my screen" without hearing it again: two missed beats and a bit. The database sets
 *  the time itself (lnl_on_screen in supabase/migrations/20261220_on_screen.sql); a test keeps the two the same. */
export const FRESH_SECONDS = 25;
/** `seen` is null when the table can't be read; then everyone is told, because a missed turn is worse than an extra banner. */
export function toNotify(users: (string | null)[], seen: { user_id: string; until: string }[] | null, now: number): string[] {
  const watching = new Set((seen ?? []).filter((r) => new Date(r.until).getTime() > now).map((r) => r.user_id));
  return [...new Set(users.filter((u): u is string => !!u))].filter((u) => !watching.has(u));
}
