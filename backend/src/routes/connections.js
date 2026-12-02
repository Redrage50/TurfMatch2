import { Router } from "express";
import { db, uid, parse, parseAll } from "../db.js";
import { requireAuth, requireRole } from "../auth.js";
import { HttpError, bad } from "../validate.js";
import { saveTeam, filledCount } from "../teams.js";

const r = Router();

const getTeam = (id) => parse(db.prepare("SELECT * FROM teams WHERE id = ?").get(id));
const getPlayer = (id) => parse(db.prepare("SELECT * FROM players WHERE id = ?").get(id));

// You see requests you sent, plus those addressed to your own profile. Admins see all.
r.get("/", requireAuth, (req, res) => {
  const rows = req.user.role === "admin"
    ? db.prepare("SELECT * FROM connections").all()
    : db.prepare("SELECT * FROM connections WHERE by_user_id = ? OR target_id = ?").all(req.user.id, req.user.profile_id || "");
  res.json(parseAll(rows));
});

function insert(c) {
  db.prepare("INSERT INTO connections (id,type,by_user_id,target_id,team_id,status,data) VALUES (?,?,?,?,?,?,?)")
    .run(c.id, c.type, c.byUserId, c.targetId, c.teamId || null, c.status, JSON.stringify(c));
  return c;
}
const duplicatePending = (type, byUserId, targetId, teamId) =>
  db.prepare("SELECT 1 FROM connections WHERE type=? AND by_user_id=? AND target_id=? AND IFNULL(team_id,'')=? AND status='pending'")
    .get(type, byUserId, targetId, teamId || "");

r.post("/", requireAuth, (req, res) => {
  const { type, targetId } = req.body;
  const base = { id: uid("cx"), status: "pending", createdAt: new Date().toISOString(), type, targetId, byUserId: req.user.id };

  if (type === "player") {
    // Captain offers a solo player a place in their own team.
    if (req.user.role !== "captain") throw new HttpError(403, "Only captains can recruit players.");
    const myTeam = req.user.profile_id && getTeam(req.user.profile_id);
    if (!myTeam) throw bad("Enroll your team before recruiting.");
    const player = getPlayer(targetId);
    if (!player) throw new HttpError(404, "Player not found.");
    if ((myTeam.roster || []).some((m) => m.id === player.id)) throw new HttpError(409, "That player is already on your team.");
    if (duplicatePending(type, req.user.id, targetId, myTeam.id)) throw new HttpError(409, "You already sent this player an offer.");
    return res.status(201).json(insert({ ...base, targetName: player.name, teamId: myTeam.id, teamName: myTeam.name }));
  }

  if (type === "team") {
    // Captain challenges another team to a match.
    if (req.user.role !== "captain") throw new HttpError(403, "Only captains can request matches.");
    const myTeam = req.user.profile_id && getTeam(req.user.profile_id);
    const target = getTeam(targetId);
    if (!target) throw new HttpError(404, "Team not found.");
    if (myTeam && myTeam.id === target.id) throw bad("You can't challenge your own team.");
    if (duplicatePending(type, req.user.id, targetId, myTeam?.id)) throw new HttpError(409, "You already sent this team a request.");
    return res.status(201).json(insert({ ...base, targetName: target.name, teamId: myTeam?.id || null, teamName: myTeam?.name }));
  }

  if (type === "join") {
    // Player asks to join a team.
    if (req.user.role !== "player") throw new HttpError(403, "Only players can request to join a team.");
    const target = getTeam(targetId);
    if (!target) throw new HttpError(404, "Team not found.");
    if ((target.roster || []).some((m) => m.id === req.user.profile_id)) throw new HttpError(409, "You're already on this team.");
    if (duplicatePending(type, req.user.id, targetId, "")) throw new HttpError(409, "You already asked to join this team.");
    return res.status(201).json(insert({
      ...base, targetName: target.name, requesterName: req.user.name,
      requesterProfileId: req.user.profile_id || null,   // taken from the account, not the request body
    }));
  }

  throw bad("type must be player, team or join.");
});

// Who must answer a request? Returns { userId } or { userId: null } for sample profiles
// that nobody has an account for (then the sender may answer for them, for demos).
function recipientOf(c) {
  if (c.type === "player") {
    const u = db.prepare("SELECT id FROM users WHERE profile_id = ?").get(c.targetId);
    return u ? u.id : null;
  }
  const t = db.prepare("SELECT owner_id FROM teams WHERE id = ?").get(c.targetId);
  return t ? t.owner_id : null;
}

function addToRoster(teamId, member) {
  const team = getTeam(teamId);
  if (!team) throw new HttpError(404, "That team no longer exists.");
  if ((team.roster || []).some((m) => m.id === member.id)) return;
  if (filledCount(team) >= team.membersCount) throw new HttpError(409, "The team is already full.");
  team.roster = [...(team.roster || []), { ...member, joinedAt: new Date().toISOString() }];
  saveTeam(team.id, team);
}

r.patch("/:id", requireRole("player", "captain"), (req, res) => {
  const row = db.prepare("SELECT * FROM connections WHERE id = ?").get(req.params.id);
  if (!row) throw new HttpError(404, "Request not found.");
  const c = parse(row);
  const status = req.body.status;
  const isSender = c.byUserId === req.user.id;

  if (status === "rated") {
    if (!isSender) throw new HttpError(403, "Only the person who sent the request can rate it.");
    if (c.status === "declined") throw bad("You can't rate a declined request.");
  } else if (status === "accepted" || status === "declined") {
    if (c.status !== "pending") throw new HttpError(409, `This request is already ${c.status}.`);
    const recipient = recipientOf(c);
    const mayAnswer = recipient ? recipient === req.user.id : isSender;
    if (!mayAnswer) throw new HttpError(403, "Only the person this request was sent to can answer it.");

    if (status === "accepted") {
      db.transaction(() => {
        if (c.type === "player") {
          const p = getPlayer(c.targetId);
          addToRoster(c.teamId, { id: p.id, name: p.name, position: p.position, avatar: p.avatar || "🧑", sport: p.sport, source: "recruited" });
        } else if (c.type === "join") {
          const p = c.requesterProfileId ? getPlayer(c.requesterProfileId) : null;
          addToRoster(c.targetId, {
            id: p ? p.id : c.id, name: c.requesterName || p?.name || "Player",
            position: p?.position || null, avatar: p?.avatar || "🧑", sport: p?.sport, source: "joined",
          });
        }
      })();
    }
  } else {
    throw bad("status must be accepted, declined or rated.");
  }

  c.status = status;
  db.prepare("UPDATE connections SET status = ?, data = ? WHERE id = ?").run(status, JSON.stringify(c), c.id);
  res.json(c);
});

export default r;
