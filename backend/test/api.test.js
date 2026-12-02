// End-to-end API test. Uses a throw-away database, so it never touches your real data.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "turf-test-"));
process.env.DB_FILE = path.join(tmp, "test.db");
process.env.JWT_SECRET = "test-secret";

const { app } = await import("../src/app.js");
const server = app.listen(0);
const base = `http://localhost:${server.address().port}/api`;

async function call(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { console.error("  ✗", name, "\n   ", e.message); process.exitCode = 1; }
}
const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);

console.log("TurfMatch API tests");
let admin, cap, player, player2;
await check("seed data is served publicly", async () => {
  assert.ok((await call("GET", "/turfs")).body.length >= 15);
  assert.ok((await call("GET", "/players")).body.length > 10);
  assert.ok((await call("GET", "/teams")).body.length > 5);
});
await check("admin signup needs the invite code", async () => {
  const bad = await call("POST", "/auth/register", { name: "A", email: "a@x.com", password: "secret1", role: "admin" });
  assert.equal(bad.status, 403);
  const ok = await call("POST", "/auth/register", { name: "A", email: "a@x.com", password: "secret1", role: "admin", adminCode: "TURF-ADMIN-2026" });
  assert.equal(ok.status, 201); admin = ok.body.token;
});
await check("register/login/me, duplicate email, wrong password", async () => {
  const c = await call("POST", "/auth/register", { name: "Cap", email: "cap@x.com", password: "secret1", role: "captain" });
  assert.equal(c.status, 201); cap = c.body.token;
  const p = await call("POST", "/auth/register", { name: "Pat", email: "pat@x.com", password: "secret1", role: "player" });
  player = p.body.token;
  const p2 = await call("POST", "/auth/register", { name: "Quinn", email: "quinn@x.com", password: "secret1", role: "player" });
  player2 = p2.body.token;
  assert.equal((await call("POST", "/auth/register", { name: "X", email: "CAP@x.com", password: "secret1" })).status, 409);
  assert.equal((await call("POST", "/auth/login", { email: "cap@x.com", password: "nope" })).status, 401);
  const login = await call("POST", "/auth/login", { email: "cap@x.com", password: "secret1" });
  assert.equal((await call("GET", "/auth/me", null, login.body.token)).body.user.role, "captain");
  assert.equal((await call("GET", "/auth/me")).status, 401);
});
let turfId;
await check("RBAC: only admin can add/delete turfs", async () => {
  const t = { name: "Test Turf", area: "Mahape", lat: 19.11, lng: 73.02, sports: ["Football"], pricePerHour: 900, slots: ["06:00", "18:00"] };
  assert.equal((await call("POST", "/turfs", t, player)).status, 403);
  assert.equal((await call("POST", "/turfs", t)).status, 401);
  const ok = await call("POST", "/turfs", t, admin);
  assert.equal(ok.status, 201); turfId = ok.body.id;
  assert.equal((await call("POST", "/turfs", { ...t, sports: [] }, admin)).status, 400);
  assert.equal((await call("DELETE", `/turfs/${turfId}`, null, cap)).status, 403);
});
let bookingId;
await check("booking: double-booking blocked, past slot blocked, cancel frees slot", async () => {
  const b = { turfId, date: tomorrow, slot: "18:00", sport: "Football" };
  const first = await call("POST", "/bookings", b, player);
  assert.equal(first.status, 201); bookingId = first.body.id;
  assert.equal((await call("POST", "/bookings", b, player2)).status, 409);
  assert.equal((await call("POST", "/bookings", { ...b, slot: "07:00" }, player)).status, 400); // not offered
  assert.equal((await call("POST", "/bookings", { ...b, date: "2020-01-01" }, player)).status, 400); // past
  // Other users see the slot as taken but not who booked it
  const seen = (await call("GET", "/bookings", null, player2)).body.find((x) => x.id === bookingId);
  assert.equal(seen.slot, "18:00"); assert.equal(seen.userName, undefined);
  assert.equal((await call("POST", `/bookings/${bookingId}/cancel`, null, player2)).status, 403);
  assert.equal((await call("POST", `/bookings/${bookingId}/cancel`, null, player)).status, 200);
  assert.equal((await call("POST", "/bookings", b, player2)).status, 201); // free again
});
let team, pProfile;
await check("captain enrolls a team (validated); players can't", async () => {
  const body = { name: "Mahape FC", sport: "Football", area: "Mahape", membersCount: 7, existingCount: 5, lookingFor: ["Goalkeeper"], skill: "Intermediate", contactPhone: "9876543210" };
  assert.equal((await call("POST", "/teams", body, player)).status, 403);
  assert.equal((await call("POST", "/teams", { ...body, contactPhone: "123" }, cap)).status, 400);
  assert.equal((await call("POST", "/teams", { ...body, lookingFor: ["Batsman"] }, cap)).status, 400);
  const ok = await call("POST", "/teams", body, cap);
  assert.equal(ok.status, 201); team = ok.body;
  assert.equal((await call("GET", "/auth/me", null, cap)).body.user.profileId, team.id);
  assert.equal((await call("POST", "/teams", body, cap)).status, 409);
});
await check("player enrolls a profile", async () => {
  const ok = await call("POST", "/players", { name: "Pat", sport: "Football", position: "Goalkeeper", area: "Vashi", age: 23, skill: "Intermediate" }, player);
  assert.equal(ok.status, 201); pProfile = ok.body;
  assert.equal((await call("POST", "/players", { name: "Pat", sport: "Football", position: "Goalkeeper", area: "Vashi", age: 23 }, player)).status, 409);
  assert.equal((await call("POST", "/players", { name: "Z", sport: "Football", position: "Batsman", area: "x", age: 20 }, player2)).status, 400);
});
await check("offer flow: only the invited player can accept; roster updates", async () => {
  const offer = await call("POST", "/connections", { type: "player", targetId: pProfile.id }, cap);
  assert.equal(offer.status, 201);
  assert.equal((await call("POST", "/connections", { type: "player", targetId: pProfile.id }, cap)).status, 409);
  assert.equal((await call("POST", "/connections", { type: "player", targetId: pProfile.id }, player)).status, 403);
  // captain can't accept on the player's behalf (player has an account)
  assert.equal((await call("PATCH", `/connections/${offer.body.id}`, { status: "accepted" }, cap)).status, 403);
  assert.equal((await call("PATCH", `/connections/${offer.body.id}`, { status: "accepted" }, player2)).status, 403);
  assert.equal((await call("GET", "/connections", null, player)).body.length, 1);
  assert.equal((await call("GET", "/connections", null, player2)).body.length, 0);
  assert.equal((await call("PATCH", `/connections/${offer.body.id}`, { status: "accepted" }, player)).status, 200);
  const t = (await call("GET", "/teams")).body.find((x) => x.id === team.id);
  assert.equal(t.roster.length, 1); assert.equal(t.roster[0].position, "Goalkeeper");
  assert.equal((await call("PATCH", `/connections/${offer.body.id}`, { status: "declined" }, player)).status, 409);
});
await check("join request flow + sample (unclaimed) profiles can be answered by sender", async () => {
  const join = await call("POST", "/connections", { type: "join", targetId: team.id }, player2);
  assert.equal(join.status, 201);
  assert.equal((await call("PATCH", `/connections/${join.body.id}`, { status: "accepted" }, player2)).status, 403);
  assert.equal((await call("PATCH", `/connections/${join.body.id}`, { status: "declined" }, cap)).status, 200);
  // sample team has no owner account → sender may answer (demo)
  const j2 = await call("POST", "/connections", { type: "join", targetId: "team1" }, player2);
  assert.equal((await call("PATCH", `/connections/${j2.body.id}`, { status: "accepted" }, player2)).status, 200);
  // sample player offer
  const o2 = await call("POST", "/connections", { type: "player", targetId: "p2" }, cap);
  assert.equal((await call("PATCH", `/connections/${o2.body.id}`, { status: "accepted" }, cap)).status, 200);
});
await check("team full → accept refused", async () => {
  const o = await call("POST", "/connections", { type: "player", targetId: "p3" }, cap); // 5 existing + 2 roster = 7 = full
  assert.equal((await call("PATCH", `/connections/${o.body.id}`, { status: "accepted" }, cap)).status, 409);
});
await check("ratings: validated, averaged, no self-rating", async () => {
  assert.equal((await call("POST", "/ratings", { targetType: "player", targetId: "p1", stars: 9 }, cap)).status, 400);
  await call("POST", "/ratings", { targetType: "player", targetId: "p1", stars: 5 }, cap);
  await call("POST", "/ratings", { targetType: "player", targetId: "p1", stars: 3 }, player);
  const p1 = (await call("GET", "/players")).body.find((p) => p.id === "p1");
  assert.equal(p1.ratingsCount, 20); // 18 seeded + 2 new
  assert.equal((await call("POST", "/ratings", { targetType: "player", targetId: pProfile.id, stars: 5 }, player)).status, 400);
});
await check("team members can be removed by the captain only; delete team clears profile", async () => {
  assert.equal((await call("DELETE", `/teams/${team.id}/members/${pProfile.id}`, null, player)).status, 403);
  const r = await call("DELETE", `/teams/${team.id}/members/${pProfile.id}`, null, cap);
  assert.equal(r.body.roster.length, 1);
  assert.equal((await call("DELETE", `/teams/${team.id}`, null, player)).status, 403);
  assert.equal((await call("DELETE", `/teams/${team.id}`, null, cap)).status, 200);
  assert.equal((await call("GET", "/auth/me", null, cap)).body.user.profileId, null);
});
await check("bad JSON / unknown route", async () => {
  const res = await fetch(base + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{oops" });
  assert.equal(res.status, 400);
  assert.equal((await call("GET", "/nope")).status, 404);
});

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} checks passed${process.exitCode ? " — SOME FAILED" : ""}`);
