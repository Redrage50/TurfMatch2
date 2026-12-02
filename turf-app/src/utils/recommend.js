// Recommendation engine.
//
// A transparent, content-based scoring model (no server or API key needed). Every
// candidate gets a 0-100 score built from weighted factors, plus a plain-language list
// of reasons so the user can see WHY something was suggested.

import { coordsForArea } from "../data/areas.js";
import { distanceKm } from "./geo.js";
import { positionsFor } from "../data/sports.js";

const SKILL_ORDER = { Beginner: 0, Intermediate: 1, Advanced: 2, Pro: 3 };

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// 1 at or below `near` km, falling linearly to 0 at `far` km.
function proximityFactor(km, near, far) {
  if (km == null) return null;
  return clamp01((far - km) / (far - near));
}

// Bayesian average: a 5.0 from one rating shouldn't beat a 4.8 from thirty.
function reputationFactor(rating = 0, count = 0) {
  const PRIOR = 3.5;
  const PRIOR_WEIGHT = 3;
  const bayes = (rating * count + PRIOR * PRIOR_WEIGHT) / (count + PRIOR_WEIGHT);
  return clamp01((bayes - 2.5) / 2.5);
}

function skillGap(a, b) {
  if (!(a in SKILL_ORDER) || !(b in SKILL_ORDER)) return null;
  return Math.abs(SKILL_ORDER[a] - SKILL_ORDER[b]);
}

function areaDistance(areaA, areaB) {
  return distanceKm(coordsForArea(areaA), coordsForArea(areaB));
}

const round1 = (n) => Math.round(n * 10) / 10;

// Roles the team still needs. A role is "filled" once someone with that position is on
// the roster; if every listed role is filled we fall back to the full list so a captain
// with spare spots still gets suggestions.
export function openRolesFor(team) {
  const listed = team.lookingFor || [];
  const roster = team.roster || [];
  const open = listed.filter((role) => !roster.some((m) => m.position === role));
  return open.length > 0 ? open : listed;
}

export function teamFilledCount(team) {
  return (team.existingCount || 0) + (team.roster || []).length;
}

// ---------------------------------------------------------------- players for a team
// Suggest solo players who fill the roles the captain's team is still missing.
// `sport` (optional) lets a captain browse another sport; the team's open roles only
// apply to its own sport, so for other sports every position is considered.
export function recommendPlayers(team, players, connections = [], sport = team?.sport) {
  if (!team) return [];
  const sameSport = sport === team.sport;
  const openRoles = sameSport ? openRolesFor(team) : positionsFor(sport);
  const onRoster = new Set((team.roster || []).map((m) => m.id));
  const alreadyOffered = new Set(
    connections
      .filter((c) => c.type === "player" && c.teamId === team.id && c.status !== "declined")
      .map((c) => c.targetId)
  );

  return players
    .filter(
      (p) =>
        p.sport === sport &&
        openRoles.includes(p.position) &&
        !onRoster.has(p.id) &&
        !alreadyOffered.has(p.id)
    )
    .map((p) => {
      const km = areaDistance(p.area, team.area);
      const prox = proximityFactor(km, 3, 25);
      const rep = reputationFactor(p.rating, p.ratingsCount);
      const gap = skillGap(p.skill, team.skill);
      const skillFit = gap == null ? 0.5 : clamp01(1 - gap / 3);

      // Role fit is guaranteed by the filter above and carries the biggest weight.
      const score = 40 + 25 * (prox ?? 0.4) + 20 * rep + 15 * skillFit;

      const reasons = [
        sameSport ? `Plays ${p.position} — a role your team still needs` : `Plays ${p.position} (${sport})`,
      ];
      if (km != null) reasons.push(`${p.area} is ${round1(km)} km from ${team.area}`);
      if (p.ratingsCount > 0) reasons.push(`Rated ${p.rating} by ${p.ratingsCount} players`);
      else reasons.push("New player, no ratings yet");
      if (gap === 0) reasons.push(`Same skill level (${p.skill})`);
      else if (gap === 1) reasons.push(`Close skill level (${p.skill} vs your ${team.skill})`);

      return { entity: p, score: Math.round(score), reasons, distanceKm: km };
    })
    .sort((a, b) => b.score - a.score);
}

