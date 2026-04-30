import { supabase } from "./supabase";

function toClientPlayer(row) {
  return {
    id: row.id,
    name: row.name,
    rating: row.rating,
    wins: row.wins,
    losses: row.losses,
    peak: row.peak,
    winStreak: row.win_streak ?? 0,
    lossStreak: row.loss_streak ?? 0,
  };
}

function toClientMatch(row) {
  return {
    id: row.id,
    date: row.played_at,
    mode: row.mode,
    team1: row.team1,
    team2: row.team2,
    winner: row.winner,
    cupsRemaining: row.cups_remaining,
    changes: row.changes ?? {},
    team1DoubleDown: !!row.team1_double_down,
    team2DoubleDown: !!row.team2_double_down,
  };
}

export async function fetchLeague() {
  const [playersRes, matchesRes] = await Promise.all([
    supabase
      .from("players")
      .select("*")
      .order("rating", { ascending: false }),
    supabase
      .from("matches")
      .select("*")
      .order("played_at", { ascending: false }),
  ]);
  if (playersRes.error) throw playersRes.error;
  if (matchesRes.error) throw matchesRes.error;
  return {
    players: playersRes.data.map(toClientPlayer),
    matches: matchesRes.data.map(toClientMatch),
  };
}

export async function addPlayer(name) {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return { ok: false, error: "Name is required" };

  const { error } = await supabase.from("players").insert({ name: trimmed });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Name already exists" };
    return { ok: false, error: error.message ?? "Failed to add player" };
  }
  return { ok: true };
}

export async function removePlayer(id) {
  const { error } = await supabase.from("players").delete().eq("id", id);
  if (error) throw error;
}

export async function recordMatch({
  team1,
  team2,
  winner,
  cupsRemaining,
  team1DoubleDown = false,
  team2DoubleDown = false,
}) {
  const { error } = await supabase.rpc("record_match", {
    p_team1: team1,
    p_team2: team2,
    p_winner: winner,
    p_cups_remaining: cupsRemaining,
    p_team1_double_down: team1DoubleDown,
    p_team2_double_down: team2DoubleDown,
  });
  if (error) throw error;
}

export async function undoLastMatch() {
  const { error } = await supabase.rpc("undo_last_match");
  if (error) throw error;
}

// Subscribes to changes on both tables. The callback fires for any insert/
// update/delete; the App listens and re-fetches the full league on each event.
export function subscribeToLeague(onChange) {
  const channel = supabase
    .channel("league")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "players" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "matches" },
      onChange
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
