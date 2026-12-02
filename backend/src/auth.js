import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { db } from "./db.js";

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: "7d" });
}

// Reads "Authorization: Bearer <token>" and loads the user fresh from the database,
// so a changed role or deleted account takes effect immediately.
export function authenticate(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      req.user = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.sub) || null;
    } catch {
      req.user = null;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please log in." });
  next();
}

// Server-side RBAC: the role check happens here, so editing the React app can't bypass it.
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: "Please log in." });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: `This action needs the ${roles.join(" or ")} role.` });
  }
  next();
};
