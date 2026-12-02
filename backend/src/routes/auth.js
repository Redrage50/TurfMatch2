import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, uid, publicUser } from "../db.js";
import { config } from "../config.js";
import { signToken, requireAuth } from "../auth.js";
import { str, bad, HttpError, EMAIL_RE } from "../validate.js";

const r = Router();

r.post("/register", (req, res) => {
  const name = str(req.body.name, "Name", { max: 80 });
  const email = str(req.body.email, "Email", { max: 120 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw bad("Enter a valid email address.");
  const password = str(req.body.password, "Password", { max: 100 });
  if (password.length < 6) throw bad("Password must be at least 6 characters.");

  const role = req.body.role || "player";
  if (!["player", "captain", "admin"].includes(role)) throw bad("Unknown role.");
  // Anyone can become a player or captain, but admin needs the invite code.
  if (role === "admin" && req.body.adminCode !== config.adminSignupCode) {
    throw new HttpError(403, "Invalid admin invite code.");
  }
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const user = {
    id: uid("user"), name, email, role, profile_id: null,
    password_hash: bcrypt.hashSync(password, 10), created_at: new Date().toISOString(),
  };
  db.prepare(
    "INSERT INTO users (id,name,email,password_hash,role,profile_id,created_at) VALUES (@id,@name,@email,@password_hash,@role,@profile_id,@created_at)"
  ).run(user);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post("/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  // Same message for both failures so the API doesn't reveal which emails exist.
  if (!user || !bcrypt.compareSync(String(req.body.password || ""), user.password_hash)) {
    throw new HttpError(401, "Invalid email or password.");
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

r.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

export default r;
