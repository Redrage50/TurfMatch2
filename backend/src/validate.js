import { SPORTS, positionsFor } from "./sports.js";

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (msg) => new HttpError(400, msg);

export const str = (v, name, { max = 200, min = 1 } = {}) => {
  if (typeof v !== "string" || v.trim().length < min) throw bad(`${name} is required.`);
  if (v.trim().length > max) throw bad(`${name} is too long.`);
  return v.trim();
};
export const optStr = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const int = (v, name, { min = -Infinity, max = Infinity } = {}) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${name} must be a whole number${min > -Infinity ? ` ≥ ${min}` : ""}.`);
  return n;
};
export const num = (v, name) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw bad(`${name} must be a number.`);
  return n;
};
export const sport = (v) => {
  if (!SPORTS.includes(v)) throw bad(`Sport must be one of: ${SPORTS.join(", ")}.`);
  return v;
};
export const position = (sp, v) => {
  if (!positionsFor(sp).includes(v)) throw bad(`Position must be one of: ${positionsFor(sp).join(", ")}.`);
  return v;
};
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^(\+?91[-\s]?)?[6-9]\d{9}$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const SKILLS = ["Beginner", "Intermediate", "Advanced", "Pro"];
