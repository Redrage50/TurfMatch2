import { config } from "./config.js";

// Current date (YYYY-MM-DD) and minutes-since-midnight in the app's time zone,
// regardless of where the server itself is running.
export function nowInZone(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

export const slotToMinutes = (slot) => {
  const [h, m] = String(slot).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function isSlotInPast(dateStr, slot, now = new Date()) {
  const cur = nowInZone(now);
  if (dateStr < cur.date) return true;
  if (dateStr > cur.date) return false;
  return slotToMinutes(slot) <= cur.minutes;
}
