import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { authenticate } from "./auth.js";
import auth from "./routes/auth.js";
import turfs from "./routes/turfs.js";
import bookings from "./routes/bookings.js";
import { players, teams } from "./routes/people.js";
import connections from "./routes/connections.js";
import ratings from "./routes/ratings.js";
import { seedIfEmpty } from "./seed.js";
import { storageMode } from "./db.js";
import { HttpError } from "./validate.js";

seedIfEmpty();

export const app = express();
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json({ limit: "100kb" }));
app.use(authenticate);

app.get("/api/health", (_req, res) => res.json({ ok: true, storage: storageMode, time: new Date().toISOString() }));
app.use("/api/auth", auth);
app.use("/api/turfs", turfs);
app.use("/api/bookings", bookings);
app.use("/api/players", players);
app.use("/api/teams", teams);
app.use("/api/connections", connections);
app.use("/api/ratings", ratings);

app.use((_req, res) => res.status(404).json({ error: "Not found." }));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError || err.status) return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});
