/**
 * Weighted random lineup suggestions — avoids the same people playing
 * again-to-back by penalizing anyone who appeared in the last match and
 * anyone who shows up often in recent history.
 */

/** How many recent matches count toward “fatigue” (appearances). */
export const ROTATION_HISTORY_MATCHES = 14;

/** Higher → stronger penalty per appearance in that window. */
export const APPEARANCE_PENALTY = 2.2;

/** Weight multiplier if you played in the immediately previous match (< 1). */
export const JUST_PLAYED_FACTOR = 0.18;

export function countAppearancesByPlayer(matches, windowSize = ROTATION_HISTORY_MATCHES) {
  /** @type {Record<string, number>} */
  const counts = {};
  const slice = matches.slice(0, Math.max(0, windowSize));
  for (const m of slice) {
    for (const id of m.team1 || []) counts[id] = (counts[id] ?? 0) + 1;
    for (const id of m.team2 || []) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export function playersInLastMatch(matches) {
  const m = matches[0];
  if (!m) return new Set();
  return new Set([...(m.team1 || []), ...(m.team2 || [])]);
}

function weightedPickIndex(weights) {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0) return 0;
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * @param {{ players: { id: string }[], mode: "1v1" | "2v2", matches: { team1: string[], team2: string[] }[] }} opts
 * @returns {{ team1: string[], team2: string[] } | null}
 */
export function pickNextLineup({ players, mode, matches }) {
  const need = mode === "1v1" ? 2 : 4;
  if (players.length < need) return null;

  const appearances = countAppearancesByPlayer(matches, ROTATION_HISTORY_MATCHES);
  const lastSet = playersInLastMatch(matches);

  function weightFor(p) {
    const app = appearances[p.id] ?? 0;
    const justPlayed = lastSet.has(p.id) ? JUST_PLAYED_FACTOR : 1;
    return (1 / (1 + app * APPEARANCE_PENALTY)) * justPlayed;
  }

  const pool = [...players];
  const picked = [];

  for (let k = 0; k < need; k++) {
    const weights = pool.map(weightFor);
    const idx = weightedPickIndex(weights);
    picked.push(pool.splice(idx, 1)[0]);
  }

  shuffleInPlace(picked);

  if (mode === "1v1") {
    return { team1: [picked[0].id], team2: [picked[1].id] };
  }

  return {
    team1: [picked[0].id, picked[1].id],
    team2: [picked[2].id, picked[3].id],
  };
}
