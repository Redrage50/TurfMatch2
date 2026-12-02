import { Router } from "express";
import { db, uid, parse, parseAll } from "../db.js";
import { requireAuth } from "../auth.js";
import { int, optStr, bad, HttpError } from "../validate.js";

const r = Router();

r.get("/", requireAuth, (_req, res) => res.json(parseAll(db.prepare("SELECT * FROM ratings").all())));

r.post("/", requireAuth, (req, res) => {
  const { targetType, targetId } = req.body;
  if (!["player", "team"].includes(targetType)) throw bad("targetType must be player or team.");
  const stars = int(req.body.stars, "Stars", { min: 1, max: 5 });
  const table = targetType === "player" ? "players" : "teams";
  const target = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(targetId);
  if (!target) throw new HttpError(404, `${targetType} not found.`);
  if (req.user.profile_id === targetId) throw bad("You can't rate yourself.");

  const rating = {
    id: uid("rt"), targetType, targetId, stars, comment: optStr(req.body.comment),
    byUserId: req.user.id, createdAt: new Date().toISOString(),
  };
  db.transaction(() => {
    // One rating per person per target; rating again replaces the earlier one.
    db.prepare("DELETE FROM ratings WHERE target_type=? AND target_id=? AND by_user_id=?").run(targetType, targetId, req.user.id);
    db.prepare("INSERT INTO ratings (id,target_type,target_id,by_user_id,data) VALUES (?,?,?,?,?)")
      .run(rating.id, targetType, targetId, req.user.id, JSON.stringify(rating));

    const all = db.prepare("SELECT data FROM ratings WHERE target_type=? AND target_id=?").all(targetType, targetId).map((x) => JSON.parse(x.data));
    // Sample profiles arrive with a historical rating and count but no rating rows, so
    // remember that baseline once and blend real ratings into it.
    const current = parse(target);
    const baseCount = current.baseCount ?? current.ratingsCount ?? 0;
    const baseRating = current.baseRating ?? current.rating ?? 0;
    const sum = all.reduce((s, x) => s + x.stars, 0);
    const count = baseCount + all.length;
    const avg = (baseRating * baseCount + sum) / count;
    const updated = { ...current, baseCount, baseRating, rating: Math.round(avg * 10) / 10, ratingsCount: count };
    db.prepare(`UPDATE ${table} SET data = ? WHERE id = ?`).run(JSON.stringify(updated), targetId);
  })();
  res.status(201).json(rating);
});

export default r;
