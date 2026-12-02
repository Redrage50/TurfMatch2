import { db } from "./db.js";

export function saveTeam(id, team) {
  db.prepare("UPDATE teams SET data = ? WHERE id = ?").run(JSON.stringify(team), id);
}

export const filledCount = (team) => (team.existingCount || 0) + (team.roster || []).length;
