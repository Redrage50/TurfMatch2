// Date/time helpers that work in the viewer's LOCAL time zone.
// (toISOString() is UTC, which gives the wrong "today" in India before 5:30 AM.)

export function localDateString(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// "17:30" -> minutes since midnight (1050)
export function slotToMinutes(slot) {
  const [h, m] = String(slot).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// True if a slot on `dateStr` has already started (so it can no longer be booked).
export function isSlotInPast(dateStr, slot, now = new Date()) {
  const today = localDateString(now);
  if (dateStr < today) return true;
  if (dateStr > today) return false;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return slotToMinutes(slot) <= nowMinutes;
}
