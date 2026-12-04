import "dotenv/config";
import { fileURLToPath } from "node:url";

export const config = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()),
  adminSignupCode: process.env.ADMIN_SIGNUP_CODE || "TURF-ADMIN-2026",
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL || "admin@turfmatch.com",
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || "Admin@123",
  // Optional: a Postgres connection string. When set, the database is saved there so data
  // survives restarts and redeploys on hosts with temporary disks (e.g. Render free).
  databaseUrl: process.env.DATABASE_URL || "",
  timezone: process.env.APP_TIMEZONE || "Asia/Kolkata",
  dbFile: process.env.DB_FILE || fileURLToPath(new URL("../data/turfmatch.db", import.meta.url)),
};