// ----------------------------------------------------------------- teams to play against
// Suggest rival teams of a similar level, nearby, and ready to play.
export function recommendOpponents(team, teams, connections = [], userId = null, sport = team?.sport) {
  if (!team) return [];
  const alreadyChallenged = new Set(
    connections
      .filter((c) => c.type === "team" && c.byUserId === userId && c.status === "pending")
      .map((c) => c.targetId)
  );

  return teams
    .filter((t) => t.id !== team.id && t.sport === sport && !alreadyChallenged.has(t.id))
    .map((t) => {
      const km = areaDistance(t.area, team.area);
      const prox = proximityFactor(km, 3, 25);
      const rep = reputationFactor(t.rating, t.ratingsCount);
      const gap = skillGap(t.skill, team.skill);
      const skillFit = gap == null ? 0.4 : clamp01(1 - gap / 3);
      const ready = t.membersCount ? clamp01(teamFilledCount(t) / t.membersCount) : 0.5;

      // Evenly matched teams make the best games, so skill closeness weighs most.
      const score = 35 * skillFit + 30 * (prox ?? 0.4) + 20 * rep + 15 * ready;

      const reasons = [];
      if (gap === 0) reasons.push(`Same skill level (${t.skill}) — an even match`);
      else if (gap === 1) reasons.push(`Close skill level (${t.skill} vs your ${team.skill})`);
      else if (gap != null) reasons.push(`Different level (${t.skill}) — a stretch match`);
      if (km != null) reasons.push(`${t.area} is ${round1(km)} km from ${team.area}`);
      if (t.ratingsCount > 0) reasons.push(`Rated ${t.rating} by ${t.ratingsCount} players`);
      if (ready >= 0.99) reasons.push("Full squad, ready to play");
      else if (ready >= 0.6) reasons.push("Squad nearly complete");

      return { entity: t, score: Math.round(score), reasons, distanceKm: km };
    })
    .sort((a, b) => b.score - a.score);
}

// ----------------------------------------------------------------- teams for a player
// Suggest teams a solo player could join: needs their position, nearby, similar level.
// `player` may be null (not enrolled yet) — then only sport and distance-free factors apply.
export function recommendTeamsForPlayer(player, teams, connections = [], userId = null, sport = player?.sport) {
  const alreadyRequested = new Set(
    connections
      .filter((c) => c.type === "join" && c.byUserId === userId && c.status !== "declined")
      .map((c) => c.targetId)
  );
  return teams
    .filter((t) => t.sport === sport && !alreadyRequested.has(t.id))
    .map((t) => {
      const needsMe = !!player && player.sport === sport && (t.lookingFor || []).includes(player.position);
      const km = player ? areaDistance(player.area, t.area) : null;
      const prox = proximityFactor(km, 3, 25);
      const rep = reputationFactor(t.rating, t.ratingsCount);
      const gap = player ? skillGap(player.skill, t.skill) : null;
      const skillFit = gap == null ? 0.5 : clamp01(1 - gap / 3);
      const spots = Math.max(0, (t.membersCount || 0) - teamFilledCount(t));
      const hasSpot = spots > 0 ? 1 : 0.2;

      const score = (needsMe ? 35 : 0) + 20 * (prox ?? 0.4) + 15 * rep + 15 * skillFit + 15 * hasSpot;

      const reasons = [];
      if (needsMe) reasons.push(`Needs a ${player.position} — your position`);
      else if ((t.lookingFor || []).length) reasons.push(`Looking for ${t.lookingFor.join(", ")}`);
      if (spots > 0) reasons.push(`${spots} open spot${spots > 1 ? "s" : ""}`);
      if (km != null) reasons.push(`${t.area} is ${round1(km)} km from ${player.area}`);
      if (gap === 0) reasons.push(`Same skill level (${t.skill})`);
      else if (gap === 1) reasons.push(`Close skill level (${t.skill})`);
      if (t.ratingsCount > 0) reasons.push(`Rated ${t.rating} by ${t.ratingsCount} players`);

      return { entity: t, score: Math.min(100, Math.round(score)), reasons, distanceKm: km };
    })
    .sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------- turfs near the user
// Rank turfs by how close they are to `userLocation`, then rating and price.
export function recommendTurfs(turfs, userLocation, { sport = "all" } = {}) {
  if (!userLocation) return [];
  return turfs
    .filter((t) => sport === "all" || (t.sports || []).includes(sport))
    .map((t) => {
      const km = distanceKm(userLocation, { lat: t.lat, lng: t.lng });
      // Distance decides the order; rating and price only break near-ties.
      const prox = proximityFactor(km, 1, 25) ?? 0;
      const rating = clamp01(((t.rating || 0) - 3.5) / 1.5);
      const price = clamp01((2000 - (t.pricePerHour || 0)) / 1200); // cheaper = better

      const score = 80 * prox + 12 * rating + 8 * price;

      const reasons = [`${round1(km)} km from you`];
      if (t.rating >= 4.5) reasons.push(`Highly rated (${t.rating})`);
      if (t.pricePerHour <= 1000) reasons.push(`Budget-friendly (₹${t.pricePerHour}/hr)`);

      return { entity: t, score: Math.round(score), reasons, distanceKm: km };
    })
    .sort((a, b) => b.score - a.score);
}

// Plain distance annotations for the full turf list.
export function withDistance(turfs, userLocation) {
  return turfs.map((t) => ({
    ...t,
    distanceKm: userLocation ? distanceKm(userLocation, { lat: t.lat, lng: t.lng }) : null,
  }));
}
