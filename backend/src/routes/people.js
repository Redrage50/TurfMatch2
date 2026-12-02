import { Router } from "express";
import { db, uid, parse, parseAll } from "../db.js";
import { requireRole } from "../auth.js";
import { str, optStr, int, bad, HttpError, sport, position, PHONE_RE, SKILLS } from "../validate.js";
import { saveTeam } from "../teams.js";

export const players = Router();
export const teams = Router();

const skill = (v) => {
  if (!SKILLS.includes(v)) throw bad(`Skill must be one of: ${SKILLS.join(", ")}.`);
  return v;
};

// ------------------------------------------------------------------ players
players.get("/", (_req, res) => res.json(parseAll(db.prepare("SELECT * FROM players").all())));

players.post("/", requireRole("player"), (req, res) => {
  if (req.user.profile_id) throw new HttpError(409, "You already have a player profile.");
  const sp = sport(req.body.sport);
  const player = {
    id: uid("p"),
    name: str(req.body.name, "Name", { max: 80 }),
    sport: sp,
    position: position(sp, req.body.position),
    area: str(req.body.area, "Area", { max: 80 }),
    age: int(req.body.age, "Age", { min: 10, max: 80 }),
    skill: skill(req.body.skill || "Beginner"),
    bio: optStr(req.body.bio),
    avatar: optStr(req.body.avatar, 8) || "🧑",
    rating: 0,
    ratingsCount: 0,
  };
  db.transaction(() => {
    db.prepare("INSERT INTO players (id, user_id, data) VALUES (?,?,?)").run(player.id, req.user.id, JSON.stringify(player));
    db.prepare("UPDATE users SET profile_id = ? WHERE id = ?").run(player.id, req.user.id);
  })();
  res.status(201).json(player);
});

// -------------------------------------------------------------------- teams
teams.get("/", (_req, res) => res.json(parseAll(db.prepare("SELECT * FROM teams").all())));

teams.post("/", requireRole("captain"), (req, res) => {
  if (req.user.profile_id) throw new HttpError(409, "You already have a team. Delete it first to create another.");
  const sp = sport(req.body.sport);
  const membersCount = int(req.body.membersCount, "Team size", { min: 2, max: 30 });
  const existingCount = int(req.body.existingCount ?? 0, "Existing players", { min: 0, max: membersCount });
  const lookingFor = Array.isArray(req.body.lookingFor) ? req.body.lookingFor.map((p) => position(sp, p)) : [];
  if (existingCount < membersCount && lookingFor.length === 0) throw bad("Pick at least one position you're recruiting for.");
  const phone = str(req.body.contactPhone, "Contact phone", { max: 20 });
  if (!PHONE_RE.test(phone.replace(/\s+/g, ""))) throw bad("Enter a valid 10-digit Indian phone number.");

  const team = {
    id: uid("team"),
    name: str(req.body.name, "Team name", { max: 80 }),
    sport: sp,
    area: str(req.body.area, "Area", { max: 80 }),
    membersCount, existingCount, lookingFor,
    skill: skill(req.body.skill || "Beginner"),
    bio: optStr(req.body.bio),
    avatar: optStr(req.body.avatar, 8) || "👥",
    contactPhone: phone,
    roster: [], rating: 0, ratingsCount: 0,
  };
  db.transaction(() => {
    db.prepare("INSERT INTO teams (id, owner_id, data) VALUES (?,?,?)").run(team.id, req.user.id, JSON.stringify(team));
    db.prepare("UPDATE users SET profile_id = ? WHERE id = ?").run(team.id, req.user.id);
  })();
  res.status(201).json(team);
});

function ownedTeam(req) {
  const row = db.prepare("SELECT * FROM teams WHERE id = ?").get(req.params.id);
  if (!row) throw new HttpError(404, "Team not found.");
  if (row.owner_id !== req.user.id && req.user.role !== "admin") {
    throw new HttpError(403, "Only the team's captain can do that.");
  }
  return { row, team: parse(row) };
}

teams.delete("/:id", requireRole("captain", "admin"), (req, res) => {
  const { row } = ownedTeam(req);
  db.transaction(() => {
    db.prepare("DELETE FROM teams WHERE id = ?").run(row.id);
    db.prepare("UPDATE users SET profile_id = NULL WHERE id = ?").run(row.owner_id);
    // Drop every offer/request that pointed at or came from this team.
    db.prepare("DELETE FROM connections WHERE team_id = ? OR target_id = ?").run(row.id, row.id);
  })();
  res.json({ ok: true });
});

teams.delete("/:id/members/:memberId", requireRole("captain", "admin"), (req, res) => {
  const { row, team } = ownedTeam(req);
  team.roster = (team.roster || []).filter((m) => m.id !== req.params.memberId);
  saveTeam(row.id, team);
  res.json(team);
});
