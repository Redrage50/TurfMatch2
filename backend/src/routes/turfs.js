import { Router } from "express";
import { db, uid, parse, parseAll } from "../db.js";
import { requireRole } from "../auth.js";
import { str, optStr, num, int, bad, HttpError, sport } from "../validate.js";

const r = Router();
const DEFAULT_IMG = "https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?q=80&w=800&auto=format&fit=crop";

function readTurf(body, existing = {}) {
  const sports = Array.isArray(body.sports) ? body.sports.map(sport) : existing.sports;
  if (!sports || sports.length === 0) throw bad("Select at least one sport.");
  const slots = Array.isArray(body.slots)
    ? body.slots.map((s) => String(s).trim()).filter(Boolean)
    : existing.slots || [];
  for (const s of slots) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw bad(`Slot "${s}" must look like 18:00.`);
  return {
    ...existing,
    name: body.name !== undefined ? str(body.name, "Name", { max: 100 }) : existing.name,
    area: body.area !== undefined ? str(body.area, "Area", { max: 80 }) : existing.area,
    lat: body.lat !== undefined ? num(body.lat, "Latitude") : existing.lat,
    lng: body.lng !== undefined ? num(body.lng, "Longitude") : existing.lng,
    sports,
    pricePerHour: body.pricePerHour !== undefined ? int(body.pricePerHour, "Price", { min: 0, max: 100000 }) : existing.pricePerHour,
    size: body.size !== undefined ? optStr(body.size, 40) : existing.size,
    surface: body.surface !== undefined ? optStr(body.surface, 60) : existing.surface,
    image: body.image ? optStr(body.image, 600) : existing.image || DEFAULT_IMG,
    slots,
  };
}

r.get("/", (_req, res) => res.json(parseAll(db.prepare("SELECT * FROM turfs").all())));

r.post("/", requireRole("admin"), (req, res) => {
  const turf = { ...readTurf(req.body), rating: 0, addedBy: req.user.id };
  turf.id = uid("t");
  db.prepare("INSERT INTO turfs (id, data) VALUES (?, ?)").run(turf.id, JSON.stringify(turf));
  res.status(201).json(turf);
});

r.put("/:id", requireRole("admin"), (req, res) => {
  const existing = parse(db.prepare("SELECT * FROM turfs WHERE id = ?").get(req.params.id));
  if (!existing) throw new HttpError(404, "Turf not found.");
  const updated = { ...readTurf(req.body, existing), id: existing.id, rating: existing.rating };
  db.prepare("UPDATE turfs SET data = ? WHERE id = ?").run(JSON.stringify(updated), existing.id);
  res.json(updated);
});

r.delete("/:id", requireRole("admin"), (req, res) => {
  const result = db.prepare("DELETE FROM turfs WHERE id = ?").run(req.params.id);
  if (!result.changes) throw new HttpError(404, "Turf not found.");
  res.json({ ok: true });
});

export default r;
