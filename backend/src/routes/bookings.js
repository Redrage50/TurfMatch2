import { Router } from "express";
import { db, uid, parse } from "../db.js";
import { requireAuth } from "../auth.js";
import { str, bad, HttpError, DATE_RE } from "../validate.js";
import { isSlotInPast } from "../time.js";

const r = Router();

// Everyone logged in needs to know which slots are taken, but only the owner (or an
// admin) sees who booked them — other people's rows are reduced to turf/date/slot.
r.get("/", requireAuth, (req, res) => {
  const rows = db.prepare("SELECT * FROM bookings").all().map(parse);
  res.json(
    rows.map((b) =>
      b.userId === req.user.id || req.user.role === "admin"
        ? b
        : { id: b.id, turfId: b.turfId, date: b.date, slot: b.slot, status: b.status }
    )
  );
});

r.post("/", requireAuth, (req, res) => {
  const date = str(req.body.date, "Date");
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw bad("Date must look like 2026-12-31.");
  const slot = str(req.body.slot, "Slot");
  const turfRow = db.prepare("SELECT * FROM turfs WHERE id = ?").get(req.body.turfId);
  if (!turfRow) throw new HttpError(404, "Turf not found.");
  const turf = parse(turfRow);

  if (!turf.slots.includes(slot)) throw bad("That slot isn't offered by this turf.");
  if (req.body.sport && !turf.sports.includes(req.body.sport)) throw bad("This turf doesn't offer that sport.");
  if (isSlotInPast(date, slot)) throw new HttpError(400, "That slot has already started. Pick a later time.");

  const booking = {
    id: uid("bk"), turfId: turf.id, turfName: turf.name, date, slot,
    sport: req.body.sport || turf.sports[0], userId: req.user.id,
    userName: req.user.name, status: "confirmed", createdAt: new Date().toISOString(),
  };
  try {
    db.prepare(
      "INSERT INTO bookings (id,turf_id,user_id,date,slot,status,data) VALUES (?,?,?,?,?,?,?)"
    ).run(booking.id, turf.id, req.user.id, date, slot, "confirmed", JSON.stringify(booking));
  } catch (e) {
    if (String(e.code).startsWith("SQLITE_CONSTRAINT")) {
      throw new HttpError(409, "Sorry, that slot was just booked by someone else. Pick another slot.");
    }
    throw e;
  }
  res.status(201).json(booking);
});

r.post("/:id/cancel", requireAuth, (req, res) => {
  const row = db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id);
  if (!row) throw new HttpError(404, "Booking not found.");
  const booking = parse(row);
  if (booking.userId !== req.user.id && req.user.role !== "admin") {
    throw new HttpError(403, "You can only cancel your own bookings.");
  }
  if (booking.status === "cancelled") return res.json(booking);
  booking.status = "cancelled";
  booking.cancelledAt = new Date().toISOString();
  db.prepare("UPDATE bookings SET status = 'cancelled', data = ? WHERE id = ?").run(JSON.stringify(booking), booking.id);
  res.json(booking);
});

export default r;
